/**
 * SanPiN journals of the Degustatsiya section: kitchen brakerage, daily food samples, first aid and
 * the drivers' pre-trip medical check.
 *
 * Rule for every journal: what was measured or decided (temperature, blood pressure, alcohol, the verdict,
 * the taste assessment) is written by the person who checked it. Nothing is filled in on the server, and an
 * empty field is an error, not a default "healthy / approved" value.
 */

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string }

const normalizeRole = (role?: string | null) => String(role || '').trim().toUpperCase()

/** Brakerage and daily samples: the tasting committee, the kitchen, HR and management. */
export function canUseKitchenJournals(role?: string | null) {
  return ['ADMIN', 'DIRECTOR', 'HR', 'DEGUSTATION', 'KITCHEN'].includes(normalizeRole(role))
}

/** First aid journal: the nurse (Degustatsiya section), HR and management. */
export function canUseFirstAidJournal(role?: string | null) {
  return ['ADMIN', 'DIRECTOR', 'HR', 'DEGUSTATION'].includes(normalizeRole(role))
}

/** Drivers' pre-trip check: the nurse, logistics, HR and management. */
export function canUseDriverExamJournal(role?: string | null) {
  return ['ADMIN', 'DIRECTOR', 'HR', 'DEGUSTATION', 'LOGISTICS'].includes(normalizeRole(role))
}

/** Periodic medical examinations (medosmotr) list. */
export function canUseMedicalExams(role?: string | null) {
  return ['ADMIN', 'DIRECTOR', 'HR', 'QUALITY_CONTROL', 'DEGUSTATION', 'LOGISTICS'].includes(normalizeRole(role))
}

export function tashkentToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

export function tashkentTime(now = new Date()) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', hour12: false }).format(now)
}

export function isYmd(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

export function isHm(v: unknown): v is string {
  return typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
}

const text = (v: unknown, max = 2000) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const optional = (v: unknown, max = 200) => text(v, max) || null

type Fields = Record<string, unknown>
type Check = (body: Fields) => string | null

function required(field: string, label: string): Check {
  return (b) => (text(b[field]) ? null : `${label} kiritilmagan`)
}

function run(body: Fields, partial: boolean, checks: Array<[string, Check]>) {
  for (const [field, check] of checks) {
    if (partial && body[field] === undefined) continue
    const e = check(body)
    if (e) return e
  }
  return null
}

const dateCheck: Check = (b) => (isYmd(b.date) ? null : "Sana noto'g'ri (YYYY-MM-DD)")
const timeCheck = (field: string, label: string): Check => (b) => (isHm(b[field]) ? null : `${label} noto'g'ri (SS:DD)`)
const statusCheck: Check = (b) => (b.status === 'APPROVED' || b.status === 'REJECTED' ? null : 'Xulosani tanlang: ruxsat berildi yoki rad etildi')

function pick<T extends string>(body: Fields, fields: readonly T[], map: (f: T, v: unknown) => unknown) {
  const out: Record<string, unknown> = {}
  for (const f of fields) if (body[f] !== undefined) out[f] = map(f, body[f])
  return out
}

// ------------------------------------------------------------------ brakerage

export const BRAKERAGE_FIELDS = ['date', 'mealName', 'prepTime', 'chairmanSign', 'member1Sign', 'member2Sign', 'qcInspectorSign', 'medicalStaffSign', 'organoleptic', 'temperature', 'notes', 'status'] as const

export function parseBrakerage(body: Fields, partial = false): ParseResult<Record<string, unknown>> {
  const error = run(body, partial, [
    ['date', dateCheck],
    ['mealName', required('mealName', 'Taom nomi')],
    ['prepTime', timeCheck('prepTime', 'Tayyorlash vaqti')],
    ['organoleptic', required('organoleptic', "Organoleptik baho (ko'rinishi, hidi, ta'mi)")],
    ['temperature', required('temperature', 'Harorat')],
    ['status', statusCheck],
  ])
  if (error) return { ok: false, error }
  const value = pick(body, BRAKERAGE_FIELDS, (f, v) =>
    f === 'organoleptic' || f === 'notes' ? (f === 'notes' ? optional(v, 2000) : text(v)) : f.endsWith('Sign') ? optional(v) : text(v, 200)
  )
  return { ok: true, value }
}

// ------------------------------------------------------------------ daily food samples

export const SAMPLE_FIELDS = ['date', 'dishName', 'sampleTime', 'sampleWeight', 'containerCondition', 'fridgeTime', 'fridgeTemp', 'expiryTime', 'responsiblePerson', 'signature', 'status', 'notes'] as const

export function parseFoodSample(body: Fields, partial = false): ParseResult<Record<string, unknown>> {
  const error = run(body, partial, [
    ['date', dateCheck],
    ['dishName', required('dishName', 'Taom nomi')],
    ['sampleTime', timeCheck('sampleTime', 'Sinama olingan vaqt')],
    ['sampleWeight', required('sampleWeight', 'Sinama miqdori')],
    ['containerCondition', required('containerCondition', 'Idish holati')],
    ['fridgeTime', timeCheck('fridgeTime', 'Sovutgichga qo‘yilgan vaqt')],
    ['fridgeTemp', required('fridgeTemp', 'Sovutgich harorati')],
    ['expiryTime', required('expiryTime', 'Saqlash muddati')],
    ['responsiblePerson', required('responsiblePerson', "Mas'ul shaxs")],
    ['status', statusCheck],
  ])
  if (error) return { ok: false, error }
  return { ok: true, value: pick(body, SAMPLE_FIELDS, (f, v) => (f === 'signature' || f === 'notes' ? optional(v, f === 'notes' ? 2000 : 200) : text(v, 200))) }
}

// ------------------------------------------------------------------ first aid

export const FIRST_AID_FIELDS = ['date', 'time', 'employeeName', 'position', 'department', 'complaint', 'nurseInspection', 'aidProvided', 'referralOrRelease', 'nurseSignature', 'employeeSignature'] as const

export function parseFirstAid(body: Fields, partial = false): ParseResult<Record<string, unknown>> {
  const error = run(body, partial, [
    ['date', dateCheck],
    ['time', timeCheck('time', 'Vaqt')],
    ['employeeName', required('employeeName', 'Xodimning F.I.Sh.')],
    ['complaint', required('complaint', 'Murojaat sababi')],
    ['nurseInspection', required('nurseInspection', "Hamshira ko'rigi natijasi (bosim, puls, harorat)")],
    ['aidProvided', required('aidProvided', "Ko'rsatilgan yordam")],
    ['referralOrRelease', required('referralOrRelease', 'Natija (ishga ruxsat / ozod qilish / yuborish)')],
  ])
  if (error) return { ok: false, error }
  return {
    ok: true,
    value: pick(body, FIRST_AID_FIELDS, (f, v) =>
      ['position', 'department', 'nurseSignature', 'employeeSignature'].includes(f) ? optional(v) : text(v)
    ),
  }
}

// ------------------------------------------------------------------ drivers' pre-trip check

export const ALCOHOL_RESULTS = ['NOT_DETECTED', 'DETECTED'] as const
export const TRIP_RESULTS = ['ALLOWED', 'NOT_ALLOWED'] as const
export const DRIVER_EXAM_FIELDS = ['date', 'driverName', 'complaints', 'pulse', 'bodyTemp', 'bloodPressure', 'breathAlcohol', 'result', 'resultNote', 'driverSignature', 'nurseSignature'] as const

/** "76" or "76-78", 30..220 beats per minute */
export function isPulse(v: unknown) {
  const m = typeof v === 'string' ? v.trim().match(/^(\d{2,3})(?:\s*-\s*(\d{2,3}))?$/) : null
  return !!m && [m[1], m[2]].filter(Boolean).every((x) => Number(x) >= 30 && Number(x) <= 220)
}

/** 34.0 .. 43.0 °C */
export function isBodyTemp(v: unknown) {
  const n = typeof v === 'string' ? Number(v.trim().replace(',', '.')) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) && n >= 34 && n <= 43
}

