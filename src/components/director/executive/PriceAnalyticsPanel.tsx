'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  DollarSign,
  Loader2,
  Package,
  RefreshCw,
  TrendingUp,
} from 'lucide-react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { toast } from 'sonner'
import { getMonthName, getMonthWeeks } from '@/lib/calendarWeeks'
import { tashkentDate } from '@/lib/reportPeriod'
import { localizeUnit } from '@/lib/units'

interface Props {
  lang: string
}

export default function PriceAnalyticsPanel({ lang }: Props) {
  const t = (uz: string, ru: string, en: string) => (lang === 'ru' ? ru : lang === 'en' ? en : uz)
  const todayStr = tashkentDate()
  const currentYear = Number(todayStr.slice(0, 4))
  const currentMonth = Number(todayStr.slice(5, 7))

  const [mode, setMode] = useState<'month' | 'year' | 'multiYear'>('year')
  const [year, setYear] = useState<number>(currentYear)
  const [month, setMonth] = useState<number>(currentMonth)
  const [startYear, setStartYear] = useState<number>(2024)
  const [endYear, setEndYear] = useState<number>(currentYear)
  const [selectedCanonicalId, setSelectedCanonicalId] = useState<string>('')
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null)
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {

      const p = new URLSearchParams({
        mode,
        year: String(year),
        month: String(month),
        startYear: String(startYear),
        endYear: String(endYear),
      })
      if (selectedProductId != null) p.set('productId', String(selectedProductId))
      else if (selectedCanonicalId) p.set('canonicalId', selectedCanonicalId)

      const res = await fetch(`/api/director/price-analytics?${p.toString()}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Narx analitikasi yuklanmadi')
      setData(json)
      if (!selectedCanonicalId && json.selectedProduct) {
        setSelectedCanonicalId(json.selectedProduct.canonicalId)
        setSelectedProductId(json.selectedProduct.productId ?? null)
      }
    } catch (err: any) {
      toast.error(err?.message || t('Xatolik yuz berdi', 'Ошибка загрузки', 'Load error'))
    } finally {
      setLoading(false)
    }
  }, [mode, year, month, startYear, endYear, selectedCanonicalId, selectedProductId])

  useEffect(() => {
    loadData()
  }, [loadData])

  const products: any[] = data?.availableProducts || []
  const analytics = data?.analytics
  const kpis = analytics?.kpis
  const series: any[] = analytics?.series || []

  const chartData = series.map((pt) => ({
    ...pt,
    label: lang === 'ru' ? pt.labelRu : lang === 'en' ? pt.labelEn : pt.labelUz,
  }))

  const fmtMoney = (v: number | null | undefined) =>
    v == null ? '—' : `${v.toLocaleString('uz-UZ', { maximumFractionDigits: 0 })} ${t("so'm", 'сум', 'UZS')}`

  const CustomTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null
    const pt = payload[0].payload
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-900 p-3 shadow-xl text-xs space-y-1">
        <div className="font-black text-slate-900 dark:text-white">{pt.label}</div>
        <div className="text-[11px] font-mono text-slate-500">
          {pt.from} — {pt.to}
        </div>
        <div className="pt-1 border-t border-slate-100 dark:border-dark-800 space-y-0.5">
          <div>
            <span className="text-slate-500">{t('O‘rtacha xarid narxi:', 'Ср. цена закупки:', 'Avg purchase price:')}</span>{' '}
            <b className="text-indigo-600 dark:text-indigo-400 font-mono">{fmtMoney(pt.weightedAvgPrice)}</b>
          </div>
          <div>
            <span className="text-slate-500">{t('Jami xarid miqdori:', 'Всего закуплено:', 'Total qty:')}</span>{' '}
            <b className="font-mono">{pt.totalAcceptedQty.toLocaleString()} {localizeUnit(data?.selectedProduct?.unit || 'kg', lang)}</b>
          </div>
          <div>
            <span className="text-slate-500">{t('Tasdiqlangan summa:', 'Подтв. сумма:', 'Verified value:')}</span>{' '}
            <b className="font-mono text-emerald-600">{fmtMoney(pt.verifiedPurchaseValue)}</b>
          </div>
          <div>
            <span className="text-slate-500">{t('Hujjatlar soni:', 'Документов:', 'Documents:')}</span>{' '}
            <b>{pt.docCount} ta</b> {pt.unpricedDocCount > 0 ? `(${pt.unpricedDocCount} narxsiz)` : ''}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-2">
            <Package size={15} className="text-indigo-500" />
            <span className="font-bold text-slate-500">{t('Mahsulot:', 'Продукт:', 'Product:')}</span>
            <select
              aria-label={t('Mahsulot tanlash', 'Выбор продукта', 'Select product')}
              value={selectedProductId != null ? `id:${selectedProductId}` : `canon:${selectedCanonicalId}`}
              onChange={(e) => {
                const v = e.target.value
                if (v.startsWith('id:')) {
                  const idNum = Number(v.slice(3))
                  const found = products.find((p) => p.productId === idNum)
                  setSelectedProductId(idNum)
                  setSelectedCanonicalId(found?.canonicalId || '')
                } else {
                  setSelectedProductId(null)
                  setSelectedCanonicalId(v.slice(6))
                }
              }}
              className="rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-3 py-1.5 font-bold text-slate-900 dark:text-white"
            >
              {products.map((p) => (
                <option key={p.productId ?? p.canonicalId} value={p.productId != null ? `id:${p.productId}` : `canon:${p.canonicalId}`}>
                  {lang === 'ru' ? p.nameRu : lang === 'en' ? p.nameEn : p.nameUz} ({p.receiptCount} ta)
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-dark-800 p-1 rounded-xl font-bold">
            {[
              { id: 'month' as const, label: t('Oylik (Haftalar)', 'Месяц (Недели)', 'Monthly (Weeks)') },
              { id: 'year' as const, label: t('Yillik (12 oy)', 'Год (12 мес)', 'Yearly (12m)') },
              { id: 'multiYear' as const, label: t('Yillar oralig‘i', 'Несколько лет', 'Multi-Year') },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  mode === m.id
                    ? 'bg-white dark:bg-dark-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {mode !== 'multiYear' ? (
            <>
              <select
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-2.5 py-1.5 font-bold"
              >
                {[2024, 2025, 2026, 2027].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              {mode === 'month' && (
                <select
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  className="rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-2.5 py-1.5 font-bold"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {getMonthName(m, lang)}
                    </option>
                  ))}
                </select>
              )}
            </>
          ) : (
            <div className="flex items-center gap-1.5">
              <select
                value={startYear}
                onChange={(e) => setStartYear(Number(e.target.value))}
                className="rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-2.5 py-1.5 font-bold"
              >
                {[2023, 2024, 2025, 2026].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <span>—</span>
              <select
                value={endYear}
                onChange={(e) => setEndYear(Number(e.target.value))}
                className="rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-2.5 py-1.5 font-bold"
              >
                {[2024, 2025, 2026, 2027].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-12 text-center text-xs text-slate-400">
          <Loader2 size={28} className="animate-spin mx-auto mb-2 text-indigo-500" />
          {t('Xarid narxlari dinamikasi hisoblanmoqda...', 'Расчет динамики цен...', 'Calculating price analytics...')}
        </div>
      ) : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Vaznli o‘rtacha narx', 'Средневзвешенная цена', 'Weighted Avg Price')}</span>
              <span className="text-base font-black font-mono text-indigo-600 dark:text-indigo-400 mt-1 block">
                {fmtMoney(kpis?.weightedAvgPrice)}
              </span>
              {kpis?.isPartialPriceAverage && (
                <span className="text-[10px] text-amber-600 flex items-center gap-1 mt-0.5">
                  <AlertCircle size={10} /> {t(`Qamrov: ${kpis.pricedCoveragePercent}%`, `Покрытие: ${kpis.pricedCoveragePercent}%`, `Coverage: ${kpis.pricedCoveragePercent}%`)}
                </span>
              )}
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Eng past narx', 'Мин. цена', 'Min Price')}</span>
              <span className="text-base font-black font-mono text-emerald-600 mt-1 block">
                {fmtMoney(kpis?.minPrice)}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Eng yuqori narx', 'Макс. цена', 'Max Price')}</span>
              <span className="text-base font-black font-mono text-rose-600 mt-1 block">
                {fmtMoney(kpis?.maxPrice)}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Jami xarid miqdori', 'Объем закупок', 'Total Purchased')}</span>
              <span className="text-base font-black font-mono text-slate-900 dark:text-white mt-1 block">
                {kpis?.totalAcceptedQty != null ? `${kpis.totalAcceptedQty.toLocaleString()} ${localizeUnit(data?.selectedProduct?.unit || 'kg', lang)}` : '—'}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Tasdiqlangan summa', 'Сумма закупок', 'Verified Value')}</span>
              <span className="text-base font-black font-mono text-slate-900 dark:text-white mt-1 block">
                {fmtMoney(kpis?.verifiedPurchaseValue)}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Narx o‘zgarishi', 'Изменение цены', 'Price Change')}</span>
              <span
                className={`text-base font-black font-mono mt-1 flex items-center gap-1 ${
                  kpis?.priceChangePercent == null
                    ? 'text-slate-400'
                    : kpis.priceChangePercent > 0
                      ? 'text-rose-600'
                      : 'text-emerald-600'
                }`}
              >
                {kpis?.priceChangePercent == null ? (
                  '—'
                ) : (
                  <>
                    {kpis.priceChangePercent > 0 ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}
                    {kpis.priceChangePercent > 0 ? '+' : ''}
                    {kpis.priceChangePercent}%
                  </>
                )}
              </span>
            </div>
          </div>

          {/* Chart with horizontal scroll support for multi-year */}
          <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <TrendingUp size={16} className="text-indigo-500" />
                  {t('Vaznli o‘rtacha xarid narxi dinamikasi', 'Динамика средневзвешенной цены закупки', 'Weighted Average Purchase Price Trend')}
                </h4>
                <p className="text-[11px] text-slate-400">
                  {t(
                    'Formula: SUM(Qabul miqdori × Haqiqiy narx) / SUM(Qabul miqdori). Kelajakdagi yoki narxsiz oylar bo‘sh nuqta sifatida ko‘rsatiladi.',
                    'Формула: SUM(Кол-во × Цена) / SUM(Кол-во). Будущие периоды не заполняются.',
                    'Formula: SUM(Qty × Price) / SUM(Qty). Future/unpriced periods are left empty.'
                  )}
                </p>
              </div>
              {kpis?.unpricedDocCount > 0 && (
                <span className="text-[11px] px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 font-bold">
                  {t(
                    `${kpis.unpricedDocCount} ta kirim hujjatida tasdiqlangan narx mavjud emas`,
                    `${kpis.unpricedDocCount} документов без подтвержденной цены`,
                    `${kpis.unpricedDocCount} unpriced receipts`
                  )}
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <div style={{ minWidth: chartData.length > 14 ? `${chartData.length * 46}px` : '100%' }} className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip content={<CustomTooltip />} />
                    <Line
                      type="monotone"
                      dataKey="weightedAvgPrice"
                      stroke="#4f46e5"
                      strokeWidth={3}
                      dot={{ r: 4 }}
                      connectNulls={false}
                      name={t('O‘rtacha narx', 'Ср. цена', 'Avg Price')}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
