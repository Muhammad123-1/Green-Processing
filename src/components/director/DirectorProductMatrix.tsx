'use client'

/**
 * Director panel: the products side by side, the main ones first (the secondary ones on their own tab),
 * kg and pieces in separate groups. A product opens its window (today by default; week, month, year and
 * years open on what was chosen last time).
 */
import React, { useEffect, useState } from 'react'
import { Activity, Boxes, Loader2, RefreshCw } from 'lucide-react'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { PageHeader, PillTabs } from '@/components/common/PageKit'
import { ControlWidget } from '@/components/chain/ControlCentre'
import ProductPeriodWindow, { matrixProductName, type MatrixProduct } from './ProductPeriodWindow'

export default function DirectorProductMatrix() {
  const { lang, formatDual } = useLanguage()
  const lng = (lang === 'ru' || lang === 'en' ? lang : 'uz') as 'uz' | 'ru' | 'en'
  const [data, setData] = useState<{ today: string; firstYear: number; products: MatrixProduct[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<MatrixProduct | null>(null)
  const [loading, setLoading] = useState(false)
  const [tier, setTier] = useState<'MAIN' | 'SECONDARY'>('MAIN')
  const name = (p: MatrixProduct) => matrixProductName(p, lng)

  const load = () => {
    setLoading(true)
    setError(null)
    fetch('/api/director/product-period?list=1', { cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`)
        setData(j)
      })
      .catch((e) => setError(e?.message || 'Xatolik'))
      .finally(() => setLoading(false))
  }
  useEffect(load, [])

  return (
    <div className="mx-auto max-w-7xl animate-enter space-y-5 pb-12">
      <PageHeader
        chip={formatDual('Direktor', 'Директор', 'Director')}
        chipIcon={Activity}
        title={formatDual('Direktor paneli', 'Панель директора', 'Director panel')}
        tone="indigo"
        actions={
          <button type="button" onClick={load} disabled={loading} className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-500 hover:bg-slate-50 dark:border-dark-700 dark:bg-dark-850" title={formatDual('Yangilash', 'Обновить', 'Refresh')}>
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        }
      />

      <ControlWidget />

      {error && <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</div>}
      {!data && !error && (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-400">
          <Loader2 size={18} className="animate-spin" /> {formatDual('Yuklanmoqda…', 'Загрузка…', 'Loading…')}
        </div>
      )}

      {data && (
        <PillTabs
          value={tier}
          onChange={setTier}
          tabs={[
            { id: 'MAIN', label: formatDual('Asosiy', 'Основные', 'Main'), count: data.products.filter((p) => p.tier === 'MAIN').length },
            { id: 'SECONDARY', label: formatDual('Ikkilamchi', 'Вторичные', 'Secondary'), count: data.products.filter((p) => p.tier === 'SECONDARY').length },
          ]}
        />
      )}

      {data &&
        (['kg', 'dona'] as const).map((unit) => {
          const list = data.products.filter((p) => p.tier === tier && (unit === 'dona' ? p.unit === 'dona' : p.unit !== 'dona'))
          if (tier === 'SECONDARY') list.sort((a, b) => name(a).localeCompare(name(b), lng === 'uz' ? 'uz' : lng))
          if (!list.length) return null
          return (
            <section key={unit} className="space-y-3">
              <h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-400">
                {unit === 'kg' ? formatDual('Kilogramm (kg)', 'Килограммы (кг)', 'Kilograms (kg)') : formatDual('Dona', 'Штуки (шт)', 'Pieces (pcs)')}
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500 dark:bg-dark-800">{list.length}</span>
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
                {list.map((p) => (
                  <button
                    key={p.canonicalId}
                    type="button"
                    onClick={() => setOpen(p)}
                    className="group relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-emerald-400 dark:border-dark-750 dark:bg-dark-900 sm:p-5"
                  >
                    <div className="absolute right-0 top-0 h-20 w-20 -translate-y-1/2 translate-x-1/2 rounded-full bg-emerald-500/10 blur-xl" />
                    <div className="relative flex items-start justify-between gap-2">
                      <span className="text-base font-black leading-tight text-slate-900 group-hover:text-emerald-700 dark:text-white">{name(p)}</span>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-600">
                        <Boxes size={15} />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )
        })}

      {open && data && <ProductPeriodWindow product={open} today={data.today} firstYear={data.firstYear} lang={lng} onClose={() => setOpen(null)} />}
    </div>
  )
}
