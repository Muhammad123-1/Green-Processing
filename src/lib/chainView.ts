/** Read side of the confirmation chain: waiting tasks and cases. Never writes. */
import type { DiscrepancyCase, Prisma } from '@prisma/client'
import { prisma } from './prisma'
import type { ChainActor } from './chainControlService'
import {
  allowedResolutions,
  canExplain,
  canQcReview,
  canResolve,
  chainFieldOf,
  explanationSettled,
} from './chainControl'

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

