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
import {
  computeRowDefectMetrics,
  doesOutputMatchSelection,
  doesRawMaterialMatchSelection,
} from '../src/lib/productionFilters'
import {
  computeWorkdayCutoffIso,
  evaluateLiveOrderAutoCompletion,
  LiveProductionOrderRecord,
} from '../src/lib/productionLiveOrderService'
import {
  bumpCacheDomains,
  ERP_CACHE_EPOCHS_SETTING_KEY,
  getCachedComputed,
  getCachedSlice,
  refreshAllCacheDomains,
  resolveCacheDomainsForPrismaWrite,
  WEEKLY_CACHE_TTL_MS,
} from '../src/lib/erpCache'
import { localizeUnit } from '../src/lib/units'
import {
  formatAccountingDate,
  localizeAccountingCategory,
  localizeBankAccountName,
  localizeInvoiceStatus,
  localizeTransactionDescription,
} from '../src/lib/accountingDisplay'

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
  // calendar (Mon–Sun) weeks of November 2026: 1 Nov is a Sunday -> 6 weeks, the first is 1 Nov alone
  assert.equal(res.chartSeries.length, 6)
  assert.equal(res.chartSeries[0].to, '2026-11-01')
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
  // The workbook's daily brak (raw used - finished product) is production brak, not natural tech waste
  assert.equal(iceberg.productionDefectQty, 300)
  assert.equal(iceberg.techWasteQty, 0)
  assert.equal(iceberg.rawUsedQty, 1000)
  assert.equal(iceberg.productionDefectRate, 30)
  // Tomato tech waste remains 35 kg (no double counting of 200 - 165 = 35 kg!)
  assert.equal(tomato.techWasteQty, 35)
  assert.equal(tomato.rawUsedQty, 200)
})

// ---------------------------------------------------------------------------
// 7. PRODUCTION SINGLE-PRODUCT ISOLATION & LIVE ORDER AUTO-COMPLETE LIFECYCLE
// ---------------------------------------------------------------------------
test('Production single-product filter: selecting tomato excludes iceberg, cabbage, carrot, onion and chemicals', () => {
  const outputs = [
    { name: 'Butun pomidor', nameUz: 'Butun pomidor', nameRu: 'Томаты целые', nameEn: 'Whole Tomato' },
    { name: 'Kesilgan Aysberg salati', nameUz: 'Kesilgan Aysberg salati', nameRu: 'Салат Айсберг нарезанный', nameEn: 'Chopped Iceberg' },
    { name: 'Koul Slou salati', nameUz: 'Koul Slou salati', nameRu: 'Коул Слоу', nameEn: 'Coleslaw' },
  ]
  const rawMaterials = [
    { canonicalId: 'prod_tomato', name: 'Pomidor (Tomat)', nameUz: 'Pomidor (Tomat)', nameRu: 'Томаты', nameEn: 'Tomatoes' },
    { canonicalId: 'prod_iceberg', name: 'Bargli Aysberg', nameUz: 'Bargli Aysberg', nameRu: 'Айсберг (листовой)', nameEn: 'Iceberg Leaf' },
    { canonicalId: 'prod_cabbage_white', name: 'Karam', nameUz: 'Karam', nameRu: 'Капуста', nameEn: 'Cabbage' },
    { canonicalId: 'prod_carrot', name: 'Sabzi', nameUz: 'Sabzi', nameRu: 'Морковь', nameEn: 'Carrot' },
    { canonicalId: 'chem_chlorine', name: 'Xlor', nameUz: 'Xlor', nameRu: 'Хлор', nameEn: 'Chlorine' },
  ]

  const tomOut = outputs.filter((o) => doesOutputMatchSelection(o, 'tomato'))
  const tomRaw = rawMaterials.filter((m) => doesRawMaterialMatchSelection(m, 'tomato'))
  assert.equal(tomOut.length, 1)
  assert.equal(tomOut[0].nameUz, 'Butun pomidor')
  assert.equal(tomRaw.length, 1)
  assert.equal(tomRaw[0].canonicalId, 'prod_tomato')

  // Specific SKU selection ("Butun pomidor") also keeps ONLY Tomato outputs & raw materials
  assert.equal(outputs.filter((o) => doesOutputMatchSelection(o, 'Butun pomidor')).length, 1)
  assert.equal(rawMaterials.filter((m) => doesRawMaterialMatchSelection(m, 'Butun pomidor')).length, 1)

  // Coleslaw keeps both Cabbage + Carrot raw materials
  const slawRaw = rawMaterials.filter((m) => doesRawMaterialMatchSelection(m, 'coleslaw'))
  assert.equal(slawRaw.length, 2)
})

