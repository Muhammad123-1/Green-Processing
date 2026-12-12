/**
 * Messages of the confirmation chain: who is told, when, and what became of each message.
 * Outbox: a NotificationDispatch row is written first (its dedupeKey is unique), then delivered; a repeated
 * cron run therefore never sends the same message twice.
 */
import { Prisma, type ConfirmationTask, type DiscrepancyCase, type NotificationDispatch } from '@prisma/client'
import { prisma } from './prisma'
import { tashkentDate } from './reportPeriod'
import { smsProvider } from './sms'
import {
  chainFieldOf,
  dedupeKey,
  isBigDiff,
  isQuietHour,
  materialUz,
  normalizeUzPhone,
  planEscalation,
  quietEnd,
  renderSms,
  round3,
  tashkentMidnight,
  type Channel,
  type ChainSettings,
  type RecipientKind,
  type SmsTemplate,
} from './chainControl'

type Db = Prisma.TransactionClient | typeof prisma
export const MAX_ATTEMPTS = 3
export const DAILY_LIMIT = 'DAILY_LIMIT'
const STUCK_MS = 10 * 60_000

// ---------------------------------------------------------------------------------------------- recipients
export interface Contact {
  id: number
  name: string
  role: string
  phone: string | null
}
/** Active people with the phone from their HR card. Server side only: phones never leave it unmasked. */
export async function contactsOf(db: Db, where: Prisma.UserWhereInput): Promise<Contact[]> {
  const users = await db.user.findMany({ where: { ...where, isActive: true }, select: { id: true, name: true, role: true }, orderBy: { id: 'asc' } })
  const cards = await db.employee.findMany({ where: { userId: { in: users.map((u) => u.id) }, status: { not: 'TERMINATED' } }, select: { userId: true, phone: true } })
  return users.map((u) => ({ ...u, role: String(u.role).toUpperCase(), phone: normalizeUzPhone(cards.find((c) => c.userId === u.id)?.phone) }))
}

export async function directorContacts(db: Db, s: ChainSettings): Promise<Contact[]> {
  return s.directorUserIds.length ? contactsOf(db, { id: { in: s.directorUserIds } }) : contactsOf(db, { role: 'DIRECTOR' })
}

async function recipientsOf(kinds: RecipientKind[], task: ConfirmationTask, issuerId: number | null, s: ChainSettings): Promise<Contact[]> {
  const found: Contact[] = []
  for (const kind of kinds) {
    if (kind === 'DIRECTOR' || (kind === 'ASSIGNEE' && task.assigneeRole === 'DIRECTOR')) found.push(...(await directorContacts(prisma, s)))
    else if (kind === 'ISSUER') found.push(...(issuerId ? await contactsOf(prisma, { id: issuerId }) : []))
    else if (kind === 'ROLE_LEAD') found.push(...(await contactsOf(prisma, { id: { in: s.leads[task.assigneeRole] ?? [] } })))
    else if (task.assigneeUserId) found.push(...(await contactsOf(prisma, { id: task.assigneeUserId })))
    else {
      const named = s.responsible[task.assigneeRole] ?? []
      if (named.length) found.push(...(await contactsOf(prisma, { id: { in: named } })))
      else found.push(...(await contactsOf(prisma, { role: task.assigneeRole })).filter((c) => c.phone).slice(0, 3))
    }
  }
  return found.filter((c, i) => found.findIndex((x) => x.id === c.id) === i)
}

