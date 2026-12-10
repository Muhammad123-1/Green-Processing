'use client'

import { useState, useEffect } from 'react'
import {
  BarChart3,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Package,
  Truck,
  TrendingUp,
  Calendar,
  FileSpreadsheet,
  Printer,
  Users,
  Eye,
  X,
  Image as ImageIcon,
  ShieldCheck,
  Thermometer,
  Layers,
  ChevronRight,
  Info
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { translateProductName, translateUnit } from '@/lib/directorLocalization'
import PeriodPicker, { periodTitle, usePeriodSelection } from '@/components/director/PeriodPicker'
import { tashkentDate } from '@/lib/reportPeriod'
import QualityActWindow from '@/components/quality-acts/QualityActWindow'

/** a quality decision act (Акт условной приемки / забраковки) of the period */
interface PeriodQualityAct {
  id: number
  actNumber: string
  kind: string
  status: string
  actDate: string
  productName: string
  supplierName: string
  quantity: number | null
  unit: string
  linked: boolean
  canonicalId?: string
  names?: { uz: string; ru: string; en: string }
}

const OPEN_ACT_EVENT = 'gp:open-quality-act'
/** the rejection kinds the reports API names (Uzbek), in Russian and English */
const REASON_LABELS: Record<string, [string, string]> = {
  'Harorat rejimi buzilishi': ['Нарушение температурного режима', 'Temperature breach'],
  "Mog'orlash va chirish": ['Плесень и гниль', 'Mould and rot'],
  'Zararkunandalar shikasti': ['Вредители, насекомые', 'Pests and insects'],
  'Nekroz va kasallik': ['Некроз и болезни', 'Necrosis and disease'],
  'Kristallanish (shaffof barg)': ['Кристаллизация (прозрачный лист)', 'Glassy (transparent) leaves'],
  'Yumshoqlik va pishmaganlik': ['Мягкость, незрелость', 'Softness, unripeness'],
  'Eskirgan mahsulot': ['Залежалая продукция', 'Stale produce'],
  'Standart kalibr va shakl nomuvofiqligi': ['Несоответствие калибра и формы', 'Size and shape off standard'],
  'Ifloslanish va shira': ['Загрязнение, тля', 'Dirt and aphids'],
  'Qadoq, etiketka va material nuqsoni': ['Дефект упаковки, этикетки, материала', 'Packaging, label or material defect'],
  "Hujjatlar / Sertifikat yo'qligi": ['Нет документов / сертификата', 'Missing documents'],
  'Boshqa sifat kamchiliklari': ['Прочие дефекты качества', 'Other quality defects'],
}
const qaStatus = (status: string, f: (uz: string, ru: string, en?: string) => string) =>
  status === 'APPROVED'
    ? f('Tasdiqlangan', 'Утверждён', 'Approved')
    : status === 'SIGNED'
    ? f('Imzolangan', 'Подписан', 'Signed')
    : status === 'SIGNING'
    ? f('Imzolanmoqda', 'На подписи', 'Signing')
    : f('Qoralama', 'Черновик', 'Draft')

/** the act of a batch row: opens it in the act window */
function QualityActBadge({ act }: { act?: { id: number; actNumber: string; kind: string; status: string } | null }) {
  const { formatDual } = useLanguage()
  if (!act) return null
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent(OPEN_ACT_EVENT, { detail: act.id }))}
      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg border hover:underline ${
        act.kind === 'REJECTION'
          ? 'border-red-300 text-red-700 bg-white dark:bg-dark-900 dark:text-red-300 dark:border-red-800'
          : 'border-amber-300 text-amber-700 bg-white dark:bg-dark-900 dark:text-amber-300 dark:border-amber-800'
      }`}
      title={formatDual('Aktni ochish', 'Открыть акт', 'Open the act')}
    >
      📄 {act.actNumber} · {qaStatus(act.status, formatDual)}
    </button>
  )
}

/** a paper rejection / conditional-acceptance act (2025–2026 archive), photos on R2 */
interface PaperAct {
  id: number
  kind: string
  actNumber: string | null
  actDate: string
  productName: string
  canonicalId: string
  names: { uz: string; ru: string; en: string }
  supplierName: string | null
  quantity: number | null
  unit: string | null
  quantityText: string | null
  reason: string | null
  decision: string | null
  accepted: boolean
  photos: { url: string; originalUrl?: string; page?: number }[]
}

type ArchiveRow =
  | { source: 'paper'; date: string; canonicalId: string; name: string; act: PaperAct }
  | { source: 'system'; date: string; canonicalId: string; name: string; act: PeriodQualityAct }

const MONTHS_UZ = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr']
const MONTHS_RU = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь']
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/**
 * Every rejection and conditional-acceptance act of the period, month by month and product by product:
 * the paper acts (photos) and the acts made in the system (open in the act window).
 */
function QualityActsArchive({ acts, paper, onPreviewImage }: { acts: PeriodQualityAct[]; paper: PaperAct[]; onPreviewImage: (url: string) => void }) {
  const { formatDual, lang } = useLanguage()
  const nameOf = (n: { uz: string; ru: string; en: string } | undefined, raw: string) => (n ? (lang === 'ru' ? n.ru : lang === 'en' ? n.en : n.uz) : translateProductName(raw, lang))
  const rows: ArchiveRow[] = [
    ...paper.map((a) => ({ source: 'paper' as const, date: a.actDate, canonicalId: a.canonicalId, name: nameOf(a.names, a.productName), act: a })),
    ...acts.map((a) => ({ source: 'system' as const, date: a.actDate, canonicalId: a.canonicalId || a.productName, name: nameOf(a.names, a.productName), act: a })),
  ]
  if (!rows.length) return null
  const rejected = rows.filter((r) => r.act.kind === 'REJECTION').length
  const conditional = rows.length - rejected
  // known quantities, by the unit written on the act (boxes are not turned into kg)
  const byUnit = new Map<string, number>()
  let unknownQty = 0
  for (const r of rows) {
    const q = r.act.quantity
    const u = (r.act.unit || '').toLowerCase()
    if (q === null || q === undefined || !u) unknownQty++
    else byUnit.set(u, (byUnit.get(u) || 0) + q)
  }
  const unitLabel = (u: string) =>
    u === 'yashik' ? formatDual('yashik', 'ящ.', 'crates') : u === 'dona' ? formatDual('dona', 'шт', 'pcs') : translateUnit(u, lang)
  const monthName = (key: string) => {
    const m = Number(key.slice(5, 7)) - 1
    return `${(lang === 'ru' ? MONTHS_RU : lang === 'en' ? MONTHS_EN : MONTHS_UZ)[m]} ${key.slice(0, 4)}`
  }
  const dm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`
  const months = new Map<string, Map<string, ArchiveRow[]>>()
  for (const r of [...rows].sort((a, b) => b.date.localeCompare(a.date))) {
    const mk = r.date.slice(0, 7)
    const pm = months.get(mk) || new Map<string, ArchiveRow[]>()
    const list = pm.get(r.name) || []
    list.push(r)
    pm.set(r.name, list)
    months.set(mk, pm)
  }

  return (
    <div className="p-4 sm:p-5 bg-white dark:bg-dark-900 rounded-2xl border border-slate-200 dark:border-dark-750 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm text-slate-900 dark:text-white">
            {formatDual('Rad etish va shartli qabul aktlari', 'Акты забраковки и условной приёмки', 'Rejection and conditional acceptance acts')}
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {formatDual(
              "Oyma-oy, mahsulotma-mahsulot. Qog'oz aktlarning matni qo'lyozmadan ko'chirilgan — aniq matn rasmda.",
              'По месяцам и продуктам. Текст бумажных актов переписан с рукописи — точный текст на фото.',
              'By month and product. Paper acts are transcribed from handwriting; the photo is the record.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-[11px] font-bold">
          <span className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900">
            {formatDual('Rad etilgan', 'Забраковано', 'Rejected')}: {rejected}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900">
            {formatDual('Shartli qabul', 'Условно принято', 'Conditional')}: {conditional}
          </span>
          {[...byUnit].map(([u, q]) => (
            <span key={u} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 dark:bg-dark-800 dark:text-slate-200">
              {q.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} {unitLabel(u)}
            </span>
          ))}
          {unknownQty > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 dark:bg-dark-800">
              {formatDual('miqdori yozilmagan', 'кол-во не указано', 'quantity not written')}: {unknownQty}
            </span>
          )}
        </div>
      </div>

      {[...months].map(([mk, products]) => (
        <div key={mk} className="space-y-2">
          <div className="text-xs font-black uppercase tracking-wide text-slate-500 border-b border-slate-100 dark:border-dark-800 pb-1">
            {monthName(mk)} · {[...products.values()].reduce((s, l) => s + l.length, 0)} {formatDual('ta akt', 'актов', 'acts')}
          </div>
          {[...products].map(([name, list]) => (
            <div key={name} className="rounded-xl border border-slate-200 dark:border-dark-750 overflow-hidden">
              <div className="px-3 py-1.5 bg-slate-50 dark:bg-dark-850 text-xs font-bold text-slate-800 dark:text-slate-100">
                {name} <span className="font-medium text-slate-400">· {list.length}</span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-dark-800">
                {list.map((r) => {
                  const a = r.act
                  const isRej = a.kind === 'REJECTION'
                  return (
                    <div key={`${r.source}-${a.id}`} className="px-3 py-2.5 flex flex-col lg:flex-row gap-3">
                      <div className="flex-1 min-w-0 space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-slate-600 dark:text-slate-300">{dm(r.date)}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${isRej ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'}`}>
                            {isRej ? formatDual('RAD ETILDI', 'ЗАБРАКОВАНО', 'REJECTED') : formatDual('SHARTLI QABUL', 'УСЛОВНО ПРИНЯТО', 'CONDITIONAL')}
                          </span>
                          <span className="text-[10px] font-bold text-slate-400">
                            {r.source === 'paper'
                              ? `${formatDual("Qog'oz akt", 'Бумажный акт', 'Paper act')}${r.act.actNumber ? ` №${r.act.actNumber}` : ''}`
                              : `${formatDual('Tizimda', 'В системе', 'In the system')} · ${(r.act as PeriodQualityAct).actNumber}`}
                          </span>
                          <span className="text-slate-600 dark:text-slate-300 font-semibold">{a.supplierName || '—'}</span>
                          <span className="font-mono text-slate-500">
                            {r.source === 'paper'
                              ? (r.act as PaperAct).quantityText || '—'
                              : a.quantity === null
                              ? '—'
                              : `${a.quantity.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} ${translateUnit(a.unit || '', lang)}`}
                          </span>
                        </div>
                        {r.source === 'paper' ? (
                          <>
                            {(r.act as PaperAct).reason && <p className="text-slate-700 dark:text-slate-200">{(r.act as PaperAct).reason}</p>}
                            {(r.act as PaperAct).decision && (
                              <p className="text-slate-500">
                                <b>{formatDual('Qaror', 'Решение', 'Decision')}:</b> {(r.act as PaperAct).decision}
                              </p>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => window.dispatchEvent(new CustomEvent(OPEN_ACT_EVENT, { detail: a.id }))}
                            className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                          >
                            📄 {formatDual('Aktni ochish', 'Открыть акт', 'Open the act')} · {qaStatus((r.act as PeriodQualityAct).status, formatDual)}
                          </button>
                        )}
                      </div>
                      {r.source === 'paper' && (r.act as PaperAct).photos.length > 0 && (
                        <div className="flex gap-2 shrink-0">
                          {(r.act as PaperAct).photos.map((ph, i) => (
                            <div key={i} className="flex flex-col items-center gap-0.5">
                              <button type="button" onClick={() => onPreviewImage(ph.url)} title={formatDual('Rasmni kattalashtirish', 'Увеличить фото', 'Enlarge')}>
                                <img src={ph.url} alt={`${name} ${dm(r.date)}`} loading="lazy" className="h-20 w-16 object-cover rounded-lg border border-slate-200 dark:border-dark-700 hover:ring-2 hover:ring-emerald-400" />
                              </button>
                              {ph.originalUrl && (
                                <a href={ph.originalUrl} target="_blank" rel="noreferrer" className="text-[9px] text-slate-400 hover:underline">
                                  {formatDual('asl', 'оригинал', 'original')}
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

interface InspectorStat {
  name: string
  total: number
  accepted: number
  rejected: number
  conditional: number
  totalQuantity?: number
  acceptRate: number
}

interface RejectedInspection {
  id: number
  actNumber: string
  inspectionDate: string
  supplierName: string
  productName: string
  batchNumber: string
  quantity: number
  quantityUnit: string
  temperature?: number | null
  temperatureUnit?: string
  conclusion: string
  notes?: string | null
  inspector: string
  status: string
  rating?: number | null
  category: string
  images: { id: number; url: string; type?: string | null }[]
  qualityAct?: { id: number; actNumber: string; kind: string; status: string } | null
}

interface MonthlyStats {
  total: number
  accepted: number
  rejected: number
  conditional: number
  totalQuantity: number
  acceptRate: number
  byProduct: { productId: number; name: string; count: number; totalQuantity: number; accepted: number; rejected: number }[]
  bySupplier: { supplierId: number; name: string; count: number; totalQuantity: number; accepted: number; rejected: number }[]
  byInspector: InspectorStat[]
  rejectedInspections: RejectedInspection[]
  rejectionReasons: { reason: string; count: number }[]
  /** rejected / conditional paper acts of the period (listed in their own section, with photos) */
  paperActsInPeriod?: number
}

interface ProductOption {
  canonicalId: string
  count: number
  uz: string
  ru: string
  en: string
}

interface YearlyStats {
  yearlySummary: {
    total: number
    accepted: number
    rejected: number
    conditional: number
    totalQuantity: number
    acceptRate: number
  }
  monthlyData: {
    key: string
    year: number
    month: number
    monthName?: string
    total: number
    accepted: number
    rejected: number
    conditional: number
    quantity: number
    acceptRate: number
  }[]
  byInspector: InspectorStat[]
  rejectedInspections: RejectedInspection[]
  rejectionReasons: { reason: string; count: number }[]
}

type ReportData = MonthlyStats & YearlyStats & { products: ProductOption[]; firstYear: number; from: string; to: string; qualityActs?: PeriodQualityAct[]; paperActs?: PaperAct[]; viewerRole?: string }

function localizeInspectorName(name: string, formatDual: (uz: string, ru: string, en?: string) => string): string {
  const n = (name || '').trim()
  if (n === 'Sifat Nazorati (QC)') return formatDual('Sifat Nazorati (QC)', 'Контроль качества (QC)', 'Quality Control (QC)')
  if (n === 'Sifat Nazorati') return formatDual('Sifat Nazorati', 'Контроль качества', 'Quality Control')
  if (n === 'Sifat Nazoratchisi') return formatDual('Sifat Nazoratchisi', 'Контролер качества', 'QC Inspector')
  return n
}

export default function ReportsPage() {

  const now = new Date()
  const { formatDual, formatUnit, lang } = useLanguage()
  const kgUnit = formatUnit('kg')
  const tnUnit = formatUnit('tn')
  const lng = (lang === 'ru' || lang === 'en' ? lang : 'uz') as 'uz' | 'ru' | 'en'
  const today = tashkentDate()
  // the period chooser of the director's pages (Bugun · Hafta · Oy · Yil · Yillar) and a product
  const { kind, sel, choose, span } = usePeriodSelection('gp.reports.period', today, 'month')
  const [product, setProduct] = useState('')
  const [products, setProducts] = useState<ProductOption[]>([])
  const [firstYear, setFirstYear] = useState(now.getFullYear() - 1)
  const [report, setReport] = useState<ReportData | null>(null)
  const [loading, setLoading] = useState(false)
  const [previewImage, setPreviewImage] = useState<string | null>(null)
  const [openActId, setOpenActId] = useState<number | null>(null)
  useEffect(() => {
    const onOpen = (e: Event) => setOpenActId(Number((e as CustomEvent).detail) || null)
    window.addEventListener(OPEN_ACT_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_ACT_EVENT, onOpen)
  }, [])
  // a year or several: month by month; a shorter period: the acts themselves
  const byMonths = kind === 'year' || kind === 'years'

  useEffect(() => {
    let alive = true
    setLoading(true)
    const params = new URLSearchParams({ from: span.from, to: span.to })
    if (product) params.set('product', product)
    fetch(`/api/reports?${params}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ReportData | null) => {
        if (!alive || !data) return
        setReport(data)
        if (Array.isArray(data.products)) setProducts(data.products)
        if (data.firstYear) setFirstYear(data.firstYear)
      })
      .catch(() => {})
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [span.from, span.to, product])

  const productName = (p: ProductOption) => (lng === 'ru' ? p.ru : lng === 'en' ? p.en : p.uz)
  const title = periodTitle(kind, sel, today, lng)

  return (
    <div className="space-y-6 animate-enter">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 p-5 rounded-2xl shadow-sm">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
            {formatDual("Tahliliy Hisobotlar va Statistika", "Аналитические отчеты и статистика", "Analytical Reports & Analytics")}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {formatDual(
              "Xomashyo kirimi · Qabul qiluvchi xodimlar · Rad etilgan partiyalar sababi va foto-dalillari",
              "Приемка сырья · Ответственные сотрудники · Причины отклонений и фото-доказательства",
              "Incoming raw materials · Receiving inspectors · Defect reasons and photo evidence"
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-dark-800 dark:hover:bg-dark-750 border border-slate-200 dark:border-dark-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-all shadow-sm"
          >
            <Printer size={15} />
            <span>{formatDual("Chop etish", "Печать", "Print")}</span>
          </button>
          <a
            href={`/api/reports/excel?lang=${lang || 'uz'}`}
            download
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-lg shadow-emerald-600/20 active:scale-95"
          >
            <FileSpreadsheet size={15} />
            <span>{formatDual("Excel Reyestr", "Excel Реестр", "Excel Registry")}</span>
          </a>
        </div>
      </div>

      {/* Filter Toolbar: period and product */}
      <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-4 shadow-sm">
        <div className="flex items-center gap-3 flex-wrap justify-between">
          <div className="flex items-center gap-3 flex-wrap">
            <PeriodPicker kind={kind} sel={sel} onChoose={choose} today={today} firstYear={firstYear} lang={lng} />
            <select
              aria-label={formatDual('Mahsulot tanlash', 'Выбор продукта', 'Select product')}
              className="bg-white dark:bg-dark-800 border border-slate-200 dark:border-dark-700 text-xs font-bold rounded-xl px-3 py-2 text-slate-800 dark:text-slate-200 outline-none focus:ring-2 focus:ring-emerald-500 max-w-[260px]"
              value={product}
              onChange={(e) => setProduct(e.target.value)}
            >
              <option value="">{formatDual('Barcha mahsulotlar', 'Все продукты', 'All products')}</option>
              {products.map((p) => (
                <option key={p.canonicalId} value={p.canonicalId}>{productName(p)}</option>
              ))}
            </select>
          </div>

          <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
            {title}
            {product && products.find((p) => p.canonicalId === product) ? ` · ${productName(products.find((p) => p.canonicalId === product)!)}` : ''}
          </div>
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="flex items-center justify-center py-24 bg-white dark:bg-dark-900 rounded-3xl border border-slate-200 dark:border-dark-750">
          <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : report && byMonths ? (
        <YearlyReport data={report} title={title} onPreviewImage={setPreviewImage} />
      ) : report ? (
        <MonthlyReport data={report} onPreviewImage={setPreviewImage} />
      ) : null}

      {!loading && report && <QualityActsArchive acts={report.qualityActs || []} paper={report.paperActs || []} onPreviewImage={setPreviewImage} />}
      {openActId !== null && (
        <QualityActWindow actId={openActId} userRole={report?.viewerRole || ''} onClose={() => setOpenActId(null)} />
      )}

      {/* Image Lightbox Modal */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in"
          onClick={() => setPreviewImage(null)}
        >
          <div className="relative max-w-3xl w-full bg-dark-900 rounded-3xl overflow-hidden p-2 border border-slate-700 shadow-2xl" onClick={e => e.stopPropagation()}>
            <button
              onClick={() => setPreviewImage(null)}
              className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black transition-colors"
            >
              <X size={18} />
            </button>
            <img src={previewImage} alt="Defekt dalili" className="w-full max-h-[80vh] object-contain rounded-2xl mx-auto" />
            <div className="p-3 text-center text-xs text-slate-400">
              {formatDual("Qabul jarayonida olingan foto-dalil", "Фото-доказательство дефекта при приемке", "Defect photo evidence during receiving")}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function MonthlyReport({
  data,
  onPreviewImage,
}: {
  data: MonthlyStats
  onPreviewImage: (url: string) => void
}) {
  const { formatDual, formatUnit, lang } = useLanguage()
  const kgUnit = formatUnit('kg')
  const tnUnit = formatUnit('tn')
  const acceptRate = data.acceptRate

  const statusPieData = [
    { name: formatDual("Qabul", "Принято", "Accepted"), value: data.accepted, color: '#10b981' },
    { name: formatDual("Rad etildi", "Отклонено", "Rejected"), value: data.rejected, color: '#ef4444' },
    { name: formatDual("Shartli", "Условно", "Conditional"), value: data.conditional, color: '#f59e0b' },
  ].filter(d => d.value > 0)

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard
          icon={<BarChart3 className="text-blue-500" size={20} />}
          label={formatDual("Jami aktlar", "Всего актов", "Total acts")}
          value={`${data.total} ${formatDual('ta', 'шт', 'pcs')}`}
          subtext={`${(data.totalQuantity / 1000).toFixed(1)} ${tnUnit} ${formatDual("xomashyo", "сырья", "raw material")}`}
          color="blue"
        />
        <StatCard
          icon={<CheckCircle className="text-emerald-500" size={20} />}
          label={formatDual("Qabul qilindi", "Принято", "Accepted")}
          value={`${data.accepted} ${formatDual('ta', 'шт', 'pcs')}`}
          subtext={`${acceptRate}% ${formatDual("qabul darajasi", "приемка", "accept rate")}`}
          color="emerald"
        />
        <StatCard
          icon={<XCircle className="text-red-500" size={20} />}
          label={formatDual("Rad etildi", "Отклонено", "Rejected")}
          value={`${data.rejected} ${formatDual('ta', 'шт', 'pcs')}`}
          subtext={`${data.total > 0 ? ((data.rejected / data.total) * 100).toFixed(1) : 0}% ${formatDual("brak / qaytarish", "брак", "defect")}`}
          color="red"
        />
        <StatCard
          icon={<AlertTriangle className="text-amber-500" size={20} />}
          label={formatDual("Shartli qabul", "Условно", "Conditional")}
          value={`${data.conditional} ${formatDual('ta', 'шт', 'pcs')}`}
          subtext={formatDual("Sexda qayta ishlash", "Переработка", "Processing")}
          color="amber"
        />
      </div>

      {/* Acceptance Rate & Status Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Rate Progress Bar */}
        <div className="lg:col-span-2 bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <ShieldCheck size={18} className="text-emerald-500" />
                {formatDual("Umumiy qabul qilish darajasi", "Общий уровень приемки", "Overall Acceptance Rate")}
              </span>
              <span className="text-xl font-black text-emerald-600 dark:text-emerald-400">{acceptRate}%</span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-dark-800 rounded-full h-4 overflow-hidden p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-400 transition-all duration-700 shadow-sm"
                style={{ width: `${acceptRate}%` }}
              />
            </div>
            <div className="flex justify-between mt-2 text-xs font-semibold text-slate-400">
              <span>0% ({formatDual("To'liq rad", 'Полный отказ', 'Fully rejected')})</span>
              <span>50%</span>
              <span>100% ({formatDual('Benuqson qabul', 'Принято без замечаний', 'Accepted without issues')})</span>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-dark-800 grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40">
              <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400 block">{formatDual("Qabul", "Принято", "Accepted")}</span>
              <span className="text-base font-black text-emerald-600 dark:text-emerald-300">{data.accepted}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/40">
              <span className="text-[10px] font-bold uppercase text-red-700 dark:text-red-400 block">{formatDual("Rad", "Отклонено", "Rejected")}</span>
              <span className="text-base font-black text-red-600 dark:text-red-300">{data.rejected}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40">
              <span className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400 block">{formatDual("Shartli", "Условно", "Conditional")}</span>
              <span className="text-base font-black text-amber-600 dark:text-amber-300">{data.conditional}</span>
            </div>
          </div>
        </div>

        {/* Status Pie Chart */}
        <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-5 shadow-sm flex flex-col items-center justify-center">
          <h3 className="font-bold text-xs uppercase tracking-wider text-slate-500 mb-2">
            {formatDual("Partiyalar Nisbati", "Соотношение партий", "Batch Status Ratio")}
          </h3>
          <div className="w-full h-44">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusPieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={65}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {statusPieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(value, name) => [`${value} ${formatDual('ta', 'шт', 'pcs')}`, name]} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap justify-center items-center gap-3 text-xs font-semibold mt-2">
            <span className="flex items-center gap-1 text-emerald-600">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> {formatDual("Qabul", "Принято", "Accepted")} ({data.accepted})
            </span>
            <span className="flex items-center gap-1 text-red-500">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500" /> {formatDual("Rad", "Отклонено", "Rejected")} ({data.rejected})
            </span>
            {data.conditional > 0 && (
              <span className="flex items-center gap-1 text-amber-500">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> {formatDual("Shartli", "Условно", "Conditional")} ({data.conditional})
              </span>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 1: KIM TOMONIDAN QABUL QILINYAPTI (INSPECTORS ANALYTICS) */}
      <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-dark-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center">
              <Users size={16} />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-sm">
                {formatDual("Kim tomonidan qabul qilinyapti (Mas'ul xodimlar)", "Кем принимается (Ответственные сотрудники)", "Who accepted (Responsible inspectors)")}
              </h3>
              <p className="text-[11px] text-slate-500">
                {formatDual("Har bir nazoratchi bo'yicha qabul qilingan va rad etilgan aktlar statistikasi", "Статистика принятых и отклоненных актов по каждому инспектору", "Inspected acts, accept & reject stats per inspector")}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 bg-blue-50 dark:bg-blue-950/50 text-blue-600 rounded-lg border border-blue-200 dark:border-blue-800">
            {data.byInspector.length} {formatDual("nafar nazoratchi", "инспекторов", "inspectors")}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {data.byInspector.map((ins, idx) => (
            <div key={idx} className="p-4 rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50/50 dark:bg-dark-800/50 hover:shadow-xs transition-all">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="min-w-0">
                  <h4 className="font-bold text-xs text-slate-900 dark:text-white truncate">{localizeInspectorName(ins.name, formatDual)}</h4>
                  <span className="text-[10px] text-slate-400">
                    {ins.total} {formatDual('ta akt rasmiylashtirgan', 'актов оформлено', 'acts documented')}
                  </span>
                </div>
                <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950 px-2 py-0.5 rounded-md">
                  {ins.acceptRate}%
                </span>
              </div>

              <div className="w-full bg-slate-200 dark:bg-dark-700 h-1.5 rounded-full overflow-hidden mb-3">
                <div className="h-full bg-emerald-500" style={{ width: `${ins.acceptRate}%` }} />
              </div>

              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-200 dark:border-dark-700">
                <span className="text-emerald-600">{formatDual('Qabul:', 'Принято:', 'Accepted:')} {ins.accepted}</span>
                <span className="text-red-500">{formatDual('Rad:', 'Отклонено:', 'Rejected:')} {ins.rejected}</span>
                {ins.conditional > 0 && <span className="text-amber-500">{formatDual('Shartli:', 'Условно:', 'Cond.:')} {ins.conditional}</span>}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 2: BULOR NEGA RAD ETILDI (REJECTIONS & REASONS WITH PHOTOS) */}
      <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-dark-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-600 flex items-center justify-center">
              <XCircle size={16} />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-sm">
                {formatDual("Nega rad etildi? (Defektlar va Dalolatnomalar tahlili)", "Почему отклонено? (Анализ дефектов и актов)", "Why was it rejected? (Defect & Rejection Evidence)")}
              </h3>
              <p className="text-[11px] text-slate-500">
                {formatDual("Rad etilgan partiyalar sabablari, xulosalar, xodimlar izohlari va foto-dalillar", "Причины отклонений, заключения, отзывы сотрудников и фото-доказательства", "Rejection reasons, conclusions, inspector notes and photos")}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 bg-red-50 dark:bg-red-950/50 text-red-600 rounded-lg border border-red-200 dark:border-red-800 shrink-0">
            {data.rejected + data.conditional} {formatDual("ta rad / shartli partiya", "отклонённых / условных партий", "rejected / conditional batches")}
          </span>
        </div>

        {/* Rejection categories breakdown */}
        {data.rejectionReasons.length > 0 && (
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400 block mb-2">
              {formatDual("Asosiy rad etilish sabablari:", "Основные причины отклонения:", "Main rejection categories:")}
            </span>
            <div className="flex flex-wrap gap-2">
              {data.rejectionReasons.map((r, idx) => (
                <div key={idx} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs font-bold text-red-800 dark:text-red-300">
                  <span>{REASON_LABELS[r.reason] ? formatDual(r.reason, REASON_LABELS[r.reason][0], REASON_LABELS[r.reason][1]) : r.reason}</span>
                  <span className="bg-red-200 dark:bg-red-900 px-1.5 py-0.2 rounded-md text-[10px]">{r.count} ta</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* List of Rejected / Conditional Acts */}
        {data.rejectedInspections.length === 0 && (data.paperActsInPeriod || 0) > 0 ? (
          <div className="text-center py-6 bg-amber-50/60 dark:bg-amber-950/20 rounded-xl border border-amber-200 dark:border-amber-800/40 text-amber-800 dark:text-amber-300 text-xs font-semibold">
            {formatDual(
              `Bu davrdagi ${data.paperActsInPeriod} ta rad / shartli akt qog'ozda yozilgan — ular rasmlari bilan pastdagi «Rad etish va shartli qabul aktlari» bo'limida.`,
              `${data.paperActsInPeriod} актов забраковки / условной приёмки за период — бумажные; они с фото в разделе «Акты забраковки и условной приёмки» ниже.`,
              `${data.paperActsInPeriod} rejection / conditional acts of the period are on paper; they are below, with photos.`
            )}
          </div>
        ) : data.rejectedInspections.length === 0 ? (
          <div className="text-center py-8 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-xl border border-emerald-200 dark:border-emerald-800/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
            {formatDual("Tanlangan davrda barcha partiyalar to'liq qabul qilingan! Rad etilgan xomashyo yo'q.", "За выбранный период все партии приняты! Отклонений нет.", "All batches were accepted in this period! No rejections.")}
          </div>
        ) : (
          <div className="space-y-3">
            {data.rejectedInspections.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/20 dark:bg-red-950/10 space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-black text-slate-900 dark:text-white font-mono bg-white dark:bg-dark-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-dark-700">
                      {item.actNumber}
                    </span>
                    <h4 className="font-bold text-xs sm:text-sm text-slate-800 dark:text-slate-100">
                      {translateProductName(item.productName, lang)}
                    </h4>
                    <span className="text-xs text-slate-500 font-medium">— {item.supplierName}</span>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-[11px] font-black px-2.5 py-0.5 rounded-full ${item.status === 'REJECTED' ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'}`}>
                      {item.status === 'REJECTED' ? formatDual("RAD ETILDI", "ОТКЛОНЕНО", "REJECTED") : formatDual("SHARTLI", "УСЛОВНО", "CONDITIONAL")}
                    </span>
                    <QualityActBadge act={item.qualityAct} />
                    <span className="text-xs text-slate-400 font-mono">
                      {new Date(item.inspectionDate).toLocaleDateString('uz-UZ')}
                    </span>
                  </div>
                </div>

                {/* Rejection reason & conclusion */}
                <div className="bg-white dark:bg-dark-900 border border-red-200 dark:border-red-900/50 rounded-xl p-3">
                  <div className="flex items-start gap-2">
                    <AlertTriangle size={15} className="text-red-500 shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs">
                      <p className="font-bold text-red-900 dark:text-red-200 leading-snug">
                        {item.conclusion}
                      </p>
                      {item.notes && (
                        <p className="text-slate-600 dark:text-slate-400 italic">
                          "{item.notes}"
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Details Footer: Inspector, Quantity, Temperature & Photo Evidence */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span>
                      {formatDual("Tekshiruvchi:", "Инспектор:", "Inspector:")} <b>{item.inspector}</b>
                    </span>
                    <span>•</span>
                    <span>
                      {formatDual("Miqdor:", "Объем:", "Qty:")} <b>{Number(item.quantity).toLocaleString('uz-UZ', { maximumFractionDigits: 1 })} {translateUnit(item.quantityUnit, lang)}</b>
                    </span>
                    {item.temperature !== null && item.temperature !== undefined && (
                      <>
                        <span>•</span>
                        <span className="flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                          <Thermometer size={12} className="text-orange-500" /> {item.temperature} {item.temperatureUnit}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Photos */}
                  {item.images.length > 0 ? (
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                        <ImageIcon size={12} /> {formatDual("Dalil:", "Фото:", "Photo:")}
                      </span>
                      {item.images.map((img) => (
                        <button
                          key={img.id}
                          onClick={() => onPreviewImage(img.url)}
                          className="relative group rounded-lg overflow-hidden border border-red-200 dark:border-red-800 w-10 h-10 shrink-0"
                          title="Rasmni kattalashtirib ko'rish"
                        >
                          <img src={img.url} alt="Defekt" className="w-full h-full object-cover group-hover:scale-110 transition-transform" />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <Eye size={12} className="text-white" />
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[10px] text-slate-400 italic">
                      {formatDual("Foto-dalil biriktirilmagan", "Фото не прикреплено", "No photo attached")}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SECTION 3: TOP PRODUCTS & TOP SUPPLIERS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* By Product */}
        <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-dark-800">
            <Package size={16} className="text-purple-500" />
            <h3 className="font-black text-slate-900 dark:text-white text-sm">
              {formatDual("Mahsulotlar bo'yicha kirim", "Приемка по продуктам", "Receiving by Product")}
            </h3>
          </div>
          <div className="space-y-3">
            {data.byProduct.slice(0, 8).map((p) => {
              const pct = data.total > 0 ? Math.round((p.count / data.total) * 100) : 0
              return (
                <div key={p.productId}>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-slate-800 dark:text-slate-200 truncate flex-1">
                      {translateProductName(p.name, lang)}
                    </span>
                    <span className="text-slate-500 ml-2">
                      {p.count} {formatDual('ta', 'шт', 'pcs')} ({Number(p.totalQuantity).toLocaleString('uz-UZ', { maximumFractionDigits: 1 })} {kgUnit})
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-dark-800 rounded-full h-2 overflow-hidden">
                    <div className="h-full rounded-full bg-purple-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* By Supplier */}
        <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-dark-800">
            <Truck size={16} className="text-cyan-500" />
            <h3 className="font-black text-slate-900 dark:text-white text-sm">
              {formatDual("Ta'minotchilar bo'yicha kirim", "Поставки по поставщикам", "Receiving by Supplier")}
            </h3>
          </div>
          <div className="space-y-3">
            {data.bySupplier.slice(0, 8).map((s) => {
              const pct = data.total > 0 ? Math.round((s.count / data.total) * 100) : 0
              return (
                <div key={s.supplierId}>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-slate-800 dark:text-slate-200 truncate flex-1">{s.name}</span>
                    <span className="text-slate-500 ml-2">
                      {s.count} {formatDual('ta', 'шт', 'pcs')}{s.totalQuantity ? ` (${Number(s.totalQuantity).toLocaleString('uz-UZ', { maximumFractionDigits: 1 })} ${kgUnit})` : ''}
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-dark-800 rounded-full h-2 overflow-hidden">
                    <div className="h-full rounded-full bg-cyan-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

function YearlyReport({
  data,
  title,
  onPreviewImage,
}: {
  data: YearlyStats
  title: string
  onPreviewImage: (url: string) => void
}) {
  const { formatDual, formatUnit, lang } = useLanguage()
  const kgUnit = formatUnit('kg')
  const tnUnit = formatUnit('tn')
  const summary = data.yearlySummary || {
    total: data.monthlyData.reduce((s, m) => s + m.total, 0),
    accepted: data.monthlyData.reduce((s, m) => s + m.accepted, 0),
    rejected: data.monthlyData.reduce((s, m) => s + m.rejected, 0),
    conditional: data.monthlyData.reduce((s, m) => s + m.conditional, 0),
    totalQuantity: data.monthlyData.reduce((s, m) => s + (m.quantity || 0), 0),
    acceptRate: 0
  }
  summary.acceptRate = summary.total > 0 ? Math.round((summary.accepted / summary.total) * 100) : 0
  // a month of the chart: its short name, with the year when the period spans several
  const shortMonths = lang === 'ru' ? MONTHS_RU : lang === 'en' ? MONTHS_EN : MONTHS_UZ
  const manyYears = new Set(data.monthlyData.map((m) => m.year)).size > 1
  const chartData = data.monthlyData.map((m) => ({
    ...m,
    monthName: `${shortMonths[m.month - 1].slice(0, 3)}${manyYears ? ` ${String(m.year).slice(2)}` : ''}`,
  }))

  return (
    <div className="space-y-6">
      {/* Annual KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard
          icon={<BarChart3 className="text-blue-500" size={20} />}
          label={formatDual("Jami aktlar", "Всего актов", "Total acts")}
          value={`${summary.total} ta`}
          subtext={`${(summary.totalQuantity / 1000).toFixed(1)} ${formatUnit('tn')} ${formatDual("kirim", "приход", "received")}`}
          color="blue"
        />
        <StatCard
          icon={<CheckCircle className="text-emerald-500" size={20} />}
          label={formatDual("Qabul qilindi", "Принято", "Accepted")}
          value={`${summary.accepted} ta`}
          subtext={`${summary.acceptRate}% ${formatDual("qabul darajasi", "уровень приемки", "acceptance rate")}`}
          color="emerald"
        />
        <StatCard
          icon={<XCircle className="text-red-500" size={20} />}
          label={formatDual("Rad etilgan", "Отклонено", "Rejected")}
          value={`${summary.rejected} ta`}
          subtext={`${summary.total > 0 ? ((summary.rejected / summary.total) * 100).toFixed(1) : 0}% ${formatDual("brak darajasi", "уровень брака", "defect rate")}`}
          color="red"
        />
        <StatCard
          icon={<AlertTriangle className="text-amber-500" size={20} />}
          label={formatDual("Shartli", "Условно", "Conditional")}
          value={`${summary.conditional} ta`}
          subtext={formatDual("Qayta ishlangan", "Переработано", "Processed")}
          color="amber"
        />
      </div>

      {/* Recharts Modern Monthly Bar Chart */}
      <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-dark-800">
          <div className="flex items-center gap-2">
            <TrendingUp size={18} className="text-emerald-500" />
            <h3 className="font-black text-slate-900 dark:text-white text-base">
              {title} — {formatDual("Oylik qabul va rad qilish dinamikasi", "Ежемесячная динамика приемки и брака", "Monthly acceptance and defect dynamics")}
            </h3>
          </div>
          <span className="text-xs text-slate-400 font-medium">{data.monthlyData.length} {formatDual("oy ko'rsatkichlari", 'мес. показатели', 'months')}</span>
        </div>

        <div className="w-full h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 10 }}>
              <XAxis dataKey="monthName" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                formatter={(val, name) => [
                  `${val} ${formatDual('ta', 'шт', 'pcs')}`,
                  name === 'accepted' ? formatDual('Qabul', 'Принято', 'Accepted') : name === 'rejected' ? formatDual('Rad etildi', 'Отклонено', 'Rejected') : formatDual('Shartli', 'Условно', 'Conditional')
                ]}
              />
              <Legend formatter={(val) => val === 'accepted' ? formatDual('Qabul', 'Принято', 'Accepted') : val === 'rejected' ? formatDual('Rad etildi', 'Отклонено', 'Rejected') : formatDual('Shartli', 'Условно', 'Conditional')} />
              <Bar dataKey="accepted" fill="#10b981" radius={[4, 4, 0, 0]} name="accepted" />
              <Bar dataKey="rejected" fill="#ef4444" radius={[4, 4, 0, 0]} name="rejected" />
              <Bar dataKey="conditional" fill="#f59e0b" radius={[4, 4, 0, 0]} name="conditional" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* SECTION: YILLIK KIM TOMONIDAN QABUL QILINDI */}
      {data.byInspector && data.byInspector.length > 0 && (
        <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-dark-800">
            <div className="flex items-center gap-2">
              <Users size={16} className="text-blue-500" />
              <h3 className="font-black text-slate-900 dark:text-white text-sm">
                {formatDual("Yillik: Kim tomonidan qabul qilindi", "За год: Кем принималось", "Annual: Inspector Acceptance Stats")}
              </h3>
            </div>
            <span className="text-xs font-bold text-slate-500">
              {data.byInspector.length} {formatDual('nafar xodim', 'сотрудников', 'staff')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {data.byInspector.map((ins, idx) => (
              <div key={idx} className="p-4 rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50/50 dark:bg-dark-800/50">
                <div className="flex items-start justify-between gap-1 mb-2">
                  <h4 className="font-bold text-xs text-slate-900 dark:text-white truncate">{localizeInspectorName(ins.name, formatDual)}</h4>
                  <span className="text-xs font-black text-emerald-600 bg-emerald-100 dark:bg-emerald-950 px-2 py-0.5 rounded-md">
                    {ins.acceptRate}%
                  </span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-dark-700 h-1.5 rounded-full overflow-hidden mb-2">
                  <div className="h-full bg-emerald-500" style={{ width: `${ins.acceptRate}%` }} />
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 font-semibold">
                  <span>{formatDual('Jami:', 'Всего:', 'Total:')} {ins.total} {formatDual('ta', 'шт', 'acts')}</span>
                  <span className="text-emerald-600">{formatDual('Qabul:', 'Принято:', 'Accepted:')} {ins.accepted}</span>
                  <span className="text-red-500">{formatDual('Rad:', 'Отклонено:', 'Rejected:')} {ins.rejected}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION: YILLIK RAD ETILGAN PARTIYALAR */}
      {data.rejectedInspections && data.rejectedInspections.length > 0 && (
        <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-dark-800">
            <div className="flex items-center gap-2">
              <XCircle size={16} className="text-red-500" />
              <h3 className="font-black text-slate-900 dark:text-white text-sm">
                {formatDual("Yillik rad etilgan partiyalar ro'yxati va sabablari", "Годовой реестр отклоненных партий и причин", "Annual rejected batches & reasons")}
              </h3>
            </div>
            <span className="text-xs font-bold text-red-600 bg-red-50 dark:bg-red-950 px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900">
              {data.rejectedInspections.length} ta rad / shartli
            </span>
          </div>

          <div className="space-y-3">
            {data.rejectedInspections.map((item) => (
              <div key={item.id} className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/20 dark:bg-red-950/10 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono font-black bg-white dark:bg-dark-800 px-2 py-0.5 rounded border border-slate-200 dark:border-dark-700">
                      {item.actNumber}
                    </span>
                    <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                      {translateProductName(item.productName, lang)}
                    </h4>
                    <span className="text-xs text-slate-500 font-medium">— {item.supplierName}</span>
                  </div>
                  <span className="flex items-center gap-2">
                    <QualityActBadge act={item.qualityAct} />
                    <span className="text-xs text-slate-400 font-mono">
                      {new Date(item.inspectionDate).toLocaleDateString('uz-UZ')}
                    </span>
                  </span>
                </div>

                <div className="bg-white dark:bg-dark-900 p-3 rounded-xl border border-red-200 dark:border-red-900/40 text-xs">
                  <p className="font-bold text-red-900 dark:text-red-200">{item.conclusion}</p>
                  {item.notes && <p className="text-slate-500 italic mt-1">"{item.notes}"</p>}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
                  <div>
                    {formatDual("Qabul qiluvchi:", "Инспектор:", "Inspector:")} <b>{item.inspector}</b> · {Number(item.quantity).toLocaleString('uz-UZ', { maximumFractionDigits: 1 })} {translateUnit(item.quantityUnit, lang)}
                  </div>
                  {item.images.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-bold text-slate-400">Foto:</span>
                      {item.images.map((img) => (
                        <button
                          key={img.id}
                          onClick={() => onPreviewImage(img.url)}
                          className="w-8 h-8 rounded-lg overflow-hidden border border-red-300 dark:border-red-800 shrink-0 hover:scale-105 transition-transform"
                        >
                          <img src={img.url} alt="Defekt" className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function StatCard({
  icon,
  label,
  value,
  subtext,
  color,
}: {
  icon: React.ReactNode
  label: string
  value: string
  subtext: string
  color: 'blue' | 'emerald' | 'red' | 'amber'
}) {
  const borderColors = {
    blue: 'border-blue-200 dark:border-blue-800/50 bg-blue-50/30 dark:bg-blue-950/20',
    emerald: 'border-emerald-200 dark:border-emerald-800/50 bg-emerald-50/30 dark:bg-emerald-950/20',
    red: 'border-red-200 dark:border-red-800/50 bg-red-50/30 dark:bg-red-950/20',
    amber: 'border-amber-200 dark:border-amber-800/50 bg-amber-50/30 dark:bg-amber-950/20',
  }

  return (
    <div className={`p-5 rounded-2xl border ${borderColors[color]} bg-white dark:bg-dark-900 shadow-sm space-y-1`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-slate-600 dark:text-slate-400">{label}</span>
        {icon}
      </div>
      <div className="text-2xl font-black text-slate-900 dark:text-white pt-1">{value}</div>
      <div className="text-[11px] font-semibold text-slate-400">{subtext}</div>
    </div>
  )
}
