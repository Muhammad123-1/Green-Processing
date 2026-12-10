'use client'

import React, { useState, useEffect, useMemo, useRef } from 'react'
import Link from 'next/link'
import {
  FileSpreadsheet,
  Plus,
  Upload,
  Download,
  Search,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Eye,
  Edit2,
  Trash2,
  Lock,
  X,
  FileCheck,
  Scale,
  Hash,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Layers,
  FileText,
  SlidersHorizontal,
  Table as TableIcon,
  Binary,
  FlaskConical,
  Thermometer
} from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { useInfiniteTable, InfiniteTableFooter } from '@/components/common/InfiniteTable'
import { PRODUCT_THEMES, getProductTheme, getRatingText } from '@/lib/incoming-acts/constants'
import { checkQcActEditPermission, checkQcActDeletePermission } from '@/lib/auditRules'
import { getProductName } from '@/lib/productTranslation'
import QualityActWindow from '@/components/quality-acts/QualityActWindow'
import { qualityActKindOfRating, suggestedFindings, QUALITY_ACT_DOC } from '@/lib/qualityActs'

interface IncomingAct {
  id: number
  actNumber: string
  actDate: string
  productName: string
  supplierName: string
  temperature?: string | null
  transportCondition: number
  hasDocumentation: number
  structure: number
  leafColor: number
  tasteSmell: number
  internalOxidation: number
  insectTraces: number
  rotDiseases: number
  stemCut: number
  density: number
  diameterWeight?: string | null
  outerLeavesRemoved: number
  noMechanicalDamage: number
  batchNumber?: string | null
  decisionRating: number // 2, 3, 4, 5
  decisionText?: string | null
  warehouseKg?: number | null
  shopIssuedKg?: string | null
  shopIssuedDate?: string | null
  rejectionActNumber?: string | null
  inspectorName?: string | null
  pricePerKg?: number | null
  notes?: string | null
  rawValues?: Record<string, any> | null
  isEdited?: boolean
  editReason?: string | null
  editedAt?: string | null
  editedBy?: string | null
  createdAt: string
  updatedAt: string
}

interface StatsData {
  totalActs: number
  filteredCount: number
  totalKg: number
  rating5: number
  rating4: number
  rating3: number
  rating2: number
  products: string[]
}

const PRODUCT_LIST = [
  { id: 'all', label: { uz: 'Barchasi', ru: 'Все', en: 'All' }, color: '#334155', bg: 'bg-slate-700 text-white' },
  { id: 'САЛАТ АЙСБЕРГ', label: { uz: 'AYSBERG', ru: 'САЛАТ АЙСБЕРГ', en: 'ICEBERG' }, color: '#92D050', bg: 'bg-[#92D050] text-black font-bold' },
  { id: 'ТОМАТ', label: { uz: 'POMIDOR', ru: 'ТОМАТ', en: 'TOMATO' }, color: '#FF3300', bg: 'bg-[#FF3300] text-black font-bold' },
  { id: 'КАПУСТА БЕЛОКОЧАННАЯ', label: { uz: 'OQ KARAM', ru: 'КАПУСТА', en: 'CABBAGE' }, color: '#4BFF60', bg: 'bg-[#4BFF60] text-black font-bold' },
  { id: 'МОРКОВЬ', label: { uz: 'SABZI', ru: 'МОРКОВЬ', en: 'CARROT' }, color: '#FF5B11', bg: 'bg-[#FF5B11] text-black font-bold' },
  { id: 'ЛУК БЕЛЫЙ', label: { uz: 'OQ PIYOZ', ru: 'ЛУК БЕЛЫЙ', en: 'WHITE ONION' }, color: '#BFBFBF', bg: 'bg-[#BFBFBF] text-black font-bold' },
  { id: 'ЛИМОН', label: { uz: 'LIMON', ru: 'ЛИМОН', en: 'LEMON' }, color: '#FFFF00', bg: 'bg-[#FFFF00] text-black font-bold' },
  { id: 'ОГУРЦЫ СВЕЖИЕ', label: { uz: 'BODRING', ru: 'ОГУРЦЫ', en: 'CUCUMBERS' }, color: '#00B050', bg: 'bg-[#00B050] text-black font-bold' }
]

export function formatTemperature(val: any): string {
  if (val === null || val === undefined) return '-'
  const str = String(val).trim()
  if (!str || str === '-') return '-'

  const normalized = str.replace(',', '.')
  const match = normalized.match(/^(-?\d+(?:\.\d+)?)/)
  if (match) {
    const num = parseFloat(match[1])
    if (!isNaN(num)) {
      return String(Math.round(num * 10) / 10)
    }
  }
  return str
}

