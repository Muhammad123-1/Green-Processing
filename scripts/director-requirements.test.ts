import test from 'node:test'
import assert from 'node:assert/strict'

import {
  getDefaultSelectionForMonth,
  getDefaultSelectionForWeek,
  getDefaultSelectionForYear,
  getMonthSequence,
  getMonthWeeks,
  isLeapYear,
} from '../src/lib/calendarWeeks'
import {
  calculateProductPriceAnalytics,
  extractDeduplicatedPurchaseReceipts,
} from '../src/lib/priceAnalyticsService'
import {
  matchesMultilingualSearch,
  normalizeTranslationInput,
  resolveLocalizedProductName,
} from '../src/lib/productI18n'
import { resolveProductMeta } from '../src/lib/productTaxonomy'
import {
  calculatePlanVsActual,
  DailyProductionPlanRecord,
} from '../src/lib/productionPlanService'
import { canManageProductionPlans } from '../src/app/api/production/plans/route'
import {
  buildDefectAnalytics,
  calculateIncomingDefectRate,
  calculateProcessBalance,
  calculateStorageDefectRate,
  calculateWeightedDefectRate,
} from '../src/lib/defectAnalyticsService'
import {
  calculateStockCoverage,
  calculateStockStatus,
  calculateTheoreticalMaxStock,
  formatDailyConsumption,
  summarizeWarehouseTotals,
} from '../src/lib/warehouseStockMetrics'

// ---------------------------------------------------------------------------
// 1. SANA FILTRLARI & INTRA-MONTH WEEKS (TASK 1)
// ---------------------------------------------------------------------------
test('Calendar: historical year defaults to Dec Week 5 Dec 31, current year defaults to today', () => {
  const today = '2026-12-01'
  const hist = getDefaultSelectionForYear(2025, today)
  assert.equal(hist.month, 12)
  assert.equal(hist.weekNumber, 5)
  assert.equal(hist.day, '2025-12-31')
  assert.equal(hist.isFuture, false)

  const cur = getDefaultSelectionForYear(2026, today)
  assert.equal(cur.month, 12)
  assert.equal(cur.day, '2026-12-01')
  assert.equal(cur.weekNumber, 1)

  const fut = getDefaultSelectionForYear(2027, today)
  assert.equal(fut.isFuture, true)
})

test('Calendar: full 7-day weeks (6 work days Mon-Sat + Sun off) extend Week 5 into next month while next Week 1 starts on 1st', () => {
  assert.equal(isLeapYear(2024), true)
  assert.equal(isLeapYear(2025), false)

  const feb2025 = getMonthWeeks(2025, 2)
  assert.equal(feb2025.length, 4)
  assert.equal(feb2025[3].to, '2025-02-28')
  assert.equal(feb2025[3].days.length, 7)
  assert.equal(feb2025[3].workingDays.length, 6)
  assert.ok(feb2025[3].sundayOff !== null)

  const feb2024 = getMonthWeeks(2024, 2)
  assert.equal(feb2024.length, 5)
  assert.equal(feb2024[4].from, '2024-02-29')
  assert.equal(feb2024[4].to, '2024-03-06')
  assert.equal(feb2024[4].days.length, 7)
  assert.equal(feb2024[4].workingDays.length, 6)

  const apr2025 = getMonthWeeks(2025, 4)
  assert.equal(apr2025.length, 5)
  assert.equal(apr2025[4].from, '2025-04-29')
  assert.equal(apr2025[4].to, '2025-05-05')
  assert.equal(apr2025[4].days.length, 7)
  assert.equal(apr2025[4].workingDays.length, 6)

  const may2025 = getMonthWeeks(2025, 5)
  assert.equal(may2025[0].from, '2025-05-01')

  const dec2025 = getMonthWeeks(2025, 12)
  assert.equal(dec2025.length, 5)
  assert.equal(dec2025[4].from, '2025-12-29')
  assert.equal(dec2025[4].to, '2026-01-04')
  assert.equal(dec2025[4].days.length, 7)
  assert.equal(dec2025[4].workingDays.length, 6)

  const octSel = getDefaultSelectionForMonth(2025, 10, '2026-12-01')
  assert.equal(octSel.weekNumber, 5)
  assert.equal(octSel.day, '2025-10-31')

  const wkSel = getDefaultSelectionForWeek(2026, 12, 5, '2026-12-01')
  assert.equal(wkSel.isFuture, true)
  assert.equal(wkSel.day, '2026-12-29')
})

