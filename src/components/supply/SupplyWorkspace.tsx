'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  ChevronRight,
  ClipboardList,
  DollarSign,
  ExternalLink,
  Layers,
  Loader2,
  PackageCheck,
  RefreshCw,
  Search,
  ShoppingCart,
  Truck,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import DateHierarchyFilter, {
  createInitialDateHierarchyValue,
  DateHierarchyFilterValue,
  getDateHierarchyEffectiveRange,
} from '@/components/director/DateHierarchyFilter'
import { SUPPLY_TAB_LABELS, formatNumberSupply, tr } from '@/lib/supplyI18n'
import { tashkentDate } from '@/lib/reportPeriod'
import {
  SupplyDemandTab,
  SupplyOrdersTab,
  SupplyOverviewTab,
  SupplyRequestsTab,
} from './SupplyProcurementTabs'
import {
  SupplyAnalyticsTab,
  SupplyDeliveriesTab,
  SupplyFinanceTab,
  SupplySuppliersTab,
} from './SupplyOperationsTabs'

export type SupplyTabId =
  | 'overview'
  | 'demand'
  | 'requests'
  | 'orders'
  | 'suppliers'
  | 'deliveries'
  | 'analytics'
  | 'finance'

/** Data sources of the workspace. Each tab loads only what it needs. */
type ResKey =
  | 'overview'
  | 'demand'
  | 'requests'
  | 'orders'
  | 'deliveries'
  | 'analytics'
  | 'finance'
  | 'products'
  | 'supplierDirectory'

const TAB_NEEDS: Record<SupplyTabId, ResKey[]> = {
  overview: ['overview'],
  demand: ['demand', 'products', 'supplierDirectory'],
  requests: ['requests', 'products', 'supplierDirectory'],
  orders: ['orders', 'products', 'supplierDirectory'],
  deliveries: ['deliveries'],
  suppliers: ['analytics', 'products'],
  analytics: ['analytics', 'products'],
  finance: ['finance'],
}

/** Tabs that use the search box / the period filter (the controls are hidden elsewhere). */
const SEARCH_TABS = new Set<SupplyTabId>(['demand', 'requests', 'orders', 'suppliers'])
const PERIOD_TABS = new Set<SupplyTabId>(['suppliers', 'analytics', 'finance'])

const ALL_TABS: SupplyTabId[] = ['overview', 'demand', 'requests', 'orders', 'deliveries', 'suppliers', 'analytics', 'finance']

const TAB_ICONS: Record<SupplyTabId, React.ReactNode> = {
  overview: <Layers size={15} />,
  demand: <ClipboardList size={15} />,
  requests: <ShoppingCart size={15} />,
  orders: <PackageCheck size={15} />,
  deliveries: <Truck size={15} />,
  suppliers: <Truck size={15} />,
  analytics: <BarChart3 size={15} />,
  finance: <DollarSign size={15} />,
}

/** Short labels for the navigation (full titles are shown as the section heading). */
const SHORT_LABELS: Record<SupplyTabId, { uz: string; ru: string; en: string }> = {
  overview: { uz: 'Umumiy holat', ru: 'Обзор', en: 'Overview' },
  demand: { uz: 'Ehtiyoj', ru: 'Потребность', en: 'Demand' },
  requests: { uz: 'Talabnomalar (PR)', ru: 'Заявки (PR)', en: 'Requests (PR)' },
  orders: { uz: 'Buyurtmalar (PO)', ru: 'Заказы (PO)', en: 'Orders (PO)' },
  deliveries: { uz: 'Qabul', ru: 'Приёмка', en: 'Receiving' },
  suppliers: { uz: 'Ta’minotchilar', ru: 'Поставщики', en: 'Suppliers' },
  analytics: { uz: 'Narx analitikasi', ru: 'Аналитика цен', en: 'Price analytics' },
  finance: { uz: 'Moliya', ru: 'Финансы', en: 'Finance' },
}

