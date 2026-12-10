'use client'

/**
 * One product, one period: stock at the start, what came in, what went to the shop, what was produced,
 * brak and what is left. Periods: today, a week of a month, a month, a year (its 12 months) and a span of
 * years. It opens on today; every other period opens on what was chosen for it last time.
 *
 * Kirim, Chiqim, Ishlab chiqarildi and Brak open their records for the period below the figures: the
 * receipts with supplier and batch, the issues to the shop and kitchen, the production days (with the
 * batches used, FIFO) and the brak by batch.
 */
import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDownLeft, ArrowUpRight, Factory, Loader2, Trash2, X } from 'lucide-react'
import { getLocalizedName } from '@/lib/productTaxonomy'
import { FINISHED_GROUPS, MONTHS_EN, MONTHS_RU, MONTHS_UZ, totalOf, type PeriodFigures } from '@/lib/productPeriod'
import PeriodPicker, { periodTitle as titleOf, usePeriodSelection } from './PeriodPicker'
import ProductProductionDays from './ProductProductionDays'
import IncomingMaterialsAnalysis from './executive/IncomingMaterialsAnalysis'
import ConsumptionMaterialsAnalysis from './executive/ConsumptionMaterialsAnalysis'
import DefectMaterialsAnalysis from './executive/DefectMaterialsAnalysis'

type Section = 'incoming' | 'issued' | 'production' | 'brak'

const STORE_KEY = 'gp.director.productPeriod'

export interface MatrixProduct {
  id: number
  name: string
  unit: string
  canonicalId: string
  tier: 'MAIN' | 'SECONDARY'
  /** finished products whose brak is this raw material's production brak (the Brak tab shows them too) */
  related?: { canonicalId: string; shared: boolean; uz: string; ru: string; en: string }[]
  /** a name of its own (an inventory product with no catalog row, e.g. bags whose type was not written) */
  label?: { uz: string; ru: string; en: string }
}

