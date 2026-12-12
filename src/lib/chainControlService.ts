/**
 * Database side of the confirmation chain (rules: chainControl.ts, messages: chainNotify.ts).
 * Every change of a document is one transaction: the document (optimistic lock on status + version),
 * the append-only ChainEvent, the waiting tasks, the discrepancy case, the shop's «raw taken» entry and the
 * day's issues. Stock is never touched here: it follows from ShopExpense (see syncChainDates).
 */
import { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { tashkentDate } from './reportPeriod'
import { resolveProductMeta } from './productTaxonomy'
import { SYRYE_12_DEFS, syncInventoryBatchesFromDailyBalances } from './fifoSync'
import { autoSyncShopReportForDates } from './shopReportSync'
import { invalidateSupplyDashboardCache } from './supplyDashboardCache'
import { matchSyrye12Key } from './shopReport'
import { deskProductName } from './productionDesk'
import { detectItemUnit } from './units'
import { queueDiffAlert } from './chainNotify'
import { verifyPin } from './chainPin'
import { ChainError, loadChainSettings } from './chainRead'
import {
  applyChainExpense,
  canBackdate,
  canClaim,
  canExplain,
  canIssue,
  canQcReview,
  canResolve,
  canonicalOfField,
  caseNumber,
  chainActiveOn,
  chainFieldOf,
  chainKitchenFields,
  deriveChainExpense,
  diffOf,
  explanationSettled,
  groupsForField,
  handEditedChainFields,
  materialLabel,
  materialUz,
  nextTransferState,
  receiverRoleOf,
  resolutionEffects,
  round3,
  targetOfRole,
  transferNumber,
  validReason,
  type CaseKind,
  type ChainSettings,
  type Resolution,
  type TaskStep,
  type TransferAction,
} from './chainControl'

export { ChainError, loadChainSettings }

type Tx = Prisma.TransactionClient
export interface ChainActor {
  id: number | null
  role: string
  name: string
  /** SESSION: the signed-in person; PIN: the person who typed their PIN on a shared device */
  method?: 'SESSION' | 'PIN'
}
/** What a mutation leaves for after the commit: the days whose issues changed and the messages to send. */
export interface ChainResult<T> {
  value: T
  expenseDates: string[]
  dispatchIds: number[]
}

const TX = { timeout: 30000, maxWait: 10000 }
const DAY_MS = 86_400_000

/** Waiting tasks (and so reminders) exist only for documents made after the chain was started. */
const tasksActive = (s: ChainSettings, now: Date) => s.enabled && (!s.chainStartAt || now.getTime() >= Date.parse(s.chainStartAt))

const lock = (tx: Tx, key: string) => tx.$queryRaw(Prisma.sql`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${key}))`)

/** Sequential numbers. Documents of the old system had random ones, so only the chain's own rows are counted. */
export async function nextTransferNumber(tx: Tx, year: string): Promise<string> {
  await lock(tx, 'stock-transfer-number')
  const last = await tx.stockTransfer.findFirst({
    where: { transferNumber: { startsWith: `TR-${year}-` }, workDate: { not: null } },
    orderBy: { id: 'desc' },
    select: { transferNumber: true },
  })
  for (let seq = (Number(last?.transferNumber.slice(-6)) || 0) + 1; ; seq++) {
    const number = transferNumber(year, seq)
    if (!(await tx.stockTransfer.findUnique({ where: { transferNumber: number }, select: { id: true } }))) return number
  }
}
async function nextCaseNumber(tx: Tx, year: string): Promise<string> {
  await lock(tx, 'discrepancy-case-number')
  const last = await tx.discrepancyCase.findFirst({ where: { number: { startsWith: `FR-${year}-` } }, orderBy: { number: 'desc' }, select: { number: true } })
  return caseNumber(year, (Number(last?.number.slice(-6)) || 0) + 1)
}

const event = (tx: Tx, entityType: string, entityId: number, name: string, actor: ChainActor, qty: number | null = null, data: Prisma.InputJsonObject = {}) =>
  tx.chainEvent.create({ data: { entityType, entityId, event: name, qty, data, actorId: actor.id, actorName: actor.name, actorRole: actor.role } })

async function openTask(
  tx: Tx,
  s: ChainSettings,
  now: Date,
  t: { entityType: 'STOCK_TRANSFER' | 'DISCREPANCY_CASE'; entityId: number; step: TaskStep; assigneeRole: string; assigneeUserId?: number | null; title: string; link: string }
) {
  if (!tasksActive(s, now)) return
  const dueAt = new Date(now.getTime() + s.ladder[t.step][0].afterMin * 60_000)
  await tx.confirmationTask.create({ data: { ...t, assigneeUserId: t.assigneeUserId ?? null, dueAt, nextActionAt: dueAt, createdAt: now } })
}
const closeTasks = (tx: Tx, where: Prisma.ConfirmationTaskWhereInput, actor: ChainActor, status: 'DONE' | 'CANCELLED' = 'DONE') =>
  tx.confirmationTask.updateMany({
    where: { ...where, status: 'OPEN' },
    data: { status, nextActionAt: null, doneAt: new Date(), doneById: actor.id, doneByName: actor.name },
  })

/** «Accept it» for the receiving side. No quantity in the title: they weigh without knowing it. */
export async function openAcceptTask(tx: Tx, s: ChainSettings, now: Date, t: TransferRow, issuedBy: ChainActor | null) {
  const receiverRole = t.receiverRole ?? receiverRoleOf(t.targetLocation)
  if (issuedBy) await event(tx, 'STOCK_TRANSFER', t.id, 'ISSUED', issuedBy, t.issuedQuantity, { number: t.transferNumber, receiverRole })
  await openTask(tx, s, now, {
    entityType: 'STOCK_TRANSFER',
    entityId: t.id,
    step: 'ACCEPT',
    assigneeRole: receiverRole,
    title: `${materialUz(t.expenseField, t.product.name)} — skladdan keldi (${t.transferNumber})`,
    link: receiverLink(receiverRole),
  })
}

const receiverLink = (receiverRole: string) => (receiverRole === 'KITCHEN' ? '/kitchen' : '/production')
const CASE_LINK = '/director/control'

// ------------------------------------------------------------------------------------------ the day's issues
/**
 * Rewrites the chain columns of the day's issues from its documents. Shares the report's per-day lock, so
 * neither overwrites the other. Called again by the hand-edit routes after they save the other columns.
 */
export async function recomputeChainExpense(date: string, tx: Tx, s: ChainSettings): Promise<boolean> {
  if (!chainActiveOn(s, date)) return false
  await lockExpenseDay(tx, date)
  const [docs, existing] = await Promise.all([
    tx.stockTransfer.findMany({
      where: { workDate: date, expenseField: { not: null } },
      select: { expenseField: true, receiverRole: true, workDate: true, status: true, effectiveQty: true },
    }),
    tx.shopExpense.findUnique({ where: { date } }),
  ])
  if (!existing && !docs.length) return false
  const { materials, balances } = applyChainExpense(existing, deriveChainExpense(docs, date, s), s)
  balances.expenseMeta = { updatedBy: 'Tizim (chiqim hujjatlari)', updatedAt: new Date().toISOString() }
  if (existing) await tx.shopExpense.update({ where: { date }, data: { materials, balances } })
  else await tx.shopExpense.create({ data: { date, materials, balances } })
  return true
}
/**
 * A row typed by hand on a chain day: its chain columns must be untouched (they are the documents' sum).
 * Columns the form left out keep the stored value. Returns the row to save.
 */
export function withoutChainEdits<T extends Record<string, any>>(row: T, stored: Record<string, any>, date: string, s: ChainSettings, kind: 'SHOP' | 'KITCHEN'): T {
  if (!chainActiveOn(s, date)) return row
  const fields = kind === 'SHOP' ? s.chainFields : chainKitchenFields(s)
  const changed = handEditedChainFields(stored, row, fields)
  if (changed.length) {
    const names = changed.map((f) => (f === 'greens' ? "Ko'katlar" : materialUz(f, f))).join(', ')
    throw new ChainError(`${date}: ${names} — bu material endi chiqim hujjatlaridan hisoblanadi`, 409, 'CHAIN_FIELD')
  }
  return { ...row, ...Object.fromEntries(fields.map((f) => [f, stored[f]])) }
}
export const lockExpenseDay = (tx: Tx, date: string) => lock(tx, 'shop-report-day:' + date)

/**
 * After the commit: the shop report of the day and of every later one (opening = previous closing), then the
 * warehouse batches from the closing balances. Must be awaited or handed to after().
 */
export async function syncChainDates(dates: string[]): Promise<void> {
  if (!dates.length) return
  const today = tashkentDate()
  const from = [...dates].sort()[0]
  const range: string[] = []
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${today}T00:00:00Z`) && range.length < 92; t += DAY_MS) {
    range.push(new Date(t).toISOString().slice(0, 10))
  }
  await autoSyncShopReportForDates(range, { syncFifo: false })
  await syncInventoryBatchesFromDailyBalances().catch((e) => console.error('FIFO sync after chain documents:', e))
  invalidateSupplyDashboardCache()
}

// ------------------------------------------------------------------------------------------- shop desk entry
type TransferRow = Prisma.StockTransferGetPayload<{ include: { product: true } }>

/** The shop's «raw taken» entry of a document: one live entry, written and corrected only by the system. */
async function setDeskRaw(tx: Tx, t: TransferRow, qty: number | null, actor: ChainActor, why: string) {
  if ((t.receiverRole ?? receiverRoleOf(t.targetLocation)) !== 'PRODUCTION') return
  const groupId = t.planGroupId ?? (t.expenseField ? groupsForField(t.expenseField)[0] : null)
  if (!groupId) return // not a raw material of any product line (bags, chemicals ...)
  const live = await tx.productionDeskEntry.findFirst({ where: { stockTransferId: t.id, deletedAt: null } })
  if ((live?.qty ?? null) === qty) return
  if (live) {
    await tx.productionDeskEntry.update({ where: { id: live.id }, data: { deletedAt: new Date(), deletedBy: actor.name, deletedById: actor.id, deleteReason: why } })
  }
  if (qty == null) return
  const today = tashkentDate()
  let date = live?.date ?? t.workDate ?? today
  let note = live ? `${t.transferNumber} · ${why}` : t.transferNumber
  if (!live) {
    const day = await tx.productionPlanDay.findUnique({ where: { planDate: date }, select: { status: true } })
    if (day?.status === 'CLOSED' && date !== today) {
      note += ` · ${date} berilgan, kun yopilgani uchun ${today} ga yozildi`
      date = today
    }
  }
  const line = await tx.productionPlanLine.findFirst({ where: { groupId, day: { planDate: date } }, select: { product: true } })
  await tx.productionDeskEntry.create({
    data: {
      date,
      groupId,
      product: line?.product || deskProductName(groupId, 'ru'),
      kind: 'RAW',
      qty,
      unit: t.issuedUnit || 'kg',
      note,
      createdBy: actor.name,
      createdById: actor.id,
      stockTransferId: t.id,
      source: 'TRANSFER',
    },
  })
}

// -------------------------------------------------------------------------------------------------- new documents
/** The catalogue product behind a chain material (the one the warehouse batches use). */
async function productOfField(field: string): Promise<{ id: number; name: string }> {
  const def = SYRYE_12_DEFS.find((d) => d.key === matchSyrye12Key(materialLabel(field)))
  const own = def && (await prisma.product.findUnique({ where: { id: def.fallbackProductId }, select: { id: true, name: true } }))
  const id = canonicalOfField(field)
  if (own && resolveProductMeta(own.name).canonicalId === id) return own
  const all = await prisma.product.findMany({ select: { id: true, name: true }, orderBy: { id: 'asc' } })
  const found = all.find((p) => resolveProductMeta(p.name).canonicalId === id)
  if (!found) throw new ChainError(`Katalogda «${materialLabel(field)}» mahsuloti topilmadi`, 404)
  return found
}

function chainField(raw: string | null | undefined, s: ChainSettings): string {
  const field = chainFieldOf(raw)
  if (!field || !s.chainFields.includes(field)) throw new ChainError('Bu material zanjirga kirmagan')
  return field
}
function groupOf(field: string, given?: string | null): string | null {
  const all = groupsForField(field)
  if (given && !all.includes(given)) throw new ChainError("Bu material tanlangan mahsulotga ishlatilmaydi")
  return given || (all.length === 1 ? all[0] : null)
}

export interface IssueInput {
  expenseField: string
  qty: number
  receiverRole: 'PRODUCTION' | 'KITCHEN'
  planGroupId?: string | null
  note?: string | null
  /** a past day's forgotten document: director / admin only, with a reason */
  workDate?: string | null
  backdateReason?: string | null
}

/** T1: the warehouse hands goods over. */
export async function issueTransfer(input: IssueInput, actor: ChainActor): Promise<ChainResult<TransferRow>> {
  const s = await loadChainSettings()
  const today = tashkentDate()
  const workDate = input.workDate || today
  const isBackdated = workDate !== today
  if (isBackdated) {
    if (!canBackdate(actor)) throw new ChainError("O'tgan kunga hujjatni faqat direktor yoki admin yozadi", 403)
    if (workDate > today) throw new ChainError('Kelgusi sanaga hujjat yozilmaydi')
    if (!validReason(input.backdateReason)) throw new ChainError("Nega o'tgan kunga yozilayotganini tushuntiring (kamida 10 ta harf)")
  } else if (!canIssue(actor)) {
    throw new ChainError('Mahsulotni faqat sklad beradi', 403)
  }
  if (!chainActiveOn(s, workDate)) throw new ChainError('Bu sana uchun tasdiqlash zanjiri yoqilmagan', 409)
  const field = chainField(input.expenseField, s)
  const product = await productOfField(field)
  const receiverRole = input.receiverRole
  const now = new Date()

  const value = await prisma.$transaction(async (tx) => {
    const number = await nextTransferNumber(tx, workDate.slice(0, 4))
    const t = await tx.stockTransfer.create({
      data: {
        transferNumber: number,
        productId: product.id,
        sourceLocation: 'SKLAD',
        targetLocation: targetOfRole(receiverRole),
        issuedQuantity: input.qty,
        issuedUnit: 'kg',
        issuedById: actor.id,
        issuedByName: actor.name,
        issuedAt: now,
        status: 'IN_TRANSIT',
        notes: input.note?.trim() || null,
        initiatedBy: 'ISSUER',
        workDate,
        canonicalId: canonicalOfField(field),
        expenseField: field,
        planGroupId: receiverRole === 'PRODUCTION' ? groupOf(field, input.planGroupId) : null,
        receiverRole,
        dueAt: new Date(now.getTime() + s.acceptSlaMinutes * 60_000),
        effectiveQty: input.qty,
        isBackdated,
        backdateReason: isBackdated ? input.backdateReason!.trim() : null,
      },
      include: { product: true },
    })
    await event(tx, 'STOCK_TRANSFER', t.id, 'ISSUED', actor, input.qty, { number, field, receiverRole, workDate, ...(isBackdated ? { backdated: true, reason: t.backdateReason } : {}) })
    await openAcceptTask(tx, s, now, t, null)
    await recomputeChainExpense(workDate, tx, s)
    return t
  }, TX)
  return { value, expenseDates: [workDate], dispatchIds: [] }
}

/** T6: «I took it from the warehouse without a document». Counts nowhere until the warehouse confirms. */
export async function claimTransfer(
  input: { expenseField: string; receivedQty: number; reason: string; planGroupId?: string | null; photoUrl?: string | null },
  actor: ChainActor
): Promise<ChainResult<TransferRow>> {
  const s = await loadChainSettings()
  const workDate = tashkentDate()
  if (!canClaim(actor)) throw new ChainError('Buni faqat sex yoki oshxona yozadi', 403)
  if (!chainActiveOn(s, workDate)) throw new ChainError('Tasdiqlash zanjiri hali yoqilmagan', 409)
  if (!validReason(input.reason)) throw new ChainError('Nega hujjatsiz olinganini yozing (kamida 10 ta harf)', 400, 'REASON_REQUIRED')
  const field = chainField(input.expenseField, s)
  const product = await productOfField(field)
  const receiverRole = receiverRoleOf(targetOfRole(actor.role))
  const now = new Date()

  const value = await prisma.$transaction(async (tx) => {
    const number = await nextTransferNumber(tx, workDate.slice(0, 4))
    const t = await tx.stockTransfer.create({
      data: {
        transferNumber: number,
        productId: product.id,
        sourceLocation: 'SKLAD',
        targetLocation: targetOfRole(receiverRole),
        issuedQuantity: null, // the warehouse has not said anything yet
        issuedUnit: 'kg',
        issuedByName: 'Sklad (tasdiqlanmagan)',
        receivedQuantity: input.receivedQty,
        receivedById: actor.id,
        receivedByName: actor.name,
        receivedAt: now,
        receivedPhotoUrl: input.photoUrl || null,
        confirmMethod: actor.method ?? 'SESSION',
        status: 'CLAIMED',
        discrepancyReason: input.reason.trim(),
        initiatedBy: 'RECEIVER',
        workDate,
        canonicalId: canonicalOfField(field),
        expenseField: field,
        planGroupId: receiverRole === 'PRODUCTION' ? groupOf(field, input.planGroupId) : null,
        receiverRole,
        dueAt: new Date(now.getTime() + s.ladder.CONFIRM_ISSUE[0].afterMin * 60_000),
      },
      include: { product: true },
    })
    await event(tx, 'STOCK_TRANSFER', t.id, 'CLAIMED', actor, input.receivedQty, { number, field, reason: input.reason.trim(), method: actor.method ?? 'SESSION' })
    await openTask(tx, s, now, {
      entityType: 'STOCK_TRANSFER',
      entityId: t.id,
      step: 'CONFIRM_ISSUE',
      assigneeRole: 'WAREHOUSE',
      title: `${receiverRole === 'KITCHEN' ? 'Oshxona' : 'Sex'} hujjatsiz oldim dedi: ${materialUz(field)} (${number})`,
      link: '/outbound',
    })
    return t
  }, TX)
  return { value, expenseDates: [], dispatchIds: [] }
}

// ------------------------------------------------------------------------------------------ changing a document
export interface TransferActionInput {
  qty?: number | null
  reason?: string | null
  category?: string | null
  planGroupId?: string | null
  photoUrl?: string | null
  /** the version the person was looking at */
  version?: number | null
}

/** T2–T5, T7, T8: one path for every change of a document. */
export async function actOnTransfer(id: number, action: TransferAction, input: TransferActionInput, actor: ChainActor): Promise<ChainResult<TransferRow>> {
  const now = new Date()
  const [s, t] = await Promise.all([loadChainSettings(), prisma.stockTransfer.findUnique({ where: { id }, include: { product: true } })])
  if (!t) throw new ChainError('Hujjat topilmadi', 404)
  if (input.version != null && input.version !== t.version) throw new ChainError("Hujjat o'zgargan: sahifani yangilang", 409)
  const receiverRole = t.receiverRole ?? receiverRoleOf(t.targetLocation)
  const workDate = t.workDate ?? tashkentDate(t.issuedAt)
  const reason = input.reason?.trim() || null
  const next = nextTransferState(action, { actor, transfer: { ...t, receiverRole }, settings: s, now, qty: input.qty, reason, category: input.category })
  if (!next.ok) {
    // weighed figures that did not match stay in the journal: trying numbers until one fits is visible
    if (action === 'accept' && next.code === 'REASON_REQUIRED') await event(prisma, 'STOCK_TRANSFER', id, 'ACCEPT_MISMATCH', actor, input.qty ?? null)
    throw new ChainError(next.error, next.httpStatus, next.code)
  }
  const planGroupId = t.planGroupId ?? (t.expenseField && receiverRole === 'PRODUCTION' ? groupOf(t.expenseField, input.planGroupId) : null)

  const issued = action === 'confirmIssue' ? input.qty! : action === 'disputeClaim' ? 0 : t.issuedQuantity
  const received = action === 'accept' ? input.qty! : action === 'reject' ? 0 : t.receivedQuantity
  const data: Prisma.StockTransferUncheckedUpdateManyInput = { status: next.status, version: { increment: 1 } }
  switch (action) {
    case 'accept':
    case 'reject':
      Object.assign(data, {
        receivedQuantity: received,
        receivedById: actor.id,
        receivedByName: actor.name,
        receivedAt: now,
        receivedPhotoUrl: input.photoUrl || null,
        confirmMethod: actor.method ?? 'SESSION',
        discrepancy: diffOf(issued!, received!),
        discrepancyReason: next.caseKind ? reason : null,
        rejectCategory: action === 'reject' ? input.category : null,
        planGroupId,
      })
      break
    case 'cancel':
      Object.assign(data, { cancelledAt: now, cancelledById: actor.id, cancelledByName: actor.name, cancelReason: reason, effectiveQty: 0 })
      break
    case 'confirmIssue':
      Object.assign(data, { issuedQuantity: issued, issuedById: actor.id, issuedByName: actor.name, effectiveQty: issued, discrepancy: diffOf(issued!, received!), planGroupId })
      break
    case 'disputeClaim':
      // the warehouse says it gave nothing; what really happened (effectiveQty) is the director's decision
      Object.assign(data, { issuedQuantity: 0, issuedById: actor.id, issuedByName: actor.name, discrepancy: diffOf(0, received!) })
      break
  }
  const changesExpense = (action === 'cancel' || action === 'confirmIssue') && chainActiveOn(s, workDate) && Boolean(t.expenseField)

  const { value, dispatchIds } = await prisma.$transaction(async (tx) => {
    const changed = await tx.stockTransfer.updateMany({ where: { id, status: t.status, version: t.version }, data })
    if (changed.count !== 1) throw new ChainError("Hujjatni boshqa odam o'zgartirdi: sahifani yangilang", 409)
    const row = await tx.stockTransfer.findUniqueOrThrow({ where: { id }, include: { product: true } })
    const name = { accept: next.caseKind ? 'ACCEPTED_WITH_DIFF' : 'ACCEPTED', reject: 'REJECTED', cancel: 'CANCELLED', confirmIssue: 'ISSUE_CONFIRMED', disputeClaim: 'CLAIM_DISPUTED' }[action]
    await event(tx, 'STOCK_TRANSFER', id, name, actor, input.qty ?? null, {
      from: t.status,
      to: next.status,
      ...(reason ? { reason } : {}),
      ...(input.category ? { category: input.category } : {}),
      ...(action === 'accept' || action === 'reject' ? { method: actor.method ?? 'SESSION' } : {}),
    })
    await closeTasks(tx, { entityType: 'STOCK_TRANSFER', entityId: id }, actor, action === 'cancel' ? 'CANCELLED' : 'DONE')

    if (action === 'cancel' && !t.expenseField) await returnBatches(tx, row, actor)
    if (action === 'accept') await setDeskRaw(tx, row, received!, actor, t.transferNumber)
    if (action === 'confirmIssue') await setDeskRaw(tx, row, received!, { ...actor, id: t.receivedById, name: t.receivedByName || actor.name }, t.transferNumber)
    const dispatchIds = next.caseKind ? await openCase(tx, s, now, row, next.caseKind, workDate, actor, action === 'disputeClaim' ? reason : null) : []
    if (changesExpense) await recomputeChainExpense(workDate, tx, s)
    return { value: row, dispatchIds }
  }, TX)
  return { value, dispatchIds, expenseDates: changesExpense ? [workDate] : [] }
}

/** Materials outside the chain still live in warehouse batches: a cancelled document puts back what it took. */
async function returnBatches(tx: Tx, t: TransferRow, actor: ChainActor) {
  const taken = await tx.inventoryTransaction.findMany({ where: { referenceDocId: t.transferNumber, transactionType: 'TRANSFER' } })
  for (const x of taken) {
    await tx.inventoryBatch.update({ where: { id: x.batchId }, data: { quantity: { increment: x.quantity } } })
    await tx.inventoryTransaction.create({ data: { batchId: x.batchId, transactionType: 'TRANSFER_CANCEL', quantity: x.quantity, userId: actor.id, referenceDocId: t.transferNumber } })
  }
}

// ---------------------------------------------------------------------------------------------- discrepancy cases
async function openCase(tx: Tx, s: ChainSettings, now: Date, t: TransferRow, kind: CaseKind, workDate: string, actor: ChainActor, issuerExplanation: string | null): Promise<number[]> {
  const number = await nextCaseNumber(tx, workDate.slice(0, 4))
  const materialName = t.expenseField ? materialLabel(t.expenseField) : t.product.name
  const title = materialUz(t.expenseField, t.product.name)
  const c = await tx.discrepancyCase.create({
    data: {
      number,
      kind,
      entityType: 'STOCK_TRANSFER',
      entityId: t.id,
      workDate,
      canonicalId: t.canonicalId,
      materialName,
      unit: detectItemUnit('', t.issuedUnit),
      issuedQty: t.issuedQuantity!,
      receivedQty: t.receivedQuantity!,
      diffQty: diffOf(t.issuedQuantity!, t.receivedQuantity!),
      issuerUserId: t.issuedById,
      issuerName: t.issuedByName || '—',
      receiverUserId: t.receivedById,
      receiverName: t.receivedByName || '—',
      receiverReason: t.discrepancyReason,
      rejectCategory: t.rejectCategory,
      issuerExplanation,
      status: issuerExplanation ? 'EXPLAINED' : 'OPEN',
      explainDueAt: issuerExplanation ? null : new Date(now.getTime() + s.ladder.EXPLAIN_ISSUER[0].afterMin * 60_000),
      createdAt: now,
    },
  })
  await event(tx, 'DISCREPANCY_CASE', c.id, 'CASE_OPENED', actor, c.diffQty, { number, kind, transferId: t.id, issued: c.issuedQty, received: c.receivedQty })
  const task = { entityType: 'DISCREPANCY_CASE' as const, entityId: c.id }
  if (!issuerExplanation) {
    await openTask(tx, s, now, { ...task, step: 'EXPLAIN_ISSUER', assigneeRole: 'WAREHOUSE', assigneeUserId: t.issuedById, title: `${number}: ${title} bo'yicha farqqa izoh yozing`, link: '/outbound' })
  }
  if (t.rejectCategory === 'QUALITY') {
    await openTask(tx, s, now, { ...task, step: 'QC_REVIEW', assigneeRole: 'QUALITY_CONTROL', title: `${number}: ${title} sifat sababli rad etildi`, link: CASE_LINK })
  }
  await openTask(tx, s, now, { ...task, step: 'RESOLVE', assigneeRole: 'DIRECTOR', title: `${number}: ${title} bo'yicha farqni hal qiling`, link: CASE_LINK })
  return tasksActive(s, now) ? queueDiffAlert(tx, s, now, c) : []
}