// ------------------------------------------------------------------------------------------------- outbox
interface Draft {
  key: string
  channel: Channel
  to: Contact
  template: SmsTemplate
  text: string
  taskId?: number
  caseId?: number
  notBefore?: Date | null
}
async function queue(db: Db, drafts: Draft[], now: Date): Promise<number[]> {
  if (!drafts.length) return []
  await db.notificationDispatch.createMany({
    data: drafts.map((d) => ({
      dedupeKey: d.key,
      channel: d.channel,
      taskId: d.taskId ?? null,
      caseId: d.caseId ?? null,
      recipientUserId: d.to.id,
      recipientName: d.to.name,
      phone: d.channel === 'SMS' ? d.to.phone : null,
      templateKey: d.template,
      text: d.text,
      notBefore: d.notBefore ?? null,
      createdAt: now,
    })),
    skipDuplicates: true,
  })
  const rows = await db.notificationDispatch.findMany({ where: { dedupeKey: { in: drafts.map((d) => d.key) }, status: 'QUEUED' }, select: { id: true } })
  return rows.map((r) => r.id)
}

const roleUz = (r: string | null | undefined) => (r === 'KITCHEN' ? 'Oshxona' : r === 'PRODUCTION' ? 'Sex' : r === 'WAREHOUSE' ? 'Sklad' : String(r ?? '-'))
const materialOfCase = (c: DiscrepancyCase) => materialUz(chainFieldOf(c.materialName), c.materialName)

/** A big difference: the director hears at once (at night: in the morning). Written with the case itself. */
export async function queueDiffAlert(db: Db, s: ChainSettings, now: Date, c: DiscrepancyCase): Promise<number[]> {
  if (!isBigDiff(c.diffQty, Math.max(c.issuedQty, c.receivedQty), s)) return []
  const { text } = renderSms('DIFF_ALERT', {
    caseNo: c.number,
    material: materialOfCase(c),
    issued: c.issuedQty,
    received: c.receivedQty,
    unit: c.unit,
    diff: Math.abs(c.diffQty),
    issuer: c.issuerName,
    receiver: c.receiverName,
  })
  const notBefore = isQuietHour(now, s) ? quietEnd(now, s) : null
  const to = await directorContacts(db, s)
  return queue(db, to.map((p) => ({ key: dedupeKey('case', c.id, 'ALERT', 'user', p.id, 'SMS'), channel: 'SMS', to: p, template: 'DIFF_ALERT', text, caseId: c.id, notBefore })), now)
}

/** The text of a reminder. The receiving side is never told the issued figure while weighing is blind. */
function reminder(task: ConfirmationTask, to: Contact, level: number, s: ChainSettings, now: Date, t: TransferInfo | null, c: DiscrepancyCase | null) {
  const min = Math.round((now.getTime() - task.createdAt.getTime()) / 60_000)
  if (c) {
    const vars = { caseNo: c.number, material: materialOfCase(c), diff: Math.abs(c.diffQty), unit: c.unit, hours: Math.round(min / 60), no: t?.transferNumber }
    const key: SmsTemplate = task.step === 'EXPLAIN_ISSUER' ? 'EXPLAIN_REMINDER' : task.step === 'QC_REVIEW' ? 'QC_REVIEW' : 'RESOLVE_REMINDER'
    return { key, text: renderSms(key, vars).text }
  }
  const qty = t!.issuedQuantity ?? t!.receivedQuantity
  const vars = { no: t!.transferNumber, material: materialUz(t!.expenseField, t!.product.name), qty: qty == null ? null : round3(qty), unit: t!.issuedUnit, min, issuer: t!.issuedByName, receiverRole: roleUz(t!.receiverRole) }
  const blind = s.blindReceiving && to.role === t!.receiverRole
  const key: SmsTemplate = task.step === 'CONFIRM_ISSUE' ? 'CONFIRM_ISSUE' : blind ? 'ACCEPT_REMINDER_BLIND' : level === 1 ? 'ACCEPT_REMINDER' : 'ACCEPT_ESCALATE'
  return { key, text: renderSms(key, vars).text }
}
type TransferInfo = Prisma.StockTransferGetPayload<{ include: { product: { select: { name: true } } } }>

