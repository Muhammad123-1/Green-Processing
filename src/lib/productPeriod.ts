/**
 * Periods of the director's product window: today, a week of a month, a month, a year (its 12 months),
 * a span of years. Pure date helpers (YYYY-MM-DD strings, Tashkent calendar) and the way period rows
 * are added up. Unknown values stay null; they are never shown as 0.
 */

export type PeriodKind = 'today' | 'week' | 'month' | 'year' | 'years'

export interface DateRange {
  from: string
  to: string
}

export interface PeriodSelection {
  week: { year: number; month: number; week: number }
  month: { year: number; month: number }
  year: { year: number }
  years: { from: number; to: number }
}

const pad = (n: number) => String(n).padStart(2, '0')
export const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()

export const MONTHS_UZ = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr']
export const MONTHS_RU = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь']
export const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/**
 * Weeks of a month: Monday–Sunday calendar weeks cut at the month's edges, so December 2026
 * (1st is a Tuesday) has five: 1–6, 7–13, 14–20, 21–27, 28–31.
 */
export function weeksOfMonth(year: number, month: number): Array<DateRange & { week: number }> {
  const last = daysInMonth(year, month)
  const weeks: Array<DateRange & { week: number }> = []
  let start = 1
  while (start <= last) {
    const weekday = (new Date(Date.UTC(year, month - 1, start)).getUTCDay() + 6) % 7 // Monday = 0
    const end = Math.min(last, start + (6 - weekday))
    weeks.push({ week: weeks.length + 1, from: ymd(year, month, start), to: ymd(year, month, end) })
    start = end + 1
  }
  return weeks
}

/** the week of its month a date falls in */
export function weekOfDate(date: string): { year: number; month: number; week: number } {
  const year = Number(date.slice(0, 4))
  const month = Number(date.slice(5, 7))
  const w = weeksOfMonth(year, month).find((x) => date >= x.from && date <= x.to)
  return { year, month, week: w?.week ?? 1 }
}

export const monthRange = (year: number, month: number): DateRange => ({ from: ymd(year, month, 1), to: ymd(year, month, daysInMonth(year, month)) })
export const yearRange = (year: number): DateRange => ({ from: `${year}-01-01`, to: `${year}-12-31` })

export function defaultSelection(today: string): PeriodSelection {
  const year = Number(today.slice(0, 4))
  const month = Number(today.slice(5, 7))
  return { week: weekOfDate(today), month: { year, month }, year: { year }, years: { from: year - 2, to: year } }
}

/** the date ranges a selection asks for: one range, or the 12 months of a year, or each year of a span */
export function rangesFor(kind: PeriodKind, sel: PeriodSelection, today: string): Array<DateRange & { label: string }> {
  if (kind === 'today') return [{ label: today, from: today, to: today }]
  if (kind === 'week') {
    const w = weeksOfMonth(sel.week.year, sel.week.month).find((x) => x.week === sel.week.week) || weeksOfMonth(sel.week.year, sel.week.month)[0]
    return [{ label: `${sel.week.year}-${pad(sel.week.month)} · ${w.week}`, from: w.from, to: w.to }]
  }
  if (kind === 'month') return [{ label: `${sel.month.year}-${pad(sel.month.month)}`, ...monthRange(sel.month.year, sel.month.month) }]
  if (kind === 'year') return Array.from({ length: 12 }, (_, i) => ({ label: `${sel.year.year}-${pad(i + 1)}`, ...monthRange(sel.year.year, i + 1) }))
  const lo = Math.min(sel.years.from, sel.years.to)
  const hi = Math.max(sel.years.from, sel.years.to)
  return Array.from({ length: hi - lo + 1 }, (_, i) => ({ label: String(lo + i), ...yearRange(lo + i) }))
}

/**
 * The shop's finished products (the brak groups of the production report) and the raw materials each is
 * made of. Cabbage and carrot go into one coleslaw and lollo rosso, rucola and spinach into one salad mix,
 * so their output and brak are those of the shared product; iceberg makes two products (cut and leaf).
 */
export const FINISHED_GROUPS: { id: string; raw: string[]; uz: string; ru: string; en: string }[] = [
  { id: 'iceberg', raw: ['Салат Айсберг'], uz: 'Kesilgan aysberg', ru: 'Айсберг нарезанный', en: 'Cut iceberg' },
  { id: 'leaf', raw: ['Салат Айсберг'], uz: 'Aysberg (listovoy)', ru: 'Айсберг (листовой)', en: 'Leaf iceberg' },
  { id: 'tomato', raw: ['Томат'], uz: 'Butun tomat', ru: 'Томаты целые', en: 'Whole tomatoes' },
  { id: 'onion', raw: ['лук салатный белый'], uz: 'Kesilgan piyoz', ru: 'Лук нарезанный', en: 'Cut onion' },
  { id: 'koul', raw: ['Капуста белокачанная', 'Морковь'], uz: 'Koul Slou (karam + sabzi)', ru: 'Коул Слоу (капуста + морковь)', en: 'Coleslaw (cabbage + carrot)' },
  { id: 'lemon', raw: ['Лимон'], uz: 'Limon', ru: 'Лимон', en: 'Lemon' },
  { id: 'cucumber', raw: ['Огурцы свежие'], uz: 'Bodring', ru: 'Огурцы', en: 'Cucumber' },
  { id: 'mix', raw: ['Lollo Rosso', 'Руккола', 'Шпинат'], uz: 'Miks salat (lollo rosso + rukola + shpinat)', ru: 'Микс салат (лолло россо + руккола + шпинат)', en: 'Salad mix (lollo rosso + rucola + spinach)' },
  { id: 'celery', raw: ['Сельдерей'], uz: 'Selderey', ru: 'Сельдерей', en: 'Celery' },
  { id: 'mint', raw: ['Мята'], uz: 'Yalpiz', ru: 'Мята', en: 'Mint' },
]

