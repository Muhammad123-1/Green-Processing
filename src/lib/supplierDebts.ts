import { prisma } from '@/lib/prisma'
import { matchReceiptCost, supplierLookupKey } from '@/lib/inventoryEvidence'
import { inventoryMeta } from '@/lib/inventoryReport'
import { tashkentDate } from '@/lib/reportPeriod'

/** Payment term used for "overdue": a delivery is due this many days after it arrived. */
export const SUPPLIER_PAYMENT_TERM_DAYS = 14

type Row = Record<string, any>

export interface DebtDelivery {
  date: string
  /** null when the delivery has no single verified QC act price */
  amount: number | null
}

/**
 * Splits what is still owed into overdue and not-yet-due. Payments settle the oldest deliveries
 * first (FIFO), so only deliveries older than the term that payments have not covered are overdue.
 */
export function splitOutstandingDebt(deliveries: DebtDelivery[], paid: number, today: string, termDays = SUPPLIER_PAYMENT_TERM_DAYS) {
  const cutoff = shiftDays(today, -termDays)
  const priced = deliveries.filter((d): d is { date: string; amount: number } => d.amount !== null)
  const purchased = sumMoney(priced.map((d) => d.amount))
  const dueByNow = sumMoney(priced.filter((d) => d.date <= cutoff).map((d) => d.amount))
  const remaining = Math.max(0, purchased - paid)
  const overdue = Math.max(0, Math.min(remaining, dueByNow - paid))
  return {
    purchased,
    remaining,
    overdue,
    notYetDue: remaining - overdue,
    /** paid more than the priced deliveries (advance, or deliveries without a verified price) */
    advance: Math.max(0, paid - purchased),
  }
}

