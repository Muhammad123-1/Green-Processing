/** Database side of handing goods to the shop from the daily plan (rules: planIssue.ts). */
import { prisma } from './prisma'
import { tashkentDate } from './reportPeriod'
import { chainActiveOn } from './chainControl'
import { ChainError, issueTransfer, loadChainSettings, lockExpenseDay, type ChainActor } from './chainControlService'
import { loadPlanNeeds } from './dailyPlanService'
import { addPlanIssue, confirmPlanIssues, issuedOf, planMaterials, readPlanIssues, rejectPlanIssue } from './planIssue'

export const canIssueFromPlan = (role?: string | null) => ['WAREHOUSE', 'ADMIN'].includes(String(role || '').toUpperCase())

/** Only the shop confirms what it received: nobody does it for them, the admin included. */
export const canConfirmPlanIssue = (role?: string | null) => String(role || '').toUpperCase() === 'PRODUCTION'
export const canSeePlanIssues = (role?: string | null) => canIssueFromPlan(role) || canConfirmPlanIssue(role)

/** an unconfirmed handover stays in sight for a week after its day */
const OPEN_DAYS = 7
/** Today's handovers and the earlier ones production has not confirmed yet. */
export async function loadPlanIssueLog(today = tashkentDate()) {
  const from = new Date(Date.parse(today) - OPEN_DAYS * 86_400_000).toISOString().slice(0, 10)
  const days = await prisma.shopExpense.findMany({ where: { date: { gte: from, lte: today } }, select: { date: true, balances: true } })
  return days.flatMap((d) =>
    readPlanIssues(d.balances)
      .filter((i) => d.date === today || !i.confirmedAt)
      .map((i) => ({ ...i, date: d.date }))
  )
}

export async function loadPlanIssueView(role: string, date = tashkentDate()) {
  const [lines, day, log, docs] = await Promise.all([
    loadPlanNeeds(date),
    prisma.shopExpense.findUnique({ where: { date }, select: { materials: true } }),
    loadPlanIssueLog(date),
    // with the confirmation chain on, every handover is a document instead
    prisma.stockTransfer.findMany({
      where: { workDate: date, receiverRole: 'PRODUCTION', expenseField: { not: null }, effectiveQty: { gt: 0 }, status: { notIn: ['CANCELLED', 'REJECTED'] } },
      select: { id: true, expenseField: true, effectiveQty: true, issuedByName: true, createdAt: true, receivedAt: true, receivedByName: true },
    }),
  ])
  return {
    date,
    hasPlan: lines != null,
    materials: planMaterials(lines ?? []).map((m) => ({ ...m, issuedKg: m.field ? issuedOf(day, m.field) : null })),
    issues: [
      ...log.map((i) => ({ id: i.key, date: i.date, field: i.field, qty: i.qty, at: i.at, by: i.by, confirmedAt: i.confirmedAt ?? null, confirmedBy: i.confirmedBy ?? null, rejectedAt: i.rejectedAt ?? null, rejectedBy: i.rejectedBy ?? null, rejectCategory: i.rejectCategory ?? null, rejectNote: i.rejectNote ?? null, document: false })),
      // the shop weighs these itself (blind): it must not read the issued amount here
      ...(canConfirmPlanIssue(role) ? [] : docs).map((d) => ({ id: `doc-${d.id}`, date, field: d.expenseField!, qty: d.effectiveQty!, at: d.createdAt.toISOString(), by: d.issuedByName || '', confirmedAt: d.receivedAt?.toISOString() ?? null, confirmedBy: d.receivedByName, rejectedAt: null, rejectedBy: null, rejectCategory: null, rejectNote: null, document: true })),
    ].sort((a, b) => b.at.localeCompare(a.at)),
  }
}

