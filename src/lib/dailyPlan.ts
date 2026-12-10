/**
 * Daily production plan from the customer's request file (KFC "Заявка на овощи"):
 *   import -> today's plan per product -> raw material needed vs warehouse stock -> shortages to Supply
 *   -> end of day: real output and raw used per product (with the reason for any gap to plan)
 *   -> brak = raw used - finished product (production brak).
 * Raw material to take from the warehouse (грязный склад) = plan / yield, where the yield is the real output
 * share of the last day the product was made (output / raw taken that day). Greens (mix salad, celery, mint,
 * leaf iceberg) arrive packed: no yield is applied, the plan kg is taken as is (mix salad split 30/30/40).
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
  restaurants: PlanRestaurant[]
}

export interface PlanRestaurant {
  name: string
  code?: string | null
  qty: number
  packs?: number
  /** ordered on this sheet but made with the regions batch (Ургенч on the Tashkent sheet): not in the plan kg */
  withRegions?: boolean
}

export interface ParsedPlanFile {
  shipDate: string | null
  /** the production day the sheet names («30-31.10.2026» → 30.10), when it names one */
  planDate?: string | null
  customer: string
  lines: PlanImportLine[]
  restaurantsCount: number
  source: 'ORDERS' | 'SUMMARY' | 'PACKS' | 'MATRIX'
  /** MATRIX: the sheet read, and every sheet of the workbook that holds a request (newest first) */
  sheetName?: string
  sheets?: { name: string; planDate: string | null; regions: boolean }[]
}

