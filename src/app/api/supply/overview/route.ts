import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { canViewSupply } from '@/lib/supplyAuth'
import { buildSupplyOverviewWithAlerts } from '@/lib/supplyAnalyticsService'
import { tashkentDate } from '@/lib/reportPeriod'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!canViewSupply(session.role)) {
      return NextResponse.json({ error: 'Ruxsat yo‘q (RBAC)' }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const asOf = searchParams.get('asOf') || tashkentDate()
    const data = await buildSupplyOverviewWithAlerts(asOf)

    return NextResponse.json(data)
  } catch (error: any) {
    console.error('Supply overview GET error:', error)
    return NextResponse.json({ error: error?.message || 'Supply overview yuklashda xatolik' }, { status: 500 })
  }
}
