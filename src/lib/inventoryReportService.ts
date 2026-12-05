import { prisma } from './prisma'
import { calculateInventoryReport } from './inventoryReport'
import { ReportPeriod } from './reportPeriod'
import { computeProductLossMetrics } from './productLossMetrics'
import { getCachedComputed, getCachedSlice } from './erpCache'
import {
  calculateStockCoverage,
  calculateStockStatus,
  calculateTheoreticalMaxStock,
} from './warehouseStockMetrics'

/**
 * Loads raw inventory slices independently from the 7-day domain cache.
 * Only a slice whose domain epoch changed (via a write) re-queries PostgreSQL.
 */
export async function loadRawInventorySource(forceFresh = false) {
  const [arrivalsRes, expensesRes, actsRes, productsRes] = await Promise.all([
    getCachedSlice(
      'arrivals',
      () => prisma.shopArrival.findMany({ orderBy: [{ date: 'asc' }, { id: 'asc' }] }),
      { forceFresh }
    ),
    getCachedSlice(
      'expenses',
      () => prisma.shopExpense.findMany({ orderBy: { date: 'asc' } }),
      { forceFresh }
    ),
    getCachedSlice(
      'acts',
      () => prisma.incomingRawMaterialAct.findMany({ orderBy: [{ actDate: 'desc' }, { id: 'desc' }] }),
      { forceFresh }
    ),
    getCachedSlice(
      'products',
      () =>
        prisma.product.findMany({
          select: {
            id: true,
            name: true,
            type: true,
            isActive: true,
            unit: true,
            maxStorageDays: true,
            shelfLifeDays: true,
            minStockLevel: true,
            maxRecommendedStock: true,
          },
          orderBy: { id: 'asc' },
        }),
      { forceFresh }
    ),
  ])

  return {
    arrivals: arrivalsRes.data,
    expenses: expensesRes.data,
    acts: actsRes.data,
    products: productsRes.data,
  }
}

export async function loadInventoryReport(period: ReportPeriod, options?: { forceFresh?: boolean }) {
  if (period.future) return calculateInventoryReport({ arrivals: [], expenses: [], acts: [] }, period)
  const forceFresh = options?.forceFresh === true
  const cacheKey = `invReport:${period.today}|${period.from || ''}|${period.to}|${period.asOf}`

  const res = await getCachedComputed(
    cacheKey,
    ['arrivals', 'expenses', 'acts', 'products'],
    async () => {
      const raw = await loadRawInventorySource(forceFresh)
      const cutoff = period.to
      const arrivals = raw.arrivals.filter((a) => a.date <= cutoff)
      const expenses = raw.expenses.filter((e) => e.date <= cutoff)
      const acts = raw.acts.filter((a) => a.actDate <= cutoff)
      return calculateInventoryReport({ arrivals, expenses, acts, products: raw.products }, period)
    },
    { forceFresh }
  )

  return res.data
}

export function inventoryTable(report: Awaited<ReturnType<typeof loadInventoryReport>>) {
  if (!report.hasData) return null
  const { period, items, totals } = report
  const start = period.from || items.map(i => i.anchor?.slice(0, 10)).filter(Boolean).sort()[0] || period.to
  return { id: `${start}_${period.requestedTo}`, type: start === period.requestedTo ? 'daily' : 'weekly', title: `${start} — ${period.requestedTo}`, startDate: start, endDate: period.requestedTo, asOf: period.asOf, sheetName: period.to.slice(0, 7), items, vegetableCount: items.filter(i => i.category === 'PRIMARY').length, totalVegetables: totals, boxes: null, hypochlorite: null, grandTotalSum: totals.sum, notes: [report.methodology, `Hisobot ${period.asOf} gacha.`, `Oxirgi kirim: ${report.freshness.lastInflowDate || 'noma’lum'}; chiqim: ${report.freshness.lastOutflowDate || 'noma’lum'}; kunlik hisobot: ${report.freshness.lastSourceReportDate || 'noma’lum'}; yakunlangan qoldiq: ${report.freshness.lastCompletedSnapshotDate || 'noma’lum'}.`, `Tasdiqlangan mahsulotlar: ${report.reliability.verifiedProducts}/${report.reliability.totalProducts}; qiymati hisoblanadiganlar: ${report.reliability.knownValueProducts}/${report.reliability.totalProducts}; ${report.reliability.completeValue ? 'JAMI to‘liq' : 'JAMI noma’lum'}; qisman summa: ${report.reliability.partialKnownValue ?? 'noma’lum'}.`, ...report.issues.map(i => `${i.code}: ${i.productId || ''} ${i.date || ''} ${i.message}${i.difference !== undefined ? ` (farq: ${i.difference})` : ''}`)], isLiveDb: true }
}

