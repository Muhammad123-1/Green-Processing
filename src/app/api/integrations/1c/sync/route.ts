/**
 * 1C → our database (OneCObject), by Ref_Key, no duplicates.
 *   POST {entities?: string[], from?, to?}  admin / director, from Settings
 *   GET                                       Vercel cron (Authorization: Bearer CRON_SECRET), nightly
 */
import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { oneCConfig } from '@/lib/onec/odata'
import { isEntityName, syncEntities, syncEntity } from '@/lib/onec/sync'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

const isYmd = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)

function isCron(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  return Boolean(secret && secret.length >= 16 && req.headers.get('authorization') === `Bearer ${secret}`)
}

async function runAll(entities: string[], opts: { from?: string; to?: string; trigger: 'manual' | 'cron'; userId?: number | null }) {
  const results = []
  for (const e of entities) results.push(await syncEntity(e, opts)) // one by one: 1C serves one licence
  return results
}

export async function GET(request: NextRequest) {
  if (!isCron(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!oneCConfig()) return NextResponse.json({ ok: false, skipped: '1C ulanishi sozlanmagan' })
  const results = await runAll(syncEntities(), { trigger: 'cron' })
  return NextResponse.json({ ok: results.every((r) => r.ok), results })
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!['ADMIN', 'DIRECTOR'].includes(String(session.role).toUpperCase())) return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 })
  if (!oneCConfig()) return NextResponse.json({ error: '1C ulanishi sozlanmagan: ONEC_ODATA_URL, ONEC_ODATA_USER, ONEC_ODATA_PASSWORD' }, { status: 400 })
  const body = await request.json().catch(() => ({}))
  const asked: unknown[] = Array.isArray(body?.entities) ? body.entities : []
  const bad = asked.filter((e) => !isEntityName(e))
  if (bad.length) return NextResponse.json({ error: `Noto'g'ri obyekt nomi: ${bad.join(', ')}` }, { status: 400 })
  const entities = asked.length ? (asked as string[]) : syncEntities()
  const results = await runAll(entities, {
    from: isYmd(body?.from) ? body.from : undefined,
    to: isYmd(body?.to) ? body.to : undefined,
    trigger: 'manual',
    userId: Number(session.id) || null,
  })
  return NextResponse.json({ ok: results.every((r) => r.ok), results })
}