/** the product's name in the chosen language */
export const matrixProductName = (p: MatrixProduct, lang: 'uz' | 'ru' | 'en') => (p.label ? p.label[lang] : getLocalizedName(p.name, lang) || p.name)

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
  const [mounted, setMounted] = useState(false)
  // every product opens on today; the other periods open on what was chosen under them last time
  const { kind, sel, choose, ranges, span } = usePeriodSelection(STORE_KEY, today, 'today')
  // the records of one figure, for the whole period (up to today)
  const [section, setSection] = useState<Section | null>(null)
  const sectionRef = useRef<HTMLDivElement>(null)
  const detail = span.from <= today ? { from: span.from, to: span.to < today ? span.to : today } : null
  const more = L('Batafsil', 'Подробно', 'Details')
  const openSection = (s: Section) => {
    setSection((cur) => (cur === s ? null : s))
    setTimeout(() => sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }
  const [rows, setRows] = useState<PeriodFigures[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => setMounted(true), [])
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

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

  const periodTitle = titleOf(kind, sel, today, lang)

  const total = rows && rows.length > 1 ? totalOf(rows, L('Jami', 'Итого', 'Total')) : null
  // "as at" label of a stock in the total row: the opening at the start of the day, the closing at its end
  const asOf = (d: string, end = false) => {
    const dd = `${Number(d.slice(8, 10))}.${d.slice(5, 7)}.${d.slice(0, 4)}`
    return end ? L(`${dd} oxiriga`, `на конец ${dd}`, `end of ${dd}`) : L(`${dd} holatiga`, `на ${dd}`, `as at ${dd}`)
  }
  const single = rows && rows.length === 1 ? rows[0] : null
  const recordsStart = (d: string) => `${L('Hisob boshlangan kun', 'Начало учёта', 'Records begin')}: ${Number(d.slice(8, 10))}.${d.slice(5, 7)}.${d.slice(0, 4)}`
  // years before the records began say nothing: the table starts at the first year with figures
  const shownRows = rows && kind === 'years' ? rows.slice(Math.max(0, Math.min(rows.findIndex((r) => r.future || Boolean(r.inflowUnknownDates?.length) || r.startStock !== null || r.inflow !== null || r.outflow !== null || r.endStock !== null || r.produced !== null), rows.length - 1))) : rows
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
      <div role="dialog" aria-modal="true" className={`my-4 w-full ${section ? 'max-w-6xl' : 'max-w-4xl'} rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-dark-700 dark:bg-dark-900`}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-dark-800 sm:px-6">
          <div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white">{matrixProductName(product, lang)}</h2>
            <p className="mt-0.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">{periodTitle}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-dark-800" aria-label="Yopish">
            <X size={18} />
          </button>
        </div>

        {/* period: click = what was chosen last time; hover = choose another */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3 dark:border-dark-800 sm:px-6">
          <PeriodPicker kind={kind} sel={sel} onChoose={choose} today={today} firstYear={firstYear} lang={lang} />
        </div>

        <div className="p-5 sm:p-6">
          {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</div>}
          {rows && (() => {
            // why figures are «—»: the data is missing at its source, said once above the figures
            const noIssues = rows.some((r) => r.issuesNotRecorded)
            const missing = [...new Set(rows.flatMap((r) => r.inflowUnknownDates || []))].sort()
            if (!noIssues && !missing.length) return null
            const dd = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
            return (
              <div className="mb-4 space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                {noIssues && (
                  <div>
                    {L(
                      "Bu mahsulotning sexga yoki oshxonaga berilishi tizimda hech qachon yozilmagan — chiqim va qoldiqni hisoblab bo'lmaydi («—»).",
                      'Выдача этого продукта в цех или на кухню в системе ни разу не записана — расход и остаток посчитать нельзя («—»).',
                      'Issues of this product to the shop or kitchen were never recorded: issued and stock cannot be counted («—»).'
                    )}
                  </div>
                )}
                {missing.length > 0 && (
                  <div>
                    {L('Miqdori yozilmagan kirimlar', 'Приходы без количества', 'Receipts without a quantity')}: {missing.map(dd).join(', ')}.{' '}
                    {L("Shu davrlarning kirimi «—».", 'Приход этих периодов — «—».', "Those periods' receipts are «—».")}
                  </div>
                )}
              </div>
            )
          })()}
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
                <Figure label={L("Boshlang'ich qoldiq", 'Остаток на начало', 'Opening stock')} value={fmt(single.startStock)} sub={single.startStockDate ? recordsStart(single.startStockDate) : kind === 'today' ? L('Kun boshida', 'На начало дня', 'Start of day') : L('Davr boshida', 'На начало периода', 'Start of period')} tone="slate" />
                <Figure label={L('Kirim', 'Приход', 'Received')} value={fmt(single.inflow)} sub={L("Ta'minotchilardan keldi", 'От поставщиков', 'From suppliers')} tone="blue" active={section === 'incoming'} more={more} onClick={() => openSection('incoming')} />
                <Figure
                  label={L('Chiqim (sexga berildi)', 'Расход (в цех)', 'Issued to the shop')}
                  value={fmt(single.outflow)}
                  sub={single.kitchen ? `${L('Oshxonaga', 'На кухню', 'To kitchen')}: ${fmt(single.kitchen)}` : L('Ishlab chiqarishga', 'В производство', 'To production')}
                  tone="amber"
                  active={section === 'issued'}
                  more={more} onClick={() => openSection('issued')}
                />
                <Figure label={L('Ishlab chiqarildi', 'Произведено', 'Produced')} value={fmt(single.produced)} sub={sharedLabel(single) || L('Tayyor mahsulot', 'Готовая продукция', 'Finished goods')} tone="emerald" active={section === 'production'} more={more} onClick={() => openSection('production')} />
                <Figure label={L('Brak', 'Брак', 'Brak')} value={pct(single.brakPercent)} sub={single.brakKg !== null ? `${fmt(single.brakKg)} · ${sharedOf(single) ? groupName(sharedOf(single)!.id) : L('sexga berilganidan', 'от выданного в цех', 'of the raw issued')}` : L("Ma'lumot yo'q", 'Нет данных', 'No data')} tone="red" active={section === 'brak'} more={more} onClick={() => openSection('brak')} />
                <Figure label={L('Yakuniy qoldiq', 'Остаток на конец', 'Closing stock')} value={fmt(single.endStock)} sub={kind === 'today' ? L('Kun oxirida', 'На конец дня', 'End of day') : L('Davr oxirida', 'На конец периода', 'End of period')} tone="indigo" />
              </div>
            )
          )}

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
                  {(shownRows || rows).map((r) => (
                    <tr key={r.from} className={r.future ? 'text-slate-300 dark:text-slate-600' : 'text-slate-700 dark:text-slate-200'}>
                      <td className="px-3 py-2 font-semibold">{kind === 'year' ? MONTHS[Number(r.from.slice(5, 7)) - 1] : r.from.slice(0, 4)}</td>
                      <td className="px-3 py-2 text-right font-mono">
                        {r.future ? '' : fmt(r.startStock)}
                        {!r.future && r.startStockDate && <div className="text-[10px] font-semibold text-slate-400">{asOf(r.startStockDate)}</div>}
                      </td>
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
                      {/* stock is a state, not a flow: the total's opening is the first day's, its closing the last day's */}
                      <td className="px-3 py-2.5 text-right font-mono">
                        {fmt(total.startStock)}
                        <div className="text-[10px] font-semibold text-slate-400">{asOf(total.startStockDate || total.from)}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">{fmt(total.inflow)}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{fmt(total.outflow)}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{fmt(total.produced)}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-red-600 dark:text-red-400">{pct(total.brakPercent)}</td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {fmt(total.endStock)}
                        <div className="text-[10px] font-semibold text-slate-400">{asOf(total.to < today ? total.to : today, true)}</div>
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}

          {detail && rows && (
            <div ref={sectionRef} className="mt-5 scroll-mt-4 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">{L('Batafsil', 'Подробно', 'Details')}:</span>
                {([
                  { id: 'incoming', label: L('Kirim', 'Приход', 'Receipts'), icon: ArrowDownLeft },
                  { id: 'issued', label: L('Chiqim', 'Расход', 'Issues'), icon: ArrowUpRight },
                  { id: 'production', label: L('Ishlab chiqarish', 'Производство', 'Production'), icon: Factory },
                  { id: 'brak', label: L('Brak', 'Брак', 'Brak'), icon: Trash2 },
                ] as const).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => openSection(t.id)}
                    className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-bold transition-colors ${
                      section === t.id
                        ? 'border-emerald-500 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-500 dark:border-dark-700 dark:bg-dark-850 dark:text-slate-200'
                    }`}
                  >
                    <t.icon size={14} /> {t.label}
                  </button>
                ))}
              </div>
              {section && (
                <div className="rounded-2xl border border-slate-200 p-3 dark:border-dark-750 sm:p-4">
                  {section === 'incoming' && <IncomingMaterialsAnalysis key={`in-${product.canonicalId}-${detail.from}-${detail.to}`} dateFrom={detail.from} dateTo={detail.to} lang={lang} lockedCanonicalId={product.canonicalId} />}
                  {section === 'issued' && (
                    <ConsumptionMaterialsAnalysis
                      key={`out-${product.canonicalId}-${detail.from}-${detail.to}`}
                      query={new URLSearchParams({ period: 'custom', from: detail.from, to: detail.to }).toString()}
                      lang={lang}
                      lockedCanonicalId={product.canonicalId}
                    />
                  )}
                  {section === 'production' && <ProductProductionDays canonicalId={product.canonicalId} from={detail.from} to={detail.to} unit={unit} lang={lang} />}
                  {section === 'brak' && <DefectMaterialsAnalysis key={`brak-${product.canonicalId}-${detail.from}-${detail.to}`} dateFrom={detail.from} dateTo={detail.to} lang={lang} lockedCanonicalId={product.canonicalId} relatedCanonicalIds={product.related} />}
                </div>
              )}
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

function Figure({ label, value, sub, tone, onClick, active, more }: { label: string; value: string; sub: string; tone: string; onClick?: () => void; active?: boolean; more?: string }) {
  const Box = onClick ? 'button' : 'div'
  return (
    <Box
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`rounded-2xl border bg-white p-4 text-left shadow-sm dark:bg-dark-850 ${
        active ? 'border-emerald-500 ring-2 ring-emerald-500/30' : 'border-slate-200 dark:border-dark-750'
      } ${onClick ? 'cursor-pointer transition-colors hover:border-emerald-400' : ''}`}
    >
      <div className={`text-[11px] font-bold uppercase tracking-wider ${TONES[tone]}`}>{label}</div>
      <div className={`mt-1 text-2xl font-black ${tone === 'red' ? TONES.red : 'text-slate-900 dark:text-white'}`}>{value}</div>
      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{sub}</div>
      {onClick && more && <div className="mt-2 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">{more} {active ? '▴' : '▾'}</div>}
    </Box>
  )
}
