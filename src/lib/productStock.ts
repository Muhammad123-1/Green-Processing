import { Prisma } from '@prisma/client'

/**
 * Current stock of one product, derived the way the workshop's daily report does it:
 *   end of day = start of day + приход − расход, carried into the next day.
 *
 *  - DAILY_REPORT: the product has a recorded daily balance (the 12 vegetables); the last
 *    recorded closing plus later arrivals/consumption.
 *  - IN_OUT: no recorded balance, but consumption is written in the daily report
 *    on (almost) every production day (chlorine, sorbate, vinegar, ...): all arrivals − all
 *    consumption since records began.
 *  - NO_OUTFLOW: arrivals exist but consumption is never recorded, so the remainder is unknown.
 *  - INCOMPLETE_OUTFLOW: consumption is written on too few production days (e.g. boxes), so
 *    arrivals − consumption would overstate the stock; the remainder is unknown.
 *  - INCONSISTENT: recorded consumption exceeds recorded arrivals; the remainder is unknown.
 *  - NO_DATA: nothing recorded for the product.
 * Unknown remainders are null, never 0. For those, `estimate` still carries the plain
 * arrivals − recorded consumption figure from the same data, so the UI can show it with a
 * warning mark (it is not a real stock until an opening count is entered).
 */
export type ProductStockSource = 'DAILY_REPORT' | 'IN_OUT' | 'NO_OUTFLOW' | 'INCOMPLETE_OUTFLOW' | 'INCONSISTENT' | 'NO_DATA'

/** Consumption must be recorded on at least this share of production days to trust arrivals − consumption. */
export const MIN_OUTFLOW_COVERAGE = 0.9

export interface ProductStock {
  quantity: number | null
  source: ProductStockSource
  asOf: string | null
  /** arrivals − recorded consumption; equals quantity when the stock is trusted, unreliable otherwise */
  estimate: number | null
}

export interface InventoryItemLike {
  endStock: number | null
  balanceSourceKind?: string | null
  balanceSourceDate?: string | null
  inflow: number | null
  outflow: number | null
  kitchenTransfer?: number | null
}

const round = (n: Prisma.Decimal) => n.toDecimalPlaces(2).toNumber()

/**
 * Consumption per product as written in the daily report's материалы block (ShopExpense.materials),
 * plus how complete that record is: the share of production days (days with any material written),
 * counted from the product's first recorded consumption, on which the product was written.
 */
export function consumptionFromDailyReports(
  expenses: Array<{ date: string; materials: unknown }>,
  identity: (name: string) => string,
): Map<string, { quantity: number; coverage: number }> {
  const productionDays = new Set<string>()
  const totals = new Map<string, Prisma.Decimal>()
  const days = new Map<string, Set<string>>()
  for (const e of expenses) {
    const materials = (e.materials && typeof e.materials === 'object' ? e.materials : {}) as Record<string, unknown>
    let any = false
    for (const [name, raw] of Object.entries(materials)) {
      const n = Number(raw)
      if (!Number.isFinite(n) || n <= 0) continue
      any = true
      const id = identity(name)
      totals.set(id, (totals.get(id) || new Prisma.Decimal(0)).plus(String(n)))
      const set = days.get(id) || new Set<string>()
      set.add(e.date)
      days.set(id, set)
    }
    if (any) productionDays.add(e.date)
  }
  const all = [...productionDays]
  const out = new Map<string, { quantity: number; coverage: number }>()
  for (const [id, set] of days) {
    const first = [...set].sort()[0]
    const total = all.filter((d) => d >= first).length
    out.set(id, { quantity: totals.get(id)!.toNumber(), coverage: total ? set.size / total : 0 })
  }
  return out
}

export function productStockFromInventoryItem(
  item: InventoryItemLike | null | undefined,
  today: string,
  consumption: { quantity: number; coverage: number } | null = null,
): ProductStock {
  const none = { quantity: null, source: 'NO_DATA' as const, asOf: null, estimate: null }
  if (!item) return none

  if (item.endStock !== null && item.balanceSourceKind && item.balanceSourceKind !== 'UNKNOWN') {
    const q = round(new Prisma.Decimal(String(item.endStock)))
    return { quantity: q, source: 'DAILY_REPORT', asOf: today, estimate: q }
  }

  const inflow = item.inflow
  if (inflow === null) return none
  // Consumables: consumption comes from the daily report's materials block when given.
  const outflow = consumption ? consumption.quantity : item.outflow
  if (outflow === null) return none
  const kitchen = consumption ? 0 : item.kitchenTransfer ?? 0

  const consumed = new Prisma.Decimal(String(outflow)).plus(String(kitchen))
  const remainder = new Prisma.Decimal(String(inflow)).minus(consumed)
  const estimate = round(remainder)
  const unknown = (source: ProductStockSource) => ({ quantity: null, source, asOf: today, estimate })

  if (consumed.lte(0)) return inflow > 0 ? unknown('NO_OUTFLOW') : none
  if (consumption && consumption.coverage < MIN_OUTFLOW_COVERAGE) return unknown('INCOMPLETE_OUTFLOW')
  if (remainder.lt(0)) return unknown('INCONSISTENT')
  return { quantity: estimate, source: 'IN_OUT', asOf: today, estimate }
}

/**
 * Stock signal of one product. Trusted stock (daily report / complete in−out) gives
 * RED (nothing left) / YELLOW (at or below the product's minimum) / GREEN.
 * When the stock is not trusted the signal is ESTIMATE (a computed figure exists, shown with ⚠)
 * or UNKNOWN — never a guessed colour.
 */
export type StockSignal = 'RED' | 'YELLOW' | 'GREEN' | 'ESTIMATE' | 'UNKNOWN'

export function stockSignal(stock: { quantity: number | null; estimate: number | null }, minStockLevel: number | null): StockSignal {
  if (stock.quantity !== null) {
    if (stock.quantity <= 0) return 'RED'
    if (minStockLevel !== null && minStockLevel > 0 && stock.quantity <= minStockLevel) return 'YELLOW'
    return 'GREEN'
  }
  return stock.estimate !== null ? 'ESTIMATE' : 'UNKNOWN'
}
