'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { tr } from '@/lib/supplyI18n'

const CATEGORY_LABELS: Record<string, { uz: string; ru: string; en: string }> = {
  DUPLICATE_CANDIDATES: { uz: 'Dublikat nomzodlari', ru: 'Кандидаты в дубликаты', en: 'Duplicate Candidates' },
  DOUBLE_POSTED_DOCUMENTS: { uz: 'Ikki marta posting qilingan hujjatlar', ru: 'Повторно проведённые документы', en: 'Double-Posted Documents' },
  MISSING_PRODUCT_ID: { uz: 'Product ID yo‘q yozuvlar', ru: 'Записи без Product ID', en: 'Missing Product ID' },
  MISSING_BATCH_ID: { uz: 'Partiya ID yo‘q yozuvlar', ru: 'Записи без Batch ID', en: 'Missing Batch ID' },
  MISSING_WAREHOUSE_ID: { uz: 'Warehouse ID yo‘q yozuvlar', ru: 'Записи без Warehouse ID', en: 'Missing Warehouse ID' },
  NEGATIVE_STOCK: { uz: 'Manfiy qoldiqlar', ru: 'Отрицательные остатки', en: 'Negative Stock' },
  UNPRICED_RECEIPTS: { uz: 'Narxi noma’lum kirimlar', ru: 'Приходы без цены', en: 'Unpriced Receipts' },
  BALANCE_EQUATION_DISCREPANCY: { uz: 'Qoldiq tenglamasi tafovuti', ru: 'Расхождение баланса', en: 'Balance Equation Discrepancies' },
  UNLINKED_WAYBILLS: { uz: 'Bog‘lanmagan nakladnoylar', ru: 'Непривязанные накладные', en: 'Unlinked Waybills' },
  UNAPPROVED_OPERATIONS: { uz: 'Tasdiqlanmagan operatsiyalar', ru: 'Неутверждённые операции', en: 'Unapproved Operations' },
  API_VS_DB_DISCREPANCY: { uz: 'API va DB tafovutlari', ru: 'Расхождения API и БД', en: 'API vs DB Discrepancies' },
}

export default function ReconciliationCenter() {
  const { lang } = useLanguage()
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [activeCat, setActiveCat] = useState<string>('ALL')
  const [showDupsOnly, setShowDupsOnly] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/reconciliation')
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Error')
      setData(json)
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const counts = data?.summary?.categoryCounts || {}
  const findings: any[] = (data?.findings || []).filter((f: any) => activeCat === 'ALL' || f.category === activeCat)
  const duplicates: any[] = data?.duplicates || []

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck size={20} className="text-indigo-500" />
            {tr(lang, 'Ma’lumotlar Yaxlitligi va Reconciliation Nazorati', 'Контроль целостности данных (Reconciliation)', 'Data Integrity & Reconciliation Monitor')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr(
              lang,
              'Qat’iy READ-ONLY monitoring: barcha muammolar manba hujjati bilan ko‘rsatiladi; tarixiy yozuvlar avtomatik o‘chirilmaydi.',
              'Строго READ-ONLY мониторинг: источники указаны; исторические записи не удаляются автоматически.',
              'Strictly READ-ONLY monitoring with source references; historical rows are never auto-deleted.'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium flex items-center gap-1.5"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          {tr(lang, 'Qayta tekshirish', 'Перепроверить', 'Re-scan')}
        </button>
      </div>

      {loading && !data ? (
        <div className="p-12 flex justify-center text-sm text-slate-500 gap-2">
          <Loader2 size={18} className="animate-spin" /> Scanning Neon DB...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {Object.entries(CATEGORY_LABELS).map(([k, labels]) => {
              const cnt = counts[k] ?? 0
              const selected = activeCat === k && !showDupsOnly
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setShowDupsOnly(false)
                    setActiveCat(activeCat === k ? 'ALL' : k)
                  }}
                  className={`text-left p-3.5 rounded-2xl border transition ${
                    selected
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/30'
                      : 'border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 hover:border-indigo-300'
                  }`}
                >
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'ru' ? labels.ru : lang === 'en' ? labels.en : labels.uz}
                  </div>
                  <div className={`mt-1 text-xl font-bold font-mono ${cnt > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600'}`}>
                    {cnt}
                  </div>
                </button>
              )
            })}

            <button
              type="button"
              onClick={() => setShowDupsOnly(!showDupsOnly)}
              className={`text-left p-3.5 rounded-2xl border transition ${
                showDupsOnly
                  ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30'
                  : 'border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 hover:border-rose-300'
              }`}
            >
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {tr(lang, 'Tasdiqlangan / Shubhali dublikatlar', 'Подтв. / Подозр. дубликаты', 'Confirmed / Suspicious Duplicates')}
              </div>
              <div className="mt-1 text-xl font-bold font-mono text-rose-600">
                {data?.summary?.totalConfirmedDuplicates ?? 0} / {data?.summary?.totalSuspiciousCandidates ?? 0}
              </div>
            </button>
          </div>

          {showDupsOnly ? (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-dark-800 border-b">
                  <tr>
                    <th className="p-3">Issue ID</th>
                    <th className="p-3">Table / IDs</th>
                    <th className="p-3">Date / Qty / Batch</th>
                    <th className="p-3">Root Cause & API</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-dark-700">
                  {duplicates.map((d) => (
                    <tr key={d.issueId}>
                      <td className="p-3 font-mono font-semibold">{d.issueId}</td>
                      <td className="p-3 font-mono">{d.databaseTable}: [{d.recordIds.join(', ')}]</td>
                      <td className="p-3 font-mono">{d.date || '—'} • {d.quantity ?? '—'} • {d.batchNumber || '—'}</td>
                      <td className="p-3">
                        <div>{d.rootCause}</div>
                        <div className="text-[11px] text-slate-400">{d.apiOrFunction}</div>
                      </td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          d.classification === 'CONFIRMED_DUPLICATE' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
                        }`}>{d.classification}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-dark-800 border-b">
                  <tr>
                    <th className="p-3">Category</th>
                    <th className="p-3">Source Ref</th>
                    <th className="p-3">Date</th>
                    <th className="p-3">Product</th>
                    <th className="p-3 text-right">Qty</th>
                    <th className="p-3">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-dark-700">
                  {findings.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-500">
                        {tr(lang, 'Tanlangan toifada muammo aniqlanmadi', 'В выбранной категории проблем нет', 'No findings in selected category')}
                      </td>
                    </tr>
                  ) : (
                    findings.slice(0, 150).map((f, idx) => (
                      <tr key={`${f.sourceRef}-${idx}`}>
                        <td className="p-3 font-mono text-[11px]">{f.category}</td>
                        <td className="p-3 font-mono">{f.sourceRef}</td>
                        <td className="p-3 font-mono">{f.date || '—'}</td>
                        <td className="p-3">{f.productName || '—'}</td>
                        <td className="p-3 text-right font-mono">{f.quantity ?? '—'}</td>
                        <td className="p-3">{f.detail}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  )
}
