import type { PrismaClient } from '@prisma/client'

export const WEEKLY_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 days
export const ERP_CACHE_EPOCHS_SETTING_KEY = 'ERP_CACHE_EPOCHS_V1'
const EPOCHS_MEMO_TTL_MS = 2_000
const MAX_COMPUTED_CACHE_ENTRIES = 250

export type CacheDomain =
  | 'arrivals'
  | 'expenses'
  | 'acts'
  | 'products'
  | 'production'
  | 'inspections'
  | 'supply'
  | 'warehouse'
  | 'finance'
  | 'director'
  | 'operations'
  | 'settings'

export const ALL_CACHE_DOMAINS: CacheDomain[] = [
  'arrivals',
  'expenses',
  'acts',
  'products',
  'production',
  'inspections',
  'supply',
  'warehouse',
  'finance',
  'director',
  'operations',
  'settings',
]

export interface CacheEpochsState {
  domains: Record<CacheDomain, number>
  lastWeeklyRefreshAt: string | null
}

interface SliceCacheEntry {
  epoch: number
  expiresAt: number
  data: any
}

interface ComputedCacheEntry {
  depSig: string
  deps: CacheDomain[]
  expiresAt: number
  data: any
}

interface ErpCacheGlobalState {
  sliceCache: Map<CacheDomain, SliceCacheEntry>
  inFlightSlices: Map<string, Promise<any>>
  computedCache: Map<string, ComputedCacheEntry>
  inFlightComputed: Map<string, Promise<any>>
  epochsMemo: { state: CacheEpochsState; loadedAt: number } | null
  localFloor: Record<CacheDomain, number>
  registeredPrisma: PrismaClient | null
}

function emptyDomainsRecord(): Record<CacheDomain, number> {
  return {
    arrivals: 0,
    expenses: 0,
    acts: 0,
    products: 0,
    production: 0,
    inspections: 0,
    supply: 0,
    warehouse: 0,
    finance: 0,
    director: 0,
    operations: 0,
    settings: 0,
  }
}

const g = globalThis as unknown as { __gpErpCache?: ErpCacheGlobalState }
if (!g.__gpErpCache) {
  g.__gpErpCache = {
    sliceCache: new Map(),
    inFlightSlices: new Map(),
    computedCache: new Map(),
    inFlightComputed: new Map(),
    epochsMemo: null,
    localFloor: emptyDomainsRecord(),
    registeredPrisma: null,
  }
}
const state = g.__gpErpCache

export function registerCachePrismaClient(client: PrismaClient) {
  state.registeredPrisma = client
}

async function resolvePrismaClient(override?: PrismaClient): Promise<PrismaClient | null> {
  if (override) return override
  if (state.registeredPrisma) return state.registeredPrisma
  try {
    const mod = await import('./prisma')
    state.registeredPrisma = mod.prisma
    return mod.prisma
  } catch {
    return null
  }
}

function mergeWithLocalFloor(remote?: Partial<CacheEpochsState> | null): CacheEpochsState {
  const merged = emptyDomainsRecord()
  for (const d of ALL_CACHE_DOMAINS) {
    const remoteVal = Number(remote?.domains?.[d] ?? 0) || 0
    const localVal = state.localFloor[d] || 0
    merged[d] = Math.max(remoteVal, localVal)
    state.localFloor[d] = merged[d]
  }
  return {
    domains: merged,
    lastWeeklyRefreshAt: remote?.lastWeeklyRefreshAt ?? null,
  }
}

/**
 * Reads the domain epoch counters from DB (read-only, never writes on GET).
 * Uses a tiny 2-second L1 memo to absorb parallel requests from the same page render.
 */
