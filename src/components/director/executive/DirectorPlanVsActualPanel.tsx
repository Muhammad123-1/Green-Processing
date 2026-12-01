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
import DateHierarchyFilter, {
  createInitialDateHierarchyValue,
  DateHierarchyFilterValue,
  getDateHierarchyEffectiveRange,
} from '@/components/director/DateHierarchyFilter'
import { resolveLocalizedProductName } from '@/lib/productI18n'
import { tashkentDate } from '@/lib/reportPeriod'

// Frontend-only visual preview (real DB va backend API ga ta'sir qilmaydi).
// Real DBga ulash uchun FRONTEND_PREVIEW_MODE = false qilib belgilang yoki preview blokini o'chiring.
const FRONTEND_PREVIEW_MODE = true as boolean

function buildFrontendPlanPreview(params: {
  periodMode: 'today' | 'week' | 'month' | 'year' | 'custom'
  selectedYear: number
  selectedMonth: number
  todayStr: string
}) {
  const scale =
    params.periodMode === 'today'
      ? 1
      : params.periodMode === 'week'
        ? 6
        : params.periodMode === 'month'
          ? 26
          : params.periodMode === 'year'
            ? 300
            : 12

  const monthFactor = 0.92 + ((params.selectedMonth % 5) * 0.04)
  const baseItems = [
    { canonicalId: 'prod_tomato', nameUz: 'Tomat', nameRu: 'Томат', nameEn: 'Tomato', unit: 'kg', dailyPlan: 1850, ratio: 1.07, status: 'EXCEEDED' },
    { canonicalId: 'prod_iceberg', nameUz: 'Salat Aysberg', nameRu: 'Салат Айсберг', nameEn: 'Iceberg Lettuce', unit: 'kg', dailyPlan: 1250, ratio: 1.02, status: 'ACHIEVED' },
    { canonicalId: 'prod_cabbage', nameUz: 'Oq boshli karam', nameRu: 'Капуста белокочанная', nameEn: 'White Cabbage', unit: 'kg', dailyPlan: 620, ratio: 0.94, status: 'IN_PROGRESS' },
    { canonicalId: 'prod_onion', nameUz: 'Oq salat piyozi', nameRu: 'Лук салатный белый', nameEn: 'White Salad Onion', unit: 'kg', dailyPlan: 280, ratio: 0.84, status: 'BEHIND' },
    { canonicalId: 'prod_carrot', nameUz: 'Sabzi', nameRu: 'Морковь', nameEn: 'Carrot', unit: 'kg', dailyPlan: 190, ratio: 1.05, status: 'EXCEEDED' },
    { canonicalId: 'prod_rukkola', nameUz: 'Rukkola', nameRu: 'Руккола', nameEn: 'Arugula', unit: 'kg', dailyPlan: 85, ratio: 0.78, status: 'BEHIND' },
    { canonicalId: 'prod_spinach', nameUz: 'Shpinat', nameRu: 'Шпинат', nameEn: 'Spinach', unit: 'kg', dailyPlan: 70, ratio: 1.0, status: 'ACHIEVED' },
    { canonicalId: 'prod_lemon', nameUz: 'Limon', nameRu: 'Лимон', nameEn: 'Lemon', unit: 'kg', dailyPlan: 55, ratio: 0.91, status: 'IN_PROGRESS' },
    { canonicalId: 'pkg_box_general', nameUz: 'Karton qutilar', nameRu: 'Коробки картонные', nameEn: 'Cardboard Boxes', unit: 'dona', dailyPlan: 420, ratio: 1.04, status: 'EXCEEDED' },
  ]

  const rows = baseItems.map((item) => {
    const plannedQty = Math.round(item.dailyPlan * scale)
    const actualQty = Math.round(plannedQty * item.ratio * monthFactor)
    const variance = actualQty - plannedQty
    const achievementPercent = plannedQty > 0 ? Math.round((actualQty / plannedQty) * 1000) / 10 : 0
    return {
      canonicalId: item.canonicalId,
      productId: null,
      productName: item.nameRu,
      nameUz: item.nameUz,
      nameRu: item.nameRu,
      nameEn: item.nameEn,
      unit: item.unit,
      plannedQty,
      actualQty,
      variance,
      achievementPercent,
      status: variance >= 0 ? (achievementPercent >= 103 ? 'EXCEEDED' : 'ACHIEVED') : achievementPercent >= 90 ? 'IN_PROGRESS' : 'BEHIND',
    }
  })

  const kgRows = rows.filter((r) => r.unit === 'kg')
  const donaRows = rows.filter((r) => r.unit === 'dona')
  const kgTotalPlan = kgRows.reduce((s, r) => s + r.plannedQty, 0)
  const kgActual = kgRows.reduce((s, r) => s + r.actualQty, 0)
  const donaTotalPlan = donaRows.reduce((s, r) => s + r.plannedQty, 0)

  const seriesCount = params.periodMode === 'today' ? 1 : params.periodMode === 'week' ? 6 : params.periodMode === 'month' ? 6 : params.periodMode === 'year' ? 12 : 7
  const chartSeries = Array.from({ length: seriesCount }, (_, i) => {
    const idx = i + 1
    const baseDaily = 4400 * (params.periodMode === 'year' ? 25 : params.periodMode === 'month' ? 4 : 1)
    const wave = 0.88 + ((i % 4) * 0.08)
    const plannedQty = Math.round(baseDaily)
    const actualQty = Math.round(baseDaily * wave * monthFactor)
    const prefixUz = params.periodMode === 'year' ? `${idx}-oy` : params.periodMode === 'month' ? `${idx * 5}-kun` : `${idx}-kun`
    const prefixRu = params.periodMode === 'year' ? `${idx}-мес` : params.periodMode === 'month' ? `${idx * 5}-й д.` : `${idx}-й д.`
    const prefixEn = params.periodMode === 'year' ? `M${idx}` : params.periodMode === 'month' ? `Day ${idx * 5}` : `Day ${idx}`
    return {
      labelUz: prefixUz,
      labelRu: prefixRu,
      labelEn: prefixEn,
      plannedQty,
      actualQty,
    }
  })

  return {
    success: true,
    isFrontendPreview: true,
    summary: {
      rows,
      chartSeries,
      kpisByUnit: {
        kg: {
          totalPlan: kgTotalPlan,
          comparablePlanToDate: kgTotalPlan,
          actualOutput: kgActual,
          achievementPercent: kgTotalPlan > 0 ? Math.round((kgActual / kgTotalPlan) * 1000) / 10 : 0,
          variance: kgActual - kgTotalPlan,
          remainingPlan: Math.max(0, kgTotalPlan - kgActual),
          behindCount: kgRows.filter((r) => r.status === 'BEHIND').length,
        },
        dona: {
          totalPlan: donaTotalPlan,
        },
      },
    },
  }
}

