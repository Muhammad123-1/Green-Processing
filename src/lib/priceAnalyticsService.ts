import { Prisma } from '@prisma/client'
import { acceptedArrival, inventoryMeta, realNumber } from './inventoryReport'
import { matchReceiptCost, normalizedName } from './inventoryEvidence'
import { getMonthSequence, getMonthWeeks, getYearMonths } from './calendarWeeks'
import { shiftDate, tashkentDate } from './reportPeriod'

/** month: its weeks · year: its 12 months · multiYear: the months of the years · range: each day from–to */
export type PriceAnalyticsMode = 'month' | 'year' | 'multiYear' | 'range'

export interface NormalizedPurchaseReceipt {
  id: string
  date: string
  canonicalId: string
  productId: number | null
  productName: string
  quantity: number
  unit: string
  unitPrice: number | null
  totalValue: number | null
  hasVerifiedPrice: boolean
  priceSource: 'MATCHED_ACT' | 'STANDALONE_ACT' | 'UNPRICED'
  actNumber: string | null
  batchNumber: string | null
  supplierName: string | null
}

export interface PriceBucketPoint {
  key: string
  labelUz: string
  labelRu: string
  labelEn: string
  from: string
  to: string
  isFuture: boolean
  weightedAvgPrice: number | null
  minPrice: number | null
  maxPrice: number | null
  totalAcceptedQty: number
  pricedAcceptedQty: number
  verifiedPurchaseValue: number
  docCount: number
  unpricedDocCount: number
  pricedCoveragePercent: number | null
  isPartialPriceAverage: boolean
}

const dec = (n: number) => new Prisma.Decimal(String(n))
const roundTo = (n: number, places = 2) => dec(n).toDecimalPlaces(places).toNumber()

export function extractDeduplicatedPurchaseReceipts(params: {
  arrivals: any[]
  acts: any[]
  productsCatalog?: Array<{ id: number; name: string; unit?: string | null; type?: string | null }>
  todayStr?: string
}): NormalizedPurchaseReceipt[] {
  const todayStr = params.todayStr || tashkentDate()
  const receipts: NormalizedPurchaseReceipt[] = []
  const matchedActIds = new Set<number | string>()
  const arrivalSignatures = new Set<string>()

  const resolveProductId = (canonicalId: string) => {
    const matches = (params.productsCatalog || []).filter(
      (p) => p.type !== 'FINISHED_GOOD' && inventoryMeta(p.name).canonicalId === canonicalId
    )
    return matches.length === 1 ? matches[0].id : null
  }

  // 1. Accepted ShopArrivals deduplicated via matchReceiptCost against IncomingRawMaterialAct
  const acceptedArrivals = params.arrivals.filter(
    (a) => a.date && a.date <= todayStr && acceptedArrival(a) && (realNumber(a.quantity) ?? 0) > 0
  )

  for (const arrival of acceptedArrivals) {
    const qty = realNumber(arrival.quantity)!
    const meta = inventoryMeta(arrival.nomenclature || '')
    const match = matchReceiptCost(
      arrival,
      params.acts,
      (name) => inventoryMeta(name).canonicalId,
      acceptedArrivals
    )

    if (match.actId != null) {
      matchedActIds.add(match.actId)
    }

    const sig = `${arrival.date}|${meta.canonicalId}|${normalizedName(arrival.batch)}|${normalizedName(arrival.supplier)}|${roundTo(qty, 3)}`
    arrivalSignatures.add(sig)

    const unitPrice = match.status === 'VERIFIED' && match.price !== null && match.price > 0 ? match.price : null
    const totalValue = unitPrice !== null ? roundTo(dec(qty).times(dec(unitPrice)).toNumber(), 2) : null

    receipts.push({
      id: `arrival:${arrival.id}`,
      date: arrival.date,
      canonicalId: meta.canonicalId,
      productId: resolveProductId(meta.canonicalId),
      productName: meta.ru || arrival.nomenclature,
      quantity: qty,
      unit: meta.unit,
      unitPrice,
      totalValue,
      hasVerifiedPrice: unitPrice !== null,
      priceSource: unitPrice !== null ? 'MATCHED_ACT' : 'UNPRICED',
      actNumber: match.actNumber,
      batchNumber: arrival.batch || null,
      supplierName: arrival.supplier || null,
    })
  }

  // 2. Standalone IncomingRawMaterialActs not already represented by a ShopArrival (never double-count!)
  for (const act of params.acts) {
    if (!act.actDate || act.actDate > todayStr) continue
    if ((act.decisionRating ?? 0) < 4) continue
    if (act.id != null && matchedActIds.has(act.id)) continue

    const qty = realNumber(act.warehouseKg ?? act.acceptedQty)
    if (qty === null || qty <= 0) continue

    const meta = inventoryMeta(act.productName || '')
    const sig = `${act.actDate}|${meta.canonicalId}|${normalizedName(act.batchNumber)}|${normalizedName(act.supplierName)}|${roundTo(qty, 3)}`
    if (arrivalSignatures.has(sig)) continue

    const unitPrice = realNumber(act.pricePerKg)
    const validPrice = unitPrice !== null && unitPrice > 0 ? unitPrice : null
    const totalValue = validPrice !== null ? roundTo(dec(qty).times(dec(validPrice)).toNumber(), 2) : null

    receipts.push({
      id: `act:${act.id}`,
      date: act.actDate,
      canonicalId: meta.canonicalId,
      productId: resolveProductId(meta.canonicalId),
      productName: meta.ru || act.productName,
      quantity: qty,
      unit: meta.unit,
      unitPrice: validPrice,
      totalValue,
      hasVerifiedPrice: validPrice !== null,
      priceSource: validPrice !== null ? 'STANDALONE_ACT' : 'UNPRICED',
      actNumber: act.actNumber || null,
      batchNumber: act.batchNumber || null,
      supplierName: act.supplierName || null,
    })
  }

  return receipts.sort((a, b) => a.date.localeCompare(b.date))
}