// ---------------------------------------------------------------------------
// 2. NARXLAR ANALITIKASI (TASK 2)
// ---------------------------------------------------------------------------
test('Price analytics: weighted average, deduplication, 36 consecutive months, unpriced & future gaps', () => {
  const arrivals = [
    { id: 1, date: '2025-05-02', nomenclature: 'Томат', quantity: 100, batch: 'B1', supplier: 'S1', finalDecision: 'Принято' },
    { id: 2, date: '2025-05-15', nomenclature: 'Томат', quantity: 900, batch: 'B2', supplier: 'S1', finalDecision: 'Принято' },
    // Unpriced receipt
    { id: 3, date: '2025-05-20', nomenclature: 'Томат', quantity: 200, batch: 'B3', supplier: 'S2', finalDecision: 'Принято' },
  ]
  const acts = [
    { id: 10, actDate: '2025-05-02', productName: 'Томат', warehouseKg: 100, pricePerKg: 20000, batchNumber: 'B1', supplierName: 'S1', decisionRating: 5 },
    { id: 11, actDate: '2025-05-15', productName: 'Томат', warehouseKg: 900, pricePerKg: 30000, batchNumber: 'B2', supplierName: 'S1', decisionRating: 5 },
  ]
  const receipts = extractDeduplicatedPurchaseReceipts({
    arrivals,
    acts,
    productsCatalog: [{ id: 229, name: 'Томат', unit: 'kg', type: 'RAW_MATERIAL' }],
    todayStr: '2026-12-01',
  })

  // Matched arrivals + unpriced arrival = 3 receipts (acts 10 & 11 must NOT be double counted!)
  assert.equal(receipts.length, 3)

  const monthAnalytics = calculateProductPriceAnalytics({
    receipts,
    productId: 229,
    canonicalId: 'prod_tomato',
    mode: 'month',
    year: 2025,
    month: 5,
    todayStr: '2026-12-01',
  })
  assert.equal(monthAnalytics.series.length, 5)
  // (100*20000 + 900*30000) / 1000 = 29,000 (NOT arithmetic mean 25,000!)
  assert.equal(monthAnalytics.kpis.weightedAvgPrice, 29000)
  assert.equal(monthAnalytics.kpis.minPrice, 20000)
  assert.equal(monthAnalytics.kpis.maxPrice, 30000)
  assert.equal(monthAnalytics.kpis.unpricedDocCount, 1)
  assert.equal(monthAnalytics.kpis.isPartialPriceAverage, true)
  // Week 1 avg = 20,000; Week 3 avg = 30,000 -> priceChangePercent = +50%
  assert.equal(monthAnalytics.kpis.priceChangePercent, 50)

  const multiYear = calculateProductPriceAnalytics({
    receipts,
    productId: 229,
    canonicalId: 'prod_tomato',
    mode: 'multiYear',
    year: 2026,
    startYear: 2024,
    endYear: 2026,
    todayStr: '2026-11-30',
  })
  assert.equal(multiYear.series.length, 36)
  assert.equal(multiYear.series[0].key, '2024-01')
  assert.equal(multiYear.series[12].key, '2025-01')
  assert.equal(multiYear.series[35].key, '2026-12')
  // Future month 2026-12 has null avgPrice
  assert.equal(multiYear.series[35].isFuture, true)
  assert.equal(multiYear.series[35].weightedAvgPrice, null)
})

