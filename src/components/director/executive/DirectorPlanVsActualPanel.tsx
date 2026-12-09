'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Target,
  TrendingUp,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { toast } from 'sonner'
import PeriodPicker, { periodTitle, usePeriodSelection } from '@/components/director/PeriodPicker'
import { resolveLocalizedProductName } from '@/lib/productI18n'
import { tashkentDate } from '@/lib/reportPeriod'
import { localizeUnit } from '@/lib/units'

const PRODUCT_KEY = 'gp.director.planProduct'

interface Props {
  lang: string
}

export default function DirectorPlanVsActualPanel({ lang }: Props) {
  const t = (uz: string, ru: string, en: string) => (lang === 'ru' ? ru : lang === 'en' ? en : uz)
  const todayStr = tashkentDate()

  const lng = (lang === 'ru' || lang === 'en' ? lang : 'uz') as 'uz' | 'ru' | 'en'
  const thisYear = Number(todayStr.slice(0, 4))
  // the director panel's period chooser; plans may look ahead to the end of next year
  const { kind, sel, choose, span } = usePeriodSelection('gp.director.planPeriod', todayStr, 'month')
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  // one product at a time (no factory totals); the last choice is remembered
  const [product, setProduct] = useState<string>(() => {
    try {
      return typeof window !== 'undefined' ? localStorage.getItem(PRODUCT_KEY) || '' : ''
    } catch {
      return ''
    }
  })
  const pickProduct = (id: string) => {
    setProduct(id)
    try {
      localStorage.setItem(PRODUCT_KEY, id)
    } catch {}
  }

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const p = new URLSearchParams({
        from: span.from,
        to: span.to,
        period: kind === 'month' ? 'month' : kind === 'year' ? 'year' : 'custom',
      })
      if (product) p.set('product', product)

      const res = await fetch(`/api/production/plans?${p.toString()}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Ma’lumot yuklanmadi')
      setData(json)
      // no product yet, or one with nothing in this period: the first product that has a plan, estimate or output
      const options: any[] = json.productOptions || []
      if (options.length && !options.some((o) => o.canonicalId === product)) pickProduct(options[0].canonicalId)
    } catch (err: any) {
      toast.error(err?.message || t('Yuklashda xatolik', 'Ошибка загрузки', 'Load error'))
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, span.from, span.to, product])

  useEffect(() => {
    loadData()
  }, [loadData])

  const options: any[] = data?.productOptions || []
  const chosen = options.find((o) => o.canonicalId === product) || null
  const summary = chosen ? data?.summary : null
  const unit: string = (chosen?.unit || 'kg').toLowerCase()
  const u = localizeUnit(unit, lang)
  const kgKpi = summary?.kpisByUnit?.[unit]
  const row: any = (summary?.rows || [])[0] || null
  const chartSeries: any[] = summary?.chartSeries || []
  const nameOf = (o: any) =>
    resolveLocalizedProductName({ productId: o.productId, rawName: o.productName, nameUz: o.nameUz, nameRu: o.nameRu, nameEn: o.nameEn, lang })
  const bucketName = (c: any) => (lang === 'ru' ? c.labelRu : lang === 'en' ? c.labelEn : c.labelUz)
  const pctOf = (a: number | null, b: number | null) => (a != null && b != null && b > 0 ? `${Math.round((a / b) * 1000) / 10}%` : '—')
  const qty = (v: number | null | undefined) => (v == null ? '—' : `${v.toLocaleString()} ${u}`)

  const statusBadge = (status: string) => {
    const map: Record<string, { label: string; cls: string }> = {
      ACHIEVED: {
        label: t('Reja bajarilgan', 'План выполнен', 'Achieved'),
        cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
      },
      EXCEEDED: {
        label: t('Rejadan ortiq bajarilgan', 'Перевыполнен', 'Exceeded'),
        cls: 'bg-teal-100 text-teal-800 dark:bg-teal-950/50 dark:text-teal-300',
      },
      BEHIND: {
        label: t('Reja bajarilmagan', 'Отставание', 'Behind'),
        cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300',
      },
      IN_PROGRESS: {
        label: t('Davr davom etmoqda', 'Период идет', 'In progress'),
        cls: 'bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300',
      },
      NO_PLAN: {
        label: t('Reja kiritilmagan', 'План не задан', 'No plan'),
        cls: 'bg-slate-100 text-slate-600 dark:bg-dark-800 dark:text-slate-400',
      },
      INSUFFICIENT_DATA: {
        label: t('Ma’lumot yetarli emas', 'Мало данных', 'Insufficient data'),
        cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
      },
    }
    const cfg = map[status] || map.INSUFFICIENT_DATA
    return <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${cfg.cls}`}>{cfg.label}</span>
  }

  return (
    <div className="space-y-5">
      {/* Period */}
      <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <PeriodPicker kind={kind} sel={sel} onChoose={choose} today={todayStr} firstYear={2025} lang={lng} maxDate={`${thisYear + 1}-12-31`} />
          <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">{periodTitle(kind, sel, todayStr, lng)}</span>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={chosen ? product : ''}
            onChange={(e) => e.target.value && pickProduct(e.target.value)}
            className="min-w-[220px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-800 shadow-sm focus:border-indigo-500 focus:outline-none dark:border-dark-700 dark:bg-dark-850 dark:text-white"
          >
            {!chosen && <option value="">{t('— Mahsulotni tanlang —', '— Выберите продукт —', '— Choose a product —')}</option>}
            {options.map((o) => (
              <option key={o.canonicalId} value={o.canonicalId}>{nameOf(o)}</option>
            ))}
          </select>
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

      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200">
        {t(
          "«Taxminiy reja» — kiritilgan reja emas: shu mahsulotning oldingi 4 haftaning xuddi shu hafta kunidagi o'rtacha ishlab chiqarishi (kunlik hisobotlardan). Kelajakdagi kunlar uchun oxirgi 4 hafta olinadi.",
          '«Ориентировочный план» — не введённый план: средний выпуск в тот же день недели за 4 предыдущие недели (по дневным отчётам). Для будущих дней берутся последние 4 недели.',
          'The estimated plan is not an entered plan: the product\'s average output on the same weekday of the previous 4 weeks (from the daily reports). Days ahead use the latest 4 weeks.'
        )}
      </div>

      {loading ? (
        <div className="p-12 text-center text-xs text-slate-400">
          <Loader2 size={28} className="animate-spin mx-auto mb-2 text-indigo-500" />
          {t('Reja va haqiqiy natijalar yuklanmoqda...', 'Загрузка план/факт...', 'Loading Plan vs Actual...')}
        </div>
      ) : !chosen ? (
        <div className="p-10 text-center text-xs text-slate-400 bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl">
          {t(
            'Tanlangan davr uchun hech bir mahsulotda reja, taxminiy reja yoki ishlab chiqarish yo‘q.',
            'За выбранный период ни по одному продукту нет плана, ориентира или выпуска.',
            'No product has a plan, an estimate or output in this period.'
          )}
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Jami reja', 'Общий план', 'Total Plan')} ({u})</span>
              <span className="text-lg font-black font-mono text-slate-900 dark:text-white mt-1 block">
                {kgKpi ? `${kgKpi.totalPlan.toLocaleString()} ${u}` : '—'}
              </span>
              {kgKpi && kgKpi.comparablePlanToDate !== kgKpi.totalPlan && (
                <span className="text-[10px] text-slate-400 block">
                  {t('Bugungacha:', 'На сегодня:', 'To date:')} {kgKpi.comparablePlanToDate.toLocaleString()} {u}
                </span>
              )}
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50">
              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 uppercase block">{t('Taxminiy reja', 'Ориент. план', 'Estimated plan')} ({u})</span>
              <span className="text-lg font-black font-mono text-amber-700 dark:text-amber-300 mt-1 block">
                {kgKpi?.estimatedTotal != null ? `${kgKpi.estimatedTotal.toLocaleString()} ${u}` : '—'}
              </span>
              {kgKpi?.estAchievementPercent != null && (
                <span className="text-[10px] text-amber-700/80 dark:text-amber-300/80 block">
                  {t('Bajarildi:', 'Выполнено:', 'Done:')} {kgKpi.estAchievementPercent}%
                  {kgKpi.estimatedToDate !== kgKpi.estimatedTotal ? ` (${t('bugungacha', 'на сегодня', 'to date')})` : ''}
                </span>
              )}
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Haqiqiy natija', 'Факт', 'Actual Output')} ({u})</span>
              <span className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400 mt-1 block">
                {kgKpi?.actualOutput != null ? `${kgKpi.actualOutput.toLocaleString()} ${u}` : '—'}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Bajarilish %', 'Выполнение %', 'Achievement %')}</span>
              <span className="text-lg font-black font-mono text-indigo-600 dark:text-indigo-400 mt-1 block">
                {kgKpi?.achievementPercent != null ? `${kgKpi.achievementPercent}%` : '—'}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Rejadan farq', 'Отклонение', 'Variance')}</span>
              <span
                className={`text-lg font-black font-mono mt-1 block ${
                  (kgKpi?.variance ?? 0) >= 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {kgKpi?.variance != null ? `${kgKpi.variance > 0 ? '+' : ''}${kgKpi.variance.toLocaleString()} ${u}` : '—'}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Qolgan reja', 'Остаток плана', 'Remaining')}</span>
              <span className="text-lg font-black font-mono text-amber-600 dark:text-amber-400 mt-1 block">
                {kgKpi ? `${kgKpi.remainingPlan.toLocaleString()} ${u}` : '—'}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Holat', 'Статус', 'Status')}</span>
              <div className="mt-2">{row ? statusBadge(row.status) : '—'}</div>
            </div>
          </div>

          {/* Chart */}
          {chartSeries.length > 0 && (
            <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl p-5 shadow-sm">
              <h4 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <BarChart3 size={16} className="text-indigo-500" />
                {t('Reja, taxminiy reja va ishlab chiqarish', 'План, ориент. план и производство', 'Plan, estimated plan and production')} · {nameOf(chosen)} ({u})
              </h4>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartSeries.map((c) => ({
                      ...c,
                      name: lang === 'ru' ? c.labelRu : lang === 'en' ? c.labelEn : c.labelUz,
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#1e293b',
                        borderColor: '#334155',
                        borderRadius: '12px',
                        color: '#fff',
                        fontSize: '12px',
                      }}
                      itemStyle={{ color: '#f8fafc', fontWeight: 600 }}
                      labelStyle={{ color: '#ffffff', fontWeight: 700, marginBottom: '4px' }}
                    />
                    <Legend />
                    <Bar dataKey="plannedQty" name={t('Reja', 'План', 'Plan')} fill="#6366f1" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="estimatedQty" name={t('Taxminiy reja', 'Ориент. план', 'Estimated plan')} fill="#f59e0b" fillOpacity={0.55} radius={[6, 6, 0, 0]} />
                    <Bar dataKey="actualQty" name={t('Amalda', 'Выполнение', 'Output')} fill="#10b981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* The product by period */}
          <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl overflow-hidden shadow-sm">
            <div className="p-4 border-b border-slate-200 dark:border-dark-800 flex items-center justify-between">
              <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Target size={16} className="text-emerald-500" />
                {nameOf(chosen)} — {t('davr bo‘yicha', 'по периодам', 'by period')}
              </h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-dark-800 text-slate-500 font-bold uppercase border-b border-slate-200 dark:border-dark-750">
                  <tr>
                    <th className="p-3.5">{t('Davr', 'Период', 'Period')}</th>
                    <th className="p-3.5 text-right">{t('Reja', 'План', 'Plan')}</th>
                    <th className="p-3.5 text-right text-amber-700 dark:text-amber-300">{t('Taxminiy reja', 'Ориент. план', 'Est. plan')}</th>
                    <th className="p-3.5 text-right">{t('Haqiqiy natija', 'Факт', 'Actual')}</th>
                    <th className="p-3.5 text-right">{t('Bajarilish %', 'Выполнение %', 'Achievement %')}</th>
                    <th className="p-3.5 text-right text-amber-700 dark:text-amber-300">{t('Taxminiyga nisbatan', 'К ориент. плану', 'vs estimate')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-dark-800">
                  {chartSeries.map((c) => (
                    <tr key={c.key} className="hover:bg-slate-50/70 dark:hover:bg-dark-800/40">
                      <td className="p-3.5 font-bold text-slate-900 dark:text-white">{bucketName(c)}</td>
                      <td className="p-3.5 text-right font-mono">{c.plannedQty > 0 ? qty(c.plannedQty) : '—'}</td>
                      <td className="p-3.5 text-right font-mono text-amber-700 dark:text-amber-300">{qty(c.estimatedQty)}</td>
                      <td className="p-3.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">{qty(c.actualQty)}</td>
                      <td className="p-3.5 text-right font-mono font-black">{pctOf(c.actualQty, c.plannedQty)}</td>
                      <td className="p-3.5 text-right font-mono text-amber-700 dark:text-amber-300">{c.from > todayStr ? '—' : pctOf(c.actualQty, c.estimatedQty)}</td>
                    </tr>
                  ))}
                </tbody>
                {row && (
                  <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900 dark:border-dark-700 dark:bg-dark-850 dark:text-white">
                    <tr>
                      <td className="p-3.5">{t('Jami', 'Итого', 'Total')}</td>
                      <td className="p-3.5 text-right font-mono">{row.plannedQty > 0 ? qty(row.plannedQty) : '—'}</td>
                      <td className="p-3.5 text-right font-mono text-amber-700 dark:text-amber-300">{qty(row.estimatedQty)}</td>
                      <td className="p-3.5 text-right font-mono text-emerald-600 dark:text-emerald-400">{qty(row.actualQty)}</td>
                      <td className="p-3.5 text-right font-mono">{row.achievementPercent != null ? `${row.achievementPercent}%` : '—'}</td>
                      <td className="p-3.5 text-right font-mono text-amber-700 dark:text-amber-300">{row.estAchievementPercent != null ? `${row.estAchievementPercent}%` : '—'}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