interface Props {
  lang: string
}

export default function DirectorPlanVsActualPanel({ lang }: Props) {
  const t = (uz: string, ru: string, en: string) => (lang === 'ru' ? ru : lang === 'en' ? en : uz)
  const todayStr = tashkentDate()

  const [periodMode, setPeriodMode] = useState<'today' | 'week' | 'month' | 'year' | 'custom'>('month')
  const [selectedYear, setSelectedYear] = useState(() => Number(todayStr.slice(0, 4)))
  const [selectedMonth, setSelectedMonth] = useState(() => Number(todayStr.slice(5, 7)))
  const [dateFilter, setDateFilter] = useState<DateHierarchyFilterValue>(() => createInitialDateHierarchyValue(todayStr))
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      if (FRONTEND_PREVIEW_MODE) {
        setData(
          buildFrontendPlanPreview({
            periodMode,
            selectedYear,
            selectedMonth,
            todayStr,
          })
        )
        return
      }

      const p = new URLSearchParams()
      if (periodMode === 'today') {
        p.set('period', 'today')
      } else if (periodMode === 'week') {
        p.set('period', 'week')
      } else if (periodMode === 'month') {
        const mm = String(selectedMonth).padStart(2, '0')
        const lastDay = new Date(Date.UTC(selectedYear, selectedMonth, 0)).getUTCDate()
        p.set('from', `${selectedYear}-${mm}-01`)
        p.set('to', `${selectedYear}-${mm}-${String(lastDay).padStart(2, '0')}`)
        p.set('period', 'month')
      } else if (periodMode === 'year') {
        p.set('from', `${selectedYear}-01-01`)
        p.set('to', `${selectedYear}-12-31`)
        p.set('period', 'year')
      } else {
        const eff = getDateHierarchyEffectiveRange(dateFilter, todayStr)
        if (eff.from) p.set('from', eff.from)
        if (eff.to) p.set('to', eff.to)
        p.set('period', 'custom')
      }

      const res = await fetch(`/api/production/plans?${p.toString()}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Ma’lumot yuklanmadi')
      setData(json)
    } catch (err: any) {
      toast.error(err?.message || t('Yuklashda xatolik', 'Ошибка загрузки', 'Load error'))
    } finally {
      setLoading(false)
    }
  }, [periodMode, selectedYear, selectedMonth, dateFilter, todayStr])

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
      {/* Controls */}
      <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-dark-800 p-1 rounded-xl text-xs font-bold">
          {[
            { id: 'today' as const, label: t('Bugun', 'Сегодня', 'Today') },
            { id: 'week' as const, label: t('Hafta', 'Неделя', 'Week') },
            { id: 'month' as const, label: t('Oy', 'Месяц', 'Month') },
            { id: 'year' as const, label: t('Yil', 'Год', 'Year') },
            { id: 'custom' as const, label: t('Sana / Oraliq', 'Дата / Период', 'Date / Range') },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setPeriodMode(m.id)}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                periodMode === m.id
                  ? 'bg-white dark:bg-dark-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {FRONTEND_PREVIEW_MODE && (
            <span className="px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 text-amber-700 dark:text-amber-300 font-bold text-[11px]">
              {t('Demo ko‘rinish — faqat frontend', 'Демо-вид — только фронтенд', 'Preview mode — frontend only')}
            </span>
          )}
          {(periodMode === 'month' || periodMode === 'year') && (
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-3 py-1.5 font-bold"
            >
              {[2024, 2025, 2026, 2027].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          )}
          {periodMode === 'month' && (
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-3 py-1.5 font-bold"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {String(m).padStart(2, '0')}
                </option>
              ))}
            </select>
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

      {periodMode === 'custom' && (
        <DateHierarchyFilter value={dateFilter} onChange={setDateFilter} lang={lang} compact />
      )}

      {loading ? (
        <div className="p-12 text-center text-xs text-slate-400">
          <Loader2 size={28} className="animate-spin mx-auto mb-2 text-indigo-500" />
          {t('Reja va haqiqiy natijalar yuklanmoqda...', 'Загрузка план/факт...', 'Loading Plan vs Actual...')}
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Jami reja (kg)', 'Общий план (кг)', 'Total Plan (kg)')}</span>
              <span className="text-lg font-black font-mono text-slate-900 dark:text-white mt-1 block">
                {kgKpi ? `${kgKpi.totalPlan.toLocaleString()} kg` : '—'}
              </span>
              {kgKpi && kgKpi.comparablePlanToDate !== kgKpi.totalPlan && (
                <span className="text-[10px] text-slate-400 block">
                  {t('Bugungacha:', 'На сегодня:', 'To date:')} {kgKpi.comparablePlanToDate.toLocaleString()} kg
                </span>
              )}
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Haqiqiy natija (kg)', 'Факт (кг)', 'Actual Output (kg)')}</span>
              <span className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400 mt-1 block">
                {kgKpi?.actualOutput != null ? `${kgKpi.actualOutput.toLocaleString()} kg` : '—'}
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
                {kgKpi?.variance != null ? `${kgKpi.variance > 0 ? '+' : ''}${kgKpi.variance.toLocaleString()} kg` : '—'}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Qolgan reja', 'Остаток плана', 'Remaining')}</span>
              <span className="text-lg font-black font-mono text-amber-600 dark:text-amber-400 mt-1 block">
                {kgKpi ? `${kgKpi.remainingPlan.toLocaleString()} kg` : '—'}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Bajarilmaganlar', 'Отстающие позиции', 'Behind Plan')}</span>
              <span className="text-lg font-black font-mono text-rose-600 dark:text-rose-400 mt-1 block">
                {kgKpi?.behindCount ?? 0} {t('ta', 'поз.', 'items')}
              </span>
              {donaKpi && (
                <span className="text-[10px] text-slate-400 block">
                  {t('Dona reja:', 'План (шт):', 'Pcs plan:')} {donaKpi.totalPlan.toLocaleString()} dona
                </span>
              )}
            </div>
          </div>

          {/* Chart */}
          {chartSeries.length > 0 && (
            <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl p-5 shadow-sm">
              <h4 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <BarChart3 size={16} className="text-indigo-500" />
                {t('Kunlik reja — ishlab chiqarish (kg)', 'Дневной план — производство (кг)', 'Daily Plan — Production (kg)')}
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
                      <th className="p-3.5 text-right">{t('Haqiqiy natija', 'Факт', 'Actual')}</th>
                      <th className="p-3.5 text-right">{t('Farq', 'Разница', 'Variance')}</th>
                      <th className="p-3.5 text-right">{t('Bajarilish %', 'Выполнение %', 'Achievement %')}</th>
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
                          {r.plannedQty > 0 ? `${r.plannedQty.toLocaleString()} ${r.unit}` : '—'}
                        </td>
                        <td className="p-3.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {r.actualQty != null ? `${r.actualQty.toLocaleString()} ${r.unit}` : '—'}
                        </td>
                        <td className="p-3.5 text-right font-mono">
                          {r.variance != null ? `${r.variance > 0 ? '+' : ''}${r.variance.toLocaleString()} ${r.unit}` : '—'}
                        </td>
                        <td className="p-3.5 text-right font-mono font-black">
                          {r.achievementPercent != null ? `${r.achievementPercent}%` : '—'}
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
