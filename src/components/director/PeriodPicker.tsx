'use client'

/**
 * The director's period chooser: Bugun · Hafta · Oy · Yil · Yillar, no free dates.
 *   Hafta  — hover: year ‹ › and the months; a month opens its weeks beside it
 *   Oy     — hover: year ‹ › and the 12 months
 *   Yil    — hover: the years (a year is shown as its 12 months)
 *   Yillar — hover: from – to
 * Clicking a button itself opens what was chosen under it last time (kept per page in localStorage).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import {
  MONTHS_EN,
  MONTHS_RU,
  MONTHS_UZ,
  defaultSelection,
  rangesFor,
  weeksOfMonth,
  type PeriodKind,
  type PeriodSelection,
} from '@/lib/productPeriod'

type Lang = 'uz' | 'ru' | 'en'
const tr = (lang: Lang) => (uz: string, ru: string, en: string) => (lang === 'ru' ? ru : lang === 'en' ? en : uz)

/** the chosen period of a page; `initialKind` is where it opens, the rest is remembered under `storageKey` */
export function usePeriodSelection(storageKey: string, today: string, initialKind: PeriodKind = 'today') {
  const [kind, setKind] = useState<PeriodKind>(initialKind)
  const [sel, setSel] = useState<PeriodSelection>(() => defaultSelection(today))
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null')
      if (saved && typeof saved === 'object') setSel({ ...defaultSelection(today), ...saved })
    } catch {}
  }, [storageKey, today])
  const choose = (k: PeriodKind, patch?: Partial<PeriodSelection>) => {
    const next = { ...sel, ...(patch || {}) }
    setSel(next)
    setKind(k)
    try {
      const { week, month, year, years } = next
      localStorage.setItem(storageKey, JSON.stringify({ week, month, year, years }))
    } catch {}
  }
  const ranges = useMemo(() => rangesFor(kind, sel, today), [kind, sel, today])
  /** the whole chosen period as one range */
  const span = useMemo(() => ({ from: ranges[0].from, to: ranges[ranges.length - 1].to }), [ranges])
  return { kind, sel, choose, ranges, span }
}

const dm = (d: string) => `${Number(d.slice(8, 10))}.${d.slice(5, 7)}`

export function periodTitle(kind: PeriodKind, sel: PeriodSelection, today: string, lang: Lang) {
  const L = tr(lang)
  const MONTHS = lang === 'ru' ? MONTHS_RU : lang === 'en' ? MONTHS_EN : MONTHS_UZ
  if (kind === 'today') return `${L('Bugun', 'Сегодня', 'Today')} · ${dm(today)}.${today.slice(0, 4)}`
  if (kind === 'week') {
    const w = weeksOfMonth(sel.week.year, sel.week.month).find((x) => x.week === sel.week.week)
    return `${MONTHS[sel.week.month - 1]} ${sel.week.year} · ${sel.week.week}-${L('hafta', 'неделя', 'week')}${w ? ` (${dm(w.from)}–${dm(w.to)})` : ''}`
  }
  if (kind === 'month') return `${MONTHS[sel.month.month - 1]} ${sel.month.year}`
  if (kind === 'year') return `${sel.year.year} ${L('yil', 'год', '')}`.trim()
  return `${Math.min(sel.years.from, sel.years.to)} – ${Math.max(sel.years.from, sel.years.to)}`
}