/** One pass over the waiting tasks: run every few minutes by the scheduler. */
export async function runDueEscalations(s: ChainSettings, now = new Date()) {
  const report = { enabled: s.enabled, checked: 0, escalated: 0, postponed: 0, queued: 0, sent: 0, skipped: 0, failed: 0 }
  if (!s.enabled) return report
  const tasks = await prisma.confirmationTask.findMany({ where: { status: 'OPEN', nextActionAt: { lte: now } }, orderBy: { nextActionAt: 'asc' }, take: 200 })
  report.checked = tasks.length

  for (const task of tasks) {
    const plan = planEscalation(task, s, now)
    const mine = { id: task.id, status: 'OPEN', escalationLevel: task.escalationLevel }
    if (!plan || plan.kind === 'POSTPONE') {
      // not due after all (the settings changed) or night: look again later
      const step = s.ladder[task.step as keyof typeof s.ladder]?.[task.escalationLevel]
      const nextActionAt = plan ? plan.nextActionAt : step ? new Date(task.createdAt.getTime() + step.afterMin * 60_000) : null
      await prisma.confirmationTask.updateMany({ where: mine, data: { nextActionAt } })
      if (plan) report.postponed++
      continue
    }
    const c = task.entityType === 'DISCREPANCY_CASE' ? await prisma.discrepancyCase.findUnique({ where: { id: task.entityId } }) : null
    const t = await prisma.stockTransfer.findUnique({ where: { id: c ? c.entityId : task.entityId }, include: { product: { select: { name: true } } } })
    if (!t) continue
    const people = await recipientsOf(plan.recipients, task, t.issuedById, s)
    const telegram = plan.channels.includes('TELEGRAM') ? new Set((await prisma.telegramSession.findMany({ where: { erpUserId: { in: people.map((p) => p.id) } }, select: { erpUserId: true } })).map((x) => x.erpUserId)) : new Set<number>()
    const drafts: Draft[] = people.flatMap((to) => {
      const { key, text } = reminder(task, to, plan.level, s, now, t, c)
      return plan.channels
        .filter((ch) => ch === 'SMS' || telegram.has(to.id))
        .map((channel) => ({ key: dedupeKey('task', task.id, `L${plan.level}`, 'user', to.id, channel), channel, to, template: key, text, taskId: task.id, caseId: c?.id }))
    })
    // the level, the messages and the journal line are one step: a crash leaves either all of them or none
    const queued = await prisma.$transaction(async (tx) => {
      const taken = await tx.confirmationTask.updateMany({ where: mine, data: { escalationLevel: plan.level, nextActionAt: plan.nextActionAt } })
      if (taken.count !== 1) return null // another run has it, or the person has just confirmed
      const ids = await queue(tx, drafts, now)
      await tx.chainEvent.create({
        data: { entityType: task.entityType, entityId: task.entityId, event: plan.level === 1 ? 'REMINDED' : 'ESCALATED', data: { step: task.step, level: plan.level, recipients: people.map((p) => p.name), dispatchIds: ids }, actorName: 'Tizim', actorRole: 'SYSTEM' },
      })
      return ids
    })
    if (!queued) continue
    report.escalated++
    report.queued += queued.length
  }

  // everything waiting: this run's, the night's, the ones a killed request left, and failed ones to retry
  await prisma.notificationDispatch.updateMany({
    where: { status: 'SENDING', notBefore: { lt: new Date(now.getTime() - STUCK_MS) } },
    data: { status: 'FAILED', attempts: MAX_ATTEMPTS, error: "Yuborish uzilib qoldi: ketgan-ketmagani noma'lum" },
  })
  const due = await prisma.notificationDispatch.findMany({
    where: { AND: [{ OR: [{ status: 'QUEUED' }, { status: 'FAILED', attempts: { lt: MAX_ATTEMPTS } }] }, { OR: [{ notBefore: null }, { notBefore: { lte: now } }] }] },
    orderBy: { id: 'asc' },
    take: 100,
    select: { id: true },
  })
  for (const d of due) {
    const status = await deliverDispatch(d.id, s, now)
    if (status === 'SENT') report.sent++
    else if (status === 'SKIPPED') report.skipped++
    else if (status === 'FAILED') report.failed++
  }
  return report
}

