import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { canManageSupplyBudget, canViewSupply } from '@/lib/supplyAuth'
import { loadSupplyAnalyticsData, saveSupplyBudget } from '@/lib/supplyAnalyticsService'
import { resolveReportPeriod } from '@/lib/reportPeriod'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canViewSupply(session.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { searchParams } = new URL(req.url)
    const fromParam = searchParams.get('from') || undefined
    const toParam = searchParams.get('to') || undefined
    const resolved = fromParam && toParam
      ? resolveReportPeriod({ period: 'custom', from: fromParam, to: toParam })
      : resolveReportPeriod({ period: 'year' })

    const data = await loadSupplyAnalyticsData({
      from: resolved.from,
      to: resolved.to,
    })

    return NextResponse.json({
      period: data.period,
      finance: data.finance,
    })
  } catch (error: any) {
    console.error('Supply finance GET error:', error)
    return NextResponse.json({ error: error?.message || 'Supply moliya ma’lumotlarini olishda xatolik' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canManageSupplyBudget(session.role)) {
      return NextResponse.json({ error: 'Budjet kiritish faqat Direktor/Admin/Buxgalteriya uchun (RBAC)' }, { status: 403 })
    }

    const body = await req.json()
    if (!body.periodKey || body.approvedAmount === undefined) {
      return NextResponse.json({ error: 'periodKey va approvedAmount majburiy' }, { status: 400 })
    }

    const entry = await saveSupplyBudget(
      {
        periodKey: String(body.periodKey).trim(),
        currency: String(body.currency || 'UZS').toUpperCase(),
        scope: String(body.scope || 'ALL'),
        approvedAmount: Number(body.approvedAmount),
        notes: body.notes ? String(body.notes).trim() : null,
      },
      { id: session.id, name: session.name }
    )

    return NextResponse.json({ budget: entry })
  } catch (error: any) {
    const msg = error?.message || 'Budjet saqlashda xatolik'
    return NextResponse.json({ error: msg }, { status: msg.includes('INVALID_') ? 400 : 500 })
  }
}
