/**
 * Copies what 1C publishes over OData into our database (OneCObject), keyed by 1C's Ref_Key:
 * a second sync updates the same rows, it never duplicates them. Read only towards 1C.
 */
import { prisma } from '@/lib/prisma'
import { OneCError, odataDate, oneCList } from './odata'

/** What is synced when nothing else is said: ONEC_SYNC_ENTITIES (comma separated) overrides it. */
export const DEFAULT_SYNC_ENTITIES = [
  'Catalog_Номенклатура',
  'Catalog_Контрагенты',
  'Catalog_Склады',
  'Document_ПоступлениеТоваровУслуг',
  'Document_РеализацияТоваровУслуг',
]

export function syncEntities(): string[] {
  const env = (process.env.ONEC_SYNC_ENTITIES || '').split(',').map((s) => s.trim()).filter(Boolean)
  return env.length ? env : DEFAULT_SYNC_ENTITIES
}

export const isEntityName = (s: unknown): s is string =>
  typeof s === 'string' && /^(Catalog|Document|InformationRegister|AccumulationRegister|ChartOfAccounts|ChartOfCharacteristicTypes)_[\p{L}\d_]+$/u.test(s)

/** 1C sends local (Tashkent) time without a zone, and 0001-01-01 for an empty date. */
export function parseOneCDate(v: unknown): Date | null {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v) || v.startsWith('0001-')) return null
  const d = new Date(/[zZ]|[+-]\d{2}:\d{2}$/.test(v) ? v : `${v.slice(0, 19)}+05:00`)
  return Number.isNaN(d.getTime()) ? null : d
}

export interface MirrorRow {
  refKey: string
  code: string | null
  number: string | null
  description: string | null
  date: Date | null
  posted: boolean | null
  deletionMark: boolean
  data: any
}

/** One 1C record → our row. Null when it has no Ref_Key (registers have none: they are not mirrored). Pure, tested. */
export function mirrorRow(raw: any): MirrorRow | null {
  const refKey = typeof raw?.Ref_Key === 'string' ? raw.Ref_Key : null
  if (!refKey || refKey === '00000000-0000-0000-0000-000000000000') return null
  const str = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v).trim() || null)
  return {
    refKey,
    code: str(raw.Code),
    number: str(raw.Number),
    description: str(raw.Description),
    date: parseOneCDate(raw.Date),
    posted: typeof raw.Posted === 'boolean' ? raw.Posted : null,
    deletionMark: raw.DeletionMark === true,
    data: raw,
  }
}

export interface SyncResult {
  entity: string
  ok: boolean
  fetched: number
  created: number
  updated: number
  ms: number
  error?: string
}

/**
 * Syncs one catalog / document. Documents are taken for a window of days (default: the last
 * ONEC_SYNC_DAYS, 45), catalogs whole.
 */
export async function syncEntity(entity: string, opts: { from?: string; to?: string; trigger: 'manual' | 'cron'; userId?: number | null }): Promise<SyncResult> {
  const started = Date.now()
  const run = await prisma.oneCSyncRun.create({ data: { entity, trigger: opts.trigger, userId: opts.userId ?? null } })
  try {
    let filter: string | undefined
    if (entity.startsWith('Document_')) {
      const days = Math.max(1, Number(process.env.ONEC_SYNC_DAYS) || 45)
      const to = opts.to || new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10)
      const from = opts.from || new Date(new Date(`${to}T00:00:00Z`).getTime() - days * 86400_000).toISOString().slice(0, 10)
      filter = `Date ge ${odataDate(from)} and Date le ${odataDate(to, true)}`
    }
    const raw = await oneCList<any>(entity, { filter })
    const rows = raw.map(mirrorRow).filter((r): r is MirrorRow => r !== null)
    const existing = new Set(
      (await prisma.oneCObject.findMany({ where: { entity, refKey: { in: rows.map((r) => r.refKey) } }, select: { refKey: true } })).map((r) => r.refKey)
    )
    const fresh = rows.filter((r) => !existing.has(r.refKey))
    const old = rows.filter((r) => existing.has(r.refKey))
    for (let i = 0; i < fresh.length; i += 500) {
      await prisma.oneCObject.createMany({ data: fresh.slice(i, i + 500).map((r) => ({ entity, ...r })), skipDuplicates: true })
    }
    for (let i = 0; i < old.length; i += 100) {
      await prisma.$transaction(
        old.slice(i, i + 100).map((r) => prisma.oneCObject.update({ where: { entity_refKey: { entity, refKey: r.refKey } }, data: { ...r, syncedAt: new Date() } }))
      )
    }
    await prisma.oneCSyncRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), fetched: raw.length, created: fresh.length, updated: old.length } })
    return { entity, ok: true, fetched: raw.length, created: fresh.length, updated: old.length, ms: Date.now() - started }
  } catch (e) {
    const error = e instanceof OneCError ? e.message : `Xato: ${(e as Error)?.message || e}`
    await prisma.oneCSyncRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), error: error.slice(0, 1000) } })
    return { entity, ok: false, fetched: 0, created: 0, updated: 0, ms: Date.now() - started, error }
  }
}

/** Names for 1C keys (Номенклатура_Key → its Description) from what is already mirrored. */
export async function mirroredNames(keys: string[]): Promise<Map<string, string>> {
  const uniq = [...new Set(keys.filter(Boolean))]
  if (!uniq.length) return new Map()
  const rows = await prisma.oneCObject.findMany({ where: { refKey: { in: uniq } }, select: { refKey: true, description: true, number: true } })
  return new Map(rows.map((r) => [r.refKey, r.description || r.number || r.refKey]))
}
