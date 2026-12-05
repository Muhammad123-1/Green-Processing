import test from 'node:test'
import assert from 'node:assert/strict'

import { createClientCache, MAX_AGE_MS, MUTATION_BYPASS_MS, type CacheEntry, type CacheStore } from '../src/lib/clientCache'
import { CLIENT_CACHE_ROUTES, CLIENT_CACHE_EXCLUDED } from '../src/lib/clientCacheRoutes.generated'

const ORIGIN = 'http://app.test'
const routes = [{ url: '/api/products', pattern: /^\/api\/products\/?$/, domains: ['products' as const, 'arrivals' as const] }]

function memoryStore(): CacheStore & { map: Map<string, CacheEntry> } {
  const map = new Map<string, CacheEntry>()
  return {
    map,
    async get(k) { return map.get(k) },
    async put(e) { map.set(e.key, e) },
    async clear() { map.clear() },
    async prune(keep) { for (const [k, e] of map) if (!keep(e)) map.delete(k) },
  }
}

function server() {
  const s = { epochs: { products: 1, arrivals: 1, supply: 1 } as Record<string, number>, viewer: 'u1:SUPPLY', calls: [] as string[], body: 'v1' }
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, ORIGIN)
    const method = (init?.method || 'GET').toUpperCase()
    s.calls.push(`${method} ${url.pathname}${url.search}`)
    if (url.pathname === '/api/cache/epochs') return Response.json({ epochs: s.epochs, viewer: s.viewer })
    if (method !== 'GET') { s.epochs.products++; return Response.json({ ok: true }) }
    if (url.pathname === '/api/fail') return new Response('x', { status: 500 })
    return Response.json({ data: s.body, path: url.pathname })
  }
  return { s, fetch }
}

const routeCalls = (s: { calls: string[] }) => s.calls.filter((c) => !c.includes('/api/cache/epochs')).length

function setup(clock = { t: Date.UTC(2026, 11, 5, 6) }) {
  const { s, fetch } = server()
  const store = memoryStore()
  let last: string | null = null
  const cache = createClientCache({ fetch, store, origin: ORIGIN, now: () => clock.t, routes, lastViewer: { get: () => last, set: (v) => { last = v } } })
  return { s, store, cache, clock }
}

test('second identical GET is served locally; route not called again', async () => {
  const { s, cache, clock } = setup()
  assert.equal((await (await cache.fetch('/api/products?includeStock=1')).json()).data, 'v1')
  await new Promise((r) => setTimeout(r, 0))
  clock.t += 60_000
  const res = await cache.fetch('/api/products?includeStock=1')
  assert.equal(res.headers.get('x-client-cache'), 'hit')
  assert.equal((await res.json()).data, 'v1')
  assert.equal(routeCalls(s), 1)
})

test('a change in one of the route domains (another user wrote) refetches', async () => {
  const { s, cache, clock } = setup()
  await (await cache.fetch('/api/products')).json()
  await new Promise((r) => setTimeout(r, 0))
  s.epochs.arrivals++
  s.body = 'v2'
  clock.t += 60_000
  assert.equal((await (await cache.fetch('/api/products')).json()).data, 'v2')
  assert.equal(routeCalls(s), 2)
})

test('a change in an unrelated domain keeps the cached response', async () => {
  const { s, cache, clock } = setup()
  await (await cache.fetch('/api/products')).json()
  await new Promise((r) => setTimeout(r, 0))
  s.epochs.supply++
  clock.t += 60_000
  await cache.fetch('/api/products')
  assert.equal(routeCalls(s), 1)
})

test('a write from this tab bypasses the cache for a moment', async () => {
  const { s, cache, clock } = setup()
  await (await cache.fetch('/api/products')).json()
  await new Promise((r) => setTimeout(r, 0))
  await cache.fetch('/api/products', { method: 'POST', body: '{}' })
  clock.t += 1000
  await cache.fetch('/api/products')
  assert.equal(routeCalls(s), 3)
  clock.t += MUTATION_BYPASS_MS + 1
})

test('another viewer never gets the stored response and the store is wiped', async () => {
  const { s, cache, store, clock } = setup()
  await (await cache.fetch('/api/products')).json()
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(store.map.size, 1)
  s.viewer = 'u2:WAREHOUSE'
  clock.t += 60_000
  const res = await cache.fetch('/api/products')
  assert.equal(res.headers.get('x-client-cache'), null)
  assert.equal(routeCalls(s), 2)
  assert.ok([...store.map.values()].every((e) => e.viewer === 'u2:WAREHOUSE'))
})

test('entries expire after MAX_AGE_MS and at Tashkent midnight', async () => {
  const { s, cache, clock } = setup()
  await (await cache.fetch('/api/products')).json()
  await new Promise((r) => setTimeout(r, 0))
  clock.t += MAX_AGE_MS + 1
  await (await cache.fetch('/api/products')).json()
  assert.equal(routeCalls(s), 2)

  const c2 = setup({ t: Date.UTC(2026, 11, 5, 18, 55) }) // 23:55 in Tashkent
  await (await c2.cache.fetch('/api/products')).json()
  await new Promise((r) => setTimeout(r, 0))
  c2.clock.t += 10 * 60_000 // 00:05 next day
  await c2.cache.fetch('/api/products')
  assert.equal(routeCalls(c2.s), 2)
})

test('non-listed routes, errors and signed-out state are never cached', async () => {
  const { s, cache, store } = setup()
  await cache.fetch('/api/chat')
  await cache.fetch('/api/chat')
  assert.equal(routeCalls(s), 2)
  s.viewer = ''
  await cache.fetch('/api/products')
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(store.map.size, 0)
})

test('generated route list: core pages cached, live/raw-written ones excluded', () => {
  const cached = new Set(CLIENT_CACHE_ROUTES.map((r) => r.url))
  for (const u of ['/api/products', '/api/supply/dashboard', '/api/shop-report', '/api/director/executive']) assert.ok(cached.has(u), u)
  const excluded = new Set(CLIENT_CACHE_EXCLUDED.map((r) => r.url))
  for (const u of ['/api/cache/epochs', '/api/chat', '/api/notifications', '/api/telegram/webhook', '/api/seed-users']) assert.ok(excluded.has(u), u)
  for (const r of CLIENT_CACHE_ROUTES) assert.ok(r.domains.length > 0, r.url)
})