const caseOf = async (id: number) => {
  const c = await prisma.discrepancyCase.findUnique({ where: { id } })
  if (!c) throw new ChainError('Farq ishi topilmadi', 404)
  if (c.status === 'RESOLVED') throw new ChainError('Bu farq ishi hal qilingan', 409)
  return c
}

/** The issuer's side of the story. `returned`: the refused goods are back in the warehouse. */
export async function explainCase(id: number, input: { text: string; returned?: boolean }, actor: ChainActor) {
  const c = await caseOf(id)
  if (c.status !== 'OPEN') throw new ChainError('Izoh allaqachon yozilgan', 409)
  if (!canExplain(actor, c)) throw new ChainError('Izohni faqat mahsulotni bergan odam yozadi', 403)
  if (!validReason(input.text)) throw new ChainError('Izoh yozing (kamida 10 ta harf)')
  const returned = c.kind === 'TRANSFER_REJECTED' && input.returned === true
  return prisma.$transaction(async (tx) => {
    const r = await tx.discrepancyCase.updateMany({ where: { id, status: 'OPEN' }, data: { issuerExplanation: input.text.trim(), issuerConfirmedReturn: returned, status: 'EXPLAINED' } })
    if (r.count !== 1) throw new ChainError('Izoh allaqachon yozilgan', 409)
    await event(tx, 'DISCREPANCY_CASE', id, 'CASE_EXPLAINED', actor, null, { text: input.text.trim(), returned })
    await closeTasks(tx, { entityType: 'DISCREPANCY_CASE', entityId: id, step: 'EXPLAIN_ISSUER' }, actor)
    return tx.discrepancyCase.findUniqueOrThrow({ where: { id } })
  }, TX)
}