function shiftDays(ymd: string, days: number) {
  const d = new Date(`${ymd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Sums whole-sum amounts (UZS has no fractional unit in use) without float drift. */
function sumMoney(values: number[]) {
  return values.reduce((s, v) => s + Math.round(v), 0)
}

/**
 * Picks the one supplier a payment belongs to from its description ("ECO-GROW xomashyo qarzini
 * to'lash"). The longest matching supplier key wins, so "Ekogrof Plus" is not also paid to
 * "Ekogrof"; a payment is never counted for two suppliers.
 */
export function matchPaymentSupplier(description: string | null | undefined, supplierKeys: string[]): string | null {
  const text = supplierLookupKey(description || '')
  if (!text) return null
  let best: string | null = null
  for (const key of supplierKeys) {
    if (key.length >= 3 && text.includes(key) && (!best || key.length > best.length)) best = key
  }
  return best
}

export async function calculateSupplierDebts() {
  const [suppliers, shopArrivals, acts, expenseTransactions] = await Promise.all([
    prisma.supplier.findMany({ orderBy: { name: 'asc' } }),
    prisma.shopArrival.findMany({ orderBy: { date: 'desc' } }),
    prisma.incomingRawMaterialAct.findMany({ orderBy: { actDate: 'desc' } }),
    prisma.transaction.findMany({
      where: { type: 'EXPENSE' },
      include: { bankAccount: true },
      orderBy: { date: 'desc' },
    }),
  ])

  const identity = (name: string) => inventoryMeta(name).canonicalId
  const actsByDate = new Map<string, Row[]>()
  for (const a of acts) actsByDate.set(a.actDate, [...(actsByDate.get(a.actDate) || []), a])
  const arrivalsByDate = new Map<string, Row[]>()
  for (const a of shopArrivals) arrivalsByDate.set(a.date, [...(arrivalsByDate.get(a.date) || []), a])

  const newSupplier = (id: number | string, name: string, phone = '-', inn = '-') => ({
    id,
    name,
    phone,
    inn,
    currency: 'UZS',
    totalPurchasedUzs: 0,
    totalPaidUzs: 0,
    remainingDebtUzs: 0,
    overdueDebtUzs: 0,
    notYetDueUzs: 0,
    advanceUzs: 0,
    actsCount: 0,
    unpricedCount: 0,
    unpricedQuantity: 0,
    invoicesCount: 0,
    lastDeliveryDate: null as string | null,
    status: 'PAID',
    acts: [] as any[],
    invoices: [] as any[],
    payments: [] as any[],
    deliveries: [] as DebtDelivery[],
  })
  type SupplierDebt = ReturnType<typeof newSupplier>

  // One entry per supplier, keyed by the normalised name ("ECO-GROW MChJ" == "eco grow")
  const byKey = new Map<string, SupplierDebt>()
  for (const s of suppliers) {
    const key = supplierLookupKey(s.name)
    if (!key || byKey.has(key)) continue
    byKey.set(key, newSupplier(s.id, s.name.trim(), s.phone || '-', s.shortName || '-'))
  }
  const supplierFor = (rawName: string) => {
    const key = supplierLookupKey(rawName)
    let sup = byKey.get(key)
    if (!sup) {
      sup = newSupplier(`virtual-${key}`, rawName.trim())
      byKey.set(key, sup)
    }
    return sup
  }

  // 1. Purchases: accepted shop arrivals, priced only by their own verified QC act
  //    (same date, product, supplier, batch and exact quantity — one act). Batch numbers repeat
  //    every day, so a batch number alone would take another day's or another product's price.
  for (const sa of shopArrivals) {
    if (!sa.supplier || !sa.quantity || sa.quantity <= 0) continue
    if (sa.finalDecision && sa.finalDecision.toLowerCase().includes('брак')) continue // rejected: not payable

    const sup = supplierFor(sa.supplier)
    const match = matchReceiptCost(sa, actsByDate.get(sa.date) || [], identity, arrivalsByDate.get(sa.date) || [])
    const amount = match.price !== null ? Math.round(sa.quantity * match.price) : null

    sup.actsCount += 1
    sup.deliveries.push({ date: sa.date, amount })
    if (amount === null) {
      sup.unpricedCount += 1
      sup.unpricedQuantity += sa.quantity
    }
    if (!sup.lastDeliveryDate || sa.date > sup.lastDeliveryDate) sup.lastDeliveryDate = sa.date

    sup.acts.push({
      id: sa.id,
      actNumber: match.actNumber || (sa.ttnNumber ? `TTN-${sa.ttnNumber}` : sa.batch ? String(sa.batch).replace(/^#/, '') : `KIRIM-${sa.id}`),
      date: sa.date,
      product: sa.nomenclature || 'Xomashyo',
      quantityKg: Math.round(sa.quantity * 10) / 10,
      pricePerKg: match.price,
      totalAmount: amount,
      priceStatus: match.status,
      priceReason: match.status === 'VERIFIED' ? null : match.reason,
      inspector: sa.qcSign || sa.warehouseSign || 'Sifat Nazorati',
    })
  }

  // 2. Payments: each expense belongs to at most one supplier
  const keys = [...byKey.keys()]
  for (const tx of expenseTransactions) {
    const key = matchPaymentSupplier(tx.description, keys)
    if (!key) continue
    const sup = byKey.get(key)!
    sup.totalPaidUzs += Math.round(tx.amount)
    sup.payments.push({
      id: tx.id,
      date: tashkentDate(tx.date),
      amount: tx.amount,
      accountName: tx.bankAccount?.name || 'Bank / Kassa',
      category: tx.category || "Ta'minotchi to'lovi",
    })
  }

  // 3. Balances
  const today = tashkentDate()
  let totalPurchasedAll = 0
  let totalPaidAll = 0
  let totalOutstandingDebtAll = 0
  let totalOverdueDebtAll = 0
  let totalUnpricedCount = 0
  let suppliersWithDebtCount = 0

  const suppliersList = Array.from(byKey.values())
    .filter((s) => s.actsCount > 0 || s.totalPaidUzs > 0)
    .map((s) => {
      const split = splitOutstandingDebt(s.deliveries, s.totalPaidUzs, today)
      s.totalPurchasedUzs = split.purchased
      s.remainingDebtUzs = split.remaining
      s.overdueDebtUzs = split.overdue
      s.notYetDueUzs = split.notYetDue
      s.advanceUzs = split.advance
      s.unpricedQuantity = Math.round(s.unpricedQuantity * 10) / 10

      if (s.remainingDebtUzs > 0) {
        suppliersWithDebtCount++
        s.status = s.overdueDebtUzs > 0 ? 'OVERDUE' : s.totalPaidUzs > 0 ? 'PARTIAL' : 'UNPAID'
      } else {
        s.status = 'PAID'
      }

      totalPurchasedAll += s.totalPurchasedUzs
      totalPaidAll += s.totalPaidUzs
      totalOutstandingDebtAll += s.remainingDebtUzs
      totalOverdueDebtAll += s.overdueDebtUzs
      totalUnpricedCount += s.unpricedCount

      // Per delivery: due date and whether payments (oldest first) have covered it
      let unallocated = s.totalPaidUzs
      for (const act of [...s.acts].sort((a: any, b: any) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0))) {
        act.dueDate = shiftDays(act.date, SUPPLIER_PAYMENT_TERM_DAYS)
        if (act.totalAmount === null) {
          act.settled = null
          act.isOverdue = false
          continue
        }
        act.settled = unallocated >= act.totalAmount
        unallocated = Math.max(0, unallocated - act.totalAmount)
        act.isOverdue = !act.settled && act.dueDate <= today
      }

      s.acts.sort((a: any, b: any) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0))
      s.payments.sort((a: any, b: any) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0))
      const { deliveries: _deliveries, ...rest } = s
      return rest
    })
    .sort((a, b) => b.remainingDebtUzs - a.remainingDebtUzs)

  return {
    summary: {
      totalOutstandingDebtUzs: totalOutstandingDebtAll,
      totalConfirmedPaymentsUzs: totalPaidAll,
      totalPurchasesUzs: totalPurchasedAll,
      totalOverdueDebtUzs: totalOverdueDebtAll,
      suppliersWithDebtCount,
      totalTrackedSuppliers: suppliersList.length,
      /** deliveries without one verified act price: their value is unknown and not in the totals */
      unpricedDeliveriesCount: totalUnpricedCount,
      paymentTermDays: SUPPLIER_PAYMENT_TERM_DAYS,
    },
    suppliers: suppliersList,
  }
}
