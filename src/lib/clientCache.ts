/**
 * Browser-side cache for GET /api responses.
 *
 * A response is stored locally (IndexedDB) together with the server cache epochs of the data it was
 * built from (src/lib/erpCache.ts). On the next request only /api/cache/epochs is asked — one tiny
 * request, shared by every request made within EPOCHS_MEMO_MS — and when none of the route's domains
 * changed the stored response is returned without contacting the route at all.
 *
 * Safety:
 *  - only routes listed in clientCacheRoutes.generated.ts (their data changes only through writes that
 *    bump epochs) and only 200 JSON responses are stored;
 *  - entries belong to one viewer (user id + role, confirmed by the server on every check); a different
 *    viewer never sees them, and the whole store is wiped when the viewer changes or on logout;
 *  - the Tashkent calendar date is part of the signature (date-based reports roll over at midnight) and
 *    an entry is never served after MAX_AGE_MS;
 *  - after any write request from this tab the cache is bypassed for MUTATION_BYPASS_MS, because the
 *    server may persist the epoch bump a moment after it answers.
 */
import type { CacheDomain } from './erpCache'
import { CLIENT_CACHE_ROUTES, type ClientCacheRoute } from './clientCacheRoutes.generated'

export const MAX_AGE_MS = 15 * 60 * 1000
export const EPOCHS_MEMO_MS = 10 * 1000
export const MUTATION_BYPASS_MS = 5 * 1000
const MAX_BODY_CHARS = 8 * 1024 * 1024
const MAX_ENTRIES = 300
const KEEP_DAYS_MS = 7 * 24 * 60 * 60 * 1000

export interface CacheEntry {
  key: string
  viewer: string
  sig: string
  body: string
  status: number
  contentType: string
  savedAt: number
}

export interface CacheStore {
  get(key: string): Promise<CacheEntry | undefined>
  put(entry: CacheEntry): Promise<void>
  clear(): Promise<void>
  prune(keep: (entry: CacheEntry) => boolean, maxEntries: number): Promise<void>
}

interface EpochsInfo {
  epochs: Partial<Record<CacheDomain, number>>
  viewer: string
}

export function tashkentDate(now: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now))
}

export function findCacheRoute(pathname: string, routes: ClientCacheRoute[] = CLIENT_CACHE_ROUTES): ClientCacheRoute | null {
  return routes.find((r) => r.pattern.test(pathname)) || null
}

/** the deploy: an answer cached by older code is not served by newer code (its shape or numbers may differ) */
const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID || 'dev'

export function signatureFor(route: ClientCacheRoute, epochs: Partial<Record<CacheDomain, number>>, now: number): string {
  return `${BUILD_ID}|${tashkentDate(now)}|${route.domains.map((d) => `${d}:${epochs[d] ?? 0}`).join(',')}`
}

export function isFresh(entry: CacheEntry | undefined, viewer: string, sig: string, now: number): entry is CacheEntry {
  return !!entry && entry.viewer === viewer && entry.sig === sig && now - entry.savedAt >= 0 && now - entry.savedAt < MAX_AGE_MS
}

type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

export interface ClientCacheOptions {
  fetch: FetchFn
  store: CacheStore
  origin: string
  now?: () => number
  routes?: ClientCacheRoute[]
  /** Remembers the last viewer across page loads so a different user's entries are wiped. */
  lastViewer?: { get(): string | null; set(v: string): void }
}

