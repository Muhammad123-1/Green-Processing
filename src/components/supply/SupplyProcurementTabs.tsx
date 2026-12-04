'use client'

import React, { useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPlus,
  Clock,
  FileCheck2,
  Layers,
  Plus,
  Send,
  Settings2,
  ShoppingBag,
  TrendingUp,
  XCircle,
} from 'lucide-react'
import {
  formatNumberSupply,
  getDemandStatusLabel,
  getPoStatusLabel,
  getPrStatusLabel,
  tr,
} from '@/lib/supplyI18n'
import { matchesMultilingualSearch } from '@/lib/productI18n'

interface CommonProps {
  lang: string
  searchQuery: string
  products: any[]
  suppliers: any[]
  onRefreshAll: () => void
  onOpenDrillDown: (canonicalId: string) => void
  onToast: (type: 'ok' | 'err', msg: string) => void
}

export function SupplyOverviewTab({
  lang,
  overview,
  onSwitchTab,
  onOpenDrillDown,
}: {
  lang: string
  overview: any
  onSwitchTab: (tab: any) => void
  onOpenDrillDown: (canonicalId: string) => void
}) {
  if (!overview) return null
  const kpis = overview.analytics?.kpis || {}
  const demandSummary = overview.demandSummary || {}
  const abcRows = (overview.analytics?.abcAnalysis?.rows || []).slice(0, 8)
  const alerts = overview.alerts || []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span>
          {tr(
            lang,
            `Operativ holat (${overview.todayStr}) • Davr xaridlari (${overview.analytics?.period?.from || '—'} — ${overview.analytics?.period?.to || '—'}) alohida ko‘rsatilgan`,
            `Оперативный статус (${overview.todayStr}) • Закупки за период (${overview.analytics?.period?.from || '—'} — ${overview.analytics?.period?.to || '—'}) выделены отдельно`,
            `Operational status (${overview.todayStr}) • Period purchases (${overview.analytics?.period?.from || '—'} — ${overview.analytics?.period?.to || '—'}) shown separately`
          )}
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {tr(lang, 'Tasdiqlangan xarid (UZS)', 'Подтв. закупки (UZS)', 'Verified Spend (UZS)')}
          </div>
          <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
            {formatNumberSupply(kpis.verifiedSpendUzs, lang, 0)}
          </div>
          <div className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">
            {tr(lang, 'Real qabul aktlari bo‘yicha', 'По реальным актам приёмки', 'Per verified receipt acts')}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSwitchTab('demand')}
          className="text-left rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-4 hover:border-indigo-400 transition"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {tr(lang, 'Xarid kerak mahsulotlar', 'Требуют закупки', 'Items Needing Purchase')}
          </div>
          <div className="mt-1 text-xl font-bold text-amber-600 dark:text-amber-400">
            {demandSummary.buyNeededCount ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {tr(
              lang,
              `Tugagan: ${demandSummary.outOfStockCount ?? 0} • Noma’lum: ${demandSummary.unknownCount ?? 0}`,
              `Нет: ${demandSummary.outOfStockCount ?? 0} • Неизв.: ${demandSummary.unknownCount ?? 0}`,
              `Out: ${demandSummary.outOfStockCount ?? 0} • Unknown: ${demandSummary.unknownCount ?? 0}`
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSwitchTab('orders')}
          className="text-left rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-4 hover:border-indigo-400 transition"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {tr(lang, 'Ochiq PR / PO (Kechikkan)', 'Открытые PR / PO (Просрочено)', 'Open PR / PO (Overdue)')}
          </div>
          <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
            {kpis.openPrCount ?? 0} / {kpis.openPoCount ?? 0}{' '}
            <span className="text-sm text-rose-500">({kpis.overduePoCount ?? 0})</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {tr(lang, 'Operativ buyurtmalar', 'Оперативные заказы', 'Active procurement')}
          </div>
        </button>

        <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {tr(lang, 'Qabul hajmi (birliklar alohida)', 'Принятый объём (по ед.)', 'Accepted Volume (by unit)')}
          </div>
          <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white space-y-0.5">
            {Object.keys(kpis.receivedByUnit || {}).length === 0 ? (
              <span>—</span>
            ) : (
              Object.entries(kpis.receivedByUnit || {}).map(([u, v]: [string, any]) => (
                <div key={u}>
                  {formatNumberSupply(v, lang, 1)} {u}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {tr(lang, 'Qabuldagi brak %', 'Брак на приёмке %', 'Incoming Defect %')}
          </div>
          <div className="mt-1 text-xl font-bold text-rose-600 dark:text-rose-400">
            {kpis.overallIncomingDefectRate != null ? `${kpis.overallIncomingDefectRate}%` : '—'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {tr(
              lang,
              `Tekshirilgan: ${formatNumberSupply(kpis.overallInspectedQty, lang, 0)}`,
              `Проверено: ${formatNumberSupply(kpis.overallInspectedQty, lang, 0)}`,
              `Inspected: ${formatNumberSupply(kpis.overallInspectedQty, lang, 0)}`
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {tr(lang, 'O‘z vaqtida (OTD / OTIF)', 'Вовремя (OTD / OTIF)', 'On-Time (OTD / OTIF)')}
          </div>
          <div className="mt-1 text-xl font-bold text-indigo-600 dark:text-indigo-400">
            {kpis.poDeliveryKpis?.otdRatePercent != null ? `${kpis.poDeliveryKpis.otdRatePercent}%` : '—'}{' '}
            <span className="text-sm text-slate-400">
              / {kpis.poDeliveryKpis?.otifRatePercent != null ? `${kpis.poDeliveryKpis.otifRatePercent}%` : '—'}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {tr(
              lang,
              `Qatorlar: ${kpis.poDeliveryKpis?.eligibleLinesCount ?? 0}`,
              `Строк PO: ${kpis.poDeliveryKpis?.eligibleLinesCount ?? 0}`,
              `PO lines: ${kpis.poDeliveryKpis?.eligibleLinesCount ?? 0}`
            )}
          </div>
        </div>
      </div>

      {/* Spend by Top Products (Clickable Drill-Down) & Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp size={18} className="text-indigo-500" />
              {tr(lang, 'Mahsulotlar bo‘yicha xarid qiymati (Drill-down)', 'Закупки по продуктам (Детализация)', 'Spend by Product (Drill-down)')}
            </h3>
            <span className="text-xs text-slate-400">{tr(lang, 'Bosib aktgacha oching', 'Нажмите для актов', 'Click to inspect acts')}</span>
          </div>
          {abcRows.length === 0 ? (
            <div className="text-sm text-slate-500 py-8 text-center">
              {tr(lang, 'Tanlangan davrda tasdiqlangan narxli xarid topilmadi', 'Нет подтверждённых закупок за период', 'No verified spend in selected period')}
            </div>
          ) : (
            <div className="space-y-2.5">
              {abcRows.map((row: any) => (
                <button
                  key={`${row.canonicalId}-${row.unit}`}
                  type="button"
                  onClick={() => onOpenDrillDown(row.canonicalId)}
                  className="w-full text-left p-2.5 rounded-xl border border-slate-100 dark:border-dark-700 hover:bg-slate-50 dark:hover:bg-dark-800 transition"
                >
                  <div className="flex items-center justify-between text-xs font-medium mb-1">
                    <span className="text-slate-900 dark:text-white">
                      {lang === 'ru' ? row.nameRu : lang === 'en' ? row.nameEn : row.nameUz}{' '}
                      <span className="text-slate-400">({row.unit})</span>
                    </span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {formatNumberSupply(row.verifiedValue, lang, 0)} UZS ({row.sharePercent}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-dark-700 overflow-hidden">
                    <div
                      className="h-full bg-indigo-500 rounded-full"
                      style={{ width: `${Math.min(100, Math.max(2, row.sharePercent))}%` }}
                    />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle size={18} className="text-amber-500" />
              {tr(lang, 'Real qoidalarga asoslangan ogohlantirishlar', 'Оповещения по правилам', 'Rule-Based Supply Alerts')}
            </h3>
            <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
              {alerts.length}
            </span>
          </div>
          {alerts.length === 0 ? (
            <div className="text-sm text-slate-500 py-8 text-center">
              {tr(lang, 'Hozircha kritik ogohlantirishlar yo‘q', 'Критичных оповещений нет', 'No active rule alerts')}
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {alerts.map((al: any, idx: number) => (
                <div
                  key={`${al.code}-${idx}`}
                  className={`p-3 rounded-xl border text-xs ${
                    al.severity === 'HIGH'
                      ? 'border-rose-200 bg-rose-50/70 dark:border-rose-800/40 dark:bg-rose-950/20'
                      : al.severity === 'MEDIUM'
                        ? 'border-amber-200 bg-amber-50/70 dark:border-amber-800/40 dark:bg-amber-950/20'
                        : 'border-slate-200 bg-slate-50 dark:border-dark-700 dark:bg-dark-800/60'
                  }`}
                >
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {lang === 'ru' ? al.titleRu : lang === 'en' ? al.titleEn : al.titleUz}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300 mt-0.5">{al.detail}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function SupplyDemandTab({
  lang,
  demandData,
  needDate,
  onChangeNeedDate,
  searchQuery,
  onRefreshAll,
  onToast,
}: CommonProps & {
  demandData: any
  needDate: string
  onChangeNeedDate: (d: string) => void
}) {
  const [catFilter, setCatFilter] = useState<'ALL' | 'PRIMARY' | 'SECONDARY'>('ALL')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [normModalRow, setNormModalRow] = useState<any>(null)
  const [normForm, setNormForm] = useState({
    approvedYieldFraction: '',
    bomIncludesLoss: false,
    approvedSafetyStock: '',
    approvedLeadTimeDays: '',
    approvedMaxStorageDays: '',
    approvedBaselinePrice: '',
    notes: '',
  })
  const [savingNorm, setSavingNorm] = useState(false)
  const [creatingPrKey, setCreatingPrKey] = useState<string | null>(null)

  const rows: any[] = (demandData?.rows || []).filter((r: any) => {
    if (catFilter !== 'ALL' && r.category !== catFilter) return false
    if (statusFilter !== 'ALL' && r.stockStatus !== statusFilter) return false
    if (searchQuery.trim()) {
      const hay = `${r.nameUz} ${r.nameRu} ${r.nameEn} ${r.canonicalId} ${r.planVersionRef || ''}`.toLowerCase()
      if (!hay.includes(searchQuery.trim().toLowerCase())) return false
    }
    return true
  })

  const openNormModal = (r: any) => {
    const existing = demandData?.normsByProductId?.[r.productId]
    setNormModalRow(r)
    setNormForm({
      approvedYieldFraction: existing?.approvedYieldFraction != null ? String(existing.approvedYieldFraction) : '',
      bomIncludesLoss: Boolean(existing?.bomIncludesLoss),
      approvedSafetyStock:
        existing?.approvedSafetyStock != null
          ? String(existing.approvedSafetyStock)
          : r.targetSafetyStock != null
            ? String(r.targetSafetyStock)
            : '',
      approvedLeadTimeDays: existing?.approvedLeadTimeDays != null ? String(existing.approvedLeadTimeDays) : '',
      approvedMaxStorageDays: existing?.approvedMaxStorageDays != null ? String(existing.approvedMaxStorageDays) : '',
      approvedBaselinePrice: existing?.approvedBaselinePrice != null ? String(existing.approvedBaselinePrice) : '',
      notes: existing?.notes || '',
    })
  }

  const saveNorm = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!normModalRow?.productId) return
    setSavingNorm(true)
    try {
      const res = await fetch('/api/supply/demand', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: normModalRow.productId,
          ...normForm,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Error')
      onToast('ok', tr(lang, 'Tasdiqlangan me’yor saqlandi', 'Норма сохранена', 'Approved norm saved'))
      setNormModalRow(null)
      onRefreshAll()
    } catch (err: any) {
      onToast('err', err.message)
    } finally {
      setSavingNorm(false)
    }
  }

  const createPrFromRow = async (r: any) => {
    const qty = r.netPurchaseNeed && r.netPurchaseNeed > 0 ? r.netPurchaseNeed : r.reorderPoint || 0
    if (!qty || qty <= 0 || !r.productId) {
      onToast('err', tr(lang, 'Tasdiqlangan xarid miqdori aniqlanmagan', 'Нет подтверждённого количества к закупке', 'No verified purchase quantity'))
      return
    }
    setCreatingPrKey(r.demandKey)
    try {
      const res = await fetch('/api/supply/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          needDate: r.needDate,
          sourceType: r.planVersionRef ? 'PRODUCTION_PLAN' : 'REORDER_POINT',
          sourcePlanRef: r.planVersionRef || r.demandKey,
          reason: `${tr(lang, 'Ehtiyoj tavsiyasidan avtomatik yaratildi', 'Создано из рекомендации потребности', 'Created from demand recommendation')}: ${r.sourceSummary}`,
          idempotencyKey: `DEMAND::${r.demandKey}`,
          lines: [
            {
              productId: r.productId,
              requestedQuantity: qty,
              unit: r.unit,
              sourceDemandKey: r.demandKey,
            },
          ],
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Error')
      onToast(
        'ok',
        json.duplicate
          ? tr(lang, `Allaqachon PR mavjud: ${json.pr.prNumber}`, `PR уже существует: ${json.pr.prNumber}`, `Existing PR linked: ${json.pr.prNumber}`)
          : tr(lang, `Xarid talabnomasi yaratildi: ${json.pr.prNumber}`, `Создана заявка PR: ${json.pr.prNumber}`, `Created PR: ${json.pr.prNumber}`)
      )
      onRefreshAll()
    } catch (err: any) {
      onToast('err', err.message)
    } finally {
      setCreatingPrKey(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">{tr(lang, 'Kerak sana', 'Нужно на дату', 'Need Date')}</label>
            <input
              type="date"
              value={needDate}
              onChange={(e) => onChangeNeedDate(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-3 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">{tr(lang, 'Kategoriya', 'Категория', 'Scope')}</label>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as any)}
              className="rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-3 py-1.5 text-xs"
            >
              <option value="ALL">{tr(lang, 'Barchasi', 'Все', 'All')}</option>
              <option value="PRIMARY">{tr(lang, 'Xomashyo (PRIMARY)', 'Сырьё (PRIMARY)', 'Raw Materials')}</option>
              <option value="SECONDARY">{tr(lang, 'Tara / Qadoq / Kimyo', 'Тара / Упаковка / Химия', 'Packaging & Secondary')}</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">{tr(lang, 'Holat', 'Статус', 'Status')}</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-3 py-1.5 text-xs"
            >
              <option value="ALL">{tr(lang, 'Barcha holatlar', 'Все статусы', 'All Statuses')}</option>
              <option value="OUT_OF_STOCK">{getDemandStatusLabel('OUT_OF_STOCK', lang)}</option>
              <option value="BLOCKED_ONLY">{getDemandStatusLabel('BLOCKED_ONLY', lang)}</option>
              <option value="LOW">{getDemandStatusLabel('LOW', lang)}</option>
              <option value="SUFFICIENT">{getDemandStatusLabel('SUFFICIENT', lang)}</option>
              <option value="UNKNOWN">{getDemandStatusLabel('UNKNOWN', lang)}</option>
            </select>
          </div>
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400">
          {demandData?.dependencyStatus && (
            <div>
              {tr(
                lang,
                `Faol rejalar: ${demandData.dependencyStatus.activePlanCount} • Tasdiqlangan BOM: ${demandData.dependencyStatus.approvedRecipesCount} • Tasdiqlangan me’yorlar: ${demandData.dependencyStatus.configuredNormsCount}`,
                `Активные планы: ${demandData.dependencyStatus.activePlanCount} • Рецепты: ${demandData.dependencyStatus.approvedRecipesCount} • Нормы: ${demandData.dependencyStatus.configuredNormsCount}`,
                `Active Plans: ${demandData.dependencyStatus.activePlanCount} • Approved BOMs: ${demandData.dependencyStatus.approvedRecipesCount} • Approved Norms: ${demandData.dependencyStatus.configuredNormsCount}`
              )}
            </div>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 dark:bg-dark-800 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-dark-700">
            <tr>
              <th className="p-3">{tr(lang, 'Mahsulot', 'Продукт', 'Product')}</th>
              <th className="p-3">{tr(lang, 'Kerak sana', 'Дата', 'Need Date')}</th>
              <th className="p-3 text-right">{tr(lang, 'Reja / Sarf (kun)', 'План / Расход', 'Plan / Daily')}</th>
              <th className="p-3 text-right">{tr(lang, 'Xomashyo ehtiyoji', 'Потребность', 'Gross Req.')}</th>
              <th className="p-3 text-right">{tr(lang, 'Foydalanish mumkin qoldiq', 'Доступный остаток', 'Usable Stock')}</th>
              <th className="p-3 text-right">{tr(lang, 'Yo‘ldagi', 'В пути', 'Inbound')}</th>
              <th className="p-3 text-right">{tr(lang, 'Safety / ROP', 'Мин / ROP', 'Safety / ROP')}</th>
              <th className="p-3 text-right">{tr(lang, 'Xarid qilish kerak', 'К закупке', 'Net Buy')}</th>
              <th className="p-3">{tr(lang, 'Holat', 'Статус', 'Status')}</th>
              <th className="p-3">{tr(lang, 'Amal', 'Действие', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-dark-700">
            {rows.map((r: any) => (
              <tr key={r.demandKey} className="hover:bg-slate-50/70 dark:hover:bg-dark-800/50">
                <td className="p-3">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {lang === 'ru' ? r.nameRu : lang === 'en' ? r.nameEn : r.nameUz}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {r.unit} • {r.sourceSummary}
                  </div>
                  {r.blockedOrExpiredQty > 0 && (
                    <div className="text-[10px] text-rose-500">
                      {tr(lang, 'Blok/Muddat:', 'Блок/Срок:', 'Blocked/Exp:')} {formatNumberSupply(r.blockedOrExpiredQty, lang)} ({r.blockedReason})
                    </div>
                  )}
                </td>
                <td className="p-3 font-mono">{r.needDate}</td>
                <td className="p-3 text-right font-mono">
                  {r.plannedFinishedQty != null
                    ? `${formatNumberSupply(r.plannedFinishedQty, lang)} (${r.approvedYieldFraction != null ? `${r.approvedYieldFraction * 100}%` : tr(lang, 'yield yo‘q', 'нет yield', 'no yield')})`
                    : `${formatNumberSupply(r.avgDailyConsumption, lang)} / ${tr(lang, 'kun', 'д', 'd')}`}
                </td>
                <td className="p-3 text-right font-mono">{formatNumberSupply(r.grossRequirement, lang)}</td>
                <td className="p-3 text-right font-mono">{formatNumberSupply(r.usableStockAfterReservations, lang)}</td>
                <td className="p-3 text-right font-mono">{formatNumberSupply(r.confirmedInboundDueByNeedDate, lang)}</td>
                <td className="p-3 text-right font-mono">
                  {formatNumberSupply(r.targetSafetyStock, lang)} / {formatNumberSupply(r.reorderPoint, lang)}
                </td>
                <td className="p-3 text-right font-mono font-bold text-indigo-600 dark:text-indigo-400">
                  {r.hasReliableRecommendation ? formatNumberSupply(r.netPurchaseNeed, lang) : '—'}
                </td>
                <td className="p-3">
                  <span
                    className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium ${
                      r.stockStatus === 'OUT_OF_STOCK' || r.stockStatus === 'NEGATIVE_INTEGRITY_ERROR' || r.stockStatus === 'BLOCKED_ONLY'
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                        : r.stockStatus === 'LOW'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                          : r.stockStatus === 'SUFFICIENT' || r.stockStatus === 'EXCESS'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-dark-700 dark:text-slate-300'
                    }`}
                  >
                    {getDemandStatusLabel(r.stockStatus, lang)}
                  </span>
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openNormModal(r)}
                      title={tr(lang, 'Me’yor sozlash', 'Настроить норму', 'Configure approved norm')}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-dark-600 hover:bg-slate-100 dark:hover:bg-dark-700"
                    >
                      <Settings2 size={14} />
                    </button>
                    {r.hasReliableRecommendation && (r.netPurchaseNeed || 0) > 0 && (
                      <button
                        type="button"
                        disabled={creatingPrKey === r.demandKey}
                        onClick={() => createPrFromRow(r)}
                        className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 text-[11px] font-medium flex items-center gap-1"
                      >
                        <ClipboardPlus size={12} />
                        PR
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Approved Planning Norm Modal */}
      {normModalRow && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={saveNorm}
            className="bg-white dark:bg-dark-850 rounded-2xl border border-slate-200 dark:border-dark-700 max-w-md w-full p-5 space-y-3"
          >
            <h3 className="font-bold text-slate-900 dark:text-white">
              {tr(lang, 'Tasdiqlangan rejalashtirish me’yori', 'Утверждённые нормы планирования', 'Approved Planning Norms')}
            </h3>
            <div className="text-xs text-slate-500">
              {lang === 'ru' ? normModalRow.nameRu : lang === 'en' ? normModalRow.nameEn : normModalRow.nameUz}
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">Yield (0.01 - 1.0)</label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="0.85"
                  value={normForm.approvedYieldFraction}
                  onChange={(e) => setNormForm((p) => ({ ...p, approvedYieldFraction: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Safety Stock ({normModalRow.unit})</label>
                <input
                  type="number"
                  step="0.1"
                  value={normForm.approvedSafetyStock}
                  onChange={(e) => setNormForm((p) => ({ ...p, approvedSafetyStock: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Lead Time ({tr(lang, 'kun', 'дн', 'days')})</label>
                <input
                  type="number"
                  value={normForm.approvedLeadTimeDays}
                  onChange={(e) => setNormForm((p) => ({ ...p, approvedLeadTimeDays: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Max Storage ({tr(lang, 'kun', 'дн', 'days')})</label>
                <input
                  type="number"
                  value={normForm.approvedMaxStorageDays}
                  onChange={(e) => setNormForm((p) => ({ ...p, approvedMaxStorageDays: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-2.5 py-1.5"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-500 mb-1">Baseline Unit Price (UZS)</label>
                <input
                  type="number"
                  value={normForm.approvedBaselinePrice}
                  onChange={(e) => setNormForm((p) => ({ ...p, approvedBaselinePrice: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-2.5 py-1.5"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={normForm.bomIncludesLoss}
                onChange={(e) => setNormForm((p) => ({ ...p, bomIncludesLoss: e.target.checked }))}
              />
              {tr(lang, 'BOM sarf me’yori yo‘qotishni allaqachon o‘z ichiga oladi', 'Норма BOM уже включает потери', 'BOM already includes loss')}
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setNormModalRow(null)} className="px-3 py-1.5 rounded-lg border text-xs">
                {tr(lang, 'Bekor', 'Отмена', 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={savingNorm}
                className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium"
              >
                {savingNorm ? '...' : tr(lang, 'Tasdiqlab saqlash', 'Сохранить', 'Approve & Save')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export function SupplyRequestsTab({
  lang,
  requests,
  products,
  suppliers,
  searchQuery,
  onRefreshAll,
  onToast,
  onConvertToPo,
}: CommonProps & {
  requests: any[]
  onConvertToPo: (pr: any) => void
}) {
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [showCreate, setShowCreate] = useState(false)
  const [prSubmitting, setPrSubmitting] = useState(false)
  // Kept across retries of the same form, cleared after success: a double click cannot create two PRs
  const prIdempotencyKey = useRef<string | null>(null)
  const [form, setForm] = useState({
    needDate: new Date().toISOString().slice(0, 10),
    reason: '',
    isEmergency: false,
    productId: '',
    quantity: '',
  })

  const filtered = requests.filter((r) => {
    if (statusFilter !== 'ALL' && r.status !== statusFilter) return false
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase()
      const hay = `${r.prNumber} ${r.reason} ${r.lines.map((l: any) => l.productName).join(' ')}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (prSubmitting) return
    if (!prIdempotencyKey.current) prIdempotencyKey.current = `UI-PR:${Date.now()}:${Math.random().toString(36).slice(2)}`
    setPrSubmitting(true)
    try {
      const res = await fetch('/api/supply/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          needDate: form.needDate,
          reason: form.reason,
          isEmergency: form.isEmergency,
          submitImmediately: true,
          idempotencyKey: prIdempotencyKey.current,
          lines: [{ productId: Number(form.productId), requestedQuantity: Number(form.quantity) }],
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Error')
      onToast('ok', `${json.pr.prNumber} ${tr(lang, 'yaratildi', 'создан', 'created')}`)
      prIdempotencyKey.current = null
      setShowCreate(false)
      setForm({ needDate: new Date().toISOString().slice(0, 10), reason: '', isEmergency: false, productId: '', quantity: '' })
      onRefreshAll()
    } catch (err: any) {
      onToast('err', err.message)
    } finally {
      setPrSubmitting(false)
    }
  }

  const handleTransition = async (pr: any, action: 'SUBMIT' | 'APPROVE' | 'REJECT' | 'CANCEL') => {
    try {
      const res = await fetch('/api/supply/requests', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: pr.id, action, expectedVersion: pr.version }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Error')
      onToast('ok', `${pr.prNumber}: ${json.pr.status}`)
      onRefreshAll()
    } catch (err: any) {
      onToast('err', err.message)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 px-3 py-2 text-xs"
        >
          <option value="ALL">{tr(lang, 'Barcha PR holatlari', 'Все статусы PR', 'All PR Statuses')}</option>
          {['DRAFT', 'SUBMITTED', 'APPROVED', 'ORDERED', 'REJECTED', 'CANCELLED'].map((st) => (
            <option key={st} value={st}>
              {getPrStatusLabel(st, lang)}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-indigo-700"
        >
          <Plus size={14} />
          {tr(lang, 'Yangi PR talabnoma', 'Новая заявка PR', 'New Purchase Request')}
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 dark:bg-dark-800 border-b border-slate-200 dark:border-dark-700">
            <tr>
              <th className="p-3">PR №</th>
              <th className="p-3">{tr(lang, 'Kerak sana', 'Дата', 'Need Date')}</th>
              <th className="p-3">{tr(lang, 'Qatorlar', 'Позиции', 'Lines')}</th>
              <th className="p-3">{tr(lang, 'Sabab / Manba', 'Причина / Источник', 'Reason / Source')}</th>
              <th className="p-3">{tr(lang, 'Holat', 'Статус', 'Status')}</th>
              <th className="p-3">{tr(lang, 'Amal', 'Действия', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-dark-700">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-slate-500">
                  {tr(lang, 'Xarid talabnomalari hali yaratilmagan', 'Заявок PR пока нет', 'No purchase requests yet')}
                </td>
              </tr>
            ) : (
              filtered.map((pr) => (
                <tr key={pr.id}>
                  <td className="p-3 font-mono font-semibold">
                    {pr.prNumber}
                    {pr.isEmergency && (
                      <span className="ml-1.5 px-1.5 py-0.5 text-[10px] rounded bg-rose-100 text-rose-700">URGENT</span>
                    )}
                  </td>
                  <td className="p-3 font-mono">{pr.needDate}</td>
                  <td className="p-3 space-y-0.5">
                    {pr.lines.map((l: any) => (
                      <div key={l.lineId}>
                        {l.productName}: <span className="font-mono font-semibold">{l.requestedQuantity}</span> {l.unit}
                        {l.orderedQuantity > 0 && (
                          <span className="text-[11px] text-emerald-600 ml-1">
                            ({tr(lang, 'PO berildi:', 'В PO:', 'Ordered:')} {l.orderedQuantity})
                          </span>
                        )}
                      </div>
                    ))}
                  </td>
                  <td className="p-3">
                    <div>{pr.reason}</div>
                    <div className="text-[11px] text-slate-400">{pr.createdByName || '—'}</div>
                  </td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-dark-700 text-[11px] font-medium">
                      {getPrStatusLabel(pr.status, lang)}
                    </span>
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1">
                      {pr.status === 'DRAFT' && (
                        <button
                          type="button"
                          onClick={() => handleTransition(pr, 'SUBMIT')}
                          className="px-2 py-1 rounded bg-blue-600 text-white text-[11px]"
                        >
                          {tr(lang, 'Yuborish', 'Отправить', 'Submit')}
                        </button>
                      )}
                      {(pr.status === 'DRAFT' || pr.status === 'SUBMITTED') && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleTransition(pr, 'APPROVE')}
                            className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px]"
                          >
                            {tr(lang, 'Tasdiqlash', 'Утвердить', 'Approve')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTransition(pr, 'REJECT')}
                            className="px-2 py-1 rounded bg-rose-600 text-white text-[11px]"
                          >
                            {tr(lang, 'Rad etish', 'Отклонить', 'Reject')}
                          </button>
                        </>
                      )}
                      {pr.status === 'APPROVED' && (
                        <button
                          type="button"
                          onClick={() => onConvertToPo(pr)}
                          className="px-2 py-1 rounded bg-indigo-600 text-white text-[11px] flex items-center gap-1"
                        >
                          <ShoppingBag size={11} />
                          PO
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white dark:bg-dark-850 rounded-2xl p-5 max-w-md w-full space-y-3 border border-slate-200 dark:border-dark-700">
            <h3 className="font-bold text-slate-900 dark:text-white">{tr(lang, 'Yangi PR yaratish', 'Создать PR', 'Create Purchase Request')}</h3>
            <div className="text-xs space-y-2.5">
              <div>
                <label className="block text-slate-500 mb-1">{tr(lang, 'Mahsulot', 'Продукт', 'Product')}</label>
                <select
                  required
                  value={form.productId}
                  onChange={(e) => setForm((p) => ({ ...p, productId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-2.5 py-2"
                >
                  <option value="">—</option>
                  {products
                    .filter((p) => p.type !== 'FINISHED_GOOD')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nameUz || p.name} ({p.unit})
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-500 mb-1">{tr(lang, 'Miqdor', 'Кол-во', 'Quantity')}</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={form.quantity}
                    onChange={(e) => setForm((p) => ({ ...p, quantity: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">{tr(lang, 'Kerak sana', 'Дата', 'Need Date')}</label>
                  <input
                    type="date"
                    required
                    value={form.needDate}
                    onChange={(e) => setForm((p) => ({ ...p, needDate: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-2.5 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">{tr(lang, 'Sabab', 'Причина', 'Reason')}</label>
                <input
                  type="text"
                  required
                  value={form.reason}
                  onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-2.5 py-2"
                />
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.isEmergency}
                  onChange={(e) => setForm((p) => ({ ...p, isEmergency: e.target.checked }))}
                />
                {tr(lang, 'Shoshilinch xarid', 'Срочная закупка', 'Emergency purchase')}
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 rounded-lg border text-xs">
                {tr(lang, 'Bekor', 'Отмена', 'Cancel')}
              </button>
              <button type="submit" disabled={prSubmitting} className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium disabled:opacity-50">
                {tr(lang, 'Yaratish', 'Создать', 'Submit PR')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export function SupplyOrdersTab({
  lang,
  orders,
  products,
  suppliers,
  preselectedPr,
  clearPreselectedPr,
  searchQuery,
  onRefreshAll,
  onToast,
}: CommonProps & {
  orders: any[]
  preselectedPr: any
  clearPreselectedPr: () => void
}) {
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [showCreate, setShowCreate] = useState(Boolean(preselectedPr))
  const [poSubmitting, setPoSubmitting] = useState(false)
  const poIdempotencyKey = useRef<string | null>(null)
  const emptyPoForm = () => ({
    supplierId: '',
    expectedDate: new Date().toISOString().slice(0, 10),
    currency: 'UZS',
    paymentTerms: '',
    isEmergency: false,
    productId: '',
    prLineId: '',
    quantity: '',
    unitPrice: '',
    notes: '',
  })
  const [form, setForm] = useState(() => ({
    supplierId: '',
    expectedDate: preselectedPr?.needDate || new Date().toISOString().slice(0, 10),
    currency: 'UZS',
    paymentTerms: '',
    isEmergency: Boolean(preselectedPr?.isEmergency),
    productId: preselectedPr?.lines?.[0]?.productId ? String(preselectedPr.lines[0].productId) : '',
    prLineId: preselectedPr?.lines?.[0]?.lineId || '',
    quantity: preselectedPr?.lines?.[0]?.requestedQuantity ? String(preselectedPr.lines[0].requestedQuantity) : '',
    unitPrice: '',
    notes: preselectedPr ? `PR: ${preselectedPr.prNumber}` : '',
  }))

  React.useEffect(() => {
    if (preselectedPr) {
      setShowCreate(true)
      setForm({
        supplierId: preselectedPr.lines?.[0]?.preferredSupplierId ? String(preselectedPr.lines[0].preferredSupplierId) : '',
        expectedDate: preselectedPr.needDate || new Date().toISOString().slice(0, 10),
        currency: 'UZS',
        paymentTerms: '',
        isEmergency: Boolean(preselectedPr.isEmergency),
        productId: preselectedPr.lines?.[0]?.productId ? String(preselectedPr.lines[0].productId) : '',
        prLineId: preselectedPr.lines?.[0]?.lineId || '',
        quantity: preselectedPr.lines?.[0]
          ? String(
              Math.max(
                0,
                preselectedPr.lines[0].requestedQuantity -
                  preselectedPr.lines[0].orderedQuantity -
                  (preselectedPr.lines[0].cancelledQuantity || 0)
              )
            )
          : '',
        unitPrice: '',
        notes: `PR: ${preselectedPr.prNumber}`,
      })
    }
  }, [preselectedPr])

  const filtered = orders.filter((po) => {
    if (statusFilter !== 'ALL') {
      if (statusFilter === 'OVERDUE' && !po.isOverdue) return false
      else if (statusFilter !== 'OVERDUE' && po.status !== statusFilter) return false
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase()
      const hay = `${po.poNumber} ${po.supplierName} ${po.prNumber || ''} ${po.lines.map((l: any) => `${l.nameUz} ${l.nameRu} ${l.nameEn}`).join(' ')}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (poSubmitting) return
    if (!poIdempotencyKey.current) poIdempotencyKey.current = `UI-PO:${Date.now()}:${Math.random().toString(36).slice(2)}`
    setPoSubmitting(true)
    try {
      const res = await fetch('/api/supply/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId: Number(form.supplierId),
          purchaseRequestId: preselectedPr?.id || null,
          expectedDate: form.expectedDate,
          currency: form.currency,
          paymentTerms: form.paymentTerms || null,
          isEmergency: form.isEmergency,
          notes: form.notes || null,
          idempotencyKey: poIdempotencyKey.current,
          lines: [
            {
              productId: Number(form.productId),
              quantity: Number(form.quantity),
              unitPrice: Number(form.unitPrice),
              // A PR line reference is only meaningful together with its PR
              prLineId: preselectedPr ? form.prLineId || null : null,
            },
          ],
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Error')
      onToast('ok', `${json.purchaseOrder.poNumber} ${tr(lang, 'yaratildi', 'создан', 'created')}`)
      poIdempotencyKey.current = null
      setShowCreate(false)
      setForm(emptyPoForm())
      clearPreselectedPr()
      onRefreshAll()
    } catch (err: any) {
      onToast('err', err.message)
    } finally {
      setPoSubmitting(false)
    }
  }

  const handleAction = async (po: any, action: 'APPROVE' | 'SEND' | 'CANCEL') => {
    try {
      const res = await fetch('/api/supply/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ poId: po.id, action, expectedVersion: po.version }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Error')
      onToast('ok', `${po.poNumber}: ${json.status}`)
      onRefreshAll()
    } catch (err: any) {
      onToast('err', err.message)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 px-3 py-2 text-xs"
        >
          <option value="ALL">{tr(lang, 'Barcha PO holatlari', 'Все статусы PO', 'All PO Statuses')}</option>
          <option value="OVERDUE">{tr(lang, 'Kechikkan (Overdue)', 'Просроченные', 'Overdue')}</option>
          {['DRAFT', 'APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'].map((st) => (
            <option key={st} value={st}>
              {getPoStatusLabel(st, lang)}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => {
            clearPreselectedPr()
            // Fresh form: values from a previous PR-based PO (product, qty, prLineId) must not carry over
            setForm(emptyPoForm())
            poIdempotencyKey.current = null
            setShowCreate(true)
          }}
          className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-indigo-700"
        >
          <Plus size={14} />
          {tr(lang, 'Yangi PO buyurtma', 'Новый заказ PO', 'New Purchase Order')}
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 dark:bg-dark-800 border-b border-slate-200 dark:border-dark-700">
            <tr>
              <th className="p-3">PO №</th>
              <th className="p-3">{tr(lang, 'Ta’minotchi', 'Поставщик', 'Supplier')}</th>
              <th className="p-3">{tr(lang, 'Mahsulot va miqdor', 'Товары и объём', 'Lines & Open Qty')}</th>
              <th className="p-3 text-right">{tr(lang, 'Summa', 'Сумма', 'Total')}</th>
              <th className="p-3">{tr(lang, 'Kelishilgan sana', 'Срок поставки', 'Expected')}</th>
              <th className="p-3">{tr(lang, 'Holat', 'Статус', 'Status')}</th>
              <th className="p-3">{tr(lang, 'Amal', 'Действия', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-dark-700">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-500">
                  {tr(lang, 'Rasmiy PO buyurtmalar hali mavjud emas', 'Заказы PO ещё не созданы', 'No purchase orders created yet')}
                </td>
              </tr>
            ) : (
              filtered.map((po) => (
                <tr key={po.id}>
                  <td className="p-3 font-mono font-semibold">
                    {po.poNumber}
                    {po.prNumber && <div className="text-[10px] text-slate-400">{po.prNumber}</div>}
                  </td>
                  <td className="p-3 font-medium">{po.supplierName}</td>
                  <td className="p-3 space-y-1">
                    {po.lines.map((l: any) => (
                      <div key={l.id}>
                        <span className="font-medium">{lang === 'ru' ? l.nameRu : lang === 'en' ? l.nameEn : l.nameUz}</span>:{' '}
                        <span className="font-mono">{l.orderedQuantity}</span> {l.unit} × {formatNumberSupply(l.unitPrice, lang, 0)}{' '}
                        <span className="text-[11px] text-slate-400">
                          ({tr(lang, 'Qabul:', 'Принято:', 'Acc:')} {l.acceptedQuantity} • {tr(lang, 'Ochiq:', 'Ост:', 'Open:')} {l.openQuantity})
                        </span>
                      </div>
                    ))}
                  </td>
                  <td className="p-3 text-right font-mono font-bold">
                    {formatNumberSupply(po.totalAmount, lang, 0)} {po.currency}
                  </td>
                  <td className="p-3 font-mono">{po.expectedDate || '—'}</td>
                  <td className="p-3">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium ${
                        po.isOverdue
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                          : po.status === 'RECEIVED'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-dark-700 dark:text-slate-300'
                      }`}
                    >
                      {getPoStatusLabel(po.status, lang, po.isOverdue)}
                    </span>
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1">
                      {po.status === 'DRAFT' && (
                        <button
                          type="button"
                          onClick={() => handleAction(po, 'APPROVE')}
                          className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px]"
                        >
                          {tr(lang, 'Tasdiqlash', 'Утвердить', 'Approve')}
                        </button>
                      )}
                      {(po.status === 'DRAFT' || po.status === 'APPROVED') && (
                        <button
                          type="button"
                          onClick={() => handleAction(po, 'SEND')}
                          className="px-2 py-1 rounded bg-blue-600 text-white text-[11px]"
                        >
                          {tr(lang, 'Yuborish', 'Отправить', 'Send')}
                        </button>
                      )}
                      {po.status !== 'CANCELLED' && po.status !== 'RECEIVED' && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const r = await fetch('/api/documents', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ docType: 'INCOMING_WAYBILL', fromPoId: po.id }),
                                })
                                const j = await r.json()
                                if (!r.ok) throw new Error(j.error || 'Error')
                                onToast('ok', `Elektron Nakladnoy yaratildi: ${j.doc.docNumber}`)
                              } catch (err: any) {
                                onToast('err', err.message)
                              }
                            }}
                            className="px-2 py-1 rounded bg-indigo-600 text-white text-[11px]"
                          >
                            Nakladnoy
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAction(po, 'CANCEL')}
                            className="px-2 py-1 rounded bg-slate-200 dark:bg-dark-700 text-[11px]"
                          >
                            {tr(lang, 'Bekor', 'Отмена', 'Cancel')}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white dark:bg-dark-850 rounded-2xl p-5 max-w-md w-full space-y-3 border border-slate-200 dark:border-dark-700">
            <h3 className="font-bold text-slate-900 dark:text-white">{tr(lang, 'Yangi PO buyurtma', 'Создать PO', 'Create Purchase Order')}</h3>
            <div className="text-xs space-y-2.5">
              <div>
                <label className="block text-slate-500 mb-1">{tr(lang, 'Ta’minotchi', 'Поставщик', 'Supplier')}</label>
                <select
                  required
                  value={form.supplierId}
                  onChange={(e) => setForm((p) => ({ ...p, supplierId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-2.5 py-2"
                >
                  <option value="">—</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">{tr(lang, 'Mahsulot', 'Продукт', 'Product')}</label>
                <select
                  required
                  value={form.productId}
                  onChange={(e) => setForm((p) => ({ ...p, productId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-2.5 py-2"
                >
                  <option value="">—</option>
                  {products
                    .filter((p) => p.type !== 'FINISHED_GOOD')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nameUz || p.name} ({p.unit})
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-500 mb-1">{tr(lang, 'Miqdor', 'Кол-во', 'Qty')}</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={form.quantity}
                    onChange={(e) => setForm((p) => ({ ...p, quantity: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">{tr(lang, 'Birlik narxi', 'Цена', 'Unit Price')}</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={form.unitPrice}
                    onChange={(e) => setForm((p) => ({ ...p, unitPrice: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">{tr(lang, 'Valyuta', 'Валюта', 'Currency')}</label>
                  <select
                    value={form.currency}
                    onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-2.5 py-2"
                  >
                    <option value="UZS">UZS</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="RUB">RUB</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-500 mb-1">{tr(lang, 'Yetkazish sanasi', 'Срок поставки', 'Expected Date')}</label>
                  <input
                    type="date"
                    value={form.expectedDate}
                    onChange={(e) => setForm((p) => ({ ...p, expectedDate: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">{tr(lang, 'To‘lov sharti', 'Условия оплаты', 'Payment Terms')}</label>
                  <input
                    type="text"
                    value={form.paymentTerms}
                    onChange={(e) => setForm((p) => ({ ...p, paymentTerms: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-2.5 py-2"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowCreate(false)
                  clearPreselectedPr()
                }}
                className="px-3 py-1.5 rounded-lg border text-xs"
              >
                {tr(lang, 'Bekor', 'Отмена', 'Cancel')}
              </button>
              <button type="submit" disabled={poSubmitting} className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium disabled:opacity-50">
                {tr(lang, 'Yaratish', 'Создать PO', 'Create PO')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