function summarizeReceipts(receipts: NormalizedPurchaseReceipt[]) {
  let totalAcceptedQty = dec(0)
  let pricedAcceptedQty = dec(0)
  let totalValue = dec(0)
  let minPrice: number | null = null
  let maxPrice: number | null = null
  let pricedCount = 0
  let unpricedCount = 0

  for (const r of receipts) {
    totalAcceptedQty = totalAcceptedQty.plus(dec(r.quantity))
    if (r.hasVerifiedPrice && r.unitPrice !== null && r.unitPrice > 0) {
      pricedCount += 1
      pricedAcceptedQty = pricedAcceptedQty.plus(dec(r.quantity))
      totalValue = totalValue.plus(dec(r.quantity).times(dec(r.unitPrice)))
      if (minPrice === null || r.unitPrice < minPrice) minPrice = r.unitPrice
      if (maxPrice === null || r.unitPrice > maxPrice) maxPrice = r.unitPrice
    } else {
      unpricedCount += 1
    }
  }

  const weightedAvgPrice = pricedAcceptedQty.gt(0)
    ? roundTo(totalValue.div(pricedAcceptedQty).toNumber(), 2)
    : null
  const totalDocs = pricedCount + unpricedCount
  const pricedCoveragePercent =
    totalDocs > 0 ? roundTo(pricedAcceptedQty.div(totalAcceptedQty.gt(0) ? totalAcceptedQty : 1).times(100).toNumber(), 2) : null

  return {
    weightedAvgPrice,
    minPrice: minPrice !== null ? roundTo(minPrice, 2) : null,
    maxPrice: maxPrice !== null ? roundTo(maxPrice, 2) : null,
    totalAcceptedQty: roundTo(totalAcceptedQty.toNumber(), 2),
    pricedAcceptedQty: roundTo(pricedAcceptedQty.toNumber(), 2),
    verifiedPurchaseValue: roundTo(totalValue.toNumber(), 2),
    docCount: totalDocs,
    pricedDocCount: pricedCount,
    unpricedDocCount: unpricedCount,
    pricedCoveragePercent,
    isPartialPriceAverage: unpricedCount > 0 && pricedCount > 0,
  }
}

