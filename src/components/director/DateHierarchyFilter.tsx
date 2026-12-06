'use client'

import React, { useMemo } from 'react'
import { Calendar, CalendarRange, ChevronLeft, ChevronRight, Clock, AlertCircle } from 'lucide-react'
import {
  getDefaultSelectionForMonth,
  getDefaultSelectionForWeek,
  getDefaultSelectionForYear,
  getMonthName,
  getMonthWeeks,
  getYearMonths,
  isSunday,
} from '@/lib/calendarWeeks'
import { tashkentDate } from '@/lib/reportPeriod'

export interface DateHierarchyFilterValue {
  mode: 'hierarchy' | 'custom' | 'all'
  year: number
  month: number // 1..12
  weekNumber: number // 1..5
  day: string // YYYY-MM-DD
  customFrom: string
  customTo: string
}

interface Props {
  value: DateHierarchyFilterValue
  onChange: (next: DateHierarchyFilterValue) => void
  lang?: string
  allowAllOption?: boolean
  minYear?: number
  maxYear?: number
  compact?: boolean
}

export function createInitialDateHierarchyValue(todayStr = tashkentDate()): DateHierarchyFilterValue {
  const year = Number(todayStr.slice(0, 4))
  const sel = getDefaultSelectionForYear(year, todayStr)
  return {
    mode: 'hierarchy',
    year: sel.year,
    month: sel.month,
    weekNumber: sel.weekNumber,
    day: sel.day,
    customFrom: todayStr.slice(0, 7) + '-01',
    customTo: todayStr,
  }
}

export function getDateHierarchyEffectiveRange(
  val: DateHierarchyFilterValue,
  todayStr = tashkentDate()
): { from: string; to: string; isFuture: boolean; scopeType: 'day' | 'custom' | 'all'; labelUz: string; labelRu: string; labelEn: string } {
  if (val.mode === 'all') {
    return {
      from: '',
      to: '',
      isFuture: false,
      scopeType: 'all',
      labelUz: 'Barcha mavjud davr',
      labelRu: 'Весь период',
      labelEn: 'All time',
    }
  }
  if (val.mode === 'custom') {
    const from = val.customFrom || ''
    const to = val.customTo || ''
    const isFuture = Boolean(from && from > todayStr)
    return {
      from,
      to,
      isFuture,
      scopeType: 'custom',
      labelUz: `Tanlangan oraliq: ${from || '—'} — ${to || '—'}`,
      labelRu: `Выбранный период: ${from || '—'} — ${to || '—'}`,
      labelEn: `Selected range: ${from || '—'} — ${to || '—'}`,
    }
  }
  const day = val.day || todayStr
  const [y, m, d] = day.split('-')
  const formatted = `${d}.${m}.${y}`
  return {
    from: day,
    to: day,
    isFuture: day > todayStr,
    scopeType: 'day',
    labelUz: `Tanlangan kun: ${formatted} (kun yakuni holati)`,
    labelRu: `Выбранный день: ${formatted} (состояние на конец дня)`,
    labelEn: `Selected day: ${formatted} (end of day)`,
  }
}

const WEEKDAYS: Record<string, string[]> = {
  uz: ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'],
  ru: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
  en: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
}

function shiftDate(ymd: string, days: number): string {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Year / month / week / day selection that contains a given date. */
function selectionForDate(date: string) {
  const year = Number(date.slice(0, 4))
  const month = Number(date.slice(5, 7))
  const weeks = getMonthWeeks(year, month)
  const week = weeks.find((w) => w.days.includes(date)) || weeks[weeks.length - 1]
  return { year, month, weekNumber: week.weekNumber, day: date }
}

const chip = (active: boolean, dim = false) =>
  `shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
    active
      ? 'bg-indigo-600 text-white shadow-sm'
      : `bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-dark-800 dark:text-slate-300 dark:hover:bg-dark-700 ${dim ? 'opacity-60' : ''}`
  }`

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-9 shrink-0 text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</span>
      {children}
    </div>
  )
}

