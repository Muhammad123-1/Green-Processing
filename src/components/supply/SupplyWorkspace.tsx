'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, BarChart3, ClipboardList, Loader2, PackageSearch, X } from 'lucide-react'
import { useLanguage } from '@/components/providers/LanguageProvider'
import DateHierarchyFilter, {
  createInitialDateHierarchyValue,
  DateHierarchyFilterValue,
  getDateHierarchyEffectiveRange,
} from '@/components/director/DateHierarchyFilter'
import { formatNumberSupply, tr } from '@/lib/supplyI18n'
import { tashkentDate } from '@/lib/reportPeriod'
import SupplyShortagesContent, { type SupplyShortagesView } from './SupplyShortagesContent'
import SupplyAnalyticsTab from './SupplyAnalyticsTab'

/**
 * Supply page. Follows the real workflow:
 *   warehouse requisition (Order) → supplier assigned → supplier portal → delivered (act)
 * plus stock signals (same stock as the Products page) and price analytics from real receipts.
 */
export type SupplyTabId = 'requisitions' | 'stock' | 'analytics'

const ALL_TABS: SupplyTabId[] = ['requisitions', 'stock', 'analytics']
// Old links (?tab=overview, /supply/shortages, ...) land on the closest current tab
const LEGACY_TABS: Record<string, SupplyTabId> = {
  overview: 'requisitions',
  requests: 'requisitions',
  orders: 'requisitions',
  deliveries: 'requisitions',
  demand: 'stock',
  outOfStock: 'stock',
  suppliers: 'analytics',
  finance: 'analytics',
}

const TABS: Record<SupplyTabId, { icon: React.ReactNode; label: [string, string, string]; hint: [string, string, string] }> = {
  requisitions: {
    icon: <ClipboardList size={15} />,
    label: ['Talabnomalar', 'Заявки', 'Requisitions'],
    hint: [
      "Ombor so'rovlari → ta'minotchi biriktirish → yuborildi → yetkazildi",
      'Заявки склада → назначение поставщика → отправлено → доставлено',
      'Warehouse requests → assign supplier → sent → delivered',
    ],
  },
  stock: {
    icon: <PackageSearch size={15} />,
    label: ['Qoldiq signallari', 'Сигналы остатков', 'Stock signals'],
    hint: [
      "Tugagan yoki me'yordan kam qolgan mahsulotlar va buyurtma berish",
      'Закончившиеся и ниже нормы позиции, заказ поставщику',
      'Out-of-stock and below-minimum items, order from supplier',
    ],
  },
  analytics: {
    icon: <BarChart3 size={15} />,
    label: ['Narx analitikasi', 'Аналитика цен', 'Price analytics'],
    hint: [
      "Narxlar dinamikasi, ta'minotchilarni taqqoslash va ABC (tanlangan davr)",
      'Динамика цен, сравнение поставщиков и ABC (за период)',
      'Price trends, supplier comparison and ABC (selected period)',
    ],
  },
}

function tabFromUrl(): SupplyTabId | null {
  const t = new URLSearchParams(window.location.search).get('tab')
  if (!t) return null
  if ((ALL_TABS as string[]).includes(t)) return t as SupplyTabId
  return LEGACY_TABS[t] || null
}

