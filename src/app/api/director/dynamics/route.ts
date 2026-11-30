import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { loadInventoryDynamics } from '@/lib/inventoryDynamics'
import { resolveReportPeriod, ReportInputError } from '@/lib/reportPeriod'

export const dynamic = 'force-dynamic'
export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session || !['DIRECTOR', 'ADMIN'].includes(session.role)) return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })
    const p = req.nextUrl.searchParams
    const data = await loadInventoryDynamics(resolveReportPeriod({ from: p.get('from'), to: p.get('to'), period: p.get('period') }))
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error: any) {
    return NextResponse.json({ error: error instanceof ReportInputError ? error.message : 'Dinamika yuklanmadi' }, { status: error instanceof ReportInputError ? 400 : 500 })
  }
}
