/**
 * Daily production plan from the customer's request file (KFC "Заявка на овощи"):
 *   import -> today's plan per product -> raw material needed vs warehouse stock -> shortages to Supply
 *   -> end of day: real output and raw used per product (with the reason for any gap to plan)
 *   -> brak = raw used - finished product (production brak).
 * Pure functions (browser + server, tested). Database work: dailyPlanService.ts.
 */
import { BRAK_GROUPS } from './shopReport'
import { resolveProductMeta } from './productTaxonomy'

export interface PlanImportLine {
  product: string
  groupId: string | null
  canonicalId: string
  unit: string
  plannedQty: number
  restaurants: { name: string; code?: string | null; qty: number }[]
}

export interface ParsedPlanFile {
  shipDate: string | null
  customer: string
  lines: PlanImportLine[]
  restaurantsCount: number
  source: 'ORDERS' | 'SUMMARY'
}

/** File product name -> production report group (raw material -> finished product). */
const PRODUCT_GROUPS: [RegExp, string][] = [
  [/ай[сз]берг/i, 'iceberg'],
  [/томат|помидор/i, 'tomato'],
  [/коул|coleslaw|cole\s*slaw/i, 'koul'],
  [/^лук|лук\s*салат/i, 'onion'],
  [/лимон/i, 'lemon'],
  [/огур/i, 'cucumber'],
  [/микс/i, 'mix'],
  [/сельдер/i, 'celery'],
  [/мят/i, 'mint'],
]

export function planGroupOf(product: string): string | null {
  const p = product.trim()
  for (const [rx, id] of PRODUCT_GROUPS) if (rx.test(p)) return id
  return null
}

type Cell = { value: unknown }
type SheetLike = { name: string; rowCount: number; getRow(r: number): { getCell(c: number): Cell; values: unknown[] } }

const text = (v: unknown) => (v == null ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v)).trim()
const toNum = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const n = Number(String(v ?? '').replace(/\s/g, '').replace(',', '.'))
  return String(v ?? '').trim() && Number.isFinite(n) ? n : null
}
const ymd = (v: unknown): string | null => {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10)
  const s = text(v)
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = s.match(/^(\d{2})\.(\d{2})\.(\d{4})/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null
}

const RU_MONTHS: Record<string, string> = { январ: '01', феврал: '02', март: '03', апрел: '04', ма: '05', июн: '06', июл: '07', август: '08', сентябр: '09', октябр: '10', ноябр: '11', декабр: '12' }
/** "Отгрузка: 9 декабря 2026" -> 2026-12-09 */
export function parseRuDate(s: string): string | null {
  const m = s.toLowerCase().match(/(\d{1,2})\s+([а-яё]+)\s+(\d{4})/)
  if (!m) return null
  const key = Object.keys(RU_MONTHS)
    .sort((a, b) => b.length - a.length)
    .find((k) => m[2].startsWith(k))
  return key ? `${m[3]}-${RU_MONTHS[key]}-${m[1].padStart(2, '0')}` : null
}

function lineFor(product: string, unit: string): Omit<PlanImportLine, 'plannedQty' | 'restaurants'> {
  return { product, groupId: planGroupOf(product), canonicalId: resolveProductMeta(product).canonicalId, unit }
}

const round3 = (n: number) => Math.round(n * 1000) / 1000

/**
 * Reads the request workbook. The "Данные о заказах" sheet (one row per restaurant and product) is used
 * when present; otherwise the "Сводная" pivot (products x restaurants, "Итого" column).
 */