export async function qcReviewCase(id: number, note: string, actor: ChainActor) {
  const c = await caseOf(id)
  if (!canQcReview(actor, c)) throw new ChainError('Xulosani faqat sifat nazorati, sifat sababli rad etilgan ish bo‘yicha yozadi', 403)
  if (!validReason(note)) throw new ChainError('Xulosa yozing (kamida 10 ta harf)')
  if (c.qcNote) throw new ChainError('Xulosa allaqachon yozilgan', 409)
  return prisma.$transaction(async (tx) => {
    const r = await tx.discrepancyCase.updateMany({ where: { id, status: { not: 'RESOLVED' }, qcNote: null }, data: { qcNote: note.trim(), qcByName: actor.name } })
    if (r.count !== 1) throw new ChainError('Ish holati o‘zgargan: sahifani yangilang', 409)
    await event(tx, 'DISCREPANCY_CASE', id, 'QC_REVIEWED', actor, null, { note: note.trim() })
    await closeTasks(tx, { entityType: 'DISCREPANCY_CASE', entityId: id, step: 'QC_REVIEW' }, actor)
    return tx.discrepancyCase.findUniqueOrThrow({ where: { id } })
  }, TX)
}

export interface ResolveInput {
  resolution: Resolution
  note: string
  lossType?: string | null
  responsibleUserId?: number | null
}

