/** Business dates are civil dates in Asia/Tashkent, never host-local dates. */
export class ReportInputError extends Error {}
export const DAY_MS = 86_400_000

export function tashkentDate(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

export function validDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
}

export function shiftDate(value: string, days: number): string {
  return new Date(Date.parse(value) + days * DAY_MS).toISOString().slice(0, 10)
}

export function resolveReportPeriod(input: { from?: string | null; to?: string | null; period?: string | null }, now = new Date()) {
  const today = tashkentDate(now)
  let from = input.from || undefined
  let to = input.to || undefined
  const period = input.period || 'all'
  if ((from && !validDate(from)) || (to && !validDate(to))) throw new ReportInputError('Sana YYYY-MM-DD formatida va haqiqiy bo‘lishi kerak')
  if (!from && !to) {
    const year = today.slice(0, 4)
    const month = today.slice(0, 7)
    const monday = shiftDate(today, -((new Date(today).getUTCDay() + 6) % 7))
    if (period === 'today') from = to = today
    else if (period === 'yesterday') from = to = shiftDate(today, -1)
    else if (period === 'week') { from = monday; to = shiftDate(monday, 6) }
    else if (period === 'lastWeek') { from = shiftDate(monday, -7); to = shiftDate(monday, -1) }
    else if (period === 'month') { from = `${month}-01`; to = shiftDate(`${Number(month.slice(0, 4)) + (month.endsWith('-12') ? 1 : 0)}-${String(Number(month.slice(5)) % 12 + 1).padStart(2, '0')}-01`, -1) }
    else if (period === 'lastMonth') { to = shiftDate(`${month}-01`, -1); from = `${to.slice(0, 7)}-01` }
    else if (period === 'year') { from = `${year}-01-01`; to = `${year}-12-31` }
    else if (period === 'lastYear') { from = `${Number(year) - 1}-01-01`; to = `${Number(year) - 1}-12-31` }
    else if (period === 'custom') throw new ReportInputError('Boshlanish va tugash sanalarini kiriting')
    else if (period !== 'all') throw new ReportInputError('Noma’lum hisobot davri')
  }
  if (period === 'custom' && (!from || !to)) throw new ReportInputError('Ikkala sana ham talab qilinadi')
  if (from && to && from > to) throw new ReportInputError('Boshlanish sanasi tugash sanasidan keyin bo‘lishi mumkin emas')
  const requestedTo = to || today
  const effectiveTo = requestedTo > today ? today : requestedTo
  const future = Boolean(from && from > today)
  const startInstant = from ? new Date(`${from}T00:00:00+05:00`) : undefined
  const nextDay = new Date(`${shiftDate(effectiveTo, 1)}T00:00:00+05:00`)
  // Half-open range excludes tomorrow, and excludes not-yet-executed timestamps today.
  const endExclusive = nextDay > now ? new Date(now.getTime() + 1) : nextDay
  return { from, requestedTo, to: effectiveTo, today, future, partial: requestedTo > today, asOf: endExclusive > now ? now.toISOString() : new Date(endExclusive.getTime() - 1).toISOString(), startInstant, endExclusive }
}

export type ReportPeriod = ReturnType<typeof resolveReportPeriod>
