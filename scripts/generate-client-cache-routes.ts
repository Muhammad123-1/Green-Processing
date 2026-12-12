/**
 * Generates src/lib/clientCacheRoutes.generated.ts: which GET /api routes the browser may keep in
 * its local cache, and which server cache domains (src/lib/erpCache.ts) each one depends on.
 *
 * For every route.ts with a GET handler it follows the route's imports (@/… and relative) and
 * collects every Prisma model read in that code. A route is left OUT of the client cache when its
 * data can change without a cache-epoch bump, i.e. when its code:
 *   - reads a table that some code writes with raw SQL ($executeRaw bypasses the epoch hook),
 *   - calls fetch() (external data), touches the file system, or
 *   - reaches Prisma models dynamically (prisma[...]), so its reads cannot be listed.
 *
 * Run after adding/changing API routes:  npx tsx scripts/generate-client-cache-routes.ts
 */
import fs from 'node:fs'
import path from 'node:path'
import { resolveCacheDomainsForPrismaWrite, type CacheDomain } from '../src/lib/erpCache'

const ROOT = process.cwd()
const SRC = path.join(ROOT, 'src')
const API = path.join(SRC, 'app', 'api')
const OUT = path.join(SRC, 'lib', 'clientCacheRoutes.generated.ts')

// Never cached on the client regardless of analysis.
const ALWAYS_EXCLUDED = [
  /^\/api\/cache\//, // the validator itself
  /^\/api\/auth\//,
  /^\/api\/cron\//,
  /^\/api\/chat/, // live chat
  /^\/api\/supplier-portal\/chat/,
  /^\/api\/notifications/,
  /^\/api\/chain\//, // deadlines and role-dependent answers (blind weighing): always fresh
  /^\/api\/transfers/,
  /^\/api\/me\/pin/,
  /^\/api\/hr(\/|$)/, // salaries and phones: HR and director only, never kept in a shared browser cache
  /^\/api\/receiving(\/|$)/, // purchase prices are hidden from the warehouse: role-dependent answer
  /export/, // file downloads
  /^\/api\/backup/,
  /^\/api\/upload/,
]

const schema = fs.readFileSync(path.join(ROOT, 'prisma', 'schema.prisma'), 'utf-8')
const MODELS = [...schema.matchAll(/^model\s+(\w+)\s*\{/gm)].map((m) => m[1])
const MODEL_SET = new Set(MODELS)
const camel = (m: string) => m[0].toLowerCase() + m.slice(1)
const CAMEL_TO_MODEL = new Map(MODELS.map((m) => [camel(m), m]))

const READ_OPS = 'findMany|findFirst|findUnique|findFirstOrThrow|findUniqueOrThrow|count|aggregate|groupBy'
const MODEL_READ_RE = new RegExp(`\\.(${MODELS.map(camel).join('|')})\\s*\\.\\s*(?:${READ_OPS})\\b`, 'g')
const RAW_TABLE_READ_RE = /\b(?:FROM|JOIN)\s+"?(\w+)"?/gi
// Data writes only (CREATE TABLE IF NOT EXISTS creates an empty table and changes no data).
const RAW_WRITE_RE = /\b(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM|TRUNCATE)\s+"(\w+)"/gi
const RAW_DYNAMIC_WRITE_RE = /\b(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM|TRUNCATE)\s+"\$\{/i

function listFiles(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) listFiles(p, out)
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p)
  }
  return out
}

function resolveImport(from: string, spec: string): string | null {
  let base: string
  if (spec.startsWith('@/')) base = path.join(SRC, spec.slice(2))
  else if (spec.startsWith('.')) base = path.resolve(path.dirname(from), spec)
  else return null
  for (const c of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c
  }
  return null
}

const source = new Map<string, string>()
const read = (f: string) => {
  if (!source.has(f)) source.set(f, fs.readFileSync(f, 'utf-8'))
  return source.get(f)!
}
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1')

