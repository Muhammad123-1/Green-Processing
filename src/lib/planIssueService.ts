/** Database side of handing goods to the shop from the daily plan (rules: planIssue.ts). */
import { prisma } from './prisma'
import { tashkentDate } from './reportPeriod'
import { chainActiveOn } from './chainControl'
import { ChainError, issueTransfer, loadChainSettings, lockExpenseDay, type ChainActor } from './chainControlService'
import { loadPlanNeeds } from './dailyPlanService'
import { addPlanIssue, issuedOf, planMaterials, readPlanIssues } from './planIssue'

export const canIssueFromPlan = (role?: string | null) => ['WAREHOUSE', 'ADMIN'].includes(String(role || '').toUpperCase())

export async function loadPlanIssueView(date = tashkentDate()) {
  const [lines, day, docs] = await Promise.all([
    loadPlanNeeds(date),
    prisma.shopExpense.findUnique({ where: { date }, select: { materials: true, balances: true } }),
    // with the confirmation chain on, every handover is a document instead
    prisma.stockTransfer.findMany({
      where: { workDate: date, receiverRole: 'PRODUCTION', expenseField: { not: null }, effectiveQty: { gt: 0 }, status: { notIn: ['CANCELLED', 'REJECTED'] } },
      select: { id: true, expenseField: true, effectiveQty: true, issuedByName: true, createdAt: true },
    }),
  ])
  return {
    date,
    hasPlan: lines != null,
    materials: planMaterials(lines ?? []).map((m) => ({ ...m, issuedKg: m.field ? issuedOf(day, m.field) : null })),
    issues: [
      ...readPlanIssues(day?.balances).map((i) => ({ id: i.key, field: i.field, qty: i.qty, at: i.at, by: i.by })),
      ...docs.map((d) => ({ id: `doc-${d.id}`, field: d.expenseField!, qty: d.effectiveQty!, at: d.createdAt.toISOString(), by: d.issuedByName || '' })),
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
