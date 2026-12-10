import { NextRequest, NextResponse } from 'next/server'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import { getSession } from '@/app/actions/auth'
import { resolveReportPeriod, ReportInputError } from '@/lib/reportPeriod'
import { loadDefectAnalytics } from '@/lib/defectAnalyticsLoader'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session || !['DIRECTOR', 'ADMIN'].includes(session.role)) {
      return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const fromParam = searchParams.get('from') || searchParams.get('dateFrom') || ''
    const toParam = searchParams.get('to') || searchParams.get('dateTo') || ''
    const periodParam = searchParams.get('period') || (fromParam || toParam ? 'custom' : 'all')

    const reportPeriod = resolveReportPeriod({
      from: fromParam || undefined,
      to: toParam || undefined,
      period: periodParam,
    })

    if (reportPeriod.future) {
      return NextResponse.json(
        {
          success: true,
          selectedPeriod: { from: reportPeriod.from || null, to: reportPeriod.requestedTo },
          effectivePeriod: { from: reportPeriod.from || null, to: reportPeriod.to },
          generatedAt: new Date().toISOString(),
          isFuture: true,
          hasData: false,
          kpis: {
            kg: {
              incomingDefectQty: 0,
              incomingBaseQty: 0,
              incomingDefectRate: null,
              productionDefectQty: 0,
              productionBaseQty: 0,
              productionDefectRate: null,
              techWasteQty: 0,
              techWasteRate: null,
              storageDefectQty: 0,
              storageBaseQty: 0,
              storageDefectRate: null,
              totalConfirmedDefectQty: 0,
            },
            dona: { totalDefectQty: 0, actsCount: 0 },
            totalActsCount: 0,
          },
          products: [],
          totalRecords: 0,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const analytics = await loadDefectAnalytics(reportPeriod)

    return NextResponse.json(
      {
        success: true,
        isFuture: false,
        hasData: analytics.totalRecords > 0,
        generatedAt: new Date().toISOString(),
        effectivePeriod: { from: reportPeriod.from || null, to: reportPeriod.to },
        ...analytics,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error: any) {
    if (error instanceof ReportInputError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    return serverErrorResponse(error, 'GET /api/director/defect-analytics failed')
  }
}
