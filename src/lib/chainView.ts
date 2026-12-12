/** Read side of the confirmation chain: waiting tasks, cases and the director's control centre. Never writes. */
import type { DiscrepancyCase, Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { loadChainSettings, type ChainActor } from './chainControlService'
import {
  allowedResolutions,
  canExplain,
  canQcReview,
  canResolve,
  chainFieldOf,
  explanationSettled,
  reachedSteps,
  receiverRoleOf,
  round3,
} from './chainControl'

const DAY_MS = 86_400_000

/** Tasks for this person, or for their role when no one in particular is named. */
export const myTasksWhere = (a: ChainActor): Prisma.ConfirmationTaskWhereInput => ({
  status: 'OPEN',
  OR: [...(a.id ? [{ assigneeUserId: a.id }] : []), { assigneeUserId: null, assigneeRole: a.role }],
})
export async function loadMyTasks(a: ChainActor) {
  const now = Date.now()
  const tasks = await prisma.confirmationTask.findMany({ where: myTasksWhere(a), orderBy: { dueAt: 'asc' }, take: 100 })
  return tasks.map((t) => ({ id: t.id, entityType: t.entityType, entityId: t.entityId, step: t.step, title: t.title, link: t.link, dueAt: t.dueAt, createdAt: t.createdAt, overdue: t.dueAt.getTime() < now }))
}

export const viewCase = (c: DiscrepancyCase, a: ChainActor, now: Date) => ({
  ...c,
  expenseField: chainFieldOf(c.materialName),
  settled: explanationSettled(c, now),
  can: { explain: canExplain(a, c), qcReview: canQcReview(a, c) && !c.qcNote, resolve: c.status !== 'RESOLVED' && canResolve(a, c) },
  resolutions: allowedResolutions(c),
})

export async function loadControlSummary() {
  const [openCases, overdueTasks] = await Promise.all([
    prisma.discrepancyCase.count({ where: { status: { not: 'RESOLVED' } } }),
    prisma.confirmationTask.count({ where: { status: 'OPEN', entityType: 'STOCK_TRANSFER', dueAt: { lt: new Date() } } }),
  ])
  return { openCases, overdueTasks }
}

export async function loadControl(date: string, a: ChainActor) {
  const now = new Date()
  const since = new Date(now.getTime() - 30 * DAY_MS)
  const s = await loadChainSettings()
  const [waiting, cases, day, month, monthCases, staff] = await Promise.all([
    prisma.stockTransfer.findMany({ where: { status: { in: ['IN_TRANSIT', 'CLAIMED'] } }, include: { product: { select: { name: true } } }, orderBy: { createdAt: 'asc' }, take: 200 }),
    prisma.discrepancyCase.findMany({ where: { OR: [{ status: { not: 'RESOLVED' } }, { createdAt: { gte: since } }] }, orderBy: { id: 'desc' }, take: 200 }),
    prisma.stockTransfer.findMany({ where: { workDate: date, status: { not: 'CANCELLED' } }, include: { product: { select: { name: true } } } }),
    prisma.stockTransfer.findMany({
      where: { createdAt: { gte: since }, workDate: { not: null }, receivedById: { not: null }, initiatedBy: 'ISSUER' },
      select: { receivedById: true, receivedByName: true, receivedAt: true, issuedAt: true, dueAt: true },
    }),
    prisma.discrepancyCase.findMany({ where: { createdAt: { gte: since } }, select: { issuerUserId: true, issuerName: true, receiverUserId: true, receiverName: true, diffQty: true, unit: true } }),
    prisma.user.findMany({ where: { isActive: true, role: { not: 'SUPPLIER' } }, select: { id: true, name: true, role: true }, orderBy: { name: 'asc' } }),
  ])
  const tasks = await prisma.confirmationTask.findMany({ where: { entityType: 'STOCK_TRANSFER', entityId: { in: waiting.map((t) => t.id) }, status: 'OPEN' } })

  const materials = new Map<string, { expenseField: string | null; name: string; unit: string; issued: number; received: number; pending: number; diff: number; documents: number }>()
  for (const t of day) {
    const key = t.expenseField ?? t.product.name
    const m = materials.get(key) ?? { expenseField: t.expenseField, name: t.product.name, unit: t.issuedUnit, issued: 0, received: 0, pending: 0, diff: 0, documents: 0 }
    m.documents++
    const open = t.status === 'IN_TRANSIT' || t.status === 'CLAIMED'
    // a claim nobody has confirmed is not «issued»: the warehouse's figure is unknown
    m.issued = round3(m.issued + (t.issuedQuantity ?? 0))
    if (open) m.pending = round3(m.pending + (t.issuedQuantity ?? t.receivedQuantity ?? 0))
    else {
      m.received = round3(m.received + (t.receivedQuantity ?? 0))
      m.diff = round3(m.diff + (t.discrepancy ?? 0))
    }
    materials.set(key, m)
  }

  interface Person { id: number; name: string; accepted: number; avgMinutes: number | null; late: number; cases: number; caseKg: number }
  const people = new Map<number, Person & { minutes: number }>()
  const person = (id: number | null, name: string | null) => {
    if (id == null) return null
    const p = people.get(id) ?? { id, name: name || '—', accepted: 0, avgMinutes: null, late: 0, cases: 0, caseKg: 0, minutes: 0 }
    people.set(id, p)
    return p
  }
  for (const t of month) {
    const p = person(t.receivedById, t.receivedByName)
    if (!p || !t.receivedAt) continue
    p.accepted++
    p.minutes += (t.receivedAt.getTime() - t.issuedAt.getTime()) / 60_000
    if (t.dueAt && t.receivedAt > t.dueAt) p.late++
  }
  for (const c of monthCases) {
    for (const p of [person(c.issuerUserId, c.issuerName), person(c.receiverUserId, c.receiverName)]) {
      if (!p) continue
      p.cases++
      if (c.unit === 'kg') p.caseKg = round3(p.caseKg + Math.abs(c.diffQty))
    }
  }

  return {
    now: now.toISOString(),
    date,
    settings: { enabled: s.enabled, chainStartDate: s.chainStartDate },
    waiting: waiting.map((t) => {
      const task = tasks.find((x) => x.entityId === t.id)
      return {
        id: t.id,
        version: t.version,
        number: t.transferNumber,
        status: t.status,
        expenseField: t.expenseField,
        product: t.product.name,
        qty: t.issuedQuantity ?? t.receivedQuantity,
        unit: t.issuedUnit,
        issuedBy: t.issuedByName,
        receivedBy: t.receivedByName,
        receiverRole: t.receiverRole ?? receiverRoleOf(t.targetLocation),
        since: t.createdAt,
        dueAt: task?.dueAt ?? null,
        // in whose bell it already is
        told: task ? [...new Set(['ASSIGNEE' as const, ...reachedSteps(task, s, now).flatMap((x) => x.to)])].filter((k) => k !== 'ROLE_LEAD' || s.leads[task.assigneeRole]?.length) : [],
        // made before the chain was switched on: nobody is reminded about it
        legacy: !task,
      }
    }),
    cases: cases.map((c) => viewCase(c, a, now)),
    materials: [...materials.values()].sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff) || y.issued - x.issued),
    people: [...people.values()]
      .map(({ minutes, ...p }) => ({ ...p, avgMinutes: p.accepted ? Math.round(minutes / p.accepted) : null }))
      .sort((x, y) => y.cases - x.cases || y.late - x.late),
    staff,
  }
}
