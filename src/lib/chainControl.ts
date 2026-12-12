/**
 * Confirmation chain («Tasdiqlash zanjiri»): goods change hands only with both sides' confirmation.
 *   - the warehouse issues a document, the shop / the kitchen weighs the goods and confirms its own figure;
 *   - a difference above the tolerance opens a discrepancy case: both sides explain, the director decides;
 *   - every wait has a deadline: in-app → Telegram/SMS → lead → director;
 *   - the day's issues (ShopExpense.materials) are the sum of these documents, never typed a second time.
 * Pure rules (browser + server, tested in scripts/chain-control.test.ts). Database work: chainControlService.ts.
 */
import { EXPENSE_FIELDS, KITCHEN_EXPENSE_FIELDS, normKey, toNum } from './shopReport'
import { resolveProductMeta } from './productTaxonomy'
import { toUzLatin } from './cyrillicToUz'
import { detectItemUnit } from './units'

export const CHAIN_SETTING_KEY = 'CHAIN_CONTROL_V1'
export const MIN_REASON = 10

export type TransferStatus = 'IN_TRANSIT' | 'CLAIMED' | 'ACCEPTED' | 'DISCREPANCY' | 'REJECTED' | 'CANCELLED'
export type TransferAction = 'accept' | 'reject' | 'cancel' | 'confirmIssue' | 'disputeClaim'
export type TaskStep = 'ACCEPT' | 'CONFIRM_ISSUE' | 'EXPLAIN_ISSUER' | 'QC_REVIEW' | 'RESOLVE'
export type CaseKind = 'TRANSFER_QTY' | 'TRANSFER_REJECTED' | 'CLAIM_DISPUTED'
export type Resolution = 'ISSUER_ERROR' | 'RECEIVER_ERROR' | 'LOSS' | 'RETURNED'
export type LossType = 'NATURAL' | 'RESPONSIBLE' | 'UNKNOWN'
export type RecipientKind = 'ASSIGNEE' | 'ROLE_LEAD' | 'ISSUER' | 'DIRECTOR'
export type Channel = 'SMS' | 'TELEGRAM'
export const REJECT_CATEGORIES = ['NOT_RECEIVED', 'WRONG_ITEM', 'QUALITY', 'OTHER'] as const
export type RejectCategory = (typeof REJECT_CATEGORIES)[number]

// ---------------------------------------------------------------------------------------------- settings
export interface LadderStep {
  afterMin: number
  to: RecipientKind[]
  channels: Channel[]
}
export interface ChainSettings {
  enabled: boolean
  /** YYYY-MM-DD (Tashkent): from this day the chain materials' issues come only from the documents */
  chainStartDate: string | null
  chainStartAt: string | null
  chainFields: string[]
  tolerance: { share: number; minAbsByUnit: Record<string, number>; perField: Record<string, { share?: number; minAbs?: number }> }
  acceptSlaMinutes: number
  cancelWindowMinutes: number
  blindReceiving: boolean
  requirePin: boolean
  ladder: Record<TaskStep, LadderStep[]>
  instantDirectorSms: { minKg: number; minShare: number }
  responsible: Record<string, number[]>
  leads: Record<string, number[]>
  directorUserIds: number[]
  quietHours: { from: string; to: string; allowLevels: number[] }
  smsMode: 'DRY_RUN' | 'LIVE'
  maxSmsPerDay: number
}

