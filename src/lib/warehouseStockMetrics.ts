import { Prisma } from '@prisma/client'

export type WarehouseStockStatus =
  | 'OUT_OF_STOCK'
  | 'LOW'
  | 'SUFFICIENT'
  | 'EXCESS'
  | 'UNKNOWN'
  | 'NEGATIVE_INTEGRITY_ERROR'

export interface StockCoverageResult {
  days: number | null
  weeks: number | null
  avgDailyConsumption: number | null
  state: 'KNOWN' | 'UNKNOWN' | 'NO_CONSUMPTION' | 'OUT_OF_STOCK' | 'NEGATIVE_STOCK' | 'INSUFFICIENT_COVERAGE'
}

export interface UnitTotalBucket {
  unit: string
  totalQty: number | null
  partialKnownQty: number
  knownCount: number
  unknownCount: number
  isPartial: boolean
}

export interface WarehouseTotalsSummary {
  scopeLabel: { uz: string; ru: string; en: string }
  totalProducts: number
  primaryCount: number
  secondaryCount: number
  byUnit: Record<string, UnitTotalBucket>
  primaryByUnit: Record<string, UnitTotalBucket>
  secondaryByUnit: Record<string, UnitTotalBucket>
  statusCounts: {
    sufficient: number
    low: number
    excess: number
    outOfStock: number
    unknown: number
    negative: number
  }
}

const dec = (n: number) => new Prisma.Decimal(String(n))
const roundTo = (n: number, places = 2) => dec(n).toDecimalPlaces(places).toNumber()

export function normalizeWarehouseUnit(unit?: string | null): string {
  const u = String(unit || 'kg').trim().toLowerCase()
  if (u === 'кг' || u === 'kg' || u === 'килограмм') return 'kg'
  if (u === 'шт' || u === 'dona' || u === 'штук' || u === 'pcs') return 'dona'
  if (u === 'л' || u === 'l' || u === 'литр' || u === 'litr') return 'litr'
  if (u === 'quti' || u === 'коробка') return 'quti'
  return u || 'kg'
}

export function calculateStockCoverage(params: {
  currentStock: number | null | undefined
  avgWeeklyConsumption: number | null | undefined
  consumptionReliable?: boolean
}): StockCoverageResult {
  const stock = params.currentStock ?? null
  const weekly = params.avgWeeklyConsumption ?? null
  const avgDaily = weekly !== null && Number.isFinite(weekly) ? dec(weekly).div(7).toNumber() : null

  if (stock === null || !Number.isFinite(stock)) {
    return { days: null, weeks: null, avgDailyConsumption: avgDaily, state: 'UNKNOWN' }
  }
  if (stock < 0) {
    return { days: null, weeks: null, avgDailyConsumption: avgDaily, state: 'NEGATIVE_STOCK' }
  }
  if (params.consumptionReliable === false) {
    return { days: null, weeks: null, avgDailyConsumption: avgDaily, state: 'INSUFFICIENT_COVERAGE' }
  }
  if (weekly === null || !Number.isFinite(weekly)) {
    return { days: null, weeks: null, avgDailyConsumption: null, state: 'UNKNOWN' }
  }
  if (weekly <= 0) {
    return { days: null, weeks: null, avgDailyConsumption: weekly, state: 'NO_CONSUMPTION' }
  }
  if (stock === 0) {
    return { days: 0, weeks: 0, avgDailyConsumption: avgDaily, state: 'OUT_OF_STOCK' }
  }

  const weeks = dec(stock).div(weekly).toNumber()
  const days = dec(weeks).times(7).toNumber()
  return {
    days: roundTo(days, 2),
    weeks: roundTo(weeks, 2),
    avgDailyConsumption: avgDaily,
    state: 'KNOWN',
  }
}

export function calculateTheoreticalMaxStock(params: {
  avgDailyConsumption: number | null | undefined
  maxStorageDays: number | null | undefined
  approvedMaxRecommendedStock?: number | null | undefined
}): {
  value: number | null
  source: 'APPROVED_CONFIG' | 'THEORETICAL_CALCULATION' | 'UNCONFIGURED'
} {
  if (params.approvedMaxRecommendedStock != null && Number.isFinite(params.approvedMaxRecommendedStock) && params.approvedMaxRecommendedStock > 0) {
    return {
      value: roundTo(params.approvedMaxRecommendedStock, 2),
      source: 'APPROVED_CONFIG',
    }
  }
  if (
    params.avgDailyConsumption != null &&
    params.avgDailyConsumption > 0 &&
    params.maxStorageDays != null &&
    params.maxStorageDays > 0
  ) {
    return {
      value: roundTo(dec(params.avgDailyConsumption).times(params.maxStorageDays).toNumber(), 2),
      source: 'THEORETICAL_CALCULATION',
    }
  }
  return { value: null, source: 'UNCONFIGURED' }
}

/**
 * Computes traffic-light stock status accurately:
 * - Positive stock is NEVER marked OUT_OF_STOCK.
 * - OUT_OF_STOCK applies strictly when currentStock === 0.
 * - Negative stock returns NEGATIVE_INTEGRITY_ERROR (never silently coerced to 0).
 * - Unknown stock returns UNKNOWN.
 */