/** Shared inventory fields for the existing executive UI; unrelated QC fields are preserved. */
export function inventoryProductBalances(report: Awaited<ReturnType<typeof loadInventoryReport>>, existing: any[] = []): any[] {
  return report.items.map(item => {
    const old = existing.find(p => p.canonicalId === item.canonicalId) || {}
    const configured = item.configuration
    const storageDays = configured?.maxStorageDays ?? configured?.shelfLifeDays ?? null
    const coverage = calculateStockCoverage({
      currentStock: item.endStock,
      avgWeeklyConsumption: item.weeklyAvg,
      consumptionReliable: item.consumptionDiagnostics?.reliable,
    })
    const maxStock = calculateTheoreticalMaxStock({
      avgDailyConsumption: coverage.avgDailyConsumption,
      maxStorageDays: storageDays,
      approvedMaxRecommendedStock: configured?.maxRecommendedStock ?? null,
    })
    const inventoryStatus = calculateStockStatus({
      currentStock: item.endStock,
      minStockLevel: configured?.minStockLevel ?? null,
      maxRecommendedStock: configured?.maxRecommendedStock ?? null,
      maxStorageDays: storageDays,
      coverageDays: coverage.days,
    })
    const outputKg = report.outputs.some(o => o.productId === item.canonicalId) ? report.outputs.filter(o => o.productId === item.canonicalId).reduce<number | null>((n, o) => n === null || o.quantity === null ? null : n + o.quantity, 0) : null
    const totalAvailableRawKg = item.startStock === null || item.inflow === null ? null : item.startStock + item.inflow
    const stages = old.stages || { incoming: { defectKg: 0, reasons: {}, suppliers: {} }, processing: { techWasteKg: 0, defectKg: 0, reasons: {} }, storage: { defectKg: 0, reasons: {} } }
    // Loss and yield come from the consumption/output shown in this row (not from a second parse of the
    // daily reports), so a row never pairs "output unknown" with a yield of 165% or a loss of 100%.
    const loss = computeProductLossMetrics({
      consumedKg: item.outflow,
      outputKg,
      availableRawKg: totalAvailableRawKg,
      loggedTechWasteKg: old.loggedTechWasteKg ?? 0,
      actualDefectKg: old.actualDefectKg ?? 0,
      processingDefectKg: stages.processing?.defectKg ?? 0,
      standardLossPercent: old.standardLossPercent ?? null,
      criticalThreshold: old.lossCriticalThreshold ?? null,
    })
    return {
      actualDefectKg: 0, standardLossPercent: null,
      ...old,
      techWasteKg: loss.techWasteKg,
      yieldPercent: loss.productionYieldPercent,
      productionYieldPercent: loss.productionYieldPercent,
      stockRelativeOutputPercent: loss.stockRelativeOutputPercent,
      actualLossPercent: loss.actualLossPercent,
      actualDefectPercent: loss.actualDefectPercent,
      variancePercent: loss.variancePercent,
      outputExceedsConsumption: loss.outputExceedsConsumption,
      stages: { ...stages, processing: { ...stages.processing, techWasteKg: loss.techWasteKg } },
      outputKg,
      productName: item.name, canonicalId: item.canonicalId, category: item.category, unit: item.unit,
      approvedMaxStorageDays: storageDays,
      minStockThresholdKg: configured?.minStockLevel ?? null,
      maxRecommendedInventoryKg: maxStock.value,
      maxRecommendedSource: maxStock.source,
      openingStockKg: item.startStock, inflowKg: item.inflow, consumedKg: item.outflow, kitchenTransferKg: item.kitchenTransfer,
      currentStockKg: item.endStock, inventoryValue: item.sum, unitCost: item.price,
      avgWeeklyConsumptionKg: item.weeklyAvg, avgDailyConsumptionKg: coverage.avgDailyConsumption,
      stockCoverageWeeks: coverage.weeks, stockCoverageDays: coverage.days, coverageState: coverage.state,
      operationalDaysCount: item.observedDays, inventoryDetails: item,
      inventoryStatus,
      status: item.endStock !== null && item.endStock < 0 ? 'CRITICAL' : loss.lossStatus,
      totalAvailableRawKg,
      auditIssues: report.issues.filter(i => i.productId === item.canonicalId),
    }
  })
}