const FIRST: LadderStep = { afterMin: 30, to: ['ASSIGNEE'], channels: ['TELEGRAM', 'SMS'] }
const LAST: LadderStep = { afterMin: 120, to: ['DIRECTOR'], channels: ['SMS'] }
export const CHAIN_DEFAULTS: ChainSettings = {
  enabled: false,
  chainStartDate: null,
  chainStartAt: null,
  chainFields: ['iceberg', 'tomatoes', 'onion', 'cabbage', 'carrot', 'lemon', 'cucumber', 'lolloRosso', 'rukkola', 'spinach', 'mint', 'celery'],
  tolerance: { share: 0.01, minAbsByUnit: { kg: 0.2, litr: 0.1, dona: 0 }, perField: {} },
  acceptSlaMinutes: 30,
  cancelWindowMinutes: 15,
  blindReceiving: true,
  requirePin: false,
  ladder: {
    ACCEPT: [FIRST, { afterMin: 60, to: ['ROLE_LEAD', 'ISSUER'], channels: ['SMS'] }, LAST],
    CONFIRM_ISSUE: [FIRST, { afterMin: 60, to: ['ROLE_LEAD'], channels: ['SMS'] }, LAST],
    EXPLAIN_ISSUER: [
      { afterMin: 240, to: ['ASSIGNEE'], channels: ['SMS'] },
      { afterMin: 480, to: ['ROLE_LEAD'], channels: ['SMS'] },
    ],
    QC_REVIEW: [
      { afterMin: 60, to: ['ASSIGNEE'], channels: ['SMS'] },
      { afterMin: 180, to: ['DIRECTOR'], channels: ['SMS'] },
    ],
    RESOLVE: [{ afterMin: 1440, to: ['DIRECTOR'], channels: ['SMS'] }],
  },
  instantDirectorSms: { minKg: 5, minShare: 0.05 },
  responsible: { PRODUCTION: [], KITCHEN: [], WAREHOUSE: [], QUALITY_CONTROL: [] },
  leads: { PRODUCTION: [], KITCHEN: [], WAREHOUSE: [] },
  directorUserIds: [],
  quietHours: { from: '22:00', to: '06:00', allowLevels: [1] },
  smsMode: 'DRY_RUN',
  maxSmsPerDay: 150,
}

/** the materials the chain can carry: the 12 raw materials */
export const CHAINABLE_FIELDS = CHAIN_DEFAULTS.chainFields

const obj = (v: unknown): Record<string, any> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {})
const nonNeg = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d)
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
const ids = (v: unknown): number[] => (Array.isArray(v) ? [...new Set(v.filter((n) => Number.isInteger(n) && n > 0))] : [])
const ymdOr = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)
const hhmmOr = (v: unknown, d: string) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : d)
const RECIPIENTS: RecipientKind[] = ['ASSIGNEE', 'ROLE_LEAD', 'ISSUER', 'DIRECTOR']

/** a ladder with any bad step, or steps out of order, is not used at all */
function ladderOr(v: unknown, d: LadderStep[]): LadderStep[] {
  if (!Array.isArray(v) || !v.length) return d
  const steps = v
    .map((x) => {
      const s = obj(x)
      return {
        afterMin: nonNeg(s.afterMin, 0),
        to: RECIPIENTS.filter((r) => Array.isArray(s.to) && s.to.includes(r)),
        channels: (['TELEGRAM', 'SMS'] as Channel[]).filter((c) => Array.isArray(s.channels) && s.channels.includes(c)),
      }
    })
    .filter((s) => s.afterMin > 0 && s.to.length && s.channels.length)
  if (steps.length !== v.length) return d
  return steps.every((s, i) => i === 0 || s.afterMin > steps[i - 1].afterMin) ? steps : d
}

/** Settings from the saved JSON (string or object); anything missing or wrong falls back to the default. */
export function parseChainSettings(json: unknown): ChainSettings {
  let raw: Record<string, any> = {}
  try {
    raw = obj(typeof json === 'string' ? JSON.parse(json) : json)
  } catch {
    raw = {}
  }
  const d = CHAIN_DEFAULTS
  const tol = obj(raw.tolerance)
  const roleLists = (v: unknown, base: Record<string, number[]>) => Object.fromEntries(Object.keys(base).map((r) => [r, ids(obj(v)[r])]))
  const ladder = Object.fromEntries((Object.keys(d.ladder) as TaskStep[]).map((s) => [s, ladderOr(obj(raw.ladder)[s], d.ladder[s])])) as ChainSettings['ladder']
  const minAbsByUnit: Record<string, number> = { ...d.tolerance.minAbsByUnit }
  for (const [u, v] of Object.entries(obj(tol.minAbsByUnit))) minAbsByUnit[detectItemUnit('', u)] = nonNeg(v, minAbsByUnit[detectItemUnit('', u)])
  const share = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v < 1
  const perField: ChainSettings['tolerance']['perField'] = {}
  for (const [f, v] of Object.entries(obj(tol.perField))) {
    const o = obj(v)
    if (!CHAINABLE_FIELDS.includes(f)) continue
    perField[f] = {
      ...(share(o.share) ? { share: o.share } : {}),
      ...(typeof o.minAbs === 'number' && o.minAbs >= 0 ? { minAbs: o.minAbs } : {}),
    }
  }
  const q = obj(raw.quietHours)
  const inst = obj(raw.instantDirectorSms)
  return {
    enabled: bool(raw.enabled, d.enabled),
    chainStartDate: ymdOr(raw.chainStartDate),
    chainStartAt: typeof raw.chainStartAt === 'string' && Number.isFinite(Date.parse(raw.chainStartAt)) ? raw.chainStartAt : null,
    chainFields: Array.isArray(raw.chainFields) ? CHAINABLE_FIELDS.filter((f) => raw.chainFields.includes(f)) : d.chainFields,
    tolerance: { share: share(tol.share) ? tol.share : d.tolerance.share, minAbsByUnit, perField },
    // the deadline is the first step of the ladder: one number, not two that can drift apart
    acceptSlaMinutes: ladder.ACCEPT[0].afterMin,
    cancelWindowMinutes: nonNeg(raw.cancelWindowMinutes, d.cancelWindowMinutes),
    blindReceiving: bool(raw.blindReceiving, d.blindReceiving),
    requirePin: bool(raw.requirePin, d.requirePin),
    ladder,
    instantDirectorSms: { minKg: nonNeg(inst.minKg, d.instantDirectorSms.minKg), minShare: nonNeg(inst.minShare, d.instantDirectorSms.minShare) },
    responsible: roleLists(raw.responsible, d.responsible),
    leads: roleLists(raw.leads, d.leads),
    directorUserIds: ids(raw.directorUserIds),
    quietHours: {
      from: hhmmOr(q.from, d.quietHours.from),
      to: hhmmOr(q.to, d.quietHours.to),
      allowLevels: Array.isArray(q.allowLevels) ? q.allowLevels.filter((n: unknown) => Number.isInteger(n)) : d.quietHours.allowLevels,
    },
    smsMode: raw.smsMode === 'LIVE' ? 'LIVE' : 'DRY_RUN',
    maxSmsPerDay: nonNeg(raw.maxSmsPerDay, d.maxSmsPerDay),
  }
}

