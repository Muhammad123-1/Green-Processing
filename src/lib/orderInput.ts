/**
 * Validation for purchase orders / requisitions (Order model), shared by /api/orders and the
 * supplier portal. Bad input is rejected with a message instead of being silently replaced.
 */
export const ORDER_STATUSES = ['PENDING', 'IN_TRANSIT', 'SHIPPED', 'DELIVERED', 'ACCEPTED', 'PARTIAL', 'DELAYED', 'CANCELLED'] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

/** Closed orders: delivered/accepted or cancelled. Their status no longer moves. */
export const CLOSED_ORDER_STATUSES: readonly string[] = ['DELIVERED', 'ACCEPTED', 'CANCELLED']

/** What a supplier may report from the portal: the truck left, or it arrived. */
const SUPPLIER_TRANSITIONS: Record<string, readonly string[]> = {
  PENDING: ['IN_TRANSIT', 'DELIVERED'],
  DELAYED: ['IN_TRANSIT', 'DELIVERED'],
  IN_TRANSIT: ['DELIVERED'],
  SHIPPED: ['DELIVERED'],
}

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === 'string' && (ORDER_STATUSES as readonly string[]).includes(value)
}

export function supplierCanSetStatus(from: string, to: string) {
  return (SUPPLIER_TRANSITIONS[from] || []).includes(to)
}

type Result<T> = { ok: true; value: T } | { ok: false; error: string }

/** Optional non-negative number: undefined = not sent, null = cleared. */
export function optionalQuantity(raw: unknown, label: string): Result<number | null | undefined> {
  if (raw === undefined) return { ok: true, value: undefined }
  if (raw === null || raw === '') return { ok: true, value: null }
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.replace(',', '.').trim()) : NaN
  if (!Number.isFinite(n) || n < 0) return { ok: false, error: `${label} manfiy bo‘lmagan son bo‘lishi kerak` }
  return { ok: true, value: n }
}

export function parseExpectedDate(raw: unknown): Result<Date> {
  if (raw === undefined || raw === null || raw === '') return { ok: false, error: 'Kelish sanasi kiritilmagan' }
  const d = new Date(String(raw))
  if (Number.isNaN(d.getTime())) return { ok: false, error: 'Kelish sanasi noto‘g‘ri' }
  const year = d.getUTCFullYear()
  if (year < 2020 || year > 2100) return { ok: false, error: 'Kelish sanasi noto‘g‘ri (yil)' }
  return { ok: true, value: d }
}

/** delivered >= accepted + rejected, when they are known */
export function checkReceivedQuantities(q: { delivered?: number | null; accepted?: number | null; rejected?: number | null }): string | null {
  const { delivered, accepted, rejected } = q
  if (delivered != null && accepted != null && accepted > delivered + 1e-9) return 'Qabul qilingan miqdor yetkazilgandan ko‘p bo‘lishi mumkin emas'
  if (delivered != null && accepted != null && rejected != null && accepted + rejected > delivered + 1e-9) {
    return 'Qabul qilingan + rad etilgan miqdor yetkazilgandan ko‘p bo‘lishi mumkin emas'
  }
  return null
}
