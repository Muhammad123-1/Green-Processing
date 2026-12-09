'use client'

/**
 * One product, one period: stock at the start, what came in, what went to the shop, what was produced,
 * brak and what is left. Periods: today, a week of a month, a month, a year (its 12 months) and a span of
 * years. It opens on today; every other period opens on what was chosen for it last time.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, ChevronLeft, ChevronRight, Loader2, X } from 'lucide-react'
import { getLocalizedName } from '@/lib/productTaxonomy'
import {
  MONTHS_EN,
  MONTHS_RU,
  MONTHS_UZ,
  FINISHED_GROUPS,
  defaultSelection,
  rangesFor,
  totalOf,
  weeksOfMonth,
  type PeriodFigures,
  type PeriodKind,
  type PeriodSelection,
} from '@/lib/productPeriod'

const STORE_KEY = 'gp.director.productPeriod'

export interface MatrixProduct {
  id: number
  name: string
  unit: string
  canonicalId: string
  tier: 'MAIN' | 'SECONDARY'
}

function loadSelection(today: string): PeriodSelection {
  const base = defaultSelection(today)
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null')
    if (saved && typeof saved === 'object') return { ...base, ...saved }
  } catch {}
  return base
}

export default function ProductPeriodWindow({
  product,
  today,
  firstYear,
  lang,
  onClose,
}: {
  product: MatrixProduct
  today: string
  firstYear: number
  lang: 'uz' | 'ru' | 'en'
  onClose: () => void
}) {
  const L = (uz: string, ru: string, en: string) => (lang === 'ru' ? ru : lang === 'en' ? en : uz)
  const MONTHS = lang === 'ru' ? MONTHS_RU : lang === 'en' ? MONTHS_EN : MONTHS_UZ
  const unit = product.unit === 'dona' ? L('dona', 'шт', 'pcs') : L('kg', 'кг', 'kg')
  const fmt = (n: number | null | undefined) =>
    n === null || n === undefined ? '—' : `${n.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} ${unit}`
  const pct = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${n.toLocaleString('ru-RU', { maximumFractionDigits: 1 })}%`)
  const thisYear = Number(today.slice(0, 4))
  const years = useMemo(() => Array.from({ length: thisYear - firstYear + 1 }, (_, i) => thisYear - i), [thisYear, firstYear])

  const [mounted, setMounted] = useState(false)
  const [kind, setKind] = useState<PeriodKind>('today') // every product opens on today
  const [sel, setSel] = useState<PeriodSelection>(() => defaultSelection(today))
  const [menu, setMenu] = useState<PeriodKind | null>(null)
  const [menuYear, setMenuYear] = useState(thisYear)
  const [weekMonth, setWeekMonth] = useState<number | null>(null)
  const [spanFrom, setSpanFrom] = useState(thisYear - 2)
  const [spanTo, setSpanTo] = useState(thisYear)
  const [rows, setRows] = useState<PeriodFigures[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    setMounted(true)
    setSel(loadSelection(today))
  }, [today])
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // pick a period: remember it for next time (per kind)
  const choose = (k: PeriodKind, patch?: Partial<PeriodSelection>) => {
    const next = { ...sel, ...(patch || {}) }
    setSel(next)
    setKind(k)
    setMenu(null)
    setWeekMonth(null)
    try {
      const { week, month, year, years: span } = next
      localStorage.setItem(STORE_KEY, JSON.stringify({ week, month, year, years: span }))
    } catch {}
  }

  const ranges = useMemo(() => rangesFor(kind, sel, today), [kind, sel, today])
  const rangesKey = ranges.map((r) => `${r.from}_${r.to}`).join(',')

  useEffect(() => {
    const ctrl = new AbortController()
    setRows(null)
    setError(null)
    const q = new URLSearchParams({ canonicalId: product.canonicalId, ranges: rangesKey })
    fetch(`/api/director/product-period?${q}`, { cache: 'no-store', signal: ctrl.signal })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`)
        setRows((j.rows as PeriodFigures[]).map((row, i) => ({ ...row, label: ranges[i]?.label ?? row.label })))
      })
      .catch((e) => e?.name !== 'AbortError' && setError(e?.message || 'Xatolik'))
    return () => ctrl.abort()
    // the ranges are keyed by their dates, so a re-render does not ask again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.canonicalId, rangesKey])

  const dm = (d: string) => `${Number(d.slice(8, 10))}.${d.slice(5, 7)}`
  const periodTitle = (() => {
    if (kind === 'today') return `${L('Bugun', 'Сегодня', 'Today')} · ${dm(today)}.${today.slice(0, 4)}`
    if (kind === 'week') {
      const w = weeksOfMonth(sel.week.year, sel.week.month).find((x) => x.week === sel.week.week)
      return `${MONTHS[sel.week.month - 1]} ${sel.week.year} · ${sel.week.week}-${L('hafta', 'неделя', 'week')}${w ? ` (${dm(w.from)}–${dm(w.to)})` : ''}`
    }
    if (kind === 'month') return `${MONTHS[sel.month.month - 1]} ${sel.month.year}`
    if (kind === 'year') return `${sel.year.year} ${L('yil', 'год', '')}`.trim()
    return `${Math.min(sel.years.from, sel.years.to)} – ${Math.max(sel.years.from, sel.years.to)}`
  })()

  const openMenu = (k: PeriodKind) => {
    if (closeTimer.current) clearTimeout(closeTimer.current)
    if (menu !== k) {
      setMenuYear(k === 'week' ? sel.week.year : k === 'month' ? sel.month.year : thisYear)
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
  const panel = 'absolute left-0 top-full z-20 mt-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-dark-700 dark:bg-dark-900'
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
      <button type="button" disabled={menuYear >= thisYear} onClick={() => { setMenuYear((y) => y + 1); setWeekMonth(null) }} className="rounded-lg p-1 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-dark-800">
        <ChevronRight size={16} />
      </button>
    </div>
  )
  const monthAvailable = (m: number) => `${menuYear}-${String(m).padStart(2, '0')}` <= today.slice(0, 7)

  const total = rows && rows.length > 1 ? totalOf(rows, L('Jami', 'Итого', 'Total')) : null
  const single = rows && rows.length === 1 ? rows[0] : null
  const groupName = (id: string) => {
    const g = FINISHED_GROUPS.find((x) => x.id === id)
    return g ? L(g.uz, g.ru, g.en) : id
  }
  // a raw material that goes into a shared product (coleslaw, salad mix): its output and brak are the shared product's
  const sharedOf = (r: PeriodFigures | null | undefined) => r?.finished?.find((f) => f.shared) || null
  const sharedLabel = (r: PeriodFigures | null | undefined) => {
    const f = sharedOf(r)
    return f ? `${groupName(f.id)} — ${L('umumiy', 'общий', 'shared')}` : null
  }

  if (!mounted) return null
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-slate-950/50 p-3 backdrop-blur-sm sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" className="my-4 w-full max-w-4xl rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-dark-700 dark:bg-dark-900">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-dark-800 sm:px-6">
          <div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white">{getLocalizedName(product.name, lang) || product.name}</h2>
            <p className="mt-0.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">{periodTitle}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-dark-800" aria-label="Yopish">
            <X size={18} />
          </button>
        </div>

        {/* period: click = what was chosen last time; hover = choose another */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3 dark:border-dark-800 sm:px-6">
          <button type="button" className={btn(kind === 'today')} onClick={() => choose('today')}>
            {L('Bugun', 'Сегодня', 'Today')}
          </button>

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
                      .filter((w) => w.from <= today)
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
        </div>

        <div className="p-5 sm:p-6">
          {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</div>}
          {!rows && !error && (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400">
              <Loader2 size={18} className="animate-spin" /> {L('Yuklanmoqda…', 'Загрузка…', 'Loading…')}
            </div>
          )}

          {single && (
            single.future ? (
              <div className="py-12 text-center text-sm text-slate-500">{L("Bu davr hali kelmagan — ma'lumot yo'q.", 'Этот период ещё не наступил.', 'This period has not come yet.')}</div>
            ) : (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <Figure label={L("Boshlang'ich qoldiq", 'Остаток на начало', 'Opening stock')} value={fmt(single.startStock)} sub={kind === 'today' ? L('Kun boshida', 'На начало дня', 'Start of day') : L('Davr boshida', 'На начало периода', 'Start of period')} tone="slate" />
                <Figure label={L('Kirim', 'Приход', 'Received')} value={fmt(single.inflow)} sub={L("Ta'minotchilardan keldi", 'От поставщиков', 'From suppliers')} tone="blue" />
                <Figure
                  label={L('Chiqim (sexga berildi)', 'Расход (в цех)', 'Issued to the shop')}
                  value={fmt(single.outflow)}
                  sub={single.kitchen ? `${L('Oshxonaga', 'На кухню', 'To kitchen')}: ${fmt(single.kitchen)}` : L('Ishlab chiqarishga', 'В производство', 'To production')}
                  tone="amber"
                />
                <Figure label={L('Ishlab chiqarildi', 'Произведено', 'Produced')} value={fmt(single.produced)} sub={sharedLabel(single) || L('Tayyor mahsulot', 'Готовая продукция', 'Finished goods')} tone="emerald" />
                <Figure label={L('Brak', 'Брак', 'Brak')} value={pct(single.brakPercent)} sub={single.brakKg !== null ? `${fmt(single.brakKg)} · ${sharedOf(single) ? groupName(sharedOf(single)!.id) : L('sexga berilganidan', 'от выданного в цех', 'of the raw issued')}` : L("Ma'lumot yo'q", 'Нет данных', 'No data')} tone="red" />
                <Figure label={L('Yakuniy qoldiq', 'Остаток на конец', 'Closing stock')} value={fmt(single.endStock)} sub={kind === 'today' ? L('Kun oxirida', 'На конец дня', 'End of day') : L('Davr oxirida', 'На конец периода', 'End of period')} tone="indigo" />
              </div>
            )
          )}

          {(() => {
            const fin = single && !single.future ? single.finished : total?.finished
            if (!fin || !fin.length || (fin.length === 1 && !fin[0].shared)) return null
            return (
              <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">{L("Tayyor mahsulot bo'yicha",'По готовой продукции', 'By finished product')}</div>
                <div className="space-y-1.5">
                  {fin.map((f) => (
                    <div key={f.id} className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
                      <span className="font-bold text-slate-800 dark:text-slate-100">{groupName(f.id)}</span>
                      <span className="font-mono text-slate-600 dark:text-slate-300">{fmt(f.outputKg)} · <span className="text-red-600 dark:text-red-400">{L('brak', 'брак', 'brak')} {pct(f.brakPercent)}</span></span>
                    </div>
                  ))}
                </div>
                {fin.some((f) => f.shared) && (
                  <p className="mt-2 text-xs text-slate-500">{L("Bu mahsulot boshqa xomashyolar bilan birga bitta tayyor mahsulotga ketadi — ishlab chiqarish va brak o'sha tayyor mahsulot bo'yicha.", 'Это сырьё идёт вместе с другим в один готовый продукт — выпуск и брак указаны по нему.', "This raw material goes into one finished product with others; output and brak are that product's.")}</p>
                )}
              </div>
            )
          })()}

          {rows && rows.length > 1 && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-dark-750">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:bg-dark-850">
                  <tr>
                    <th className="px-3 py-2.5 text-left">{kind === 'year' ? L('Oy', 'Месяц', 'Month') : L('Yil', 'Год', 'Year')}</th>
                    <th className="px-3 py-2.5 text-right">{L("Boshlang'ich", 'Начало', 'Opening')}</th>
                    <th className="px-3 py-2.5 text-right">{L('Kirim', 'Приход', 'In')}</th>
                    <th className="px-3 py-2.5 text-right">{L('Chiqim', 'Расход', 'Issued')}</th>
                    <th className="px-3 py-2.5 text-right">{L('Ishlab chiqarildi', 'Произведено', 'Produced')}</th>
                    <th className="px-3 py-2.5 text-right">{L('Brak', 'Брак', 'Brak')}</th>
                    <th className="px-3 py-2.5 text-right">{L('Qoldiq', 'Остаток', 'Closing')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-dark-800">
                  {rows.map((r) => (
                    <tr key={r.from} className={r.future ? 'text-slate-300 dark:text-slate-600' : 'text-slate-700 dark:text-slate-200'}>
                      <td className="px-3 py-2 font-semibold">{kind === 'year' ? MONTHS[Number(r.from.slice(5, 7)) - 1] : r.from.slice(0, 4)}</td>
                      <td className="px-3 py-2 text-right font-mono">{r.future ? '' : fmt(r.startStock)}</td>
                      <td className="px-3 py-2 text-right font-mono">{r.future ? '' : fmt(r.inflow)}</td>
                      <td className="px-3 py-2 text-right font-mono">{r.future ? '' : fmt(r.outflow)}</td>
                      <td className="px-3 py-2 text-right font-mono">{r.future ? '' : fmt(r.produced)}</td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-red-600 dark:text-red-400">{r.future ? '' : pct(r.brakPercent)}</td>
                      <td className="px-3 py-2 text-right font-mono">{r.future ? '' : fmt(r.endStock)}</td>
                    </tr>
                  ))}
                </tbody>
                {total && (
                  <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900 dark:border-dark-700 dark:bg-dark-850 dark:text-white">
                    <tr>
                      <td className="px-3 py-2.5">{total.label}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{fmt(total.startStock)}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{fmt(total.inflow)}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{fmt(total.outflow)}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{fmt(total.produced)}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-red-600 dark:text-red-400">{pct(total.brakPercent)}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{fmt(total.endStock)}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

const TONES: Record<string, string> = {
  slate: 'text-slate-500',
  blue: 'text-blue-600 dark:text-blue-400',
  amber: 'text-amber-600 dark:text-amber-400',
  emerald: 'text-emerald-600 dark:text-emerald-400',
  red: 'text-red-600 dark:text-red-400',
  indigo: 'text-indigo-600 dark:text-indigo-400',
}

function Figure({ label, value, sub, tone }: { label: string; value: string; sub: string; tone: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-dark-750 dark:bg-dark-850">
      <div className={`text-[11px] font-bold uppercase tracking-wider ${TONES[tone]}`}>{label}</div>
      <div className={`mt-1 text-2xl font-black ${tone === 'red' ? TONES.red : 'text-slate-900 dark:text-white'}`}>{value}</div>
      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{sub}</div>
    </div>
  )
}