/** Are the day's issues of the chain materials taken from the documents? */
export const chainActiveOn = (s: ChainSettings, date: string | null | undefined): boolean =>
  Boolean(s.enabled && s.chainStartDate && date && date >= s.chainStartDate)

// --------------------------------------------------------------------------------------------- materials
const fieldDef = (field: string) => EXPENSE_FIELDS.find((f) => f.field === field)
const columnOf = (k: string) => EXPENSE_FIELDS.find((f) => normKey(f.field) === k || f.aliases.some((a) => normKey(a) === k))
export const materialLabel = (field: string) => fieldDef(field)?.aliases[0] ?? field
export const canonicalOfField = (field: string) => resolveProductMeta(materialLabel(field)).canonicalId

/** material (field id, column name or product name) → its expense field among the 12 raw materials */
export function chainFieldOf(fieldOrName: string | null | undefined): string | null {
  const k = normKey(fieldOrName)
  if (!k) return null
  const column = columnOf(k)
  // a column outside the 12 (iceberg leaf, bags ...) is not a chain material
  if (column) return CHAINABLE_FIELDS.includes(column.field) ? column.field : null
  const id = resolveProductMeta(String(fieldOrName)).canonicalId
  if (!id || id === 'unknown' || id.startsWith('custom_')) return null
  return CHAINABLE_FIELDS.find((f) => canonicalOfField(f) === id) ?? null
}

const UZ_NAMES: Record<string, string> = {
  iceberg: 'Aysberg', tomatoes: 'Tomat', onion: 'Piyoz', cabbage: 'Karam', carrot: 'Sabzi', lemon: 'Limon', cucumber: 'Bodring',
  lolloRosso: 'Lollo Rosso', rukkola: 'Rukkola', spinach: 'Shpinat', mint: 'Yalpiz', celery: 'Selderey',
}
export const materialUz = (field: string | null | undefined, fallback = '') => (field && UZ_NAMES[field]) || toUzLatin(fallback)
export const materialName = (field: string | null | undefined, fallback: string, ru: boolean) =>
  ru ? (field === 'tomatoes' ? 'Томаты' : (field && fieldDef(field)?.label) || fallback) : materialUz(field, fallback)

/** raw materials of each plan group (dailyPlan.ts), as expense fields */
const GROUP_FIELDS: Record<string, string[]> = {
  iceberg: ['iceberg'],
  tomato: ['tomatoes'],
  onion: ['onion'],
  koul: ['cabbage', 'carrot'],
  lemon: ['lemon'],
  cucumber: ['cucumber'],
  mix: ['lolloRosso', 'spinach', 'rukkola'],
  celery: ['celery'],
  mint: ['mint'],
}