export function createClientCache(opts: ClientCacheOptions) {
  const now = opts.now || (() => Date.now())
  const routes = opts.routes || CLIENT_CACHE_ROUTES
  const memory = new Map<string, CacheEntry>()
  const inflight = new Map<string, Promise<Response>>()
  let epochsMemo: { info: EpochsInfo; at: number } | null = null
  let epochsInflight: Promise<EpochsInfo | null> | null = null
  let bypassUntil = 0
  let viewerChecked = false

  const stats = { hits: 0, misses: 0, bypass: 0 }

  async function resetAll() {
    memory.clear()
    inflight.clear()
    epochsMemo = null
    await opts.store.clear().catch(() => {})
  }

  async function loadEpochs(): Promise<EpochsInfo | null> {
    const t = now()
    if (epochsMemo && t - epochsMemo.at < EPOCHS_MEMO_MS) return epochsMemo.info
    if (epochsInflight) return epochsInflight
    epochsInflight = (async () => {
      try {
        const res = await opts.fetch(`${opts.origin}/api/cache/epochs`, { cache: 'no-store', credentials: 'same-origin' })
        if (!res.ok) return null
        const json = await res.json()
        if (!json || typeof json.viewer !== 'string' || !json.viewer || !json.epochs) return null
        const info: EpochsInfo = { epochs: json.epochs, viewer: json.viewer }
        if (!viewerChecked && opts.lastViewer) {
          viewerChecked = true
          const last = opts.lastViewer.get()
          if (last && last !== info.viewer) await resetAll()
          opts.lastViewer.set(info.viewer)
          // drop old and foreign entries once per page load
          void opts.store.prune((e) => e.viewer === info.viewer && now() - e.savedAt < KEEP_DAYS_MS, MAX_ENTRIES).catch(() => {})
        } else if (opts.lastViewer && opts.lastViewer.get() !== info.viewer) {
          await resetAll()
          opts.lastViewer.set(info.viewer)
        }
        epochsMemo = { info, at: now() }
        return info
      } catch {
        return null
      } finally {
        epochsInflight = null
      }
    })()
    return epochsInflight
  }

  function responseFrom(entry: CacheEntry): Response {
    return new Response(entry.body, {
      status: entry.status,
      headers: { 'content-type': entry.contentType, 'x-client-cache': 'hit' },
    })
  }

  async function store(entry: Omit<CacheEntry, 'body'>, res: Response) {
    const contentType = res.headers.get('content-type') || ''
    if (res.status !== 200 || !contentType.includes('application/json')) return
    const body = await res.text()
    if (body.length > MAX_BODY_CHARS) return
    const full: CacheEntry = { ...entry, body, contentType }
    memory.set(full.key, full)
    if (memory.size > 100) memory.delete(memory.keys().next().value as string)
    await opts.store.put(full).catch(() => {})
  }

  async function cachedGet(url: URL, route: ClientCacheRoute, input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    if (now() < bypassUntil) {
      stats.bypass++
      return opts.fetch(input, init)
    }
    const info = await loadEpochs()
    if (!info) return opts.fetch(input, init) // signed out, offline or server error: no cache involvement
    const key = `${info.viewer} ${url.pathname}${url.search}`
    const sig = signatureFor(route, info.epochs, now())

    const cached = memory.get(key) ?? (await opts.store.get(key).catch(() => undefined))
    if (isFresh(cached, info.viewer, sig, now())) {
      if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      memory.set(key, cached)
      stats.hits++
      return responseFrom(cached)
    }

    stats.misses++
    const shared = inflight.get(key)
    if (shared) return (await shared).clone()
    const request = opts.fetch(input, init).then((res) => {
      // sig was taken before the request: a write landing meanwhile only causes one extra refetch later
      void store({ key, viewer: info.viewer, sig, status: res.status, contentType: '', savedAt: now() }, res.clone()).catch(() => {})
      return res
    })
    inflight.set(key, request)
    try {
      return (await request).clone()
    } finally {
      inflight.delete(key)
    }
  }

  const wrapped: FetchFn = async (input, init) => {
    let url: URL
    let method: string
    try {
      const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      url = new URL(raw, opts.origin)
      method = (init?.method || (typeof input === 'object' && 'method' in input ? input.method : 'GET') || 'GET').toUpperCase()
    } catch {
      return opts.fetch(input, init)
    }
    if (url.origin !== new URL(opts.origin).origin) return opts.fetch(input, init)

    if (method !== 'GET' && method !== 'HEAD') {
      // Any write from this page (API route or server action): data may have changed.
      bypassUntil = now() + MUTATION_BYPASS_MS
      epochsMemo = null
      memory.clear()
      try {
        return await opts.fetch(input, init)
      } finally {
        bypassUntil = now() + MUTATION_BYPASS_MS
        epochsMemo = null
      }
    }

    const headers = new Headers(init?.headers || (typeof input === 'object' && !(input instanceof URL) ? input.headers : undefined))
    const route = method === 'GET' && init?.cache !== 'reload' && !headers.has('x-no-client-cache') ? findCacheRoute(url.pathname, routes) : null
    if (!route) return opts.fetch(input, init)
    try {
      return await cachedGet(url, route, input, init)
    } catch (err) {
      if ((err as any)?.name === 'AbortError') throw err
      return opts.fetch(input, init)
    }
  }

  return { fetch: wrapped, clear: resetAll, stats }
}