export function calculateProductPriceAnalytics(params: {
  receipts: NormalizedPurchaseReceipt[]
  canonicalId?: string | null
  productId?: number | null
  mode: PriceAnalyticsMode
  year: number
  month?: number
  startYear?: number
  endYear?: number
  /** range mode: the first and last day (at most 62 days) */
  from?: string
  to?: string
  todayStr?: string
}) {
  const todayStr = params.todayStr || tashkentDate()
  const productReceipts = params.receipts.filter((r) => {
    if (params.productId != null && r.productId != null) {
      return r.productId === params.productId
    }
    if (params.canonicalId) {
      return r.canonicalId === params.canonicalId
    }
    return true
  })

  interface RawBucket {
    key: string
    from: string
    to: string
    labelUz: string
    labelRu: string
    labelEn: string
  }

  let bucketsDef: RawBucket[] = []
  if (params.mode === 'range' && params.from && params.to) {
    const ddmm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`
    for (let d = params.from, i = 0; d <= params.to && i < 62; d = shiftDate(d, 1), i++) {
      bucketsDef.push({ key: d, from: d, to: d, labelUz: ddmm(d), labelRu: ddmm(d), labelEn: ddmm(d) })
    }
  } else if (params.mode === 'month') {
    const m = params.month || Number(todayStr.slice(5, 7))
    bucketsDef = getMonthWeeks(params.year, m).map((w) => ({
      key: `${params.year}-${String(m).padStart(2, '0')}-w${w.weekNumber}`,
      from: w.from,
      to: w.to,
      labelUz: w.labelUz,
      labelRu: w.labelRu,
      labelEn: w.labelEn,
    }))
  } else if (params.mode === 'year') {
    bucketsDef = getYearMonths(params.year).map((m) => ({
      key: m.yearMonth,
      from: m.from,
      to: m.to,
      labelUz: m.labelUz,
      labelRu: m.labelRu,
      labelEn: m.labelEn,
    }))
  } else {
    const startY = params.startYear ?? params.year - 1
    const endY = params.endYear ?? params.year
    bucketsDef = getMonthSequence(startY, endY).map((m) => ({
      key: m.yearMonth,
      from: m.from,
      to: m.to,
      labelUz: `${m.labelUz} ${m.year}`,
      labelRu: `${m.labelRu} ${m.year}`,
      labelEn: `${m.labelEn} ${m.year}`,
    }))
  }

  const series: PriceBucketPoint[] = bucketsDef.map((b) => {
    const isFuture = b.from > todayStr
    if (isFuture) {
      return {
        ...b,
        isFuture: true,
        weightedAvgPrice: null,
        minPrice: null,
        maxPrice: null,
        totalAcceptedQty: 0,
        pricedAcceptedQty: 0,
        verifiedPurchaseValue: 0,
        docCount: 0,
        unpricedDocCount: 0,
        pricedCoveragePercent: null,
        isPartialPriceAverage: false,
      }
    }

    const bucketReceipts = productReceipts.filter((r) => r.date >= b.from && r.date <= b.to)
    const s = summarizeReceipts(bucketReceipts)
    return {
      ...b,
      isFuture: false,
      weightedAvgPrice: s.weightedAvgPrice,
      minPrice: s.minPrice,
      maxPrice: s.maxPrice,
      totalAcceptedQty: s.totalAcceptedQty,
      pricedAcceptedQty: s.pricedAcceptedQty,
      verifiedPurchaseValue: s.verifiedPurchaseValue,
      docCount: s.docCount,
      unpricedDocCount: s.unpricedDocCount,
      pricedCoveragePercent: s.pricedCoveragePercent,
      isPartialPriceAverage: s.isPartialPriceAverage,
    }
  })

  // Overall period KPIs calculated strictly from ALL raw receipts in the selected range (never averaging bucket averages!)
  const rangeFrom = bucketsDef[0]?.from || `${params.year}-01-01`
  const rangeTo = bucketsDef[bucketsDef.length - 1]?.to || `${params.year}-12-31`
  const effectiveRangeTo = rangeTo > todayStr ? todayStr : rangeTo
  const rangeReceipts =
    rangeFrom > todayStr
      ? []
      : productReceipts.filter((r) => r.date >= rangeFrom && r.date <= effectiveRangeTo)

  const overall = summarizeReceipts(rangeReceipts)

  // Price Change % = (Last Average Price - First Average Price) / First Average Price * 100
  const pricedSeries = series.filter((pt) => pt.weightedAvgPrice !== null && pt.weightedAvgPrice > 0)
  let priceChangePercent: number | null = null
  if (pricedSeries.length >= 2) {
    const firstAvg = pricedSeries[0].weightedAvgPrice!
    const lastAvg = pricedSeries[pricedSeries.length - 1].weightedAvgPrice!
    if (firstAvg > 0) {
      priceChangePercent = roundTo(dec(lastAvg).minus(dec(firstAvg)).div(dec(firstAvg)).times(100).toNumber(), 2)
    }
  }

  return {
    selectedPeriod: { from: rangeFrom, to: rangeTo, mode: params.mode },
    effectivePeriod: { from: rangeFrom, to: effectiveRangeTo },
    kpis: {
      ...overall,
      priceChangePercent,
    },
    series,
    receiptsCount: rangeReceipts.length,
  }
}

/**
 * Sample (namuna) purchase receipts for showing how the price page works: NOT real data and never stored.
 * Deterministic per product and day (the same page shows the same numbers): a receipt about every other
 * day, a price that follows the seasons (dearer in winter) and rises a little each year, and about one
 * receipt in ten without a price so the coverage figure has something to show.
 */
const DEMO_BASE_PRICE: Record<string, number> = {
  prod_tomato: 12000,
  prod_iceberg: 15000,
  prod_iceberg_leaf: 15000,
  prod_cucumber: 10000,
  prod_onion: 5000,
  prod_onion_white: 5000,
  prod_cabbage: 4000,
  prod_carrot: 5000,
  prod_lemon: 25000,
  prod_mint: 30000,
  prod_celery: 20000,
  prod_lollo: 35000,
  prod_rucola: 40000,
  prod_spinach: 30000,
}

function demoRandom(seed: string) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
}

export function generateDemoPurchaseReceipts(params: {
  canonicalId: string
  productId: number | null
  productName: string
  unit: string
  from: string
  to: string
}): NormalizedPurchaseReceipt[] {
  const unit = (params.unit || 'kg').toLowerCase()
  const base = DEMO_BASE_PRICE[params.canonicalId] ?? (unit === 'dona' ? 3000 : 10000)
  const out: NormalizedPurchaseReceipt[] = []
  const firstYear = Number(params.from.slice(0, 4))
  let n = 0
  for (let d = params.from, guard = 0; d <= params.to && guard < 4000; d = shiftDate(d, 1), guard++) {
    const rnd = demoRandom(`${params.canonicalId}|${d}`)
    if (rnd() < 0.45) continue
    const dayOfYear = Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${d.slice(0, 4)}-01-01T00:00:00Z`)) / 86_400_000)
    const season = 1 + 0.25 * Math.cos((2 * Math.PI * (dayOfYear - 20)) / 365)
    const growth = 1 + 0.08 * (Number(d.slice(0, 4)) - firstYear) + 0.08 * (dayOfYear / 365)
    const noise = 1 + (rnd() - 0.5) * 0.12
    const price = Math.round((base * season * growth * noise) / 50) * 50
    const quantity = Math.round(unit === 'dona' ? 200 + rnd() * 1800 : 150 + rnd() * 1350)
    const priced = rnd() >= 0.1
    n += 1
    out.push({
      id: `demo-${params.canonicalId}-${d}`,
      date: d,
      canonicalId: params.canonicalId,
      productId: params.productId,
      productName: params.productName,
      quantity,
      unit,
      unitPrice: priced ? price : null,
      totalValue: priced ? price * quantity : null,
      hasVerifiedPrice: priced,
      priceSource: priced ? 'MATCHED_ACT' : 'UNPRICED',
      actNumber: `N-${String(n).padStart(4, '0')}`,
      batchNumber: null,
      supplierName: 'Namuna',
    })
  }
  return out
}