/** The plan groups a material can go to; today every material has exactly one, so it is filled in by itself. */
export const groupsForField = (field: string): string[] => Object.keys(GROUP_FIELDS).filter((g) => GROUP_FIELDS[g].includes(field))
export const fieldsOfGroup = (groupId: string): string[] => GROUP_FIELDS[groupId] ?? []

/** Groups whose «raw taken» comes only from the documents: every material of the group is in the chain. */
export const isChainManagedGroup = (groupId: string, s: ChainSettings): boolean =>
  Boolean(GROUP_FIELDS[groupId]) && GROUP_FIELDS[groupId].every((f) => s.chainFields.includes(f))

// --------------------------------------------------------------------------------------------- quantities
export const round3 = (n: number) => Math.round(n * 1000) / 1000

/** «12,5» → 12.5; not a positive finite number, or absurd → null */
export function parseQty(v: unknown): number | null {
  const s = String(v ?? '').trim().replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(s)) return null
  const n = round3(Number(s))
  return n > 0 && n < 100_000 ? n : null
}

export const diffOf = (issued: number, received: number) => round3(issued - received)

export function toleranceFor(issued: number, unit: string, s: ChainSettings, field?: string | null): number {
  const u = detectItemUnit('', unit)
  if (u === 'dona') return 0
  const own = field ? s.tolerance.perField[field] : undefined
  return Math.max(issued * (own?.share ?? s.tolerance.share), own?.minAbs ?? s.tolerance.minAbsByUnit[u] ?? 0)
}
export const isWithinTolerance = (issued: number, received: number, unit: string, s: ChainSettings, field?: string | null): boolean =>
  Math.abs(diffOf(issued, received)) <= toleranceFor(issued, unit, s, field) + 1e-9

export const isBigDiff = (diff: number, base: number, s: ChainSettings): boolean =>
  Math.abs(diff) > 0 && (Math.abs(diff) >= s.instantDirectorSms.minKg || (base > 0 && Math.abs(diff) / base >= s.instantDirectorSms.minShare))

export const validReason = (v: unknown): v is string => typeof v === 'string' && v.replace(/[^\p{L}]/gu, '').length >= MIN_REASON

// --------------------------------------------------------------------------------------------------- RBAC
export interface Actor {
  id: number | null
  role: string
}
export interface TransferLike {
  status: string
  receiverRole: string | null
  issuedById: number | null
  receivedById: number | null
  createdAt: Date | string
}
const R = (r: string | null | undefined) => String(r || '').trim().toUpperCase()
export const isManagement = (r: string | null | undefined) => ['DIRECTOR', 'ADMIN'].includes(R(r))

export const receiverRoleOf = (targetLocation: string): 'PRODUCTION' | 'KITCHEN' => (['OSHXONA', 'KITCHEN'].includes(R(targetLocation)) ? 'KITCHEN' : 'PRODUCTION')
export const targetOfRole = (role: string) => (R(role) === 'KITCHEN' ? 'OSHXONA' : 'SEX')

/** Only the storekeeper hands goods over. */
export const canIssue = (a: Actor) => R(a.role) === 'WAREHOUSE'
/** A past day's document (somebody forgot to write it): the director or the admin, with a reason. */
export const canBackdate = (a: Actor) => isManagement(a.role)
/** The receiving side, and never the person who gave the goods. */
export const canAccept = (a: Actor, t: TransferLike) => a.id != null && R(a.role) === R(t.receiverRole) && a.id !== t.issuedById
export const canReject = canAccept
export const canClaim = (a: Actor) => ['PRODUCTION', 'KITCHEN'].includes(R(a.role))
/** The warehouse, and never the person who made the claim. */
export const canConfirmIssue = (a: Actor, t: TransferLike) => a.id != null && R(a.role) === 'WAREHOUSE' && a.id !== t.receivedById
export function canCancel(a: Actor, t: TransferLike, s: ChainSettings, now: Date): boolean {
  if (isManagement(a.role)) return true
  return a.id != null && a.id === t.issuedById && now.getTime() - new Date(t.createdAt).getTime() <= s.cancelWindowMinutes * 60_000
}

