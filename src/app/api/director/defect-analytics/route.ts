import { NextRequest, NextResponse } from 'next/server'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import { getSession } from '@/app/actions/auth'
import { prisma } from '@/lib/prisma'
import { resolveReportPeriod, ReportInputError } from '@/lib/reportPeriod'
import { loadProductTranslationCatalog } from '@/lib/productTranslationsStore'
import { buildDefectAnalytics } from '@/lib/defectAnalyticsService'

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

    const hasBound = Boolean(reportPeriod.from || reportPeriod.requestedTo)
    const instantWhere = hasBound
      ? {
          ...(reportPeriod.startInstant ? { gte: reportPeriod.startInstant } : {}),
          lt: reportPeriod.endExclusive,
        }
      : undefined
    const stringRange = {
      ...(reportPeriod.from ? { gte: reportPeriod.from } : {}),
      lte: reportPeriod.to,
    }

    const [
      wastageLogs,
      defectLogs,
      inspections,
      incomingActs,
      shopArrivals,
      shopExpenses,
      inventoryBatches,
      productsCatalog,
      translationCatalog,
    ] = await Promise.all([
      prisma.executiveWastageLog.findMany({
        where: { isCancelled: false, incidentDate: stringRange },
        orderBy: { incidentDate: 'desc' },
      }),
      prisma.defectLog.findMany({
        where: instantWhere ? { createdAt: instantWhere } : {},
        include: {
          product: { select: { id: true, name: true, unit: true } },
          supplier: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.inspection.findMany({
        where: instantWhere ? { inspectionDate: instantWhere } : {},
        include: {
          product: { select: { id: true, name: true, unit: true } },
          supplier: { select: { id: true, name: true } },
        },
        orderBy: { inspectionDate: 'desc' },
      }),
      prisma.incomingRawMaterialAct.findMany({
        where: { actDate: stringRange },
        orderBy: { actDate: 'desc' },
      }),
      // up to the period end without a lower bound: daily brak is tied to deliveries by FIFO, and the period
      // starts with stock delivered earlier (the service counts only in-period days and arrivals)
      prisma.shopArrival.findMany({
        where: { date: { lte: reportPeriod.to } },
        orderBy: [{ date: 'asc' }, { id: 'asc' }],
      }),
      prisma.shopExpense.findMany({
        where: { date: { lte: reportPeriod.to } },
        orderBy: { date: 'asc' },
      }),
      prisma.inventoryBatch.findMany({
        where: { receivedAt: { lt: reportPeriod.endExclusive } },
        include: {
          product: { select: { id: true, name: true, unit: true } },
          supplier: { select: { id: true, name: true } },
        },
      }),
      prisma.product.findMany({
        where: { isActive: true },
        select: { id: true, name: true, unit: true },
      }),
      loadProductTranslationCatalog(),
    ])

    const analytics = buildDefectAnalytics({
      wastageLogs,
      defectLogs,
      inspections,
      incomingActs,
      shopArrivals,
      shopExpenses,
      inventoryBatches,
      productsCatalog,
      translationCatalog,
      from: reportPeriod.from,
      to: reportPeriod.to,
      todayStr: reportPeriod.today,
    })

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