export function parsePlanWorkbook(sheets: SheetLike[]): ParsedPlanFile {
  let shipDate: string | null = null
  for (const s of sheets) {
    for (let r = 1; r <= Math.min(3, s.rowCount) && !shipDate; r++) {
      for (const v of s.getRow(r).values) {
        const d = parseRuDate(text(v))
        if (d) {
          shipDate = d
          break
        }
      }
    }
  }
  const customer = /kfc|кфс/i.test(sheets.map((s) => text(s.getRow(1).getCell(1).value)).join(' ')) ? 'KFC' : 'Mijoz'

  // 1. one row per order line
  const orders = sheets.find((s) => /данные|заказ/i.test(s.name))
  if (orders) {
    let header = 0
    const col: Record<string, number> = {}
    for (let r = 1; r <= Math.min(10, orders.rowCount) && !header; r++) {
      const vals = orders.getRow(r).values
      vals.forEach((v, c) => {
        const t = text(v).toLowerCase()
        if (t === 'продукт') col.product = c
        else if (t.startsWith('количество')) col.qty = c
        else if (t.startsWith('дата отгрузки')) col.date = c
        else if (t === 'ресторан') col.restaurant = c
        else if (t.startsWith('№ ресторана')) col.code = c
        else if (t.startsWith('ед.')) col.unit = c
      })
      if (col.product && col.qty) header = r
    }
    if (header) {
      const byProduct = new Map<string, PlanImportLine>()
      const restaurants = new Set<string>()
      const dates = new Map<string, number>()
      for (let r = header + 1; r <= orders.rowCount; r++) {
        const row = orders.getRow(r)
        const product = text(row.getCell(col.product).value)
        const qty = toNum(row.getCell(col.qty).value)
        if (!product || qty == null || qty <= 0) continue
        const unit = (col.unit && text(row.getCell(col.unit).value)) || 'кг'
        const restaurant = col.restaurant ? text(row.getCell(col.restaurant).value) : ''
        const d = col.date ? ymd(row.getCell(col.date).value) : null
        if (d) dates.set(d, (dates.get(d) || 0) + 1)
        if (restaurant) restaurants.add(restaurant)
        let line = byProduct.get(product)
        if (!line) byProduct.set(product, (line = { ...lineFor(product, /шт|уп/i.test(unit) ? 'dona' : 'kg'), plannedQty: 0, restaurants: [] }))
        line.plannedQty = round3(line.plannedQty + qty)
        line.restaurants.push({ name: restaurant, code: col.code ? text(row.getCell(col.code).value) || null : null, qty })
      }
      if (byProduct.size) {
        const mostCommonDate = [...dates.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null
        return { shipDate: mostCommonDate || shipDate, customer, lines: [...byProduct.values()], restaurantsCount: restaurants.size, source: 'ORDERS' }
      }
    }
  }

  // 2. pivot: products in column 1, restaurants across, "Итого" total column
  const pivot = sheets.find((s) => /сводн/i.test(s.name)) || sheets[0]
  if (!pivot) return { shipDate, customer, lines: [], restaurantsCount: 0, source: 'SUMMARY' }
  let headerRow = 0
  let totalCol = 0
  const names: Record<number, string> = {}
  for (let r = 1; r <= Math.min(10, pivot.rowCount) && !headerRow; r++) {
    const vals = pivot.getRow(r).values
    if (/продукц/i.test(text(vals[1]))) {
      headerRow = r
      vals.forEach((v, c) => {
        const t = text(v)
        if (/^итого/i.test(t)) totalCol = c
        else if (c > 1 && t) names[c] = t
      })
    }
  }
  const lines: PlanImportLine[] = []
  for (let r = headerRow + 1; headerRow && r <= pivot.rowCount; r++) {
    const vals = pivot.getRow(r).values
    const product = text(vals[1])
    if (!product || /итог/i.test(product)) continue
    const restaurants = Object.entries(names)
      .map(([c, name]) => ({ name, qty: toNum(vals[Number(c)]) || 0 }))
      .filter((x) => x.qty > 0)
    const total = totalCol ? toNum(vals[totalCol]) : null
    const plannedQty = round3(total ?? restaurants.reduce((n, x) => n + x.qty, 0))
    if (plannedQty > 0) lines.push({ ...lineFor(product, /уп|шт/i.test(product) ? 'kg' : 'kg'), plannedQty, restaurants })
  }
  return { shipDate, customer, lines, restaurantsCount: Object.keys(names).length, source: 'SUMMARY' }
}

/** Raw material history of one group: kg of each raw input per kg of finished product. */
export interface GroupYield {
  groupId: string
  days: number
  outputKg: number
  rawByMaterial: Record<string, number>
}

/**
 * Real yield of each group over past production days (from the daily report matrix): only days where both
 * the raw material and the finished product are recorded count.
 */
export function groupYieldsFromDays(days: Array<{ matrix?: any; outputs?: any }>): Record<string, GroupYield> {
  const num = (v: unknown) => {
    const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.'))
    return Number.isFinite(n) && n > 0 ? n : 0
  }
  const out = (v: unknown) => (v && typeof v === 'object' ? num((v as any).kg ?? (v as any).val) : num(v))
  const res: Record<string, GroupYield> = {}
  for (const g of BRAK_GROUPS) {
    const y: GroupYield = { groupId: g.id, days: 0, outputKg: 0, rawByMaterial: {} }
    for (const d of days) {
      const m = d.matrix || {}
      // one raw input: the row is the raw material's name; several (Коул Слоу): the columns are
      const cells = g.raw.map(([row, col]) => [g.raw.length === 1 ? row : col, num(m[row]?.[col])] as const)
      const raw = cells.reduce((n, [, v]) => n + v, 0)
      const o = out((d.outputs || {})[g.output])
      if (!(raw > 0) || !(o > 0) || o > raw) continue
      y.days++
      y.outputKg += o
      for (const [name, v] of cells) y.rawByMaterial[name] = (y.rawByMaterial[name] || 0) + v
    }
    res[g.id] = y
  }
  return res
}

export interface RawNeed {
  material: string
  canonicalId: string
  needKg: number
}

/** Raw material for a planned output, by the group's real yield; null when there is no history. */
export function rawNeedsFor(groupId: string | null, plannedQty: number, yields: Record<string, GroupYield>): RawNeed[] | null {
  if (!groupId) return null
  const y = yields[groupId]
  if (!y || !(y.outputKg > 0) || y.days === 0) return null
  return Object.entries(y.rawByMaterial)
    .filter(([, kg]) => kg > 0)
    .map(([material, kg]) => ({ material, canonicalId: resolveProductMeta(material).canonicalId, needKg: Math.round(((plannedQty * kg) / y.outputKg) * 10) / 10 }))
}

export interface ShortageRow {
  canonicalId: string
  material: string
  needKg: number
  stockKg: number | null
  shortageKg: number | null
  forProducts: string[]
}

/** Totals per raw material against the warehouse stock (null stock = unknown, never treated as 0). */
export function computeShortages(needs: Array<{ product: string; needs: RawNeed[] | null }>, stock: Record<string, number | null>): ShortageRow[] {
  const by = new Map<string, ShortageRow>()
  for (const n of needs) {
    for (const r of n.needs || []) {
      let row = by.get(r.canonicalId)
      if (!row) by.set(r.canonicalId, (row = { canonicalId: r.canonicalId, material: r.material, needKg: 0, stockKg: stock[r.canonicalId] ?? null, shortageKg: null, forProducts: [] }))
      row.needKg = Math.round((row.needKg + r.needKg) * 10) / 10
      if (!row.forProducts.includes(n.product)) row.forProducts.push(n.product)
    }
  }
  for (const row of by.values()) row.shortageKg = row.stockKg == null ? null : Math.max(0, Math.round((row.needKg - row.stockKg) * 10) / 10)
  return [...by.values()].sort((a, b) => (b.shortageKg ?? -1) - (a.shortageKg ?? -1))
}

/** Plan and output may differ by 1% (at least 0.1 kg) without a reason. */
export function needsReason(plannedQty: number, actualQty: number): boolean {
  return Math.abs(actualQty - plannedQty) > Math.max(0.1, plannedQty * 0.01) + 1e-9
}

/** End of day for one product: production brak = raw used - finished product. */
export function closeLine(l: { plannedQty: number; actualQty: number; rawUsedQty: number | null }) {
  const varianceQty = Math.round((l.actualQty - l.plannedQty) * 1000) / 1000
  const raw = l.rawUsedQty
  const brakQty = raw != null && raw > 0 && l.actualQty <= raw ? Math.round((raw - l.actualQty) * 100) / 100 : null
  const brakPercent = brakQty != null && raw ? Math.round((brakQty / raw) * 1000) / 10 : null
  return { varianceQty, brakQty, brakPercent }
}
