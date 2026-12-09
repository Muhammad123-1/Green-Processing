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
