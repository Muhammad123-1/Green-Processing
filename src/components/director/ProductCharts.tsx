'use client'

/**
 * «Grafiklar»: one product's figures as charts. The director picks the period (week, month, year or years:
 * the director panel's chooser) and the product; the period is split into slices (a week into days, a month
 * into its calendar weeks, a year into months, years into years) and each slice comes from the same
 * computation as the product window (/api/director/product-period). Unknown stays a gap, never a 0.
 */
import React, { useEffect, useMemo, useState } from 'react'
import { BarChart3, Loader2 } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { PageHeader } from '@/components/common/PageKit'
import { getLocalizedName } from '@/lib/productTaxonomy'
import { MONTHS_EN, MONTHS_RU, MONTHS_UZ, weeksOfMonth, type PeriodFigures, type PeriodKind, type PeriodSelection } from '@/lib/productPeriod'
import { shiftDate, tashkentDate } from '@/lib/reportPeriod'
import PeriodPicker, { periodTitle, usePeriodSelection } from './PeriodPicker'
import type { MatrixProduct } from './ProductPeriodWindow'

const PRODUCT_KEY = 'gp.director.chartsProduct'
const PERIOD_KEY = 'gp.director.chartsPeriod'
// categorical slots of the reference palette, fixed per measure (the same measure keeps its colour on every chart)
const C = { inflow: '#257de0', outflow: '#f47230', produced: '#00b894', brak: '#ee7fac', stock: '#6a4ce2' }

type Lang = 'uz' | 'ru' | 'en'
const dm = (d: string) => `${Number(d.slice(8, 10))}.${d.slice(5, 7)}`

/** the slices of the chosen period, each with its axis label */
function slicesOf(kind: PeriodKind, sel: PeriodSelection, lang: Lang): { from: string; to: string; label: string }[] {
  const MONTHS = lang === 'ru' ? MONTHS_RU : lang === 'en' ? MONTHS_EN : MONTHS_UZ
  const weekWord = lang === 'ru' ? 'нед.' : lang === 'en' ? 'wk' : 'hafta'
  if (kind === 'week') {
    const w = weeksOfMonth(sel.week.year, sel.week.month).find((x) => x.week === sel.week.week) || weeksOfMonth(sel.week.year, sel.week.month)[0]
    const out: { from: string; to: string; label: string }[] = []
    for (let d = w.from; d <= w.to; d = shiftDate(d, 1)) out.push({ from: d, to: d, label: dm(d) })
    return out
  }
  if (kind === 'month') {
    return weeksOfMonth(sel.month.year, sel.month.month).map((w) => ({ from: w.from, to: w.to, label: `${w.week}-${weekWord} (${dm(w.from)}–${dm(w.to)})` }))
  }
  if (kind === 'year') {
    return MONTHS.map((name, i) => {
      const m = String(i + 1).padStart(2, '0')
      const last = new Date(Date.UTC(sel.year.year, i + 1, 0)).getUTCDate()
      return { from: `${sel.year.year}-${m}-01`, to: `${sel.year.year}-${m}-${String(last).padStart(2, '0')}`, label: name }
    })
  }
  const lo = Math.min(sel.years.from, sel.years.to)
  const hi = Math.max(sel.years.from, sel.years.to)
  return Array.from({ length: hi - lo + 1 }, (_, i) => ({ from: `${lo + i}-01-01`, to: `${lo + i}-12-31`, label: String(lo + i) }))
}

