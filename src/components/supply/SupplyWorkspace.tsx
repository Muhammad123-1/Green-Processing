'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, BarChart3, ClipboardList, Loader2, Package, PackageSearch, Plus, X } from 'lucide-react'
import { PageHeader, PillTabs } from '@/components/common/PageKit'
import PurchaseOrderModal from '@/components/receiving/PurchaseOrderModal'
import { toast } from 'sonner'
import Link from 'next/link'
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

const TABS: Record<SupplyTabId, { icon: typeof ClipboardList; label: [string, string, string] }> = {
  requisitions: {
    icon: ClipboardList,
    label: ['Talabnomalar', 'Заявки', 'Requisitions'],
  },
  stock: {
    icon: PackageSearch,
    label: ['Qoldiq signallari', 'Сигналы остатков', 'Stock signals'],
  },
  analytics: {
    icon: BarChart3,
    label: ['Narx analitikasi', 'Аналитика цен', 'Price analytics'],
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
  const [ordering, setOrdering] = useState(false)
  // receiving: what the Zavsklad still has to weigh, and differences Supply has to settle
  const [receiving, setReceiving] = useState<{ tasks: number; discrepancies: number } | null>(null)
  const loadReceiving = useCallback(() => {
    fetch('/api/receiving', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.summary && setReceiving({ tasks: j.summary.tasks, discrepancies: j.summary.discrepancies }))
      .catch(() => {})
  }, [])
  useEffect(() => { loadReceiving() }, [loadReceiving])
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
    <div className="animate-enter space-y-5">
      <PageHeader
        chip={tr(lang, "Savdo va ta'minot", 'Торговля и снабжение', 'Trade & supply')}
        chipIcon={Package}
        title={tr(lang, "Ta'minot", 'Снабжение', 'Supply')}
        tone="blue"
        actions={
          <button
            type="button"
            onClick={() => setOrdering(true)}
            className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
          >
            <Plus size={16} /> {tr(lang, 'Yangi xarid buyurtmasi', 'Новый заказ закупа', 'New purchase order')}
          </button>
        }
      >
        <PillTabs
          value={activeTab}
          onChange={setActiveTab}
          tabs={ALL_TABS.map((id) => ({ id, label: L(TABS[id].label), icon: TABS[id].icon }))}
        />
      </PageHeader>

      {receiving && receiving.discrepancies > 0 && (
        <div className="flex flex-col gap-3 rounded-3xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/50 dark:bg-amber-950/20 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-center gap-3 text-sm text-amber-900 dark:text-amber-200">
            <AlertTriangle size={18} className="shrink-0 text-amber-600" />
            <span>
              {tr(lang, `Zavsklad tortgan ${receiving.discrepancies} ta yukda farq bor — hal qilinmaguncha omborga kirim bo'lmaydi.`, `В ${receiving.discrepancies} принятых грузах расхождение — до решения на склад не приходуется.`, `${receiving.discrepancies} received loads have a difference — not in stock until settled.`)}
            </span>
          </div>
          <Link href="/receiving" className="shrink-0 rounded-xl bg-amber-600 px-4 py-2 text-center text-sm font-bold text-white hover:bg-amber-700">
            {tr(lang, 'Farqlarni hal qilish', 'Решить расхождения', 'Settle differences')}
          </Link>
        </div>
      )}

      {ordering && (
        <PurchaseOrderModal
          onClose={() => setOrdering(false)}
          onDone={(no) => {
            setOrdering(false)
            loadReceiving()
            toast.success(tr(lang, `${no} saqlandi — Zavsklad qabul topshiriqlarida ko'radi`, `${no} сохранён — Завсклад увидит в задачах приёмки`, `${no} saved`))
          }}
        />
      )}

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