/** «Berildi»: returns the days whose reports have to follow. */
export async function issueFromPlan(input: { date: string; field: string; qty: number; key: string }, actor: ChainActor): Promise<{ expenseDates: string[] }> {
  if (!canIssueFromPlan(actor.role)) throw new ChainError('Mahsulotni faqat sklad beradi', 403)
  const today = tashkentDate()
  if (input.date !== today) throw new ChainError("Sana o'zgardi: sahifani yangilang", 409)
  const planned = planMaterials((await loadPlanNeeds(today)) ?? [])
  if (!planned.some((m) => m.field === input.field)) throw new ChainError("Bu mahsulot bugungi rejada yo'q: Chiqim sahifasida yozing", 409)

  const chain = await loadChainSettings()
  if (chainActiveOn(chain, today) && chain.chainFields.includes(input.field)) {
    const r = await issueTransfer({ expenseField: input.field, qty: input.qty, receiverRole: 'PRODUCTION' }, actor)
    return { expenseDates: r.expenseDates }
  }

  const added = await prisma.$transaction(
    async (tx) => {
      await lockExpenseDay(tx, today)
      const day = await tx.shopExpense.findUnique({ where: { date: today } })
      const next = addPlanIssue(day, { key: input.key, field: input.field, qty: input.qty, at: new Date().toISOString(), by: actor.name, byId: actor.id })
      if (!next) return false
      next.balances.expenseMeta = { updatedBy: actor.name, updatedAt: new Date().toISOString() }
      if (day) await tx.shopExpense.update({ where: { date: today }, data: next })
      else await tx.shopExpense.create({ data: { date: today, ...next } })
      return true
    },
    { timeout: 30000, maxWait: 10000 }
  )
  return { expenseDates: added ? [today] : [] }
}

/** «Tasdiqlash» by the shop. The amounts and the stock do not change, so no report has to follow. */
export async function confirmFromPlan(input: { date: string; ids: string[] }, actor: ChainActor): Promise<void> {
  if (!canConfirmPlanIssue(actor.role)) throw new ChainError('Olingan mahsulotni faqat ishlab chiqarish tasdiqlaydi', 403)
  await prisma.$transaction(
    async (tx) => {
      await lockExpenseDay(tx, input.date)
      const day = await tx.shopExpense.findUnique({ where: { date: input.date }, select: { balances: true } })
      const known = readPlanIssues(day?.balances)
      if (!input.ids.every((id) => known.some((i) => i.key === id))) throw new ChainError('Yozuv topilmadi: sahifani yangilang', 404)
      if (known.some((i) => i.rejectedAt && input.ids.includes(i.key))) throw new ChainError('Bu mahsulot allaqachon rad etilgan', 409)
      const balances = confirmPlanIssues(day?.balances, input.ids, { at: new Date().toISOString(), name: actor.name, id: actor.id })
      if (balances) await tx.shopExpense.update({ where: { date: input.date }, data: { balances } })
    },
    { timeout: 30000, maxWait: 10000 }
  )
}

/** «Rad etish» by the shop: the goods stay in the warehouse. Returns the days whose reports have to follow. */
export async function rejectFromPlan(input: { date: string; id: string; category: string; note: string }, actor: ChainActor): Promise<{ expenseDates: string[] }> {
  if (!canConfirmPlanIssue(actor.role)) throw new ChainError('Mahsulotni faqat ishlab chiqarish rad etadi', 403)
  const changed = await prisma.$transaction(
    async (tx) => {
      await lockExpenseDay(tx, input.date)
      const day = await tx.shopExpense.findUnique({ where: { date: input.date } })
      const issue = readPlanIssues(day?.balances).find((i) => i.key === input.id)
      if (!issue) throw new ChainError('Yozuv topilmadi: sahifani yangilang', 404)
      if (issue.confirmedAt) throw new ChainError('Bu mahsulot allaqachon tasdiqlangan', 409)
      const at = new Date().toISOString()
      const next = rejectPlanIssue(day, input.id, { at, name: actor.name, id: actor.id, category: input.category, note: input.note })
      if (!next) return false // the same press sent twice
      next.balances.expenseMeta = { updatedBy: actor.name, updatedAt: at }
      await tx.shopExpense.update({ where: { date: input.date }, data: next })
      return true
    },
    { timeout: 30000, maxWait: 10000 }
  )
  return { expenseDates: changed ? [input.date] : [] }
}