export interface CaseLike {
  kind: string
  status: string
  issuedQty: number
  receivedQty: number
  issuerUserId: number | null
  receiverUserId: number | null
  issuerExplanation: string | null
  issuerConfirmedReturn: boolean
  explainDueAt: Date | string | null
  rejectCategory?: string | null
}
export const canExplain = (a: Actor, c: CaseLike) => a.id != null && a.id === c.issuerUserId && c.status === 'OPEN'
export const canQcReview = (a: Actor, c: CaseLike) => R(a.role) === 'QUALITY_CONTROL' && c.status !== 'RESOLVED' && c.rejectCategory === 'QUALITY'
/** The director, unless they are one of the two sides. */
export const canResolve = (a: Actor, c: CaseLike) => R(a.role) === 'DIRECTOR' && a.id != null && a.id !== c.issuerUserId && a.id !== c.receiverUserId
/** The issuer has explained, or has let the deadline pass. */
export const explanationSettled = (c: CaseLike, now: Date) =>
  Boolean(c.issuerExplanation) || (c.explainDueAt != null && now.getTime() >= new Date(c.explainDueAt).getTime())
export const canViewControl = (r: string | null | undefined) => ['DIRECTOR', 'ADMIN', 'QUALITY_CONTROL'].includes(R(r))

// ------------------------------------------------------------------------------------------ state machine
export interface TransitionCtx {
  actor: Actor
  transfer: TransferLike & { issuedQuantity: number | null; receivedQuantity: number | null; issuedUnit: string; expenseField: string | null }
  settings: ChainSettings
  now: Date
  /** accept: what the receiver weighed; confirmIssue: what the warehouse gave */
  qty?: number | null
  reason?: string | null
  category?: string | null
}
export type TransitionResult =
  | { ok: true; status: TransferStatus; caseKind: CaseKind | null }
  | { ok: false; error: string; httpStatus: number; code?: 'REASON_REQUIRED' }

const deny = (error: string, httpStatus: number, code?: 'REASON_REQUIRED'): TransitionResult => ({ ok: false, error, httpStatus, ...(code ? { code } : {}) })
const NEED_REASON = `Sababini yozing (kamida ${MIN_REASON} ta harf)`

/** What an action does to a document; every refusal carries its HTTP status. */
export function nextTransferState(action: TransferAction, ctx: TransitionCtx): TransitionResult {
  const { transfer: t, actor, settings: s } = ctx
  const from: TransferStatus = action === 'confirmIssue' || action === 'disputeClaim' ? 'CLAIMED' : 'IN_TRANSIT'
  if (t.status !== from) return deny("Bu hujjat allaqachon yakunlangan yoki holati o'zgargan", 409)

  switch (action) {
    case 'accept': {
      if (!canAccept(actor, t)) return deny(actor.id === t.issuedById ? "Bergan odamning o'zi qabul qila olmaydi" : 'Faqat qabul qiluvchi tomon tasdiqlaydi', 403)
      if (ctx.qty == null || !(ctx.qty > 0)) return deny("O'zingiz tortgan miqdorni kiriting. Mahsulot kelmagan bo'lsa «Rad etish»ni bosing", 400)
      if (t.issuedQuantity == null) return deny("Berilgan miqdor noma'lum", 409)
      if (isWithinTolerance(t.issuedQuantity, ctx.qty, t.issuedUnit, s, t.expenseField)) return { ok: true, status: 'ACCEPTED', caseKind: null }
      // neither the size nor the direction of the difference is told: the receiver weighs again, not guesses
      if (!validReason(ctx.reason)) {
        return deny(`Sklad yozgan miqdordan farq bor. Qayta torting; raqam to'g'ri bo'lsa, sababini yozing (kamida ${MIN_REASON} ta harf)`, 400, 'REASON_REQUIRED')
      }
      return { ok: true, status: 'DISCREPANCY', caseKind: 'TRANSFER_QTY' }
    }
    case 'reject': {
      if (!canReject(actor, t)) return deny('Faqat qabul qiluvchi tomon rad eta oladi', 403)
      if (!(REJECT_CATEGORIES as readonly string[]).includes(String(ctx.category))) return deny('Rad etish turini tanlang', 400)
      if (!validReason(ctx.reason)) return deny(NEED_REASON, 400, 'REASON_REQUIRED')
      return { ok: true, status: 'REJECTED', caseKind: 'TRANSFER_REJECTED' }
    }
    case 'cancel': {
      if (!canCancel(actor, t, s, ctx.now)) return deny(`Bekor qilish: bergan odam ${s.cancelWindowMinutes} daqiqa ichida, keyin faqat direktor yoki admin`, 403)
      if (!validReason(ctx.reason)) return deny(NEED_REASON, 400, 'REASON_REQUIRED')
      return { ok: true, status: 'CANCELLED', caseKind: null }
    }
    case 'confirmIssue': {
      if (!canConfirmIssue(actor, t)) return deny("Buni faqat sklad tasdiqlaydi, da'vo qilgan odam emas", 403)
      if (ctx.qty == null || !(ctx.qty > 0)) return deny("Bergan miqdoringizni kiriting. Bermagan bo'lsangiz «Men bermaganman»ni bosing", 400)
      if (t.receivedQuantity == null) return deny("Olingan miqdor noma'lum", 409)
      return isWithinTolerance(ctx.qty, t.receivedQuantity, t.issuedUnit, s, t.expenseField)
        ? { ok: true, status: 'ACCEPTED', caseKind: null }
        : { ok: true, status: 'DISCREPANCY', caseKind: 'TRANSFER_QTY' }
    }
    case 'disputeClaim': {
      if (!canConfirmIssue(actor, t)) return deny("Buni faqat sklad qiladi, da'vo qilgan odam emas", 403)
      if (!validReason(ctx.reason)) return deny(NEED_REASON, 400, 'REASON_REQUIRED')
      return { ok: true, status: 'DISCREPANCY', caseKind: 'CLAIM_DISPUTED' }
    }
  }
}

