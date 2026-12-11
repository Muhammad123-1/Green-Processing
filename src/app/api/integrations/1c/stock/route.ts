/**
 * GET /api/integrations/1c/stock (admin, director): warehouse balances as 1C has them now
 * (ONEC_STOCK_REGISTER, default AccumulationRegister_ТоварыНаСкладах, its Balance), with names from the mirror.
 */
import { NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { OneCError, oneCList } from '@/lib/onec/odata'
import { isEntityName, mirroredNames } from '@/lib/onec/sync'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!['ADMIN', 'DIRECTOR'].includes(String(session.role).toUpperCase())) return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 })
  const register = isEntityName(process.env.ONEC_STOCK_REGISTER) ? process.env.ONEC_STOCK_REGISTER! : 'AccumulationRegister_ТоварыНаСкладах'
  let rows: any[]
  try {
    rows = await oneCList<any>(`${register}/Balance()`)
  } catch (e) {
    // some platform versions take it without the brackets
    try {
      rows = await oneCList<any>(`${register}/Balance`)
    } catch {
      const err = e as OneCError
      return NextResponse.json({ error: err.message, status: err.status ?? null }, { status: 502 })
    }
  }
  const keys = rows.flatMap((r) => Object.entries(r).filter(([k, v]) => k.endsWith('_Key') && typeof v === 'string').map(([, v]) => v as string))
  const names = await mirroredNames(keys)
  return NextResponse.json({
    register,
    count: rows.length,
    sample: rows[0] ?? null,
    rows: rows.map((r) => {
      const out: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(r)) {
        if (k.endsWith('_Key')) out[k.slice(0, -4)] = names.get(v as string) ?? v
        else if (k.endsWith('Balance')) out[k] = v
      }
      return out
    }),
  })
}
