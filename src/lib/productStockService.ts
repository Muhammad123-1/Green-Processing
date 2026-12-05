import { prisma } from './prisma'
import { loadInventoryReport } from './inventoryReportService'
import { resolveReportPeriod } from './reportPeriod'
import { inventoryMeta } from './inventoryReport'
import { consumptionFromDailyReports, productStockFromInventoryItem, type ProductStock } from './productStock'

const NO_STOCK: ProductStock = { quantity: null, source: 'NO_DATA', asOf: null, estimate: null }

/**
 * The single source of current stock per product, used by every screen that shows a remainder
 * (Products page, Supply signals and requisitions). Logic: see productStock.ts.
 *
 * Returns a resolver for a product (by name and type). Finished goods are not raw-material stock
 * (they share a taxonomy id with their vegetable), so they always resolve to NO_DATA.
 */
export async function loadProductStockResolver(now = new Date()) {
  const period = resolveReportPeriod({}, now)
  const [inventory, expenses] = await Promise.all([
    loadInventoryReport(period),
    prisma.shopExpense.findMany({ where: { date: { lte: period.to } }, select: { date: true, materials: true } }),
  ])
  const inventoryByCanonical = new Map((inventory?.items || []).map((i: any) => [i.canonicalId, i]))
  const consumption = consumptionFromDailyReports(expenses, (name) => inventoryMeta(name).canonicalId)

  return {
    asOf: period.to,
    stockOf(product: { name: string; type?: string | null }): ProductStock & { canonicalId: string } {
      const canonicalId = inventoryMeta(product.name).canonicalId
      if (product.type === 'FINISHED_GOOD') return { ...NO_STOCK, canonicalId }
      const stock = productStockFromInventoryItem(
        inventoryByCanonical.get(canonicalId) as any,
        period.to,
        consumption.get(canonicalId) ?? { quantity: 0, coverage: 0 },
      )
      return { ...stock, canonicalId }
    },
  }
}

export type ProductStockResolver = Awaited<ReturnType<typeof loadProductStockResolver>>