const TAB_HINTS: Record<SupplyTabId, { uz: string; ru: string; en: string }> = {
  overview: { uz: 'Bugungi holat, ochiq hujjatlar va ogohlantirishlar', ru: 'Текущее состояние, открытые документы и оповещения', en: 'Current status, open documents and alerts' },
  demand: { uz: 'Qoldiq va reja asosida nimani, qachon xarid qilish kerak', ru: 'Что и когда закупать по остаткам и плану', en: 'What to buy and when, based on stock and plan' },
  requests: { uz: 'Xarid talabnomasi yaratish va tasdiqlash', ru: 'Создание и утверждение заявок', en: 'Create and approve purchase requests' },
  orders: { uz: 'Ta’minotchiga buyurtma (PO) berish va kuzatish', ru: 'Заказы поставщикам и их отслеживание', en: 'Place and track supplier orders' },
  deliveries: { uz: 'Kelgan yukni PO bilan bog‘lash va qabul qilish', ru: 'Привязка поставок к PO и приёмка', en: 'Link arrivals to POs and receive them' },
  suppliers: { uz: 'Ta’minotchilar ko‘rsatkichlari (tanlangan davr)', ru: 'Показатели поставщиков (за период)', en: 'Supplier performance (selected period)' },
  analytics: { uz: 'Narxlar dinamikasi va xarid qiymati (tanlangan davr)', ru: 'Динамика цен и затрат (за период)', en: 'Price trends and spend (selected period)' },
  finance: { uz: 'Byudjet, hisob-fakturalar va to‘lovlar (tanlangan davr)', ru: 'Бюджет, счета и оплаты (за период)', en: 'Budgets, invoices and payments (selected period)' },
}

const isTabId = (v: string | null): v is SupplyTabId => !!v && (ALL_TABS as string[]).includes(v)