export default function DateHierarchyFilter({
  value,
  onChange,
  lang = 'uz',
  allowAllOption = false,
  minYear = 2024,
  maxYear,
  compact = false,
}: Props) {
  const todayStr = tashkentDate()
  const currentYear = Number(todayStr.slice(0, 4))
  const upperYear = maxYear ?? currentYear + 1

  const t = (uz: string, ru: string, en: string) => (lang === 'ru' ? ru : lang === 'en' ? en : uz)
  const weekdays = WEEKDAYS[lang] || WEEKDAYS.uz

  const months = useMemo(() => getYearMonths(value.year), [value.year])
  const weeks = useMemo(() => getMonthWeeks(value.year, value.month), [value.year, value.month])
  const currentWeekObj = useMemo(
    () => weeks.find((w) => w.weekNumber === value.weekNumber) || weeks[weeks.length - 1],
    [weeks, value.weekNumber]
  )
  const effective = useMemo(() => getDateHierarchyEffectiveRange(value, todayStr), [value, todayStr])

  const handleYearChange = (newYear: number) => {
    const sel = getDefaultSelectionForYear(newYear, todayStr)
    onChange({ ...value, mode: 'hierarchy', year: sel.year, month: sel.month, weekNumber: sel.weekNumber, day: sel.day })
  }
  const handleMonthChange = (newMonth: number) => {
    const sel = getDefaultSelectionForMonth(value.year, newMonth, todayStr)
    onChange({ ...value, mode: 'hierarchy', month: sel.month, weekNumber: sel.weekNumber, day: sel.day })
  }
  const handleWeekChange = (newWeek: number) => {
    const sel = getDefaultSelectionForWeek(value.year, value.month, newWeek, todayStr)
    onChange({ ...value, mode: 'hierarchy', weekNumber: sel.weekNumber, day: sel.day })
  }
  const handleDayChange = (newDay: string) => onChange({ ...value, mode: 'hierarchy', day: newDay })

  // quick ranges
  const presets = [
    { id: 'today', label: t('Bugun', 'Сегодня', 'Today'), run: () => onChange({ ...value, mode: 'hierarchy', ...selectionForDate(todayStr) }), isActive: effective.scopeType === 'day' && value.mode === 'hierarchy' && value.day === todayStr },
    {
      id: 'yesterday',
      label: t('Kecha', 'Вчера', 'Yesterday'),
      run: () => onChange({ ...value, mode: 'hierarchy', ...selectionForDate(shiftDate(todayStr, -1)) }),
      isActive: value.mode === 'hierarchy' && value.day === shiftDate(todayStr, -1),
    },
    ...[
      { id: 'd7', label: t('7 kun', '7 дней', '7 days'), from: shiftDate(todayStr, -6) },
      { id: 'd30', label: t('30 kun', '30 дней', '30 days'), from: shiftDate(todayStr, -29) },
      { id: 'month', label: t('Shu oy', 'Этот месяц', 'This month'), from: `${todayStr.slice(0, 7)}-01` },
      { id: 'year', label: t('Shu yil', 'Этот год', 'This year'), from: `${todayStr.slice(0, 4)}-01-01` },
    ].map((p) => ({
      id: p.id,
      label: p.label,
      run: () => onChange({ ...value, mode: 'custom', customFrom: p.from, customTo: todayStr }),
      isActive: value.mode === 'custom' && value.customFrom === p.from && value.customTo === todayStr,
    })),
  ]

  const modeBtn = (active: boolean) =>
    `flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
      active ? 'bg-white text-indigo-600 shadow-sm dark:bg-dark-900 dark:text-indigo-400' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
    }`

  const dateField = (label: string, aria: string, val: string, set: (v: string) => void) => (
    <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 transition focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 dark:border-dark-700 dark:bg-dark-800">
      <Calendar size={14} className="shrink-0 text-indigo-500" />
      <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</span>
      <input
        type="date"
        aria-label={aria}
        value={val}
        onChange={(e) => set(e.target.value)}
        className="bg-transparent font-mono text-sm font-bold text-slate-800 outline-none dark:text-slate-100"
      />
    </label>
  )

  const badRange = value.mode === 'custom' && value.customFrom && value.customTo && value.customFrom > value.customTo

  return (
    <div className={`space-y-3 rounded-2xl border border-slate-200 bg-white dark:border-dark-750 dark:bg-dark-900 ${compact ? 'p-3' : 'p-4'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Mode switcher */}
        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-dark-800">
          {allowAllOption && (
            <button type="button" onClick={() => onChange({ ...value, mode: 'all' })} className={modeBtn(value.mode === 'all')}>
              {t('Barchasi', 'Все', 'All')}
            </button>
          )}
          <button type="button" onClick={() => onChange({ ...value, mode: 'hierarchy' })} className={modeBtn(value.mode === 'hierarchy')}>
            <Calendar size={13} className="shrink-0" />
            {t('Kun bo‘yicha', 'По дням', 'By day')}
          </button>
          <button type="button" onClick={() => onChange({ ...value, mode: 'custom' })} className={modeBtn(value.mode === 'custom')}>
            <CalendarRange size={13} className="shrink-0" />
            {t('Oraliq muddat', 'Диапазон дат', 'Custom range')}
          </button>
        </div>

        {/* Quick ranges */}
        <div className="flex flex-wrap items-center gap-1.5">
          {presets.map((p) => (
            <button key={p.id} type="button" onClick={p.run} className={chip(p.isActive)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {value.mode === 'hierarchy' && (
        <div className="space-y-2.5 border-t border-slate-100 pt-3 dark:border-dark-800">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
            <Group label={t('Yil', 'Год', 'Year')}>
              <div className="flex items-center rounded-lg bg-slate-100 dark:bg-dark-800">
                <button
                  type="button"
                  aria-label={t('Oldingi yil', 'Предыдущий год', 'Previous year')}
                  disabled={value.year <= minYear}
                  onClick={() => handleYearChange(value.year - 1)}
                  className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-30 dark:hover:bg-dark-700"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="min-w-[44px] text-center text-sm font-bold tabular-nums text-slate-800 dark:text-slate-100">{value.year}</span>
                <button
                  type="button"
                  aria-label={t('Keyingi yil', 'Следующий год', 'Next year')}
                  disabled={value.year >= upperYear}
                  onClick={() => handleYearChange(value.year + 1)}
                  className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-30 dark:hover:bg-dark-700"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </Group>
            <Group label={t('Oy', 'Месяц', 'Month')}>
              {months.map((m) => (
                <button
                  key={m.month}
                  type="button"
                  title={getMonthName(m.month, lang)}
                  onClick={() => handleMonthChange(m.month)}
                  className={chip(value.month === m.month, `${value.year}-${String(m.month).padStart(2, '0')}` > todayStr.slice(0, 7))}
                >
                  {getMonthName(m.month, lang).slice(0, 3)}
                </button>
              ))}
            </Group>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
            <Group label={t('Hafta', 'Неделя', 'Week')}>
              {weeks.map((w) => (
                <button
                  key={w.weekNumber}
                  type="button"
                  title={lang === 'ru' ? w.labelRu : lang === 'en' ? w.labelEn : w.labelUz}
                  onClick={() => handleWeekChange(w.weekNumber)}
                  className={chip(value.weekNumber === w.weekNumber, w.from > todayStr)}
                >
                  {w.weekNumber}-{t('hafta', 'нед.', 'wk')}
                  {w.shortLabel ? <span className="ml-1 font-normal opacity-70">{w.shortLabel}</span> : null}
                </button>
              ))}
            </Group>
            <Group label={t('Kun', 'День', 'Day')}>
              {currentWeekObj.days.map((d) => {
                const sunday = isSunday(d)
                const wd = weekdays[new Date(`${d}T12:00:00Z`).getUTCDay()]
                const active = value.day === d
                return (
                  <button
                    key={d}
                    type="button"
                    title={sunday ? t('Yakshanba — dam', 'Воскресенье — выходной', 'Sunday — off') : d > todayStr ? t('hali kelmagan', 'будущий день', 'future') : undefined}
                    onClick={() => handleDayChange(d)}
                    className={`flex min-w-[40px] shrink-0 cursor-pointer flex-col items-center rounded-lg px-2 py-1 leading-tight transition-colors ${
                      active
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : `bg-slate-100 hover:bg-slate-200 dark:bg-dark-800 dark:hover:bg-dark-700 ${sunday ? 'text-red-500' : 'text-slate-600 dark:text-slate-300'} ${d > todayStr ? 'opacity-60' : ''}`
                    }`}
                  >
                    <span className="text-[10px] font-semibold uppercase opacity-80">{wd}</span>
                    <span className="text-sm font-bold tabular-nums">{Number(d.slice(8, 10))}</span>
                  </button>
                )
              })}
            </Group>
          </div>
        </div>
      )}

      {value.mode === 'custom' && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-dark-800">
          {dateField(t('Dan', 'От', 'From'), t('Boshlanish sanasi', 'Дата начала', 'Start date'), value.customFrom, (v) => onChange({ ...value, customFrom: v }))}
          <span className="text-slate-300 dark:text-dark-600">→</span>
          {dateField(t('Gacha', 'До', 'To'), t('Tugash sanasi', 'Дата окончания', 'End date'), value.customTo, (v) => onChange({ ...value, customTo: v }))}
          {badRange && (
            <span className="flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
              <AlertCircle size={12} />
              {t('Boshlanish sanasi tugash sanasidan keyin', 'Дата начала позже даты окончания', 'Start date is after the end date')}
            </span>
          )}
        </div>
      )}

      {/* Explicit scope badge */}
      <div className="flex min-h-[24px] flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] dark:border-dark-800">
        <div className="flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
          <Clock size={12} className="text-indigo-500" />
          <span>{lang === 'ru' ? effective.labelRu : lang === 'en' ? effective.labelEn : effective.labelUz}</span>
        </div>
        {effective.isFuture && (
          <span className="flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
            <AlertCircle size={12} />
            {t(
              'Kelajakdagi sana tanlandi — haqiqiy operatsiyalar hali bajarilmagan.',
              'Выбрана будущая дата — фактических операций еще нет.',
              'Future date selected — no actual operations have occurred yet.'
            )}
          </span>
        )}
      </div>
    </div>
  )
}
