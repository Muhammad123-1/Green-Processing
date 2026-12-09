import { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { actualDayReport, realNumber } from './inventoryReport'
import { resolveProductMeta } from './productTaxonomy'
import { resolveAllProductNames, ProductTranslationCatalogMap } from './productI18n'
import { getYearMonths } from './calendarWeeks'
import { shiftDate, tashkentDate } from './reportPeriod'
import { weeksOfMonth } from './productPeriod'
import { BRAK_GROUPS, computeDailyGroupTotals } from './shopReport'

export const PRODUCTION_PLANS_SETTING_KEY = 'PRODUCTION_DAILY_PLANS_V1'

export interface DailyProductionPlanRecord {
  id: string
  planDate: string // YYYY-MM-DD (Asia/Tashkent)
  productId: number
  productName: string
  canonicalId: string
  plannedQuantity: number
  unit: string
  status: 'ACTIVE' | 'CANCELLED'
  notes?: string | null
  createdBy?: string | null
  createdById?: number | null
  updatedBy?: string | null
  updatedById?: number | null
  createdAt: string
  updatedAt: string
}

export interface ActualProductionEntry {
  date: string
  productId?: number | null
  canonicalId: string
  productName: string
  quantity: number
  unit: string
  source: string
}

export type PlanProductStatus =
  | 'ACHIEVED'
  | 'EXCEEDED'
  | 'BEHIND'
  | 'IN_PROGRESS'
  | 'NO_PLAN'
  | 'INSUFFICIENT_DATA'

export interface PlanVsActualProductRow {
  productId: number | null
  canonicalId: string
  productName: string
  nameUz: string
  nameRu: string
  nameEn: string
  unit: string
  plannedQty: number
  comparablePlanQty: number
  actualQty: number | null
  variance: number | null
  achievementPercent: number | null
  remainingPlan: number
  status: PlanProductStatus
  /** estimated plan (taxminiy reja) from the history, not a plan anyone entered; null = no history */
  estimatedQty: number | null
  /** the estimate for the days up to today, to compare with the actual */
  estimatedToDateQty: number | null
  estAchievementPercent: number | null
}

export interface PlanVsActualChartPoint {
  key: string
  labelUz: string
  labelRu: string
  labelEn: string
  from: string
  to: string
  plannedQty: number
  actualQty: number | null
  estimatedQty: number | null
}

const dec = (n: number) => new Prisma.Decimal(String(n))
const roundTo = (n: number, places = 2) => dec(n).toDecimalPlaces(places).toNumber()

export async function loadDailyProductionPlans(): Promise<DailyProductionPlanRecord[]> {
  try {
    const row = await prisma.setting.findUnique({
      where: { key: PRODUCTION_PLANS_SETTING_KEY },
      select: { value: true },
    })
    if (!row?.value) return []
    const parsed = JSON.parse(row.value)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export async function saveDailyProductionPlans(plans: DailyProductionPlanRecord[]): Promise<void> {
  await prisma.setting.upsert({
    where: { key: PRODUCTION_PLANS_SETTING_KEY },
    create: {
      key: PRODUCTION_PLANS_SETTING_KEY,
      value: JSON.stringify(plans),
      category: 'production',
    },
    update: {
      value: JSON.stringify(plans),
      category: 'production',
    },
  })
}

export function extractVerifiedActualProductionFromRecords(params: {
  orders: Array<{
    id: number
    status: string
    actualOutput: number | null
    createdAt: Date | string
    endedAt?: Date | string | null
    recipe?: {
      outputProduct?: { id: number; name: string; unit?: string | null } | null
    } | null
  }>
  expenses: Array<{
    id: number
    date: string
    status?: string | null
    outputs?: any
    balances?: any
    /** the imported day's raw → finished matrix and raw totals (for days without a completed report) */
    matrix?: any
    materials?: any
  }>
  liveOrders?: Array<{
    id: string
    date: string
    status: string
    actualOutput: number | null
    productId?: number
    productName: string
    canonicalId: string
    unit?: string
  }>
  todayStr?: string
}): ActualProductionEntry[] {
  const todayStr = params.todayStr || tashkentDate()
  const entries: ActualProductionEntry[] = []

  // 1. Completed ProductionOrders (explicit finished product outputs only).
  // Collected first and added after ShopExpense so the same day+product is not counted twice.
  const orderEntries: ActualProductionEntry[] = []
  for (const o of params.orders) {
    if (o.status !== 'COMPLETED' || o.actualOutput === null || !Number.isFinite(o.actualOutput) || o.actualOutput < 0) {
      continue
    }
    const rawDt = o.endedAt || o.createdAt
    const dt = typeof rawDt === 'string' ? rawDt : rawDt.toISOString()
    const ymd = tashkentDate(new Date(dt))
    if (ymd > todayStr) continue

    const prod = o.recipe?.outputProduct
    if (!prod) continue
    const meta = resolveProductMeta(prod.name)
    orderEntries.push({
      date: ymd,
      productId: prod.id,
      canonicalId: meta.canonicalId,
      productName: prod.name,
      quantity: o.actualOutput,
      unit: prod.unit || meta.unit || 'kg',
      source: `ProductionOrder:${o.id}`,
    })
  }

  // 2. ShopExpense outputs (never use raw materials as finished output; never use cancelled/auto-generated empty reports)
  const expenseCoveredKeys = new Set<string>()
  for (const e of params.expenses) {
    if (!e.date || e.date > todayStr) continue
    if (e.status && !['COMPLETED', 'APPROVED', 'RECORDED'].includes(String(e.status).toUpperCase())) continue
    const report = actualDayReport(e)
    // A completed daily report: its finished outputs as written. A day without one (the workbook import, whose
    // report is only auto-created): the finished product of each production group, named as the daily report
    // names it, read from the imported matrix/outputs the way the brak is (the raw summary rows of the import
    // are not finished goods); other finished goods of that day are taken as written.
    let outputObj: Record<string, any> | null = report?.outputs ?? null
    if (!report) {
      const flat = (e.outputs && typeof e.outputs === 'object' ? e.outputs : {}) as Record<string, any>
      const grouped: Record<string, any> = {}
      for (const t of computeDailyGroupTotals({ matrix: e.matrix, outputs: flat, materials: e.materials })) {
        const g = BRAK_GROUPS.find((x) => x.id === t.id)
        if (g && t.outputKg > 0) grouped[g.output] = { kg: t.outputKg }
      }
      for (const [name, raw] of Object.entries(flat)) {
        const n = name.trim()
        if (BRAK_GROUPS.some((g) => g.flatOut.test(n) || g.flatRaw.test(n) || g.output === n)) continue
        grouped[name] = raw
      }
      outputObj = grouped
    }
    if (!outputObj || typeof outputObj !== 'object') continue

    for (const [name, raw] of Object.entries(outputObj as Record<string, any>)) {
      const value = typeof raw === 'object' && raw !== null ? raw.kg ?? raw.val ?? raw.outputKg : raw
      const qty = realNumber(value)
      if (qty === null || qty <= 0) continue
      const meta = resolveProductMeta(name)
      if (meta.canonicalId && meta.canonicalId !== 'unknown') {
        expenseCoveredKeys.add(`${e.date}::${meta.canonicalId}`)
      }
      entries.push({
        date: e.date,
        productId: null,
        canonicalId: meta.canonicalId,
        productName: name,
        quantity: qty,
        // Daily shop report outputs are recorded in kg
        unit: 'kg',
        source: `ShopExpense:${e.id}:outputs`,
      })
    }
  }

  for (const oe of orderEntries) {
    if (oe.canonicalId && oe.canonicalId !== 'unknown' && expenseCoveredKeys.has(`${oe.date}::${oe.canonicalId}`)) continue
    entries.push(oe)
  }

  // 3. Completed LiveProductionOrder records (auto-completed or manually saved), deduplicated against ShopExpense
  for (const lo of params.liveOrders || []) {
    if (lo.status !== 'COMPLETED' || lo.actualOutput === null || !Number.isFinite(lo.actualOutput) || lo.actualOutput <= 0) {
      continue
    }
    if (!lo.date || lo.date > todayStr) continue
    if (lo.canonicalId && lo.canonicalId !== 'unknown' && expenseCoveredKeys.has(`${lo.date}::${lo.canonicalId}`)) {
      continue
    }
    entries.push({
      date: lo.date,
      productId: lo.productId ?? null,
      canonicalId: lo.canonicalId,
      productName: lo.productName,
      quantity: lo.actualOutput,
      unit: lo.unit || 'kg',
      source: `LiveProductionOrder:${lo.id}`,
    })
  }

  return entries
}

/**
 * Estimated plan (taxminiy reja) for each day from the history: the average output of the same product on
 * the same weekday of the 4 weeks before (a day ahead of today uses the 4 latest such weekdays before
 * today). Only days with a daily report count; a day with no such day behind it has no estimate.
 * Returns key → date → kg.
 */
export function estimateDailyOutput(params: {
  history: ActualProductionEntry[]
  reportDays: Set<string>
  from: string
  to: string
  todayStr: string
  keyOf: (e: ActualProductionEntry) => string
}): Map<string, Map<string, number>> {
  const byDay = new Map<string, Map<string, number>>() // date → key → qty
  for (const e of params.history) {
    const day = byDay.get(e.date) || new Map<string, number>()
    const k = params.keyOf(e)
    day.set(k, (day.get(k) || 0) + e.quantity)
    byDay.set(e.date, day)
  }
  const keys = new Set<string>()
  for (const day of byDay.values()) for (const k of day.keys()) keys.add(k)
  const out = new Map<string, Map<string, number>>()
  let guard = 0
  for (let d = params.from; d <= params.to && guard < 4000; d = shiftDate(d, 1), guard++) {
    // the same weekday 1..4 weeks back; ahead of today, counted back from the latest such day before today
    let first = shiftDate(d, -7)
    while (first >= params.todayStr) first = shiftDate(first, -7)
    const refs = [0, 1, 2, 3].map((i) => shiftDate(first, -7 * i))
    const seen = refs.filter((r) => params.reportDays.has(r))
    if (!seen.length) continue
    for (const k of keys) {
      const sum = seen.reduce((n, r) => n + (byDay.get(r)?.get(k) || 0), 0)
      if (sum <= 0) continue
      const perKey = out.get(k) || new Map<string, number>()
      perKey.set(d, sum / seen.length)
      out.set(k, perKey)
    }
  }
  return out
}

/**
 * Core Plan vs Actual Calculation Engine (pure & unit-safe).
 * Never aggregates mixed units into one total quantity.
 * Achievement % is uncapped (>100% allowed). Planned=0 -> status='NO_PLAN' (never 0%).
 */
export function calculatePlanVsActual(params: {
  plans: DailyProductionPlanRecord[]
  actuals: ActualProductionEntry[]
  from: string
  to: string
  todayStr?: string
  groupByChart?: 'weeks' | 'months' | 'days' | 'years'
  /** actual output of the days before the period too, and the days that have a daily report: for the estimate */
  history?: ActualProductionEntry[]
  reportDays?: string[]
  /** the unit the chart is drawn in (default kg; one dona product: dona) */
  chartUnit?: string
  year?: number
  month?: number
  productsCatalog?: Array<{ id: number; name: string; unit?: string | null }>
  translationCatalog?: ProductTranslationCatalogMap
}) {
  const todayStr = params.todayStr || tashkentDate()
  const { from, to } = params
  const isFuturePeriod = from > todayStr
  const effectiveActualTo = to > todayStr ? todayStr : to

  // Deduplicate active plans cleanly within [from, to]
  const activePlans = params.plans.filter(
    (p) => p.status === 'ACTIVE' && p.planDate >= from && p.planDate <= to
  )

  const validActuals = isFuturePeriod
    ? []
    : params.actuals.filter((a) => a.date >= from && a.date <= effectiveActualTo)

  // Group rows by (canonicalId + unit) so mixed units are never summed together
  interface Acc {
    productId: number | null
    canonicalId: string
    productName: string
    unit: string
    plannedQty: number
    comparablePlanQty: number
    actualQty: number
    hasActualEntry: boolean
    estimatedQty: number | null
    estimatedToDateQty: number | null
  }

  const accMap = new Map<string, Acc>()
  const keyFor = (canonicalId: string, productId: number | null | undefined, unit: string) => {
    const u = (unit || 'kg').toLowerCase()
    if (canonicalId && canonicalId !== 'unknown' && !canonicalId.startsWith('custom_')) {
      return `${canonicalId}::${u}`
    }
    return `id:${productId ?? 'name'}::${u}`
  }

  const estimates = params.history
    ? estimateDailyOutput({
        history: params.history,
        reportDays: new Set(params.reportDays || []),
        from,
        to,
        todayStr,
        keyOf: (e) => keyFor(e.canonicalId, e.productId, e.unit),
      })
    : new Map<string, Map<string, number>>()
  const estimateOf = (k: string, a: string, b: string) => {
    const days = estimates.get(k)
    if (!days) return null
    let sum = 0
    let any = false
    for (const [d, q] of days) if (d >= a && d <= b) { sum += q; any = true }
    return any ? sum : null
  }

  for (const p of activePlans) {
    const k = keyFor(p.canonicalId, p.productId, p.unit)
    const entry = accMap.get(k) || {
      productId: p.productId,
      canonicalId: p.canonicalId,
      productName: p.productName,
      unit: p.unit,
      plannedQty: 0,
      comparablePlanQty: 0,
      actualQty: 0,
      hasActualEntry: false,
      estimatedQty: null,
      estimatedToDateQty: null,
    }
    entry.plannedQty = dec(entry.plannedQty).plus(dec(p.plannedQuantity)).toNumber()
    if (p.planDate <= todayStr) {
      entry.comparablePlanQty = dec(entry.comparablePlanQty).plus(dec(p.plannedQuantity)).toNumber()
    }
    if (!entry.productId && p.productId) entry.productId = p.productId
    accMap.set(k, entry)
  }

  for (const a of validActuals) {
    const k = keyFor(a.canonicalId, a.productId, a.unit)
    const matchingCatalog = params.productsCatalog?.find(
      (c) => (a.productId && c.id === a.productId) || resolveProductMeta(c.name).canonicalId === a.canonicalId
    )
    const entry = accMap.get(k) || {
      productId: a.productId ?? matchingCatalog?.id ?? null,
      canonicalId: a.canonicalId,
      productName: matchingCatalog?.name || a.productName,
      unit: a.unit,
      plannedQty: 0,
      comparablePlanQty: 0,
      actualQty: 0,
      hasActualEntry: false,
      estimatedQty: null,
      estimatedToDateQty: null,
    }
    entry.actualQty = dec(entry.actualQty).plus(dec(a.quantity)).toNumber()
    entry.hasActualEntry = true
    accMap.set(k, entry)
  }

  // products that have an estimate but neither a plan nor an output in the period yet
  const historyNames = new Map<string, ActualProductionEntry>()
  for (const e of params.history || []) historyNames.set(keyFor(e.canonicalId, e.productId, e.unit), e)
  for (const k of estimates.keys()) {
    if (accMap.has(k) || estimateOf(k, from, to) === null) continue
    const e = historyNames.get(k)!
    const matchingCatalog = params.productsCatalog?.find((c) => (e.productId && c.id === e.productId) || resolveProductMeta(c.name).canonicalId === e.canonicalId)
    accMap.set(k, { productId: e.productId ?? matchingCatalog?.id ?? null, canonicalId: e.canonicalId, productName: matchingCatalog?.name || e.productName, unit: e.unit, plannedQty: 0, comparablePlanQty: 0, actualQty: 0, hasActualEntry: false, estimatedQty: null, estimatedToDateQty: null })
  }
  // the actual is compared with the estimate up to the last day whose daily report is in, not the days still to be entered
  const lastReport = (params.reportDays || []).filter((d) => d <= todayStr).sort().pop()
  const compareTo = lastReport && lastReport < todayStr ? lastReport : todayStr
  for (const [k, acc] of accMap) {
    const est = estimateOf(k, from, to)
    acc.estimatedQty = est === null ? null : Math.round(est)
    const estToDate = estimateOf(k, from, to < compareTo ? to : compareTo)
    acc.estimatedToDateQty = estToDate === null ? null : Math.round(estToDate)
  }

  const rows: PlanVsActualProductRow[] = [...accMap.values()].map((r) => {
    const names = resolveAllProductNames({
      productId: r.productId,
      rawName: r.productName,
      catalogMap: params.translationCatalog,
    })
    const plannedQty = roundTo(r.plannedQty, 2)
    const comparablePlanQty = roundTo(r.comparablePlanQty, 2)
    const actualVal = isFuturePeriod ? null : r.hasActualEntry ? roundTo(r.actualQty, 2) : plannedQty > 0 && to < todayStr ? 0 : null

    let variance: number | null = null
    let achievementPercent: number | null = null
    let status: PlanProductStatus = 'INSUFFICIENT_DATA'

    if (plannedQty <= 0) {
      status = 'NO_PLAN'
    } else if (isFuturePeriod || actualVal === null) {
      status = to >= todayStr && from <= todayStr ? 'IN_PROGRESS' : 'INSUFFICIENT_DATA'
    } else {
      const targetRef = to > todayStr && from <= todayStr ? comparablePlanQty : plannedQty
      variance = roundTo(dec(actualVal).minus(dec(targetRef)).toNumber(), 2)
      achievementPercent = targetRef > 0 ? roundTo(dec(actualVal).div(dec(targetRef)).times(100).toNumber(), 2) : null

      if (achievementPercent !== null && achievementPercent > 100) {
        status = 'EXCEEDED'
      } else if (achievementPercent !== null && achievementPercent === 100) {
        status = 'ACHIEVED'
      } else if (to > todayStr && from <= todayStr) {
        status = 'IN_PROGRESS'
      } else {
        status = 'BEHIND'
      }
    }

    const remainingPlan = actualVal === null ? plannedQty : Math.max(0, roundTo(dec(plannedQty).minus(dec(actualVal)).toNumber(), 2))

    return {
      productId: r.productId,
      canonicalId: r.canonicalId,
      productName: r.productName,
      nameUz: names.uz,
      nameRu: names.ru,
      nameEn: names.en,
      unit: r.unit,
      plannedQty,
      comparablePlanQty,
      actualQty: actualVal,
      variance,
      achievementPercent,
      remainingPlan,
      status,
      estimatedQty: r.estimatedQty,
      estimatedToDateQty: r.estimatedToDateQty,
      estAchievementPercent:
        actualVal !== null && r.estimatedToDateQty !== null && r.estimatedToDateQty > 0
          ? roundTo(dec(actualVal).div(dec(r.estimatedToDateQty)).times(100).toNumber(), 1)
          : null,
    }
  })

  // Group KPI totals strictly by unit (never mix kg + dona)
  const kpisByUnit: Record<
    string,
    {
      unit: string
      totalPlan: number
      comparablePlanToDate: number
      actualOutput: number | null
      variance: number | null
      achievementPercent: number | null
      remainingPlan: number
      behindCount: number
      estimatedTotal: number | null
      estimatedToDate: number | null
      estAchievementPercent: number | null
    }
  > = {}

  const uniqueUnits = [...new Set(rows.map((r) => r.unit))]
  for (const unit of uniqueUnits) {
    const unitRows = rows.filter((r) => r.unit === unit)
    const totalPlan = roundTo(unitRows.reduce((s, r) => dec(s).plus(dec(r.plannedQty)).toNumber(), 0), 2)
    const comparablePlanToDate = roundTo(unitRows.reduce((s, r) => dec(s).plus(dec(r.comparablePlanQty)).toNumber(), 0), 2)
    const anyActual = unitRows.some((r) => r.actualQty !== null)
    const actualOutput = isFuturePeriod || !anyActual
      ? null
      : roundTo(unitRows.reduce((s, r) => dec(s).plus(dec(r.actualQty ?? 0)).toNumber(), 0), 2)

    const targetRef = to > todayStr && from <= todayStr ? comparablePlanToDate : totalPlan
    const variance = actualOutput !== null ? roundTo(dec(actualOutput).minus(dec(targetRef)).toNumber(), 2) : null
    const achievementPercent =
      actualOutput !== null && targetRef > 0
        ? roundTo(dec(actualOutput).div(dec(targetRef)).times(100).toNumber(), 2)
        : null
    const remainingPlan =
      actualOutput === null ? totalPlan : Math.max(0, roundTo(dec(totalPlan).minus(dec(actualOutput)).toNumber(), 2))
    const behindCount = unitRows.filter((r) => r.status === 'BEHIND').length

    const estRows = unitRows.filter((r) => r.estimatedQty !== null)
    const estimatedTotal = estRows.length ? estRows.reduce((n, r) => n + (r.estimatedQty || 0), 0) : null
    const estToDateRows = unitRows.filter((r) => r.estimatedToDateQty !== null)
    const estimatedToDate = estToDateRows.length ? estToDateRows.reduce((n, r) => n + (r.estimatedToDateQty || 0), 0) : null
    kpisByUnit[unit] = {
      unit,
      totalPlan,
      comparablePlanToDate,
      actualOutput,
      variance,
      achievementPercent,
      remainingPlan,
      behindCount,
      estimatedTotal,
      estimatedToDate,
      estAchievementPercent:
        actualOutput !== null && estimatedToDate !== null && estimatedToDate > 0 ? roundTo((actualOutput / estimatedToDate) * 100, 1) : null,
    }
  }

  // Chart: a day for today/a week, the calendar weeks of a month, the 12 months of a year, or the years
  type Bucket = { key: string; labelUz: string; labelRu: string; labelEn: string; from: string; to: string }
  const buckets: Bucket[] = []
  if (params.groupByChart === 'weeks' && params.year && params.month) {
    for (const w of weeksOfMonth(params.year, params.month)) {
      const span = `${w.from.slice(8, 10)}.${w.from.slice(5, 7)} – ${w.to.slice(8, 10)}.${w.to.slice(5, 7)}`
      buckets.push({ key: `w${w.week}`, labelUz: `${w.week}-hafta (${span})`, labelRu: `${w.week}-я нед. (${span})`, labelEn: `Week ${w.week} (${span})`, from: w.from, to: w.to })
    }
  } else if (params.groupByChart === 'months' && params.year) {
    for (const m of getYearMonths(params.year)) buckets.push({ key: m.yearMonth, labelUz: m.labelUz, labelRu: m.labelRu, labelEn: m.labelEn, from: m.from, to: m.to })
  } else if (params.groupByChart === 'years') {
    for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
      buckets.push({ key: String(y), labelUz: String(y), labelRu: String(y), labelEn: String(y), from: `${y}-01-01`, to: `${y}-12-31` })
    }
  } else if (params.groupByChart === 'days') {
    for (let d = from, i = 0; d <= to && i < 62; d = shiftDate(d, 1), i++) {
      const lbl = `${d.slice(8, 10)}.${d.slice(5, 7)}`
      buckets.push({ key: d, labelUz: lbl, labelRu: lbl, labelEn: lbl, from: d, to: d })
    }
  }
  const chartUnit = (params.chartUnit || 'kg').toLowerCase()
  const kgKeys = [...accMap.entries()].filter(([, a]) => (a.unit || 'kg').toLowerCase() === chartUnit).map(([k]) => k)
  const chartSeries: PlanVsActualChartPoint[] = buckets.map((bk) => {
    const pSum = roundTo(
      activePlans
        .filter((p) => p.planDate >= bk.from && p.planDate <= bk.to && (p.unit || 'kg').toLowerCase() === chartUnit)
        .reduce((s, p) => dec(s).plus(dec(p.plannedQuantity)).toNumber(), 0),
      2
    )
    const isFuture = bk.from > todayStr
    const aItems = isFuture ? [] : validActuals.filter((a) => a.date >= bk.from && a.date <= bk.to && (a.unit || 'kg').toLowerCase() === chartUnit)
    const aSum = isFuture ? null : aItems.length > 0 ? roundTo(aItems.reduce((s, a) => dec(s).plus(dec(a.quantity)).toNumber(), 0), 2) : bk.to < todayStr && pSum > 0 ? 0 : null
    let est: number | null = null
    for (const k of kgKeys) {
      const v = estimateOf(k, bk.from, bk.to)
      if (v !== null) est = (est || 0) + v
    }
    return { ...bk, plannedQty: pSum, actualQty: aSum, estimatedQty: est === null ? null : Math.round(est) }
  })

  return {
    selectedPeriod: { from, to },
    effectivePeriod: { from, to: effectiveActualTo },
    isFuture: isFuturePeriod,
    hasPlans: activePlans.length > 0,
    hasActuals: validActuals.length > 0,
    kpisByUnit,
    rows,
    chartSeries,
    behindProducts: rows.filter((r) => r.status === 'BEHIND'),
  }
}
