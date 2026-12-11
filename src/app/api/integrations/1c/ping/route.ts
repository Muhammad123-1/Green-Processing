/**
 * GET /api/integrations/1c/ping (admin, director): is 1C reachable with our settings, and what does it
 * publish over OData (catalogs, documents, registers we may read).
 */
import { NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { OneCError, listEntitySets, oneCConfig } from '@/lib/onec/odata'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!['ADMIN', 'DIRECTOR'].includes(String(session.role).toUpperCase())) return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 })
  const cfg = oneCConfig()
  if (!cfg) return NextResponse.json({ ok: false, configured: false, error: '1C ulanishi sozlanmagan: ONEC_ODATA_URL, ONEC_ODATA_USER, ONEC_ODATA_PASSWORD' })
  const started = Date.now()
  try {
    const names = await listEntitySets()
    const group = (prefix: string) => names.filter((n) => n.startsWith(prefix))
    return NextResponse.json({
      ok: true,
      configured: true,
      url: cfg.url.replace(/\/\/[^/]*@/, '//'),
      ms: Date.now() - started,
      count: names.length,
      catalogs: group('Catalog_'),
      documents: group('Document_'),
      registers: names.filter((n) => /^(AccumulationRegister|InformationRegister|AccountingRegister)_/.test(n)),
    })
  } catch (e) {
    const err = e as OneCError
    return NextResponse.json({ ok: false, configured: true, ms: Date.now() - started, status: err.status ?? null, error: err.message }, { status: 502 })
  }
}
