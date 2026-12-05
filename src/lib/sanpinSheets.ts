/**
 * The official columns of every SanPiN journal, shared by the A4 print (browser) and the Excel export
 * (server), so both always show the same data in the same order.
 * width = Excel column width in characters (also used as the relative width in print).
 */

export type SheetTone = 'normal' | 'warn' | 'bad'

export interface SanpinColumn {
  label: string
  width: number
  align?: 'left' | 'center'
  value: (row: any) => string
}

export interface SanpinSheet {
  id: 'brakerage' | 'food-sample' | 'first-aid' | 'drivers-medical' | 'medosmotr'
  sheetName: string
  title: string
  columns: SanpinColumn[]
  tone?: (row: any) => SheetTone
  signatures: string[]
}

const s = (v: unknown) => (v == null ? '' : String(v))
const dmy = (v: unknown) => {
  const t = s(v).slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t.split('-').reverse().join('.') : t
}
const join = (...v: unknown[]) => v.map(s).filter(Boolean).join(', ')

export const MEDICAL_STATUS_TEXT: Record<string, string> = {
  GREEN: 'Муддати бор',
  YELLOW: '4.5 ой ўтди',
  RED: '5 ой ўтди',
  EXPIRED: 'Муддати ўтган (6 ойдан кўп)',
  NO_DATE: 'Сана йўқ',
}