export interface ResolutionEffects {
  warehouseQty: number
  shopQty: number
  lossQty: number
  /** what the day's issues count from now on */
  effectiveQty: number
  /** what the shop's «raw taken» entry must be; null: none (nothing was received) */
  deskQty: number | null
}

export function allowedResolutions(c: CaseLike): Resolution[] {
  const out: Resolution[] = ['ISSUER_ERROR', 'RECEIVER_ERROR']
  if (c.issuedQty > c.receivedQty) out.push('LOSS')
  if (c.kind === 'TRANSFER_REJECTED' && c.issuerConfirmedReturn) out.push('RETURNED')
  return out
}

/** The director's decision in numbers. Nothing is decided by the system itself. */
export function resolutionEffects(
  c: CaseLike,
  resolution: Resolution,
  input: { lossType?: string | null; responsibleUserId?: number | null } = {}
): ResolutionEffects | { error: string } {
  if (resolution === 'RETURNED' && c.kind !== 'TRANSFER_REJECTED') return { error: '«Qaytgan» qarori faqat rad etilgan hujjat uchun' }
  if (resolution === 'RETURNED' && !c.issuerConfirmedReturn) return { error: "Sklad mahsulot qaytganini o'z izohida tasdiqlashi kerak" }
  if (resolution === 'LOSS') {
    if (c.issuedQty <= c.receivedQty) return { error: "Yo'qotish faqat berilgan miqdor olingandan ko'p bo'lganda" }
    if (!['NATURAL', 'RESPONSIBLE', 'UNKNOWN'].includes(String(input.lossType))) return { error: "Yo'qotish turini tanlang" }
    if (input.lossType === 'RESPONSIBLE' && !input.responsibleUserId) return { error: 'Javobgar xodimni tanlang' }
  }
  const [warehouseQty, shopQty] = (
    {
      ISSUER_ERROR: [c.receivedQty, c.receivedQty],
      RECEIVER_ERROR: [c.issuedQty, c.issuedQty],
      LOSS: [c.issuedQty, c.receivedQty],
      RETURNED: [0, 0],
    } as const
  )[resolution]
  return { warehouseQty, shopQty, lossQty: round3(warehouseQty - shopQty), effectiveQty: warehouseQty, deskQty: shopQty > 0 ? shopQty : null }
}

// --------------------------------------------------------------------------------------- the day's issues
/** the kitchen table has one «Зелень» column for all the greens */
export const kitchenFieldOf = (field: string) => (KITCHEN_EXPENSE_FIELDS.some((f) => f.field === field) ? field : 'greens')
export const chainKitchenFields = (s: ChainSettings) => [...new Set(s.chainFields.map(kitchenFieldOf))]

export interface ExpenseTransfer {
  expenseField: string | null
  receiverRole: string | null
  workDate: string | null
  status: string
  effectiveQty: number | null
}
export interface ChainExpense {
  /** shop issues by ShopExpense.materials key: { 'ТОМАТЫ': 70 } */
  materials: Record<string, number>
  /** kitchen issues by expense field: { tomatoes: 5 } */
  kitchen: Record<string, number>
}

