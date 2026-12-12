/**
 * Handing raw material to the shop from the daily plan. Several handovers a day add up: each one is added on
 * top of the day's issue («Chiqim») and kept in ShopExpense.balances.planIssues. No database here.
 */
import { EXPENSE_FIELDS, applyExpenseRow, readExpenseRow } from './shopReport'
import { chainFieldOf, fieldsOfGroup, materialLabel } from './chainControl'
import type { RawNeed } from './dailyPlan'

export interface PlanIssue {
  /** made by the client for one press of «Berildi»: the same press sent twice counts once */
  key: string
  field: string
  qty: number
  at: string
  by: string
  byId: number | null
  /** set when production confirms that the goods arrived; absent = not confirmed */
  confirmedAt?: string
  confirmedBy?: string
  confirmedById?: number | null
  /** set when production refuses the goods: the amount is then taken off the day's issue again */
  rejectedAt?: string
  rejectedBy?: string
  rejectedById?: number | null
  rejectCategory?: string
  rejectNote?: string
}

export interface PlanMaterial {
  /** expense column; null = the material has no column of its own and is written on the issues page */
  field: string | null
  material: string
  /** null = the amount is unknown (no yield yet) */
  needKg: number | null
  /** some of the products using it have no known need, so the real amount is larger */
  partial: boolean
}

const round3 = (n: number) => Math.round(n * 1000) / 1000
const columnKeys = new Set(EXPENSE_FIELDS.map((f) => f.field))

/** The plan's products turned into what the storekeeper hands over: one row per raw material. */
export function planMaterials(lines: { groupId: string | null; needs: RawNeed[] | null }[]): PlanMaterial[] {
  const by = new Map<string, PlanMaterial & { unknown: boolean }>()
  const add = (key: string, field: string | null, material: string, kg: number | null) => {
    const row = by.get(key) ?? { field, material, needKg: null, partial: false, unknown: false }
    if (kg == null) row.unknown = true
    else row.needKg = Math.round(((row.needKg ?? 0) + kg) * 10) / 10
    by.set(key, row)
  }
  for (const l of lines) {
    if (l.needs) {
      for (const n of l.needs) {
        const field = chainFieldOf(n.material)
        add(field ?? n.canonicalId, field, n.material, n.needKg)
      }
    } else if (l.groupId) for (const f of fieldsOfGroup(l.groupId)) add(f, f, materialLabel(f), null)
  }
  return [...by.values()].map(({ unknown, ...r }) => ({ ...r, partial: unknown && r.needKg != null }))
}

export const readPlanIssues = (balances: unknown): PlanIssue[] => {
  const list = (balances as any)?.planIssues
  return Array.isArray(list) ? list : []
}

/** neither confirmed nor refused yet */
export const isOpenIssue = (i: PlanIssue) => !i.confirmedAt && !i.rejectedAt

type Day = { materials?: any; balances?: any } | null
/** What the day's issue column holds now (0 = nothing written). */
export const issuedOf = (day: Day, field: string): number =>
  Number((readExpenseRow({ date: '', materials: day?.materials }) as Record<string, any>)[field]) || 0

/** Adds one handover on top of the day's issue. Returns null when this very press was saved before. */
export function addPlanIssue(day: Day, issue: PlanIssue): { materials: Record<string, any>; balances: Record<string, any> } | null {
  if (!columnKeys.has(issue.field)) throw new Error(`Unknown issue column: ${issue.field}`)
  const done = readPlanIssues(day?.balances)
  if (done.some((i) => i.key === issue.key)) return null
  const row = readExpenseRow({ date: '', materials: day?.materials }) as Record<string, any>
  row[issue.field] = round3(issuedOf(day, issue.field) + issue.qty)
  return {
    materials: applyExpenseRow(day?.materials, row),
    balances: { ...(day?.balances || {}), planIssues: [...done, issue] },
  }
}

/** Production confirms handovers: only the named, still open ones change. Returns null when none is left. */
export function confirmPlanIssues(balances: unknown, keys: string[], by: { at: string; name: string; id: number | null }): Record<string, any> | null {
  const list = readPlanIssues(balances)
  const open = (i: PlanIssue) => isOpenIssue(i) && keys.includes(i.key)
  if (!list.some(open)) return null
  return {
    ...(balances as Record<string, any>),
    planIssues: list.map((i) => (open(i) ? { ...i, confirmedAt: by.at, confirmedBy: by.name, confirmedById: by.id } : i)),
  }
}

/** Production refuses one handover: it is marked and its amount leaves the day's issue. Returns null when it is not open. */
export function rejectPlanIssue(day: Day, key: string, by: { at: string; name: string; id: number | null; category: string; note: string }): { materials: Record<string, any>; balances: Record<string, any> } | null {
  const list = readPlanIssues(day?.balances)
  const issue = list.find((i) => i.key === key && isOpenIssue(i))
  if (!issue) return null
  const row = readExpenseRow({ date: '', materials: day?.materials }) as Record<string, any>
  // somebody may have lowered the column by hand already: never below zero
  row[issue.field] = Math.max(0, round3(issuedOf(day, issue.field) - issue.qty))
  const rejected: PlanIssue = { ...issue, rejectedAt: by.at, rejectedBy: by.name, rejectedById: by.id, rejectCategory: by.category, ...(by.note ? { rejectNote: by.note } : {}) }
  return {
    materials: applyExpenseRow(day?.materials, row),
    balances: { ...(day?.balances || {}), planIssues: list.map((i) => (i === issue ? rejected : i)) },
  }
}

/**
 * The issues page saves a whole day at once. If somebody handed goods over from the plan after that page was
 * opened, saving it would wipe the handover out (or bring a refused one back).
 */
export const handedOverSince = (balances: unknown, loadedAt: unknown): boolean => {
  const opened = Date.parse(String(loadedAt ?? '')) || 0
  return readPlanIssues(balances).some((i) => Date.parse(i.at) > opened || (i.rejectedAt != null && Date.parse(i.rejectedAt) > opened))
}
