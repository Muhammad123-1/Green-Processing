/** Read side of the confirmation chain: waiting tasks, cases and the director's control centre. Never writes. */
import type { DiscrepancyCase, Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { tashkentDate } from './reportPeriod'
import { loadChainSettings, type ChainActor } from './chainControlService'
import { contactsOf, DAILY_LIMIT } from './chainNotify'
import {
  allowedResolutions,
  canExplain,
  canQcReview,
  canResolve,
  chainFieldOf,
  explanationSettled,
  maskPhone,
  receiverRoleOf,
  round3,
  tashkentMidnight,
  type ChainSettings,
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

/** People the chain counts on who could not be reached by SMS. */
export async function peopleWithoutPhone(s: ChainSettings) {
  const named = [...Object.values(s.responsible).flat(), ...Object.values(s.leads).flat(), ...s.directorUserIds]
  const people = await contactsOf(prisma, { OR: [{ role: { in: ['WAREHOUSE', 'PRODUCTION', 'KITCHEN', 'QUALITY_CONTROL', 'DIRECTOR'] } }, { id: { in: named } }] })
  return people.filter((p) => !p.phone).map(({ id, name, role }) => ({ id, name, role }))
}

/** Was the daily SMS limit reached today? (the director is told in the app) */
export const smsLimitReached = async () =>
  (await prisma.notificationDispatch.count({ where: { error: DAILY_LIMIT, createdAt: { gte: tashkentMidnight(tashkentDate()) } } })) > 0

export async function loadControl(date: string, a: ChainActor) {
  const now = new Date()
  const since = new Date(now.getTime() - 30 * DAY_MS)
  const s = await loadChainSettings()
  const [waiting, cases, day, month, monthCases, dispatches, staff, limit] = await Promise.all([
    prisma.stockTransfer.findMany({ where: { status: { in: ['IN_TRANSIT', 'CLAIMED'] } }, include: { product: { select: { name: true } } }, orderBy: { createdAt: 'asc' }, take: 200 }),
    prisma.discrepancyCase.findMany({ where: { OR: [{ status: { not: 'RESOLVED' } }, { createdAt: { gte: since } }] }, orderBy: { id: 'desc' }, take: 200 }),
    prisma.stockTransfer.findMany({ where: { workDate: date, status: { not: 'CANCELLED' } }, include: { product: { select: { name: true } } } }),
    prisma.stockTransfer.findMany({
      where: { createdAt: { gte: since }, workDate: { not: null }, receivedById: { not: null }, initiatedBy: 'ISSUER' },
      select: { receivedById: true, receivedByName: true, receivedAt: true, issuedAt: true, dueAt: true },
    }),
    prisma.discrepancyCase.findMany({ where: { createdAt: { gte: since } }, select: { issuerUserId: true, issuerName: true, receiverUserId: true, receiverName: true, diffQty: true, unit: true } }),
    prisma.notificationDispatch.findMany({ orderBy: { id: 'desc' }, take: 100 }),
    prisma.user.findMany({ where: { isActive: true, role: { not: 'SUPPLIER' } }, select: { id: true, name: true, role: true }, orderBy: { name: 'asc' } }),
    smsLimitReached(),
  ])
  const tasks = await prisma.confirmationTask.findMany({ where: { entityType: 'STOCK_TRANSFER', entityId: { in: waiting.map((t) => t.id) }, status: 'OPEN' } })
  const taskIds = new Set(tasks.map((t) => t.id))
  const lastSms = await prisma.notificationDispatch.findMany({ where: { taskId: { in: [...taskIds] }, channel: 'SMS' }, orderBy: { id: 'desc' }, select: { taskId: true, recipientName: true, status: true, createdAt: true } })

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
    settings: { enabled: s.enabled, chainStartDate: s.chainStartDate, smsMode: s.smsMode },
    smsLimitReached: limit,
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
        level: task?.escalationLevel ?? 0,
        // made before the chain was switched on: nobody is reminded about it
        legacy: !task,
        lastSms: lastSms.find((x) => x.taskId === task?.id) ?? null,
      }
    }),
    cases: cases.map((c) => viewCase(c, a, now)),
    materials: [...materials.values()].sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff) || y.issued - x.issued),
    people: [...people.values()]
      .map(({ minutes, ...p }) => ({ ...p, avgMinutes: p.accepted ? Math.round(minutes / p.accepted) : null }))
      .sort((x, y) => y.cases - x.cases || y.late - x.late),
    dispatches: dispatches.map((d) => ({ id: d.id, channel: d.channel, recipientName: d.recipientName, phone: maskPhone(d.phone), text: d.text, status: d.status, provider: d.provider, error: d.error, createdAt: d.createdAt, sentAt: d.sentAt, deliveredAt: d.deliveredAt })),
    staff,
  }
}
