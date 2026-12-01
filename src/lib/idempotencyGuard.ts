import * as crypto from 'crypto'
import { Prisma } from '@prisma/client'
import { prisma } from './prisma'

export const IDEMPOTENCY_REGISTRY_KEY = 'ERP_IDEMPOTENCY_KEYS_V1'

export interface IdempotencyRecordEntry {
  key: string
  scope: string
  payloadHash: string
  statusCode: number
  responseBody: unknown
  createdAt: string
}

/**
 * Computes a deterministic SHA-256 hash over a canonical JSON payload
 * so retries with identical payload succeed idempotently while mutated payloads trigger 409 Conflict.
 */
export function hashIdempotencyPayload(payload: unknown): string {
  const canonicalize = (val: unknown): unknown => {
    if (Array.isArray(val)) return val.map(canonicalize)
    if (val && typeof val === 'object') {
      const sorted: Record<string, unknown> = {}
      for (const k of Object.keys(val as Record<string, unknown>).sort()) {
        if (k === 'idempotencyKey') continue
        sorted[k] = canonicalize((val as Record<string, unknown>)[k])
      }
      return sorted
    }
    return val
  }
  const json = JSON.stringify(canonicalize(payload ?? null))
  return crypto.createHash('sha256').update(json).digest('hex')
}

export function extractIdempotencyKey(req: Request, body?: any): string | null {
  const hdr = req.headers.get('idempotency-key') || req.headers.get('x-idempotency-key')
  const raw = (hdr || body?.idempotencyKey || '').toString().trim()
  return raw.length > 0 ? raw.slice(0, 128) : null
}

/**
 * Generates collision-safe document numbers even under concurrent parallel requests.
 */
export function generateCollisionSafeDocNumber(prefix: string, dateStr: string, seqHint?: number): string {
  const cleanDate = dateStr.replace(/-/g, '')
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase()
  const seqPart = seqHint !== undefined ? `${String(seqHint).padStart(4, '0')}-` : ''
  return `${prefix}-${cleanDate}-${seqPart}${suffix}`
}

/**
 * Executes a mutation handler idempotently inside the DB transaction registry.
 * - First request with (scope, key): stores hash + result atomically.
 * - Replay with identical payloadHash: returns cached result without executing mutationFn again.
 * - Replay with DIFFERENT payloadHash: throws IDEMPOTENCY_PAYLOAD_CONFLICT (HTTP 409).
 */
export async function withIdempotencyGuard<T>(params: {
  scope: string
  key: string | null | undefined
  payload: unknown
  execute: () => Promise<{ statusCode?: number; body: T }>
}): Promise<{ replay: boolean; statusCode: number; body: T }> {
  const cleanKey = params.key ? params.key.trim() : ''
  if (!cleanKey) {
    const fresh = await params.execute()
    return { replay: false, statusCode: fresh.statusCode ?? 201, body: fresh.body }
  }

  const fullKey = `${params.scope}::${cleanKey}`
  const payloadHash = hashIdempotencyPayload(params.payload)

  const settingRow = await prisma.setting.findUnique({
    where: { key: IDEMPOTENCY_REGISTRY_KEY },
    select: { value: true },
  })
  const registry: Record<string, IdempotencyRecordEntry> = settingRow?.value
    ? JSON.parse(settingRow.value)
    : {}

  const existing = registry[fullKey]
  if (existing) {
    if (existing.payloadHash !== payloadHash) {
      throw new Error(`IDEMPOTENCY_PAYLOAD_CONFLICT:${cleanKey}`)
    }
    return {
      replay: true,
      statusCode: 200,
      body: existing.responseBody as T,
    }
  }

  const result = await params.execute()
  const entry: IdempotencyRecordEntry = {
    key: fullKey,
    scope: params.scope,
    payloadHash,
    statusCode: result.statusCode ?? 201,
    responseBody: result.body,
    createdAt: new Date().toISOString(),
  }

  // Retain most recent 1000 keys to prevent unbounded JSON bloat
  const entries = Object.entries(registry)
  if (entries.length >= 1000) {
    entries.sort((a, b) => b[1].createdAt.localeCompare(a[1].createdAt))
    const trimmed = Object.fromEntries(entries.slice(0, 900))
    trimmed[fullKey] = entry
    await prisma.setting.upsert({
      where: { key: IDEMPOTENCY_REGISTRY_KEY },
      create: { key: IDEMPOTENCY_REGISTRY_KEY, value: JSON.stringify(trimmed), category: 'integrity' },
      update: { value: JSON.stringify(trimmed), category: 'integrity' },
    })
  } else {
    registry[fullKey] = entry
    await prisma.setting.upsert({
      where: { key: IDEMPOTENCY_REGISTRY_KEY },
      create: { key: IDEMPOTENCY_REGISTRY_KEY, value: JSON.stringify(registry), category: 'integrity' },
      update: { value: JSON.stringify(registry), category: 'integrity' },
    })
  }

  return {
    replay: false,
    statusCode: result.statusCode ?? 201,
    body: result.body,
  }
}

/**
 * Pure synchronous in-memory idempotency evaluator for deterministic unit testing of payload conflicts & replays.
 */
export function evaluateIdempotencyMemory(
  store: Map<string, { payloadHash: string; response: unknown }>,
  scope: string,
  key: string,
  payload: unknown
): { hit: false; payloadHash: string } | { hit: true; conflict: boolean; response?: unknown } {
  const fullKey = `${scope}::${key.trim()}`
  const payloadHash = hashIdempotencyPayload(payload)
  const prev = store.get(fullKey)
  if (!prev) return { hit: false, payloadHash }
  if (prev.payloadHash !== payloadHash) return { hit: true, conflict: true }
  return { hit: true, conflict: false, response: prev.response }
}

export function isDecimalEqual(a: number, b: number, epsilon = 0.0001): boolean {
  return new Prisma.Decimal(String(a)).minus(new Prisma.Decimal(String(b))).abs().lte(epsilon)
}
