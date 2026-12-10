/**
 * Quality decision acts of the incoming raw material control (owner's forms, 11.08.2025, ред. 01):
 *   rating 3 → «Акт условной приемки сырья и материалов»
 *   rating 2 → «Акт забраковки»
 * The system fills the act from the incoming act (number, date, product, batch, supplier, quantity,
 * price); the quality controller writes what was found and the commission's decision; quality
 * control, the warehouse and production each put their own signature (the image uploaded in Settings)
 * and confirm — the act then counts in the reports — and the director approves («УТВЕРЖДАЮ»): from
 * then on nobody can change it.
 * Pure helpers, shared by the pages and the server (database work: qualityActsService).
 */
export type QualityActKind = 'CONDITIONAL' | 'REJECTION'
export type QualityActStatus = 'DRAFT' | 'SIGNING' | 'SIGNED' | 'APPROVED' | 'CANCELLED'

/** the kind of act an incoming act's rating asks for (none for 4 and 5) */
export function qualityActKindOfRating(rating: number | null | undefined): QualityActKind | null {
  if (rating === 2) return 'REJECTION'
  if (rating === 3) return 'CONDITIONAL'
  return null
}

/** the document's header block, as on the paper form */
export const QUALITY_ACT_DOC: Record<QualityActKind, { title: string; designation: string; introduced: string; review: string; edition: string; prefix: string }> = {
  CONDITIONAL: { title: 'Акт условной приемки сырья и материалов', designation: 'Акт условной приемки', introduced: '11.08.2025', review: '11.08.2026', edition: '01', prefix: 'УП' },
  REJECTION: { title: 'АКТ ЗАБРАКОВКИ', designation: 'РИ -', introduced: '11.08.2025', review: '11.08.2027', edition: '01', prefix: 'ЗБ' },
}

export const QUALITY_ACT_COMPANY = 'ООО «GREEN PROCESSING»'

export interface QualityActSigner {
  slot: string
  /** the department, as the acts table heads its column */
  label: { uz: string; ru: string; en: string }
  position: Record<QualityActKind, string>
  /** the accounts that sign this line, each with its own signature image */
  roles: string[]
  /** the director approves the act after the three departments */
  approval?: boolean
}

/** the commission: quality control, the warehouse, production */
export const QUALITY_ACT_SIGNERS: QualityActSigner[] = [
  { slot: 'quality', label: { uz: 'Sifat nazorati', ru: 'Контроль качества', en: 'Quality control' }, position: { CONDITIONAL: 'Специалист по контролю качества', REJECTION: 'Специалист по контролю качества' }, roles: ['QUALITY_CONTROL'] },
  { slot: 'warehouse', label: { uz: 'Sklad', ru: 'Склад', en: 'Warehouse' }, position: { CONDITIONAL: 'Завсклад сырья и готовой продукции', REJECTION: 'Завсклад сырья и готовой продукции' }, roles: ['WAREHOUSE_MANAGER', 'WAREHOUSE'] },
  { slot: 'production', label: { uz: 'Ishlab chiqarish', ru: 'Производство', en: 'Production' }, position: { CONDITIONAL: 'Начальник производства', REJECTION: 'Начальник производства' }, roles: ['PRODUCTION'] },
  { slot: 'director', label: { uz: 'Direktor', ru: 'Директор', en: 'Director' }, position: { CONDITIONAL: 'Директор', REJECTION: 'Директор' }, roles: ['DIRECTOR'], approval: true },
]
export const COMMISSION_SLOTS = QUALITY_ACT_SIGNERS.filter((s) => !s.approval).map((s) => s.slot)

/** the accounts that work with the acts (menu, page, reminders): the three departments and the director */
export const QUALITY_ACT_ROLES = [...new Set(QUALITY_ACT_SIGNERS.flatMap((s) => s.roles))]

/** a signature is the signer's own: only the department's accounts sign its line */
export function canSignSlot(role: string | null | undefined, slot: string): boolean {
  const r = String(role || '').toUpperCase()
  const signer = QUALITY_ACT_SIGNERS.find((s) => s.slot === slot)
  return !!signer && signer.roles.includes(r)
}

/** the line of the act an account signs (null when it signs none) */
export function slotOfRole(role: string | null | undefined): string | null {
  const r = String(role || '').toUpperCase()
  return QUALITY_ACT_SIGNERS.find((s) => s.roles.includes(r))?.slot || null
}

/** signed by the three departments: the text is closed and the act counts in the reports */
export function isFinalQualityAct(status: string | null | undefined): boolean {
  return status === 'SIGNED' || status === 'APPROVED'
}

/** approved by the director: nobody can change anything any more (signatures, photos, status) */
export function isLockedQualityAct(status: string | null | undefined): boolean {
  return status === 'APPROVED'
}

/** who writes the act's text (findings, decision): the quality control */
export function canEditQualityAct(role: string | null | undefined): boolean {
  return ['QUALITY_CONTROL', 'INSPECTOR', 'ADMIN'].includes(String(role || '').toUpperCase())
}

export interface QualityActSnapshot {
  incomingActNumber: string | null
  productName: string
  batchNumber: string | null
  supplierName: string
  quantity: number | null
  unit: string
  pricePerUnit: number | null
  totalAmount: number | null
  temperature: string | null
  inspectorName: string | null
  rating: number
}

