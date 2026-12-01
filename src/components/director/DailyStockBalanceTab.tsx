'use client'

import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react'
import { Download, Search, Loader2, RefreshCw, FileText } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { translateProductName, translateUnit } from '@/lib/directorLocalization'
import { matchesMultilingualSearch, resolveLocalizedProductName } from '@/lib/productI18n'
import { LatestReportRequest } from '@/lib/latestReportRequest'
import { tashkentDate } from '@/lib/reportPeriod'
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
  const [selectedPreset, setSelectedPreset] = useState('parent')
  const [rangeFrom, setRangeFrom] = useState(() => tashkentDate())
  const [rangeTo, setRangeTo] = useState(() => tashkentDate())
  const requests = useRef(new LatestReportRequest())
  const params = useMemo(() => {
    if (selectedPreset !== 'parent') {
      const p = new URLSearchParams({ period: selectedPreset })
      if (selectedPreset === 'custom' && rangeFrom && rangeTo) { p.set('from', rangeFrom); p.set('to', rangeTo) }
      return p.toString()
    }
    const p = new URLSearchParams({ period: activePeriod })
    if (selectedDateId) p.set('date', selectedDateId)
    if (startDate) p.set('startDate', startDate)
    if (endDate) p.set('endDate', endDate)
    return p.toString()
  }, [activePeriod, selectedDateId, startDate, endDate, selectedPreset, rangeFrom, rangeTo])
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
  const items = useMemo(() => (report?.items || []).filter(item => !search.trim() || matchesMultilingualSearch({ productId: item.productId, name: item.name, canonicalId: item.canonicalId }, search)), [report, search])
  const visibleTotal = items.length === 0 || items.some(i => i.sum === null || !['VERIFIED', 'CALCULATED'].includes(i.dataStatus)) ? null : items.reduce((n, i) => n + Math.round(i.sum! * 100), 0) / 100
  const fmt = (value: number | null | undefined, digits = 2) => value === null || value === undefined ? '—' : value.toLocaleString('uz-UZ', { maximumFractionDigits: digits })
  const statusLabel = (status: string) => ({ VERIFIED: t('Tasdiqlangan', 'Подтверждено', 'Verified'), RECORDED_UNVERIFIED: t('Yozilgan, tasdiqlanmagan', 'Записано, не проверено', 'Recorded, unverified'), CALCULATED: t('Hisoblangan', 'Рассчитано', 'Calculated'), PARTIAL: t('Qisman mavjud', 'Частичные данные', 'Partial data'), UNKNOWN: t('Noma’lum', 'Неизвестно', 'Unknown'), NO_DATA: t('Ma’lumot yo‘q', 'Нет данных', 'No data') } as Record<string,string>)[status] || status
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
      <label className="flex items-center gap-2 text-xs">{t('Davr:', 'Период:', 'Period:')}<select aria-label="Hisobot davri" value={selectedPreset} onChange={e => setSelectedPreset(e.target.value)} className="bg-transparent border border-slate-200 dark:border-dark-700 rounded-lg p-1.5">
        <option value="parent">{t('Yuqoridagi tanlov', 'Выбор выше', 'Selection above')}</option>
        <option value="today">{t('Bugun', 'Сегодня', 'Today')}</option><option value="yesterday">{t('Kecha', 'Вчера', 'Yesterday')}</option>
        <option value="week">{t('Joriy hafta', 'Текущая неделя', 'This week')}</option><option value="lastWeek">{t('O‘tgan hafta', 'Прошлая неделя', 'Last week')}</option>
        <option value="month">{t('Joriy oy', 'Текущий месяц', 'This month')}</option><option value="lastMonth">{t('O‘tgan oy', 'Прошлый месяц', 'Last month')}</option>
        <option value="year">{t('Joriy yil', 'Текущий год', 'This year')}</option><option value="lastYear">{t('O‘tgan yil', 'Прошлый год', 'Last year')}</option>
        <option value="custom">{t('Sana oralig‘i', 'Диапазон дат', 'Date range')}</option>
      </select></label>
      {selectedPreset === 'custom' && <div className="flex gap-2 text-xs"><input aria-label="Boshlanish sanasi" type="date" value={rangeFrom} onChange={e=>setRangeFrom(e.target.value)} /><input aria-label="Tugash sanasi" type="date" value={rangeTo} onChange={e=>setRangeTo(e.target.value)} /></div>}
      <div className="flex gap-3 text-xs items-center"><button onClick={() => setRefresh(n => n + 1)} disabled={loading} aria-label="Yangilash"><RefreshCw size={14} className={loading ? 'animate-spin' : ''} /></button><button onClick={exportExcel} disabled={!report?.hasData || loading || exporting} className="flex gap-2 items-center disabled:opacity-40">{exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}Excel (.xlsx)</button></div>
    </div>
    {loading || (!report && !error) ? <div className="p-8 text-center" role="status">{t('Ma’lumot yuklanmoqda.', 'Загрузка данных.', 'Loading data.')}</div>
      : error ? <div className="p-8 text-rose-600" role="alert">{error}</div>
      : !report?.hasData ? <div className="p-8 text-center text-slate-500">{report?.period.future ? t('Tanlangan davr hali boshlanmagan. Haqiqiy ma’lumotlar mavjud emas.', 'Выбранный период еще не начался.', 'The selected period has not started.') : t('Tanlangan davr uchun hali real ma’lumotlar mavjud emas.', 'За выбранный период фактических данных пока нет.', 'No actual data is available for the selected period.')}</div>
      : <>
        <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1" aria-label="Ma’lumot ishonchliligi">
          <p>Davr: {report.period.from || 'Boshidan'} — {report.period.requestedTo}. Shakllantirildi: {report.generatedAt}. Oxirgi kirim: {report.freshness.lastInflowDate || '—'}; chiqim: {report.freshness.lastOutflowDate || '—'}; kunlik hisobot: {report.freshness.lastSourceReportDate || '—'}; yakunlangan hisobot qoldig‘i: {report.freshness.lastCompletedSnapshotDate || '—'}; so‘nggi yozilgan qoldiq: {report.freshness.lastRecordedSnapshotDate || '—'}.</p>
          <p>Holat: {report.freshness.selectedEndInputState === 'NOT_CONFIRMED' ? 'Tanlangan davr oxiridagi kunlik ma’lumot tasdiqlanmagan' : 'Kunlik hujjat mavjud'}. Tasdiqlangan mahsulotlar: {report.reliability.verifiedProducts}/{report.reliability.totalProducts}; qiymati hisoblanadiganlar: {report.reliability.knownValueProducts}/{report.reliability.totalProducts}. {report.reliability.completeValue ? 'JAMI qiymat to‘liq.' : 'JAMI qiymat noma’lum.'} {report.reliability.knownValueProducts > 0 && !report.reliability.completeValue ? `Hisoblanadigan mahsulotlar qisman summasi: ${fmt(report.reliability.partialKnownValue)} so‘m.` : ''}</p>
          <p>{report.methodology} “—”: ma’lumot yetarli emas.</p>
        </div>
        <div className="bg-white dark:bg-dark-900 rounded-2xl border border-slate-200 dark:border-dark-750 overflow-x-auto">
          <table className="w-full text-xs min-w-[1200px]">
            <thead className="bg-slate-100 dark:bg-dark-800"><tr>{(lang === 'ru' ? ['№', 'Наименование', 'Ед. изм.', 'Цена', 'Остаток (нач)', 'Приход', 'Расход', 'Передача в кухню', 'Остаток (кон)', 'Средний расход в неделю', 'Запас (недели)', 'Сумма (сум)', 'Статус данных'] : lang === 'en' ? ['№', 'Product', 'Unit', 'Unit cost', 'Opening stock', 'Inflow', 'Outflow', 'To kitchen', 'Closing stock', 'Weekly consumption', 'Coverage (weeks)', 'Value (UZS)', 'Data status'] : ['№', 'Mahsulot nomi', 'Birligi', 'Narxi', 'Boshlang‘ich qoldiq', 'Kirim', 'Chiqim', 'Oshxonaga', 'Yakuniy qoldiq', 'Haftalik sarf', 'Yetish muddati (hafta)', 'Summa (so‘m)', 'Ma’lumot holati']).map(h => <th key={h} className="p-3 text-right">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-dark-800 font-mono">{items.map((item, idx) => <tr key={item.canonicalId} className={item.endStock !== null && item.endStock < 0 ? 'bg-rose-50 text-rose-700' : 'hover:bg-slate-50 dark:hover:bg-dark-800'}>
              <td className="p-3">{idx + 1}</td><td className="p-3 font-sans"><details><summary className="cursor-pointer font-bold">{resolveLocalizedProductName({ productId: item.productId, rawName: item.name, lang })}</summary><div className="max-w-lg py-3 space-y-1 text-[11px]">
                <p>ID: {item.productId ?? 'Katalog ID aniqlanmagan'} · {item.canonicalId}</p>
                <p>Katalog bog‘lanishi: {item.identityStatus}; nomzod IDlar: {item.candidateProductIds.join(', ') || 'yo‘q'}.</p>
                <p>Boshlang‘ich manba: {item.anchor || 'Noma’lum'}</p>
                <p>Hisoblangan qoldiq: {fmt(item.expectedClosing)}; yozilgan ({item.recordedClosingDate || 'sana yo‘q'}): {fmt(item.recordedClosing)}; shu sanadagi hisob: {fmt(item.expectedAtRecordedDate)}; farq: {fmt(item.balanceDifference)}</p>
                <p>Haftalik sarf: {item.consumptionDiagnostics.lookbackStart} — {item.consumptionDiagnostics.lookbackEnd}; {item.consumptionDiagnostics.observedDays}/28 kuzatilgan kun; tasdiqlangan nol kunlar: {item.consumptionDiagnostics.confirmedZeroDays.length}; qamrov: {Math.round(item.consumptionDiagnostics.coverageRatio*100)}%.</p>
                <p>Kalendar usuli: {fmt(item.consumptionDiagnostics.calendarWeeklyAverage)}; kuzatilgan kun usuli: {fmt(item.consumptionDiagnostics.observedWeeklyAverage)}; ish kuni usuli: ma’lumot yetarli emas.</p>
                {report.reconciliation.filter(r=>r.productId===item.canonicalId && r.difference!==null && Math.abs(r.difference)>0.0001).map(r=><p key={r.sourceId+':'+r.date}>Tafovut: {r.date} · {r.sourceId} · {fmt(r.difference)} {item.unit} · {r.approval}</p>)}
                {report.movements.filter(m => m.productId === item.canonicalId).map(m => <p key={m.id}>{m.date} · {m.type} · {fmt(m.quantity)} {m.unit} · {m.actNumber || 'Akt yo‘q'} · {m.batch || 'Partiya yo‘q'} · {fmt(m.price)} · {m.status} · {m.source} · {m.warehouse}</p>)}
              </div></details></td><td className="p-3">{translateUnit(item.unit, lang)}</td>
              {[item.price, item.startStock, item.inflow, item.outflow, item.kitchenTransfer, item.endStock, item.weeklyAvg].map((v, i) => <td key={i} className="p-3 text-right">{fmt(v)}</td>)}
              <td className="p-3 text-center" title={item.coverageState}>{item.coverageState === 'NO_CONSUMPTION' ? 'Sarf mavjud emas' : item.coverageState === 'UNDEFINED' ? 'Hisoblab bo‘lmaydi' : item.coverageState === 'NEGATIVE_STOCK' ? 'Manfiy qoldiq' : fmt(item.weeksRemaining)}</td><td className="p-3 text-right font-bold">{fmt(item.sum)}</td><td className="p-3 text-right" title={item.dataStatus}>{statusLabel(item.dataStatus)}</td>
            </tr>)}</tbody>
            <tfoot className="bg-slate-900 text-amber-300 font-bold"><tr><td colSpan={11} className="p-4">JAMI {search ? '(filtrlangan mahsulotlar)' : ''}</td><td className="p-4 text-right">{visibleTotal === null ? 'Ma’lumot yetarli emas' : fmt(visibleTotal)}</td><td /></tr></tfoot>
          </table>
        </div>
        {items.length === 0 && search.trim() && <p className="text-xs text-slate-500">{t('Qidiruvga mos mahsulot topilmadi.', 'Продукт не найден.', 'No matching product found.')}</p>}
        {report.issues.length > 0 && <details className="rounded-2xl border border-amber-300 p-4 text-xs"><summary className="cursor-pointer font-bold flex gap-2"><FileText size={14} />Audit: {report.issues.length} ta diagnostika</summary><div className="max-h-96 overflow-auto">{report.issues.map((i, n) => <p key={n} className="py-1">{i.code}: {i.productId} {i.date} {i.message} {i.difference !== undefined ? `Farq: ${i.difference}` : ''} {i.sourceId}</p>)}</div></details>}
      </>}
  </div>
}
