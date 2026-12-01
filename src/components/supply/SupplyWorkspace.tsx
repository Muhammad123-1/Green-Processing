'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  BarChart3,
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

export default function SupplyWorkspace() {
  const { lang } = useLanguage()
  const [activeTab, setActiveTab] = useState<SupplyTabId>('overview')
  const [searchQuery, setSearchQuery] = useState('')
  const [needDate, setNeedDate] = useState(() => tashkentDate())
  const [dateFilter, setDateFilter] = useState<DateHierarchyFilterValue>(() => ({
    ...createInitialDateHierarchyValue(),
    mode: 'custom',
    customFrom: `${tashkentDate().slice(0, 4)}-01-01`,
    customTo: tashkentDate(),
  }))
  const [selectedCanonicalId, setSelectedCanonicalId] = useState('prod_tomato')

  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [overview, setOverview] = useState<any>(null)
  const [demandData, setDemandData] = useState<any>(null)
  const [requests, setRequests] = useState<any[]>([])
  const [orders, setOrders] = useState<any[]>([])
  const [deliveriesData, setDeliveriesData] = useState<any>(null)
  const [analytics, setAnalytics] = useState<any>(null)
  const [finance, setFinance] = useState<any>(null)
  const [products, setProducts] = useState<any[]>([])
  const [preselectedPr, setPreselectedPr] = useState<any>(null)
  const [drillDownCanonicalId, setDrillDownCanonicalId] = useState<string | null>(null)

  const abortRef = useRef<AbortController | null>(null)

  const effectiveRange = useMemo(() => getDateHierarchyEffectiveRange(dateFilter), [dateFilter])

  const loadAll = useCallback(async () => {
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setLoading(true)
    setErrorMsg(null)

    try {
      const analyticsParams = new URLSearchParams()
      if (effectiveRange.from) analyticsParams.set('from', effectiveRange.from)
      if (effectiveRange.to) analyticsParams.set('to', effectiveRange.to)
      if (selectedCanonicalId) analyticsParams.set('canonicalId', selectedCanonicalId)

      const financeParams = new URLSearchParams()
      if (effectiveRange.from) financeParams.set('from', effectiveRange.from)
      if (effectiveRange.to) financeParams.set('to', effectiveRange.to)

      const [ovRes, demRes, reqRes, ordRes, delRes, anaRes, finRes, prodRes] = await Promise.all([
        fetch('/api/supply/overview', { signal: ctrl.signal }),
        fetch(`/api/supply/demand?needDate=${encodeURIComponent(needDate)}`, { signal: ctrl.signal }),
        fetch('/api/supply/requests', { signal: ctrl.signal }),
        fetch('/api/supply/orders', { signal: ctrl.signal }),
        fetch('/api/supply/deliveries', { signal: ctrl.signal }),
        fetch(`/api/supply/analytics?${analyticsParams.toString()}`, { signal: ctrl.signal }),
        fetch(`/api/supply/finance?${financeParams.toString()}`, { signal: ctrl.signal }),
        fetch('/api/products', { signal: ctrl.signal }),
      ])

      const parseJson = async (r: Response) => {
        const j = await r.json()
        if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`)
        return j
      }

      const [ov, dem, req, ord, del, ana, fin, prod] = await Promise.all([
        parseJson(ovRes),
        parseJson(demRes),
        parseJson(reqRes),
        parseJson(ordRes),
        parseJson(delRes),
        parseJson(anaRes),
        parseJson(finRes),
        parseJson(prodRes),
      ])

      if (ctrl.signal.aborted) return
      setOverview(ov)
      setDemandData(dem)
      setRequests(req.items || [])
      setOrders(ord.items || [])
      setDeliveriesData(del)
      setAnalytics(ana)
      setFinance(fin.finance || null)
      setProducts(Array.isArray(prod) ? prod : prod.products || [])
    } catch (err: any) {
      if (err?.name === 'AbortError') return
      setErrorMsg(err?.message || 'Ma’lumotlarni yuklashda xatolik')
    } finally {
      if (!ctrl.signal.aborted) setLoading(false)
    }
  }, [effectiveRange.from, effectiveRange.to, needDate, selectedCanonicalId])

  useEffect(() => {
    loadAll()
    return () => abortRef.current?.abort()
  }, [loadAll])

  const notify = (type: 'ok' | 'err', msg: string) => {
    if (type === 'ok') toast.success(msg)
    else toast.error(msg)
  }

  const tabs: Array<{ id: SupplyTabId; icon: React.ReactNode }> = [
    { id: 'overview', icon: <Layers size={14} /> },
    { id: 'demand', icon: <ClipboardList size={14} /> },
    { id: 'requests', icon: <ShoppingCart size={14} /> },
    { id: 'orders', icon: <PackageCheck size={14} /> },
    { id: 'suppliers', icon: <Truck size={14} /> },
    { id: 'deliveries', icon: <PackageCheck size={14} /> },
    { id: 'analytics', icon: <BarChart3 size={14} /> },
    { id: 'finance', icon: <DollarSign size={14} /> },
  ]

  const drillDownItem = useMemo(() => {
    if (!drillDownCanonicalId || !analytics?.drillDownByProduct) return null
    return analytics.drillDownByProduct.find((d: any) => d.canonicalId === drillDownCanonicalId) || null
  }, [analytics, drillDownCanonicalId])

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              {tr(lang, 'Ta’minot va Xaridlar Boshqaruvi (Supply)', 'Управление снабжением и закупками', 'Supply & Procurement Operations')}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr(
                lang,
                'Reja → Ehtiyoj → PR → PO → Qabul akti → Analitika (real PostgreSQL ma’lumotlari)',
                'План → Потребность → PR → PO → Акт приёмки → Аналитика (реальные данные PostgreSQL)',
                'Demand → PR → PO → Delivery & QC → Spend Analytics (Real PostgreSQL)'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/supply/shortages"
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-dark-600 text-xs hover:bg-slate-50 dark:hover:bg-dark-800 flex items-center gap-1"
            >
              {tr(lang, 'Tezkor kamomad', 'Дефицит', 'Shortages')} <ExternalLink size={12} />
            </Link>
            <Link
              href="/orders"
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-dark-600 text-xs hover:bg-slate-50 dark:hover:bg-dark-800 flex items-center gap-1"
            >
              {tr(lang, 'Operativ buyurtmalar', 'Оперативные заказы', 'Legacy Orders')} <ExternalLink size={12} />
            </Link>
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium flex items-center gap-1.5"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              {tr(lang, 'Yangilash', 'Обновить', 'Refresh')}
            </button>
          </div>
        </div>

        {/* Search & Shared Date Hierarchy Filter */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-4 relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr(lang, 'UZ / RU / EN mahsulot, supplier, PR/PO/akt qidirish...', 'Поиск (UZ/RU/EN, поставщик, PR/PO)...', 'Search UZ/RU/EN product, supplier, PR/PO...')}
              className="w-full rounded-xl border border-slate-200 dark:border-dark-600 bg-slate-50 dark:bg-dark-900 pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <div className="lg:col-span-8">
            <DateHierarchyFilter
              value={dateFilter}
              onChange={setDateFilter}
              lang={lang}
              allowAllOption
              compact
            />
          </div>
        </div>

        {/* 8 Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 dark:border-dark-700 pt-3">
          {tabs.map((t) => {
            const label = SUPPLY_TAB_LABELS[t.id]
            const active = activeTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-dark-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-dark-700'
                }`}
              >
                {t.icon}
                {lang === 'ru' ? label.ru : lang === 'en' ? label.en : label.uz}
              </button>
            )
          })}
        </div>
      </div>

      {/* Error / Future Warning */}
      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 p-4 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {effectiveRange.isFuture && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
          {tr(
            lang,
            'Kelajak davr tanlandi: haqiqiy xarid/qabul natijalari bo‘sh (generatsiya qilinmaydi). Faqat tasdiqlangan rejalar va ochiq PO ko‘rinishi mumkin.',
            'Выбран будущий период: фактические закупки отсутствуют.',
            'Future period selected: actual purchases are empty (never fabricated).'
          )}
        </div>
      )}

      {loading && !overview ? (
        <div className="flex items-center justify-center py-20 text-slate-500 text-sm gap-2">
          <Loader2 size={18} className="animate-spin" />
          {tr(lang, 'Supply ma’lumotlari yuklanmoqda...', 'Загрузка данных снабжения...', 'Loading Supply workspace...')}
        </div>
      ) : (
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
              demandData={demandData}
              needDate={needDate}
              onChangeNeedDate={setNeedDate}
              searchQuery={searchQuery}
              products={products}
              suppliers={analytics?.suppliers || []}
              onRefreshAll={loadAll}
              onOpenDrillDown={setDrillDownCanonicalId}
              onToast={notify}
            />
          )}

          {activeTab === 'requests' && (
            <SupplyRequestsTab
              lang={lang}
              requests={requests}
              products={products}
              suppliers={analytics?.suppliers || []}
              searchQuery={searchQuery}
              onRefreshAll={loadAll}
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
              orders={orders}
              products={products}
              suppliers={analytics?.suppliers || []}
              preselectedPr={preselectedPr}
              clearPreselectedPr={() => setPreselectedPr(null)}
              searchQuery={searchQuery}
              onRefreshAll={loadAll}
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
              onRefreshAll={loadAll}
              onToast={notify}
            />
          )}

          {activeTab === 'deliveries' && (
            <SupplyDeliveriesTab
              lang={lang}
              deliveriesData={deliveriesData}
              onRefreshAll={loadAll}
              onToast={notify}
            />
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
            <SupplyFinanceTab
              lang={lang}
              finance={finance}
              onRefreshAll={loadAll}
              onToast={notify}
            />
          )}
        </>
      )}

      {/* Director 3-Level Drill-Down Drawer: Product -> PO -> Acts & Receipt Operations */}
      {drillDownItem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
          <div className="bg-white dark:bg-dark-850 w-full max-w-2xl h-full overflow-y-auto p-6 space-y-5 border-l border-slate-200 dark:border-dark-700">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-indigo-500 font-semibold">
                  {tr(lang, '3-darajali audit tafsiloti (Mahsulot → PO → Akt)', '3-уровневая детализация (Продукт → PO → Акт)', '3-Level Audit Drill-Down (Product → PO → Acts)')}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {lang === 'ru' ? drillDownItem.nameRu : lang === 'en' ? drillDownItem.nameEn : drillDownItem.nameUz}
                </h3>
              </div>
              <button type="button" onClick={() => setDrillDownCanonicalId(null)} className="p-1.5 rounded-lg border">
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs bg-slate-50 dark:bg-dark-800 p-3 rounded-xl">
              <div>{tr(lang, 'Qabul hajmi:', 'Принято:', 'Accepted Qty:')} <b>{formatNumberSupply(drillDownItem.acceptedQty, lang)} {drillDownItem.unit}</b></div>
              <div>{tr(lang, 'Tasdiqlangan qiymat:', 'Сумма:', 'Spend:')} <b>{formatNumberSupply(drillDownItem.verifiedValue, lang, 0)} UZS</b></div>
              <div>{tr(lang, 'Vaznli o‘rt. narx:', 'Ср. цена:', 'Weighted Avg:')} <b>{formatNumberSupply(drillDownItem.weightedAvgPrice, lang, 0)}</b></div>
            </div>

            {/* Level 2: Linked Purchase Orders */}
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
                    <div key={po.poNumber} className="p-2.5 rounded-lg border border-slate-200 dark:border-dark-700 flex justify-between">
                      <span><b>{po.poNumber}</b> • {po.supplierName} ({po.orderDate})</span>
                      <span className="font-mono">{formatNumberSupply(po.totalAmount, lang, 0)} {po.currency}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Level 3: Individual Real Receipts & Acts */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {tr(lang, 'Tasdiqlangan aktlar va real qabul operatsiyalari', 'Подтверждённые акты и приёмки', 'Verified Acts & Source Operations')}
              </h4>
              <div className="overflow-x-auto border rounded-xl border-slate-200 dark:border-dark-700">
                <table className="w-full text-[11px] text-left">
                  <thead className="bg-slate-50 dark:bg-dark-800 border-b">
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
          </div>
        </div>
      )}
    </div>
  )
}