test('Live Production Orders: IN_PROGRESS stays active in shift, auto-completes on finish & auto-saves at end of workday', () => {
  const startMorning = new Date('2026-12-03T05:00:00Z') // 10:00 Tashkent
  const cutoffMorning = computeWorkdayCutoffIso('2026-12-03', startMorning)
  assert.equal(cutoffMorning, new Date('2026-12-03T18:00:00+05:00').toISOString())

  const startEvening = new Date('2026-12-03T14:30:00Z') // 19:30 Tashkent
  const cutoffEvening = computeWorkdayCutoffIso('2026-12-03', startEvening)
  assert.equal(cutoffEvening, new Date('2026-12-03T23:55:00+05:00').toISOString())

  const baseOrder: LiveProductionOrderRecord = {
    id: 'ord-1',
    orderNumber: 'PRD-20261203-001',
    date: '2026-12-03',
    productId: 10,
    productName: 'Pomidor (Tomat)',
    nameUz: 'Pomidor (Tomat)',
    nameRu: 'Томаты',
    nameEn: 'Tomatoes',
    canonicalId: 'prod_tomato',
    unit: 'kg',
    plannedOutput: 500,
    actualOutput: null,
    lineName: '1-Liniya',
    supervisorName: 'Ali',
    workerPinCode: '',
    notes: null,
    status: 'IN_PROGRESS',
    planId: 'plan-1',
    startedAt: startMorning.toISOString(),
    estimatedFinishAt: new Date('2026-12-03T07:00:00Z').toISOString(), // 12:00 Tashkent
    workdayCutoffAt: cutoffMorning,
    endedAt: null,
    autoCompleted: false,
    completionReason: null,
    createdBy: 'Ali',
    createdById: 2,
    updatedBy: 'Ali',
    updatedById: 2,
    updatedAt: startMorning.toISOString(),
  }

  // 1. At 11:00 Tashkent -> still IN_PROGRESS
  const midShift = evaluateLiveOrderAutoCompletion([baseOrder], {
    now: new Date('2026-12-03T06:00:00Z'),
    todayYmd: '2026-12-03',
  })
  assert.equal(midShift.changed, false)
  assert.equal(midShift.orders[0].status, 'IN_PROGRESS')

  // 2. At 12:05 Tashkent the expected finish passed, but no real output is known:
  //    the order is NOT closed (the plan is never the output); it waits for the operator
  const afterEst = evaluateLiveOrderAutoCompletion([baseOrder], {
    now: new Date('2026-12-03T07:05:00Z'),
    todayYmd: '2026-12-03',
  })
  assert.equal(afterEst.changed, false)
  assert.equal(afterEst.orders[0].status, 'IN_PROGRESS')
  assert.equal(afterEst.orders[0].actualOutput, null)

  // 3. Without estimatedFinishAt -> at 18:05 Tashkent -> END_OF_WORKDAY_AUTOSAVE
  const noEstOrder: LiveProductionOrderRecord = { ...baseOrder, estimatedFinishAt: null }
  const afterEod = evaluateLiveOrderAutoCompletion([noEstOrder], {
    now: new Date('2026-12-03T13:05:00Z'), // 18:05 Tashkent
    todayYmd: '2026-12-03',
  })
  assert.equal(afterEod.changed, false)
  assert.equal(afterEod.orders[0].status, 'IN_PROGRESS')

  // End of workday with partial real GP output -> actual is the real recorded kg, not the plan
  const afterEodPartial = evaluateLiveOrderAutoCompletion([noEstOrder], {
    now: new Date('2026-12-03T13:05:00Z'),
    todayYmd: '2026-12-03',
    shopExpenseOutputs: [
      { date: '2026-12-03', canonicalId: 'prod_tomato', kg: 320, updatedAtMs: Date.parse('2026-12-03T10:00:00Z') },
    ],
  })
  assert.equal(afterEodPartial.orders[0].actualOutput, 320)
  assert.equal(afterEodPartial.orders[0].status, 'COMPLETED')
  assert.equal(afterEodPartial.orders[0].completionReason, 'END_OF_WORKDAY_AUTOSAVE')

  // 4. GP output in ShopExpense recorded after startedAt >= plannedOutput -> auto-completes with real GP kg
  const gpDone = evaluateLiveOrderAutoCompletion([noEstOrder], {
    now: new Date('2026-12-03T06:30:00Z'),
    todayYmd: '2026-12-03',
    shopExpenseOutputs: [
      { date: '2026-12-03', canonicalId: 'prod_tomato', kg: 540, updatedAtMs: Date.parse('2026-12-03T06:25:00Z') },
    ],
  })
  assert.equal(gpDone.changed, true)
  assert.equal(gpDone.orders[0].status, 'COMPLETED')
  assert.equal(gpDone.orders[0].actualOutput, 540)
  assert.equal(gpDone.orders[0].completionReason, 'PRODUCTION_FINISHED')
})