export async function getCacheEpochs(options?: { bypassMemo?: boolean; client?: PrismaClient }): Promise<CacheEpochsState> {
  const now = Date.now()
  if (!options?.bypassMemo && state.epochsMemo && now - state.epochsMemo.loadedAt < EPOCHS_MEMO_TTL_MS) {
    return state.epochsMemo.state
  }

  const client = await resolvePrismaClient(options?.client)
  if (!client) {
    return mergeWithLocalFloor(null)
  }

  try {
    const row = await client.setting.findUnique({
      where: { key: ERP_CACHE_EPOCHS_SETTING_KEY },
      select: { value: true },
    })
    const parsed = row?.value ? (JSON.parse(row.value) as Partial<CacheEpochsState>) : null
    const resolved = mergeWithLocalFloor(parsed)
    state.epochsMemo = { state: resolved, loadedAt: now }
    return resolved
  } catch {
    return mergeWithLocalFloor(null)
  }
}

/**
 * Synchronously bumps in-memory epochs and evicts ONLY slices/computed keys
 * that depend on the changed domain(s).
 */
export function bumpMemoryCacheDomains(domains: CacheDomain[]): Record<CacheDomain, number> {
  const unique = Array.from(new Set(domains))
  for (const d of unique) {
    state.localFloor[d] = (state.localFloor[d] || 0) + 1
    state.sliceCache.delete(d)
  }

  if (unique.length > 0) {
    const dirtySet = new Set(unique)
    for (const [key, entry] of state.computedCache.entries()) {
      if (entry.deps.some((dep) => dirtySet.has(dep))) {
        state.computedCache.delete(key)
      }
    }
    state.epochsMemo = null
  }

  return { ...state.localFloor }
}

/**
 * Persists bumped domain epochs to Setting `ERP_CACHE_EPOCHS_V1` so other serverless
 * instances see the exact changed slice(s) without invalidating unaffected tables.
 */
export async function bumpCacheDomains(
  domains: CacheDomain[],
  options?: { persist?: boolean; client?: PrismaClient; setWeeklyTimestamp?: boolean }
): Promise<CacheEpochsState> {
  const unique = Array.from(new Set(domains))
  if (unique.length === 0 && !options?.setWeeklyTimestamp) {
    return getCacheEpochs({ client: options?.client })
  }

  bumpMemoryCacheDomains(unique)

  if (options?.persist === false) {
    return mergeWithLocalFloor(null)
  }

  const client = await resolvePrismaClient(options?.client)
  if (!client) {
    return mergeWithLocalFloor(null)
  }

  try {
    const existing = await client.setting.findUnique({
      where: { key: ERP_CACHE_EPOCHS_SETTING_KEY },
      select: { value: true },
    })
    const parsed = existing?.value ? (JSON.parse(existing.value) as Partial<CacheEpochsState>) : null
    const nextDomains = emptyDomainsRecord()
    for (const d of ALL_CACHE_DOMAINS) {
      const remoteVal = Number(parsed?.domains?.[d] ?? 0) || 0
      const base = Math.max(remoteVal, state.localFloor[d] || 0)
      nextDomains[d] = unique.includes(d) && base <= remoteVal ? remoteVal + 1 : base
      state.localFloor[d] = nextDomains[d]
    }
    const nextState: CacheEpochsState = {
      domains: nextDomains,
      lastWeeklyRefreshAt: options?.setWeeklyTimestamp
        ? new Date().toISOString()
        : parsed?.lastWeeklyRefreshAt ?? null,
    }

    await client.setting.upsert({
      where: { key: ERP_CACHE_EPOCHS_SETTING_KEY },
      create: {
        key: ERP_CACHE_EPOCHS_SETTING_KEY,
        value: JSON.stringify(nextState),
        category: 'cache',
      },
      update: {
        value: JSON.stringify(nextState),
        category: 'cache',
      },
    })

    state.epochsMemo = { state: nextState, loadedAt: Date.now() }
    return nextState
  } catch {
    return mergeWithLocalFloor(null)
  }
}

/**
 * Weekly scheduled refresh (or manual full invalidation): bumps all domains and updates weekly timestamp.
 */