export function calculateStockStatus(params: {
  currentStock: number | null | undefined
  minStockLevel?: number | null | undefined
  maxRecommendedStock?: number | null | undefined
  maxStorageDays?: number | null | undefined
  coverageDays?: number | null | undefined
}): WarehouseStockStatus {
  const stock = params.currentStock ?? null
  if (stock === null || !Number.isFinite(stock)) {
    return 'UNKNOWN'
  }
  if (stock < 0) {
    return 'NEGATIVE_INTEGRITY_ERROR'
  }
  if (stock === 0) {
    return 'OUT_OF_STOCK'
  }

  // Positive stock (> 0): NEVER OUT_OF_STOCK
  const minLevel = params.minStockLevel ?? null
  const maxRec = params.maxRecommendedStock ?? null
  const maxDays = params.maxStorageDays ?? null
  const covDays = params.coverageDays ?? null

  if (minLevel !== null && minLevel > 0 && stock <= minLevel) {
    return 'LOW'
  }
  if (
    (maxRec !== null && maxRec > 0 && stock > maxRec) ||
    (maxDays !== null && maxDays > 0 && covDays !== null && covDays > maxDays)
  ) {
    return 'EXCESS'
  }
  if ((minLevel !== null && minLevel >= 0) || covDays !== null) {
    return 'SUFFICIENT'
  }
  return 'UNKNOWN'
}

export function formatDailyConsumption(value: number | null | undefined, lang: string = 'uz'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  const locale = lang === 'ru' ? 'ru-RU' : lang === 'en' ? 'en-US' : 'uz-UZ'
  return roundTo(value, 2).toLocaleString(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
}

function accumulateByUnit(
  items: Array<{ currentStock: number | null | undefined; unit?: string | null }>
): Record<string, UnitTotalBucket> {
  const grouped = new Map<string, { knownValues: number[]; unknownCount: number }>()
  for (const item of items) {
    const unit = normalizeWarehouseUnit(item.unit)
    const entry = grouped.get(unit) || { knownValues: [], unknownCount: 0 }
    if (item.currentStock === null || item.currentStock === undefined || !Number.isFinite(item.currentStock)) {
      entry.unknownCount += 1
    } else {
      entry.knownValues.push(item.currentStock)
    }
    grouped.set(unit, entry)
  }

  const out: Record<string, UnitTotalBucket> = {}
  for (const [unit, entry] of grouped.entries()) {
    const partialSum = entry.knownValues.reduce((acc, v) => dec(acc).plus(dec(v)).toNumber(), 0)
    const roundedPartial = roundTo(partialSum, 2)
    out[unit] = {
      unit,
      totalQty: entry.unknownCount === 0 && entry.knownValues.length > 0 ? roundedPartial : null,
      partialKnownQty: roundedPartial,
      knownCount: entry.knownValues.length,
      unknownCount: entry.unknownCount,
      isPartial: entry.unknownCount > 0 && entry.knownValues.length > 0,
    }
  }
  return out
}

export function summarizeWarehouseTotals(
  items: Array<{
    category?: 'PRIMARY' | 'SECONDARY' | string | null
    unit?: string | null
    currentStock: number | null | undefined
    minStockLevel?: number | null | undefined
    maxRecommendedStock?: number | null | undefined
    maxStorageDays?: number | null | undefined
    coverageDays?: number | null | undefined
  }>,
  scopeLabel = {
    uz: 'Faol katalog va tasdiqlangan zaxira bo‘yicha barcha mahsulotlar',
    ru: 'Все позиции активного каталога и подтвержденного остатка',
    en: 'All active catalog and verified stock items',
  }
): WarehouseTotalsSummary {
  const primary = items.filter((i) => i.category !== 'SECONDARY')
  const secondary = items.filter((i) => i.category === 'SECONDARY')

  const statusCounts = {
    sufficient: 0,
    low: 0,
    excess: 0,
    outOfStock: 0,
    unknown: 0,
    negative: 0,
  }

  for (const item of items) {
    const st = calculateStockStatus({
      currentStock: item.currentStock,
      minStockLevel: item.minStockLevel,
      maxRecommendedStock: item.maxRecommendedStock,
      maxStorageDays: item.maxStorageDays,
      coverageDays: item.coverageDays,
    })
    if (st === 'SUFFICIENT') statusCounts.sufficient++
    else if (st === 'LOW') statusCounts.low++
    else if (st === 'EXCESS') statusCounts.excess++
    else if (st === 'OUT_OF_STOCK') statusCounts.outOfStock++
    else if (st === 'NEGATIVE_INTEGRITY_ERROR') statusCounts.negative++
    else statusCounts.unknown++
  }

  return {
    scopeLabel,
    totalProducts: items.length,
    primaryCount: primary.length,
    secondaryCount: secondary.length,
    byUnit: accumulateByUnit(items),
    primaryByUnit: accumulateByUnit(primary),
    secondaryByUnit: accumulateByUnit(secondary),
    statusCounts,
  }
}