// ---------------------------------------------------------------------------
// 3. MULTILINGUAL SYSTEM & PRODUCT IDENTITY (TASK 3)
// ---------------------------------------------------------------------------
test('Multilingual: UZ/RU/EN names, trilingual search, duplicate rejection, raw vs leaf separation', () => {
  const catalogMap = {
    229: { productId: 229, nameUz: 'Tomat', nameRu: 'Томат', nameEn: 'Tomato' },
  }
  assert.equal(resolveLocalizedProductName({ productId: 229, rawName: 'Томат', lang: 'uz', catalogMap }), 'Tomat')
  assert.equal(resolveLocalizedProductName({ productId: 229, rawName: 'Томат', lang: 'ru', catalogMap }), 'Томат')
  assert.equal(resolveLocalizedProductName({ productId: 229, rawName: 'Томат', lang: 'en', catalogMap }), 'Tomato')

  // Search works in any language
  const item = { id: 229, name: 'Томат', code: 'PRD-ТОМА-248' }
  assert.equal(matchesMultilingualSearch(item, 'Tomato', catalogMap), true)
  assert.equal(matchesMultilingualSearch(item, 'Tomat', catalogMap), true)
  assert.equal(matchesMultilingualSearch(item, 'Томат', catalogMap), true)

  // Validation rejects empty or duplicate
  const emptyRes = normalizeTranslationInput({ nameUz: '   ', nameRu: 'Томат', nameEn: 'Tomato' }, [])
  assert.equal(emptyRes.valid, false)

  const dupRes = normalizeTranslationInput(
    { nameUz: 'Tomat', nameRu: 'Томат', nameEn: 'Tomato' },
    [{ id: 229, name: 'Томат', nameUz: 'Tomat', nameRu: 'Томат', nameEn: 'Tomato', type: 'RAW_MATERIAL' }],
    { productType: 'RAW_MATERIAL' }
  )
  assert.equal(dupRes.valid, false)

  // Raw Iceberg vs Leaf Iceberg must stay separate canonical identities
  assert.notEqual(resolveProductMeta('Салат Айсберг').canonicalId, resolveProductMeta('Айсберг (листовой)').canonicalId)
})

// ---------------------------------------------------------------------------
// 4. PLAN VS ACTUAL & RBAC (TASK 4)
// ---------------------------------------------------------------------------
test('Plan vs Actual: monthly/yearly aggregation, >100% uncapped, no-plan status, RBAC, separated units', () => {
  assert.equal(canManageProductionPlans('PRODUCTION_MANAGER'), true)
  assert.equal(canManageProductionPlans('ADMIN'), true)
  assert.equal(canManageProductionPlans('DIRECTOR'), false)
  assert.equal(canManageProductionPlans('SUPPLIER'), false)

  const plans: DailyProductionPlanRecord[] = [
    {
      id: 'p1', planDate: '2026-11-10', productId: 301, productName: 'Коул Слоу', canonicalId: 'prod_coleslaw',
      plannedQuantity: 600, unit: 'kg', status: 'ACTIVE', createdAt: '', updatedAt: '',
    },
    {
      id: 'p2', planDate: '2026-11-12', productId: 301, productName: 'Коул Слоу', canonicalId: 'prod_coleslaw',
      plannedQuantity: 400, unit: 'kg', status: 'ACTIVE', createdAt: '', updatedAt: '',
    },
    {
      id: 'p3', planDate: '2026-11-12', productId: 302, productName: 'Салат Ассорти', canonicalId: 'custom_assorti',
      plannedQuantity: 50, unit: 'dona', status: 'ACTIVE', createdAt: '', updatedAt: '',
    },
  ]
  const actuals = [
    { date: '2026-11-10', productId: 301, canonicalId: 'prod_coleslaw', productName: 'Коул Слоу', quantity: 1100, unit: 'kg', source: 'Order:1' },
    { date: '2026-11-11', productId: 303, canonicalId: 'prod_tomato', productName: 'Томат', quantity: 200, unit: 'kg', source: 'Order:2' },
  ]

  const res = calculatePlanVsActual({
    plans,
    actuals,
    from: '2026-11-01',
    to: '2026-11-30',
    todayStr: '2026-12-01',
    groupByChart: 'weeks',
    year: 2026,
    month: 11,
  })

  // Coleslaw: planned 1000, actual 1100 -> 110% (uncapped!), variance +100, EXCEEDED
  const coleslaw = res.rows.find((r) => r.canonicalId === 'prod_coleslaw')!
  assert.equal(coleslaw.plannedQty, 1000)
  assert.equal(coleslaw.actualQty, 1100)
  assert.equal(coleslaw.variance, 100)
  assert.equal(coleslaw.achievementPercent, 110)
  assert.equal(coleslaw.status, 'EXCEEDED')

  // Unplanned product -> status NO_PLAN (never 0%!)
  const tomato = res.rows.find((r) => r.canonicalId === 'prod_tomato')!
  assert.equal(tomato.status, 'NO_PLAN')
  assert.equal(tomato.achievementPercent, null)

  // Units strictly separated: 1000 kg vs 50 dona
  assert.equal(res.kpisByUnit.kg.totalPlan, 1000)
  assert.equal(res.kpisByUnit.dona.totalPlan, 50)
  assert.equal(res.chartSeries.length, 5)
})

