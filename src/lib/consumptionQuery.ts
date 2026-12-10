/**
 * Raw-material consumption (rasxod) for the director dashboard, served in pages.
 *
 * The full list of outflow rows is large (thousands of rows, ~2 MB as JSON) and only one product's
 * rows are shown at a time, 20 per page. The dashboard payload carries only the totals; the product
 * summary and the rows of one product come from /api/director/consumption, computed here.
 */
import { resolveProductMeta, type ProductCategory } from './productTaxonomy'
import type { IssueBatch } from './issueBatches'

export interface ConsumptionItem {
  id: string
  type: string
  productName: string
  batchNumber?: string | null
  rawBatch?: string | null
  actNumber?: string | null
  quantityKg: number
  unit?: string
  date: string
  workshop?: string
  /** OUT = issued to the workshop (sex), KITCHEN = issued to the kitchen (oshxona) */
  kind?: 'OUT' | 'KITCHEN'
  status?: string
  source?: string
  /** the deliveries it was taken from (FIFO), oldest first; only on a product's page of rows */
  batches?: IssueBatch[]
  unallocatedKg?: number
}

export type ConsumptionScope = 'workshop' | 'kitchen'

/** Workshop and kitchen issues are separate ledgers: one is shown at a time. */
export function filterConsumptionScope(items: ConsumptionItem[], scope: ConsumptionScope): ConsumptionItem[] {
  return items.filter((i) => (scope === 'kitchen' ? i.kind === 'KITCHEN' : i.kind !== 'KITCHEN'))
}

export interface ConsumptionProductRow {
  canonicalId: string
  rawNames: string[]
  count: number
  totalQty: number
  unit: string
  category: ProductCategory
  workshops: string[]
}

export interface ConsumptionSummary {
  totalKg: number
  totalDona: number
  count: number
  workshopsCount: number
  products: ConsumptionProductRow[]
}

type ReportLike = {
  movements: Array<{ id: string; type: string; productId: string; actNumber?: string | null; batch?: string | null; quantity: number; unit: string; date: string; status?: string; source?: string }>
  items: Array<{ canonicalId: string; name: string }>
}

/**
 * The outflow rows of an inventory report (everything that is not an arrival). A row of 0 is a blank cell
 * of the daily report (the kitchen column is written for every product), not an issue: it is left out.
 */
export function consumptionItemsFromReport(report: ReportLike): ConsumptionItem[] {
  const names = new Map(report.items.map((i) => [i.canonicalId, i.name]))
  return report.movements
    .filter((m) => m.type !== 'IN' && Math.abs(Number(m.quantity) || 0) > 1e-9)
    .map((m) => ({
      id: m.id,
      type: 'RASXOD',
      productName: names.get(m.productId) || m.productId,
      actNumber: m.actNumber,
      batchNumber: m.batch,
      rawBatch: m.batch,
      quantityKg: m.quantity,
      unit: m.unit,
      date: m.date,
      workshop: m.type === 'KITCHEN' ? 'Oshxona' : 'Ishlab chiqarish',
      kind: m.type === 'KITCHEN' ? ('KITCHEN' as const) : ('OUT' as const),
      status: m.status,
      source: m.source,
    }))
}

function metaCache() {
  const cache = new Map<string, ReturnType<typeof resolveProductMeta>>()
  return (name: string) => {
    let m = cache.get(name)
    if (!m) {
      m = resolveProductMeta(name)
      cache.set(name, m)
    }
    return m
  }
}

/** Totals and one row per canonical product: primary raw materials first, then by quantity. */
export function summarizeConsumption(items: ConsumptionItem[]): ConsumptionSummary {
  const meta = metaCache()
  const groups = new Map<string, { canonicalId: string; rawNames: Set<string>; count: number; totalQty: number; unit: string; category: ProductCategory; workshops: Set<string> }>()
  const workshops = new Set<string>()
  let totalKg = 0
  let totalDona = 0
  let count = 0
  for (const item of items) {
    const rawName = (item.productName || '').trim()
    if (item.workshop) workshops.add(item.workshop.trim())
    count++
    if (!rawName) continue
    const m = meta(rawName)
    const qty = item.quantityKg || 0
    if (m.unit === 'kg') totalKg += qty
    else if (m.unit === 'dona') totalDona += qty
    let g = groups.get(m.canonicalId)
    if (!g) {
      g = { canonicalId: m.canonicalId, rawNames: new Set(), count: 0, totalQty: 0, unit: m.unit, category: m.category, workshops: new Set() }
      groups.set(m.canonicalId, g)
    }
    g.rawNames.add(rawName)
    g.count++
    g.totalQty += qty
    if (item.workshop) g.workshops.add(item.workshop)
  }
  const products = [...groups.values()]
    .map((g) => ({ ...g, rawNames: [...g.rawNames], workshops: [...g.workshops], totalQty: Math.round(g.totalQty * 1000) / 1000 }))
    .sort((a, b) => {
      if (a.category === 'PRIMARY' && b.category !== 'PRIMARY') return -1
      if (a.category !== 'PRIMARY' && b.category === 'PRIMARY') return 1
      return b.totalQty - a.totalQty
    })
  return { totalKg: Math.round(totalKg * 1000) / 1000, totalDona: Math.round(totalDona), count, workshopsCount: workshops.size, products }
}

export const CONSUMPTION_PAGE_SIZE = 20
export const CONSUMPTION_MAX_PAGE_SIZE = 100

/** One page of one product's rows, filtered by text and ordered by date (then batch number). */
export function consumptionRecordsPage(
  items: ConsumptionItem[],
  opts: { canonicalId: string; q?: string; sort?: 'asc' | 'desc'; page?: number; pageSize?: number }
) {
  const meta = metaCache()
  const q = (opts.q || '').toLowerCase().trim()
  const pageSize = Math.min(CONSUMPTION_MAX_PAGE_SIZE, Math.max(1, Math.floor(opts.pageSize || CONSUMPTION_PAGE_SIZE)))
  const batchNum = (i: ConsumptionItem) => {
    const m = `${i.rawBatch || ''} ${i.batchNumber || ''}`.match(/\b(\d+)\b/)
    return m ? parseInt(m[1], 10) : 0
  }
  const matches = items.filter((item) => {
    const rawName = (item.productName || '').trim()
    if (!rawName || meta(rawName).canonicalId !== opts.canonicalId) return false
    if (!q) return true
    return (
      !!item.batchNumber?.toLowerCase().includes(q) ||
      !!item.workshop?.toLowerCase().includes(q) ||
      !!item.date?.includes(q)
    )
  })
  const dir = opts.sort === 'asc' ? 1 : -1
  matches.sort((a, b) => {
    const r = (a.date || '').localeCompare(b.date || '') || batchNum(a) - batchNum(b) || (a.id || '').localeCompare(b.id || '')
    return r * dir
  })
  const total = matches.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(totalPages, Math.max(1, Math.floor(opts.page || 1)))
  return { records: matches.slice((page - 1) * pageSize, page * pageSize), total, page, totalPages, pageSize }
}
