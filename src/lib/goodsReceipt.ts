/**
 * Purchase receiving flow (elektron nakladnoy):
 *   1-2. Supply (Ta'minot) agrees the price with the supplier and enters the order with its purchase price.
 *   3.   The order appears as a receiving task for the warehouse manager (Zavsklad).
 *   4.   Zavsklad weighs the delivery and enters the actual, supplier-invoice and rejected quantities.
 *   5.   Any difference (quantity vs order / supplier invoice, rejected goods, missing price) is a
 *        discrepancy: Supply or the director resolves it.
 *   6.   Without differences (or once resolved) the electronic nakladnoy is created automatically.
 *   7.   The accepted quantity enters the warehouse ledger (ShopArrival) with its purchase price, so the
 *        stock balance and the received value are updated.
 *   8.   Director, finance and accounting see the nakladnoys and their amounts.
 * Pure rules live here (tested); database work is in goodsReceiptService.ts.
 */

const normalizeRole = (role?: string | null) => String(role || '').trim().toUpperCase()

/** Zavsklad (WAREHOUSE_MANAGER) checks and confirms what actually arrived; the ordinary storekeeper
 *  (WAREHOUSE) takes the confirmed goods over and issues them to the shop and the kitchen. */
export function canReceiveGoods(role?: string | null): boolean {
  return ['WAREHOUSE_MANAGER', 'ADMIN'].includes(normalizeRole(role))
}

/** Differences are settled by procurement or management. */
export function canResolveReceipts(role?: string | null): boolean {
  return ['SUPPLY', 'DIRECTOR', 'ADMIN'].includes(normalizeRole(role))
}

/** The receiving chain sees the tasks and the nakladnoys; the storekeeper (WAREHOUSE) does not. */
export function canViewReceipts(role?: string | null): boolean {
  return ['WAREHOUSE_MANAGER', 'SUPPLY', 'DIRECTOR', 'ADMIN', 'ACCOUNTING', 'ACCOUNTANT'].includes(normalizeRole(role))
}

/** Purchase prices and amounts: procurement, management, accounting and the Zavsklad, who checks the
 *  delivery against the price Supply agreed (what should come, from whom, how much, at what price). */
export function canSeeReceiptAmounts(role?: string | null): boolean {
  return ['SUPPLY', 'DIRECTOR', 'ADMIN', 'ACCOUNTING', 'ACCOUNTANT', 'WAREHOUSE_MANAGER'].includes(normalizeRole(role))
}

/** Order statuses that still wait for the warehouse. */
export const RECEIVABLE_ORDER_STATUSES = ['PENDING', 'IN_TRANSIT', 'SHIPPED', 'DELAYED'] as const

/** Quantities may differ by up to 1% (at least 0.01 of a unit) before it counts as a difference. */
export const RECEIPT_TOLERANCE_SHARE = 0.01

export function withinTolerance(a: number, b: number): boolean {
  const limit = Math.max(0.01, Math.max(Math.abs(a), Math.abs(b)) * RECEIPT_TOLERANCE_SHARE)
  return Math.abs(a - b) <= limit + 1e-9
}

export type DiscrepancyCode = 'QTY_VS_ORDER' | 'QTY_VS_INVOICE' | 'REJECTED' | 'NO_PRICE'

export interface Discrepancy {
  code: DiscrepancyCode
  text: string
}

const fmt = (n: number) => String(Math.round(n * 1000) / 1000)

export function detectDiscrepancies(q: {
  orderedQty: number
  invoiceQty?: number | null
  actualQty: number
  rejectedQty?: number | null
  unitPrice?: number | null
  unit?: string
}): Discrepancy[] {
  const unit = q.unit || 'kg'
  const out: Discrepancy[] = []
  if (!withinTolerance(q.actualQty, q.orderedQty)) {
    const d = q.actualQty - q.orderedQty
    out.push({ code: 'QTY_VS_ORDER', text: `Buyurtma ${fmt(q.orderedQty)} ${unit}, keldi ${fmt(q.actualQty)} ${unit} (${d > 0 ? '+' : ''}${fmt(d)} ${unit})` })
  }
  if (q.invoiceQty != null && !withinTolerance(q.actualQty, q.invoiceQty)) {
    const d = q.actualQty - q.invoiceQty
    out.push({ code: 'QTY_VS_INVOICE', text: `Ta'minotchi nakladnoyida ${fmt(q.invoiceQty)} ${unit}, haqiqatda ${fmt(q.actualQty)} ${unit} (${d > 0 ? '+' : ''}${fmt(d)} ${unit})` })
  }
  if ((q.rejectedQty || 0) > 0) {
    out.push({ code: 'REJECTED', text: `Yaroqsiz / qaytarilgan: ${fmt(q.rejectedQty!)} ${unit}` })
  }
  if (q.unitPrice == null || !(q.unitPrice >= 0)) {
    out.push({ code: 'NO_PRICE', text: "Xarid narxi kiritilmagan (Ta'minot kiritishi kerak)" })
  }
  return out
}

/** Accepted into stock = what was weighed minus what was rejected. */
export function defaultAcceptedQty(actualQty: number, rejectedQty?: number | null): number {
  return Math.max(0, Math.round((actualQty - (rejectedQty || 0)) * 1000) / 1000)
}

export function receiptAmount(acceptedQty: number | null | undefined, unitPrice: number | null | undefined): number | null {
  if (acceptedQty == null || unitPrice == null) return null
  return Math.round(acceptedQty * unitPrice * 100) / 100
}

/** NAK-2026-000123 */
export function nakladnoyNumber(year: string | number, seq: number): string {
  return `NAK-${year}-${String(seq).padStart(6, '0')}`
}

/** Order status after the receipt is confirmed: fully accepted, or partly. */
export function orderStatusAfterReceipt(orderedQty: number, acceptedQty: number): 'ACCEPTED' | 'PARTIAL' {
  return acceptedQty + 1e-9 >= orderedQty || withinTolerance(acceptedQty, orderedQty) ? 'ACCEPTED' : 'PARTIAL'
}
