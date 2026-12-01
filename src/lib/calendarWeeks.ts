import { shiftDate, tashkentDate } from './reportPeriod'

export interface IntraMonthWeek {
  weekNumber: number
  from: string
  to: string
  days: string[]
  workingDays: string[]
  sundayOff: string | null
  labelUz: string
  labelRu: string
  labelEn: string
  shortLabel: string
}

export function isSunday(ymd: string): boolean {
  return new Date(`${ymd}T12:00:00Z`).getUTCDay() === 0
}

export interface MonthDescriptor {
  year: number
  month: number // 1..12
  yearMonth: string
  from: string
  to: string
  daysInMonth: number
  labelUz: string
  labelRu: string
  labelEn: string
}

export interface HierarchySelection {
  year: number
  month: number // 1..12
  weekNumber: number // 1..5
  day: string // YYYY-MM-DD
  isFuture: boolean
  isCurrentPeriod: boolean
}

export const MONTH_NAMES_UZ = [
  'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun',
  'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr',
]

export const MONTH_NAMES_RU = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
]

export const MONTH_NAMES_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const pad2 = (n: number) => String(n).padStart(2, '0')

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function getMonthName(month: number, lang: string = 'uz'): string {
  const idx = Math.max(0, Math.min(11, month - 1))
  if (lang === 'ru') return MONTH_NAMES_RU[idx]
  if (lang === 'en') return MONTH_NAMES_EN[idx]
  return MONTH_NAMES_UZ[idx]
}

export function getYearMonths(year: number): MonthDescriptor[] {
  const result: MonthDescriptor[] = []
  for (let m = 1; m <= 12; m++) {
    const days = getDaysInMonth(year, m)
    const mm = pad2(m)
    result.push({
      year,
      month: m,
      yearMonth: `${year}-${mm}`,
      from: `${year}-${mm}-01`,
      to: `${year}-${mm}-${pad2(days)}`,
      daysInMonth: days,
      labelUz: MONTH_NAMES_UZ[m - 1],
      labelRu: MONTH_NAMES_RU[m - 1],
      labelEn: MONTH_NAMES_EN[m - 1],
    })
  }
  return result
}

/**
 * Generates full 7-day reporting weeks starting at days 1, 8, 15, 22, and 29 (when month >= 29 days).
 * Each week covers 6 working days (Mon–Sat) + 1 Sunday off; Week 5 continues smoothly into the
 * early days of the following month while the next month's Week 1 still starts on the 1st.
 */
export function getMonthWeeks(year: number, month: number): IntraMonthWeek[] {
  const daysInMonth = getDaysInMonth(year, month)
  const mm = pad2(month)
  const startDays: number[] = [1, 8, 15, 22]
  if (daysInMonth >= 29) {
    startDays.push(29)
  }

  return startDays.map((startDay, idx) => {
    const weekNumber = idx + 1
    const from = `${year}-${mm}-${pad2(startDay)}`
    const to = shiftDate(from, 6)
    const shortLabel = `${from.slice(8, 10)}.${from.slice(5, 7)} – ${to.slice(8, 10)}.${to.slice(5, 7)}`
    const days = Array.from({ length: 7 }, (_, i) => shiftDate(from, i))
    const workingDays = days.filter((d) => !isSunday(d))
    const sundayOff = days.find((d) => isSunday(d)) || null
    return {
      weekNumber,
      from,
      to,
      days,
      workingDays,
      sundayOff,
      shortLabel,
      labelUz: `${weekNumber}-hafta (${shortLabel})`,
      labelRu: `${weekNumber}-я неделя (${shortLabel})`,
      labelEn: `Week ${weekNumber} (${shortLabel})`,
    }
  })
}

export function getDefaultSelectionForYear(year: number, todayStr = tashkentDate()): HierarchySelection {
  const currentYear = Number(todayStr.slice(0, 4))
  if (year < currentYear) {
    const weeks = getMonthWeeks(year, 12)
    const lastWeek = weeks[weeks.length - 1]
    return {
      year,
      month: 12,
      weekNumber: lastWeek.weekNumber,
      day: `${year}-12-31`,
      isFuture: false,
      isCurrentPeriod: false,
    }
  }
  if (year > currentYear) {
    return {
      year,
      month: 1,
      weekNumber: 1,
      day: `${year}-01-01`,
      isFuture: true,
      isCurrentPeriod: false,
    }
  }
  const currentMonth = Number(todayStr.slice(5, 7))
  const weeks = getMonthWeeks(year, currentMonth)
  const matchingWeek = weeks.find(w => w.from <= todayStr && w.to >= todayStr) || weeks[weeks.length - 1]
  return {
    year,
    month: currentMonth,
    weekNumber: matchingWeek.weekNumber,
    day: todayStr,
    isFuture: false,
    isCurrentPeriod: true,
  }
}

export function getDefaultSelectionForMonth(year: number, month: number, todayStr = tashkentDate()): HierarchySelection {
  const currentYm = todayStr.slice(0, 7)
  const targetYm = `${year}-${pad2(month)}`
  const weeks = getMonthWeeks(year, month)

  if (targetYm < currentYm) {
    const lastWeek = weeks[weeks.length - 1]
    const daysInMonth = getDaysInMonth(year, month)
    return {
      year,
      month,
      weekNumber: lastWeek.weekNumber,
      day: `${targetYm}-${pad2(daysInMonth)}`,
      isFuture: false,
      isCurrentPeriod: false,
    }
  }
  if (targetYm > currentYm) {
    return {
      year,
      month,
      weekNumber: 1,
      day: `${targetYm}-01`,
      isFuture: true,
      isCurrentPeriod: false,
    }
  }
  const matchingWeek = weeks.find(w => w.from <= todayStr && w.to >= todayStr) || weeks[weeks.length - 1]
  return {
    year,
    month,
    weekNumber: matchingWeek.weekNumber,
    day: todayStr,
    isFuture: false,
    isCurrentPeriod: true,
  }
}

export function getDefaultSelectionForWeek(
  year: number,
  month: number,
  weekNumber: number,
  todayStr = tashkentDate()
): HierarchySelection {
  const weeks = getMonthWeeks(year, month)
  const week = weeks.find(w => w.weekNumber === weekNumber) || weeks[weeks.length - 1]
  if (week.from > todayStr) {
    return {
      year,
      month,
      weekNumber: week.weekNumber,
      day: week.from,
      isFuture: true,
      isCurrentPeriod: false,
    }
  }
  if (week.from <= todayStr && week.to >= todayStr) {
    return {
      year,
      month,
      weekNumber: week.weekNumber,
      day: todayStr,
      isFuture: false,
      isCurrentPeriod: true,
    }
  }
  return {
    year,
    month,
    weekNumber: week.weekNumber,
    day: week.to,
    isFuture: false,
    isCurrentPeriod: false,
  }
}

export function getMonthSequence(startYear: number, endYear: number): MonthDescriptor[] {
  const fromY = Math.min(startYear, endYear)
  const toY = Math.max(startYear, endYear)
  const months: MonthDescriptor[] = []
  for (let y = fromY; y <= toY; y++) {
    months.push(...getYearMonths(y))
  }
  return months
}
