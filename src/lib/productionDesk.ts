/**
 * Production work desk: during the day the shop writes down what came off the line (OUTPUT, finished kg)
 * and what raw material it took from the warehouse (RAW). Against the day's plan this gives, per product:
 * what must be made, what is made, what is still left to make, and the raw material taken vs needed.
 * Closing the day (dailyPlanService.closePlanDay) is offered these sums.
 * Pure functions (browser + server, tested).
 */

export type DeskKind = 'OUTPUT' | 'RAW'

export interface DeskEntry {
  id: number
  date: string
  groupId: string
  product: string
  kind: DeskKind
  qty: number
  unit: string
  note: string | null
  createdBy: string
  createdById: number | null
  createdAt: string | Date
  /** set when the entry was removed: it stays (with who and why) but no longer counts */
  deletedAt?: string | Date | null
  deletedBy?: string | null
  deleteReason?: string | null
  /** TRANSFER: written when the shop accepted a warehouse document; it cannot be removed by hand */
  source?: string | null
}

/** a product the shop added to the desk itself (kept in Settings, never removed) */
export interface DeskProduct {
  groupId: string
  uz: string
  ru: string
  createdBy?: string
  createdAt?: string
}

export const DESK_PRODUCTS_SETTING_KEY = 'PRODUCTION_DESK_PRODUCTS_V1'

/** the saved list from the Settings value (bad JSON -> empty) */
export function parseDeskProducts(value: string | null | undefined): DeskProduct[] {
  try {
    const list = JSON.parse(value || '[]')
    return Array.isArray(list) ? list.filter((p) => p && typeof p.groupId === 'string' && typeof p.uz === 'string') : []
  } catch {
    return []
  }
}

/** a new product's key: a known plan group when the name is one, otherwise custom-<slug> */
export function deskProductKey(name: string): string | null {
  const n = name.trim().toLowerCase()
  if (!n) return null
  const known = DESK_PRODUCTS.find((p) => p.uz.toLowerCase() === n || p.ru.toLowerCase() === n)
  if (known) return known.groupId
  const slug = n.replace(/[^a-z0-9а-яёўқғҳ]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 40)
  return slug ? `custom-${slug}` : null
}

export interface DeskPlanLine {
  id: number
  product: string
  groupId: string | null
  unit: string
  plannedQty: number
  plannedRawQty?: number | null
  needs?: { material: string; canonicalId: string; needKg: number }[] | null
}

/** Products the shop makes (plan groups, see dailyPlan.planGroupOf); used when the day has no plan line for one. */
export const DESK_PRODUCTS: { groupId: string; uz: string; ru: string }[] = [
  { groupId: 'iceberg', uz: 'Aysberg', ru: 'Айсберг' },
  { groupId: 'tomato', uz: 'Tomat', ru: 'Томаты' },
  { groupId: 'koul', uz: 'Koul-slou', ru: 'Коул-слоу' },
  { groupId: 'onion', uz: 'Piyoz', ru: 'Лук' },
  { groupId: 'lemon', uz: 'Limon', ru: 'Лимон' },
  { groupId: 'cucumber', uz: 'Bodring', ru: 'Огурцы' },
  { groupId: 'mix', uz: 'Mix salat', ru: 'Микс салат' },
  { groupId: 'leaf', uz: 'Aysberg (barg)', ru: 'Айсберг (листовой)' },
  { groupId: 'celery', uz: 'Selderey', ru: 'Сельдерей' },
  { groupId: 'mint', uz: 'Yalpiz', ru: 'Мята' },
]

export const deskProductName = (groupId: string, lang: 'uz' | 'ru' = 'uz', saved: DeskProduct[] = []) =>
  DESK_PRODUCTS.find((p) => p.groupId === groupId)?.[lang] ?? saved.find((p) => p.groupId === groupId)?.[lang] ?? groupId

export const isDeskGroup = (g: unknown, saved: DeskProduct[] = []): g is string =>
  typeof g === 'string' && (DESK_PRODUCTS.some((p) => p.groupId === g) || saved.some((p) => p.groupId === g))

const r1 = (n: number) => Math.round(n * 10) / 10

/** the reason a removal needs: at least 3 letters */
export const parseDeleteReason = (v: unknown): string | null => {
  const s = String(v ?? '').trim().slice(0, 300)
  return s.replace(/[^\p{L}]/gu, '').length >= 3 ? s : null
}

/** Quantity typed by a person: "12,5" -> 12.5; anything not a positive number -> null. */
export function parseDeskQty(v: unknown): number | null {
  const s = String(v ?? '').trim().replace(/\s/g, '').replace(',', '.')
  if (!s) return null
  const n = Number(s)
  return Number.isFinite(n) && n > 0 && n < 100_000 ? Math.round(n * 100) / 100 : null
}