export async function refreshAllCacheDomains(client?: PrismaClient): Promise<CacheEpochsState> {
  state.sliceCache.clear()
  state.computedCache.clear()
  return bumpCacheDomains(ALL_CACHE_DOMAINS, {
    persist: true,
    client,
    setWeeklyTimestamp: true,
  })
}

/**
 * Fetches and caches a single raw DB slice (e.g. `arrivals`, `expenses`, `products`) for 7 days.
 * Only re-queries PostgreSQL if THAT slice's epoch changed or its 7-day TTL expired (or forceFresh=true).
 */
export async function getCachedSlice<T>(
  domain: CacheDomain,
  loader: () => Promise<T>,
  options?: { forceFresh?: boolean; ttlMs?: number; client?: PrismaClient }
): Promise<{ data: T; hit: boolean; epoch: number }> {
  const ttlMs = options?.ttlMs ?? WEEKLY_CACHE_TTL_MS
  const forceFresh = options?.forceFresh === true
  const epochsState = await getCacheEpochs({ bypassMemo: forceFresh, client: options?.client })
  const currentEpoch = epochsState.domains[domain] ?? 0
  const now = Date.now()

  if (!forceFresh) {
    const hit = state.sliceCache.get(domain)
    if (hit && hit.epoch === currentEpoch && hit.expiresAt > now) {
      return { data: hit.data as T, hit: true, epoch: currentEpoch }
    }
  }

  const flightKey = `${domain}:${currentEpoch}:${forceFresh ? 'fresh' : 'std'}`
  const pending = state.inFlightSlices.get(flightKey)
  if (pending) {
    const data = await pending
    return { data: data as T, hit: true, epoch: currentEpoch }
  }

  const runner = (async () => {
    const data = await loader()
    state.sliceCache.set(domain, {
      epoch: currentEpoch,
      expiresAt: Date.now() + ttlMs,
      data,
    })
    return data
  })().finally(() => {
    state.inFlightSlices.delete(flightKey)
  })

  state.inFlightSlices.set(flightKey, runner)
  const data = await runner
  return { data, hit: false, epoch: currentEpoch }
}

/**
 * Fetches and caches a computed endpoint response for 7 days, keyed cleanly by its exact dependency domains.
 * Changing an unrelated domain never invalidates this cached response.
 */
export async function getCachedComputed<T>(
  cacheKey: string,
  deps: CacheDomain[],
  compute: () => Promise<T>,
  options?: { forceFresh?: boolean; ttlMs?: number; client?: PrismaClient }
): Promise<{ data: T; hit: boolean; depSig: string }> {
  const ttlMs = options?.ttlMs ?? WEEKLY_CACHE_TTL_MS
  const forceFresh = options?.forceFresh === true
  const epochsState = await getCacheEpochs({ bypassMemo: forceFresh, client: options?.client })
  const depSig = deps.map((d) => `${d}:${epochsState.domains[d] ?? 0}`).join('|')
  const now = Date.now()

  if (!forceFresh) {
    const hit = state.computedCache.get(cacheKey)
    if (hit && hit.depSig === depSig && hit.expiresAt > now) {
      return { data: hit.data as T, hit: true, depSig }
    }
  }

  const flightKey = `${cacheKey}::${depSig}::${forceFresh ? 'fresh' : 'std'}`
  const pending = state.inFlightComputed.get(flightKey)
  if (pending) {
    const data = await pending
    return { data: data as T, hit: true, depSig }
  }

  const runner = (async () => {
    const data = await compute()
    if (state.computedCache.size >= MAX_COMPUTED_CACHE_ENTRIES) {
      const oldestKey = state.computedCache.keys().next().value
      if (oldestKey !== undefined) state.computedCache.delete(oldestKey)
    }
    state.computedCache.set(cacheKey, {
      depSig,
      deps,
      expiresAt: Date.now() + ttlMs,
      data,
    })
    return data
  })().finally(() => {
    state.inFlightComputed.delete(flightKey)
  })

  state.inFlightComputed.set(flightKey, runner)
  const data = await runner
  return { data, hit: false, depSig }
}