// ---------------------------------------------------------------------------
// 5. BRAK VA CHIQINDILAR FOIZLARI & 3-LEVEL DRILLDOWN (TASKS 5, 6, 8)
// ---------------------------------------------------------------------------
test('Defects & Waste: mass balance, weighted batch rate, zero denominator, unlinked bucket, 3-level drilldown', () => {
  const bal = calculateProcessBalance({
    rawInput: 1000,
    finishedOutput: 850,
    confirmedDefect: 40,
    confirmedTechWaste: 110,
  })
  assert.equal(bal.totalProcessDifference, 150)
  assert.equal(bal.yieldPercent, 85)
  assert.equal(bal.defectPercent, 4)
  assert.equal(bal.techWastePercent, 11)
  assert.equal(bal.unexplainedProcessDiff, 0)

  // Unexplained difference stays separate, never turned into defect automatically
  const unexp = calculateProcessBalance({ rawInput: 1000, finishedOutput: 800, confirmedDefect: 30 })
  assert.equal(unexp.unexplainedProcessDiff, 170)

  // Incoming defect denominator = accepted + rejected
  assert.equal(calculateIncomingDefectRate({ acceptedQty: 950, rejectedQty: 50 }), 5)
  assert.equal(calculateIncomingDefectRate({ acceptedQty: 0, rejectedQty: 0 }), null)
  assert.equal(calculateStorageDefectRate({ storageDefectQty: 10, exposedQty: null }), null)

  // Weighted batch average: (10 + 18) / (100 + 900) * 100 = 2.8% (NOT 6%!)
  const weighted = calculateWeightedDefectRate([
    { defectQty: 10, baseQty: 100 },
    { defectQty: 18, baseQty: 900 },
  ])
  assert.equal(weighted, 2.8)

  // 3-level drilldown + unlinked generic waste isolation
  const analytics = buildDefectAnalytics({
    wastageLogs: [
      { id: 1, actNumber: 'BRK-1', productName: 'Салат Айсберг', batchNumber: 'B-100', stage: 'PROCESSING', wastageType: 'ACTUAL_DEFECT', weightKg: 40, reasonCategory: 'Sarg‘aygan barglar', responsiblePersonName: 'Ali', incidentDate: '2026-11-10', isCancelled: false },
      { id: 2, actNumber: 'WST-1', productName: 'Естественные отходы от очистки', stage: 'PROCESSING', wastageType: 'NATURAL_TECH_WASTE', weightKg: 500, reasonCategory: 'Tozalash', incidentDate: '2026-11-10', isCancelled: false },
    ],
    defectLogs: [],
    inspections: [],
    incomingActs: [],
    shopArrivals: [{ id: 1, date: '2026-11-10', nomenclature: 'Салат Айсберг', quantity: 1000, batch: 'B-100', supplier: 'AgroFerm', finalDecision: 'Принято' }],
    shopExpenses: [{ id: 1, date: '2026-11-10', materials: { 'Салат Айсберг': 1000 } }],
    todayStr: '2026-12-01',
  })

  const iceberg = analytics.products.find((p) => p.canonicalId === 'prod_iceberg')!
  const unlinked = analytics.products.find((p) => p.canonicalId === 'UNLINKED_PRODUCT')!
  assert.ok(iceberg)
  assert.ok(unlinked)
  // Generic cleaning waste must NOT bleed into iceberg!
  assert.equal(iceberg.techWasteQty, 0)
  assert.equal(unlinked.techWasteQty, 500)
  assert.equal(iceberg.productionDefectRate, 4)
  assert.equal(iceberg.batches[0].batchNumber, 'B-100')
  assert.equal(iceberg.batches[0].acts[0].actNumber, 'BRK-1')
})

