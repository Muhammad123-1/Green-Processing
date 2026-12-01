import { prisma } from './prisma'
import { calculateInventoryReport } from './inventoryReport'
import { ReportPeriod } from './reportPeriod'
import {
  calculateStockCoverage,
  calculateStockStatus,
  calculateTheoreticalMaxStock,
} from './warehouseStockMetrics'

export async function loadInventoryReport(period: ReportPeriod) {
  if (period.future) return calculateInventoryReport({ arrivals: [], expenses: [], acts: [] }, period)
  // One repeatable database snapshot; historical rows before `from` establish opening stock.
  return prisma.$transaction(async tx => {
    const [arrivals, expenses, acts, products] = await Promise.all([
      tx.shopArrival.findMany({ where: { date: { lte: period.to } }, orderBy: [{ date: 'asc' }, { id: 'asc' }] }),
      tx.shopExpense.findMany({ where: { date: { lte: period.to } }, orderBy: { date: 'asc' } }),
      tx.incomingRawMaterialAct.findMany({ where: { actDate: { lte: period.to } } }),
      tx.product.findMany({ select: { id: true, name: true, type: true, isActive: true, unit: true, maxStorageDays: true, shelfLifeDays: true, minStockLevel: true, maxRecommendedStock: true }, orderBy: { id: 'asc' } }),
    ])
    return calculateInventoryReport({ arrivals, expenses, acts, products }, period)
  }, { isolationLevel: 'RepeatableRead', timeout: 120000 })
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
    return {
      techWasteKg: 0, actualDefectKg: 0,
      standardLossPercent: null, actualLossPercent: null, actualDefectPercent: null, yieldPercent: null, variancePercent: null,
      stages: { incoming: { defectKg: 0, reasons: {}, suppliers: {} }, processing: { techWasteKg: 0, defectKg: 0, reasons: {} }, storage: { defectKg: 0, reasons: {} } },
      ...old,
      outputKg: report.outputs.some(o => o.productId === item.canonicalId) ? report.outputs.filter(o => o.productId === item.canonicalId).reduce<number | null>((n, o) => n === null || o.quantity === null ? null : n + o.quantity, 0) : null,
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
      status: item.endStock === null ? 'NO_DATA' : item.endStock < 0 ? 'CRITICAL' : old.status || 'NO_DATA',
      totalAvailableRawKg: item.startStock === null || item.inflow === null ? null : item.startStock + item.inflow,
      auditIssues: report.issues.filter(i => i.productId === item.canonicalId),
    }
  })
}