export const SANPIN_SHEETS: Record<SanpinSheet['id'], SanpinSheet> = {
  brakerage: {
    id: 'brakerage',
    sheetName: 'Бракераж',
    title: 'Тайёр таомлар бракераж журнали',
    columns: [
      { label: 'Сана', width: 11, align: 'center', value: (r) => dmy(r.date) },
      { label: 'Тайёрланган вақт', width: 10, align: 'center', value: (r) => s(r.prepTime) },
      { label: 'Таом номи', width: 24, value: (r) => s(r.mealName) },
      { label: 'Органолептик баҳо (ранги, ҳиди, таъми)', width: 38, value: (r) => s(r.organoleptic) },
      { label: 'Ҳарорат (°C)', width: 10, align: 'center', value: (r) => s(r.temperature) },
      { label: 'Хулоса', width: 16, align: 'center', value: (r) => (r.status === 'REJECTED' ? 'Рад этилди' : 'Истеъмолга рухсат') },
      { label: 'Изоҳ', width: 20, value: (r) => s(r.notes) },
      { label: 'Комиссия имзолари', width: 30, value: (r) => join(r.chairmanSign, r.qcInspectorSign, r.member1Sign, r.member2Sign, r.medicalStaffSign) },
    ],
    tone: (r) => (r.status === 'REJECTED' ? 'bad' : 'normal'),
    signatures: ['Комиссия раиси', 'Тиббий ходим'],
  },
  'food-sample': {
    id: 'food-sample',
    sheetName: 'Суткалик синама',
    title: 'Суткалик синамалар журнали',
    columns: [
      { label: 'Сана', width: 11, align: 'center', value: (r) => dmy(r.date) },
      { label: 'Таом номи', width: 24, value: (r) => s(r.dishName) },
      { label: 'Синама олинган вақт', width: 11, align: 'center', value: (r) => s(r.sampleTime) },
      { label: 'Синама миқдори', width: 11, align: 'center', value: (r) => s(r.sampleWeight) },
      { label: 'Идиш ҳолати ва маркировкаси', width: 28, value: (r) => s(r.containerCondition) },
      { label: 'Совутгичга жойлаштирилган вақт', width: 13, align: 'center', value: (r) => s(r.fridgeTime) },
      { label: 'Совутгич ҳарорати', width: 11, align: 'center', value: (r) => s(r.fridgeTemp) },
      { label: 'Сақлаш муддати', width: 12, align: 'center', value: (r) => s(r.expiryTime) },
      { label: 'Хулоса', width: 14, align: 'center', value: (r) => (r.status === 'REJECTED' ? 'Рад этилди' : 'Рухсат') },
      { label: 'Масъул шахс / имзо', width: 22, value: (r) => [s(r.responsiblePerson), s(r.signature)].filter(Boolean).join(' / ') },
    ],
    tone: (r) => (r.status === 'REJECTED' ? 'bad' : 'normal'),
    signatures: ['Масъул шахс', 'Тиббий ходим'],
  },
  'first-aid': {
    id: 'first-aid',
    sheetName: 'Биринчи ёрдам',
    title: 'Ходимларга биринчи тиббий ёрдам кўрсатиш журнали',
    columns: [
      { label: 'Сана', width: 11, align: 'center', value: (r) => dmy(r.date) },
      { label: 'Вақт', width: 8, align: 'center', value: (r) => s(r.time) },
      { label: 'Ходимнинг Ф.И.Ш.', width: 26, value: (r) => s(r.employeeName) },
      { label: 'Лавозими / бўлинма', width: 18, value: (r) => [s(r.position), s(r.department)].filter(Boolean).join(' / ') },
      { label: 'Мурожаат сабаби / шикоят', width: 24, value: (r) => s(r.complaint) },
      { label: 'Ҳамшира кўриги натижаси', width: 26, value: (r) => s(r.nurseInspection) },
      { label: 'Кўрсатилган ёрдам', width: 24, value: (r) => s(r.aidProvided) },
      { label: 'Натижа (ишга рухсат / озод / юборилди)', width: 22, value: (r) => s(r.referralOrRelease) },
      { label: 'Ҳамшира / ходим имзоси', width: 18, value: (r) => [s(r.nurseSignature), s(r.employeeSignature)].filter(Boolean).join(' / ') },
    ],
    signatures: ['Ҳамшира'],
  },
  'drivers-medical': {
    id: 'drivers-medical',
    sheetName: 'Ҳайдовчилар кўриги',
    title: 'Ҳайдовчиларни рейс олди тиббий кўрикдан ўтказиш журнали',
    columns: [
      { label: 'Сана', width: 11, align: 'center', value: (r) => dmy(r.date) },
      { label: 'Ҳайдовчининг фамилияси, исми, отасининг исми', width: 34, value: (r) => s(r.driverName) },
      { label: 'Шикоятлари', width: 14, value: (r) => s(r.complaints) },
      { label: 'Томир уриши', width: 9, align: 'center', value: (r) => s(r.pulse) },
      { label: 'Тана ҳарорати', width: 9, align: 'center', value: (r) => s(r.bodyTemp) },
      { label: 'Артериал босим', width: 10, align: 'center', value: (r) => s(r.bloodPressure) },
      { label: 'Алкоголь', width: 12, align: 'center', value: (r) => (r.breathAlcohol === 'DETECTED' ? 'аниқланди' : 'аниқланмади') },
      { label: 'Тиббий кўрик натижалари', width: 24, value: (r) => (r.result === 'ALLOWED' ? 'Соғлом, рейсга рухсат' : 'Рейсга рухсат йўқ') + (r.resultNote ? `. ${r.resultNote}` : '') },
      { label: 'Ҳайдовчи имзоси', width: 14, value: (r) => s(r.driverSignature) },
      { label: 'Ҳамшира имзоси', width: 14, value: (r) => s(r.nurseSignature) },
    ],
    tone: (r) => (r.result === 'NOT_ALLOWED' || r.breathAlcohol === 'DETECTED' ? 'bad' : 'normal'),
    signatures: ['Ҳамшира'],
  },
  medosmotr: {
    id: 'medosmotr',
    sheetName: 'Медосмотр',
    title: 'Ходимларни даврий тиббий кўрикдан ўтказиш рўйхати (ҳар 6 ойда)',
    columns: [
      { label: 'Ф.И.Ш.', width: 32, value: (r) => s(r.fullName) },
      { label: 'Бўлинма', width: 13, value: (r) => s(r.department) },
      { label: 'Лавозими', width: 18, value: (r) => s(r.position) },
      { label: 'Ҳайдовчи', width: 9, align: 'center', value: (r) => (r.isDriver ? 'ҳа' : '') },
      { label: 'Охирги кўрик', width: 12, align: 'center', value: (r) => dmy(r.lastExamDate) },
      { label: 'Кейинги кўрик', width: 12, align: 'center', value: (r) => dmy(r.nextExamDate) },
      { label: 'Ҳолати', width: 20, align: 'center', value: (r) => MEDICAL_STATUS_TEXT[r.status] || s(r.status) },
      { label: 'А/Д', width: 9, align: 'center', value: (r) => s(r.bloodPressure) },
      { label: 'Хулоса', width: 22, value: (r) => s(r.conclusion) },
      { label: 'Ҳамшира имзоси', width: 15, value: (r) => s(r.nurseSignature) },
    ],
    tone: (r) => (r.status === 'YELLOW' ? 'warn' : r.status === 'RED' || r.status === 'EXPIRED' ? 'bad' : 'normal'),
    signatures: ['Ҳамшира', 'Кадрлар бўлими'],
  },
}

/** Sheet columns without the date column (the printed page of one day shows the date in its title). */
export function dayColumns(id: SanpinSheet['id']) {
  return SANPIN_SHEETS[id].columns.filter((c) => c.label !== 'Сана')
}