export default function SupplyWorkspace({ initialTab = 'requisitions' }: { initialTab?: SupplyTabId }) {
  const { lang } = useLanguage()
  const L = (v: [string, string, string]) => tr(lang, v[0], v[1], v[2])

  const [activeTab, setActiveTabState] = useState<SupplyTabId>(initialTab)
  useEffect(() => {
    const t = tabFromUrl()
    if (t) setActiveTabState(t)
  }, [])
  const setActiveTab = useCallback((t: SupplyTabId) => {
    setActiveTabState(t)
    const url = new URL(window.location.href)
    url.pathname = '/supply'
    url.searchParams.set('tab', t)
    window.history.replaceState(null, '', url.toString())
  }, [])

  // --- price analytics (loaded only when its tab or the drill-down is open)
  const [dateFilter, setDateFilter] = useState<DateHierarchyFilterValue>(() => ({
    ...createInitialDateHierarchyValue(),
    mode: 'custom',
    customFrom: `${tashkentDate().slice(0, 4)}-01-01`,
    customTo: tashkentDate(),
  }))
  const effectiveRange = useMemo(() => getDateHierarchyEffectiveRange(dateFilter), [dateFilter])
  const [selectedCanonicalId, setSelectedCanonicalId] = useState('prod_tomato')
  const [drillDownCanonicalId, setDrillDownCanonicalId] = useState<string | null>(null)
  const [analytics, setAnalytics] = useState<any>(undefined)
  const [analyticsError, setAnalyticsError] = useState<string | null>(null)
  const [analyticsLoading, setAnalyticsLoading] = useState(false)
  const analyticsCtrl = useRef<AbortController | null>(null)

  const analyticsUrl = useMemo(() => {
    const p = new URLSearchParams()
    if (effectiveRange.from) p.set('from', effectiveRange.from)
    if (effectiveRange.to) p.set('to', effectiveRange.to)
    if (selectedCanonicalId) p.set('canonicalId', selectedCanonicalId)
    return `/api/supply/analytics?${p.toString()}`
  }, [effectiveRange.from, effectiveRange.to, selectedCanonicalId])

  const needAnalytics = activeTab === 'analytics' || !!drillDownCanonicalId
  useEffect(() => {
    if (!needAnalytics) return
    analyticsCtrl.current?.abort()
    const ctrl = new AbortController()
    analyticsCtrl.current = ctrl
    setAnalyticsLoading(true)
    setAnalyticsError(null)
    fetch(analyticsUrl, { signal: ctrl.signal })
      .then(async (res) => {
        const json = await res.json().catch(() => null)
        if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
        setAnalytics(json)
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') setAnalyticsError(err?.message || 'Yuklashda xatolik')
      })
      .finally(() => {
        if (analyticsCtrl.current === ctrl) setAnalyticsLoading(false)
      })
    return () => ctrl.abort()
  }, [needAnalytics, analyticsUrl])

  const drillDownItem = useMemo(() => {
    if (!drillDownCanonicalId || !analytics?.drillDownByProduct) return null
    return analytics.drillDownByProduct.find((d: any) => d.canonicalId === drillDownCanonicalId) || null
  }, [analytics, drillDownCanonicalId])

  return (
    <div className="space-y-4">
      {/* Header + navigation */}
      <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850">
        <div className="px-4 sm:px-5 pt-4">
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            {tr(lang, 'Ta’minot', 'Снабжение', 'Supply')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">{L(TABS[activeTab].hint)}</p>
        </div>
        <div className="mt-3 border-t border-slate-100 dark:border-dark-700 px-2 sm:px-3 py-2 flex flex-wrap items-center gap-1">
          {ALL_TABS.map((id) => {
            const active = activeTab === id
            return (
              <button
                key={id}
                type="button"
                data-tab={id}
                onClick={() => setActiveTab(id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs sm:text-[13px] font-semibold whitespace-nowrap transition ${
                  active ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-dark-800'
                }`}
              >
                {TABS[id].icon}
                {L(TABS[id].label)}
              </button>
            )
          })}
        </div>
      </div>

      {(activeTab === 'requisitions' || activeTab === 'stock') && (
        <SupplyShortagesContent view={activeTab} onViewChange={(v: SupplyShortagesView) => setActiveTab(v)} />
      )}

      {activeTab === 'analytics' && (
        <>
          <div className="flex justify-end">
            <DateHierarchyFilter value={dateFilter} onChange={setDateFilter} lang={lang} allowAllOption compact />
          </div>
          {effectiveRange.isFuture && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
              {tr(lang, 'Kelajak davr tanlandi: haqiqiy xarid natijalari bo‘sh.', 'Выбран будущий период: фактические закупки отсутствуют.', 'Future period selected: no actual purchases.')}
            </div>
          )}
          {analyticsError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300">
              {analyticsError}
            </div>
          )}
          {analytics === undefined && !analyticsError ? (
            <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 flex items-center justify-center py-20 text-slate-500 text-sm gap-2">
              <Loader2 size={18} className="animate-spin" />
              {tr(lang, 'Yuklanmoqda...', 'Загрузка...', 'Loading...')}
            </div>
          ) : analytics ? (
            <SupplyAnalyticsTab
              lang={lang}
              analytics={analytics}
              selectedCanonicalId={selectedCanonicalId}
              onSelectCanonicalId={setSelectedCanonicalId}
              onOpenDrillDown={setDrillDownCanonicalId}
            />
          ) : null}
        </>
      )}

      {/* Drill-down drawer: product -> verified acts & receipts */}
      {drillDownCanonicalId && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end" onClick={() => setDrillDownCanonicalId(null)}>
          <div
            className="bg-white dark:bg-dark-850 w-full max-w-2xl h-full overflow-y-auto p-6 space-y-5 border-l border-slate-200 dark:border-dark-700"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-indigo-500 font-semibold">
                  {tr(lang, 'Mahsulot → Akt', 'Продукт → Акт', 'Product → Acts')}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {drillDownItem ? (lang === 'ru' ? drillDownItem.nameRu : lang === 'en' ? drillDownItem.nameEn : drillDownItem.nameUz) : '—'}
                </h3>
              </div>
              <button type="button" onClick={() => setDrillDownCanonicalId(null)} className="p-1.5 rounded-lg border border-slate-200 dark:border-dark-700">
                <X size={16} />
              </button>
            </div>

            {!drillDownItem ? (
              analyticsLoading ? (
                <div className="flex items-center gap-2 text-sm text-slate-500 py-10 justify-center">
                  <Loader2 size={16} className="animate-spin" /> {tr(lang, 'Yuklanmoqda...', 'Загрузка...', 'Loading...')}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-sm text-slate-500 py-10 justify-center">
                  <AlertTriangle size={16} />
                  {tr(lang, 'Tanlangan davrda bu mahsulot bo‘yicha ma’lumot yo‘q', 'Нет данных за выбранный период', 'No data for this product in the selected period')}
                </div>
              )
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-slate-50 dark:bg-dark-800 p-3 rounded-xl">
                  <div>{tr(lang, 'Qabul hajmi:', 'Принято:', 'Accepted Qty:')} <b>{formatNumberSupply(drillDownItem.acceptedQty, lang)} {drillDownItem.unit}</b></div>
                  <div>{tr(lang, 'Tasdiqlangan qiymat:', 'Сумма:', 'Spend:')} <b>{formatNumberSupply(drillDownItem.verifiedValue, lang, 0)} UZS</b></div>
                  <div>{tr(lang, 'Vaznli o‘rt. narx:', 'Ср. цена:', 'Weighted Avg:')} <b>{formatNumberSupply(drillDownItem.weightedAvgPrice, lang, 0)}</b></div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {tr(lang, 'Tasdiqlangan aktlar va real qabul operatsiyalari', 'Подтверждённые акты и приёмки', 'Verified Acts & Source Operations')}
                  </h4>
                  <div className="overflow-x-auto border rounded-xl border-slate-200 dark:border-dark-700">
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-slate-50 dark:bg-dark-800 border-b border-slate-200 dark:border-dark-700">
                        <tr>
                          <th className="p-2">{tr(lang, 'Sana', 'Дата', 'Date')}</th>
                          <th className="p-2">{tr(lang, 'Akt / Partiya', 'Акт / Партия', 'Act / Batch')}</th>
                          <th className="p-2">{tr(lang, 'Ta’minotchi', 'Поставщик', 'Supplier')}</th>
                          <th className="p-2 text-right">{tr(lang, 'Miqdor', 'Кол-во', 'Qty')}</th>
                          <th className="p-2 text-right">{tr(lang, 'Narx', 'Цена', 'Unit Price')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-dark-700">
                        {drillDownItem.operations.map((op: any) => (
                          <tr key={op.sourceRef}>
                            <td className="p-2 font-mono">{op.date}</td>
                            <td className="p-2 font-mono">{op.actNumber || '—'} / {op.batchNumber || '—'}</td>
                            <td className="p-2">{op.supplierName || '—'}</td>
                            <td className="p-2 text-right font-mono">{op.quantity} {op.unit}</td>
                            <td className="p-2 text-right font-mono">{op.unitPrice != null ? formatNumberSupply(op.unitPrice, lang, 0) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
