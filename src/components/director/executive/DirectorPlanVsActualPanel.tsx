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

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const p = new URLSearchParams({
        from: span.from,
        to: span.to,
        period: kind === 'month' ? 'month' : kind === 'year' ? 'year' : 'custom',
      })

      const res = await fetch(`/api/production/plans?${p.toString()}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Ma’lumot yuklanmadi')
      setData(json)
    } catch (err: any) {
      toast.error(err?.message || t('Yuklashda xatolik', 'Ошибка загрузки', 'Load error'))
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, span.from, span.to])

  useEffect(() => {
    loadData()
  }, [loadData])

  const summary = data?.summary
  const kgKpi = summary?.kpisByUnit?.kg
  const donaKpi = summary?.kpisByUnit?.dona
  const rows: any[] = summary?.rows || []
  const chartSeries: any[] = summary?.chartSeries || []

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
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200">
        {t(
          "«Taxminiy reja» — kiritilgan reja emas: har bir mahsulot uchun oldingi 4 haftaning xuddi shu hafta kunidagi o'rtacha ishlab chiqarishi (kunlik hisobotlardan). Kelajakdagi kunlar uchun oxirgi 4 hafta olinadi.",
          '«Ориентировочный план» — не введённый план: для каждого продукта средний выпуск в тот же день недели за 4 предыдущие недели (по дневным отчётам). Для будущих дней берутся последние 4 недели.',
          'The estimated plan is not an entered plan: for each product, the average output on the same weekday of the previous 4 weeks (from the daily reports). Days ahead use the latest 4 weeks.'
        )}
      </div>

      {loading ? (
        <div className="p-12 text-center text-xs text-slate-400">
          <Loader2 size={28} className="animate-spin mx-auto mb-2 text-indigo-500" />
          {t('Reja va haqiqiy natijalar yuklanmoqda...', 'Загрузка план/факт...', 'Loading Plan vs Actual...')}
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Jami reja', 'Общий план', 'Total Plan')} ({localizeUnit('kg', lang)})</span>
              <span className="text-lg font-black font-mono text-slate-900 dark:text-white mt-1 block">
                {kgKpi ? `${kgKpi.totalPlan.toLocaleString()} ${localizeUnit('kg', lang)}` : '—'}
              </span>
              {kgKpi && kgKpi.comparablePlanToDate !== kgKpi.totalPlan && (
                <span className="text-[10px] text-slate-400 block">
                  {t('Bugungacha:', 'На сегодня:', 'To date:')} {kgKpi.comparablePlanToDate.toLocaleString()} {localizeUnit('kg', lang)}
                </span>
              )}
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50">
              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 uppercase block">{t('Taxminiy reja', 'Ориент. план', 'Estimated plan')} ({localizeUnit('kg', lang)})</span>
              <span className="text-lg font-black font-mono text-amber-700 dark:text-amber-300 mt-1 block">
                {kgKpi?.estimatedTotal != null ? `${kgKpi.estimatedTotal.toLocaleString()} ${localizeUnit('kg', lang)}` : '—'}
              </span>
              {kgKpi?.estAchievementPercent != null && (
                <span className="text-[10px] text-amber-700/80 dark:text-amber-300/80 block">
                  {t('Bajarildi:', 'Выполнено:', 'Done:')} {kgKpi.estAchievementPercent}%
                  {kgKpi.estimatedToDate !== kgKpi.estimatedTotal ? ` (${t('bugungacha', 'на сегодня', 'to date')})` : ''}
                </span>
              )}
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Haqiqiy natija', 'Факт', 'Actual Output')} ({localizeUnit('kg', lang)})</span>
              <span className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400 mt-1 block">
                {kgKpi?.actualOutput != null ? `${kgKpi.actualOutput.toLocaleString()} ${localizeUnit('kg', lang)}` : '—'}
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
                {kgKpi?.variance != null ? `${kgKpi.variance > 0 ? '+' : ''}${kgKpi.variance.toLocaleString()} ${localizeUnit('kg', lang)}` : '—'}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Qolgan reja', 'Остаток плана', 'Remaining')}</span>
              <span className="text-lg font-black font-mono text-amber-600 dark:text-amber-400 mt-1 block">
                {kgKpi ? `${kgKpi.remainingPlan.toLocaleString()} ${localizeUnit('kg', lang)}` : '—'}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Bajarilmaganlar', 'Отстающие позиции', 'Behind Plan')}</span>
              <span className="text-lg font-black font-mono text-rose-600 dark:text-rose-400 mt-1 block">
                {kgKpi?.behindCount ?? 0} {t('ta', 'поз.', 'items')}
              </span>
              {donaKpi && (
                <span className="text-[10px] text-slate-400 block">
                  {t('Dona reja:', 'План (шт):', 'Pcs plan:')} {donaKpi.totalPlan.toLocaleString()} {localizeUnit('dona', lang)}
                </span>
              )}
            </div>
          </div>

          {/* Chart */}
          {chartSeries.length > 0 && (
            <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl p-5 shadow-sm">
              <h4 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <BarChart3 size={16} className="text-indigo-500" />
                {t('Reja, taxminiy reja va ishlab chiqarish (kg)', 'План, ориент. план и производство (кг)', 'Plan, estimated plan and production (kg)')}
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
                    <Bar dataKey="plannedQty" name={t('Reja (kg)', 'План (кг)', 'Plan (kg)')} fill="#6366f1" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="estimatedQty" name={t('Taxminiy reja (kg)', 'Ориент. план (кг)', 'Estimated plan (kg)')} fill="#f59e0b" fillOpacity={0.55} radius={[6, 6, 0, 0]} />
                    <Bar dataKey="actualQty" name={t('Amalda (kg)', 'Выполнение (кг)', 'Output (kg)')} fill="#10b981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Product Table */}
          <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl overflow-hidden shadow-sm">
            <div className="p-4 border-b border-slate-200 dark:border-dark-800 flex items-center justify-between">
              <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Target size={16} className="text-emerald-500" />
                {t('Mahsulotlar kesimida kunlik reja', 'Дневной план по продукции', 'Daily Plan by Product')}
              </h4>
            </div>
            {rows.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400">
                {t(
                  'Tanlangan davr uchun reja yoki tasdiqlangan tayyor mahsulot chiqimi topilmadi.',
                  'За выбранный период нет планов или подтвержденного выпуска готовой продукции.',
                  'No plans or verified finished goods output found for this period.'
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-dark-800 text-slate-500 font-bold uppercase border-b border-slate-200 dark:border-dark-750">
                    <tr>
                      <th className="p-3.5">{t('Mahsulot', 'Продукт', 'Product')}</th>
                      <th className="p-3.5 text-right">{t('Reja', 'План', 'Plan')}</th>
                      <th className="p-3.5 text-right text-amber-700 dark:text-amber-300">{t('Taxminiy reja', 'Ориент. план', 'Est. plan')}</th>
                      <th className="p-3.5 text-right">{t('Haqiqiy natija', 'Факт', 'Actual')}</th>
                      <th className="p-3.5 text-right">{t('Farq', 'Разница', 'Variance')}</th>
                      <th className="p-3.5 text-right">{t('Bajarilish %', 'Выполнение %', 'Achievement %')}</th>
                      <th className="p-3.5 text-right text-amber-700 dark:text-amber-300">{t('Taxminiyga nisbatan', 'К ориент. плану', 'vs estimate')}</th>
                      <th className="p-3.5 text-center">{t('Holat', 'Статус', 'Status')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-dark-800">
                    {rows.map((r, idx) => (
                      <tr key={`${r.canonicalId}-${r.unit}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-dark-800/40">
                        <td className="p-3.5 font-bold text-slate-900 dark:text-white">
                          {resolveLocalizedProductName({
                            productId: r.productId,
                            rawName: r.productName,
                            nameUz: r.nameUz,
                            nameRu: r.nameRu,
                            nameEn: r.nameEn,
                            lang,
                          })}
                        </td>
                        <td className="p-3.5 text-right font-mono">
                          {r.plannedQty > 0 ? `${r.plannedQty.toLocaleString()} ${localizeUnit(r.unit, lang)}` : '—'}
                        </td>
                        <td className="p-3.5 text-right font-mono text-amber-700 dark:text-amber-300">
                          {r.estimatedQty != null ? `${r.estimatedQty.toLocaleString()} ${localizeUnit(r.unit, lang)}` : '—'}
                        </td>
                        <td className="p-3.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {r.actualQty != null ? `${r.actualQty.toLocaleString()} ${localizeUnit(r.unit, lang)}` : '—'}
                        </td>
                        <td className="p-3.5 text-right font-mono">
                          {r.variance != null ? `${r.variance > 0 ? '+' : ''}${r.variance.toLocaleString()} ${localizeUnit(r.unit, lang)}` : '—'}
                        </td>
                        <td className="p-3.5 text-right font-mono font-black">
                          {r.achievementPercent != null ? `${r.achievementPercent}%` : '—'}
                        </td>
                        <td className="p-3.5 text-right font-mono text-amber-700 dark:text-amber-300">
                          {r.estAchievementPercent != null ? `${r.estAchievementPercent}%` : '—'}
                        </td>
                        <td className="p-3.5 text-center">{statusBadge(r.status)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
