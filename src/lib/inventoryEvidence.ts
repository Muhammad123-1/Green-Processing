type Row = Record<string, any>
export const normalizedName = (value: unknown) => String(value ?? '').normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ')
const number = (v: unknown) => (typeof v === 'number' || (typeof v === 'string' && v.trim())) && Number.isFinite(Number(v)) ? Number(v) : null

/** Supplier name without legal form / notes: "ECO-GROW MAS'ULIYATI CHEKLANGAN JAMIYAT" and "ECO-GROW (…)" -> "eco-grow". */
export const supplierKey = (value: unknown) =>
  normalizedName(value)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/(^|\s)(mas['`’ʻ]?uliyati cheklangan jamiyat|mchj|ooo|ооо|мчж|ип|xk|чп)(?=\s|$)/giu, ' ')
    .replace(/["«»]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/**
 * The act's supplier must agree with the arrival's. A ShopArrival row with no supplier
 * written does not contradict any act; date + product + batch + exact quantity (and a
 * single such act) still have to match before a price is accepted.
 */
/** Looser key for looking a supplier up by name: "eco grow", "ECO-GROW", "ECO-GROW MChJ" -> "ecogrow". */
export const supplierLookupKey = (value: unknown) => supplierKey(value).replace(/[^\p{L}\p{N}]/gu, '')

export const supplierMatches = (actSupplier: unknown, arrivalSupplier: unknown) => {
  const arrivalKey = supplierKey(arrivalSupplier)
  return !arrivalKey || supplierKey(actSupplier) === arrivalKey
}

export function matchReceiptCost(arrival: Row, acts: Row[], identity: (name: string) => string, arrivals: Row[] = []) {
  // A receipt confirmed through an electronic nakladnoy carries its own purchase price (entered by
  // Supply, checked against the weighed quantity): that is the verified cost of exactly this arrival.
  const receiptPrice = arrival.goodsReceiptId != null ? number(arrival.unitPrice) : null
  if (receiptPrice !== null && receiptPrice >= 0) {
    return { status: 'VERIFIED', reason: 'ELECTRONIC_NAKLADNOY', price: receiptPrice, actId: null, actNumber: arrival.ttnNumber || `NAK#${arrival.goodsReceiptId}`, candidateActIds: [] as any[], peerArrivalIds: [] as any[] }
  }
  const sameReceipt = (a: Row) => a.decisionRating >= 4 && a.actDate === arrival.date && identity(a.productName) === identity(arrival.nomenclature) && supplierMatches(a.supplierName, arrival.supplier)
  const quantity = number(arrival.quantity)
  const sameQuantity = (a: Row) => number(a.warehouseKg) !== null && quantity !== null && Math.abs(Number(a.warehouseKg) - quantity) <= 0.0001
  const batchCandidates = acts.filter(a => sameReceipt(a) && arrival.batch && normalizedName(a.batchNumber) === normalizedName(arrival.batch))
  // The shop ledger numbers batches per day (1, 2, 3) while the QC act keeps the act's own
  // batch number (21, 22, 23). When no act carries the arrival's batch at all, the act is
  // identified by date + product + supplier + exact quantity instead — still one act only.
  const batchFallback = batchCandidates.length === 0
  const candidates = batchFallback ? acts.filter(a => sameReceipt(a) && sameQuantity(a)) : batchCandidates
  const exact = candidates.filter(sameQuantity)
  const peers = arrivals.filter(a => a.id !== arrival.id && a.date === arrival.date && identity(a.nomenclature) === identity(arrival.nomenclature) && normalizedName(a.batch) === normalizedName(arrival.batch) && normalizedName(a.supplier) === normalizedName(arrival.supplier) && number(a.quantity) === quantity)
  const price = exact.length === 1 ? number(exact[0].pricePerKg) : null
  const status = exact.length === 1 && !peers.length && price !== null && price >= 0 ? 'VERIFIED' : candidates.length || exact.length || peers.length ? 'AMBIGUOUS' : 'MISSING'
  const reason = status === 'VERIFIED' ? (batchFallback ? 'PRODUCT_DATE_SUPPLIER_QUANTITY' : 'PRODUCT_DATE_BATCH_SUPPLIER_QUANTITY') : peers.length ? 'DOCUMENT_REUSE_OR_DUPLICATE_RECEIPT' : exact.length > 1 ? 'MULTIPLE_DOCUMENTS' : candidates.length && !exact.length ? 'QUANTITY_MISMATCH' : exact.length === 1 ? 'MISSING_OR_INVALID_PRICE' : 'NO_DOCUMENT'
  return { status, reason, price: status === 'VERIFIED' ? price : null, actId: status === 'VERIFIED' ? exact[0].id ?? null : null, actNumber: status === 'VERIFIED' ? exact[0].actNumber : null, candidateActIds: candidates.map(a => a.id), peerArrivalIds: peers.map(a => a.id) }
}

export function catalogIdentity(name: string, products: Row[], identity: (name: string) => string) {
  // The shop raw-material ledger cannot silently absorb a finished-good catalog record.
  const candidates = products.filter(p => p.type !== 'FINISHED_GOOD' && identity(p.name) === identity(name))
  return { status: candidates.length === 1 ? 'VERIFIED' : candidates.length ? 'AMBIGUOUS' : 'MISSING', productId: candidates.length === 1 ? candidates[0].id : null, candidates, candidateIds: candidates.map(p => p.id) }
}