/** The day's issues of the chain materials as the sum of its documents. Unknown quantities are not counted. */
export function deriveChainExpense(transfers: ExpenseTransfer[], date: string, s: ChainSettings): ChainExpense {
  const out: ChainExpense = { materials: {}, kitchen: {} }
  for (const t of transfers) {
    if (t.workDate !== date || !t.expenseField || !s.chainFields.includes(t.expenseField)) continue
    if (t.status === 'CANCELLED' || t.status === 'CLAIMED' || !t.effectiveQty) continue
    const kitchen = t.receiverRole === 'KITCHEN'
    const map = kitchen ? out.kitchen : out.materials
    const key = kitchen ? t.expenseField : materialLabel(t.expenseField)
    map[key] = round3((map[key] || 0) + t.effectiveQty)
  }
  return out
}

/** Writes the sums over the stored row; the columns outside the chain stay as they are. */
export function applyChainExpense(
  existing: { materials?: unknown; balances?: unknown } | null | undefined,
  derived: ChainExpense,
  s: ChainSettings
): { materials: Record<string, any>; balances: Record<string, any> } {
  const materials = { ...obj(existing?.materials) }
  const balances = { ...obj(existing?.balances) }
  for (const field of s.chainFields) {
    const aliases = new Set(fieldDef(field)!.aliases.map(normKey))
    for (const k of Object.keys(materials)) if (aliases.has(normKey(k))) delete materials[k]
    const v = derived.materials[materialLabel(field)]
    if (v) materials[materialLabel(field)] = v
  }
  if (balances.kitchen || Object.keys(derived.kitchen).length) {
    const kitchen: Record<string, any> = { ...obj(balances.kitchen) }
    for (const kf of chainKitchenFields(s)) kitchen[kf] = 0
    for (const [f, q] of Object.entries(derived.kitchen)) kitchen[kitchenFieldOf(f)] = round3(kitchen[kitchenFieldOf(f)] + q)
    const total = round3(KITCHEN_EXPENSE_FIELDS.reduce((n, f) => n + toNum(kitchen[f.field]), 0))
    kitchen.totalKg = total
    balances.kitchen = kitchen
    for (const k of ['КУХНЯ', 'Кухня', 'Ошхона']) delete materials[k]
    if (total > 0) materials['КУХНЯ'] = total
  }
  // for autoBuildDayReport: these materials' issues are exactly the documents' sum (0 is a real 0),
  // and the stock of each is reduced by its own kitchen issue
  balances.chain = { fields: [...s.chainFields], kitchen: derived.kitchen }
  return { materials, balances }
}

/**
 * A hand-typed row of the issues table on a chain day: a chain column left out keeps its stored value,
 * a changed one is refused. Returns the fields that were changed by hand.
 */
export const handEditedChainFields = (stored: Record<string, any>, row: Record<string, any>, fields: string[]): string[] =>
  fields.filter((f) => row[f] !== undefined && Math.abs(toNum(row[f]) - toNum(stored[f])) > 0.0005)

// ------------------------------------------------------------------------------------------- escalation
export interface TaskLike {
  step: string
  status: string
  escalationLevel: number
  createdAt: Date | string
}
export type EscalationPlan =
  | { kind: 'SEND'; level: number; recipients: RecipientKind[]; channels: Channel[]; nextActionAt: Date | null }
  | { kind: 'POSTPONE'; nextActionAt: Date }

const TZ_MS = 5 * 3_600_000 // Tashkent, no daylight saving
const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
const tashkentMinutes = (now: Date) => Math.floor((now.getTime() + TZ_MS) / 60_000) % 1440

export function isQuietHour(now: Date, s: ChainSettings): boolean {
  const from = minutesOf(s.quietHours.from)
  const to = minutesOf(s.quietHours.to)
  if (from === to) return false
  const m = tashkentMinutes(now)
  return from < to ? m >= from && m < to : m >= from || m < to
}
export function quietEnd(now: Date, s: ChainSettings): Date {
  const wait = (minutesOf(s.quietHours.to) - tashkentMinutes(now) + 1440) % 1440 || 1440
  return new Date(Math.floor(now.getTime() / 60_000) * 60_000 + wait * 60_000)
}
export const tashkentMidnight = (ymd: string) => new Date(`${ymd}T00:00:00+05:00`)