export default function IncomingActsContent({
  userRole = 'INSPECTOR',
  userName = 'Sifat Nazoratchisi'
}: {
  userRole?: string
  userName?: string
}) {
  const { lang, formatDual, formatUnit } = useLanguage()
  const kgUnit = formatUnit('kg')
  const activeLang: 'uz' | 'ru' | 'en' =
    lang === 'ru' || lang.startsWith('ru') ? 'ru' : lang === 'en' || lang.startsWith('en') ? 'en' : 'uz'

  // State
  const [acts, setActs] = useState<IncomingAct[]>([])
  const [stats, setStats] = useState<StatsData>({
    totalActs: 0,
    filteredCount: 0,
    totalKg: 0,
    rating5: 0,
    rating4: 0,
    rating3: 0,
    rating2: 0,
    products: []
  })
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // Filters & Tabs
  const [selectedProduct, setSelectedProduct] = useState('САЛАТ АЙСБЕРГ') // Default to САЛАТ АЙСБЕРГ as requested
  const [selectedRating, setSelectedRating] = useState('all')
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc')

  // Modals state
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isImportOpen, setIsImportOpen] = useState(false)
  const [selectedActForView, setSelectedActForView] = useState<IncomingAct | null>(null)
  const [editingAct, setEditingAct] = useState<IncomingAct | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [syncingArrivals, setSyncingArrivals] = useState(false)
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append')
  const [importReason, setImportReason] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  // «Акт условной приемки» / «Акт забраковки» of a 3 / 2 rating: the controller's text (the rest is filled by the system)
  const emptyQa = { findings: '', decision: '', returnText: '', disposalText: '' }
  const [qaTexts, setQaTexts] = useState(emptyQa)
  const [qaExisting, setQaExisting] = useState<{ id: number; actNumber: string; kind: string } | null>(null)
  const [openQualityActId, setOpenQualityActId] = useState<number | null>(null)

  const loadQualityActOf = async (incomingActId: number) => {
    try {
      const res = await fetch(`/api/quality-acts?incomingActId=${incomingActId}`, { cache: 'no-store' })
      const j = await res.json().catch(() => ({}))
      return Array.isArray(j.acts) && j.acts.length ? j.acts[0] : null
    } catch {
      return null
    }
  }

  const openQualityActOf = async (incomingActId: number) => {
    const qa = await loadQualityActOf(incomingActId)
    if (qa) setOpenQualityActId(qa.id)
    else toast.info(activeLang === 'ru' ? 'Акт ещё не составлен' : "Akt hali tuzilmagan")
  }

  // Form State
  const [formData, setFormData] = useState({
    actNumber: '',
    actDate: new Date().toISOString().slice(0, 10),
    productName: 'САЛАТ АЙСБЕРГ',
    supplierName: '',
    temperature: '18 с',
    transportCondition: 1,
    hasDocumentation: 0,
    structure: 1,
    leafColor: 1,
    tasteSmell: 1,
    internalOxidation: 0,
    insectTraces: 0,
    rotDiseases: 0,
    stemCut: 1,
    density: 1,
    diameterWeight: '6-7 см',
    outerLeavesRemoved: 1,
    noMechanicalDamage: 1,
    batchNumber: '1',
    decisionRating: 4,
    warehouseKg: '',
    shopIssuedKg: '',
    shopIssuedDate: '',
    rejectionActNumber: '',
    inspectorName: 'Камбарова А.М.',
    pricePerKg: '26000',
    notes: '',
    editReason: ''
  })

  // Translations
  const t = {
    uz: {
      title: 'KIRUVCHI XOMASHYO (AKTLAR)',
      subtitle: 'Xomashyo sifatini qabul qilish va nazorat qilish aktlari jurnali (Mijozning asl Excel formati)',
      formCode: 'Forma: F-2/03 | "GREEN PROCESSING" MChJ',
      newAct: 'Yangi akt yaratish',
      importExcel: 'Excel Import',
      exportExcel: 'Excel yuklab olish',
      refresh: 'Yangilash',
      authenticView: "Matnli rejim (ha / yo'q)",
      numericView: 'Raqamli rejim (1 / 0 va 2-5 baho)',
      totalActs: 'Jami aktlar',
      totalWeight: 'Jami qabul qilingan',
      searchPlaceholder: "Partiya, ta'minotchi, nazoratchi, akt №...",
      allProducts: 'Barcha mahsulotlar',
      resetFilters: 'Tozalash',
      number: '№',
      date: 'Kirim va akt tuzilgan sana',
      supplier: "Yetkazib beruvchi (Ta'minotchi)",
      temp: 'Xomashyo harorati',
      transport: 'Qadoqlash va tashish sharoiti',
      docs: 'Kuzatuv hujjatlari',
      batch: 'Partiya №',
      rating: 'Baho (2, 3, 4, 5) / Ruxsat',
      issuedGroup: 'Ishlab chiqarishga berildi',
      kgWarehouse: 'Ombor (kg)',
      kgShop: 'Sexga (kg)',
      shopDate: 'Berilgan sana',
      rejectionNo: 'Rad etish akt № (Brak)',
      inspector: "Mas'ul nazoratchi (QC)",
      price: "Narxi (so'm)",
      actions: 'Amallar',
      noData: 'Hech qanday akt topilmadi',
      noDataDesc: "Filtr parametrlarini o'zgartiring yoki yangi akt kiriting.",
      close: 'Yopish',
      save: 'Saqlash',
      saving: 'Saqlanmoqda...',
      pageInfo: 'Sahifa:',
      tabRaw: 'Xomashyolar (Asosiy xomashyo)',
      tabDez: 'Dezinfeksiya va yuvish vositalari',
      rawLabel: 'Xomashyo:',
      decision: 'Xulosa:'
    },
    ru: {
      title: 'ВХОДНОЕ СЫРЬЕ (АКТЫ)',
      subtitle: 'Журнал регистрации и контроля качества поступающего сырья (Оригинальный Excel формат)',
      formCode: 'Форма: Ф-2/03 | ООО "GREEN PROCESSING"',
      newAct: 'Создать новый акт',
      importExcel: 'Импорт из Excel',
      exportExcel: 'Экспорт в Excel',
      refresh: 'Обновить',
      authenticView: 'Текстовый вид (да / нет)',
      numericView: 'Цифровой режим (1 / 0 и оценка 2-5)',
      totalActs: 'Всего актов',
      totalWeight: 'Принято всего',
      searchPlaceholder: 'Партия, поставщик, контролёр, № акта...',
      allProducts: 'Все сырье',
      resetFilters: 'Сбросить',
      number: '№ п/п',
      date: 'Дата поступления и составления акта',
      supplier: 'Наименование ПОСТАВЩИКА',
      temp: 'Температура сырья при поступлении',
      transport: 'Оценка условий упаковки и транспортирования',
      docs: 'Сопровождающая документация',
      batch: '№ партии',
      rating: 'Оценка (2, 3, 4, 5) / Допуск',
      issuedGroup: 'Отпущено в производство',
      kgWarehouse: 'Склад (кг)',
      kgShop: 'КГ ЦЕХ',
      shopDate: 'Дата выдачи',
      rejectionNo: 'НЕДОПУСК № акта забраковки',
      inspector: 'ФИО ответственного за контроль',
      price: 'Цена (сум)',
      actions: 'Действия',
      noData: 'Акты не найдены',
      noDataDesc: 'Измените параметры поиска или создайте новый акт.',
      close: 'Закрыть',
      save: 'Сохранить',
      saving: 'Сохранение...',
      pageInfo: 'Страница:',
      tabRaw: 'Сырье (Основное)',
      tabDez: 'Дезинфицирующие и моющие средства',
      rawLabel: 'Сырье:',
      decision: 'Решение:'
    },
    en: {
      title: 'INCOMING RAW MATERIAL ACTS',
      subtitle: 'Raw material inspection and quality acts journal (Original Excel Format & Colors)',
      formCode: 'Form: Ф-2/03 | LLC "GREEN PROCESSING"',
      newAct: 'Create New Act',
      importExcel: 'Excel Import',
      exportExcel: 'Export to Excel',
      refresh: 'Refresh',
      authenticView: 'Text Mode (yes / no)',
      numericView: 'Numeric Mode (1 / 0 & 2-5 rating)',
      totalActs: 'Total Acts',
      totalWeight: 'Total Received',
      searchPlaceholder: 'Batch, supplier, inspector, act #...',
      allProducts: 'All materials',
      resetFilters: 'Reset',
      number: '№',
      date: 'Arrival and Act Date',
      supplier: 'Supplier Name',
      temp: 'Temperature',
      transport: 'Transport & Packaging Condition',
      docs: 'Accompanying Docs',
      batch: 'Batch #',
      rating: 'Rating (2, 3, 4, 5) / Verdict',
      issuedGroup: 'Issued to Production',
      kgWarehouse: 'Warehouse (kg)',
      kgShop: 'Shop (kg)',
      shopDate: 'Issue Date',
      rejectionNo: 'Rejection Act #',
      inspector: 'QC Inspector Name',
      price: 'Price (UZS)',
      actions: 'Actions',
      noData: 'No acts found',
      noDataDesc: 'Change filters or create a new act.',
      close: 'Close',
      save: 'Save',
      saving: 'Saving...',
      pageInfo: 'Page:',
      tabRaw: 'Raw Materials (Main)',
      tabDez: 'Disinfection & Detergents',
      rawLabel: 'Material:',
      decision: 'Verdict:'
    }
  }[activeLang]

  // Active product theme colors and column names
  const activeTheme = useMemo(() => {
    return getProductTheme(selectedProduct !== 'all' ? selectedProduct : 'САЛАТ АЙСБЕРГ', activeLang)
  }, [selectedProduct, activeLang])

  // Fetch acts from API
  const fetchActs = async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams()
      if (search) params.append('search', search)
      if (selectedProduct && selectedProduct !== 'all') params.append('product', selectedProduct)
      if (selectedRating && selectedRating !== 'all') params.append('rating', selectedRating)
      if (dateFrom) params.append('dateFrom', dateFrom)
      if (dateTo) params.append('dateTo', dateTo)
      params.append('sort', sortOrder)

      const res = await fetch(`/api/incoming-acts?${params.toString()}`)
      const data = await res.json()

      if (data.success) {
        setActs(data.acts || [])
        setStats(data.stats || {
          totalActs: 0,
          filteredCount: 0,
          totalKg: 0,
          rating5: 0,
          rating4: 0,
          rating3: 0,
          rating2: 0,
          products: []
        })
      } else {
        toast.error(data.error || 'Aktlarni yuklashda xatolik yuz berdi')
      }
    } catch (err: any) {
      toast.error(err.message || 'Server bilan bog\'lanishda xatolik')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    fetchActs()
  }, [selectedProduct, selectedRating, dateFrom, dateTo, sortOrder])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchActs()
    }, 350)
    return () => clearTimeout(timer)
  }, [search])

  const actsPagination = useInfiniteTable(acts, 10, [
    selectedProduct,
    selectedRating,
    search,
    dateFrom,
    dateTo,
    sortOrder
  ])

  // Export handler: downloads official Excel workbook with each product separated in its own sheet (Ayzberg first!)
  const handleExport = (onlyCurrent = false) => {
    const params = new URLSearchParams()
    params.append('lang', activeLang)
    if (search) params.append('search', search)
    if (onlyCurrent && selectedProduct && selectedProduct !== 'all') {
      params.append('product', selectedProduct)
    }
    if (selectedRating && selectedRating !== 'all') params.append('rating', selectedRating)
    if (dateFrom) params.append('dateFrom', dateFrom)
    if (dateTo) params.append('dateTo', dateTo)

    window.open(`/api/incoming-acts/export?${params.toString()}`, '_blank')
    toast.success(
      onlyCurrent && selectedProduct !== 'all'
        ? `${selectedProduct} aktlari yuklab olinmoqda...`
        : "Barcha xomashyo aktlari alohida varaqlarda (Ayzberg 1-o'rinda) yuklab olinmoqda..."
    )
  }

  // Auto-sync from Warehouse Inbound Arrivals (Prixod)
  const handleSyncFromArrivals = async () => {
    try {
      setSyncingArrivals(true)
      const res = await fetch('/api/incoming-acts/sync-arrivals', { method: 'POST' })
      const data = await res.json()
      if (data.success) {
        toast.success(data.message || 'Ombor kirimlari bilan sifat aktlari muvaffaqiyatli sinxronlandi!')
        fetchActs()
      } else {
        toast.error(data.error || 'Sinxronlashda xatolik yuz berdi')
      }
    } catch (err: any) {
      toast.error(err.message || 'Xatolik yuz berdi')
    } finally {
      setSyncingArrivals(false)
    }
  }

  // Fast 1-Click Template Import (ADMIN ONLY)
  const handleDefaultTemplateImport = async () => {
    if (userRole !== 'ADMIN') {
      toast.error('Import qilish faqat Tizim Administratoriga (ADMIN) ruxsat etilgan!')
      return
    }
    if (!importReason.trim() || importReason.trim().length < 10) {
      toast.error("Import sababi va asosi (kamida 10 ta belgi) kiritilishi shart!")
      return
    }
    try {
      setImporting(true)
      const res = await fetch('/api/incoming-acts/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          useDefaultTemplate: true,
          mode: importMode,
          reason: importReason.trim(),
        })
      })
      const data = await res.json()
      if (data.success) {
        toast.success(data.message || 'Barcha aktlar muvaffaqiyatli yuklandi!')
        setIsImportOpen(false)
        setImportReason('')
        fetchActs()
      } else {
        toast.error(data.error || 'Importda xatolik yuz berdi')
      }
    } catch (err: any) {
      toast.error(err.message || 'Xatolik yuz berdi')
    } finally {
      setImporting(false)
    }
  }

  // File Upload Import (ADMIN ONLY)
  const handleFileUploadImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (userRole !== 'ADMIN') {
      toast.error('Import qilish faqat Tizim Administratoriga (ADMIN) ruxsat etilgan!')
      return
    }
    if (!importReason.trim() || importReason.trim().length < 10) {
      toast.error("Import sababi va asosi (kamida 10 ta belgi) kiritilishi shart!")
      return
    }
    const file = e.target.files?.[0]
    if (!file) return

    const form = new FormData()
    form.append('file', file)
    form.append('mode', importMode)
    form.append('reason', importReason.trim())

    try {
      setImporting(true)
      const res = await fetch('/api/incoming-acts/import', {
        method: 'POST',
        body: form
      })
      const data = await res.json()
      if (data.success) {
        toast.success(data.message || 'Fayl muvaffaqiyatli import qilindi!')
        setIsImportOpen(false)
        setImportReason('')
        if (fileInputRef.current) fileInputRef.current.value = ''
        fetchActs()
      } else {
        toast.error(data.error || 'Faylni o\'qishda xatolik')
      }
    } catch (err: any) {
      toast.error(err.message || 'Xatolik yuz berdi')
    } finally {
      setImporting(false)
    }
  }

  const getNextActBatch = (prodName: string, dateStr: string) => {
    const p = (prodName || '').trim().toUpperCase()
    const ym = (dateStr || '').slice(0, 7)
    let maxB = 0
    acts.forEach((a) => {
      if ((a.productName || '').trim().toUpperCase() === p && (a.actDate || '').startsWith(ym)) {
        const n = parseInt(String(a.batchNumber || '').trim(), 10)
        if (!isNaN(n) && n > maxB) maxB = n
      }
    })
    return String(maxB + 1)
  }

  // Open Form Create
  const handleOpenCreate = () => {
    setEditingAct(null)
    setQaTexts(emptyQa)
    setQaExisting(null)
    const prod = selectedProduct !== 'all' ? selectedProduct : 'САЛАТ АЙСБЕРГ'
    const today = new Date().toISOString().slice(0, 10)
    const isTomat = prod.toUpperCase().includes('ТОМАТ') || prod.toUpperCase().includes('ПОМИДОР')
    const isLuk = prod.toUpperCase().includes('ЛУК')
    const isKaram = prod.toUpperCase().includes('КАПУСТА')
    const isMorkov = prod.toUpperCase().includes('МОРКОВ')

    setFormData({
      actNumber: String(acts.length + 1),
      actDate: today,
      productName: prod,
      supplierName: '',
      temperature: isTomat ? '18' : isKaram ? '22.6' : isMorkov ? '20' : '16',
      transportCondition: 1,
      hasDocumentation: isKaram ? 1 : 0,
      structure: 1,
      leafColor: isTomat ? 0 : 1,
      tasteSmell: 1,
      internalOxidation: isLuk || isKaram ? 1 : 0,
      insectTraces: isTomat ? 1 : 0,
      rotDiseases: isTomat || isKaram ? 1 : 0,
      stemCut: isTomat || isLuk || isMorkov || isKaram ? 0 : 1,
      density: isTomat || isLuk ? 0 : 1,
      diameterWeight: isTomat || isLuk ? 'нет' : isKaram ? 'соответствует' : isMorkov ? 'да' : '400г-700г 12см',
      outerLeavesRemoved: isMorkov ? 0 : 1,
      noMechanicalDamage: isTomat || isLuk || isMorkov || isKaram ? 0 : 1,
      batchNumber: getNextActBatch(prod, today),
      decisionRating: 4,
      warehouseKg: '',
      shopIssuedKg: '',
      shopIssuedDate: '',
      rejectionActNumber: '',
      inspectorName: 'Камбарова А.М.',
      pricePerKg: isTomat ? '26000' : isLuk ? '13500' : isKaram ? '5000' : isMorkov ? '13000' : '17500',
      notes: '',
      editReason: ''
    })
    setIsFormOpen(true)
  }

  // Open Form Edit
  const handleOpenEdit = (act: IncomingAct) => {
    const perm = checkQcActEditPermission({ role: userRole, createdAt: act.createdAt })
    if (!perm.allowed) {
      toast.error(perm.reason || "Ushbu sifat akti kiritilganiga 24 soatdan oshgan. Faqat Bosh Texnolog yoki Administrator o'zgartirishi mumkin!")
      return
    }
    setEditingAct(act)
    setQaTexts(emptyQa)
    setQaExisting(null)
    if (act.decisionRating === 2 || act.decisionRating === 3) {
      loadQualityActOf(act.id).then((qa) => {
        if (!qa) return
        setQaExisting({ id: qa.id, actNumber: qa.actNumber, kind: qa.kind })
        setQaTexts({ findings: qa.findings || '', decision: qa.decision || '', returnText: qa.returnText || '', disposalText: qa.disposalText || '' })
      })
    }
    setFormData({
      actNumber: act.actNumber || '',
      actDate: act.actDate || new Date().toISOString().slice(0, 10),
      productName: act.productName || 'САЛАТ АЙСБЕРГ',
      supplierName: act.supplierName || '',
      temperature: act.temperature || '',
      transportCondition: act.transportCondition ?? 1,
      hasDocumentation: act.hasDocumentation ?? 1,
      structure: act.structure ?? 1,
      leafColor: act.leafColor ?? 1,
      tasteSmell: act.tasteSmell ?? 1,
      internalOxidation: act.internalOxidation ?? 0,
      insectTraces: act.insectTraces ?? 0,
      rotDiseases: act.rotDiseases ?? 0,
      stemCut: act.stemCut ?? 1,
      density: act.density ?? 1,
      diameterWeight: act.diameterWeight || '',
      outerLeavesRemoved: act.outerLeavesRemoved ?? 1,
      noMechanicalDamage: act.noMechanicalDamage ?? 1,
      batchNumber: act.batchNumber || '',
      decisionRating: act.decisionRating || 4,
      warehouseKg: act.warehouseKg !== null && act.warehouseKg !== undefined ? String(act.warehouseKg) : '',
      shopIssuedKg: act.shopIssuedKg || '',
      shopIssuedDate: act.shopIssuedDate || '',
      rejectionActNumber: act.rejectionActNumber || '',
      inspectorName: act.inspectorName || 'Камбарова А.М.',
      pricePerKg: act.pricePerKg !== null && act.pricePerKg !== undefined ? String(act.pricePerKg) : '',
      notes: act.notes || '',
      editReason: act.editReason || ''
    })
    setIsFormOpen(true)
  }

  // Save Form
  const handleSaveAct = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.productName.trim() || !formData.supplierName.trim()) {
      toast.error('Xomashyo nomi va ta\'minotchi to\'ldirilishi shart!')
      return
    }

    if (editingAct && (!formData.editReason || !formData.editReason.trim())) {
      toast.error("O'zgartirish sababini (Audit izohini) kiritish majburiy!")
      return
    }

    const qaKind = qualityActKindOfRating(formData.decisionRating)
    if (qaKind && !qaTexts.findings.trim()) {
      toast.error(
        qaKind === 'REJECTION'
          ? "Rad etish sabablarini yozing (Причины забраковки)"
          : "Shartli qabul sabablarini yozing (Причины условной приёмки)"
      )
      return
    }

    try {
      setSubmitting(true)
      const url = editingAct ? `/api/incoming-acts/${editingAct.id}` : '/api/incoming-acts'
      const method = editingAct ? 'PUT' : 'POST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      })

      const data = await res.json()
      if (data.success) {
        toast.success(editingAct ? 'Akt yangilandi!' : 'Yangi akt saqlandi!')
        setIsFormOpen(false)
        // the conditional-acceptance / rejection act follows the rating (made, updated or cancelled)
        const savedId = data.act?.id ?? editingAct?.id
        const hadAct = editingAct && (editingAct.decisionRating === 2 || editingAct.decisionRating === 3)
        if (savedId && (qaKind || hadAct)) {
          const qr = await fetch('/api/quality-acts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ incomingActId: savedId, ...qaTexts }),
          })
          const qj = await qr.json().catch(() => ({}))
          if (!qr.ok) toast.error(qj.error || "Akt tuzilmadi")
          else if (qj.act) {
            toast.success(`${qj.act.actNumber}: ${qaKind === 'REJECTION' ? "rad etish akti" : "shartli qabul akti"} tayyor — sifat nazorati, sklad va ishlab chiqarish imzolaydi, direktor tasdiqlaydi`)
            setOpenQualityActId(qj.act.id)
          } else if (hadAct) toast.info("Partiya qabul qilindi: avvalgi akt bekor qilindi")
        }
        fetchActs()
      } else {
        toast.error(data.error || 'Xatolik yuz berdi')
      }
    } catch (err: any) {
      toast.error(err.message || 'Xatolik yuz berdi')
    } finally {
      setSubmitting(false)
    }
  }

  // Delete Act
  const handleDeleteAct = async (id: number) => {
    const perm = checkQcActDeletePermission(userRole)
    if (!perm.allowed) {
      toast.error(perm.reason || "Sifat aktini o'chirish faqat Administrator tomonidan amalga oshirilishi mumkin!")
      return
    }
    if (!confirm('Haqiqatan ham bu aktni o\'chirmoqchimisiz?')) return
    try {
      const res = await fetch(`/api/incoming-acts/${id}`, { method: 'DELETE' })
      const data = await res.json()
      if (data.success) {
        toast.success('Akt o\'chirildi')
        fetchActs()
        if (selectedActForView?.id === id) setSelectedActForView(null)
      } else {
        toast.error(data.error || 'O\'chirishda xatolik')
      }
    } catch (err: any) {
      toast.error(err.message || 'Xatolik')
    }
  }

  // Helper for cell value rendering - human-readable text (da/net, ha/yo'q, etc.), never raw 0 and 1
  const renderCellText = (
    rawVal: any,
    numVal: number,
    isDefect = false
  ) => {
    const s = rawVal !== undefined && rawVal !== null ? String(rawVal).trim() : ''

    // Determine pass / fail status
    // For defect columns: 0 or "нет" or "отсутствует" or "yo'q" or "none" = clean/pass; 1 or "есть" or "да" or "bor" = defect/fail
    // For regular criteria: 1 or "да" or "ha" or "yes" or "удовл" = pass; 0 or "нет" or "yo'q" = fail
    const lowerS = s.toLowerCase()
    const isPass = isDefect
      ? (s === '0' || lowerS === 'нет' || lowerS === 'отсутствует' || lowerS === "yo'q" || lowerS === 'none' || (!s && numVal === 0))
      : (s === '1' || lowerS === 'да' || lowerS === 'ha' || lowerS === 'yes' || lowerS === 'есть' || lowerS.includes('удовл') || lowerS.includes('соотв') || lowerS.includes('средн') || (!s && numVal === 1))

    // If s is a rich specific description (e.g. "400г-700г 12см", "удовлетворительная", "средняя")
    if (s && s !== '1' && s !== '0' && lowerS !== 'да' && lowerS !== 'нет' && lowerS !== 'отсутствует' && lowerS !== 'есть' && lowerS !== 'ha' && lowerS !== "yo'q" && lowerS !== 'yes' && lowerS !== 'no') {
      if (activeLang === 'uz') {
        if (lowerS.includes('удовл')) return <span className="font-semibold text-emerald-600 dark:text-emerald-400">qoniqarli</span>
        if (lowerS.includes('средн')) return <span className="font-medium text-slate-800 dark:text-slate-200">o'rtacha</span>
      } else if (activeLang === 'en') {
        if (lowerS.includes('удовл')) return <span className="font-semibold text-emerald-600 dark:text-emerald-400">satisfactory</span>
        if (lowerS.includes('средн')) return <span className="font-medium text-slate-800 dark:text-slate-200">medium</span>
      }
      return <span className="font-medium text-slate-800 dark:text-slate-200">{s}</span>
    }

    if (isDefect) {
      return isPass ? (
        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
          {activeLang === 'uz' ? "yo'q" : activeLang === 'en' ? 'none' : 'отсутствует'}
        </span>
      ) : (
        <span className="text-rose-600 dark:text-rose-400 font-semibold">
          {activeLang === 'uz' ? 'bor' : activeLang === 'en' ? 'present' : 'есть'}
        </span>
      )
    }

    return isPass ? (
      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
        {activeLang === 'uz' ? 'ha' : activeLang === 'en' ? 'yes' : 'да'}
      </span>
    ) : (
      <span className="text-rose-600 dark:text-rose-400 font-semibold">
        {activeLang === 'uz' ? "yo'q" : activeLang === 'en' ? 'no' : 'нет'}
      </span>
    )
  }

  return (
    <div className="p-3 md:p-6 space-y-4 max-w-[1900px] mx-auto font-sans">
      {/* Top Section Switcher */}
      <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-700 rounded-2xl p-2 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="px-4 py-2.5 rounded-xl text-xs md:text-sm font-bold flex items-center gap-2 bg-emerald-600 text-white shadow-md shadow-emerald-600/20">
            <span>🥗</span>
            <span>{t.tabRaw}</span>
          </div>
          <Link
            href="/incoming-acts/disinfection"
            className="px-4 py-2.5 rounded-xl text-xs md:text-sm font-bold transition flex items-center gap-2 bg-slate-100 hover:bg-slate-200 dark:bg-dark-800 dark:hover:bg-dark-700 text-slate-700 dark:text-slate-300"
          >
            <FlaskConical className="w-4 h-4 text-teal-500" />
            <span>{t.tabDez}</span>
          </Link>
        </div>
      </div>

      {/* Top Banner */}
      <div className="bg-white dark:bg-dark-900 text-slate-900 dark:text-white rounded-2xl p-5 shadow-xs border border-slate-200 dark:border-dark-750 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-xl border border-emerald-200 dark:border-emerald-500/30">
              <FileSpreadsheet className="w-7 h-7" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl md:text-2xl font-black tracking-tight">{t.title}</h1>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 font-mono font-medium">
                  {t.formCode}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setRefreshing(true)
              fetchActs()
            }}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-dark-800 dark:hover:bg-dark-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold border border-slate-200 dark:border-dark-700 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {t.refresh}
          </button>

          {userRole === 'ADMIN' && (
            <button
              onClick={() => setIsImportOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 dark:bg-dark-800 dark:hover:bg-dark-700 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/40 rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{t.importExcel} (Admin)</span>
            </button>
          )}

          <button
            onClick={() => handleExport(false)}
            className="flex items-center gap-1.5 px-3 py-2 bg-sky-50 hover:bg-sky-100 dark:bg-dark-800 dark:hover:bg-dark-700 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/40 rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
            title="Barcha xomashyo aktlarini alohida varaqlarda (Ayzberg birinchi o'rinda) Excel yuklab olish"
          >
            <Download className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            {t.exportExcel}
          </button>

          <button
            onClick={handleSyncFromArrivals}
            disabled={syncingArrivals}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold border border-teal-600 shadow-sm active:scale-95 transition cursor-pointer"
            title="Ombor kirimlaridan (Prixod) barcha xomashyolarni sifat aktlariga avtomatik sinxronlash"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-teal-100 ${syncingArrivals ? 'animate-spin' : ''}`} />
            <span>Ombor kirimidan avto-sinxron</span>
          </button>

          <button
            onClick={handleOpenCreate}
            className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 active:scale-95 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t.newAct}
          </button>
        </div>
      </div>

      {/* Product Switcher Bar (Matching Real Colors) */}
      <div className="bg-white dark:bg-dark-900 p-3 rounded-xl border border-slate-200 dark:border-dark-750 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mr-1 flex items-center gap-1">
            <Layers className="w-4 h-4 text-slate-400" />
            {t.rawLabel}
          </span>
          {PRODUCT_LIST.map(prod => {
            const isSelected = selectedProduct === prod.id
            const label = typeof prod.label === 'object' ? (prod.label[activeLang] || prod.label.uz) : prod.label
            return (
              <button
                key={prod.id}
                onClick={() => setSelectedProduct(prod.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap border ${
                  isSelected
                    ? `${prod.bg} shadow-md ring-2 ring-slate-900/30 border-transparent scale-105`
                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-dark-800 dark:hover:bg-dark-700 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-dark-700'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full border border-black/30"
                  style={{ backgroundColor: prod.color }}
                ></span>
                {label}
              </button>
            )
          })}
        </div>

        {/* Search & Date Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder={t.searchPlaceholder}
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full text-xs pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-lg text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex items-center gap-1 text-xs">
            <input
              type="date"
              value={dateFrom}
              onChange={e => setDateFrom(e.target.value)}
              className="px-2 py-1.5 bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-lg text-xs text-slate-700 dark:text-slate-200"
            />
            <span className="text-slate-400">-</span>
            <input
              type="date"
              value={dateTo}
              onChange={e => setDateTo(e.target.value)}
              className="px-2 py-1.5 bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-lg text-xs text-slate-700 dark:text-slate-200"
            />
          </div>

          {(search || dateFrom || dateTo || selectedRating !== 'all') && (
            <button
              onClick={() => {
                setSearch('')
                setDateFrom('')
                setDateTo('')
                setSelectedRating('all')
              }}
              className="px-2 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg font-medium"
            >
              {t.resetFilters}
            </button>
          )}
        </div>
      </div>

      {/* KPI Stats Mini-Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs">
        <div className="bg-white dark:bg-dark-900 p-2.5 rounded-lg border border-slate-200 dark:border-dark-750 flex items-center justify-between">
          <span className="text-slate-500 dark:text-slate-400 font-medium">{t.totalActs}:</span>
          <span className="font-bold font-mono text-slate-900 dark:text-white text-sm">{acts.length}</span>
        </div>
        <div className="bg-white dark:bg-dark-900 p-2.5 rounded-lg border border-slate-200 dark:border-dark-750 flex items-center justify-between">
          <span className="text-slate-500 dark:text-slate-400 font-medium">{t.kgWarehouse}:</span>
          <span className="font-bold font-mono text-emerald-700 dark:text-emerald-400 text-sm">
            {stats.totalKg ? stats.totalKg.toLocaleString('uz-UZ', { maximumFractionDigits: 1 }) : 0}
          </span>
        </div>
        <div
          onClick={() => setSelectedRating(selectedRating === '5' ? 'all' : '5')}
          className={`p-2.5 rounded-lg border cursor-pointer flex items-center justify-between transition ${
            selectedRating === '5'
              ? 'bg-emerald-100 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-600 font-bold'
              : 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/40'
          }`}
        >
          <span className="text-emerald-800 dark:text-emerald-300">5 - {getRatingText(5, activeLang)}:</span>
          <span className="font-bold font-mono text-emerald-950 dark:text-emerald-200">{stats.rating5}</span>
        </div>
        <div
          onClick={() => setSelectedRating(selectedRating === '4' ? 'all' : '4')}
          className={`p-2.5 rounded-lg border cursor-pointer flex items-center justify-between transition ${
            selectedRating === '4'
              ? 'bg-blue-100 dark:bg-blue-950/50 border-blue-400 dark:border-blue-600 font-bold'
              : 'bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/40'
          }`}
        >
          <span className="text-blue-800 dark:text-blue-300">4 - {getRatingText(4, activeLang)}:</span>
          <span className="font-bold font-mono text-blue-950 dark:text-blue-200">{stats.rating4}</span>
        </div>
        <div
          onClick={() => setSelectedRating(selectedRating === '3' ? 'all' : '3')}
          className={`p-2.5 rounded-lg border cursor-pointer flex items-center justify-between transition ${
            selectedRating === '3'
              ? 'bg-amber-100 dark:bg-amber-950/50 border-amber-400 dark:border-amber-600 font-bold'
              : 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/40'
          }`}
        >
          <span className="text-amber-800 dark:text-amber-300">3 - {activeLang === 'uz' ? 'Shartli' : activeLang === 'en' ? 'Conditional' : 'Условно'}:</span>
          <span className="font-bold font-mono text-amber-950 dark:text-amber-200">{stats.rating3}</span>
        </div>
        <div
          onClick={() => setSelectedRating(selectedRating === '2' ? 'all' : '2')}
          className={`p-2.5 rounded-lg border cursor-pointer flex items-center justify-between transition ${
            selectedRating === '2'
              ? 'bg-red-100 dark:bg-red-950/50 border-red-400 dark:border-red-600 font-bold'
              : 'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/40'
          }`}
        >
          <span className="text-red-800 dark:text-red-300">2 - {getRatingText(2, activeLang)}:</span>
          <span className="font-bold font-mono text-red-950 dark:text-red-200">{stats.rating2}</span>
        </div>
        <div className="bg-white dark:bg-dark-900 p-2.5 rounded-lg border border-slate-200 dark:border-dark-750 flex items-center justify-between font-mono">
          <span className="text-slate-500 dark:text-slate-400 font-medium">
            {activeLang === 'uz' ? "Ko'rsatish:" : activeLang === 'en' ? 'Showing:' : 'Показано:'}
          </span>
          <span className="font-bold text-slate-800 dark:text-slate-200">
            {actsPagination.visibleCount} / {acts.length}
          </span>
        </div>
      </div>

      {/* AUTHENTIC EXCEL GRID TABLE */}
      <div className="bg-white dark:bg-dark-900 rounded-xl border border-slate-300 dark:border-dark-750 shadow-md overflow-hidden">
        <div className="overflow-x-auto max-h-[72vh] overflow-y-auto custom-scrollbar">
          <table className="w-full text-left border-collapse border border-slate-400 dark:border-dark-700 text-[11px] leading-tight select-text">
            {/* 2-TIER EXCEL HEADER WITH EXACT PRODUCT COLOR FROM SCREENSHOTS */}
            <thead className="sticky top-0 z-20 shadow-sm">
              {/* Row 1 of Header: Spanning 'Отпущено в производство' */}
              <tr
                className={`${activeTheme.bgHeader} ${activeTheme.textColor} border-b border-black font-bold`}
                style={{ backgroundColor: activeTheme.color }}
              >
                <th
                  rowSpan={2}
                  onClick={() => setSortOrder(s => (s === 'asc' ? 'desc' : 'asc'))}
                  className="border border-black/40 py-2.5 px-2 text-center w-12 align-middle cursor-pointer hover:bg-black/10 transition"
                  title="Tartibni o'zgartirish (O'sish / Kamayish)"
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>{t.number}</span>
                    <span className="text-[9px] opacity-70">
                      {sortOrder === 'asc' ? '▲' : '▼'}
                    </span>
                  </div>
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[95px] max-w-[110px] align-middle"
                >
                  {t.date}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[120px] align-middle"
                >
                  {selectedProduct === 'all'
                    ? (activeLang === 'uz' ? 'Asosiy XOMASHYO nomi' : activeLang === 'en' ? 'Main RAW MATERIAL Name' : 'Наименование основного СЫРЬЯ')
                    : (activeLang === 'uz' ? `Asosiy XOMASHYO nomi - ${activeTheme.name}` : activeLang === 'en' ? `Main RAW MATERIAL - ${activeTheme.name}` : `Наименование основного СЫРЬЯ - ${activeTheme.name}`)}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[130px] align-middle"
                >
                  {t.supplier}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-1.5 text-center min-w-[90px] align-middle bg-[#ff3700] text-black font-extrabold"
                >
                  {t.temp}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[120px] align-middle"
                >
                  {t.transport}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-1.5 text-center min-w-[95px] align-middle"
                >
                  {t.docs}
                </th>

                {/* 11 Product-specific criteria */}
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[120px] align-middle"
                >
                  {activeTheme.col9}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[110px] align-middle"
                >
                  {activeTheme.col10}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[120px] align-middle"
                >
                  {activeTheme.col11}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[120px] align-middle"
                >
                  {activeTheme.col12}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[110px] align-middle"
                >
                  {activeTheme.col13}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[130px] align-middle"
                >
                  {activeTheme.col14}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[110px] align-middle"
                >
                  {activeTheme.col15}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[110px] align-middle"
                >
                  {activeTheme.col16}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[100px] align-middle"
                >
                  {activeTheme.col17}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[100px] align-middle"
                >
                  {activeTheme.col18}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[110px] align-middle"
                >
                  {activeTheme.col19}
                </th>

                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[70px] align-middle"
                >
                  {t.batch}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[90px] align-middle"
                >
                  {t.rating}
                </th>

                {/* Grouped Header for 'Отпущено в производство' */}
                <th
                  colSpan={3}
                  className="border border-black/40 py-1.5 px-2 text-center align-middle bg-black/10"
                >
                  {t.issuedGroup}
                </th>

                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[110px] align-middle"
                >
                  {t.rejectionNo}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[150px] align-middle"
                >
                  {t.inspector}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[80px] align-middle"
                >
                  {t.price}
                </th>
                <th
                  rowSpan={2}
                  className="border border-black/40 py-2.5 px-2 text-center min-w-[65px] align-middle"
                >
                  {t.actions}
                </th>
              </tr>

              {/* Row 2 of Header: sub-columns for 'Отпущено в производство' */}
              <tr
                className={`${activeTheme.bgHeader} ${activeTheme.textColor} border-b border-black font-bold text-[10px]`}
                style={{ backgroundColor: activeTheme.color }}
              >
                <th className="border border-black/40 py-1.5 px-2 text-center min-w-[75px]">
                  {t.kgWarehouse}
                </th>
                <th className="border border-black/40 py-1.5 px-2 text-center min-w-[95px]">
                  {t.kgShop}
                </th>
                <th className="border border-black/40 py-1.5 px-2 text-center min-w-[85px]">
                  {t.shopDate}
                </th>
              </tr>
            </thead>

            {/* Table Body with Authentic Excel Grid Cells & Highlights */}
            <tbody className="divide-y divide-slate-300 dark:divide-dark-750 text-slate-900 dark:text-slate-100 bg-white dark:bg-dark-900">
              {loading ? (
                Array.from({ length: 10 }).map((_, rIdx) => (
                  <tr key={`act-skel-${rIdx}`} className="animate-pulse border-b border-slate-200 dark:border-dark-750">
                    <td className="border border-slate-300 dark:border-dark-750 py-2 px-2 text-center">
                      <div className="h-4 w-6 bg-slate-200 dark:bg-dark-750 rounded mx-auto" />
                    </td>
                    <td className="border border-slate-300 dark:border-dark-750 py-2 px-2 text-center">
                      <div className="h-4 w-20 bg-slate-200 dark:bg-dark-750 rounded mx-auto" />
                    </td>
                    <td className="border border-slate-300 dark:border-dark-750 py-2 px-2">
                      <div className="h-4 w-28 bg-slate-200 dark:bg-dark-750 rounded" />
                    </td>
                    <td className="border border-slate-300 dark:border-dark-750 py-2 px-2">
                      <div className="h-4 w-32 bg-slate-200 dark:bg-dark-750 rounded" />
                    </td>
                    <td className="border border-slate-300 dark:border-dark-750 py-2 px-2 text-center bg-orange-50/40 dark:bg-orange-950/20">
                      <div className="h-4 w-10 bg-orange-200/60 dark:bg-orange-900/40 rounded mx-auto" />
                    </td>
                    {Array.from({ length: 14 }).map((_, cIdx) => (
                      <td key={cIdx} className="border border-slate-300 dark:border-dark-750 py-2 px-1 text-center">
                        <div className="h-4 w-6 bg-slate-200 dark:bg-dark-750 rounded mx-auto" />
                      </td>
                    ))}
                    <td className="border border-slate-300 dark:border-dark-750 py-2 px-2 text-center">
                      <div className="h-4 w-12 bg-slate-200 dark:bg-dark-750 rounded mx-auto" />
                    </td>
                    <td className="border border-slate-300 dark:border-dark-750 py-2 px-2 text-center">
                      <div className="h-5 w-16 bg-emerald-200/60 dark:bg-emerald-950/50 rounded-full mx-auto" />
                    </td>
                    <td className="border border-slate-300 dark:border-dark-750 py-2 px-2 text-right">
                      <div className="h-4 w-14 bg-slate-200 dark:bg-dark-750 rounded ml-auto" />
                    </td>
                    <td className="border border-slate-300 dark:border-dark-750 py-2 px-2 text-right">
                      <div className="h-4 w-14 bg-slate-200 dark:bg-dark-750 rounded ml-auto" />
                    </td>
                    <td className="border border-slate-300 dark:border-dark-750 py-2 px-2 text-center">
                      <div className="h-4 w-16 bg-slate-200 dark:bg-dark-750 rounded mx-auto" />
                    </td>
                    <td className="border border-slate-300 dark:border-dark-750 py-2 px-2 text-center">
                      <div className="h-4 w-8 bg-slate-200 dark:bg-dark-750 rounded mx-auto" />
                    </td>
                    <td className="border border-slate-300 dark:border-dark-750 py-2 px-2 text-center">
                      <div className="h-4 w-24 bg-slate-200 dark:bg-dark-750 rounded mx-auto" />
                    </td>
                    <td className="border border-slate-300 dark:border-dark-750 py-2 px-2 text-right">
                      <div className="h-4 w-16 bg-slate-200 dark:bg-dark-750 rounded ml-auto" />
                    </td>
                    <td className="border border-slate-300 dark:border-dark-750 py-2 px-2 text-center">
                      <div className="h-4 w-12 bg-slate-200 dark:bg-dark-750 rounded mx-auto" />
                    </td>
                  </tr>
                ))
              ) : actsPagination.displayedItems.length === 0 ? (
                <tr>
                  <td colSpan={27} className="py-16 text-center">
                    <p className="font-bold text-slate-700 dark:text-slate-300 text-sm">{t.noData}</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{t.noDataDesc}</p>
                  </td>
                </tr>
              ) : (
                actsPagination.displayedItems.map((act, idx) => {
                  const raw = act.rawValues || {}
                  const isYellowRow =
                    Boolean(raw.isYellow) ||
                    (act.productName.toUpperCase().includes('ЛУК') &&
                      (act.actNumber === '6' || act.actNumber === '9' || act.actNumber === '11')) ||
                    (act.productName.toUpperCase().includes('ЛИМОН') &&
                      (act.actDate.includes('2026-07-03') ||
                        act.actDate.includes('7/3/2026') ||
                        (act.actNumber === '1' && act.supplierName.toUpperCase().includes('ECO')))) ||
                    (act.productName.toUpperCase().includes('ОГУРЦ') &&
                      (act.actDate.includes('2026-07-23') ||
                        act.actDate.includes('7/23/2026') ||
                        act.actNumber === '1'))

                  return (
                    <tr
                      key={act.id}
                      onClick={() => setSelectedActForView(act)}
                      className={`hover:bg-sky-50/60 dark:hover:bg-dark-800/60 transition cursor-pointer ${
                        isYellowRow
                          ? 'bg-[#FFFF99] dark:bg-amber-950/40 text-slate-900 dark:text-amber-100 hover:bg-[#FFF566] dark:hover:bg-amber-950/60'
                          : act.decisionRating === 2
                          ? 'bg-red-50 dark:bg-red-950/30 hover:bg-red-100/60 dark:hover:bg-red-950/50'
                          : idx % 2 === 1
                          ? 'bg-slate-50/50 dark:bg-dark-850/40'
                          : 'bg-white dark:bg-dark-900'
                      }`}
                    >
                      {/* Col 2: № п/п */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center font-mono font-medium text-slate-800 dark:text-slate-200">
                        <div className="flex items-center justify-center gap-1 flex-wrap">
                          <span>{act.actNumber || idx + 1}</span>
                          {act.isEdited && (
                            <span
                              className="px-1 py-0.5 rounded text-[8px] font-black bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 whitespace-nowrap cursor-help"
                              title={`O'zgartirilgan: ${act.editedBy || ''} (${act.editedAt ? new Date(act.editedAt).toLocaleString('uz-UZ') : ''}). Sabab: ${act.editReason || ''}`}
                            >
                              🔴 O'ZGARGAN
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Col 3: Дата */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center whitespace-nowrap font-mono text-slate-800 dark:text-slate-200">
                        {act.actDate}
                      </td>

                      {/* Col 4: Наименование сырья */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 font-bold whitespace-nowrap text-slate-900 dark:text-white">
                        {formatDual(getProductName(act.productName, 'uz'), act.productName, getProductName(act.productName, 'en'))}
                      </td>

                      {/* Col 5: Поставщик */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 font-medium text-slate-800 dark:text-slate-200">
                        {act.supplierName}
                      </td>

                      {/* Col 6: Температура */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center font-mono whitespace-nowrap text-slate-800 dark:text-slate-200">
                        {formatTemperature(act.temperature || raw.col6)}
                      </td>

                      {/* Col 7: Условия упаковки */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center">
                        {renderCellText(raw.col7, act.transportCondition)}
                      </td>

                      {/* Col 8: Документация */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center">
                        {renderCellText(raw.col8, act.hasDocumentation)}
                      </td>

                      {/* Col 9: Структура / Консистенция */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center">
                        {renderCellText(raw.col9, act.structure)}
                      </td>

                      {/* Col 10: Цвет */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center">
                        {renderCellText(raw.col10, act.leafColor)}
                      </td>

                      {/* Col 11: Вкус / Запах */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center">
                        {renderCellText(raw.col11, act.tasteSmell)}
                      </td>

                      {/* Col 12: Окисление / Размер */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center">
                        {renderCellText(raw.col12, act.internalOxidation, true)}
                      </td>

                      {/* Col 13: Следы насекомых */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center">
                        {renderCellText(raw.col13, act.insectTraces, true)}
                      </td>

                      {/* Col 14: Слизь, разложение, гниль */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center">
                        {renderCellText(raw.col14, act.rotDiseases, true)}
                      </td>

                      {/* Col 15: Кочерыжка / Дефекты */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center">
                        {renderCellText(raw.col15, act.stemCut)}
                      </td>

                      {/* Col 16: Плотность / Трещины */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center">
                        {renderCellText(raw.col16, act.density)}
                      </td>

                      {/* Col 17: Диаметр/Вес / Трещины */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center whitespace-nowrap text-slate-800 dark:text-slate-200 font-mono">
                        {raw.col17 || act.diameterWeight || '-'}
                      </td>

                      {/* Col 18: Покровные листья / Упаковка в ряд */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center">
                        {renderCellText(raw.col18, act.outerLeavesRemoved)}
                      </td>

                      {/* Col 19: Отсутствие мех. повреждений */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center">
                        {renderCellText(raw.col19, act.noMechanicalDamage)}
                      </td>

                      {/* Col 20: № партии */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center font-mono font-medium text-slate-800 dark:text-slate-200">
                        {act.batchNumber || raw.col20 || '-'}
                      </td>

                      {/* Col 21: Baholash (2, 3, 4, 5) / Допуск */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center font-semibold whitespace-nowrap">
                        {(() => {
                          const r = act.decisionRating || (act.rejectionActNumber ? 2 : 4)
                          const ratingText = getRatingText(r, activeLang)
                          const config: Record<number, { label: string; badgeBg: string; pillBg: string }> = {
                            5: {
                              label: `5 - ${ratingText}`,
                              badgeBg: 'bg-emerald-600 text-white',
                              pillBg: 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                            },
                            4: {
                              label: `4 - ${ratingText}`,
                              badgeBg: 'bg-blue-600 text-white',
                              pillBg: 'bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 border-blue-300 dark:border-blue-800'
                            },
                            3: {
                              label: `3 - ${ratingText}`,
                              badgeBg: 'bg-amber-600 text-white',
                              pillBg: 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                            },
                            2: {
                              label: `2 - ${ratingText}`,
                              badgeBg: 'bg-red-600 text-white',
                              pillBg: 'bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-300 border-red-300 dark:border-red-800'
                            }
                          }
                          const c = config[r] || {
                            label: `${r} - ${ratingText}`,
                            badgeBg: 'bg-slate-600 text-white',
                            pillBg: 'bg-slate-100 text-slate-800 border-slate-300'
                          }

                          return (
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold inline-flex items-center gap-1.5 border shadow-xs ${c.pillBg}`}
                              title={`Baho: ${c.label} | ${act.decisionText || (r === 2 ? (activeLang === 'ru' ? 'Отклонено' : 'Rad etilgan') : (activeLang === 'ru' ? 'Допускается' : 'Ruxsat berilgan'))}`}
                            >
                              <span className={`w-4 h-4 rounded-full flex items-center justify-center font-mono font-black text-[11px] shadow-xs ${c.badgeBg}`}>
                                {r}
                              </span>
                              <span>{c.label}</span>
                            </span>
                          )
                        })()}
                      </td>

                      {/* Col 22: кг (Приём склад) */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-right font-mono font-bold text-slate-900 dark:text-white">
                        {act.warehouseKg !== null && act.warehouseKg !== undefined
                          ? act.warehouseKg.toLocaleString('uz-UZ', { maximumFractionDigits: 1 })
                          : raw.col22 || '-'}
                      </td>

                      {/* Col 23: КГ ЦЕХ */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-right font-mono text-[10px] text-slate-700 dark:text-slate-300">
                        {act.shopIssuedKg || raw.col23 || ''}
                      </td>

                      {/* Col 24: Дата цех */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center font-mono text-[10px] whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {act.shopIssuedDate || raw.col24 || ''}
                      </td>

                      {/* Col 25: НЕДОПУСК № акта забраковки */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-center font-bold text-red-600 dark:text-red-400">
                        {act.rejectionActNumber || raw.col25 || ''}
                      </td>

                      {/* Col 26: ФИО контролёра */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {act.inspectorName || raw.col26 || 'Камбарова А.М.'}
                      </td>

                      {/* Col 27: цена */}
                      <td className="border border-slate-300 dark:border-dark-750 py-1.5 px-2 text-right font-mono font-medium text-slate-800 dark:text-slate-200">
                        {act.pricePerKg ? act.pricePerKg.toLocaleString('uz-UZ') : raw.col27 || '-'}
                      </td>

                      {/* Actions */}
                      <td
                        className="border border-slate-300 dark:border-dark-750 py-1.5 px-1 text-center"
                        onClick={e => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => setSelectedActForView(act)}
                            className="p-1 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-dark-750 dark:hover:text-white rounded"
                            title="Batafsil"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {checkQcActEditPermission({ role: userRole, createdAt: act.createdAt }).allowed ? (
                            <button
                              onClick={() => handleOpenEdit(act)}
                              className="p-1 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-950/50 rounded"
                              title="Tahrirlash"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              disabled
                              className="p-1 text-amber-500 hover:bg-amber-100/50 dark:hover:bg-amber-950/40 rounded cursor-not-allowed opacity-80"
                              title={checkQcActEditPermission({ role: userRole, createdAt: act.createdAt }).reason || "24 soatdan oshgan — faqat Bosh texnolog yoki Admin tahrirlashi mumkin"}
                            >
                              <Lock className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {checkQcActDeletePermission(userRole).allowed && (
                            <button
                              onClick={() => handleDeleteAct(act.id)}
                              className="p-1 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/50 rounded"
                              title="O'chirish (Admin)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Infinite Table Footer (10 ta 10 ta yuklash va Barchasini ko'rish) */}
        <InfiniteTableFooter
          currentCount={actsPagination.visibleCount}
          totalCount={actsPagination.totalCount}
          hasMore={actsPagination.hasMore}
          showAll={actsPagination.showAll}
          onLoadMore={actsPagination.loadMore}
          onToggleShowAll={actsPagination.toggleShowAll}
          sentinelRef={actsPagination.sentinelRef}
          pageSize={10}
          itemName={{ uz: 'akt', ru: 'актов', en: 'acts' }}
        />
      </div>

      {/* CREATE / EDIT MODAL */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 md:p-6 overflow-y-auto"
          onClick={() => setIsFormOpen(false)}
        >
          <div
            className="bg-white dark:bg-dark-900 rounded-3xl shadow-2xl max-w-4xl w-full border border-slate-200 dark:border-dark-750 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150 text-slate-800 dark:text-slate-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="bg-slate-50 dark:bg-dark-850 text-slate-900 dark:text-white border-b border-slate-200 dark:border-dark-700 p-4 sm:p-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-lg">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold">
                    {editingAct ? 'Aktni Tahrirlash' : 'Yangi Kiruvchi Xomashyo Akti'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Barcha sifat parametrlari mezonlar bo'yicha qulay kiritiladi.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1.5 hover:bg-slate-200 dark:hover:bg-dark-750 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAct} className="p-4 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto text-xs bg-slate-50/50 dark:bg-dark-900">
              {/* Identification */}
              <div className="p-4 bg-white dark:bg-dark-850 rounded-2xl border border-slate-200 dark:border-dark-700 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Hash className="w-4 h-4 text-emerald-600" />
                  1. Asosiy ma'lumotlar
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">№ п/п</label>
                    <input
                      type="text"
                      value={formData.actNumber}
                      onChange={e => setFormData({ ...formData, actNumber: e.target.value })}
                      className="w-full p-2 bg-slate-50 dark:bg-dark-900 border border-slate-300 dark:border-dark-700 rounded-lg font-mono text-slate-900 dark:text-white"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Дата составления</label>
                    <input
                      type="date"
                      value={formData.actDate}
                      onChange={e => setFormData({ ...formData, actDate: e.target.value })}
                      className="w-full p-2 bg-slate-50 dark:bg-dark-900 border border-slate-300 dark:border-dark-700 rounded-lg text-slate-900 dark:text-white"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                      {activeLang === 'uz' ? 'Asosiy XOMASHYO nomi' : activeLang === 'en' ? 'Main RAW MATERIAL Name' : 'Наименование СЫРЬЯ'}
                    </label>
                    <select
                      value={formData.productName}
                      onChange={e => setFormData({ ...formData, productName: e.target.value })}
                      className="w-full p-2 bg-slate-50 dark:bg-dark-900 border border-slate-300 dark:border-dark-700 rounded-lg font-bold text-slate-900 dark:text-white"
                    >
                      {PRODUCT_LIST.filter(p => p.id !== 'all').map(p => (
                        <option key={p.id} value={p.id}>
                          {typeof p.label === 'object' ? (p.label[activeLang] || p.label.uz) : p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">{t.supplier}</label>
                    <input
                      type="text"
                      value={formData.supplierName}
                      onChange={e => setFormData({ ...formData, supplierName: e.target.value })}
                      placeholder="Зокир енд груп / Кибрай барака..."
                      className="w-full p-2 bg-slate-50 dark:bg-dark-900 border border-slate-300 dark:border-dark-700 rounded-lg text-slate-900 dark:text-white"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                      {activeLang === 'uz' ? 'Xomashyo harorati (°C)' : activeLang === 'en' ? 'Temperature (°C)' : 'Температура сырья (°C)'}
                    </label>
                    <div className="relative">
                      <Thermometer className="w-4 h-4 text-amber-500 absolute left-2.5 top-2.5" />
                      <input
                        type="text"
                        value={formData.temperature}
                        onChange={e => setFormData({ ...formData, temperature: e.target.value })}
                        placeholder="18"
                        className="w-full pl-8 pr-8 p-2 bg-slate-50 dark:bg-dark-900 border border-slate-300 dark:border-dark-700 rounded-lg font-mono font-bold text-slate-900 dark:text-white"
                      />
                      <span className="absolute right-2.5 top-2 text-xs font-bold text-slate-400">°C</span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">№ партии</label>
                    <input
                      type="text"
                      value={formData.batchNumber}
                      onChange={e => setFormData({ ...formData, batchNumber: e.target.value })}
                      placeholder="1, 2..."
                      className="w-full p-2 bg-slate-50 dark:bg-dark-900 border border-slate-300 dark:border-dark-700 rounded-lg font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">ФИО контролёра</label>
                    <input
                      type="text"
                      value={formData.inspectorName}
                      onChange={e => setFormData({ ...formData, inspectorName: e.target.value })}
                      className="w-full p-2 bg-slate-50 dark:bg-dark-900 border border-slate-300 dark:border-dark-700 rounded-lg text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Rating Scale: 2 to 5 */}
              <div className="p-4 bg-white dark:bg-dark-850 rounded-2xl border border-slate-200 dark:border-dark-700 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    2. Baholash shkalasi (Допуск: 2 dan 5 gacha)
                  </span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">Tanlangan: {formData.decisionRating}</span>
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { val: 5, label: '5 - Ideal', desc: "A'lo sifat", bg: 'bg-emerald-600' },
                    { val: 4, label: '4 - Yaxshi', desc: 'Ruxsat beriladi', bg: 'bg-blue-600' },
                    { val: 3, label: '3 - Shartli', desc: 'Saralash talab etiladi', bg: 'bg-amber-600' },
                    { val: 2, label: '2 - Rad etilgan', desc: 'Brak / Qabul qilinmadi', bg: 'bg-red-600' }
                  ].map(item => (
                    <button
                      key={item.val}
                      type="button"
                      onClick={() => {
                        if (item.val === 5 || item.val === 4) {
                          setFormData({
                            ...formData,
                            decisionRating: item.val,
                            transportCondition: 1,
                            hasDocumentation: 1,
                            structure: 1,
                            leafColor: 1,
                            tasteSmell: 1,
                            internalOxidation: 0,
                            insectTraces: 0,
                            rotDiseases: 0,
                            stemCut: 1,
                            density: 1,
                            outerLeavesRemoved: 1,
                            noMechanicalDamage: 1,
                          })
                        } else if (item.val === 2) {
                          setFormData({
                            ...formData,
                            decisionRating: item.val,
                            rotDiseases: 1,
                            noMechanicalDamage: 0,
                          })
                        } else {
                          setFormData({ ...formData, decisionRating: item.val })
                        }
                      }}
                      className={`p-3 rounded-xl border text-left transition ${
                        formData.decisionRating === item.val
                          ? `${item.bg} text-white shadow ring-2 ring-slate-900/30`
                          : 'bg-slate-50 dark:bg-dark-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-dark-700 hover:bg-slate-100 dark:hover:bg-dark-800'
                      }`}
                    >
                      <div className="font-black text-sm">{item.label}</div>
                      <div className="text-[10px] opacity-80 mt-0.5">{item.desc}</div>
                    </button>
                  ))}
                </div>

                {(formData.decisionRating === 2 || formData.decisionRating === 3) && (() => {
                  const kind = formData.decisionRating === 2 ? 'REJECTION' : 'CONDITIONAL'
                  const red = kind === 'REJECTION'
                  const area = (key: 'findings' | 'decision' | 'returnText' | 'disposalText', label: string, placeholder: string, chips: string[] = []) => (
                    <div className="space-y-1">
                      <label className={`block text-xs font-bold ${red ? 'text-red-900 dark:text-red-300' : 'text-amber-900 dark:text-amber-300'}`}>{label}</label>
                      <textarea
                        rows={2}
                        value={qaTexts[key]}
                        onChange={e => setQaTexts({ ...qaTexts, [key]: e.target.value })}
                        placeholder={placeholder}
                        className="w-full p-2 bg-white dark:bg-dark-900 border border-slate-300 dark:border-dark-700 rounded-lg text-sm text-slate-900 dark:text-white"
                      />
                      {chips.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {chips.map(c => (
                            <button key={c} type="button" onClick={() => setQaTexts({ ...qaTexts, [key]: qaTexts[key] ? `${qaTexts[key]}; ${c}` : c })} className="px-2 py-0.5 rounded bg-white/70 dark:bg-dark-800 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-white">
                              + {c}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                  const fromCriteria = suggestedFindings(formData)
                  return (
                    <div className={`mt-3 p-3 rounded-xl border space-y-3 ${red ? 'bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-900/60' : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-900/60'}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className={`font-black text-sm ${red ? 'text-red-900 dark:text-red-300' : 'text-amber-900 dark:text-amber-300'}`}>
                          {QUALITY_ACT_DOC[kind].title}
                        </div>
                        <span className="font-mono text-xs font-bold text-slate-600 dark:text-slate-300">
                          № {qaExisting && qaExisting.kind === kind ? qaExisting.actNumber : (activeLang === 'ru' ? 'присвоится автоматически' : 'avtomatik beriladi')}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400">
                        {activeLang === 'ru'
                          ? 'Номер, дата, продукция, партия, поставщик, количество и цена заполняются системой из этого акта. Подписывают контроль качества, склад и производство — каждый своей подписью, затем утверждает директор.'
                          : "Raqam, sana, mahsulot, partiya, ta'minotchi, miqdor va narxni tizim shu aktdan o'zi to'ldiradi. Sifat nazorati, sklad va ishlab chiqarish o'z imzosini qo'yadi, so'ng direktor tasdiqlaydi."}
                      </div>
                      {area(
                        'findings',
                        red ? '3. Причины забраковки *' : '3. Причины условной приёмки (при осмотре обнаружено) *',
                        'гниль, механические повреждения…',
                        fromCriteria ? [fromCriteria] : []
                      )}
                      {red ? (
                        <>
                          {area('returnText', 'Возврат', 'Кому и что возвращается…', [`Партию вернуть поставщику (${formData.supplierName || '…'})`])}
                          {area('disposalText', 'Утилизация', 'Что утилизируется…', ['Утилизировать с составлением акта', 'Не требуется'])}
                        </>
                      ) : (
                        area('decision', 'Решение комиссии', 'Решение…', ['Партию принять условно с переборкой (сортировкой) в цехе', 'Отходы после сортировки списать по акту'])
                      )}
                    </div>
                  )
                })()}
              </div>

              {/* Quality Criteria */}
              <div className="p-4 bg-white dark:bg-dark-850 rounded-2xl border border-slate-200 dark:border-dark-700 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span>3. Sifat mezonlari (Muvofiqlik)</span>
                  <button
                    type="button"
                    onClick={() => {
                      setFormData({
                        ...formData,
                        transportCondition: 1,
                        hasDocumentation: 1,
                        structure: 1,
                        leafColor: 1,
                        tasteSmell: 1,
                        internalOxidation: 0,
                        insectTraces: 0,
                        rotDiseases: 0,
                        stemCut: 1,
                        density: 1,
                        outerLeavesRemoved: 1,
                        noMechanicalDamage: 1,
                      })
                      toast.success(
                        activeLang === 'ru'
                          ? 'Все критерии заполнены по стандарту (соответствует)'
                          : activeLang === 'en'
                          ? 'All criteria filled with standard values'
                          : "Barcha mezonlar standart talablarga mos qilib to'ldirildi"
                      )
                    }}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-bold text-[11px] border border-emerald-500/30 transition shadow-xs"
                    title="Barcha mezonlarni standart talab bo'yicha to'ldirish"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{activeLang === 'ru' ? 'Стандартное заполнение' : activeLang === 'en' ? 'Standard auto-fill' : "Standart to'ldirish"}</span>
                  </button>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                  {[
                    { label: t.transport, state: formData.transportCondition, key: 'transportCondition' },
                    { label: t.docs, state: formData.hasDocumentation, key: 'hasDocumentation' },
                    { label: activeTheme.col9, state: formData.structure, key: 'structure' },
                    { label: activeTheme.col10, state: formData.leafColor, key: 'leafColor' },
                    { label: activeTheme.col11, state: formData.tasteSmell, key: 'tasteSmell' },
                    { label: activeTheme.col12, state: formData.internalOxidation, key: 'internalOxidation', isDefect: true },
                    { label: activeTheme.col13, state: formData.insectTraces, key: 'insectTraces', isDefect: true },
                    { label: activeTheme.col14, state: formData.rotDiseases, key: 'rotDiseases', isDefect: true },
                    { label: activeTheme.col15, state: formData.stemCut, key: 'stemCut' },
                    { label: activeTheme.col16, state: formData.density, key: 'density' },
                    { label: activeTheme.col18, state: formData.outerLeavesRemoved, key: 'outerLeavesRemoved' },
                    { label: activeTheme.col19, state: formData.noMechanicalDamage, key: 'noMechanicalDamage' }
                  ].map((field: any) => {
                    const isPositive = field.isDefect
                      ? formData[field.key as keyof typeof formData] === 0
                      : formData[field.key as keyof typeof formData] === 1
                    const isNegative = field.isDefect
                      ? formData[field.key as keyof typeof formData] === 1
                      : formData[field.key as keyof typeof formData] === 0

                    return (
                      <div
                        key={field.key}
                        className="p-2.5 bg-slate-50 dark:bg-dark-900 rounded-xl border border-slate-200 dark:border-dark-700 flex flex-wrap gap-2 items-center justify-between"
                      >
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate mr-2" title={field.label}>
                          {field.label}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setFormData({ ...formData, [field.key]: field.isDefect ? 0 : 1 })}
                            className={`px-2.5 py-1 rounded-lg font-semibold text-[11px] transition ${
                              isPositive
                                ? 'bg-emerald-600 text-white shadow ring-1 ring-emerald-500'
                                : 'bg-slate-200 dark:bg-dark-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-dark-700'
                            }`}
                          >
                            {field.isDefect ? "✓ Toza (Yo'q)" : '✓ Ha / Muvofiq'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setFormData({ ...formData, [field.key]: field.isDefect ? 1 : 0 })}
                            className={`px-2.5 py-1 rounded-lg font-semibold text-[11px] transition ${
                              isNegative
                                ? 'bg-rose-600 text-white shadow ring-1 ring-rose-500'
                                : 'bg-slate-200 dark:bg-dark-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-dark-700'
                            }`}
                          >
                            {field.isDefect ? '✗ Brak (Mavjud)' : "✗ Yo'q"}
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>

                <div className="mt-2.5">
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    Размер плодов / Диаметр и вес
                  </label>
                  <input
                    type="text"
                    value={formData.diameterWeight}
                    onChange={e => setFormData({ ...formData, diameterWeight: e.target.value })}
                    placeholder="6-7 см yoki 400г-700г 12см"
                    className="w-full p-2 bg-slate-50 dark:bg-dark-900 border border-slate-300 dark:border-dark-700 rounded-lg font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Warehouse & Price */}
              <div className="p-4 bg-white dark:bg-dark-850 rounded-2xl border border-slate-200 dark:border-dark-700 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Scale className="w-4 h-4 text-emerald-600" />
                  4. Ombor qabul vazni, chiqim va narxi
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Приём склад (кг)</label>
                    <input
                      type="number"
                      step="any"
                      value={formData.warehouseKg}
                      onChange={e => setFormData({ ...formData, warehouseKg: e.target.value })}
                      placeholder="872"
                      className="w-full p-2 bg-slate-50 dark:bg-dark-900 border border-slate-300 dark:border-dark-700 rounded-lg font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">КГ ЦЕХ</label>
                    <input
                      type="text"
                      value={formData.shopIssuedKg}
                      onChange={e => setFormData({ ...formData, shopIssuedKg: e.target.value })}
                      placeholder="164,2+433,5"
                      className="w-full p-2 bg-slate-50 dark:bg-dark-900 border border-slate-300 dark:border-dark-700 rounded-lg font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Дата цех</label>
                    <input
                      type="text"
                      value={formData.shopIssuedDate}
                      onChange={e => setFormData({ ...formData, shopIssuedDate: e.target.value })}
                      placeholder="03,05,2025"
                      className="w-full p-2 bg-slate-50 dark:bg-dark-900 border border-slate-300 dark:border-dark-700 rounded-lg font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Цена (сум/кг)</label>
                    <input
                      type="number"
                      step="any"
                      value={formData.pricePerKg}
                      onChange={e => setFormData({ ...formData, pricePerKg: e.target.value })}
                      placeholder="26000"
                      className="w-full p-2 bg-slate-50 dark:bg-dark-900 border border-slate-300 dark:border-dark-700 rounded-lg font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {editingAct && (
                <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl p-3 my-2">
                  <label className="block text-xs font-black text-amber-900 dark:text-amber-200 mb-1">
                    ⚠️ Tahrirlash sababi (Audit jurnali uchun majburiy):
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.editReason || ''}
                    onChange={e => setFormData({ ...formData, editReason: e.target.value })}
                    placeholder="Nima sababdan laboratoriya xulosasiga o'zgartirish kiritilmoqda?"
                    className="w-full p-2 bg-white dark:bg-dark-900 border border-amber-300 dark:border-amber-700 rounded-lg text-xs text-slate-900 dark:text-white font-medium"
                  />
                </div>
              )}

              {/* Actions */}
              <div className="pt-4 border-t border-slate-200 dark:border-dark-700 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 border border-slate-300 dark:border-dark-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold hover:bg-slate-100 dark:hover:bg-dark-800 transition"
                >
                  {t.close}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold shadow transition disabled:opacity-50"
                >
                  {submitting ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* IMPORT MODAL */}
      {isImportOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setIsImportOpen(false)}
        >
          <div
            className="bg-white dark:bg-dark-900 rounded-3xl shadow-2xl max-w-xl w-full border border-slate-200 dark:border-dark-750 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {userRole !== 'ADMIN' ? (
              <div className="p-7 text-center space-y-4">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-500 flex items-center justify-center">
                  <AlertTriangle className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {formatDual('Ruxsat Cheklangan', 'Доступ Ограничен')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
                    {formatDual(
                      'Tizim qoidalariga muvofiq, xomashyo aktlarini import qilish faqat Tizim Administratoriga (ADMIN) ruxsat etilgan. Hatto Direktor ham import qila olmaydi.',
                      'Согласно правилам системы, импорт актов сырья разрешен только Системному Администратору (ADMIN).'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsImportOpen(false)}
                  className="w-full py-2.5 px-4 bg-slate-900 dark:bg-slate-800 text-white font-bold rounded-xl text-xs hover:bg-slate-800 transition"
                >
                  {t.close}
                </button>
              </div>
            ) : (
              <>
                <div className="bg-slate-50 dark:bg-dark-850 text-slate-900 dark:text-white border-b border-slate-200 dark:border-dark-700 p-5 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-lg">
                      <Upload className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold">Excel Import (Barcha Xomashyolar)</h2>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30">
                          ADMIN ONLY
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Tomat, Piyoz, Aysberg, Karam, Sabzi va barcha bo'limlarni bazaga yuklash.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsImportOpen(false)}
                    className="p-1.5 hover:bg-slate-200 dark:hover:bg-dark-750 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-6 space-y-4 text-xs bg-slate-50/50 dark:bg-dark-900">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-2">
                      Import rejimi:
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setImportMode('append')}
                        className={`p-3 rounded-xl border text-left transition ${
                          importMode === 'append'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-950 dark:text-emerald-200 ring-1 ring-emerald-500'
                            : 'bg-white dark:bg-dark-850 border-slate-200 dark:border-dark-700 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <div className="font-bold">Qo'shish (Append)</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Mavjud aktlar saqlanadi
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setImportMode('replace')}
                        className={`p-3 rounded-xl border text-left transition ${
                          importMode === 'replace'
                            ? 'bg-red-50 dark:bg-red-950/40 border-red-500 text-red-950 dark:text-red-200 ring-1 ring-red-500'
                            : 'bg-white dark:bg-dark-850 border-slate-200 dark:border-dark-700 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <div className="font-bold">Almashtirish (Replace)</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Qayta tozalab yuklash
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Mandatory Reason Input */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        Import Sababi va Asosi (Majburiy) *
                      </label>
                      <span
                        className={`text-[11px] font-bold ${
                          importReason.trim().length >= 10
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-500'
                        }`}
                      >
                        {importReason.trim().length} / 10 ta belgi
                      </span>
                    </div>
                    <textarea
                      value={importReason}
                      onChange={(e) => setImportReason(e.target.value)}
                      placeholder="Nima maqsadda import qilinayotgani haqida rasmiy sababni kiriting (kamida 10 ta belgi)..."
                      rows={2}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-dark-700 bg-white dark:bg-dark-850 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs transition"
                    />
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                      Ushbu sabab Sozlamalardagi doimiy Audit Jurnaliga muhrlanadi.
                    </p>
                  </div>

                  {/* 1-Click Fast Import */}
                  <div className="p-4 bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-xl space-y-2">
                    <div className="font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-emerald-600" />
                      1-KLIK BILAN BARCHA 1276 TA AKTLARNI YUKLASH:
                    </div>
                    <p className="text-emerald-800 dark:text-emerald-400 leading-relaxed text-[11px]">
                      Loyiha shablonidagi barcha Tomat (504 ta), Piyoz (48 ta), Aysberg (559 ta), Karam,
                      Sabzi aktlarini asl ranglari bilan bazaga yuklash.
                    </p>
                    <button
                      type="button"
                      onClick={handleDefaultTemplateImport}
                      disabled={importing || importReason.trim().length < 10}
                      className="w-full mt-2 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed transition active:scale-95"
                    >
                      {importing ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          Baza yangilanmoqda...
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          Shablon faylidan import qilish
                        </>
                      )}
                    </button>
                  </div>

                  <div className="relative flex items-center justify-center">
                    <div className="border-t border-slate-200 dark:border-dark-700 w-full"></div>
                    <span className="bg-white dark:bg-dark-900 px-3 text-[11px] uppercase font-bold text-slate-400 absolute">
                      yoki alohida fayl tanlang
                    </span>
                  </div>

                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx, .xls"
                      onChange={handleFileUploadImport}
                      disabled={importing || importReason.trim().length < 10}
                      className="w-full p-2.5 bg-slate-50 dark:bg-dark-850 border border-dashed border-slate-300 dark:border-dark-700 rounded-xl text-slate-800 dark:text-slate-200 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-900 dark:file:bg-slate-700 file:text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    />
                    {importReason.trim().length < 10 && (
                      <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1">
                        * Fayl yuklashdan oldin yuqoridagi maydonga import sababini kiriting.
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-dark-700 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => setIsImportOpen(false)}
                      className="px-4 py-2 border border-slate-300 dark:border-dark-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold hover:bg-slate-100 dark:hover:bg-dark-800 transition"
                    >
                      {t.close}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* DETAIL VIEW MODAL */}
      {selectedActForView && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setSelectedActForView(null)}
        >
          <div
            className="bg-white dark:bg-dark-900 rounded-3xl shadow-2xl max-w-2xl w-full border border-slate-200 dark:border-dark-750 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            onClick={e => e.stopPropagation()}
          >
            <div className="bg-slate-50 dark:bg-dark-850 text-slate-900 dark:text-white border-b border-slate-200 dark:border-dark-700 p-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl">
                  <FileCheck className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold">
                    Akt № {selectedActForView.actNumber} - {formatDual(getProductName(selectedActForView.productName, 'uz'), selectedActForView.productName, getProductName(selectedActForView.productName, 'en'))}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Sana: {selectedActForView.actDate} | Ta'minotchi: {selectedActForView.supplierName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedActForView(null)}
                className="p-1.5 hover:bg-slate-200 dark:hover:bg-dark-750 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs bg-slate-50/50 dark:bg-dark-900">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 bg-white dark:bg-dark-850 rounded-xl border border-slate-200 dark:border-dark-700">
                  <span className="text-[11px] text-slate-400 block">Partiya №</span>
                  <span className="text-sm font-bold font-mono text-slate-900 dark:text-white">{selectedActForView.batchNumber || '-'}</span>
                </div>
                <div className="p-3 bg-white dark:bg-dark-850 rounded-xl border border-slate-200 dark:border-dark-700">
                  <span className="text-[11px] text-slate-400 block">Harorat</span>
                  <span className="text-sm font-bold font-mono text-slate-900 dark:text-white">{formatTemperature(selectedActForView.temperature)}</span>
                </div>
                <div className="p-3 bg-white dark:bg-dark-850 rounded-xl border border-slate-200 dark:border-dark-700">
                  <span className="text-[11px] text-slate-400 block">{t.kgWarehouse}</span>
                  <span className="text-sm font-bold font-mono text-emerald-700 dark:text-emerald-400">
                    {selectedActForView.warehouseKg ? selectedActForView.warehouseKg.toLocaleString('uz-UZ') : '-'}
                  </span>
                </div>
                <div className="p-3 bg-white dark:bg-dark-850 rounded-xl border border-slate-200 dark:border-dark-700">
                  <span className="text-[11px] text-slate-400 block">Narxi (so'm)</span>
                  <span className="text-sm font-bold font-mono text-slate-900 dark:text-white">
                    {selectedActForView.pricePerKg ? selectedActForView.pricePerKg.toLocaleString('uz-UZ') : '-'}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-white dark:bg-dark-850 rounded-xl border border-slate-200 dark:border-dark-700 space-y-2">
                <div className="flex flex-wrap gap-1 items-center justify-between">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">Допуск (Baholash):</span>
                  <span className="font-bold text-sm text-slate-900 dark:text-white">{selectedActForView.decisionRating} - {selectedActForView.decisionText}</span>
                </div>
                <div className="flex flex-wrap gap-1 items-center justify-between">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">Отпущено в цех:</span>
                  <span className="font-mono text-slate-900 dark:text-white">{selectedActForView.shopIssuedKg || '-'} (Sana: {selectedActForView.shopIssuedDate || '-'})</span>
                </div>
                <div className="flex flex-wrap gap-1 items-center justify-between">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">Mas'ul nazoratchi:</span>
                  <span className="text-slate-900 dark:text-white">{selectedActForView.inspectorName || '-'}</span>
                </div>
                {selectedActForView.rejectionActNumber && (
                  <div className="flex flex-wrap gap-1 items-center justify-between text-red-600 dark:text-red-400">
                    <span className="font-bold">НЕДОПУСК № акта забраковки:</span>
                    <span className="font-mono font-bold">{selectedActForView.rejectionActNumber}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-dark-850 border-t border-slate-200 dark:border-dark-700 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  const act = selectedActForView
                  setSelectedActForView(null)
                  handleOpenEdit(act)
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold flex items-center gap-1.5 transition active:scale-95"
              >
                <Edit2 className="w-3.5 h-3.5" />
                Tahrirlash
              </button>
              {(selectedActForView.decisionRating === 2 || selectedActForView.decisionRating === 3) && (
                <button
                  type="button"
                  onClick={() => openQualityActOf(selectedActForView.id)}
                  className={`px-4 py-2 rounded-lg font-bold text-white transition ${selectedActForView.decisionRating === 2 ? 'bg-red-600 hover:bg-red-500' : 'bg-amber-600 hover:bg-amber-500'}`}
                >
                  {selectedActForView.decisionRating === 2
                    ? (activeLang === 'ru' ? 'Акт забраковки' : 'Rad etish akti')
                    : (activeLang === 'ru' ? 'Акт условной приёмки' : 'Shartli qabul akti')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedActForView(null)}
                className="px-4 py-2 border border-slate-300 dark:border-dark-700 text-slate-700 dark:text-slate-300 rounded-lg font-bold hover:bg-slate-200 dark:hover:bg-dark-800 transition"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      )}
      {openQualityActId !== null && (
        <QualityActWindow actId={openQualityActId} userRole={userRole} onClose={() => setOpenQualityActId(null)} onChanged={fetchActs} />
      )}
    </div>
  )
}
