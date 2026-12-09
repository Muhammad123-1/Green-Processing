'use client'

/**
 * «Umumiy ma'lumotlar»: the factory figures of one main product. Nothing is shown until a product is
 * chosen (top right); then its stock, receipts, issues, production and brak for the chosen period (the
 * director panel's period chooser: today, week, month, year, years), and the receipts, issues and brak in
 * detail.
 */
import React, { useEffect, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Boxes, Factory, LayoutGrid, Loader2, PackageSearch, Scale, Trash2, TrendingUp } from 'lucide-react'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { EmptyState, PageHeader, PillTabs, StatCard } from '@/components/common/PageKit'
import { getLocalizedName } from '@/lib/productTaxonomy'
import { totalOf, type PeriodFigures } from '@/lib/productPeriod'
import { tashkentDate } from '@/lib/reportPeriod'
import PeriodPicker, { periodTitle, usePeriodSelection } from './PeriodPicker'
import IncomingMaterialsAnalysis from './executive/IncomingMaterialsAnalysis'
import ConsumptionMaterialsAnalysis from './executive/ConsumptionMaterialsAnalysis'
import DefectMaterialsAnalysis from './executive/DefectMaterialsAnalysis'
import type { MatrixProduct } from './ProductPeriodWindow'

type Section = 'incoming' | 'issued' | 'brak'
const PRODUCT_KEY = 'gp.director.overviewProduct'
const PERIOD_KEY = 'gp.director.overviewPeriod'

