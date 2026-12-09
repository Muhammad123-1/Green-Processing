/**
 * Purchase order (xarid buyurtmasi) — the electronic copy of the paper nakladnoy Supply agrees with a supplier:
 * one supplier, one delivery day, several lines (product, unit, quantity, price, sum).
 *
 * Every line becomes an Order that shares the purchase number (ZK-YYYY-NNNNN). The warehouse manager
 * (Zavsklad) sees the lines under "Qabul topshiriqlari", weighs what came and confirms; only then the goods
 * enter the stock (ShopArrival) through the receiving flow. Until then they are "waiting".
 * Pure rules here (tested); the database part is in the purchase-orders API.
 */

export interface PurchaseLine {
  productId: number
  quantity: number
  price: number
  unit: string | null
}

const toNumber = (raw: unknown): number | null => {
  if (raw === undefined || raw === null || raw === '') return null
  const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

export function validatePurchaseLines(raw: unknown): { ok: true; lines: PurchaseLine[] } | { ok: false; error: string } {
  if (!Array.isArray(raw) || raw.length === 0) return { ok: false, error: 'Kamida bitta mahsulot qatori kiriting' }
  const lines: PurchaseLine[] = []
  const seen = new Set<number>()
  for (let i = 0; i < raw.length; i++) {
    const r = (raw[i] || {}) as Record<string, unknown>
    const no = i + 1
    const productId = Number(r.productId)
    if (!Number.isInteger(productId) || productId <= 0) return { ok: false, error: `${no}-qator: mahsulot tanlanmagan` }
    if (seen.has(productId)) return { ok: false, error: `${no}-qator: bu mahsulot buyurtmada ikki marta yozilgan` }
    seen.add(productId)
    const quantity = toNumber(r.quantity)
    if (quantity === null || quantity <= 0) return { ok: false, error: `${no}-qator: miqdor 0 dan katta bo'lishi kerak` }
    const price = toNumber(r.price)
    if (price === null) return { ok: false, error: `${no}-qator: narx kiritilmagan` }
    if (price < 0) return { ok: false, error: `${no}-qator: narx manfiy bo'lishi mumkin emas` }
    const unit = String(r.unit ?? '').trim() || null
    lines.push({ productId, quantity, price, unit })
  }
  return { ok: true, lines }
}

/** ZK-2026-00001 */
export const purchaseNumber = (year: string, seq: number) => `ZK-${year}-${String(seq).padStart(5, '0')}`

export const lineSum = (quantity: number, price: number) => Math.round(quantity * price * 100) / 100

export const purchaseTotal = (lines: Array<{ quantity: number; price: number | null }>) =>
  Math.round(lines.reduce((s, l) => s + (l.price == null ? 0 : l.quantity * l.price), 0) * 100) / 100