/** File product name -> production report group (raw material -> finished product). */
const PRODUCT_GROUPS: [RegExp, string][] = [
  [/ай[сз]берг.*(очищ|листов)/i, 'leaf'], // packed leaf iceberg from the greens order: no yield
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
export function parsePlanWorkbook(sheets: SheetLike[], opts: { sheet?: string | null } = {}): ParsedPlanFile {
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

  // 2. greens order: restaurants in rows, products across with their pack weight ("Микс салат 0,3")
  for (const sh of sheets) {
    const packs = parsePackOrderSheet(sh)
    if (packs) return { shipDate, customer, lines: packs.lines, restaurantsCount: packs.restaurants, source: 'PACKS' }
  }

  // 3. pivot: products in column 1, restaurants across, "Итого" total column
  const pivot = sheets.find((s) => /сводн/i.test(s.name)) || sheets[0]
  if (!pivot) return { shipDate, customer, lines: [], restaurantsCount: 0, source: 'SUMMARY' }
  const pivotResult = parsePivotSheet(pivot, shipDate, customer)
  if (pivotResult.lines.length) return pivotResult

  // 4. the factory's request workbook: one sheet per day, products in rows, restaurants across
  const matrices = sheets
    .map((sh, i) => ({ sh, i, m: parseMatrixSheet(sh) }))
    .filter((x) => x.m)
    // newest day first; the same day keeps the workbook order (later sheet first)
    .sort((a, b) => (b.m!.planDate || '').localeCompare(a.m!.planDate || '') || b.i - a.i)
  if (matrices.length) {
    const chosen = (opts.sheet && matrices.find((x) => x.sh.name === opts.sheet)) || matrices[0]
    const m = chosen.m!
    return {
      shipDate: m.shipDate || shipDate,
      planDate: m.planDate,
      customer: 'KFC',
      lines: m.lines,
      restaurantsCount: m.restaurants,
      source: 'MATRIX',
      sheetName: chosen.sh.name,
      sheets: matrices.map((x) => ({ name: x.sh.name, planDate: x.m!.planDate, regions: x.m!.regions })),
    }
  }
  return pivotResult
}

function parsePivotSheet(pivot: SheetLike, shipDate: string | null, customer: string): ParsedPlanFile {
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

/**
 * Adds a second sheet's request to a day's plan (the regions sheet and the Tashkent sheet of the same day):
 * the same product (by its production group, else its name) is summed and keeps the first name; a restaurant
 * the first sheet only listed as «made with the regions» is dropped once the regions sheet brings it.
 */
export function mergePlanLines(base: PlanImportLine[], added: PlanImportLine[]): PlanImportLine[] {
  const key = (l: PlanImportLine) => l.groupId || l.product.trim().toLowerCase()
  const out = base.map((l) => ({ ...l, restaurants: [...(l.restaurants || [])] }))
  for (const a of added) {
    const line = out.find((l) => key(l) === key(a))
    if (!line) {
      out.push({ ...a, restaurants: [...a.restaurants] })
      continue
    }
    const real = new Set(a.restaurants.filter((r) => !r.withRegions).map((r) => r.name.trim().toLowerCase()))
    line.restaurants = [...line.restaurants.filter((r) => !(r.withRegions && real.has(r.name.trim().toLowerCase()))), ...a.restaurants]
    line.plannedQty = round3(line.plannedQty + a.plannedQty)
  }
  return out
}

/** "Микс салат 0,3" -> { name: "Микс салат", kg: 0.3 }; "Сельдерей 0,100гр" -> 0.1 kg; "Мята 200гр" -> 0.2 kg */
export function packHeader(h: string): { name: string; kg: number } | null {
  const m = h.trim().match(/^(.*?[^\d\s.,])\s*(\d+(?:[.,]\d+)?)\s*(гр|г|кг|kg|g)?\.?\s*$/i)
  if (!m) return null
  let kg = Number(m[2].replace(',', '.'))
  if (m[3] && /^г|^g/i.test(m[3]) && kg >= 1) kg = kg / 1000
  return kg > 0 && kg < 50 ? { name: m[1].trim(), kg } : null
}

/** «30-31.10.2026» → production 30.10, shipment 31.10; «28.10.2026» → both 28.10 */
export function sheetDateRange(label: string): { planDate: string; shipDate: string } | null {
  const iso = label.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return { planDate: iso[0], shipDate: iso[0] }
  // «30-31.10.2026», «8-9.10.2026», «11,-12,09,2026», «28.10.2026»
  const m = label.match(/(\d{1,2})[.,]?(?:\s*-\s*(\d{1,2}))?[.,](\d{1,2})[.,](\d{4})/)
  if (!m) return null
  const y = m[4]
  const mo = m[3].padStart(2, '0')
  const first = m[1].padStart(2, '0')
  const plan = `${y}-${mo}-${first}`
  if (!m[2]) return { planDate: plan, shipDate: plan }
  // «30-01.10-11» style ranges over a month end are not written this way; a smaller second day is the next month
  const second = Number(m[2])
  const ship = second >= Number(m[1]) ? `${y}-${mo}-${m[2].padStart(2, '0')}` : nextMonthDay(y, mo, second)
  return { planDate: plan, shipDate: ship }
}
function nextMonthDay(y: string, mo: string, day: number): string {
  const d = new Date(Date.UTC(Number(y), Number(mo), day))
  return d.toISOString().slice(0, 10)
}

const KFC_CODE = /^UZKFCR\d+/i

/**
 * One day's sheet of the factory's request workbook («Заявка на овощи»): products in rows (column A or B:
 * Айсберг, Томаты, Лук, Коул Слоу, Лимон), restaurants across with the total in a «Всего» / «Общий итог»
 * column; the regions sheet has the KFC restaurant codes (UZKFCR…) on the row under the names. Only the
 * first table of the sheet is read (below it the factory keeps its own working: raw, %, waste, packs).
 */
export function parseMatrixSheet(sh: SheetLike): { lines: PlanImportLine[]; restaurants: number; planDate: string | null; shipDate: string | null; regions: boolean } | null {
  const limit = Math.min(30, sh.rowCount)
  let first = 0
  let nameCol = 0
  for (let r = 1; r <= limit && !first; r++) {
    const vals = sh.getRow(r).values
    for (const c of [1, 2, 3]) {
      if (planGroupOf(text(vals[c]))) {
        first = r
        nameCol = c
        break
      }
    }
  }
  if (!first) return null
  // the header: the nearest row above with restaurant names to the right of the product column
  let header = 0
  for (let r = first - 1; r >= 1 && !header; r--) {
    const vals = sh.getRow(r).values
    const names = vals.filter((v, c) => c > nameCol && text(v) && toNum(v) == null && !KFC_CODE.test(text(v)))
    if (names.length >= 2) header = r
  }
  if (!header) return null
  const hv = sh.getRow(header).values
  // restaurants sit left of the last total column (a regions sheet has a subtotal before Ургенч);
  // columns right of it are the factory's own working («асл қўшилган кг»), not restaurants
  let totalCol = 0
  hv.forEach((v, c) => {
    if (c > nameCol && /всего|итог/i.test(text(v))) totalCol = c
  })
  const cols: { col: number; name: string; code: string | null }[] = []
  hv.forEach((v, c) => {
    const t = text(v)
    if (c <= nameCol || !t || (totalCol && c >= totalCol) || /всего|итог/i.test(t)) return
    cols.push({ col: c, name: t.replace(/\s+/g, ' '), code: null })
  })
  if (cols.length < 2) return null
  // KFC codes on a row between the header and the first product (the regions sheet)
  let codesRow = false
  for (let r = header + 1; r < first; r++) {
    const vals = sh.getRow(r).values
    for (const c of cols) {
      const t = text(vals[c.col])
      if (KFC_CODE.test(t)) {
        c.code = t.match(KFC_CODE)![0].toUpperCase()
        codesRow = true
      }
    }
  }
  let label = sh.name
  for (let r = 1; r < first; r++) label += ' ' + sh.getRow(r).values.map(text).join(' ')
  const regions = codesRow || /регион/i.test(label)
  // the Tashkent sheet lists Ургенч too, but it is made and shipped with the regions: the factory's own
  // working takes it off the Tashkent total («Всего − Ургенч»)
  const withRegions = (name: string) => !regions && /ургенч|urgench/i.test(name)
  // a restaurant named by its code («UZKFCR39-Namangan Avto») keeps the name and gets the code
  for (const c of cols) if (!c.code && KFC_CODE.test(c.name)) c.code = c.name.match(KFC_CODE)![0].toUpperCase()

  const lines: PlanImportLine[] = []
  const active = new Set<string>()
  let end = first
  for (let r = first; r <= sh.rowCount; r++) {
    const vals = sh.getRow(r).values
    const product = text(vals[nameCol]).replace(/\s+/g, ' ')
    end = r
    if (!product || /итог/i.test(product) || /итог/i.test(text(vals[1]))) break
    const restaurants: PlanRestaurant[] = cols
      .map((c) => ({ name: c.name, code: c.code, qty: toNum(vals[c.col]) || 0, ...(withRegions(c.name) ? { withRegions: true } : {}) }))
      .filter((x) => x.qty > 0)
    restaurants.forEach((x) => active.add(x.name))
    // the plan is what the restaurants ordered (less what goes with the regions); the total column is only a check
    const sum = round3(restaurants.filter((x) => !x.withRegions).reduce((n, x) => n + x.qty, 0))
    if (!restaurants.length) continue
    lines.push({ ...lineFor(product, 'kg'), plannedQty: sum, restaurants })
  }
  if (!lines.length) return null
  // Tajikistan: not in the restaurant table, the factory writes it in its working below
  // («тожикистон Айсберг 522»); it is made the same day, so it is part of the plan
  for (let r = end + 1; r <= Math.min(sh.rowCount, end + 40); r++) {
    const vals = sh.getRow(r).values
    const label = text(vals[1]).replace(/\s+/g, ' ')
    if (!/тожик|таджик/i.test(label)) continue
    const qty = toNum(vals[2])
    if (qty == null || !(qty > 0)) continue
    const productName = label.replace(/тожикистон|таджикистан|тожикистан/gi, '').replace(/\s+/g, ' ').trim()
    const group = planGroupOf(productName)
    if (!group) continue
    let line = lines.find((l) => l.groupId === group)
    if (!line) lines.push((line = { ...lineFor(productName, 'kg'), plannedQty: 0, restaurants: [] }))
    line.restaurants.push({ name: 'Тожикистон', qty })
    line.plannedQty = round3(line.plannedQty + qty)
    active.add('Тожикистон')
  }
  // the sheet's day is its name («30.10.2026»): a copied sheet keeps the old label above the table, so the
  // «30-31.10.2026» label only adds the shipment day when it starts on the same day
  let labelRange: ReturnType<typeof sheetDateRange> = null
  for (let r = 1; r < first && !labelRange; r++) for (const v of sh.getRow(r).values) if (!labelRange) labelRange = sheetDateRange(text(v))
  const nameRange = sheetDateRange(sh.name)
  const range = nameRange ? (labelRange?.planDate === nameRange.planDate ? labelRange : nameRange) : labelRange
  return { lines, restaurants: active.size, planDate: range?.planDate ?? null, shipDate: range?.shipDate ?? null, regions }
}

function parsePackOrderSheet(sh: SheetLike): { lines: PlanImportLine[]; restaurants: number } | null {
  for (let r = 1; r <= Math.min(10, sh.rowCount); r++) {
    const vals = sh.getRow(r).values
    const nameCol = vals.findIndex((v) => /наименование\s+ресторан|^ресторан/i.test(text(v)))
    if (nameCol < 0) continue
    // product headers sit on the same row or the one above (merged cells)
    const cols: { col: number; name: string; kg: number }[] = []
    for (const hr of [r, r - 1].filter((x) => x >= 1)) {
      sh.getRow(hr).values.forEach((v, c) => {
        if (c <= nameCol || cols.some((x) => x.col === c)) return
        const p = packHeader(text(v))
        if (p) cols.push({ col: c, ...p })
      })
    }
    if (!cols.length) continue
    const byCol = new Map<number, PlanImportLine>()
    let restaurants = 0
    for (let rr = r + 1; rr <= sh.rowCount; rr++) {
      const row = sh.getRow(rr).values
      const rest = text(row[nameCol])
      if (/итог/i.test(rest) || /итог/i.test(text(row[1]))) break
      if (!rest) continue
      let any = false
      for (const c of cols) {
        const n = toNum(row[c.col])
        if (n == null || n <= 0) continue
        any = true
        let line = byCol.get(c.col)
        if (!line) byCol.set(c.col, (line = { ...lineFor(c.name, 'kg'), plannedQty: 0, restaurants: [] }))
        const kg = round3(n * c.kg)
        line.plannedQty = round3(line.plannedQty + kg)
        line.restaurants.push({ name: rest, qty: kg, packs: n })
      }
      if (any) restaurants++
    }
    if (byCol.size) return { lines: [...byCol.values()], restaurants }
  }
  return null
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
      // a single raw material may be recorded only as "Приход в цех" (raw issued to the shop floor), e.g. Лимон
      const cells = g.raw.map(([row, col]) => [g.raw.length === 1 ? row : col, num(m[row]?.[col]) || (g.raw.length === 1 ? num(m[row]?.['Приход в цех']) : 0)] as const)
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

/** Packed greens: the plan kg is taken from the warehouse as is (share of each raw green). */
export const NO_LOSS_GROUPS: Record<string, Record<string, number>> = {
  mix: { 'Lollo Rosso': 0.3, 'Шпинат': 0.3, 'Руккола': 0.4 },
  celery: { 'Сельдерей': 1 },
  mint: { 'Мята': 1 },
  leaf: { 'Айсберг (листовой)': 1 },
}

export interface YieldBasis {
  groupId: string
  source: 'REPORT' | 'PLAN_CLOSE' | 'NO_LOSS'
  /** the production day the share was taken from (null for greens) */
  date: string | null
  /** finished product / raw taken */
  yieldFraction: number
  /** kg of each raw material taken per kg of finished product */
  rawPerOutput: Record<string, number>
}

/**
 * Yield of each group from the LAST day it was produced before the plan date (not an average: brak changes
 * from day to day). Sources: the production report of that day (per raw material) or a closed daily plan
 * (finished / raw taken); the later day wins, the report on the same day.
 */
export function lastDayYieldBases(
  planDate: string,
  reportDays: Array<{ date: string; matrix?: any; outputs?: any }>,
  closedLines: Array<{ date: string; groupId: string | null; actualQty: number | null; rawUsedQty: number | null }>
): Record<string, YieldBasis> {
  const res: Record<string, YieldBasis> = {}
  const days = reportDays.filter((d) => d.date < planDate).sort((a, b) => b.date.localeCompare(a.date))
  for (const g of BRAK_GROUPS) {
    if (NO_LOSS_GROUPS[g.id]) {
      res[g.id] = { groupId: g.id, source: 'NO_LOSS', date: null, yieldFraction: 1, rawPerOutput: { ...NO_LOSS_GROUPS[g.id] } }
      continue
    }
    let report: { date: string; y: GroupYield } | null = null
    for (const d of days) {
      const y = groupYieldsFromDays([d])[g.id]
      if (y?.days) {
        report = { date: d.date, y }
        break
      }
    }
    const plan = closedLines
      .filter((l) => l.groupId === g.id && l.date < planDate && (l.actualQty ?? 0) > 0 && (l.rawUsedQty ?? 0) > 0 && l.actualQty! <= l.rawUsedQty!)
      .sort((a, b) => b.date.localeCompare(a.date))[0]
    if (plan && (!report || plan.date > report.date)) {
      const yieldFraction = plan.actualQty! / plan.rawUsedQty!
      // split between raw materials (Коул Слоу) as on the last report day; one material otherwise
      const shares = report ? report.y.rawByMaterial : { [g.raw.length === 1 ? g.raw[0][0] : g.name]: 1 }
      const total = Object.values(shares).reduce((a, b) => a + b, 0)
      const rawPerOutput = Object.fromEntries(Object.entries(shares).map(([m, kg]) => [m, kg / total / yieldFraction]))
      res[g.id] = { groupId: g.id, source: 'PLAN_CLOSE', date: plan.date, yieldFraction, rawPerOutput }
    } else if (report) {
      const total = Object.values(report.y.rawByMaterial).reduce((a, b) => a + b, 0)
      const rawPerOutput = Object.fromEntries(Object.entries(report.y.rawByMaterial).map(([m, kg]) => [m, kg / report!.y.outputKg]))
      res[g.id] = { groupId: g.id, source: 'REPORT', date: report.date, yieldFraction: report.y.outputKg / total, rawPerOutput }
    }
  }
  return res
}

/** Raw material to take from the warehouse for a planned output; null without a known yield. */
export function rawNeedsFor(groupId: string | null, plannedQty: number, bases: Record<string, YieldBasis>): RawNeed[] | null {
  if (!groupId) return null
  const b = bases[groupId]
  if (!b) return null
  return Object.entries(b.rawPerOutput)
    .filter(([, k]) => k > 0)
    .map(([material, k]) => ({ material, canonicalId: resolveProductMeta(material).canonicalId, needKg: Math.round(plannedQty * k * 10) / 10 }))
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

/**
 * End of day for one product: production brak = raw taken - finished product; real yield = finished / raw;
 * over-take = how much more raw was taken from the warehouse than the plan said (plan / yield).
 */
export function closeLine(l: { plannedQty: number; actualQty: number; rawUsedQty: number | null; plannedRawQty?: number | null }) {
  const varianceQty = Math.round((l.actualQty - l.plannedQty) * 1000) / 1000
  const raw = l.rawUsedQty
  const brakQty = raw != null && raw > 0 && l.actualQty <= raw ? Math.round((raw - l.actualQty) * 100) / 100 : null
  const brakPercent = brakQty != null && raw ? Math.round((brakQty / raw) * 1000) / 10 : null
  const actualYieldPercent = raw != null && raw > 0 && l.actualQty <= raw ? Math.round((l.actualQty / raw) * 1000) / 10 : null
  const overTakePercent = overTake(raw, l.plannedRawQty ?? null)
  return { varianceQty, brakQty, brakPercent, actualYieldPercent, overTakePercent }
}

/** Raw taken vs raw the plan called for, % (+ = more taken). */
export function overTake(rawUsed: number | null, plannedRaw: number | null): number | null {
  return rawUsed != null && rawUsed > 0 && plannedRaw != null && plannedRaw > 0 ? Math.round(((rawUsed - plannedRaw) / plannedRaw) * 1000) / 10 : null
}

export interface PlanDayNeeds {
  date: string
  lines: Array<{ product: string; needs: RawNeed[] | null }>
}

export interface CoverageRow {
  canonicalId: string
  material: string
  stockKg: number | null
  /** ordered and not yet received */
  incomingKg: number
  /** raw needed on each plan day (0 when that day does not need it) */
  days: { date: string; needKg: number }[]
  totalNeedKg: number
  /** how many plan days the warehouse stock covers (fraction on the day it runs out); null = stock unknown */
  coverDays: number | null
  allCovered: boolean
  /** first plan day the stock alone runs out */
  firstShortDate: string | null
  /** first plan day stock + incoming runs out: when the new delivery must be there */
  needDate: string | null
  /** to order: total need − stock − incoming (≥ 0); null when the stock is unknown */
  orderKg: number | null
  forProducts: string[]
}

const r1c = (n: number) => Math.round(n * 10) / 10

/**
 * Warehouse stock against all upcoming plan days together: how many days of plans it covers and how much
 * must be ordered (net of what is already on the way). Unknown stock stays unknown.
 */
export function computeCoverage(days: PlanDayNeeds[], stock: Record<string, number | null>, incoming: Record<string, number>): CoverageRow[] {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date))
  const rows = new Map<string, CoverageRow>()
  sorted.forEach((d, i) => {
    for (const l of d.lines) {
      for (const n of l.needs || []) {
        let row = rows.get(n.canonicalId)
        if (!row) {
          row = {
            canonicalId: n.canonicalId,
            material: n.material,
            stockKg: stock[n.canonicalId] ?? null,
            incomingKg: r1c(incoming[n.canonicalId] || 0),
            days: sorted.map((x) => ({ date: x.date, needKg: 0 })),
            totalNeedKg: 0,
            coverDays: null,
            allCovered: false,
            firstShortDate: null,
            needDate: null,
            orderKg: null,
            forProducts: [],
          }
          rows.set(n.canonicalId, row)
        }
        row.days[i].needKg = r1c(row.days[i].needKg + n.needKg)
        row.totalNeedKg = r1c(row.totalNeedKg + n.needKg)
        if (!row.forProducts.includes(l.product)) row.forProducts.push(l.product)
      }
    }
  })
  const runOut = (available: number, perDay: { date: string; needKg: number }[]) => {
    let left = available
    let covered = 0
    for (const d of perDay) {
      if (left + 1e-9 >= d.needKg) {
        left -= d.needKg
        covered += 1
      } else return { covered: covered + (d.needKg > 0 ? Math.max(0, left) / d.needKg : 0), short: d.date }
    }
    return { covered, short: null as string | null }
  }
  for (const row of rows.values()) {
    if (row.stockKg == null) continue
    const s = runOut(Math.max(0, row.stockKg), row.days)
    row.coverDays = Math.round(s.covered * 10) / 10
    row.firstShortDate = s.short
    row.allCovered = s.short == null
    row.needDate = runOut(Math.max(0, row.stockKg) + row.incomingKg, row.days).short
    row.orderKg = Math.max(0, r1c(row.totalNeedKg - Math.max(0, row.stockKg) - row.incomingKg))
  }
  return [...rows.values()].sort((a, b) => (b.orderKg ?? -1) - (a.orderKg ?? -1) || a.material.localeCompare(b.material))
}