export default function ProductOverview() {
  const { lang, formatDual } = useLanguage()
  const lng = (lang === 'ru' || lang === 'en' ? lang : 'uz') as 'uz' | 'ru' | 'en'
  const [list, setList] = useState<{ today: string; firstYear: number; products: MatrixProduct[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [canonicalId, setCanonicalId] = useState('')
  const today = list?.today || tashkentDate()
  const { kind, sel, choose, ranges, span } = usePeriodSelection(PERIOD_KEY, today, 'today')
  const [section, setSection] = useState<Section>('incoming')
  const [figures, setFigures] = useState<PeriodFigures | null>(null)
  const [loadingFigures, setLoadingFigures] = useState(false)

  useEffect(() => {
    fetch('/api/director/product-period?list=1', { cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`)
        setList({ ...j, products: j.products.filter((p: MatrixProduct) => p.tier === 'MAIN') })
        const saved = localStorage.getItem(PRODUCT_KEY)
        if (saved && j.products.some((p: MatrixProduct) => p.canonicalId === saved)) setCanonicalId(saved)
      })
      .catch((e) => setError(e?.message || 'Xatolik'))
  }, [])

  const pick = (id: string) => {
    setCanonicalId(id)
    try {
      if (id) localStorage.setItem(PRODUCT_KEY, id)
      else localStorage.removeItem(PRODUCT_KEY)
    } catch {}
  }

  const product = list?.products.find((p) => p.canonicalId === canonicalId) || null
  const name = (p: MatrixProduct) => getLocalizedName(p.name, lng) || p.name

  const range = list ? span : null
  const rangesKey = ranges.map((r) => `${r.from}_${r.to}`).join(',')

  useEffect(() => {
    if (!product || !list) return
    const ctrl = new AbortController()
    setLoadingFigures(true)
    setFigures(null)
    const q = new URLSearchParams({ canonicalId: product.canonicalId, ranges: rangesKey })
    fetch(`/api/director/product-period?${q}`, { cache: 'no-store', signal: ctrl.signal })
      .then((r) => r.json())
      .then((j) => {
        const rows = (j.rows || []) as PeriodFigures[]
        // several periods (a year's months, a span of years): opening of the first, closing of the last, the rest added
        setFigures(rows.length > 1 ? totalOf(rows, '') : rows[0] || null)
      })
      .catch(() => {})
      .finally(() => setLoadingFigures(false))
    return () => ctrl.abort()
  }, [product, list, rangesKey])

  const unit = product?.unit === 'dona' ? formatDual('dona', 'шт', 'pcs') : formatDual('kg', 'кг', 'kg')
  const fmt = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${n.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} ${unit}`)
  const consumptionQuery = range ? new URLSearchParams({ period: 'custom', from: range.from, to: range.to }).toString() : ''

  const picker = (
    <select
      value={canonicalId}
      onChange={(e) => pick(e.target.value)}
      className="min-w-[220px] rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-800 shadow-sm focus:border-emerald-500 focus:outline-none dark:border-dark-700 dark:bg-dark-850 dark:text-white"
    >
      <option value="">{formatDual('— Mahsulotni tanlang —', '— Выберите продукт —', '— Choose a product —')}</option>
      {list?.products.map((p) => (
        <option key={p.canonicalId} value={p.canonicalId}>{name(p)}</option>
      ))}
    </select>
  )

  return (
    <div className="mx-auto max-w-7xl animate-enter space-y-5 pb-12">
      <PageHeader
        chip={formatDual('Direktor', 'Директор', 'Director')}
        chipIcon={LayoutGrid}
        title={product ? `${formatDual("Umumiy ma'lumotlar", 'Общие данные', 'Overview')} · ${name(product)}` : formatDual("Umumiy ma'lumotlar", 'Общие данные', 'Overview')}
        tone="indigo"
        actions={picker}
      />

      {error && <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</div>}
      {!list && !error && (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-400">
          <Loader2 size={18} className="animate-spin" /> {formatDual('Yuklanmoqda…', 'Загрузка…', 'Loading…')}
        </div>
      )}

      {list && !product && (
        <div className="rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-dark-750 dark:bg-dark-900">
          <EmptyState icon={PackageSearch} title={formatDual('Avval mahsulotni tanlang', 'Сначала выберите продукт', 'Choose a product first')}>
            {formatDual("Yuqori o'ng burchakdagi ro'yxatdan yoki shu yerdan tanlang — faqat shu mahsulot ma'lumotlari chiqadi.", 'Выберите в списке справа вверху или здесь — будут показаны данные только этого продукта.', 'Pick one in the list at the top right or here; only its figures are shown.')}
          </EmptyState>
          <div className="flex flex-wrap justify-center gap-2 px-4 pb-8">
            {list.products.map((p) => (
              <button key={p.canonicalId} type="button" onClick={() => pick(p.canonicalId)} className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-sm font-bold text-slate-700 hover:border-emerald-500 hover:text-emerald-700 dark:border-dark-700 dark:bg-dark-850 dark:text-slate-200">
                {name(p)}
              </button>
            ))}
          </div>
        </div>
      )}

      {list && product && range && (
        <>
          <div className="flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-dark-750 dark:bg-dark-900 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <PeriodPicker kind={kind} sel={sel} onChoose={choose} today={list.today} firstYear={list.firstYear} lang={lng} />
            <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">{periodTitle(kind, sel, list.today, lng)}</span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-6">
            {loadingFigures && !figures ? (
              <div className="col-span-full flex items-center justify-center gap-2 py-10 text-sm text-slate-400">
                <Loader2 size={16} className="animate-spin" /> {formatDual('Hisoblanmoqda…', 'Расчёт…', 'Calculating…')}
              </div>
            ) : (
              <>
                <StatCard label={formatDual("Boshlang'ich qoldiq", 'Начало', 'Opening')} value={fmt(figures?.startStock)} icon={Boxes} tone="slate" />
                <StatCard label={formatDual('Kirim', 'Приход', 'Received')} value={fmt(figures?.inflow)} icon={ArrowDownLeft} tone="blue" onClick={() => setSection('incoming')} />
                <StatCard label={formatDual('Sexga chiqim', 'Расход в цех', 'Issued')} value={fmt(figures?.outflow)} sub={figures?.kitchen ? `${formatDual('Oshxona', 'Кухня', 'Kitchen')}: ${fmt(figures.kitchen)}` : undefined} icon={ArrowUpRight} tone="amber" onClick={() => setSection('issued')} />
                <StatCard label={formatDual('Ishlab chiqarildi', 'Произведено', 'Produced')} value={fmt(figures?.produced)} icon={Factory} tone="emerald" />
                <StatCard
                  label={formatDual('Brak', 'Брак', 'Brak')}
                  value={figures?.brakPercent == null ? '—' : `${figures.brakPercent}%`}
                  valueTone={figures?.brakPercent ? 'red' : undefined}
                  sub={figures?.brakKg != null ? fmt(figures.brakKg) : undefined}
                  icon={Trash2}
                  tone="red"
                  onClick={() => setSection('brak')}
                />
                <StatCard label={formatDual('Qoldiq', 'Остаток', 'Closing')} value={fmt(figures?.endStock)} icon={Scale} tone="indigo" />
              </>
            )}
          </div>

          <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-dark-750 dark:bg-dark-900 sm:p-5">
            <PillTabs
              value={section}
              onChange={setSection}
              tabs={[
                { id: 'incoming' as const, label: formatDual('Kirim', 'Приход', 'Receipts'), icon: ArrowDownLeft },
                { id: 'issued' as const, label: formatDual('Chiqim', 'Расход', 'Issues'), icon: ArrowUpRight },
                { id: 'brak' as const, label: formatDual('Brak', 'Брак', 'Brak'), icon: TrendingUp },
              ]}
            />
            {section === 'incoming' && <IncomingMaterialsAnalysis key={`in-${canonicalId}-${range.from}-${range.to}`} dateFrom={range.from} dateTo={range.to} lang={lng} lockedCanonicalId={canonicalId} />}
            {section === 'issued' && <ConsumptionMaterialsAnalysis key={`out-${canonicalId}-${range.from}-${range.to}`} query={consumptionQuery} lang={lng} lockedCanonicalId={canonicalId} />}
            {section === 'brak' && <DefectMaterialsAnalysis key={`brak-${canonicalId}-${range.from}-${range.to}`} dateFrom={range.from} dateTo={range.to} lang={lng} lockedCanonicalId={canonicalId} />}
          </div>
        </>
      )}
    </div>
  )
}