/** The next step of the ladder for a waiting task, or null when nothing is due. */
export function planEscalation(task: TaskLike, s: ChainSettings, now: Date): EscalationPlan | null {
  if (task.status !== 'OPEN') return null
  const ladder = s.ladder[task.step as TaskStep]
  const step = ladder?.[task.escalationLevel]
  if (!step) return null
  const created = new Date(task.createdAt).getTime()
  if (now.getTime() < created + step.afterMin * 60_000) return null
  const level = task.escalationLevel + 1
  if (isQuietHour(now, s) && !s.quietHours.allowLevels.includes(level)) return { kind: 'POSTPONE', nextActionAt: quietEnd(now, s) }
  const next = ladder[level]
  return { kind: 'SEND', level, recipients: step.to, channels: step.channels, nextActionAt: next ? new Date(created + next.afterMin * 60_000) : null }
}

export const dedupeKey = (...parts: (string | number)[]) => parts.join(':')

// ------------------------------------------------------------------------------------------ phones, SMS
export function normalizeUzPhone(raw: unknown): string | null {
  const d = String(raw ?? '').replace(/\D/g, '')
  if (/^998\d{9}$/.test(d)) return d
  return /^\d{9}$/.test(d) ? `998${d}` : null
}
export function maskPhone(phone: string | null | undefined): string | null {
  const p = normalizeUzPhone(phone)
  return p ? `998 ${p.slice(3, 5)} *** ** ${p.slice(10)}` : null
}

// the part of the GSM 03.38 basic set our texts can contain; everything here costs one character
const GSM7 = /^[\n A-Za-z0-9@£$¥_!"#%&'()*+,\-./:;<=>?]*$/
export const isGsm7 = (s: string) => GSM7.test(s)
/** Latin letters and plain apostrophes only: one foreign letter makes an SMS 70 characters instead of 160. */
export const toGsm7 = (s: string) =>
  [...toUzLatin(s).replace(/[‘’ʻʼ`´]/g, "'").replace(/[«»“”]/g, '"').replace(/[–—]/g, '-').replace(/→/g, '->')].filter((c) => GSM7.test(c)).join('')

/** Fixed texts (the provider approves them); only the {…} places change. */
export const SMS_TEMPLATES = {
  ACCEPT_REMINDER: 'GreenERP: {no} {material} {qty} {unit} skladdan berildi, {min} daqiqadan beri qabul qilinmadi. Tortib tasdiqlang.',
  // blind weighing: the receiver must not learn the issued figure from the SMS
  ACCEPT_REMINDER_BLIND: 'GreenERP: {no} {material} skladdan berildi, {min} daqiqadan beri qabul qilinmadi. Tortib tasdiqlang.',
  ACCEPT_ESCALATE: 'GreenERP: {no} {material} {qty} {unit} {min} daq. qabul qilinmadi. Berdi: {issuer}. Qabul: {receiverRole}.',
  CONFIRM_ISSUE: 'GreenERP: {receiverRole} {material} {qty} {unit} oldim dedi ({no}). Sklad tasdiqlashi kerak.',
  DIFF_ALERT: 'GreenERP: FARQ {caseNo}: {material} berildi {issued}, olindi {received} {unit} (farq {diff}). {issuer} -> {receiver}.',
  EXPLAIN_REMINDER: "GreenERP: {caseNo}: {material} bo'yicha {diff} {unit} farqqa izohingiz kutilmoqda.",
  QC_REVIEW: 'GreenERP: {no} {material} sifat sababli rad etildi. QC xulosasi kerak.',
  RESOLVE_REMINDER: 'GreenERP: {caseNo}: {material} {diff} {unit} farq {hours} soatdan beri hal qilinmagan.',
  TEST: 'GreenERP: sinov xabari. SMS ishlayapti.',
} as const
export type SmsTemplate = keyof typeof SMS_TEMPLATES

/** long names are cut so that a usual message stays one SMS */
const VAR_MAX: Record<string, number> = { issuer: 20, receiver: 20, material: 20 }
export function renderSms(key: SmsTemplate, vars: Record<string, string | number | null | undefined>) {
  const text = SMS_TEMPLATES[key].replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = toGsm7(String(vars[k] ?? '-')).trim()
    return VAR_MAX[k] ? v.slice(0, VAR_MAX[k]).trim() : v
  })
  const gsm = isGsm7(text)
  const [one, many] = gsm ? [160, 153] : [70, 67]
  return { text, isGsm7: gsm, segments: text.length <= one ? 1 : Math.ceil(text.length / many) }
}

// ------------------------------------------------------------------------------------------------ numbers
export const transferNumber = (year: string | number, seq: number) => `TR-${year}-${String(seq).padStart(6, '0')}`
export const caseNumber = (year: string | number, seq: number) => `FR-${year}-${String(seq).padStart(6, '0')}`
