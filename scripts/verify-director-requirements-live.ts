import { prisma } from '../src/lib/prisma'
import { loadInventoryReport, inventoryProductBalances } from '../src/lib/inventoryReportService'
import { resolveReportPeriod, tashkentDate } from '../src/lib/reportPeriod'
import { extractDeduplicatedPurchaseReceipts, calculateProductPriceAnalytics } from '../src/lib/priceAnalyticsService'
import { buildDefectAnalytics } from '../src/lib/defectAnalyticsService'
import { summarizeWarehouseTotals } from '../src/lib/warehouseStockMetrics'
import { auditProductTranslations } from '../src/lib/productI18n'
import { loadProductTranslationCatalog } from '../src/lib/productTranslationsStore'
import { extractVerifiedActualProductionFromRecords, loadDailyProductionPlans, calculatePlanVsActual } from '../src/lib/productionPlanService'
import * as fs from 'node:fs'
import * as path from 'node:path'

async function main() {
  const todayStr = tashkentDate()
  console.log('Running strictly READ-ONLY live verification at', todayStr)

  const [arrivals, acts, products, wastageLogs, defectLogs, inspections, expenses, batches, orders, translationCatalog, plans] =
    await Promise.all([
      prisma.shopArrival.findMany({ orderBy: [{ date: 'asc' }, { id: 'asc' }] }),
      prisma.incomingRawMaterialAct.findMany({ orderBy: [{ actDate: 'asc' }, { id: 'asc' }] }),
      prisma.product.findMany({ where: { isActive: true }, orderBy: { id: 'asc' } }),
      prisma.executiveWastageLog.findMany({ where: { isCancelled: false } }),
      prisma.defectLog.findMany({ include: { product: true, supplier: true } }),
      prisma.inspection.findMany({ include: { product: true, supplier: true } }),
      prisma.shopExpense.findMany({ orderBy: { date: 'asc' } }),
      prisma.inventoryBatch.findMany({ include: { product: true, supplier: true } }),
      prisma.productionOrder.findMany({ include: { recipe: { include: { outputProduct: true } } } }),
      loadProductTranslationCatalog(),
      loadDailyProductionPlans(),
    ])

  // 1. Price Analytics (Tomato 2026 & 2024-2026)
  const allReceipts = extractDeduplicatedPurchaseReceipts({
    arrivals,
    acts,
    productsCatalog: products,
    todayStr,
  })
  const tomato2026 = calculateProductPriceAnalytics({
    receipts: allReceipts,
    canonicalId: 'prod_tomato',
    mode: 'year',
    year: 2026,
    todayStr,
  })
  const tomatoMulti = calculateProductPriceAnalytics({
    receipts: allReceipts,
    canonicalId: 'prod_tomato',
    mode: 'multiYear',
    year: 2026,
    startYear: 2024,
    endYear: 2026,
    todayStr,
  })

  // 2. Defect Analytics (All time up to today)
  const defectAnalytics = buildDefectAnalytics({
    wastageLogs,
    defectLogs,
    inspections,
    incomingActs: acts,
    shopArrivals: arrivals,
    shopExpenses: expenses,
    inventoryBatches: batches,
    productsCatalog: products,
    translationCatalog,
    to: todayStr,
    todayStr,
  })

  // 3. Warehouse Stock Metrics (Current Month)
  const invReport = await loadInventoryReport(resolveReportPeriod({ period: 'month' }))
  const invBalances = inventoryProductBalances(invReport)
  const warehouseSummary = summarizeWarehouseTotals(
    invBalances.map((p) => ({
      category: p.category,
      unit: p.unit,
      currentStock: p.currentStockKg,
      minStockLevel: p.minStockThresholdKg,
      maxRecommendedStock: p.maxRecommendedInventoryKg,
      maxStorageDays: p.approvedMaxStorageDays,
      coverageDays: p.stockCoverageDays,
    }))
  )

  // 4. Multilingual Audit
  const translationAudit = auditProductTranslations(products, translationCatalog)
  const missingTranslations = translationAudit.filter((t) => t.status === 'NEEDS_TRANSLATION')

  // 5. Production Plan vs Actual (2026-11)
  const actuals = extractVerifiedActualProductionFromRecords({ orders, expenses, todayStr })
  const planSummary = calculatePlanVsActual({
    plans,
    actuals,
    from: '2026-11-01',
    to: '2026-11-30',
    todayStr,
    groupByChart: 'weeks',
    year: 2026,
    month: 11,
    productsCatalog: products,
    translationCatalog,
  })

  const summary = {
    verifiedAt: new Date().toISOString(),
    todayTashkent: todayStr,
    readOnlyGuarantee: true,
    priceAnalytics: {
      totalDeduplicatedReceipts: allReceipts.length,
      tomato2026: {
        kpis: tomato2026.kpis,
        monthsWithPrices: tomato2026.series.filter((s) => s.weightedAvgPrice !== null).length,
      },
      tomatoMultiYear2024_2026MonthsCount: tomatoMulti.series.length,
    },
    defectAnalytics: {
      kpis: defectAnalytics.kpis,
      productCount: defectAnalytics.products.length,
      topProducts: defectAnalytics.products.slice(0, 6).map((p) => ({
        nameUz: p.nameUz,
        unit: p.unit,
        incomingDefectRate: p.incomingDefectRate,
        productionDefectRate: p.productionDefectRate,
        techWasteRate: p.techWasteRate,
        actsCount: p.actsCount,
        batchCount: p.batchCount,
      })),
    },
    warehouseStock: {
      period: invReport.period,
      summary: warehouseSummary,
    },
    multilingualAudit: {
      totalActiveProducts: products.length,
      explicitSaved: translationAudit.filter((t) => t.status === 'VERIFIED_EXPLICIT').length,
      autoTaxonomyOnly: translationAudit.filter((t) => t.status === 'AUTO_TAXONOMY_ONLY').length,
      needsTranslationCount: missingTranslations.length,
      needsTranslationSample: missingTranslations.slice(0, 15).map((m) => ({
        id: m.productId,
        name: m.name,
        missingFields: m.missingFields,
      })),
    },
    planVsActualNov2026: {
      hasPlans: planSummary.hasPlans,
      hasActuals: planSummary.hasActuals,
      kpisByUnit: planSummary.kpisByUnit,
      rowsCount: planSummary.rows.length,
    },
  }

  const outPath = path.join(process.cwd(), 'docs', 'director-requirements-verification.json')
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2), 'utf-8')
  console.log('Saved live verification snapshot to', outPath)
  console.log(JSON.stringify(summary, null, 2))
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