/** one finished product of the raw material in the period */
export interface FinishedFigure {
  id: string
  /** finished product made, every production day */
  outputKg: number
  /** brak measured on the days both the raw used and the finished product are recorded */
  brakRawKg: number
  brakKg: number
  brakPercent: number | null
  /** made of several raw materials together (coleslaw, salad mix) */
  shared: boolean
}

export interface PeriodFigures {
  label: string
  from: string
  to: string
  /** stock at the start of the first day */
  startStock: number | null
  /** the range begins before the records: startStock is the stock on the first recorded day, this day */
  startStockDate?: string
  inflow: number | null
  /** issued to the shop (production) */
  outflow: number | null
  /** issued to the kitchen */
  kitchen: number | null
  produced: number | null
  /** raw weight the brak was measured on, and the brak itself */
  brakRawKg: number | null
  brakKg: number | null
  brakPercent: number | null
  endStock: number | null
  /** the finished products made of this raw material (produced and brak above are their sums) */
  finished?: FinishedFigure[]
  /** the range lies after today: nothing has happened yet */
  future?: boolean
  /** the product's issues are not recorded anywhere (gloves, hygiene, …): issued and stock are unknown */
  issuesNotRecorded?: boolean
  /** receipts of the range recorded without a quantity (their days) */
  inflowUnknownDates?: string[]
}

/** finished products of several periods added up */
export function mergeFinished(lists: (FinishedFigure[] | undefined)[]): FinishedFigure[] {
  const by = new Map<string, FinishedFigure>()
  for (const list of lists) for (const f of list || []) {
    const cur = by.get(f.id)
    if (!cur) { by.set(f.id, { ...f }); continue }
    cur.outputKg = Math.round((cur.outputKg + f.outputKg) * 100) / 100
    cur.brakRawKg = Math.round((cur.brakRawKg + f.brakRawKg) * 100) / 100
    cur.brakKg = Math.round((cur.brakKg + f.brakKg) * 100) / 100
    cur.brakPercent = brakPercentOf(cur.brakKg, cur.brakRawKg)
  }
  const order = new Map(FINISHED_GROUPS.map((g, i) => [g.id, i]))
  return [...by.values()].sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99))
}

const add = (a: number | null, b: number | null) => (a === null || b === null ? null : Math.round((a + b) * 100) / 100)

export const brakPercentOf = (brakKg: number | null, rawKg: number | null) =>
  brakKg === null || rawKg === null || rawKg <= 0 ? null : Math.round((brakKg / rawKg) * 1000) / 10

/** one row for several consecutive periods: start of the first, end of the last, the rest added up */
export function totalOf(rows: PeriodFigures[], label: string): PeriodFigures | null {
  // a period before the product was first received or issued is unknown as a whole; the total starts after it
  const real = rows.filter((r) => !r.future && (Boolean(r.inflowUnknownDates?.length) || !(r.startStock === null && r.inflow === null && r.outflow === null && r.endStock === null && r.produced === null)))
  if (!real.length) return null
  const sum = (k: 'inflow' | 'outflow' | 'kitchen' | 'produced' | 'brakRawKg' | 'brakKg') => real.reduce<number | null>((n, r) => add(n, r[k]), 0)
  const brakKg = sum('brakKg')
  const brakRawKg = sum('brakRawKg')
  return {
    label,
    from: real[0].from,
    to: real[real.length - 1].to,
    startStock: real[0].startStock,
    ...(real[0].startStockDate ? { startStockDate: real[0].startStockDate } : {}),
    inflow: sum('inflow'),
    outflow: sum('outflow'),
    kitchen: sum('kitchen'),
    produced: sum('produced'),
    brakRawKg,
    brakKg,
    brakPercent: brakPercentOf(brakKg, brakRawKg),
    endStock: real[real.length - 1].endStock,
    finished: mergeFinished(real.map((r) => r.finished)),
    ...(real.some((r) => r.issuesNotRecorded) ? { issuesNotRecorded: true } : {}),
    ...(real.some((r) => r.inflowUnknownDates?.length) ? { inflowUnknownDates: real.flatMap((r) => r.inflowUnknownDates || []) } : {}),
  }
}
