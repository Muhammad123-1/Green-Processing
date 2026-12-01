import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { canViewSupply } from '@/lib/supplyAuth'
import { loadSupplyAnalyticsData } from '@/lib/supplyAnalyticsService'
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
    const periodParam = searchParams.get('period') || 'year'
    const productId = searchParams.get('productId') ? Number(searchParams.get('productId')) : null
    const canonicalId = searchParams.get('canonicalId') || null
    const supplierId = searchParams.get('supplierId') ? Number(searchParams.get('supplierId')) : null

    const resolved = fromParam && toParam
      ? resolveReportPeriod({ period: 'custom', from: fromParam, to: toParam })
      : resolveReportPeriod({ period: periodParam })

    if (resolved.future) {
      return NextResponse.json({
        period: { from: resolved.from, to: resolved.to, todayStr: resolved.today, isFuture: true },
        kpis: {
          verifiedSpendUzs: 0,
          openPoCount: 0,
          overduePoCount: 0,
          openPrCount: 0,
          receivedByUnit: {},
          overallIncomingDefectRate: null,
          overallInspectedQty: 0,
          overallRejectedQty: 0,
          poDeliveryKpis: {
            eligibleLinesCount: 0,
            otdRatePercent: null,
            otifRatePercent: null,
            fillRatePercent: null,
            avgLeadTimeDays: null,
            leadTimeSampleCount: 0,
          },
        },
        suppliers: [],
        abcAnalysis: { totalVerifiedValue: 0, currency: 'UZS', thresholdPolicyStatus: 'WAITING_FOR_BUSINESS_CONFIRMATION', thresholds: { aCutoffPercent: 80, bCutoffPercent: 95 }, rows: [] },
        supplierComparison: [],
        priceSeries: null,
        finance: {
          openPoCommitmentsByCurrency: {},
          verifiedReceiptValueUzs: 0,
          invoicedTotalUzs: 0,
          invoicePaidTotalUzs: 0,
          cashExpenseTransactionsTotalUzs: 0,
          budgets: [],
          invoices: [],
        },
        drillDownByProduct: [],
      })
    }

    const data = await loadSupplyAnalyticsData({
      from: resolved.from,
      to: resolved.to,
      productId,
      canonicalId,
      supplierId,
    })

    return NextResponse.json(data)
  } catch (error: any) {
    console.error('Supply analytics GET error:', error)
    return NextResponse.json({ error: error?.message || 'Supply analitikasini olishda xatolik' }, { status: 500 })
  }
}