// ---------------------------------------------------------------------------
// 6. OMBORXONA ZAXIRASI & SVETOFOR (TASK 7)
// ---------------------------------------------------------------------------
test('Warehouse Stock: positive stock never OUT_OF_STOCK, daily=weekly/7, coverage, unit separation', () => {
  // Positive stock with no thresholds -> UNKNOWN, NEVER OUT_OF_STOCK!
  assert.equal(calculateStockStatus({ currentStock: 2890.1 }), 'UNKNOWN')
  // Zero stock -> OUT_OF_STOCK
  assert.equal(calculateStockStatus({ currentStock: 0 }), 'OUT_OF_STOCK')
  // Negative stock -> integrity error
  assert.equal(calculateStockStatus({ currentStock: -12 }), 'NEGATIVE_INTEGRITY_ERROR')
  // Positive stock <= min -> LOW
  assert.equal(calculateStockStatus({ currentStock: 50, minStockLevel: 100, coverageDays: 3 }), 'LOW')
  // Positive stock with coverage -> SUFFICIENT
  assert.equal(calculateStockStatus({ currentStock: 1000, minStockLevel: 100, maxStorageDays: 10, coverageDays: 4 }), 'SUFFICIENT')

  const cov = calculateStockCoverage({ currentStock: 1000, avgWeeklyConsumption: 1750, consumptionReliable: true })
  assert.equal(cov.avgDailyConsumption, 250)
  assert.equal(cov.days, 4)

  const zeroCons = calculateStockCoverage({ currentStock: 100, avgWeeklyConsumption: 0, consumptionReliable: true })
  assert.equal(zeroCons.state, 'NO_CONSUMPTION')
  assert.equal(zeroCons.days, null)

  const maxStock = calculateTheoreticalMaxStock({ avgDailyConsumption: 100, maxStorageDays: 10 })
  assert.equal(maxStock.value, 1000)
  assert.equal(maxStock.source, 'THEORETICAL_CALCULATION')
  assert.equal(calculateTheoreticalMaxStock({ avgDailyConsumption: 100, maxStorageDays: null }).value, null)

  // Clean UI formatting max 2 decimals
  assert.ok(formatDailyConsumption(1300.7111142857143, 'en').includes('1,300.71'))

  // Mixed units stay strictly separated in summary
  const summary = summarizeWarehouseTotals([
    { category: 'PRIMARY', unit: 'kg', currentStock: 1000, minStockLevel: 100, maxStorageDays: 10, coverageDays: 5 },
    { category: 'SECONDARY', unit: 'dona', currentStock: 500, minStockLevel: 50 },
    { category: 'SECONDARY', unit: 'litr', currentStock: null },
  ])
  assert.equal(summary.primaryByUnit.kg.totalQty, 1000)
  assert.equal(summary.secondaryByUnit.dona.totalQty, 500)
  assert.equal(summary.secondaryByUnit.litr.totalQty, null)
  assert.equal(summary.statusCounts.sufficient, 2)
  assert.equal(summary.statusCounts.unknown, 1)
  assert.equal(summary.statusCounts.outOfStock, 0)
})

test('Defects & Waste: ShopExpense matrix vs outputs tech waste & dedupe against ExecutiveWastageLog', () => {
  const res = buildDefectAnalytics({
    wastageLogs: [
      // Tomato already explicitly logged on 2026-11-11 -> must not double count from ShopExpense
      {
        id: 50,
        actNumber: 'WST-TOM-1',
        productName: 'Томаты',
        stage: 'PROCESSING',
        wastageType: 'NATURAL_TECH_WASTE',
        weightKg: 35,
        reasonCategory: 'Tozalash',
        incidentDate: '2026-11-11',
        isCancelled: false,
      },
    ],
    defectLogs: [],
    inspections: [],
    incomingActs: [],
    shopArrivals: [],
    shopExpenses: [
      {
        id: 901,
        date: '2026-11-11',
        matrix: {
          'Салат Айсберг': { 'Салат Айсберг нарезанный': 1000 },
          'Томаты': { 'Томаты целые': 200 },
        },
        outputs: {
          'Салат Айсберг нарезанный': { kg: 700 },
          'Томаты целые': { kg: 165 },
        },
      },
    ],
    todayStr: '2026-12-01',
  })

  const iceberg = res.products.find((p) => p.canonicalId === 'prod_iceberg')!
  const tomato = res.products.find((p) => p.canonicalId === 'prod_tomato')!
  assert.ok(iceberg)
  assert.ok(tomato)
  assert.equal(iceberg.techWasteQty, 300)
  assert.equal(iceberg.rawUsedQty, 1000)
  assert.equal(iceberg.techWasteRate, 30)
  // Tomato tech waste remains 35 kg (no double counting of 200 - 165 = 35 kg!)
  assert.equal(tomato.techWasteQty, 35)
  assert.equal(tomato.rawUsedQty, 200)
})
