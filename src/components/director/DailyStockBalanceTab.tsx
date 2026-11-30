'use client'

import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react'
import { Download, Search, Loader2, RefreshCw, FileText } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { translateProductName, translateUnit } from '@/lib/directorLocalization'
import { LatestReportRequest } from '@/lib/latestReportRequest'
import type { calculateInventoryReport } from '@/lib/inventoryReport'

type Report = ReturnType<typeof calculateInventoryReport>
interface Props {
  activePeriod?: 'today' | 'week' | 'month' | 'year' | 'all' | 'custom'
  startDate?: string
  endDate?: string
  selectedDateId?: string
  selectedMonthName?: string
  lang?: 'uz' | 'ru' | 'en'
}

export default function DailyStockBalanceTab({ activePeriod = 'today', startDate, endDate, selectedDateId, lang: propLang }: Props = {}) {
  const { directorLang } = useLanguage()
  const lang = propLang || directorLang
  const t = (uz: string, ru: string, en: string) => lang === 'ru' ? ru : lang === 'en' ? en : uz
  const [search, setSearch] = useState('')
  const [result, setResult] = useState<{ key: string; report: Report } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const requests = useRef(new LatestReportRequest())
  const params = useMemo(() => {
    const p = new URLSearchParams({ period: activePeriod })
    if (selectedDateId) p.set('date', selectedDateId)
    if (startDate) p.set('startDate', startDate)
    if (endDate) p.set('endDate', endDate)
    return p.toString()
  }, [activePeriod, selectedDateId, startDate, endDate])
  useEffect(() => {
    const request = requests.current.begin()
    setLoading(true); setError(null); setResult(null)
    fetch(`/api/director/stock-balance?${params}`, { cache: 'no-store', signal: request.signal })
      .then(async res => { const json = await res.json(); if (!res.ok || !json.success) throw new Error(json.error || 'Hisobot yuklanmadi'); return json })
      .then(json => { if (request.isCurrent()) setResult({ key: params, report: json.report }) })
      .catch(e => { if (request.isCurrent()) setError(e.message) })
      .finally(() => { if (request.isCurrent()) setLoading(false) })
    return () => requests.current.cancel()
  }, [params, refresh])
  const report = result?.key === params ? result.report : null
  const items = useMemo(() => (report?.items || []).filter(item => !search.trim() || `${item.name} ${translateProductName(item.name, lang)}`.toLowerCase().includes(search.trim().toLowerCase())), [report, search, lang])
  const visibleTotal = items.some(i => i.sum === null) ? null : items.reduce((n, i) => n + Math.round(i.sum! * 100), 0) / 100
  const fmt = (value: number | null | undefined, digits = 2) => value === null || value === undefined ? '—' : value.toLocaleString('uz-UZ', { maximumFractionDigits: digits })
  const exportExcel = useCallback(async () => {
    if (!report) return
    setExporting(true)
    try {
      const p = new URLSearchParams({ type: 'balance', period: 'all', lang })
      if (report.period.from) p.set('from', report.period.from)
      p.set('to', report.period.requestedTo)
      if (search.trim()) p.set('search', search.trim())
      const res = await fetch(`/api/director/export?${p}`, { cache: 'no-store' })
      if (!res.ok) throw new Error((await res.json()).error || 'Excel yuklanmadi')
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement('a'); a.href = url; a.download = `Zaxiralar_${report.period.from || 'all'}_${report.period.requestedTo}.xlsx`; a.click(); URL.revokeObjectURL(url)
    } catch (e: any) { toast.error(e.message) } finally { setExporting(false) }
  }, [report, lang, search])
  return <div className="space-y-4">
    <div className="bg-white dark:bg-dark-900 rounded-2xl p-4 border border-slate-200 dark:border-dark-750 flex flex-wrap justify-between gap-3">
      <label className="flex items-center gap-2"><Search size={14} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder={t('Mahsulot qidirish...', 'Поиск продукции...', 'Search products...')} className="bg-transparent text-xs outline-none" /></label>
      <div className="flex gap-3 text-xs items-center"><button onClick={() => setRefresh(n => n + 1)} disabled={loading} aria-label="Yangilash"><RefreshCw size={14} className={loading ? 'animate-spin' : ''} /></button><button onClick={exportExcel} disabled={!report?.hasData || loading || exporting} className="flex gap-2 items-center disabled:opacity-40">{exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}Excel (.xlsx)</button></div>
    </div>
    {loading || (!report && !error) ? <div className="p-8 text-center" role="status">{t('Ma’lumot yuklanmoqda.', 'Загрузка данных.', 'Loading data.')}</div>
      : error ? <div className="p-8 text-rose-600" role="alert">{error}</div>
      : !report?.hasData ? <div className="p-8 text-center text-slate-500">{t('Tanlangan davr uchun hali real ma’lumotlar mavjud emas.', 'За выбранный период фактических данных пока нет.', 'No actual data is available for the selected period.')}</div>
      : <>
        <p className="text-xs text-slate-500">Hisobot {report.period.asOf} gacha. {report.methodology} “—”: ma’lumot yetarli emas.</p>
        <div className="bg-white dark:bg-dark-900 rounded-2xl border border-slate-200 dark:border-dark-750 overflow-x-auto">
          <table className="w-full text-xs min-w-[1200px]">
            <thead className="bg-slate-100 dark:bg-dark-800"><tr>{(lang === 'ru' ? ['№', 'Наименование', 'Ед. изм.', 'Цена', 'Остаток (нач)', 'Приход', 'Расход', 'Передача в кухню', 'Остаток (кон)', 'Средний расход в неделю', 'Запас (недели)', 'Сумма (сум)'] : lang === 'en' ? ['№', 'Product', 'Unit', 'Unit cost', 'Opening stock', 'Inflow', 'Outflow', 'To kitchen', 'Closing stock', 'Weekly consumption', 'Coverage (weeks)', 'Value (UZS)'] : ['№', 'Mahsulot nomi', 'Birligi', 'Narxi', 'Boshlang‘ich qoldiq', 'Kirim', 'Chiqim', 'Oshxonaga', 'Yakuniy qoldiq', 'Haftalik sarf', 'Yetish muddati (hafta)', 'Summa (so‘m)']).map(h => <th key={h} className="p-3 text-right">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-dark-800 font-mono">{items.map((item, idx) => <tr key={item.canonicalId} className={item.endStock !== null && item.endStock < 0 ? 'bg-rose-50 text-rose-700' : 'hover:bg-slate-50 dark:hover:bg-dark-800'}>
              <td className="p-3">{idx + 1}</td><td className="p-3 font-sans"><details><summary className="cursor-pointer font-bold">{translateProductName(item.name, lang)}</summary><div className="max-w-lg py-3 space-y-1 text-[11px]">
                <p>ID: {item.productId ?? 'Katalog ID aniqlanmagan'} · {item.canonicalId}</p>
                <p>Boshlang‘ich manba: {item.anchor || 'Noma’lum'}</p>
                <p>Hisoblangan qoldiq: {fmt(item.expectedClosing)}; yozilgan: {fmt(item.recordedClosing)}; farq: {fmt(item.balanceDifference)}</p>
                <p>Haftalik sarf: {item.lookbackStart} — {item.lookbackEnd}; {item.observedDays} kuzatilgan kun.</p>
                {report.movements.filter(m => m.productId === item.canonicalId).map(m => <p key={m.id}>{m.date} · {m.type} · {fmt(m.quantity)} {m.unit} · {m.actNumber || 'Akt yo‘q'} · {m.batch || 'Partiya yo‘q'} · {fmt(m.price)} · {m.status} · {m.source} · {m.warehouse}</p>)}
              </div></details></td><td className="p-3">{translateUnit(item.unit, lang)}</td>
              {[item.price, item.startStock, item.inflow, item.outflow, item.kitchenTransfer, item.endStock, item.weeklyAvg].map((v, i) => <td key={i} className="p-3 text-right">{fmt(v)}</td>)}
              <td className="p-3 text-center" title={item.coverageState}>{item.coverageState === 'NO_CONSUMPTION' ? 'Sarf mavjud emas' : item.coverageState === 'UNDEFINED' ? 'Hisoblab bo‘lmaydi' : item.coverageState === 'NEGATIVE_STOCK' ? 'Manfiy qoldiq' : fmt(item.weeksRemaining)}</td><td className="p-3 text-right font-bold">{fmt(item.sum)}</td>
            </tr>)}</tbody>
            <tfoot className="bg-slate-900 text-amber-300 font-bold"><tr><td colSpan={11} className="p-4">JAMI {search ? '(filtrlangan mahsulotlar)' : ''}</td><td className="p-4 text-right">{visibleTotal === null ? 'Ma’lumot yetarli emas' : fmt(visibleTotal)}</td></tr></tfoot>
          </table>
        </div>
        {report.issues.length > 0 && <details className="rounded-2xl border border-amber-300 p-4 text-xs"><summary className="cursor-pointer font-bold flex gap-2"><FileText size={14} />Audit: {report.issues.length} ta diagnostika</summary><div className="max-h-96 overflow-auto">{report.issues.map((i, n) => <p key={n} className="py-1">{i.code}: {i.productId} {i.date} {i.message} {i.difference !== undefined ? `Farq: ${i.difference}` : ''} {i.sourceId}</p>)}</div></details>}
      </>}
  </div>
}