export default function PeriodPicker({
  kind,
  sel,
  onChoose,
  today,
  firstYear,
  lang,
  maxDate,
  kinds,
}: {
  kind: PeriodKind
  sel: PeriodSelection
  onChoose: (kind: PeriodKind, patch?: Partial<PeriodSelection>) => void
  today: string
  firstYear: number
  lang: Lang
  /** the last day that can be chosen (default today; plans may look ahead) */
  maxDate?: string
  /** the periods offered (default all five) */
  kinds?: PeriodKind[]
}) {
  const allow = (k: PeriodKind) => !kinds || kinds.includes(k)
  const L = tr(lang)
  const MONTHS = lang === 'ru' ? MONTHS_RU : lang === 'en' ? MONTHS_EN : MONTHS_UZ
  const last = maxDate && maxDate > today ? maxDate : today
  const lastYear = Number(last.slice(0, 4))
  const years = useMemo(() => Array.from({ length: Math.max(1, lastYear - firstYear + 1) }, (_, i) => lastYear - i), [lastYear, firstYear])

  const [menu, setMenu] = useState<PeriodKind | null>(null)
  const [menuYear, setMenuYear] = useState(Number(today.slice(0, 4)))
  const [weekMonth, setWeekMonth] = useState<number | null>(null)
  const [spanFrom, setSpanFrom] = useState(sel.years.from)
  const [spanTo, setSpanTo] = useState(sel.years.to)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current) }, [])

  const choose = (k: PeriodKind, patch?: Partial<PeriodSelection>) => {
    setMenu(null)
    setWeekMonth(null)
    onChoose(k, patch)
  }
  const openMenu = (k: PeriodKind) => {
    if (closeTimer.current) clearTimeout(closeTimer.current)
    if (menu !== k) {
      setMenuYear(k === 'week' ? sel.week.year : k === 'month' ? sel.month.year : Number(today.slice(0, 4)))
      setWeekMonth(null)
      if (k === 'years') {
        setSpanFrom(sel.years.from)
        setSpanTo(sel.years.to)
      }
    }
    setMenu(k)
  }
  const leaveMenu = () => {
    closeTimer.current = setTimeout(() => {
      setMenu(null)
      setWeekMonth(null)
    }, 220)
  }

  const btn = (active: boolean) =>
    `flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-bold transition ${
      active ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-400 dark:border-dark-700 dark:bg-dark-850 dark:text-slate-200'
    }`
  const panel = 'absolute left-0 top-full z-30 mt-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-dark-700 dark:bg-dark-900'
  const item = (active: boolean) =>
    `flex w-full items-center justify-between gap-3 whitespace-nowrap rounded-lg px-3 py-1.5 text-left text-sm ${
      active ? 'bg-emerald-50 font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-dark-800'
    }`
  const YearNav = () => (
    <div className="mb-1 flex items-center justify-between px-1 pb-1 text-sm font-bold text-slate-700 dark:text-slate-200">
      <button type="button" disabled={menuYear <= firstYear} onClick={() => { setMenuYear((y) => y - 1); setWeekMonth(null) }} className="rounded-lg p-1 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-dark-800">
        <ChevronLeft size={16} />
      </button>
      {menuYear}
      <button type="button" disabled={menuYear >= lastYear} onClick={() => { setMenuYear((y) => y + 1); setWeekMonth(null) }} className="rounded-lg p-1 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-dark-800">
        <ChevronRight size={16} />
      </button>
    </div>
  )
  const monthAvailable = (m: number) => `${menuYear}-${String(m).padStart(2, '0')}` <= last.slice(0, 7)

  return (
    <div className="flex flex-wrap items-center gap-2">
      {allow('today') && (
        <button type="button" className={btn(kind === 'today')} onClick={() => choose('today')}>
          {L('Bugun', 'Сегодня', 'Today')}
        </button>
      )}

      {allow('week') && (
      <>
      {/* Week: month → its weeks */}
      <div className="relative" onMouseEnter={() => openMenu('week')} onMouseLeave={leaveMenu}>
        <button type="button" className={btn(kind === 'week')} onClick={() => choose('week')}>
          {L('Hafta', 'Неделя', 'Week')} <ChevronDown size={14} />
        </button>
        {menu === 'week' && (
          <div className={`${panel} flex`}>
            <div className="w-44">
              <YearNav />
              {MONTHS.map((name, i) =>
                monthAvailable(i + 1) ? (
                  <button key={name} type="button" className={item(weekMonth === i + 1 || (kind === 'week' && sel.week.year === menuYear && sel.week.month === i + 1 && weekMonth === null))} onMouseEnter={() => setWeekMonth(i + 1)} onClick={() => setWeekMonth(i + 1)}>
                    {name} <ChevronRight size={14} className="text-slate-400" />
                  </button>
                ) : null,
              )}
            </div>
            {weekMonth !== null && (
              <div className="ml-2 w-48 border-l border-slate-100 pl-2 dark:border-dark-800">
                <div className="px-3 pb-1 pt-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">{MONTHS[weekMonth - 1]}</div>
                {weeksOfMonth(menuYear, weekMonth)
                  .filter((w) => w.from <= last)
                  .map((w) => (
                    <button
                      key={w.week}
                      type="button"
                      className={item(kind === 'week' && sel.week.year === menuYear && sel.week.month === weekMonth && sel.week.week === w.week)}
                      onClick={() => choose('week', { week: { year: menuYear, month: weekMonth, week: w.week } })}
                    >
                      {w.week}-{L('hafta', 'неделя', 'week')}
                      <span className="text-xs text-slate-400">{dm(w.from)}–{dm(w.to)}</span>
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}
      </div>
      </>
      )}

      {allow('month') && (
      <>
      {/* Month: one of the year's 12 */}
      <div className="relative" onMouseEnter={() => openMenu('month')} onMouseLeave={leaveMenu}>
        <button type="button" className={btn(kind === 'month')} onClick={() => choose('month')}>
          {L('Oy', 'Месяц', 'Month')} <ChevronDown size={14} />
        </button>
        {menu === 'month' && (
          <div className={`${panel} w-64`}>
            <YearNav />
            <div className="grid grid-cols-2 gap-1">
              {MONTHS.map((name, i) => (
                <button
                  key={name}
                  type="button"
                  disabled={!monthAvailable(i + 1)}
                  className={`${item(kind === 'month' && sel.month.year === menuYear && sel.month.month === i + 1)} disabled:opacity-30`}
                  onClick={() => choose('month', { month: { year: menuYear, month: i + 1 } })}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      </>
      )}

      {allow('year') && (
      <>
      {/* Year: its 12 months */}
      <div className="relative" onMouseEnter={() => openMenu('year')} onMouseLeave={leaveMenu}>
        <button type="button" className={btn(kind === 'year')} onClick={() => choose('year')}>
          {L('Yil', 'Год', 'Year')} <ChevronDown size={14} />
        </button>
        {menu === 'year' && (
          <div className={`${panel} w-36`}>
            {years.map((y) => (
              <button key={y} type="button" className={item(kind === 'year' && sel.year.year === y)} onClick={() => choose('year', { year: { year: y } })}>
                {y}
              </button>
            ))}
          </div>
        )}
      </div>
      </>
      )}

      {allow('years') && (
      <>
      {/* Years: from – to */}
      <div className="relative" onMouseEnter={() => openMenu('years')} onMouseLeave={leaveMenu}>
        <button type="button" className={btn(kind === 'years')} onClick={() => choose('years')}>
          {L('Yillar', 'Годы', 'Years')} <ChevronDown size={14} />
        </button>
        {menu === 'years' && (
          <div className={`${panel} w-60 space-y-2 p-3`}>
            <div className="flex items-center gap-2">
              <select value={spanFrom} onChange={(e) => setSpanFrom(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-dark-700 dark:bg-dark-800">
                {[...years].reverse().map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              <span className="text-slate-400">—</span>
              <select value={spanTo} onChange={(e) => setSpanTo(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-dark-700 dark:bg-dark-800">
                {[...years].reverse().filter((y) => y >= spanFrom).map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <button
              type="button"
              onClick={() => choose('years', { years: { from: spanFrom, to: Math.max(spanFrom, spanTo) } })}
              className="w-full rounded-lg bg-emerald-600 py-1.5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              {L("Ko'rsatish", 'Показать', 'Show')}
            </button>
          </div>
        )}
      </div>
      </>
      )}
    </div>
  )
}