// ---------------------------------------------------------------------------
// 9. WEEKLY CACHE (7-DAY TTL) & SURGICAL DOMAIN INVALIDATION
// ---------------------------------------------------------------------------
test('ERP Cache: 7-day TTL, Prisma write model mapping, and surgical domain invalidation', async () => {
  assert.equal(WEEKLY_CACHE_TTL_MS, 7 * 24 * 60 * 60 * 1000)

  assert.deepEqual(resolveCacheDomainsForPrismaWrite('ShopArrival', {}), ['arrivals'])
  assert.deepEqual(resolveCacheDomainsForPrismaWrite('ShopExpense', {}), ['expenses'])
  assert.deepEqual(resolveCacheDomainsForPrismaWrite('ProductionOrder', {}), ['production'])
  assert.deepEqual(
    resolveCacheDomainsForPrismaWrite('Setting', { where: { key: 'PRODUCTION_LIVE_ORDERS_V1' } }),
    ['production']
  )
  assert.deepEqual(
    resolveCacheDomainsForPrismaWrite('Setting', { where: { key: ERP_CACHE_EPOCHS_SETTING_KEY } }),
    []
  )
  assert.deepEqual(resolveCacheDomainsForPrismaWrite('AuditLog', {}), [])

  const settingsStore = new Map<string, string>()
  const mockPrisma: any = {
    setting: {
      findUnique: async ({ where }: any) => {
        const val = settingsStore.get(where.key)
        return val !== undefined ? { value: val } : null
      },
      upsert: async ({ where, create, update }: any) => {
        const nextVal = settingsStore.has(where.key) ? update.value : create.value
        settingsStore.set(where.key, nextVal)
        return { key: where.key, value: nextVal }
      },
    },
  }

  let arrivalsLoads = 0
  let productionLoads = 0
  let financeComputes = 0
  let directorComputes = 0

  const rArr1 = await getCachedSlice(
    'arrivals',
    async () => {
      arrivalsLoads += 1
      return [{ id: 1 }]
    },
    { client: mockPrisma }
  )
  const rProd1 = await getCachedSlice(
    'production',
    async () => {
      productionLoads += 1
      return [{ id: 10 }]
    },
    { client: mockPrisma }
  )
  const rFin1 = await getCachedComputed(
    'test:cache:finance',
    ['finance'],
    async () => {
      financeComputes += 1
      return { total: 100 }
    },
    { client: mockPrisma }
  )
  const rDir1 = await getCachedComputed(
    'test:cache:director',
    ['arrivals', 'production'],
    async () => {
      directorComputes += 1
      return { ok: true }
    },
    { client: mockPrisma }
  )

  assert.equal(rArr1.hit, false)
  assert.equal(rProd1.hit, false)
  assert.equal(rFin1.hit, false)
  assert.equal(rDir1.hit, false)

  // Immediate repeat reads must all serve from cache (0 DB queries)
  const rArr2 = await getCachedSlice('arrivals', async () => { arrivalsLoads += 1; return [] }, { client: mockPrisma })
  const rFin2 = await getCachedComputed('test:cache:finance', ['finance'], async () => { financeComputes += 1; return { total: 0 } }, { client: mockPrisma })
  assert.equal(rArr2.hit, true)
  assert.equal(rFin2.hit, true)

  // Bump ONLY production -> arrivals & finance stay cached HIT; ONLY production & director re-compute
  await bumpCacheDomains(['production'], { client: mockPrisma })

  const rArrAfter = await getCachedSlice('arrivals', async () => { arrivalsLoads += 1; return [] }, { client: mockPrisma })
  const rFinAfter = await getCachedComputed('test:cache:finance', ['finance'], async () => { financeComputes += 1; return { total: 0 } }, { client: mockPrisma })
  const rProdAfter = await getCachedSlice('production', async () => { productionLoads += 1; return [{ id: 20 }] }, { client: mockPrisma })
  const rDirAfter = await getCachedComputed('test:cache:director', ['arrivals', 'production'], async () => { directorComputes += 1; return { ok: true } }, { client: mockPrisma })

  assert.equal(rArrAfter.hit, true)
  assert.equal(rFinAfter.hit, true)
  assert.equal(rProdAfter.hit, false)
  assert.equal(rDirAfter.hit, false)
  assert.equal(arrivalsLoads, 1)
  assert.equal(financeComputes, 1)
  assert.equal(productionLoads, 2)
  assert.equal(directorComputes, 2)

  // Weekly refresh stamps lastWeeklyRefreshAt and invalidates all domains
  const weekly = await refreshAllCacheDomains(mockPrisma)
  assert.ok(weekly.lastWeeklyRefreshAt)
  const rArrAfterWeekly = await getCachedSlice('arrivals', async () => { arrivalsLoads += 1; return [{ id: 2 }] }, { client: mockPrisma })
  assert.equal(rArrAfterWeekly.hit, false)
  assert.equal(arrivalsLoads, 2)
})

