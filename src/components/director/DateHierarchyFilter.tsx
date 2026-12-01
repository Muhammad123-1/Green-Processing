'use client'

import React, { useMemo } from 'react'
import { Calendar, Clock, AlertCircle } from 'lucide-react'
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

  const years = useMemo(() => {
    const arr: number[] = []
    for (let y = minYear; y <= upperYear; y++) arr.push(y)
    return arr
  }, [minYear, upperYear])

  const months = useMemo(() => getYearMonths(value.year), [value.year])
  const weeks = useMemo(() => getMonthWeeks(value.year, value.month), [value.year, value.month])
  const currentWeekObj = useMemo(
    () => weeks.find((w) => w.weekNumber === value.weekNumber) || weeks[weeks.length - 1],
    [weeks, value.weekNumber]
  )

  const effective = useMemo(() => getDateHierarchyEffectiveRange(value, todayStr), [value, todayStr])

  const handleYearChange = (newYear: number) => {
    const sel = getDefaultSelectionForYear(newYear, todayStr)
    onChange({
      ...value,
      mode: 'hierarchy',
      year: sel.year,
      month: sel.month,
      weekNumber: sel.weekNumber,
      day: sel.day,
    })
  }

  const handleMonthChange = (newMonth: number) => {
    const sel = getDefaultSelectionForMonth(value.year, newMonth, todayStr)
    onChange({
      ...value,
      mode: 'hierarchy',
      month: sel.month,
      weekNumber: sel.weekNumber,
      day: sel.day,
    })
  }

  const handleWeekChange = (newWeek: number) => {
    const sel = getDefaultSelectionForWeek(value.year, value.month, newWeek, todayStr)
    onChange({
      ...value,
      mode: 'hierarchy',
      weekNumber: sel.weekNumber,
      day: sel.day,
    })
  }

  const handleDayChange = (newDay: string) => {
    onChange({
      ...value,
      mode: 'hierarchy',
      day: newDay,
    })
  }

  return (
    <div className={`rounded-2xl border border-slate-200 dark:border-dark-750 bg-white dark:bg-dark-900 ${compact ? 'p-2.5' : 'p-3.5'} space-y-2.5`}>
      <div className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5">
        {/* Mode switcher */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-dark-800 p-1 rounded-xl text-xs font-bold shrink-0 whitespace-nowrap">
          {allowAllOption && (
            <button
              type="button"
              onClick={() => onChange({ ...value, mode: 'all' })}
              className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                value.mode === 'all'
                  ? 'bg-white dark:bg-dark-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t('Barchasi', 'Все', 'All')}
            </button>
          )}
          <button
            type="button"
            onClick={() => onChange({ ...value, mode: 'hierarchy' })}
            className={`px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              value.mode === 'hierarchy'
                ? 'bg-white dark:bg-dark-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Calendar size={12} className="shrink-0" />
            <span>{t('Yil → Oy → Hafta → Kun', 'Год → Месяц → Неделя → День', 'Year → Month → Week → Day')}</span>
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...value, mode: 'custom' })}
            className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              value.mode === 'custom'
                ? 'bg-white dark:bg-dark-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t('Oraliq muddat', 'Диапазон дат', 'Custom range')}
          </button>
        </div>

        {/* Interlinked Year -> Month -> Week -> Day dropdowns */}
        {value.mode === 'hierarchy' && (
          <div className="flex flex-nowrap items-center gap-2 text-xs shrink-0">
            <label className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
              <span className="text-slate-500 font-semibold">{t('Yil:', 'Год:', 'Year:')}</span>
              <select
                aria-label={t('Yil', 'Год', 'Year')}
                value={value.year}
                onChange={(e) => handleYearChange(Number(e.target.value))}
                className="w-[88px] shrink-0 bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-2.5 py-1.5 font-bold text-slate-800 dark:text-slate-100"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y} {y > currentYear ? t('(kelajak)', '(будущее)', '(future)') : ''}
                  </option>
                ))}
              </select>
            </label>

            <span className="text-slate-300 dark:text-dark-600 shrink-0">→</span>

            <label className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
              <span className="text-slate-500 font-semibold">{t('Oy:', 'Месяц:', 'Month:')}</span>
              <select
                aria-label={t('Oy', 'Месяц', 'Month')}
                value={value.month}
                onChange={(e) => handleMonthChange(Number(e.target.value))}
                className="w-[118px] shrink-0 bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-2.5 py-1.5 font-bold text-slate-800 dark:text-slate-100"
              >
                {months.map((m) => (
                  <option key={m.month} value={m.month}>
                    {getMonthName(m.month, lang)}
                  </option>
                ))}
              </select>
            </label>

            <span className="text-slate-300 dark:text-dark-600 shrink-0">→</span>

            <label className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
              <span className="text-slate-500 font-semibold">{t('Hafta:', 'Неделя:', 'Week:')}</span>
              <select
                aria-label={t('Hafta', 'Неделя', 'Week')}
                value={value.weekNumber}
                onChange={(e) => handleWeekChange(Number(e.target.value))}
                className="w-[185px] shrink-0 bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-2.5 py-1.5 font-bold text-slate-800 dark:text-slate-100"
              >
                {weeks.map((w) => (
                  <option key={w.weekNumber} value={w.weekNumber}>
                    {lang === 'ru' ? w.labelRu : lang === 'en' ? w.labelEn : w.labelUz}
                  </option>
                ))}
              </select>
            </label>

            <span className="text-slate-300 dark:text-dark-600 shrink-0">→</span>

            <label className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
              <span className="text-slate-500 font-semibold">{t('Kun:', 'День:', 'Day:')}</span>
              <select
                aria-label={t('Kun', 'День', 'Day')}
                value={value.day}
                onChange={(e) => handleDayChange(e.target.value)}
                className="w-[138px] shrink-0 bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-2.5 py-1.5 font-bold text-slate-800 dark:text-slate-100"
              >
                {currentWeekObj.days.map((d) => {
                  const dayNum = Number(d.slice(8, 10))
                  const dayMonth = Number(d.slice(5, 7))
                  const isFutureDay = d > todayStr
                  const sunday = isSunday(d)
                  const mName = getMonthName(dayMonth, lang)
                  const dayText =
                    lang === 'ru'
                      ? `${dayNum} ${mName}`
                      : lang === 'en'
                        ? `${mName} ${dayNum}`
                        : `${dayNum}-${mName.toLowerCase()}`
                  return (
                    <option key={d} value={d}>
                      {dayText}
                      {sunday ? ` (${t('Yakshanba — dam', 'Вс — выходной', 'Sun — off')})` : ''}
                      {isFutureDay ? ` (${t('hali kelmagan', 'будущий день', 'future')})` : ''}
                    </option>
                  )
                })}
              </select>
            </label>
          </div>
        )}

        {/* Custom Range Inputs */}
        {value.mode === 'custom' && (
          <div className="flex flex-nowrap items-center gap-2 text-xs shrink-0">
            <label className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
              <span className="text-slate-500 font-semibold">{t('Dan:', 'От:', 'From:')}</span>
              <input
                type="date"
                aria-label={t('Boshlanish sanasi', 'Дата начала', 'Start date')}
                value={value.customFrom}
                onChange={(e) => onChange({ ...value, customFrom: e.target.value })}
                className="w-[140px] shrink-0 bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-2.5 py-1.5 font-mono font-bold text-slate-800 dark:text-slate-100"
              />
            </label>
            <label className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
              <span className="text-slate-500 font-semibold">{t('Gacha:', 'До:', 'To:')}</span>
              <input
                type="date"
                aria-label={t('Tugash sanasi', 'Дата окончания', 'End date')}
                value={value.customTo}
                onChange={(e) => onChange({ ...value, customTo: e.target.value })}
                className="w-[140px] shrink-0 bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-2.5 py-1.5 font-mono font-bold text-slate-800 dark:text-slate-100"
              />
            </label>
          </div>
        )}
      </div>

      {/* Explicit scope badge */}
      <div className="min-h-[24px] flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1 border-t border-slate-100 dark:border-dark-800">
        <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
          <Clock size={12} className="text-indigo-500" />
          <span>{lang === 'ru' ? effective.labelRu : lang === 'en' ? effective.labelEn : effective.labelUz}</span>
        </div>
        {effective.isFuture && (
          <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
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