/** The director's decision: the only thing that changes what an already confirmed document counts for. */
export async function resolveCase(id: number, input: ResolveInput, actor: ChainActor) {
  const now = new Date()
  const [s, c] = await Promise.all([loadChainSettings(), caseOf(id)])
  if (!canResolve(actor, c)) throw new ChainError("Farqni faqat direktor hal qiladi; ishning tomoni bo'lsa, hal qila olmaydi", 403)
  if (!validReason(input.note)) throw new ChainError('Qaror izohini yozing (kamida 10 ta harf)')
  if (!explanationSettled(c, now)) throw new ChainError('Bergan tomonning izohi kutilmoqda: izoh yozilgach yoki muddati o‘tgach hal qilinadi', 409)
  const fx = resolutionEffects(c, input.resolution, input)
  if ('error' in fx) throw new ChainError(fx.error)
  if (input.resolution === 'LOSS' && input.lossType === 'RESPONSIBLE') {
    const person = await prisma.user.findUnique({ where: { id: input.responsibleUserId! }, select: { role: true } })
    if (!person || person.role === 'SUPPLIER') throw new ChainError('Javobgar xodim topilmadi')
  }
  const t = await prisma.stockTransfer.findUniqueOrThrow({ where: { id: c.entityId }, include: { product: true } })
  const changesExpense = chainActiveOn(s, c.workDate) && Boolean(t.expenseField) && t.effectiveQty !== fx.effectiveQty

  const value = await prisma.$transaction(async (tx) => {
    const r = await tx.discrepancyCase.updateMany({
      where: { id, status: c.status },
      data: {
        status: 'RESOLVED',
        resolution: input.resolution,
        warehouseQty: fx.warehouseQty,
        shopQty: fx.shopQty,
        lossQty: fx.lossQty,
        lossType: input.resolution === 'LOSS' ? input.lossType : null,
        responsibleUserId: input.resolution === 'LOSS' && input.lossType === 'RESPONSIBLE' ? input.responsibleUserId : null,
        resolutionNote: input.note.trim(),
        resolvedById: actor.id,
        resolvedByName: actor.name,
        resolvedAt: now,
      },
    })
    if (r.count !== 1) throw new ChainError("Ish holati o'zgargan: sahifani yangilang", 409)
    const changed = await tx.stockTransfer.updateMany({ where: { id: t.id, version: t.version }, data: { effectiveQty: fx.effectiveQty, version: { increment: 1 } } })
    if (changed.count !== 1) throw new ChainError("Hujjat o'zgargan: sahifani yangilang", 409)
    const desk = await tx.productionDeskEntry.findFirst({ where: { stockTransferId: t.id, deletedAt: null }, select: { qty: true } })
    await setDeskRaw(tx, t, fx.deskQty, actor, `${c.number} qarori`)
    await event(tx, 'DISCREPANCY_CASE', id, 'CASE_RESOLVED', actor, fx.lossQty, {
      number: c.number,
      resolution: input.resolution,
      lossType: input.lossType ?? null,
      note: input.note.trim(),
      explained: Boolean(c.issuerExplanation), // false: the issuer let the deadline pass
      before: { effectiveQty: t.effectiveQty, deskRawKg: desk?.qty ?? null },
      after: { effectiveQty: fx.effectiveQty, deskRawKg: t.receiverRole === 'KITCHEN' ? null : fx.deskQty, warehouseQty: fx.warehouseQty, shopQty: fx.shopQty },
    })
    await closeTasks(tx, { entityType: 'DISCREPANCY_CASE', entityId: id }, actor)
    if (changesExpense) await recomputeChainExpense(c.workDate, tx, s)
    return tx.discrepancyCase.findUniqueOrThrow({ where: { id } })
  }, TX)
  return { value, expenseDates: changesExpense ? [c.workDate] : [], dispatchIds: [] as number[] }
}

// ------------------------------------------------------------------------------------------------------ people
/**
 * Who is confirming. On a shared tablet (requirePin) it is the person picked from the list and proven by
 * their PIN, not the account the tablet is signed in with.
 */
export async function confirmingActor(session: { id: unknown; role: string; name: string }, given: { actorUserId?: number | null; pin?: string | null }): Promise<ChainActor> {
  const me: ChainActor = { id: Number(session.id) || null, role: String(session.role || '').toUpperCase(), name: session.name || 'Xodim', method: 'SESSION' }
  const s = await loadChainSettings()
  if (!s.requirePin && !given.pin) return me
  if (!given.actorUserId || !given.pin) throw new ChainError("Ismingizni tanlang va PIN kodingizni kiriting", 400, 'PIN_REQUIRED')
  const person = await verifyPin(given.actorUserId, given.pin)
  if (person.role !== me.role) throw new ChainError("Bu qurilma boshqa bo'limniki: PIN shu bo'lim xodimi uchun", 403)
  return { id: person.id, role: person.role, name: person.name, method: 'PIN' }
}
