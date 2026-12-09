import { prisma } from '@/lib/prisma'

/**
 * Standardize date to YYYY-MM-DD and extract yearMonth (YYYY-MM)
 */
export function parseDateToYearMonth(d: string | undefined | null): { yearMonth: string; isoDate: string } {
  if (!d) {
    const now = new Date()
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    const iso = `${ym}-${String(now.getDate()).padStart(2, '0')}`
    return { yearMonth: ym, isoDate: iso }
  }
  const str = String(d).trim()
  if (str.includes('.')) {
    const parts = str.split('.')
    if (parts.length === 3 && parts[2].length === 4) {
      const iso = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`
      return { yearMonth: `${parts[2]}-${parts[1].padStart(2, '0')}`, isoDate: iso }
    }
  }
  if (str.includes(',')) {
    const parts = str.split(',')
    if (parts.length === 3 && parts[2].length === 4) {
      const iso = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`
      return { yearMonth: `${parts[2]}-${parts[1].padStart(2, '0')}`, isoDate: iso }
    }
  }
  const ym = str.slice(0, 7)
  return { yearMonth: ym, isoDate: str }
}

/**
 * Clean product/nomenclature string for case-insensitive matching
 */
export function normalizeProductKey(name: string | undefined | null): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

/**
 * Calculate the next monthly sequential batch number for a product in ShopArrival.
 * Rules:
 * 1. Resets to "1" on the 1st of every calendar month.
 * 2. Increments sequentially 1, 2, 3, 4... for each arrival of that product within the same month.
 * 3. Each nomenclature/product maintains its own independent sequence.
 */
export async function getNextShopArrivalBatch(
  nomenclature: string,
  dateStr: string,
  tx?: any
): Promise<string> {
  const cleanNom = normalizeProductKey(nomenclature)
  if (!cleanNom) return '1'

  const { yearMonth } = parseDateToYearMonth(dateStr)
  const client = tx || prisma

  // Find all arrivals for this month
  const arrivals = await client.shopArrival.findMany({
    where: {
      date: { startsWith: yearMonth }
    },
    select: { nomenclature: true, batch: true }
  })

  let maxNum = 0
  for (const a of arrivals) {
    if (normalizeProductKey(a.nomenclature) === cleanNom) {
      const bStr = (a.batch || '').trim()
      const n = parseInt(bStr, 10)
      if (!isNaN(n) && n > maxNum) {
        maxNum = n
      }
    }
  }

  return String(maxNum + 1)
}

/**
 * Calculate the next monthly batch number for IncomingRawMaterialAct.
 */
export async function getNextIncomingActBatch(
  productName: string,
  actDateStr: string,
  tx?: any
): Promise<string> {
  const cleanNom = normalizeProductKey(productName)
  if (!cleanNom) return '1'

  const { yearMonth } = parseDateToYearMonth(actDateStr)
  const client = tx || prisma

  const acts = await client.incomingRawMaterialAct.findMany({
    where: {
      OR: [
        { actDate: { startsWith: yearMonth } },
        { actDate: { contains: `${yearMonth.split('-')[1]}.${yearMonth.split('-')[0]}` } },
        { actDate: { contains: `${yearMonth.split('-')[1]},${yearMonth.split('-')[0]}` } },
      ]
    },
    select: { productName: true, batchNumber: true }
  })

  let maxNum = 0
  for (const a of acts) {
    if (normalizeProductKey(a.productName) === cleanNom) {
      const bStr = (a.batchNumber || '').trim()
      const n = parseInt(bStr, 10)
      if (!isNaN(n) && n > maxNum) {
        maxNum = n
      }
    }
  }

  return String(maxNum + 1)
}

/**
 * Numbers incoming arrivals that came without a batch: per product and calendar month the number continues
 * from the largest one already used that month (1 on a new month), in date order (then arrival time, then
 * the given order). Arrivals that already carry a batch keep it, and their number counts for the rest.
 * Returns the batch of every incoming row, in the given order.
 */
export function assignMonthlyBatches(
  existing: Array<{ date: string; nomenclature: string; batch?: string | null }>,
  incoming: Array<{ date: string; nomenclature: string; batch?: string | null; arrivalTime?: string | null }>
): string[] {
  const key = (nom: string, date: string) => `${normalizeProductKey(nom)}:::${parseDateToYearMonth(date).yearMonth}`
  const max = new Map<string, number>()
  const note = (nom: string, date: string, batch?: string | null) => {
    const n = parseInt(String(batch ?? '').trim(), 10)
    if (!normalizeProductKey(nom) || !Number.isFinite(n)) return
    const k = key(nom, date)
    if (n > (max.get(k) || 0)) max.set(k, n)
  }
  for (const a of existing) note(a.nomenclature, a.date, a.batch)
  const out = incoming.map((a) => String(a.batch ?? '').trim())
  const isAuto = (i: number) => !out[i] || out[i].toLowerCase() === 'auto'
  // in date order, so a number typed on a later day does not push the earlier days' numbers
  const order = incoming
    .map((a, i) => ({ a, i }))
    .sort((x, y) => String(x.a.date).localeCompare(String(y.a.date)) || String(x.a.arrivalTime || '').localeCompare(String(y.a.arrivalTime || '')) || x.i - y.i)
  for (const { a, i } of order) {
    if (!isAuto(i)) {
      note(a.nomenclature, a.date, out[i])
      continue
    }
    if (!normalizeProductKey(a.nomenclature)) continue
    const k = key(a.nomenclature, a.date)
    const next = (max.get(k) || 0) + 1
    max.set(k, next)
    out[i] = String(next)
  }
  return out
}