export default function ProductCharts() {
  const { lang } = useLanguage()
  const lng = (lang === 'ru' || lang === 'en' ? lang : 'uz') as Lang
  const L = (uz: string, ru: string, en: string) => (lng === 'ru' ? ru : lng === 'en' ? en : uz)

  const [list, setList] = useState<{ today: string; firstYear: number; products: MatrixProduct[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [canonicalId, setCanonicalId] = useState('')
  const today = list?.today || tashkentDate()
  const { kind, sel, choose } = usePeriodSelection(PERIOD_KEY, today, 'month')
  const [rows, setRows] = useState<(PeriodFigures & { slice: string })[] | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    fetch('/api/director/product-period?list=1', { cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`)
        setList(j)
        let saved = ''
        try {
          saved = localStorage.getItem(PRODUCT_KEY) || ''
        } catch {}
        const products: MatrixProduct[] = j.products || []
        setCanonicalId(products.some((p) => p.canonicalId === saved) ? saved : products[0]?.canonicalId || '')
      })
      .catch((e) => setError(e?.message || 'Xatolik'))
  }, [])

  const pick = (id: string) => {
    setCanonicalId(id)
    try {
      localStorage.setItem(PRODUCT_KEY, id)
    } catch {}
  }

  const product = list?.products.find((p) => p.canonicalId === canonicalId) || null
  const slices = useMemo(() => slicesOf(kind, sel, lng), [kind, sel, lng])
  const slicesKey = slices.map((s) => `${s.from}_${s.to}`).join(',')

  useEffect(() => {
    if (!product) return
    const ctrl = new AbortController()
    setLoading(true)
    setRows(null)
    const q = new URLSearchParams({ canonicalId: product.canonicalId, ranges: slicesKey })
    fetch(`/api/director/product-period?${q}`, { cache: 'no-store', signal: ctrl.signal })
      .then((r) => r.json())
      .then((j) => setRows(((j.rows || []) as PeriodFigures[]).map((r, i) => ({ ...r, slice: slices[i]?.label ?? r.label }))))
      .catch(() => {})
      .finally(() => setLoading(false))
    return () => ctrl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.canonicalId, slicesKey])

  const unit = product?.unit === 'dona' ? L('dona', 'шт', 'pcs') : L('kg', 'кг', 'kg')
  const num = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toLocaleString('ru-RU', { maximumFractionDigits: 1 }))
  const data = (rows || []).map((r) => ({
    slice: r.slice,
    inflow: r.future ? null : r.inflow,
    outflow: r.future ? null : r.outflow,
    produced: r.future ? null : r.produced,
    brak: r.future ? null : r.brakPercent,
    stock: r.future ? null : r.endStock,
  }))
  const has = (k: keyof (typeof data)[number]) => data.some((d) => typeof d[k] === 'number')

  const name = (p: MatrixProduct) => getLocalizedName(p.name, lng) || p.name
  const main = (list?.products || []).filter((p) => p.tier === 'MAIN')
  const secondary = (list?.products || []).filter((p) => p.tier !== 'MAIN')

  const tooltipStyle = { backgroundColor: '#1e293b', borderColor: '#334155', borderRadius: 12, color: '#fff', fontSize: 12 }
  const tooltipFmt = (suffix: string) => (v: any) => (typeof v === 'number' ? `${v.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} ${suffix}` : '—')
  const axis = { tick: { fontSize: 11, fill: '#64748b' }, stroke: '#cbd5e1' }

  const card = (title: string, sub: string, empty: boolean, chart: React.ReactNode) => (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-dark-750 dark:bg-dark-900">
      <h3 className="text-sm font-black text-slate-900 dark:text-white">{title}</h3>
      <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">{sub}</p>
      {empty ? (
        <div className="flex h-60 items-center justify-center text-sm text-slate-400">{L("Bu davr uchun ma'lumot yo'q", 'Нет данных за период', 'No data for this period')}</div>
      ) : (
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chart as any}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )

  return (
    <div className="mx-auto max-w-7xl animate-enter space-y-5 pb-12">
      <PageHeader
        chip={L('Direktor', 'Директор', 'Director')}
        chipIcon={BarChart3}
        title={product ? `${L('Grafiklar', 'Графики', 'Charts')} · ${name(product)}` : L('Grafiklar', 'Графики', 'Charts')}
        tone="indigo"
      />

      {error && <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</div>}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-dark-750 dark:bg-dark-900">
        <div className="flex flex-wrap items-center gap-3">
          <PeriodPicker kind={kind} sel={sel} onChoose={choose} today={today} firstYear={list?.firstYear ?? Number(today.slice(0, 4))} lang={lng} kinds={['week', 'month', 'year', 'years']} />
          <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">{periodTitle(kind, sel, today, lng)}</span>
        </div>
        <select
          value={canonicalId}
          onChange={(e) => pick(e.target.value)}
          className="min-w-[240px] rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-800 shadow-sm focus:border-emerald-500 focus:outline-none dark:border-dark-700 dark:bg-dark-850 dark:text-white"
        >
          <optgroup label={L('Asosiy', 'Основные', 'Main')}>
            {main.map((p) => (
              <option key={p.canonicalId} value={p.canonicalId}>{name(p)}</option>
            ))}
          </optgroup>
          {secondary.length > 0 && (
            <optgroup label={L('Ikkilamchi', 'Вторичные', 'Secondary')}>
              {secondary.map((p) => (
                <option key={p.canonicalId} value={p.canonicalId}>{name(p)}</option>
              ))}
            </optgroup>
          )}
        </select>
      </div>

      {(!list || loading) && !error ? (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-400">
          <Loader2 size={18} className="animate-spin" /> {L('Yuklanmoqda…', 'Загрузка…', 'Loading…')}
        </div>
      ) : product && rows ? (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {card(
              L('Kirim va chiqim', 'Приход и расход', 'Received and issued'),
              L(`Ta'minotchilardan kelgan va sexga berilgan (${unit})`, `От поставщиков и выдано в цех (${unit})`, `From suppliers and issued to the shop (${unit})`),
              !has('inflow') && !has('outflow'),
              <BarChart data={data} barGap={2} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.25} />
                <XAxis dataKey="slice" {...axis} />
                <YAxis {...axis} width={64} />
                <Tooltip contentStyle={tooltipStyle} formatter={tooltipFmt(unit)} cursor={{ fill: 'rgba(148,163,184,0.12)' }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="inflow" name={L('Kirim', 'Приход', 'Received')} fill={C.inflow} radius={[4, 4, 0, 0]} />
                <Bar dataKey="outflow" name={L('Sexga chiqim', 'Расход в цех', 'Issued')} fill={C.outflow} radius={[4, 4, 0, 0]} />
              </BarChart>,
            )}
            {card(
              L('Ishlab chiqarildi', 'Произведено', 'Produced'),
              L(`Tayyor mahsulot (${unit})`, `Готовая продукция (${unit})`, `Finished goods (${unit})`),
              !has('produced'),
              <BarChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.25} />
                <XAxis dataKey="slice" {...axis} />
                <YAxis {...axis} width={64} />
                <Tooltip contentStyle={tooltipStyle} formatter={tooltipFmt(unit)} cursor={{ fill: 'rgba(148,163,184,0.12)' }} />
                <Bar dataKey="produced" name={L('Ishlab chiqarildi', 'Произведено', 'Produced')} fill={C.produced} radius={[4, 4, 0, 0]} />
              </BarChart>,
            )}
            {card(
              L('Brak', 'Брак', 'Brak'),
              L("Sexga berilgan xomashyodan brak foizi (%)", 'Брак от выданного в цех сырья (%)', 'Brak as a share of the raw issued (%)'),
              !has('brak'),
              <LineChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.25} />
                <XAxis dataKey="slice" {...axis} />
                <YAxis {...axis} width={48} unit="%" />
                <Tooltip contentStyle={tooltipStyle} formatter={tooltipFmt('%')} />
                <Line type="monotone" dataKey="brak" name={L('Brak', 'Брак', 'Brak')} stroke={C.brak} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 6 }} connectNulls={false} />
              </LineChart>,
            )}
            {card(
              L('Qoldiq', 'Остаток', 'Stock'),
              L(`Har bir bo'lak oxiridagi qoldiq (${unit})`, `Остаток на конец каждой части (${unit})`, `Stock at the end of each slice (${unit})`),
              !has('stock'),
              <LineChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.25} />
                <XAxis dataKey="slice" {...axis} />
                <YAxis {...axis} width={64} />
                <Tooltip contentStyle={tooltipStyle} formatter={tooltipFmt(unit)} />
                <Line type="monotone" dataKey="stock" name={L('Qoldiq', 'Остаток', 'Stock')} stroke={C.stock} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 6 }} connectNulls={false} />
              </LineChart>,
            )}
          </div>

          {/* the same figures as a table (for reading exact values) */}
          <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-dark-750 dark:bg-dark-900">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500 dark:border-dark-750 dark:bg-dark-850">
                <tr>
                  <th className="px-3 py-2.5 text-left">{L('Davr', 'Период', 'Period')}</th>
                  <th className="px-3 py-2.5 text-right">{L('Kirim', 'Приход', 'Received')}</th>
                  <th className="px-3 py-2.5 text-right">{L('Chiqim', 'Расход', 'Issued')}</th>
                  <th className="px-3 py-2.5 text-right">{L('Ishlab chiqarildi', 'Произведено', 'Produced')}</th>
                  <th className="px-3 py-2.5 text-right">{L('Brak', 'Брак', 'Brak')}</th>
                  <th className="px-3 py-2.5 text-right">{L('Qoldiq', 'Остаток', 'Stock')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-dark-800">
                {data.map((d) => (
                  <tr key={d.slice}>
                    <td className="px-3 py-2 font-semibold">{d.slice}</td>
                    <td className="px-3 py-2 text-right font-mono">{num(d.inflow)}</td>
                    <td className="px-3 py-2 text-right font-mono">{num(d.outflow)}</td>
                    <td className="px-3 py-2 text-right font-mono">{num(d.produced)}</td>
                    <td className="px-3 py-2 text-right font-mono">{d.brak === null || d.brak === undefined ? '—' : `${num(d.brak)}%`}</td>
                    <td className="px-3 py-2 text-right font-mono">{num(d.stock)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </div>
  )
}
