'use client'

import React from 'react'
import PriceAnalyticsPanel from '@/components/director/executive/PriceAnalyticsPanel'
import { formatNumberSupply, tr } from '@/lib/supplyI18n'

/** Price analytics: price trends, supplier comparison and ABC spend — all from real receipts. */
export default function SupplyAnalyticsTab({
  lang,
  analytics,
  selectedCanonicalId,
  onSelectCanonicalId,
  onOpenDrillDown,
  periodFilter,
}: {
  lang: string
  analytics: any
  selectedCanonicalId: string
  onSelectCanonicalId: (cid: string) => void
  onOpenDrillDown: (cid: string) => void
  periodFilter: React.ReactNode
}) {
  const abc = analytics?.abcAnalysis || { rows: [], thresholdPolicyStatus: 'WAITING_FOR_BUSINESS_CONFIRMATION' }
  const comparison = analytics?.supplierComparison || []

  return (
    <div className="space-y-6">
      {/* Shared Price Analytics Engine (1-5 intra-month weeks, 12 months, 36 multi-year months) */}
      <PriceAnalyticsPanel lang={lang} />

      {/* Product first, the period after it: for the two tables below */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-dark-700 dark:bg-dark-850">
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
          {tr(lang, 'Mahsulot', 'Продукт', 'Product')}
          <select
            value={selectedCanonicalId}
            onChange={(e) => onSelectCanonicalId(e.target.value)}
            className="h-9 min-w-[190px] rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-dark-700 dark:bg-dark-800 dark:text-white"
          >
            {(abc.rows || []).map((r: any) => (
              <option key={r.canonicalId} value={r.canonicalId}>
                {lang === 'ru' ? r.nameRu : lang === 'en' ? r.nameEn : r.nameUz}
              </option>
            ))}
          </select>
        </label>
        {periodFilter}
      </div>

      {/* Supplier Comparison */}
      <div className="rounded-xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-slate-900 dark:text-white">
            {tr(lang, 'Ta’minotchilarni taqqoslash (bir xil mahsulot / UZS)', 'Сравнение поставщиков (по продукту / UZS)', 'Supplier Comparison (Same Product / UZS)')}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-dark-800 border-b">
              <tr>
                <th className="p-2.5">{tr(lang, 'Ta’minotchi', 'Поставщик', 'Supplier')}</th>
                <th className="p-2.5 text-right">{tr(lang, 'Qabul hajmi', 'Объём', 'Accepted Qty')}</th>
                <th className="p-2.5 text-right">{tr(lang, 'Vaznli narx (UZS)', 'Ср. цена (UZS)', 'Weighted Price')}</th>
                <th className="p-2.5 text-right">{tr(lang, 'Narx qamrovi', 'Покрытие цен', 'Coverage')}</th>
                <th className="p-2.5 text-right">{tr(lang, 'Brak %', 'Брак %', 'Defect %')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-dark-700">
              {comparison.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-4 text-center text-slate-500">
                    {tr(lang, 'Mahsulot bo‘yicha yetkazib berish ma’lumoti topilmadi', 'Нет данных по поставкам этого продукта', 'No supplier receipts for selected product')}
                  </td>
                </tr>
              ) : (
                comparison.map((c: any) => (
                  <tr key={c.supplierName}>
                    <td className="p-2.5 font-medium">{c.supplierName}</td>
                    <td className="p-2.5 text-right font-mono">{formatNumberSupply(c.acceptedQty, lang)} {c.unit}</td>
                    <td className="p-2.5 text-right font-mono font-bold">{formatNumberSupply(c.weightedAvgPrice, lang, 0)}</td>
                    <td className="p-2.5 text-right font-mono">{c.priceCoveragePercent != null ? `${c.priceCoveragePercent}%` : '—'}</td>
                    <td className="p-2.5 text-right font-mono">{c.incomingDefectRate != null ? `${c.incomingDefectRate}%` : '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ABC Spend Analysis */}
      <div className="rounded-xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-slate-900 dark:text-white">
            {tr(lang, 'ABC Xarid Tahlili (Real tasdiqlangan qiymat bo‘yicha)', 'ABC-анализ закупок (По подтверждённой стоимости)', 'ABC Spend Analysis (Verified Value)')}
          </h3>
          {abc.thresholdPolicyStatus === 'WAITING_FOR_BUSINESS_CONFIRMATION' && (
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
              {tr(lang, 'A/B/C chegaralar (80/95%) biznes tasdig‘ini kutmoqda', 'Пороги A/B/C (80/95%) ждут утверждения бизнеса', 'A/B/C thresholds (80/95%) awaiting policy confirmation')}
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-dark-800 border-b">
              <tr>
                <th className="p-2.5">#</th>
                <th className="p-2.5">{tr(lang, 'Mahsulot', 'Продукт', 'Product')}</th>
                <th className="p-2.5 text-right">{tr(lang, 'Hajm', 'Объём', 'Qty')}</th>
                <th className="p-2.5 text-right">{tr(lang, 'Qiymat (UZS)', 'Сумма (UZS)', 'Verified Spend')}</th>
                <th className="p-2.5 text-right">{tr(lang, 'Ulush %', 'Доля %', 'Share %')}</th>
                <th className="p-2.5 text-right">{tr(lang, 'Kumulyativ %', 'Накопительно %', 'Cum %')}</th>
                <th className="p-2.5">ABC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-dark-700">
              {(abc.rows || []).map((r: any) => (
                <tr key={`${r.canonicalId}-${r.unit}`} className="hover:bg-slate-50 dark:hover:bg-dark-800 cursor-pointer" onClick={() => onOpenDrillDown(r.canonicalId)}>
                  <td className="p-2.5 font-mono">{r.rank}</td>
                  <td className="p-2.5 font-medium">{lang === 'ru' ? r.nameRu : lang === 'en' ? r.nameEn : r.nameUz}</td>
                  <td className="p-2.5 text-right font-mono">{formatNumberSupply(r.acceptedQty, lang)} {r.unit}</td>
                  <td className="p-2.5 text-right font-mono font-bold">{formatNumberSupply(r.verifiedValue, lang, 0)}</td>
                  <td className="p-2.5 text-right font-mono">{r.sharePercent}%</td>
                  <td className="p-2.5 text-right font-mono">{r.cumulativePercent}%</td>
                  <td className="p-2.5">
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      r.abcClass === 'A' ? 'bg-indigo-100 text-indigo-700' : r.abcClass === 'B' ? 'bg-sky-100 text-sky-700' : 'bg-slate-100 text-slate-600'
                    }`}>{r.abcClass}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