export interface QualityActSignature {
  userId: number | null
  userName: string
  role: string
  signedAt: string
  /** the content the signature was given to */
  hash: string
  /** the signer's signature image at the time of signing */
  imageUrl?: string | null
}

/** a photo of the batch / act taken from the system's camera button */
export interface QualityActPhoto {
  url: string
  by: string
  role: string
  at: string
}

export interface QualityActTexts {
  findings: string | null
  decision: string | null
  returnText: string | null
  disposalText: string | null
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(String(v).replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : null
}
const str = (v: unknown): string | null => {
  const s = v === null || v === undefined ? '' : String(v).trim()
  return s ? s : null
}

/** what the system fills in from the incoming act; unknown values stay null (shown as «—») */
export function snapshotOfIncomingAct(act: Record<string, any>): QualityActSnapshot {
  const quantity = num(act.warehouseKg)
  const price = num(act.pricePerKg)
  return {
    incomingActNumber: str(act.actNumber),
    productName: str(act.productName) || '—',
    batchNumber: str(act.batchNumber),
    supplierName: str(act.supplierName) || '—',
    quantity,
    unit: 'кг',
    pricePerUnit: price,
    totalAmount: quantity !== null && price !== null ? Math.round(quantity * price) : null,
    temperature: str(act.temperature),
    inspectorName: str(act.inspectorName),
    rating: Number(act.decisionRating) || 0,
  }
}

/** the criteria of the incoming act that failed, worded for «при осмотре обнаружено» */
const FAILED_CRITERIA: { field: string; bad: number; text: string }[] = [
  { field: 'transportCondition', bad: 0, text: 'неудовлетворительное санитарное состояние транспорта' },
  { field: 'hasDocumentation', bad: 0, text: 'отсутствуют сопроводительные документы' },
  { field: 'structure', bad: 0, text: 'структура не соответствует (вялая, неплотная)' },
  { field: 'leafColor', bad: 0, text: 'цвет не соответствует требованиям' },
  { field: 'tasteSmell', bad: 0, text: 'посторонний вкус / запах' },
  { field: 'internalOxidation', bad: 1, text: 'внутреннее окисление (покраснение)' },
  { field: 'insectTraces', bad: 1, text: 'следы насекомых / вредителей' },
  { field: 'rotDiseases', bad: 1, text: 'гниль, признаки болезней' },
  { field: 'stemCut', bad: 0, text: 'срез кочерыжки не соответствует (более 3 см)' },
  { field: 'density', bad: 0, text: 'плотность не соответствует' },
  { field: 'outerLeavesRemoved', bad: 0, text: 'наружные листья не удалены' },
  { field: 'noMechanicalDamage', bad: 0, text: 'механические повреждения' },
]

/** a first wording of the findings from the incoming act's failed criteria (the controller edits it) */
export function suggestedFindings(act: Record<string, any>): string | null {
  const found = FAILED_CRITERIA.filter((c) => Number(act[c.field]) === c.bad).map((c) => c.text)
  return found.length ? found.join('; ') : null
}

/** the signed content, as one string (hashed on the server) */
export function contentOf(kind: QualityActKind, snapshot: QualityActSnapshot, texts: QualityActTexts): string {
  return JSON.stringify({ kind, snapshot, texts: { findings: texts.findings || '', decision: texts.decision || '', returnText: texts.returnText || '', disposalText: texts.disposalText || '' } })
}

/** the act's status from its signatures */
export function statusOfSignatures(signatures: Record<string, QualityActSignature>): QualityActStatus {
  if (signatures.director) return 'APPROVED'
  const signed = COMMISSION_SLOTS.filter((s) => signatures[s]).length
  if (signed === COMMISSION_SLOTS.length) return 'SIGNED'
  return signed > 0 ? 'SIGNING' : 'DRAFT'
}

/** what is missing before the commission can sign */
export function missingTexts(kind: QualityActKind, texts: QualityActTexts): string[] {
  const missing: string[] = []
  if (!str(texts.findings)) missing.push(kind === 'REJECTION' ? 'Причины забраковки' : 'Причины условной приёмки')
  if (kind === 'CONDITIONAL' && !str(texts.decision)) missing.push('Решение комиссии')
  if (kind === 'REJECTION' && !str(texts.returnText) && !str(texts.disposalText)) missing.push('Возврат или утилизация')
  return missing
}

export function formatActNumber(kind: QualityActKind, year: number, seq: number) {
  return `${QUALITY_ACT_DOC[kind].prefix}-${year}/${String(seq).padStart(3, '0')}`
}

/** the next number of a kind in a year, from the numbers already given */
export function nextActNumber(kind: QualityActKind, year: number, existing: string[]): string {
  const re = new RegExp(`^${QUALITY_ACT_DOC[kind].prefix}-${year}/(\\d+)$`)
  let max = 0
  for (const n of existing) {
    const m = re.exec(n)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return formatActNumber(kind, year, max + 1)
}

const RU_MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
/** «От «10» декабря 2026 г» */
export function ruActDate(date: string): { day: string; month: string; year: string } {
  const [y, m, d] = date.split('-')
  return { day: String(Number(d)), month: RU_MONTHS_GEN[Number(m) - 1] || '', year: y }
}
