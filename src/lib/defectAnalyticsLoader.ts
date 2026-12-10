import { prisma } from './prisma'
import { loadProductTranslationCatalog } from './productTranslationsStore'
import { buildDefectAnalytics } from './defectAnalyticsService'
import type { resolveReportPeriod } from './reportPeriod'

/** Loads what the brak analytics of a period needs and builds it (GET /api/director/defect-analytics). */
export async function loadDefectAnalytics(reportPeriod: ReturnType<typeof resolveReportPeriod>) {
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
  return analytics
}