test('Production Row Defect Metrics: computes real loss % and respects explicit defect logs', () => {
  // Real processing loss when raw > finished and no explicit log exists
  const lossOnly = computeRowDefectMetrics({ rawKg: 4244.6, finishedKg: 3269.9, status: 'COMPLETED' })
  assert.equal(lossOnly.brakKg, 974.7)
  assert.equal(lossOnly.brakPercent, 23)
  assert.equal(lossOnly.hasExplicitDefect, false)

  // Explicit defect log overrides process loss as primary brak metric while preserving processLossPercent
  const withExplicit = computeRowDefectMetrics({
    rawKg: 1000,
    finishedKg: 800,
    explicitDefectKg: 35,
    status: 'COMPLETED',
  })
  assert.equal(withExplicit.brakKg, 35)
  assert.equal(withExplicit.brakPercent, 3.5)
  assert.equal(withExplicit.processLossKg, 200)
  assert.equal(withExplicit.processLossPercent, 20)
  assert.equal(withExplicit.hasExplicitDefect, true)

  // Output exceeding daily raw (semi-finished carryover) stays 0% instead of negative
  const excess = computeRowDefectMetrics({ rawKg: 1000, finishedKg: 1200, status: 'COMPLETED' })
  assert.equal(excess.brakKg, 0)
  assert.equal(excess.brakPercent, 0)

  // IN_PROGRESS batch stays 0% until completed
  const active = computeRowDefectMetrics({ rawKg: 500, finishedKg: 0, status: 'IN_PROGRESS' })
  assert.equal(active.brakPercent, 0)
})