// ---------------------------------------------------------------------------------------------
// IndexedDB store + installation into window.fetch (browser only)
// ---------------------------------------------------------------------------------------------

const DB_NAME = 'gp-client-cache'
const STORE_NAME = 'responses'
const VIEWER_KEY = 'gp-client-cache-viewer'

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export function createIndexedDbStore(): CacheStore {
  let dbPromise: Promise<IDBDatabase> | null = null
  const db = () => {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const open = indexedDB.open(DB_NAME, 1)
        open.onupgradeneeded = () => {
          if (!open.result.objectStoreNames.contains(STORE_NAME)) open.result.createObjectStore(STORE_NAME, { keyPath: 'key' })
        }
        open.onsuccess = () => resolve(open.result)
        open.onerror = () => reject(open.error)
      })
    }
    return dbPromise
  }
  const tx = async (mode: IDBTransactionMode) => (await db()).transaction(STORE_NAME, mode).objectStore(STORE_NAME)
  return {
    async get(key) {
      return idbRequest<CacheEntry | undefined>((await tx('readonly')).get(key))
    },
    async put(entry) {
      await idbRequest((await tx('readwrite')).put(entry))
    },
    async clear() {
      await idbRequest((await tx('readwrite')).clear())
    },
    async prune(keep, maxEntries) {
      const store = await tx('readwrite')
      const all = await idbRequest<CacheEntry[]>(store.getAll())
      const kept = all.filter(keep).sort((a, b) => b.savedAt - a.savedAt)
      const keepKeys = new Set(kept.slice(0, maxEntries).map((e) => e.key))
      for (const e of all) if (!keepKeys.has(e.key)) store.delete(e.key)
    },
  }
}

let installed: ReturnType<typeof createClientCache> | null = null

/** Patches window.fetch once. Safe to call more than once and on the server (no-op there). */
export function installClientCache() {
  if (installed || typeof window === 'undefined' || typeof indexedDB === 'undefined') return installed
  const original = window.fetch.bind(window)
  installed = createClientCache({
    fetch: original,
    store: createIndexedDbStore(),
    origin: window.location.origin,
    lastViewer: {
      get: () => {
        try {
          return window.localStorage.getItem(VIEWER_KEY)
        } catch {
          return null
        }
      },
      set: (v) => {
        try {
          window.localStorage.setItem(VIEWER_KEY, v)
        } catch {}
      },
    },
  })
  window.fetch = installed.fetch
  ;(window as any).__gpClientCache = installed // for debugging: __gpClientCache.stats
  return installed
}

/** Removes every locally cached response (call on logout). */
export async function clearClientCache() {
  try {
    window.localStorage.removeItem(VIEWER_KEY)
  } catch {}
  if (installed) await installed.clear()
  else if (typeof indexedDB !== 'undefined') await createIndexedDbStore().clear().catch(() => {})
}