/**
 * Maps any Prisma model write to ONLY the cache domains affected by that model.
 */
export function resolveCacheDomainsForPrismaWrite(model: string | undefined, args: any): CacheDomain[] {
  if (!model) return []
  switch (model) {
    case 'ShopArrival':
      return ['arrivals']
    case 'ProductionPlanDay':
    case 'ProductionPlanLine':
    case 'ProductionDeskEntry':
      return ['production', 'director']
    case 'PurchaseDraft':
      return ['supply', 'production']
    case 'GoodsReceipt':
      return ['supply', 'arrivals', 'finance']
    case 'ShopExpense':
      return ['expenses']
    case 'IncomingRawMaterialAct':
    // the conditional-acceptance / rejection acts (electronic and the paper archive) feed the reports
    case 'QualityDecisionAct':
    case 'PaperQualityAct':
      return ['acts']
    // warehouse counts set the stock of gloves and hygiene in the director's product window
    case 'StockCount':
      return ['warehouse']
    case 'Product':
      return ['products']
    case 'Setting': {
      const key = String(args?.where?.key || args?.create?.key || args?.data?.key || '').trim()
      if (key === ERP_CACHE_EPOCHS_SETTING_KEY) return []
      if (key === 'PRODUCTION_LIVE_ORDERS_V1' || key === 'PRODUCTION_DAILY_PLANS_V1') return ['production']
      if (key === 'PRODUCT_TRANSLATIONS_CATALOG') return ['products']
      if (key.startsWith('DIRECTOR_') || key.startsWith('EXECUTIVE_') || key.includes('STANDARDS')) return ['director']
      return ['settings']
    }
    case 'ProductionOrder':
    case 'Recipe':
    case 'RecipeIngredient':
    case 'ProductionBatchInput':
    case 'ReagentUsageLog':
    case 'ProcessTemperatureLog':
      return ['production']
    case 'Inspection':
    case 'ProcessQCLog':
    case 'DailyQCChecklist':
    case 'DefectLog':
    case 'ExecutiveWastageLog':
    case 'DisinfectionJournal':
      return ['inspections']
    case 'InventoryBatch':
    case 'InventoryTransaction':
    case 'RawMaterialMovementLog':
    case 'WarehouseZone':
    case 'TemperatureLog':
    case 'StockTransfer':
    case 'ConfirmationTask':
    case 'DiscrepancyCase':
    case 'ChainEvent':
    case 'NotificationDispatch':
      return ['warehouse']
    case 'Order':
    case 'PurchaseRequest':
    case 'PurchaseOrder':
    case 'PurchaseOrderItem':
    case 'Supplier':
    case 'SupplierProductCatalog':
    case 'DigitalDocument':
      return ['supply']
    case 'FinancialTransaction':
      return ['finance']
    case 'AuditLog':
    case 'Log':
      return []
    default:
      return ['operations']
  }
}

/**
 * Raw SQL writes ($executeRaw / $queryRaw with INSERT/UPDATE/DELETE) bypass the Prisma write hook in
 * src/lib/prisma.ts, so they never bump cache epochs. Wrap every mutating route handler that writes
 * with raw SQL in this, naming the tables it writes: after a successful response the matching cache
 * domains are bumped, so server and browser caches drop the stale data.
 * scripts/generate-client-cache-routes.ts relies on this wrapper being present.
 */
export function withRawWriteBump<A extends unknown[], R extends Response>(
  tables: string[],
  handler: (...args: A) => Promise<R>
): (...args: A) => Promise<R> {
  const domains = Array.from(new Set(tables.flatMap((t) => resolveCacheDomainsForPrismaWrite(t, {}))))
  return async (...args: A) => {
    const res = await handler(...args)
    if (res.status < 400 && domains.length > 0) {
      await bumpCacheDomains(domains).catch(() => {})
    }
    return res
  }
}