function closure(entry: string): string[] {
  const seen = new Set<string>()
  const stack = [entry]
  while (stack.length) {
    const f = stack.pop()!
    if (seen.has(f)) continue
    seen.add(f)
    const text = read(f)
    for (const m of text.matchAll(/(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      const r = resolveImport(f, m[1] || m[2])
      if (r && !seen.has(r)) stack.push(r)
    }
  }
  return [...seen]
}

// Tables written with raw SQL somewhere without bumping cache epochs. A raw write is covered when its
// route exports handlers wrapped in withRawWriteBump(RAW_WRITE_TABLES, ...) listing that table.
const rawWrittenTables = new Set<string>()
for (const f of listFiles(SRC)) {
  const text = stripComments(read(f))
  const rel = path.relative(ROOT, f)
  if (/new\s+PrismaClient\s*\(/.test(text) && !rel.endsWith(path.join('lib', 'prisma.ts'))) {
    throw new Error(`${rel} creates its own PrismaClient: its writes skip the cache hook. Use '@/lib/prisma'.`)
  }
  if (!/\$executeRaw|\$queryRaw/.test(text)) continue
  const listed = /withRawWriteBump\(/.test(text)
    ? new Set([...(text.match(/RAW_WRITE_TABLES\s*=\s*\[([^\]]*)\]/)?.[1] || '').matchAll(/['"](\w+)['"]/g)].map((m) => m[1]))
    : new Set<string>()
  if (RAW_DYNAMIC_WRITE_RE.test(text) && listed.size === 0) {
    throw new Error(`${rel} writes to a dynamic table name with raw SQL and is not wrapped in withRawWriteBump`)
  }
  for (const m of text.matchAll(RAW_WRITE_RE)) if (!listed.has(m[1])) rawWrittenTables.add(m[1])
}

function urlPattern(routeFile: string): { url: string; regex: string } {
  const rel = path.relative(API, path.dirname(routeFile)).split(path.sep).filter(Boolean)
  const url = '/api' + (rel.length ? '/' + rel.join('/') : '')
  const regex =
    '^' +
    ('/api' + (rel.length ? '/' + rel.map((s) => (/^\[.*\]$/.test(s) ? '[^/]+' : s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('/') : '')) +
    '/?$'
  return { url, regex }
}

const SETTING_DOMAINS: CacheDomain[] = ['settings', 'production', 'products', 'director']

const cacheable: Array<{ url: string; regex: string; domains: CacheDomain[] }> = []
const excluded: Array<{ url: string; reason: string }> = []

for (const routeFile of listFiles(API).filter((f) => path.basename(f) === 'route.ts')) {
  const text = read(routeFile)
  if (!/export\s+(async\s+)?function\s+GET\b|export\s+const\s+GET\b/.test(text)) continue
  const { url, regex } = urlPattern(routeFile)
  if (ALWAYS_EXCLUDED.some((r) => r.test(url))) {
    excluded.push({ url, reason: 'always excluded (live/file/auth)' })
    continue
  }

  const models = new Set<string>()
  const reasons: string[] = []
  // A GET that writes (seeding, syncing, auto-creating rows) must reach the server every time.
  const getBody = (() => {
    const code = stripComments(text)
    const start = code.search(/export\s+(async\s+)?function\s+GET\b|export\s+const\s+GET\b/)
    const rest = code.slice(start)
    const end = rest.slice(1).search(/\n(?:export\s|async\s+function\s|function\s|const\s|let\s)/)
    return end >= 0 ? rest.slice(0, end + 1) : rest
  })()
  if (/\.(?:create|createMany|update|updateMany|upsert|delete|deleteMany)\s*\(\s*\{|\$executeRaw|ensureTableAndSeed\s*\(/.test(getBody)) {
    reasons.push('GET handler writes to the database')
  }
  for (const f of closure(routeFile)) {
    const code = stripComments(read(f))
    const rel = path.relative(ROOT, f)
    for (const m of code.matchAll(MODEL_READ_RE)) models.add(CAMEL_TO_MODEL.get(m[1])!)
    if (/\$queryRaw/.test(code)) for (const m of code.matchAll(RAW_TABLE_READ_RE)) if (m[1] !== 'information_schema') models.add(m[1])
    if (/\bprisma\s*\[|\btx\s*\[/.test(code)) reasons.push(`dynamic model access in ${rel}`)
    if (/(^|[^.\w])fetch\s*\(/.test(code)) reasons.push(`external fetch in ${rel}`)
    if (/from\s+['"](?:node:)?fs(?:\/promises)?['"]|require\(\s*['"](?:node:)?fs['"]\s*\)/.test(code)) reasons.push(`file system in ${rel}`)
  }
  for (const m of models) if (rawWrittenTables.has(m)) reasons.push(`reads ${m}, which is written with raw SQL`)

  if (reasons.length) {
    excluded.push({ url, reason: [...new Set(reasons)].join('; ') })
    continue
  }
  const domains = new Set<CacheDomain>()
  for (const m of models) {
    if (m === 'Setting') SETTING_DOMAINS.forEach((d) => domains.add(d))
    else if (MODEL_SET.has(m)) resolveCacheDomainsForPrismaWrite(m, {}).forEach((d) => domains.add(d))
    else domains.add('operations')
  }
  // Every handler reads the session user, and nothing has been found for a route that reads nothing:
  // keep it out rather than cache it forever.
  if (domains.size === 0) {
    excluded.push({ url, reason: 'no database reads found' })
    continue
  }
  cacheable.push({ url, regex, domains: [...domains].sort() })
}

cacheable.sort((a, b) => a.url.localeCompare(b.url))
excluded.sort((a, b) => a.url.localeCompare(b.url))

const body = `// GENERATED by scripts/generate-client-cache-routes.ts — do not edit by hand.
import type { CacheDomain } from './erpCache'

export interface ClientCacheRoute {
  url: string
  pattern: RegExp
  domains: CacheDomain[]
}

/** GET /api routes the browser may keep locally, with the cache domains their data depends on. */
export const CLIENT_CACHE_ROUTES: ClientCacheRoute[] = [
${cacheable.map((c) => `  { url: ${JSON.stringify(c.url)}, pattern: /${c.regex.replace(/\//g, '\\/')}/, domains: ${JSON.stringify(c.domains)} },`).join('\n')}
]

/** Routes deliberately not cached on the client, and why. */
export const CLIENT_CACHE_EXCLUDED: Array<{ url: string; reason: string }> = ${JSON.stringify(excluded, null, 2)}
`
fs.writeFileSync(OUT, body, 'utf-8')
console.log(`cacheable: ${cacheable.length}, excluded: ${excluded.length}`)
console.log('raw-written tables without a cache bump:', [...rawWrittenTables].join(', ') || '-')
for (const e of excluded) console.log('  -', e.url, '::', e.reason)