// ----------------------------------------------------------------------------------------------- delivery
/** Sends one message. Returns its new status, or null when somebody else has it or it is not due yet. */
export async function deliverDispatch(id: number, s: ChainSettings, now = new Date()): Promise<string | null> {
  const d = await prisma.notificationDispatch.findUnique({ where: { id } })
  if (!d || !['QUEUED', 'FAILED'].includes(d.status) || d.attempts >= MAX_ATTEMPTS || (d.notBefore && d.notBefore > now)) return null
  const claimed = await prisma.notificationDispatch.updateMany({
    where: { id, status: d.status, attempts: d.attempts },
    data: { status: 'SENDING', attempts: { increment: 1 }, notBefore: now },
  })
  if (claimed.count !== 1) return null
  const finish = async (status: string, data: Prisma.NotificationDispatchUpdateInput = {}) => {
    await prisma.notificationDispatch.update({ where: { id }, data: { status, ...data } })
    return status
  }
  try {
    if (d.taskId) {
      const task = await prisma.confirmationTask.findUnique({ where: { id: d.taskId }, select: { status: true } })
      if (task?.status !== 'OPEN') return finish('SKIPPED', { error: 'Vazifa allaqachon bajarilgan' })
    }
    if (d.channel === 'SMS' && !d.phone) return finish('SKIPPED', { error: "Telefon raqami yo'q (HR kartasi)" })
    if (s.smsMode !== 'LIVE') return finish('SKIPPED', { provider: 'dry-run', error: 'Sinov rejimi: yuborilmadi' })
    if (d.channel === 'TELEGRAM') return sendTelegram(d, finish)
    const sentToday = await prisma.notificationDispatch.count({ where: { channel: 'SMS', status: { in: ['SENT', 'DELIVERED'] }, sentAt: { gte: tashkentMidnight(tashkentDate(now)) } } })
    if (sentToday >= s.maxSmsPerDay) return finish('SKIPPED', { error: DAILY_LIMIT })
    const provider = smsProvider()
    const r = await provider.send(d.phone!, d.text)
    if (!r.ok) return finish('FAILED', { provider: provider.name, error: r.error, ...(r.retry ? {} : { attempts: MAX_ATTEMPTS }) })
    if (!r.real) return finish('SKIPPED', { provider: provider.name, error: 'SMS_PROVIDER=eskiz emas: faqat jurnalga yozildi' })
    return finish('SENT', { provider: provider.name, providerMessageId: r.id, sentAt: new Date(), error: null })
  } catch (e) {
    console.error('Chain dispatch', id, e)
    return finish('FAILED', { error: 'Ichki xatolik' })
  }
}

async function sendTelegram(d: NotificationDispatch, finish: (status: string, data?: Prisma.NotificationDispatchUpdateInput) => Promise<string>) {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const session = await prisma.telegramSession.findFirst({ where: { erpUserId: d.recipientUserId! }, select: { telegramId: true } })
  if (!token || !session) return finish('SKIPPED', { provider: 'telegram', error: token ? "Telegram botga ulanmagan" : 'TELEGRAM_BOT_TOKEN kiritilmagan' })
  // straight to the person: the bot service keeps its sessions in memory and also posts to the group topic
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: String(session.telegramId), text: d.text }),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null)
  if (res?.ok) return finish('SENT', { provider: 'telegram', sentAt: new Date(), error: null })
  return finish('FAILED', { provider: 'telegram', error: res ? `Telegram HTTP ${res.status}` : 'Telegram javob bermadi' })
}

export async function deliverAll(ids: number[], s: ChainSettings) {
  for (const id of ids) await deliverDispatch(id, s)
}