test('Measurement Unit Localization: translates kg, dona, tn, litr, g across uz/ru/en', () => {
  // kg
  assert.equal(localizeUnit('kg', 'uz'), 'kg')
  assert.equal(localizeUnit('kg', 'ru'), 'кг')
  assert.equal(localizeUnit('kg', 'en'), 'kg')
  assert.equal(localizeUnit('кг', 'en'), 'kg')

  // dona
  assert.equal(localizeUnit('dona', 'uz'), 'dona')
  assert.equal(localizeUnit('dona', 'ru'), 'шт')
  assert.equal(localizeUnit('dona', 'en'), 'pcs')
  assert.equal(localizeUnit('шт', 'en'), 'pcs')
  assert.equal(localizeUnit('pcs', 'uz'), 'dona')
  assert.equal(localizeUnit('pcs', 'ru'), 'шт')

  // tn
  assert.equal(localizeUnit('tn', 'uz'), 'tn')
  assert.equal(localizeUnit('tn', 'ru'), 'т')
  assert.equal(localizeUnit('tn', 'en'), 't')
  assert.equal(localizeUnit('тн', 'en'), 't')

  // litr
  assert.equal(localizeUnit('litr', 'uz'), 'litr')
  assert.equal(localizeUnit('litr', 'ru'), 'л')
  assert.equal(localizeUnit('litr', 'en'), 'L')

  // g
  assert.equal(localizeUnit('g', 'uz'), 'g')
  assert.equal(localizeUnit('g', 'ru'), 'г')
  assert.equal(localizeUnit('g', 'en'), 'g')
})

test('Defects Level 2: unbatched ShopExpense daily acts stay separated without >100% distortion', () => {
  const analytics = buildDefectAnalytics({
    wastageLogs: [],
    defectLogs: [],
    inspections: [],
    incomingActs: [],
    shopArrivals: [],
    shopExpenses: [
      { id: 101, date: '2026-12-03', materials: { 'Томат': 1000 }, outputs: { 'Томат': 800 } },
      { id: 102, date: '2026-12-04', materials: { 'Томат': 2000 }, outputs: { 'Томат': 1500 } },
    ],
    todayStr: '2026-12-07',
  })

  const tomato = analytics.products.find((p) => p.canonicalId === 'prod_tomato')!
  assert.ok(tomato)
  assert.equal(tomato.batches.length, 2)
  assert.equal(tomato.batches.every((b) => b.hasBatchNumber === false), true)
  const day1 = tomato.batches.find((b) => b.receiptDate === '2026-12-03')!
  const day2 = tomato.batches.find((b) => b.receiptDate === '2026-12-04')!
  assert.equal(day1.batchTotalQty, 1000)
  assert.equal(day1.totalDefectQty, 200)
  assert.equal(day1.defectRatePercent, 20)
  assert.equal(day2.batchTotalQty, 2000)
  assert.equal(day2.totalDefectQty, 500)
  assert.equal(day2.defectRatePercent, 25)
})

test('Accounting display helpers: clean Tashkent timestamps, categories, accounts, notes & invoice status across UZ/RU/EN', () => {
  const uzDual = (uz: string) => uz
  const ruDual = (_uz: string, ru: string) => ru
  const enDual = (_uz: string, ru: string, en?: string) => en || ru

  const formatted = formatAccountingDate('2026-12-03T00:00:00.000Z')
  assert.equal(formatted, '2026-12-03 05:00')

  assert.equal(localizeAccountingCategory('SALARY', ruDual), 'Зарплата')
  assert.equal(localizeAccountingCategory('RAW_MATERIALS', enDual), 'Raw Materials')

  assert.equal(localizeBankAccountName('Asosiy Hisob Raqam (Bank)', ruDual), 'Основной счёт (Банк)')
  assert.equal(localizeBankAccountName('Asosiy Hisob Raqam (Bank)', enDual), 'Main Account (Bank)')

  assert.equal(
    localizeTransactionDescription("INV-2026-0001 schot-faktura bo'yicha to'lov (ECO-GROW)", ruDual),
    'Оплата по счёту INV-2026-0001 (ECO-GROW)'
  )
  assert.equal(
    localizeTransactionDescription("ECO-GROW xomashyo qarzini to'lash", enDual),
    'Raw material debt payment (ECO-GROW)'
  )
  assert.equal(
    localizeTransactionDescription("ECO-GROW xomashyo qarzini to'lash", uzDual),
    "ECO-GROW — xomashyo qarzi to'lovi"
  )

  assert.equal(localizeInvoiceStatus('UNPAID', ruDual), 'Не оплачено')
  assert.equal(localizeInvoiceStatus('UNPAID', enDual), 'Unpaid')
  assert.equal(localizeInvoiceStatus('PAID', uzDual), "To'langan")
})