export interface DeskRow {
  groupId: string
  product: string
  unit: string
  /** null: the product is not in the day's plan */
  plannedQty: number | null
  producedQty: number
  /** still to make (≥ 0); null without a plan */
  leftQty: number | null
  /** made beyond the plan */
  overQty: number
  /** 0..1 of the plan made; null without a plan */
  progress: number | null
  rawPlannedQty: number | null
  rawTakenQty: number
  /** raw material the line needs and what the warehouse holds now (null = unknown) */
  stock: { material: string; stockKg: number | null }[]
  lastAt: string | null
}

export function deskRows(
  plan: DeskPlanLine[],
  entries: DeskEntry[],
  stockByCanonical: Record<string, number | null> = {},
  saved: DeskProduct[] = []
): { rows: DeskRow[]; totals: { plannedQty: number; producedQty: number; leftQty: number; rawTakenQty: number } } {
  const rows = new Map<string, DeskRow>()
  const blank = (groupId: string, product: string, unit = 'kg'): DeskRow => ({
    groupId,
    product,
    unit,
    plannedQty: null,
    producedQty: 0,
    leftQty: null,
    overQty: 0,
    progress: null,
    rawPlannedQty: null,
    rawTakenQty: 0,
    stock: [],
    lastAt: null,
  })
  for (const l of plan) {
    const g = l.groupId || `line-${l.id}`
    const row = rows.get(g) ?? blank(g, l.product, l.unit)
    row.plannedQty = r1((row.plannedQty ?? 0) + l.plannedQty)
    if (l.plannedRawQty != null) row.rawPlannedQty = r1((row.rawPlannedQty ?? 0) + l.plannedRawQty)
    for (const n of l.needs || []) {
      if (!row.stock.some((s) => s.material === n.material)) row.stock.push({ material: n.material, stockKg: stockByCanonical[n.canonicalId] ?? null })
    }
    rows.set(g, row)
  }
  for (const e of entries) {
    if (e.deletedAt) continue
    const row = rows.get(e.groupId) ?? blank(e.groupId, e.product, e.unit)
    if (e.kind === 'OUTPUT') row.producedQty = r1(row.producedQty + e.qty)
    else row.rawTakenQty = r1(row.rawTakenQty + e.qty)
    const at = new Date(e.createdAt).toISOString()
    if (!row.lastAt || at > row.lastAt) row.lastAt = at
    rows.set(e.groupId, row)
  }
  // the products the shop added stay on the desk every day
  for (const p of saved) if (!rows.has(p.groupId)) rows.set(p.groupId, blank(p.groupId, p.ru))
  for (const row of rows.values()) {
    if (row.plannedQty != null) {
      row.leftQty = r1(Math.max(0, row.plannedQty - row.producedQty))
      row.overQty = r1(Math.max(0, row.producedQty - row.plannedQty))
      row.progress = row.plannedQty > 0 ? Math.min(1, row.producedQty / row.plannedQty) : null
    }
  }
  // planned products first (most left to make on top), then the ones made without a plan
  const list = [...rows.values()].sort((a, b) => {
    if ((a.plannedQty == null) !== (b.plannedQty == null)) return a.plannedQty == null ? 1 : -1
    return (b.leftQty ?? 0) - (a.leftQty ?? 0) || b.producedQty - a.producedQty
  })
  const planned = list.filter((r) => r.plannedQty != null)
  return {
    rows: list,
    totals: {
      plannedQty: r1(planned.reduce((n, r) => n + (r.plannedQty ?? 0), 0)),
      producedQty: r1(list.reduce((n, r) => n + r.producedQty, 0)),
      leftQty: r1(planned.reduce((n, r) => n + (r.leftQty ?? 0), 0)),
      rawTakenQty: r1(list.reduce((n, r) => n + r.rawTakenQty, 0)),
    },
  }
}

/** Sums by plan group, for closing the day. */
export function deskSums(entries: (Pick<DeskEntry, 'groupId' | 'kind' | 'qty'> & { deletedAt?: unknown })[]): Record<string, { outputKg: number; rawKg: number }> {
  const out: Record<string, { outputKg: number; rawKg: number }> = {}
  for (const e of entries) {
    if (e.deletedAt) continue
    const s = (out[e.groupId] ||= { outputKg: 0, rawKg: 0 })
    if (e.kind === 'OUTPUT') s.outputKg = r1(s.outputKg + e.qty)
    else s.rawKg = r1(s.rawKg + e.qty)
  }
  return out
}

const role = (r?: string | null) => String(r || '').trim().toUpperCase()
/** Production writes the desk; the director and admin may too. */
export const canWriteDesk = (r?: string | null) => ['PRODUCTION', 'ADMIN', 'DIRECTOR'].includes(role(r))
/** A wrong entry is struck out (with a reason) by whoever wrote it, or by the director / admin. */
export const canDeleteDeskEntry = (r: string | null | undefined, userId: number | null | undefined, entry: { createdById: number | null }) =>
  ['ADMIN', 'DIRECTOR'].includes(role(r)) || (userId != null && entry.createdById === userId)