export default function SupplyWorkspace() {
  const { lang } = useLanguage()
  const L = (o: { uz: string; ru: string; en: string }) => (lang === 'ru' ? o.ru : lang === 'en' ? o.en : o.uz)

  const [activeTab, setActiveTabState] = useState<SupplyTabId>('overview')
  const [searchQuery, setSearchQuery] = useState('')
  const [needDate, setNeedDate] = useState(() => tashkentDate())
  const [dateFilter, setDateFilter] = useState<DateHierarchyFilterValue>(() => ({
    ...createInitialDateHierarchyValue(),
    mode: 'custom',
    customFrom: `${tashkentDate().slice(0, 4)}-01-01`,
    customTo: tashkentDate(),
  }))
  const [selectedCanonicalId, setSelectedCanonicalId] = useState('prod_tomato')
  const [preselectedPr, setPreselectedPr] = useState<any>(null)
  const [drillDownCanonicalId, setDrillDownCanonicalId] = useState<string | null>(null)

  const [data, setData] = useState<Partial<Record<ResKey, any>>>({})
  const [errors, setErrors] = useState<Partial<Record<ResKey, string>>>({})
  const [pending, setPending] = useState<Partial<Record<ResKey, boolean>>>({})
  // signature of the request each resource was last loaded with (params); '' = needs reload
  const loadedSig = useRef<Partial<Record<ResKey, string>>>({})
  const controllers = useRef<Partial<Record<ResKey, AbortController>>>({})

  const effectiveRange = useMemo(() => getDateHierarchyEffectiveRange(dateFilter), [dateFilter])

  // Keep the active tab in the URL (?tab=...) so refresh / links open the same section
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab')
    if (isTabId(t)) setActiveTabState(t)
  }, [])
  const setActiveTab = useCallback((t: SupplyTabId) => {
    setActiveTabState(t)
    const url = new URL(window.location.href)
    url.searchParams.set('tab', t)
    window.history.replaceState(null, '', url.toString())
  }, [])

  const urlFor = useCallback(
    (key: ResKey): string => {
      const range = new URLSearchParams()
      if (effectiveRange.from) range.set('from', effectiveRange.from)
      if (effectiveRange.to) range.set('to', effectiveRange.to)
      switch (key) {
        case 'overview':
          return '/api/supply/overview'
        case 'demand':
          return `/api/supply/demand?needDate=${encodeURIComponent(needDate)}`
        case 'requests':
          return '/api/supply/requests'
        case 'orders':
          return '/api/supply/orders'
        case 'deliveries':
          return '/api/supply/deliveries'
        case 'analytics': {
          if (selectedCanonicalId) range.set('canonicalId', selectedCanonicalId)
          return `/api/supply/analytics?${range.toString()}`
        }
        case 'finance':
          return `/api/supply/finance?${range.toString()}`
        case 'products':
          return '/api/products'
        case 'supplierDirectory':
          return '/api/supply/suppliers'
      }
    },
    [effectiveRange.from, effectiveRange.to, needDate, selectedCanonicalId]
  )

  const loadResource = useCallback(
    async (key: ResKey, force = false) => {
      const url = urlFor(key)
      if (!force && loadedSig.current[key] === url) return
      controllers.current[key]?.abort()
      const ctrl = new AbortController()
      controllers.current[key] = ctrl
      loadedSig.current[key] = url
      setPending((p) => ({ ...p, [key]: true }))
      try {
        const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' })
        const json = await res.json().catch(() => null)
        if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
        if (ctrl.signal.aborted) return
        setData((d) => ({ ...d, [key]: json }))
        setErrors((e) => ({ ...e, [key]: undefined }))
      } catch (err: any) {
        if (err?.name === 'AbortError' || ctrl.signal.aborted) return
        loadedSig.current[key] = '' // allow retry
        setErrors((e) => ({ ...e, [key]: err?.message || 'Yuklashda xatolik' }))
      } finally {
        if (controllers.current[key] === ctrl) setPending((p) => ({ ...p, [key]: false }))
      }
    },
    [urlFor]
  )

  // Load what the active tab needs (and reload when its parameters change)
  useEffect(() => {
    for (const k of TAB_NEEDS[activeTab]) void loadResource(k)
  }, [activeTab, loadResource])

  // Overview counters drive the badges in the navigation, so load them once in the background
  useEffect(() => {
    void loadResource('overview')
  }, [loadResource])

  // Drill-down drawer needs analytics even when opened from the overview tab
  useEffect(() => {
    if (drillDownCanonicalId) void loadResource('analytics')
  }, [drillDownCanonicalId, loadResource])

  useEffect(() => {
    const ctrls = controllers.current
    return () => {
      Object.values(ctrls).forEach((c) => c?.abort())
      // aborted requests must be re-issued on remount (React StrictMode / fast refresh)
      loadedSig.current = {}
    }
  }, [])

  /** After a create/update action: everything may have changed -> reload the current tab, mark the rest stale. */
  const refreshAll = useCallback(async () => {
    loadedSig.current = {}
    const keys = Array.from(new Set<ResKey>([...TAB_NEEDS[activeTab], 'overview']))
    await Promise.all(keys.map((k) => loadResource(k, true)))
  }, [activeTab, loadResource])

  const notify = (type: 'ok' | 'err', msg: string) => {
    if (type === 'ok') toast.success(msg)
    else toast.error(msg)
  }

  const overview = data.overview
  const analytics = data.analytics
  const products: any[] = Array.isArray(data.products) ? data.products : data.products?.products || []
  const supplierDirectory: any[] = data.supplierDirectory?.items || []
  // Forms use the full supplier directory (independent of the selected period)
  const formSuppliers = supplierDirectory.length > 0 ? supplierDirectory : analytics?.suppliers || []

  const kpis = overview?.analytics?.kpis || {}
  const demandSummary = overview?.demandSummary || {}
  const badges: Partial<Record<SupplyTabId, { value: number; tone: 'amber' | 'indigo' | 'rose' } | null>> = {
    demand: demandSummary.buyNeededCount > 0 ? { value: demandSummary.buyNeededCount, tone: 'amber' } : null,
    requests: kpis.openPrCount > 0 ? { value: kpis.openPrCount, tone: 'indigo' } : null,
    orders:
      kpis.overduePoCount > 0
        ? { value: kpis.overduePoCount, tone: 'rose' }
        : kpis.openPoCount > 0
          ? { value: kpis.openPoCount, tone: 'indigo' }
          : null,
  }

  const needed = TAB_NEEDS[activeTab]
  const primaryKey = needed[0]
  const tabErrors = needed.filter((k) => errors[k]).map((k) => `${k}: ${errors[k]}`)
  // Not loaded yet and no error -> still loading (also covers the first render before effects run)
  const primaryLoading = data[primaryKey] === undefined && !errors[primaryKey]
  const anyPending = needed.some((k) => pending[k])

  const drillDownItem = useMemo(() => {
    if (!drillDownCanonicalId || !analytics?.drillDownByProduct) return null
    return analytics.drillDownByProduct.find((d: any) => d.canonicalId === drillDownCanonicalId) || null
  }, [analytics, drillDownCanonicalId])

  const NAV_GROUPS: Array<{ title: { uz: string; ru: string; en: string }; tabs: SupplyTabId[]; steps?: boolean }> = [
    { title: { uz: 'Holat', ru: 'Состояние', en: 'Status' }, tabs: ['overview'] },
    { title: { uz: 'Xarid jarayoni', ru: 'Процесс закупки', en: 'Procurement flow' }, tabs: ['demand', 'requests', 'orders', 'deliveries'], steps: true },
    { title: { uz: 'Hisobot', ru: 'Отчёты', en: 'Reports' }, tabs: ['suppliers', 'analytics', 'finance'] },
  ]

  const renderTabButton = (id: SupplyTabId, stepNo?: number) => {
    const active = activeTab === id
    const badge = badges[id]
    return (
      <button
        key={id}
        type="button"
        data-tab={id}
        onClick={() => setActiveTab(id)}
        className={`relative flex items-center gap-2 px-3 py-2 rounded-xl text-xs sm:text-[13px] font-semibold whitespace-nowrap transition ${
          active
            ? 'bg-indigo-600 text-white shadow-sm'
            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-dark-800'
        }`}
      >
        {stepNo != null ? (
          <span
            className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center ${
              active ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-dark-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {stepNo}
          </span>
        ) : (
          TAB_ICONS[id]
        )}
        {L(SHORT_LABELS[id])}
        {badge && (
          <span
            className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center ${
              active
                ? 'bg-white text-indigo-700'
                : badge.tone === 'rose'
                  ? 'bg-rose-500 text-white'
                  : badge.tone === 'amber'
                    ? 'bg-amber-500 text-white'
                    : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300'
            }`}
          >
            {badge.value}
          </span>
        )}
      </button>
    )
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 pt-4">
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              {tr(lang, 'Ta’minot va xaridlar', 'Снабжение и закупки', 'Supply & procurement')}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr(lang, 'Ehtiyoj → Talabnoma → Buyurtma → Qabul', 'Потребность → Заявка → Заказ → Приёмка', 'Demand → Request → Order → Receiving')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/supply/shortages"
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-dark-600 text-xs hover:bg-slate-50 dark:hover:bg-dark-800 flex items-center gap-1"
            >
              {tr(lang, 'Tezkor kamomad', 'Дефицит', 'Shortages')} <ExternalLink size={12} />
            </Link>
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={anyPending}
              className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium flex items-center gap-1.5 disabled:opacity-60"
            >
              <RefreshCw size={13} className={anyPending ? 'animate-spin' : ''} />
              {tr(lang, 'Yangilash', 'Обновить', 'Refresh')}
            </button>
          </div>
        </div>

        {/* Navigation grouped by workflow */}
        <div className="mt-3 border-t border-slate-100 dark:border-dark-700 px-2 sm:px-3 py-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {NAV_GROUPS.map((g, gi) => (
              <React.Fragment key={gi}>
                {gi > 0 && <span className="hidden sm:block h-6 w-px bg-slate-200 dark:bg-dark-700" />}
                <div className="flex flex-wrap items-center gap-1">
                  <span className="hidden 2xl:inline text-[10px] uppercase tracking-wider font-bold text-slate-400 mr-1">
                    {L(g.title)}
                  </span>
                  {g.tabs.map((id, i) => (
                    <React.Fragment key={id}>
                      {g.steps && i > 0 && <ChevronRight size={14} className="text-slate-300 dark:text-dark-600" />}
                      {renderTabButton(id, g.steps ? i + 1 : undefined)}
                    </React.Fragment>
                  ))}
                </div>
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>

      {/* Section heading + only the controls this section uses */}
      <div className="flex flex-col lg:flex-row lg:items-end gap-3 justify-between">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            {L(SUPPLY_TAB_LABELS[activeTab])}
            {anyPending && !primaryLoading && <Loader2 size={14} className="animate-spin text-indigo-500" />}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">{L(TAB_HINTS[activeTab])}</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center lg:justify-end">
          {SEARCH_TABS.has(activeTab) && (
            <div className="relative sm:w-72">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tr(lang, 'Mahsulot, ta’minotchi, PR/PO raqami...', 'Продукт, поставщик, № PR/PO...', 'Product, supplier, PR/PO no...')}
                className="w-full rounded-xl border border-slate-200 dark:border-dark-600 bg-white dark:bg-dark-900 pl-9 pr-8 py-2 text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                  aria-label="clear"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          )}
          {PERIOD_TABS.has(activeTab) && (
            <DateHierarchyFilter value={dateFilter} onChange={setDateFilter} lang={lang} allowAllOption compact />
          )}
        </div>
      </div>

      {PERIOD_TABS.has(activeTab) && effectiveRange.isFuture && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
          {tr(
            lang,
            'Kelajak davr tanlandi: haqiqiy xarid/qabul natijalari bo‘sh (generatsiya qilinmaydi).',
            'Выбран будущий период: фактические закупки отсутствуют.',
            'Future period selected: actual purchases are empty (never fabricated).'
          )}
        </div>
      )}

      {tabErrors.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-900 p-3 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <div className="flex-1 space-y-0.5">
            <div className="font-semibold">{tr(lang, 'Ba’zi ma’lumotlar yuklanmadi', 'Часть данных не загрузилась', 'Some data failed to load')}</div>
            {tabErrors.map((e) => (
              <div key={e} className="font-mono text-[11px]">{e}</div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => needed.filter((k) => errors[k]).forEach((k) => void loadResource(k, true))}
            className="px-2.5 py-1 rounded-lg border border-rose-300 dark:border-rose-800 font-semibold hover:bg-rose-100 dark:hover:bg-rose-900/40"
          >
            {tr(lang, 'Qayta urinish', 'Повторить', 'Retry')}
          </button>
        </div>
      )}

      {primaryLoading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 flex items-center justify-center py-20 text-slate-500 text-sm gap-2">
          <Loader2 size={18} className="animate-spin" />
          {tr(lang, 'Yuklanmoqda...', 'Загрузка...', 'Loading...')}
        </div>
      ) : data[primaryKey] === undefined ? null : (
        <>
          {activeTab === 'overview' && (
            <SupplyOverviewTab
              lang={lang}
              overview={overview}
              onSwitchTab={setActiveTab}
              onOpenDrillDown={setDrillDownCanonicalId}
            />
          )}

          {activeTab === 'demand' && (
            <SupplyDemandTab
              lang={lang}
              demandData={data.demand}
              needDate={needDate}
              onChangeNeedDate={setNeedDate}
              searchQuery={searchQuery}
              products={products}
              suppliers={formSuppliers}
              onRefreshAll={refreshAll}
              onOpenDrillDown={setDrillDownCanonicalId}
              onToast={notify}
            />
          )}

          {activeTab === 'requests' && (
            <SupplyRequestsTab
              lang={lang}
              requests={data.requests?.items || []}
              products={products}
              suppliers={formSuppliers}
              searchQuery={searchQuery}
              onRefreshAll={refreshAll}
              onOpenDrillDown={setDrillDownCanonicalId}
              onToast={notify}
              onConvertToPo={(pr) => {
                setPreselectedPr(pr)
                setActiveTab('orders')
              }}
            />
          )}

          {activeTab === 'orders' && (
            <SupplyOrdersTab
              lang={lang}
              orders={data.orders?.items || []}
              products={products}
              suppliers={formSuppliers}
              preselectedPr={preselectedPr}
              clearPreselectedPr={() => setPreselectedPr(null)}
              searchQuery={searchQuery}
              onRefreshAll={refreshAll}
              onOpenDrillDown={setDrillDownCanonicalId}
              onToast={notify}
            />
          )}

          {activeTab === 'suppliers' && (
            <SupplySuppliersTab
              lang={lang}
              suppliers={analytics?.suppliers || []}
              products={products}
              searchQuery={searchQuery}
              onRefreshAll={refreshAll}
              onToast={notify}
            />
          )}

          {activeTab === 'deliveries' && (
            <SupplyDeliveriesTab lang={lang} deliveriesData={data.deliveries} onRefreshAll={refreshAll} onToast={notify} />
          )}

          {activeTab === 'analytics' && (
            <SupplyAnalyticsTab
              lang={lang}
              analytics={analytics}
              products={products}
              selectedCanonicalId={selectedCanonicalId}
              onSelectCanonicalId={setSelectedCanonicalId}
              onOpenDrillDown={setDrillDownCanonicalId}
            />
          )}

          {activeTab === 'finance' && (
            <SupplyFinanceTab lang={lang} finance={data.finance?.finance || null} onRefreshAll={refreshAll} onToast={notify} />
          )}
        </>
      )}

      {/* Drill-down drawer: Product -> PO -> Acts & receipts */}
      {drillDownCanonicalId && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end" onClick={() => setDrillDownCanonicalId(null)}>
          <div
            className="bg-white dark:bg-dark-850 w-full max-w-2xl h-full overflow-y-auto p-6 space-y-5 border-l border-slate-200 dark:border-dark-700"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-indigo-500 font-semibold">
                  {tr(lang, 'Mahsulot → PO → Akt', 'Продукт → PO → Акт', 'Product → PO → Acts')}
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
              pending.analytics || (analytics === undefined && !errors.analytics) ? (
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
                    {tr(lang, 'Bog‘langan xarid buyurtmalari (PO)', 'Связанные заказы (PO)', 'Linked Purchase Orders')}
                  </h4>
                  {drillDownItem.pos.length === 0 ? (
                    <div className="text-xs text-slate-500">
                      {tr(lang, 'Tarixiy yozuvlar uchun PO bog‘lanishi mavjud emas (taxminiy bog‘lanmaydi)', 'Для исторических приёмок нет PO (без догадок)', 'No linked PO records')}
                    </div>
                  ) : (
                    <div className="space-y-1.5 text-xs">
                      {drillDownItem.pos.map((po: any) => (
                        <div key={po.poNumber} className="p-2.5 rounded-lg border border-slate-200 dark:border-dark-700 flex justify-between gap-2">
                          <span><b>{po.poNumber}</b> • {po.supplierName} ({po.orderDate})</span>
                          <span className="font-mono">{formatNumberSupply(po.totalAmount, lang, 0)} {po.currency}</span>
                        </div>
                      ))}
                    </div>
                  )}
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
                          <th className="p-2">{tr(lang, 'Manba', 'Источник', 'Ref')}</th>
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
                            <td className="p-2 font-mono text-slate-400">{op.sourceRef}</td>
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