/** "120/80": systolic 60..260 above diastolic 30..160 */
export function isBloodPressure(v: unknown) {
  const m = typeof v === 'string' ? v.trim().match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/) : null
  if (!m) return false
  const [sys, dia] = [Number(m[1]), Number(m[2])]
  return sys >= 60 && sys <= 260 && dia >= 30 && dia <= 160 && sys > dia
}

export function parseDriverExam(body: Fields, partial = false, existing?: Fields): ParseResult<Record<string, unknown>> {
  const error = run(body, partial, [
    ['date', dateCheck],
    ['driverName', required('driverName', 'Haydovchi')],
    ['complaints', required('complaints', "Shikoyatlari (yo'q bo'lsa \"yo'q\" deb yozing)")],
    ['pulse', (b) => (isPulse(b.pulse) ? null : "Tomir urishi noto'g'ri (masalan 76 yoki 76-78)")],
    ['bodyTemp', (b) => (isBodyTemp(b.bodyTemp) ? null : "Tana harorati noto'g'ri (masalan 36.6)")],
    ['bloodPressure', (b) => (isBloodPressure(b.bloodPressure) ? null : "Arterial bosim noto'g'ri (masalan 120/80)")],
    ['breathAlcohol', (b) => ((ALCOHOL_RESULTS as readonly unknown[]).includes(b.breathAlcohol) ? null : 'Alkogol tekshiruvi natijasini tanlang')],
    ['result', (b) => ((TRIP_RESULTS as readonly unknown[]).includes(b.result) ? null : 'Xulosani tanlang: reysga ruxsat yoki ruxsat yo‘q')],
  ])
  if (error) return { ok: false, error }
  const alcohol = body.breathAlcohol ?? existing?.breathAlcohol
  const result = body.result ?? existing?.result
  if (alcohol === 'DETECTED' && result === 'ALLOWED') {
    return { ok: false, error: 'Alkogol aniqlangan haydovchiga reysga ruxsat berib bo‘lmaydi' }
  }
  const value = pick(body, DRIVER_EXAM_FIELDS, (f, v) =>
    f === 'bodyTemp' ? text(String(v)).replace(',', '.') : ['resultNote', 'driverSignature', 'nurseSignature'].includes(f) ? optional(v, 500) : text(v, 200)
  )
  return { ok: true, value }
}

/** Next № within a day: max + 1 (count + 1 repeated numbers after a deletion). */
export function nextOrderNumber(maxForDay: number | null | undefined) {
  return (maxForDay ?? 0) + 1
}
