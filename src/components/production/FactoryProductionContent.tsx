'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import {
  Factory,
  Settings2,
  PackageCheck,
  FileSignature,
  Play,
  Save,
  Loader2,
  ArrowRight,
  CheckCircle2,
  History,
  X,
  BookOpen,
  AlertOctagon,
  Plus,
  Thermometer,
  ShieldAlert,
  GitBranch,
  Layers,
  Sparkles,
  Search,
  CheckCircle,
  Eye,
  TrendingUp,
  Clock,
  Filter,
  Info,
  Calendar,
  ChevronDown,
  ChevronUp,
  EyeOff
} from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { localizeUnit } from '@/lib/units'
import { useInfiniteTable, InfiniteTableFooter } from '@/components/common/InfiniteTable'
import ProductionPlanManager from '@/components/production/ProductionPlanManager'
import ProductionWasteEntry from '@/components/production/ProductionWasteEntry'
import ProductionDesk from '@/components/production/ProductionDesk'
import DateHierarchyFilter, {
  createInitialDateHierarchyValue,
  DateHierarchyFilterValue,
  getDateHierarchyEffectiveRange
} from '@/components/director/DateHierarchyFilter'
import PeriodPicker, { periodTitle, usePeriodSelection } from '@/components/director/PeriodPicker'
import {
  computeRowDefectMetrics,
  doesOutputMatchSelection,
  doesRawMaterialMatchSelection,
} from '@/lib/productionFilters'
import { resolveLocalizedProductName } from '@/lib/productI18n'
import { tashkentDate } from '@/lib/reportPeriod'
import { isKgUnit } from '@/lib/units'

const DIRECTOR_PRODUCT_KEY = 'gp.director.productionProduct'

const tBase = {
  uz: {
    title: "Ishlab Chiqarish",
    subtitle: "Reja, chiqqan mahsulot va qoldiq — kun davomida",
    btnNewBOM: "Yangi Retsept (BOM)",
    btnProduce: "Ishlab chiqarishni boshlash",
    tabOrders: "Ishlab Chiqarish",
    tabProcessQC: "Sex Parametrlari",
    tabBOMs: "Retsepturalar",
    colDate: "Sana",
    colProduct: "Tayyor Mahsulot",
    colQty: "Umumiy",
    colBatchChain: "Ishlatilgan Xomashyo",
    colLine: "Liniya",
    colStatus: "Holat",
    emptyOrdersTitle: "Ishlab chiqarish tarixi bo'sh",
    emptyOrdersSub: "Yangi partiya ishlab chiqarishni boshlang",
    emptyBOMs: "Hech qanday retseptura topilmadi",
    statusDone: "Chiqarilgan",
    bomNorm: "Norma",
    reqMaterials: "Kerakli Xomashyolar:",
    modalBOMTitle: "Yangi Retsept Yaratish",
    modalBOMSub: "Yangi tayyor mahsulot uchun retseptura va xomashyo sarfi",
    outProduct: "Tayyor Mahsulot",
    yield: "Norma Chiqishi",
    addMat: "Xomashyo Qo'shish",
    select: "— Tanlang —",
    save: "Saqlash",
    cancel: "Bekor qilish",
    modalProdTitle: "Ishlab Chiqarish Topshirig'i",
    selectBOM: "Qaysi mahsulot ishlab chiqariladi?",
    planQty: "Rejalashtirilgan miqdor",
    actualQty: "Amaldagi chiqish miqdori",
    lineSelect: "Ishlab chiqarish liniyasi",
    supervisorInput: "Sex Mas'ul Xodimi",
    fefoInfo: "Tizim ombordan eng birinchi muddatli xomashyoni avtomatik hisobdan chiqaradi va partiya zanjirini bog'laydi.",
    start: "Boshlash & Saqlash",
    msgSuccess: "Ishlab chiqarish tugallandi! Mahsulot omborga kirim qilindi.",
    msgBomSaved: "Retseptura saqlandi!",
    msgFillAll: "Barcha maydonlarni to'ldiring",
    msgError: "Xatolik yuz berdi"
  },
  ru: {
    title: "Производство",
    subtitle: "План, выпуск и остаток — в течение дня",
    btnNewBOM: "Новый рецепт (BOM)",
    btnProduce: "Начать производство",
    tabOrders: "Производство",
    tabProcessQC: "Параметры цеха",
    tabBOMs: "Рецептуры",
    colDate: "Дата",
    colProduct: "Готовый Продукт",
    colQty: "Всего",
    colBatchChain: "Использованное сырье",
    colLine: "Линия",
    colStatus: "Статус",
    emptyOrdersTitle: "История производства пуста",
    emptyOrdersSub: "Начните производство новой партии",
    emptyBOMs: "Рецептуры не найдены",
    statusDone: "Выпущено",
    bomNorm: "Норма",
    reqMaterials: "Необходимое сырье:",
    modalBOMTitle: "Создание нового рецепта",
    modalBOMSub: "Спецификация и расход сырья для готового продукта",
    outProduct: "Готовый Продукт",
    yield: "Норма выхода",
    addMat: "Добавить сырье",
    select: "— Выберите —",
    save: "Сохранить",
    cancel: "Отмена",
    modalProdTitle: "Производственное Задание",
    selectBOM: "Какой продукт производим?",
    planQty: "Запланированное количество",
    actualQty: "Фактическое количество выхода",
    lineSelect: "Производственная линия",
    supervisorInput: "Ответственный цеха",
    fefoInfo: "Система автоматически спишет сырье со склада и сформирует партию.",
    start: "Начать и Сохранить",
    msgSuccess: "Производство завершено! Продукт добавлен на склад.",
    msgBomSaved: "Рецептура сохранена!",
    msgFillAll: "Заполните все поля",
    msgError: "Произошла ошибка"
  },
  en: {
    title: "Production",
    subtitle: "Plan, output and what is left — through the day",
    btnNewBOM: "New Recipe (BOM)",
    btnProduce: "Start Production",
    tabOrders: "Production",
    tabProcessQC: "Workshop Process Logs",
    tabBOMs: "Recipes",
    colDate: "Date",
    colProduct: "Finished Goods",
    colQty: "Total",
    colBatchChain: "Raw Materials Used",
    colLine: "Line",
    colStatus: "Status",
    emptyOrdersTitle: "Production history is empty",
    emptyOrdersSub: "Start a new batch production",
    emptyBOMs: "No recipes found",
    statusDone: "Completed",
    bomNorm: "Standard",
    reqMaterials: "Required Materials:",
    modalBOMTitle: "Create New Recipe",
    modalBOMSub: "Specification and material consumption for new product",
    outProduct: "Finished Product",
    yield: "Base Yield",
    addMat: "Add Material",
    select: "— Select —",
    save: "Save",
    cancel: "Cancel",
    modalProdTitle: "Production Order",
    selectBOM: "Which product to produce?",
    planQty: "Planned quantity",
    actualQty: "Actual output quantity",
    lineSelect: "Production line",
    supervisorInput: "Workshop Supervisor",
    fefoInfo: "System will consume raw materials and link batch automatically.",
    start: "Start & Save",
    msgSuccess: "Production finished! Product added to warehouse.",
    msgBomSaved: "Recipe saved successfully!",
    msgFillAll: "Fill all fields",
    msgError: "An error occurred"
  }
}

type LangType = 'uz' | 'ru' | 'en'

interface FactoryProductionContentProps {
  userRole?: string
  userName?: string
}

/** "2026-12-04" -> "04.12.2026" */
const dmyDate = (v?: string | null) => (v ? String(v).slice(0, 10).split('-').reverse().join('.') : '—')

export default function FactoryProductionContent({ userRole, userName }: FactoryProductionContentProps = {}) {
  const { lang, formatDual, formatUnit } = useLanguage()
  const kgUnit = formatUnit('kg')
  const tnUnit = formatUnit('tn')
  const donaUnit = formatUnit('dona')
  const isDirector = (userRole || '').toUpperCase() === 'DIRECTOR'
  const pickerLang = (lang === 'ru' || lang === 'en' ? lang : 'uz') as 'uz' | 'ru' | 'en'
  
  const l = {} as typeof tBase.uz;
  for (const key in tBase.uz) {
    (l as any)[key] = formatDual((tBase.uz as any)[key] || '', (tBase.ru as any)[key] || '', (tBase.en as any)[key] || '');
  }

  const [activeTab, setActiveTab] = useState<'desk' | 'orders' | 'plans' | 'waste'>('desk')
  const canManagePlans = ['ADMIN', 'PRODUCTION_MANAGER', 'PRODUCTION', 'OPERATOR'].includes((userRole || '').toUpperCase())
  const [recipes, setRecipes] = useState<any[]>([])
  const [products, setProducts] = useState<any[]>([])
  const [orders, setOrders] = useState<any[]>([])
  const [processLogs, setProcessLogs] = useState<any[]>([])
  const [productionSummary, setProductionSummary] = useState<{
    totalFinishedGoodsKg: number
    totalFinishedGoodsTonnes: number
    totalRawConsumedKg: number
    totalRawConsumedTonnes: number
    totalLossKg?: number
    totalLossTonnes?: number
    averageLossPercent?: number | null
    totalConfirmedDefectKg?: number
    confirmedDefectPercent?: number | null
    totalPackagingDefectDona?: number
    averageYieldPercent: number | null
    totalProductionDays: number
    completedBatchesCount: number
    inProgressBatchesCount: number
  } | null>(null)
  const [finishedGoodsPortfolio, setFinishedGoodsPortfolio] = useState<Array<{
    name: string
    nameUz?: string
    nameRu?: string
    nameEn?: string
    totalKg: number
    totalTonnes: number
    percent: number
  }>>([])
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [showProductFilterModal, setShowProductFilterModal] = useState<boolean>(false)
  const [productModalSearch, setProductModalSearch] = useState<string>('')
  const [categoriesList, setCategoriesList] = useState<Array<{
    id: string
    nameUz: string
    nameRu?: string
    nameEn?: string
    totalKg: number
    totalTonnes: number
    percent: number
  }>>([])

  // Search & Filter states
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'IN_PROGRESS' | 'COMPLETED'>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [dateHierarchy, setDateHierarchy] = useState<DateHierarchyFilterValue>(() => ({
    ...createInitialDateHierarchyValue(),
    mode: 'all'
  }))
  // the director: the director panel's period chooser and one product at a time (no factory totals)
  const directorToday = useMemo(() => tashkentDate(), [])
  const directorPeriod = usePeriodSelection('gp.director.productionPeriod', directorToday, 'month')
  const effectiveRange = useMemo(
    () => (isDirector ? directorPeriod.span : getDateHierarchyEffectiveRange(dateHierarchy)),
    [isDirector, directorPeriod.span, dateHierarchy]
  )
  const pickDirectorProduct = useCallback((name: string) => {
    setSelectedCategory(name)
    try {
      localStorage.setItem(DIRECTOR_PRODUCT_KEY, name)
    } catch {}
  }, [])
  useEffect(() => {
    if (!isDirector) return
    try {
      const saved = localStorage.getItem(DIRECTOR_PRODUCT_KEY)
      if (saved) setSelectedCategory(saved)
    } catch {}
  }, [isDirector])
  useEffect(() => {
    // no product chosen yet (or a group of products): the first finished product of the period
    if (!isDirector || finishedGoodsPortfolio.length === 0) return
    if (selectedCategory === 'all' || categoriesList.some((c) => c.id === selectedCategory)) setSelectedCategory(finishedGoodsPortfolio[0].name)
  }, [isDirector, finishedGoodsPortfolio, selectedCategory, categoriesList])
  const directorProducts = useMemo(() => {
    const list = [...finishedGoodsPortfolio]
    if (selectedCategory !== 'all' && !list.some((p) => p.name === selectedCategory)) {
      list.push({ name: selectedCategory, totalKg: 0, totalTonnes: 0, percent: 0 })
    }
    return list
  }, [finishedGoodsPortfolio, selectedCategory])
  const [ordersLoading, setOrdersLoading] = useState(false)
  const ordersAbortRef = useRef<AbortController | null>(null)
  const hasLoadedOnceRef = useRef(false)
  const lastProdSigRef = useRef<string | null>(null)
  const ordersRef = useRef<any[]>([])
  const [selectedOrderModal, setSelectedOrderModal] = useState<any | null>(null)
  const [showBatchDetails, setShowBatchDetails] = useState<boolean>(false)
  const [expandedProductIndices, setExpandedProductIndices] = useState<Record<number, boolean>>({})

  const toggleProductExpand = (idx: number) => {
    setExpandedProductIndices(prev => ({ ...prev, [idx]: !prev[idx] }))
  }

  const openOrderModal = (o: any) => {
    setShowBatchDetails(false)
    setExpandedProductIndices({})
    // Pre-fill only a real recorded output; the plan must not be saved as fact by default
    setManualCompleteQty(o.actualOutput ? String(o.actualOutput) : '')
    setSelectedOrderModal(o)
  }

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [dailyPlans, setDailyPlans] = useState<any[]>([])
  const [manualCompleteQty, setManualCompleteQty] = useState('')
  const [manualCompleteRaw, setManualCompleteRaw] = useState('')
  const [showBomModal, setShowBomModal] = useState(false)
  const [showProdModal, setShowProdModal] = useState(false)
  const [showProcessModal, setShowProcessModal] = useState(false)

  const [bomForm, setBomForm] = useState({
    outputProductId: '',
    baseYieldQty: '1',
    ingredients: [] as { inputProductId: string, requiredQty: string }[]
  })

  const [prodForm, setProdForm] = useState({
    productId: '',
    planId: '',
    recipeId: '',
    plannedOutput: '',
    actualOutput: '',
    rawIssuedKg: '',
    durationMinutes: '',
    linkToDailyPlan: true,
    lineName: '1-Liniya: Salat Yuvish & Kesish',
    supervisorName: '',
    workerPinCode: '',
    notes: '',
    reagentUsages: [] as { reagentName: string, quantityUsed: string, unit: string }[],
    processTemps: [] as { processStep: string, temperatureC: string }[]
  })

  const [processForm, setProcessForm] = useState({
    date: tashkentDate(),
    time: new Date().toTimeString().slice(0, 5),
    // Measured values must be typed in; nothing is pre-filled as if it had been measured
    cleanZoneTemp: '',
    dirtyZoneTemp: '',
    pfColeCarrotBatch: '',
    pfColeCabbageBatch: '',
    pfIcebergBatch: '',
    gpColeTemp: '',
    gpIcebergTemp: '',
    correctiveAction: '-',
    responsible: '',
    status: 'APPROVED',
    notes: ''
  })

  const fetchOrdersForRange = useCallback(async (fromStr: string, toStr: string, isInitial = false, silent = false) => {
    if (ordersAbortRef.current) {
      ordersAbortRef.current.abort()
    }
    const controller = new AbortController()
    ordersAbortRef.current = controller

    if (isInitial) {
      setLoading(true)
    } else if (!silent) {
      setOrdersLoading(true)
    }

    try {
      const qs = new URLSearchParams({ format: 'detailed' })
      if (fromStr) qs.set('from', fromStr)
      if (toStr) qs.set('to', toStr)

      const resO = await fetch(`/api/production?${qs.toString()}`, {
        cache: 'no-store',
        signal: controller.signal
      })
      if (resO.ok) {
        const depSig = resO.headers.get('X-Cache-Dep-Sig')
        if (depSig) lastProdSigRef.current = depSig
        const prodData = await resO.json()
        if (controller.signal.aborted) return
        if (Array.isArray(prodData)) {
          ordersRef.current = prodData
          setOrders(prodData)
        } else if (prodData && Array.isArray(prodData.orders)) {
          ordersRef.current = prodData.orders
          setOrders(prodData.orders)
          if (prodData.summary) setProductionSummary(prodData.summary)
          if (prodData.categories) setCategoriesList(prodData.categories)
          if (prodData.byProduct) setFinishedGoodsPortfolio(prodData.byProduct)
          if (Array.isArray(prodData.dailyPlans)) setDailyPlans(prodData.dailyPlans)
          setSelectedOrderModal((prev: any) => {
            if (!prev) return null
            const updated = prodData.orders.find((x: any) => String(x.id) === String(prev.id))
            return updated || prev
          })
        }
      } else if (!controller.signal.aborted) {
        ordersRef.current = []
        setOrders([])
        setProductionSummary(null)
        if (!silent) toast.error(l.msgError)
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return
      if (!silent) toast.error(l.msgError)
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false)
        setOrdersLoading(false)
        hasLoadedOnceRef.current = true
      }
    }
  }, [l.msgError])

  const fetchData = useCallback(async () => {
    const isInitial = !hasLoadedOnceRef.current
    try {
      const [, resR, resP, resQC] = await Promise.all([
        fetchOrdersForRange(effectiveRange.from, effectiveRange.to, isInitial),
        fetch('/api/recipes'),
        fetch('/api/products'),
        fetch('/api/inspector/process-logs')
      ])
      if (resR.ok) setRecipes(await resR.json())
      if (resP.ok) setProducts(await resP.json())
      if (resQC.ok) setProcessLogs(await resQC.json())
    } catch {
      toast.error(l.msgError)
    }
  }, [effectiveRange.from, effectiveRange.to, fetchOrdersForRange, l.msgError])

  useEffect(() => {
    if (!hasLoadedOnceRef.current) {
      fetchData()
    } else {
      fetchOrdersForRange(effectiveRange.from, effectiveRange.to, false)
    }
  }, [effectiveRange.from, effectiveRange.to, fetchData, fetchOrdersForRange])

  // Real-time background polling (10s): checks lightweight cache epochs first;
  // re-fetches full production list only when affected domains change or an IN_PROGRESS order hits its cutoff.
  useEffect(() => {
    if (activeTab !== 'orders') return
    const timer = setInterval(async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      const nowMs = Date.now()
      const hasDueOrder = ordersRef.current.some(
        (o: any) =>
          o?.status === 'IN_PROGRESS' &&
          ((o.estimatedFinishAt && new Date(o.estimatedFinishAt).getTime() <= nowMs) ||
            (o.workdayCutoffAt && new Date(o.workdayCutoffAt).getTime() <= nowMs))
      )
      if (hasDueOrder) {
        fetchOrdersForRange(effectiveRange.from, effectiveRange.to, false, true)
        return
      }
      try {
        const res = await fetch('/api/cache/epochs?domains=production,expenses,arrivals,products,inspections', {
          cache: 'no-store',
        })
        if (!res.ok) return
        const { signature } = await res.json()
        if (signature && lastProdSigRef.current && signature !== lastProdSigRef.current) {
          lastProdSigRef.current = signature
          fetchOrdersForRange(effectiveRange.from, effectiveRange.to, false, true)
        } else if (signature && !lastProdSigRef.current) {
          lastProdSigRef.current = signature
        }
      } catch {}
    }, 10_000)
    return () => clearInterval(timer)
  }, [activeTab, effectiveRange.from, effectiveRange.to, fetchOrdersForRange])

  useEffect(() => {
    return () => {
      if (ordersAbortRef.current) ordersAbortRef.current.abort()
    }
  }, [])

  // Filtered orders with single-product & category matching
  const filteredOrders = useMemo(() => {
    if (isDirector && selectedCategory === 'all') return []
    return orders.filter((o) => {
      if (selectedCategory !== 'all') {
        const hasMatchedOutput = (o.allOutputs || []).some((out: any) =>
          doesOutputMatchSelection(out, selectedCategory)
        )
        const hasMatchedPrimary = doesOutputMatchSelection(
          { name: o.productName || o.recipe?.outputProduct?.name || '' },
          selectedCategory
        )
        if (!hasMatchedOutput && !hasMatchedPrimary) {
          return false
        }
      }
      if (statusFilter !== 'ALL' && o.status !== statusFilter) {
        return false
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const matchProduct = (o.recipe?.outputProduct?.name || o.productName || '').toLowerCase().includes(q)
        const matchOrder = (o.orderNumber || '').toLowerCase().includes(q)
        const matchLine = (o.lineName || '').toLowerCase().includes(q)
        const matchBatch = (o.finishedBatchCode || '').toLowerCase().includes(q) || (o.rawBatchCode || '').toLowerCase().includes(q) || (o.usedBatchesDisplay || '').toLowerCase().includes(q)
        const matchOut = (o.allOutputs || []).some((out: any) => (out.name || '').toLowerCase().includes(q) || (out.nameRu || '').toLowerCase().includes(q) || (out.nameEn || '').toLowerCase().includes(q))
        const matchMat = (o.allMaterials || []).some((m: any) => (m.name || '').toLowerCase().includes(q) || (m.nameRu || '').toLowerCase().includes(q) || (m.nameEn || '').toLowerCase().includes(q))
        if (!matchProduct && !matchOrder && !matchLine && !matchBatch && !matchOut && !matchMat) return false
      }
      return true
    })
  }, [orders, selectedCategory, statusFilter, searchQuery, isDirector])

  // orders of the chosen product (any status), for the «all statuses» count
  const selectionOrderCount = useMemo(() => {
    if (selectedCategory === 'all') return isDirector ? 0 : orders.length
    return orders.filter(
      (o) =>
        (o.allOutputs || []).some((out: any) => doesOutputMatchSelection(out, selectedCategory)) ||
        doesOutputMatchSelection({ name: o.productName || o.recipe?.outputProduct?.name || '' }, selectedCategory)
    ).length
  }, [orders, selectedCategory, isDirector])

  // Scoped KPI summary for currently selected product / category & date range
  const scopedKpiTotals = useMemo(() => {
    if (!isDirector && selectedCategory === 'all' && statusFilter === 'ALL' && !searchQuery.trim()) {
      const finTonnes = productionSummary?.totalFinishedGoodsTonnes ?? 0
      const rawTonnes = productionSummary?.totalRawConsumedTonnes ?? 0
      const finKg = productionSummary?.totalFinishedGoodsKg ?? finTonnes * 1000
      const rawKg = productionSummary?.totalRawConsumedKg ?? rawTonnes * 1000
      const lossKg = Math.max(0, rawKg - finKg)
      const lossTonnes = productionSummary?.totalLossTonnes ?? Math.round((lossKg / 1000) * 10) / 10
      const lossPercent: number | null = productionSummary
        ? (productionSummary.averageLossPercent ?? null)
        : rawKg > 0 ? Math.round((lossKg / rawKg) * 1000) / 10 : null
      return {
        finishedTonnes: finTonnes,
        rawTonnes,
        lossTonnes,
        lossPercent,
        confirmedDefectKg: productionSummary?.totalConfirmedDefectKg ?? 0,
        confirmedDefectPercent: (productionSummary?.confirmedDefectPercent ?? null) as number | null,
        packagingDefectDona: productionSummary?.totalPackagingDefectDona ?? 0,
      }
    }
    let finKg = 0
    let rawKg = 0
    let confirmedDefectKg = 0
    let packagingDefectDona = 0
    for (const o of filteredOrders) {
      if (o.status === 'IN_PROGRESS') continue
      // Already counted in the daily shop report for the same day/product (server does the same)
      if (o.coveredByDailyReport) continue
      const outs = (o.allOutputs || []).filter(
        (out: any) => doesOutputMatchSelection(out, selectedCategory) && isKgUnit(out.unit)
      )
      finKg += outs.reduce((s: number, out: any) => s + (Number(out.quantityKg) || 0), 0)
      const mats = (o.rawMaterialsDetailed || []).filter((m: any) => doesRawMaterialMatchSelection(m, selectedCategory))
      if (mats.length > 0) {
        rawKg += mats.reduce((s: number, m: any) => s + (Number(m.quantityKg) || 0), 0)
      } else if (
        selectedCategory === 'all' &&
        isKgUnit(o.recipe?.outputProduct?.unit) &&
        !(o.isLiveOrder && o.status === 'COMPLETED' && o.actualOutput == null)
      ) {
        rawKg += Number(o.rawConsumedKg) || 0
      }
      if (selectedCategory === 'all') {
        confirmedDefectKg += Number(o.explicitDefectKg) || 0
        packagingDefectDona += Number(o.packagingDefectDona) || 0
      } else if (o.explicitDefectByCanonical) {
        for (const [cid, qty] of Object.entries(o.explicitDefectByCanonical as Record<string, number>)) {
          if (doesRawMaterialMatchSelection({ canonicalId: cid, name: cid }, selectedCategory)) {
            confirmedDefectKg += Number(qty) || 0
          }
        }
      }
    }
    const lossKg = rawKg > finKg ? rawKg - finKg : 0
    const lossPercent: number | null = rawKg > 0 ? Math.round((lossKg / rawKg) * 1000) / 10 : null
    const confirmedDefectPercent: number | null = rawKg > 0 ? Math.round((confirmedDefectKg / rawKg) * 1000) / 10 : null
    return {
      finishedTonnes: Math.round((finKg / 1000) * 10) / 10,
      rawTonnes: Math.round((rawKg / 1000) * 10) / 10,
      lossTonnes: Math.round((lossKg / 1000) * 10) / 10,
      lossPercent,
      confirmedDefectKg: Math.round(confirmedDefectKg * 10) / 10,
      confirmedDefectPercent,
      packagingDefectDona: Math.round(packagingDefectDona),
    }
  }, [selectedCategory, statusFilter, searchQuery, filteredOrders, productionSummary, isDirector])

  const getLocalizedCatName = useCallback((cat: { nameUz: string; nameRu?: string; nameEn?: string }) => {
    if (lang === 'ru') return cat.nameRu || cat.nameUz
    if (lang === 'en') return cat.nameEn || cat.nameUz
    return cat.nameUz
  }, [lang])

  const selectedFilterDisplay = useMemo(() => {
    if (selectedCategory === 'all') {
      return {
        name: formatDual("Barcha Mahsulotlar", "Все Продукты", "All Products"),
        totalTonnes: productionSummary?.totalFinishedGoodsTonnes !== undefined ? productionSummary.totalFinishedGoodsTonnes : 0,
        percent: (productionSummary?.totalFinishedGoodsTonnes || 0) > 0 ? 100 : 0
      }
    }
    const cat = categoriesList.find((c) => c.id === selectedCategory)
    if (cat) {
      return {
        name: getLocalizedCatName(cat),
        totalTonnes: cat.totalTonnes,
        percent: cat.percent
      }
    }
    const prod = finishedGoodsPortfolio.find((p) => p.name.toLowerCase() === selectedCategory.toLowerCase())
    if (prod) {
      const pName = lang === 'ru' ? (prod.nameRu || prod.name) : lang === 'en' ? (prod.nameEn || prod.name) : (prod.nameUz || prod.name)
      return {
        name: pName,
        totalTonnes: prod.totalTonnes,
        percent: prod.percent
      }
    }
    return {
      name: selectedCategory,
      totalTonnes: 0,
      percent: 0
    }
  }, [selectedCategory, categoriesList, finishedGoodsPortfolio, productionSummary, formatDual, getLocalizedCatName, lang])

  // 25 tadan bosqichma-bosqich yuklash va infinite scroll
  const {
    displayedItems: displayedOrders,
    visibleCount,
    totalCount,
    hasMore,
    showAll,
    sentinelRef,
    loadMore,
    toggleShowAll
  } = useInfiniteTable(filteredOrders, 25, [selectedCategory, statusFilter, effectiveRange.from, effectiveRange.to, searchQuery])

  const addMatRow = () => {
    setBomForm(prev => ({
      ...prev,
      ingredients: [...prev.ingredients, { inputProductId: '', requiredQty: '' }]
    }))
  }

  const updateMat = (index: number, field: string, value: string) => {
    const newIng = [...bomForm.ingredients]
    newIng[index] = { ...newIng[index], [field]: value }
    setBomForm(prev => ({ ...prev, ingredients: newIng }))
  }

  const removeMat = (index: number) => {
    const newIng = [...bomForm.ingredients]
    newIng.splice(index, 1)
    setBomForm(prev => ({ ...prev, ingredients: newIng }))
  }

  async function handleSaveBOM() {
    if (!bomForm.outputProductId || !bomForm.baseYieldQty || bomForm.ingredients.length === 0) {
      toast.error(l.msgFillAll)
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/recipes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bomForm)
      })
      if (res.ok) {
        toast.success(l.msgBomSaved)
        setShowBomModal(false)
        fetchData()
      } else {
        const err = await res.json()
        toast.error(err.error || l.msgError)
      }
    } catch {
      toast.error(l.msgError)
    } finally {
      setSaving(false)
    }
  }

  async function handleProduce() {
    if ((!prodForm.productId && !prodForm.recipeId) || !prodForm.plannedOutput || Number(prodForm.plannedOutput) <= 0) {
      toast.error(l.msgFillAll)
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/production', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...prodForm,
          productId: prodForm.productId ? Number(prodForm.productId) : undefined,
          recipeId: prodForm.recipeId ? Number(prodForm.recipeId) : undefined,
          planId: prodForm.planId || undefined,
          durationMinutes: prodForm.durationMinutes ? Number(prodForm.durationMinutes) : null,
          rawIssuedKg: prodForm.rawIssuedKg ? Number(prodForm.rawIssuedKg) : null,
          deductInventory: false
        })
      })
      if (res.ok) {
        toast.success(
          formatDual(
            "Buyurtma tizimga kiritildi (Jarayonda)! Direktor paneliga real vaqtda yuborildi.",
            "Заказ запущен (В процессе)! Отображается у директора в реальном времени.",
            "Order started (In Progress)! Visible on Director Dashboard in real-time."
          )
        )
        setShowProdModal(false)
        setProdForm({
          productId: '',
          planId: '',
          recipeId: '',
          plannedOutput: '',
          actualOutput: '',
          rawIssuedKg: '',
          durationMinutes: '',
          linkToDailyPlan: true,
          lineName: '1-Liniya: Salat Yuvish & Kesish',
          supervisorName: '',
          workerPinCode: '',
          notes: '',
          reagentUsages: [],
          processTemps: []
        })
        fetchData()
      } else {
        const err = await res.json()
        toast.error(err.error || l.msgError)
      }
    } catch {
      toast.error(l.msgError)
    } finally {
      setSaving(false)
    }
  }

  async function handleCompleteOrder(order: any, actualQtyValue?: string) {
    if (!order?.id) return
    const qtyToSave = actualQtyValue && Number(actualQtyValue) > 0
      ? Number(actualQtyValue)
      : Number(order.actualOutput || 0)
    if (!(qtyToSave > 0)) {
      toast.error(
        formatDual(
          'Haqiqiy chiqim miqdorini kiriting (reja fakt sifatida saqlanmaydi)',
          'Введите фактический выпуск (план не сохраняется как факт)',
          'Enter the actual output (the plan is not saved as actual)'
        )
      )
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/production', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.id,
          actualOutput: qtyToSave > 0 ? qtyToSave : undefined,
          rawConsumedKg: manualCompleteRaw ? Number(manualCompleteRaw) : undefined
        })
      })
      const json = await res.json()
      if (res.ok) {
        const saved = json.order || {}
        toast.success(
          saved.brakKg != null
            ? formatDual(
                `Saqlandi. Brak: ${saved.brakKg} ${kgUnit} (${saved.brakPercent}%)${saved.normKnown ? `, tabiiy chiqindi: ${saved.naturalLossKg} ${kgUnit}` : ''}`,
                `Сохранено. Брак: ${saved.brakKg} ${kgUnit} (${saved.brakPercent}%)${saved.normKnown ? `, естественные отходы: ${saved.naturalLossKg} ${kgUnit}` : ''}`,
                `Saved. Defect: ${saved.brakKg} ${kgUnit} (${saved.brakPercent}%)${saved.normKnown ? `, natural loss: ${saved.naturalLossKg} ${kgUnit}` : ''}`
              )
            : formatDual(
                "Saqlandi. Brakni hisoblash uchun sarflangan xomashyoni kiriting.",
                'Сохранено. Для расчёта брака введите расход сырья.',
                'Saved. Enter the raw material used to calculate the defect.'
              ),
          { duration: 8000 }
        )
        setManualCompleteQty('')
        setManualCompleteRaw('')
        setSelectedOrderModal(null)
        fetchOrdersForRange(effectiveRange.from, effectiveRange.to, false)
      } else {
        toast.error(json.error || l.msgError)
      }
    } catch {
      toast.error(l.msgError)
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveProcessQC(e: React.FormEvent) {
    e.preventDefault()
    const temps = [processForm.cleanZoneTemp, processForm.dirtyZoneTemp, processForm.gpColeTemp, processForm.gpIcebergTemp]
    if (temps.some((v) => String(v).trim() === '' || !Number.isFinite(Number(v))) || !processForm.responsible.trim()) {
      toast.error(
        formatDual(
          "Barcha haroratlarni o'lchab kiriting va mas'ul xodimni yozing",
          'Введите все измеренные температуры и ответственного',
          'Enter all measured temperatures and the responsible person'
        )
      )
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/inspector/process-logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(processForm)
      })
      if (res.ok) {
        toast.success('Sex parametrlari saqlandi!')
        setShowProcessModal(false)
        fetchData()
      } else {
        const d = await res.json()
        toast.error(d.error || 'Saqlashda xatolik')
      }
    } catch {
      toast.error('Tarmoq xatosi')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col min-h-full animate-enter space-y-6">
      {/* Industrial Header */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 md:p-8 shadow-xl dark:shadow-2xl border border-slate-800 dark:border-white/10 dark-banner">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-indigo-500/20 flex items-center justify-center text-indigo-400 border border-indigo-500/30 shadow-inner">
              <Factory size={32} />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
                {l.title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 dark:text-slate-400 mt-1 font-medium">
                {l.subtitle}
              </p>
            </div>
          </div>
          
          {!isDirector && activeTab !== 'desk' && (
            <div className="flex flex-wrap items-center gap-3">
              <button 
                onClick={() => setShowBomModal(true)}
                className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-white px-4 py-2.5 rounded-xl border border-slate-700 transition-all text-sm font-semibold shadow-xs"
              >
                <Settings2 size={16} />
                {l.btnNewBOM}
              </button>
              <button 
                onClick={() => setShowProdModal(true)}
                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2.5 rounded-xl shadow-lg shadow-indigo-600/30 transition-all text-sm font-bold"
              >
                <Play size={16} fill="currentColor" />
                {l.btnProduce}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Production Sub-Navigation Tabs (hidden for Director panel) */}
      {!isDirector && (
        <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 p-1.5 rounded-2xl shadow-xs">
          {[
            { id: 'desk' as const, label: formatDual('Bugungi ish', 'Работа за день', "Today's work") },
            { id: 'orders' as const, label: formatDual('Tarix', 'История', 'History') },
            // the daily plan lives on its own page (/daily-plan); the old setting-based plan tab is not shown
            { id: 'waste' as const, label: formatDual('Brak va Texnologik Chiqindi', 'Брак и отходы', 'Defects & Tech Waste') },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-dark-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Tab Contents */}
      <div className="flex-1 relative">
        {!isDirector && activeTab === 'desk' ? (
          <ProductionDesk />
        ) : loading ? (
          <div className="p-16 flex items-center justify-center">
            <Loader2 className="animate-spin text-indigo-500" size={36} />
          </div>
        ) : !isDirector && activeTab === 'plans' ? (
          <ProductionPlanManager
            products={products}
            lang={lang}
            canEdit={canManagePlans}
            onStartProductionFromPlan={(plan) => {
              setProdForm((prev) => ({
                ...prev,
                productId: String(plan.productId),
                planId: plan.id,
                recipeId: '',
                plannedOutput: String(plan.plannedQuantity),
                notes: plan.notes || '',
                linkToDailyPlan: true,
              }))
              setShowProdModal(true)
            }}
          />
        ) : !isDirector && activeTab === 'waste' ? (
          <ProductionWasteEntry products={products} lang={lang} userName={userName} />
        ) : (
          <div className="space-y-5">
            {/* Oraliq muddat va Yil -> Oy -> Hafta -> Kun filtri (real DB ma'lumotlari bilan) */}
            {isDirector ? (
              <div className="bg-white dark:bg-dark-900/90 border border-slate-200 dark:border-dark-750 p-3 sm:p-4 rounded-2xl shadow-sm flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <PeriodPicker kind={directorPeriod.kind} sel={directorPeriod.sel} onChoose={directorPeriod.choose} today={directorToday} firstYear={2025} lang={pickerLang} />
                  <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">{periodTitle(directorPeriod.kind, directorPeriod.sel, directorToday, pickerLang)}</span>
                </div>
                <select
                  value={selectedCategory === 'all' ? '' : selectedCategory}
                  onChange={(e) => e.target.value && pickDirectorProduct(e.target.value)}
                  className="min-w-[240px] rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-800 shadow-sm focus:border-indigo-500 focus:outline-none dark:border-dark-700 dark:bg-dark-850 dark:text-white"
                >
                  {selectedCategory === 'all' && <option value="">{formatDual('— Mahsulotni tanlang —', '— Выберите продукт —', '— Choose a product —')}</option>}
                  {directorProducts.map((p) => (
                    <option key={p.name} value={p.name}>
                      {lang === 'ru' ? p.nameRu || p.name : lang === 'en' ? p.nameEn || p.name : p.nameUz || p.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <DateHierarchyFilter
                value={dateHierarchy}
                onChange={(next) => setDateHierarchy(next)}
                lang={lang}
                allowAllOption
                compact
              />
            )}

            {/* Executive KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Total Finished Goods */}
              <div className="bg-white dark:bg-dark-900/90 border border-slate-200 dark:border-dark-750 p-5 rounded-2xl shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {formatDual("Tayyor Mahsulot", "Готовая Продукция", "Finished Goods")}
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/20">
                    <PackageCheck size={18} />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white font-mono">
                    {`${scopedKpiTotals.finishedTonnes} ${tnUnit}`}
                  </span>
                  {ordersLoading && <Loader2 size={14} className="animate-spin text-indigo-500" />}
                </div>
              </div>

              {/* Raw Material Consumed */}
              <div className="bg-white dark:bg-dark-900/90 border border-slate-200 dark:border-dark-750 p-5 rounded-2xl shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {formatDual("Sarflangan Xomashyo", "Расход Сырья", "Raw Consumed")}
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-500/20">
                    <Layers size={18} />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white font-mono">
                    {`${scopedKpiTotals.rawTonnes} ${tnUnit}`}
                  </span>
                  {ordersLoading && <Loader2 size={14} className="animate-spin text-indigo-500" />}
                </div>
              </div>

              {/* Defects / Processing Loss Rate */}
              <div className="bg-white dark:bg-dark-900/90 border border-slate-200 dark:border-dark-750 p-5 rounded-2xl shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {formatDual("Brak va Yo'qotishlar", "Брак и Потери", "Defects & Loss")}
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center border border-rose-500/20">
                    <AlertOctagon size={18} />
                  </div>
                </div>
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className={`text-2xl sm:text-3xl font-black font-mono ${
                    scopedKpiTotals.lossPercent == null
                      ? 'text-slate-400'
                      : scopedKpiTotals.lossPercent > 25
                      ? 'text-rose-600 dark:text-rose-400'
                      : scopedKpiTotals.lossPercent > 15
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                  }`}>
                    {scopedKpiTotals.lossPercent == null ? '—' : `${scopedKpiTotals.lossPercent}%`}
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">
                    ({`${scopedKpiTotals.lossTonnes} ${tnUnit}`})
                  </span>
                  {ordersLoading && <Loader2 size={14} className="animate-spin text-indigo-500" />}
                </div>
                {(scopedKpiTotals.confirmedDefectKg > 0 || scopedKpiTotals.packagingDefectDona > 0) && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    {scopedKpiTotals.confirmedDefectKg > 0 && (
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30">
                        {formatDual("Brak:", "Брак:", "Defect:")} {scopedKpiTotals.confirmedDefectKg} {kgUnit} ({scopedKpiTotals.confirmedDefectPercent == null ? '—' : `${scopedKpiTotals.confirmedDefectPercent}%`})
                      </span>
                    )}
                    {scopedKpiTotals.packagingDefectDona > 0 && (
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                        {formatDual("Qadoq braki:", "Брак тары:", "Pkg defect:")} {scopedKpiTotals.packagingDefectDona.toLocaleString()} {donaUnit}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Mahsulot Kategoriyalari - 1 Tugma Bilan Tanlash (not for the director: one product at a time) */}
            {!isDirector && (
            <div className="bg-white dark:bg-dark-900/90 border border-slate-200 dark:border-dark-750 p-3 sm:p-4 rounded-2xl shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {formatDual("Mahsulot Kategoriyasi:", "Категория Продукции:", "Product Category:")}
                  </span>
                  <span className="font-extrabold text-slate-900 dark:text-white text-xs sm:text-sm">
                    {selectedFilterDisplay.name}
                  </span>
                  <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                    {selectedFilterDisplay.totalTonnes} {tnUnit} ({selectedFilterDisplay.percent}%)
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setProductModalSearch('')
                    setShowProductFilterModal(true)
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-dark-800 dark:hover:bg-dark-750 text-indigo-700 dark:text-indigo-300 hover:text-indigo-900 dark:hover:text-white font-bold text-xs border border-indigo-200 dark:border-indigo-500/30 transition-all ml-auto"
                >
                  <Filter size={13} className="text-indigo-500 dark:text-indigo-400" />
                  <span>
                    {formatDual(
                      `Barcha ${finishedGoodsPortfolio.length} tur mahsulot...`,
                      `Все ${finishedGoodsPortfolio.length} видов продукции...`,
                      `All ${finishedGoodsPortfolio.length} products...`
                    )}
                  </span>
                </button>
              </div>

              {/* 1-Tugma Bilan Kategoriyalar */}
              <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar pb-1">
                {(categoriesList.length > 0 ? categoriesList : [
                  { id: 'all', nameUz: 'Barchasi', nameRu: 'Все', nameEn: 'All', totalKg: 0, totalTonnes: 0, percent: 0 }
                ]).map((cat) => {
                  const isSelected = selectedCategory === cat.id
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap border ${
                        isSelected
                          ? 'bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-600/30 scale-[1.02]'
                          : 'bg-slate-100 hover:bg-slate-200 dark:bg-dark-800 dark:hover:bg-dark-750 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border-slate-200 dark:border-dark-700'
                      }`}
                    >
                      <span>{getLocalizedCatName(cat)}</span>
                      <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md ${
                        isSelected
                          ? 'bg-indigo-900/70 text-indigo-200'
                          : 'bg-slate-200 dark:bg-dark-750 text-slate-600 dark:text-slate-400'
                      }`}>
                        {cat.totalTonnes} {tnUnit}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
            )}

            {/* Filter and Search Bar */}
            <div className="bg-white dark:bg-dark-900/80 border border-slate-200 dark:border-dark-750 p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3 shadow-sm">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
                {/* Search */}
                <div className="relative flex-1 min-w-[180px]">
                  <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                  <input
                    type="text"
                    placeholder={formatDual("Mahsulot yoki partiya kodi bo'yicha qidirish...", "Поиск по продукту или партии...", "Search product or batch...")}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-750 rounded-xl pl-9 pr-3.5 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 outline-none focus:border-indigo-500 transition-colors"
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white">
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>

              {/* Status Filter Tabs */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-dark-800/90 p-1 rounded-xl border border-slate-200 dark:border-dark-700">
                <button
                  type="button"
                  onClick={() => setStatusFilter('ALL')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    statusFilter === 'ALL'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {formatDual("Barchasi", "Все", "All")} ({selectionOrderCount})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('IN_PROGRESS')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    statusFilter === 'IN_PROGRESS'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                  <span>{formatDual("Jarayonda", "В процессе", "In Progress")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('COMPLETED')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    statusFilter === 'COMPLETED'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <CheckCircle2 size={13} />
                  <span>{formatDual("Chiqarilgan", "Выпущено", "Completed")}</span>
                </button>
              </div>
            </div>

            {/* Orders Table */}
            <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl overflow-hidden shadow-sm dark:shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-dark-800/60 border-b border-slate-200 dark:border-dark-750 text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider">
                      <th className="p-4">{l.colDate}</th>
                      <th className="p-4 text-center">{l.colProduct}</th>
                      <th className="p-4 text-center">{l.colQty}</th>
                      <th className="p-4 text-center">{l.colBatchChain}</th>
                      <th className="p-4 text-center">{formatDual("Brak %", "Брак %", "Defect %")}</th>
                      <th className="p-4 text-center">{l.colStatus}</th>
                      <th className="p-4 text-center">{formatDual("Batafsil", "Детали", "Details")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-dark-750 bg-white dark:bg-dark-900">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-16 text-center text-slate-500">
                          <Factory size={48} className="mx-auto text-slate-300 dark:text-dark-600 mb-3 opacity-40" />
                          <p className="text-base font-bold text-slate-800 dark:text-white">
                            {dateHierarchy.mode !== 'all'
                              ? formatDual(
                                  "Tanlangan davr uchun ma'lumotlar topilmadi.",
                                  "Данные за выбранный период не найдены.",
                                  "No records found for the selected period."
                                )
                              : l.emptyOrdersTitle}
                          </p>
                          <p className="text-xs text-slate-400 mt-1">
                            {dateHierarchy.mode !== 'all'
                              ? formatDual(
                                  "Boshqa sana yoki oraliq muddatni tanlang.",
                                  "Выберите другую дату или диапазон дат.",
                                  "Select another date or custom range."
                                )
                              : l.emptyOrdersSub}
                          </p>
                        </td>
                      </tr>
                    ) : (
                      displayedOrders.map((o) => {
                        const relevantOutputs = selectedCategory === 'all'
                          ? (o.allOutputs || [])
                          : (o.allOutputs || []).filter((out: any) => doesOutputMatchSelection(out, selectedCategory))

                        const relevantRawMaterials = selectedCategory === 'all'
                          ? (o.rawMaterialsDetailed || [])
                          : (o.rawMaterialsDetailed || []).filter((m: any) => doesRawMaterialMatchSelection(m, selectedCategory))

                        const finishedCount = selectedCategory === 'all'
                          ? (o.finishedProductCount ?? (o.allOutputs?.length || 0))
                          : relevantOutputs.length

                        const rawCount = selectedCategory === 'all'
                          ? (o.rawMaterialCount ?? (
                              o.rawMaterialsDetailed?.length ||
                              (o.rawMaterialBatches ? new Set(o.rawMaterialBatches.map((b: any) => b.name)).size : 0)
                            ))
                          : relevantRawMaterials.length

                        const relevantQty = selectedCategory === 'all'
                          ? (o.status === 'IN_PROGRESS' ? (o.plannedOutput || 0) : (o.actualOutput ?? null))
                          : relevantOutputs.reduce((sum: number, r: any) => sum + (Number(r.quantityKg) || 0), 0)

                        const rowRawKg = selectedCategory === 'all'
                          ? (Number(o.rawConsumedKg) || 0)
                          : relevantRawMaterials.reduce((sum: number, m: any) => sum + (Number(m.quantityKg) || 0), 0)

                        let rowExplicitDefectKg = 0
                        if (selectedCategory === 'all') {
                          rowExplicitDefectKg = Number(o.explicitDefectKg) || 0
                        } else if (o.explicitDefectByCanonical) {
                          for (const [cid, qty] of Object.entries(o.explicitDefectByCanonical as Record<string, number>)) {
                            if (doesRawMaterialMatchSelection({ canonicalId: cid, name: cid }, selectedCategory)) {
                              rowExplicitDefectKg += Number(qty) || 0
                            }
                          }
                        }
                        const computedRowDefect = computeRowDefectMetrics({
                          rawKg: rowRawKg,
                          finishedKg: relevantQty ?? 0,
                          explicitDefectKg: rowExplicitDefectKg,
                          status: o.status,
                        })
                        const rowDefect = o.isLiveOrder && o.status === 'COMPLETED' && o.brakKg != null && selectedCategory === 'all'
                          ? { ...computedRowDefect, brakKg: o.brakKg, brakPercent: o.brakPercent ?? 0 }
                          : computedRowDefect

                        return (
                          <tr
                            key={o.id}
                            onClick={() => openOrderModal(o)}
                            className="hover:bg-slate-50/80 dark:hover:bg-dark-800/40 transition-colors cursor-pointer group"
                          >
                            {/* Sana */}
                            <td className="p-4 font-mono font-bold text-slate-900 dark:text-white text-xs">
                              <div>{dmyDate(o.date || (o.createdAt ? o.createdAt.slice(0, 10) : ''))}</div>
                              {/* an order number that is only the date written as YYYYMMDD says nothing new */}
                              {o.isLiveOrder && o.orderNumber && !/^\d{8}$/.test(String(o.orderNumber)) && (
                                <div className="text-[10px] text-indigo-500 font-semibold mt-0.5">{o.orderNumber}</div>
                              )}
                            </td>

                            {/* Tayyor Mahsulot (faqat xil soni) */}
                            <td className="p-4 text-center">
                              <span className="inline-flex items-center justify-center font-mono font-black text-slate-800 dark:text-slate-100 text-xs bg-slate-100 dark:bg-dark-800 px-3 py-1 rounded-xl border border-slate-200 dark:border-dark-700 whitespace-nowrap">
                                {finishedCount} {formatDual("xil", "видов", "types")}
                              </span>
                            </td>

                            {/* Umumiy */}
                            <td className="p-4 text-center">
                              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-xs bg-emerald-50 dark:bg-dark-800/90 px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-dark-700 whitespace-nowrap">
                                {relevantQty == null
                                  ? '—'
                                  : relevantQty >= 1000
                                    ? `${(relevantQty / 1000).toFixed(2)} ${tnUnit}`
                                    : `${Math.round(relevantQty * 10) / 10} ${kgUnit}`}
                              </span>
                            </td>

                            {/* Ishlatilgan Xomashyo (faqat xil soni) */}
                            <td className="p-4 text-center">
                              <span className="inline-flex items-center justify-center font-mono font-black text-indigo-700 dark:text-indigo-300 text-xs bg-indigo-50 dark:bg-indigo-500/10 px-3 py-1 rounded-xl border border-indigo-200 dark:border-indigo-500/20 whitespace-nowrap">
                                {rawCount} {formatDual("xil", "видов", "types")}
                              </span>
                            </td>

                            {/* Brak % (Real ma'lumotlar asosida) */}
                            <td className="p-4 text-center">
                              {o.status === 'IN_PROGRESS' ? (
                                <span className="font-mono text-xs text-slate-400">—</span>
                              ) : (
                                <div className="inline-flex flex-col items-center gap-0.5">
                                  <span
                                    className={`inline-flex items-center justify-center font-mono font-black text-xs px-2.5 py-1 rounded-xl border whitespace-nowrap ${
                                      rowDefect.brakPercent > 25
                                        ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                                        : rowDefect.brakPercent > 15
                                          ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                                          : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                                    }`}
                                  >
                                    {rowDefect.brakPercent}%
                                  </span>
                                  {rowDefect.brakKg > 0 && (
                                    <span className="text-[10px] font-mono text-slate-400">
                                      {rowDefect.brakKg.toLocaleString()} {kgUnit}
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>

                            {/* Holat */}
                          <td className="p-4 text-center">
                            <div className="inline-flex flex-col items-center gap-1">
                              {o.status === 'IN_PROGRESS' ? (
                                <span className="inline-flex items-center gap-1.5 bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 px-2.5 py-1 rounded-full text-xs font-bold animate-pulse">
                                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                                  {formatDual("Jarayonda", "В процессе", "In Progress")}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 px-2.5 py-1 rounded-full text-xs font-bold">
                                  <CheckCircle2 size={13} />
                                  {formatDual("Chiqarilgan", "Выпущено", "Completed")}
                                </span>
                              )}
                              {o.autoCompleted && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-dark-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-dark-700">
                                  {o.completionReason === 'END_OF_WORKDAY_AUTOSAVE'
                                    ? formatDual("Avto-save (ish kuni)", "Автосохр. (конец дня)", "Auto-saved (EOD)")
                                    : formatDual("Avto-tugatildi", "Автозавершено", "Auto-completed")}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Batafsil / Chiqarildi tugmalari */}
                          <td className="p-4 text-center">
                            <div className="inline-flex items-center justify-center gap-1.5">
                              {!isDirector && o.status === 'IN_PROGRESS' && o.isLiveOrder && (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    // Real output must be typed in the modal; the plan is not saved as fact
                                    openOrderModal(o)
                                  }}
                                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors whitespace-nowrap"
                                  title={formatDual("Chiqarildi deb saqlash", "Сохранить как выпущено", "Save as Completed")}
                                >
                                  {formatDual("Chiqarildi", "Выпущено", "Complete")}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  openOrderModal(o)
                                }}
                                className="px-2.5 py-1 rounded-lg text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-white bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:hover:bg-indigo-600/30 border border-indigo-200 dark:border-indigo-500/20 transition-colors"
                              >
                                <Eye size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                    )}
                  </tbody>
                </table>
              </div>

              {/* 25 tadan Infinite Scroll Footer */}
              <InfiniteTableFooter
                currentCount={visibleCount}
                totalCount={totalCount}
                hasMore={hasMore}
                showAll={showAll}
                onLoadMore={loadMore}
                onToggleShowAll={toggleShowAll}
                sentinelRef={sentinelRef}
                pageSize={25}
                itemName={{ uz: "partiya", ru: "партий", en: "batches" }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Modal: Barcha Mahsulotlarni Tanlash */}
      {showProductFilterModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/80 backdrop-blur-sm animate-enter"
          onClick={() => setShowProductFilterModal(false)}
        >
          <div
            className="bg-white dark:bg-dark-900 rounded-3xl w-full max-w-2xl shadow-2xl border border-slate-200 dark:border-dark-700 flex flex-col max-h-[85vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-slate-200 dark:border-dark-800 flex items-center justify-between bg-slate-50 dark:bg-dark-950/60">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30">
                  <Sparkles size={20} />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {formatDual("Mahsulotni Tanlash", "Выбор Продукта", "Select Product")}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {formatDual("Zavodning barcha mahsulotlari bo'yicha saralash", "Фильтр по всем продуктам фабрики", "Filter by all factory products")}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowProductFilterModal(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-dark-800 dark:hover:bg-dark-750 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Search Input */}
            <div className="p-4 border-b border-slate-200 dark:border-dark-800 bg-slate-50/50 dark:bg-dark-850/50">
              <div className="relative">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  type="text"
                  placeholder={formatDual("Mahsulot nomi bo'yicha qidirish...", "Поиск по названию продукта...", "Search by product name...")}
                  value={productModalSearch}
                  onChange={(e) => setProductModalSearch(e.target.value)}
                  className="w-full bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-700 rounded-xl pl-10 pr-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 outline-none focus:border-indigo-500 transition-colors"
                  autoFocus
                />
                {productModalSearch && (
                  <button
                    onClick={() => setProductModalSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* List */}
            <div className="p-4 space-y-4 overflow-y-auto custom-scrollbar">
              {/* Option: Barchasi */}
              {(!productModalSearch.trim() || 'barchasi barcha mahsulotlar all'.includes(productModalSearch.toLowerCase())) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all')
                    setShowProductFilterModal(false)
                  }}
                  className={`w-full p-3.5 rounded-2xl flex items-center justify-between transition-all border ${
                    selectedCategory === 'all'
                      ? 'bg-indigo-50 dark:bg-indigo-600/20 border-indigo-300 dark:border-indigo-500 text-indigo-950 dark:text-white shadow-sm ring-2 ring-indigo-400/40'
                      : 'bg-slate-50 hover:bg-slate-100 dark:bg-dark-850/80 dark:hover:bg-dark-800 border-slate-200 dark:border-dark-750 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <span className="font-bold text-sm text-slate-900 dark:text-white">
                      {formatDual("Barcha Mahsulotlar (Jami)", "Все Продукты (Всего)", "All Products (Total)")}
                    </span>
                  </div>
                  <div className="font-mono text-xs">
                    <span className="font-black text-emerald-600 dark:text-emerald-400">
                      {productionSummary?.totalFinishedGoodsTonnes !== undefined ? `${productionSummary.totalFinishedGoodsTonnes} ${tnUnit}` : '—'}
                    </span>
                    <span className="text-slate-400 dark:text-slate-500 ml-2">(100%)</span>
                  </div>
                </button>
              )}

              {/* Asosiy Mahsulot Guruhlari (Kategoriyalar) */}
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1 block mb-2">
                  {formatDual("Asosiy Mahsulot Guruhlari", "Основные группы продукции", "Primary Product Groups")}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {categoriesList
                    .filter((c) => c.id !== 'all')
                    .filter((c) => !productModalSearch.trim() || getLocalizedCatName(c).toLowerCase().includes(productModalSearch.toLowerCase()))
                    .map((cat) => {
                      const isSel = selectedCategory === cat.id
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setSelectedCategory(cat.id)
                            setShowProductFilterModal(false)
                          }}
                          className={`p-3 rounded-xl flex items-center justify-between text-left transition-all border ${
                            isSel
                              ? 'bg-indigo-50 dark:bg-indigo-600/20 border-indigo-300 dark:border-indigo-500 text-indigo-950 dark:text-white ring-2 ring-indigo-400/40'
                              : 'bg-slate-50 hover:bg-slate-100 dark:bg-dark-850/70 dark:hover:bg-dark-800 border-slate-200 dark:border-dark-750 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-indigo-500" />
                            <span className="font-bold text-xs text-slate-900 dark:text-white">{getLocalizedCatName(cat)}</span>
                          </div>
                          <div className="font-mono text-xs">
                            <span className="font-black text-indigo-600 dark:text-indigo-300">{cat.totalTonnes} {tnUnit}</span>
                            <span className="text-slate-400 dark:text-slate-500 ml-1.5 text-[11px]">({cat.percent}%)</span>
                          </div>
                        </button>
                      )
                    })}
                </div>
              </div>

              {/* Barcha Alohida Mahsulot Turlari (SKU) */}
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1 block mb-2">
                  {formatDual("Barcha Mahsulot Turlari (Alohida)", "Все отдельные виды продукции", "All Specific Products")}
                </span>
                <div className="space-y-1.5">
                  {finishedGoodsPortfolio
                    .filter((p) => {
                      if (!productModalSearch.trim()) return true
                      const q = productModalSearch.toLowerCase()
                      return (p.name || '').toLowerCase().includes(q) || (p.nameRu || '').toLowerCase().includes(q) || (p.nameEn || '').toLowerCase().includes(q)
                    })
                    .map((p, idx) => {
                      const isSel = selectedCategory.toLowerCase() === p.name.toLowerCase()
                      const pDisplay = lang === 'ru' ? (p.nameRu || p.name) : lang === 'en' ? (p.nameEn || p.name) : (p.nameUz || p.name)
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setSelectedCategory(p.name)
                            setShowProductFilterModal(false)
                          }}
                          className={`w-full p-2.5 rounded-xl flex items-center justify-between text-left transition-all border ${
                            isSel
                              ? 'bg-indigo-50 dark:bg-indigo-600/20 border-indigo-300 dark:border-indigo-500 text-indigo-950 dark:text-white ring-2 ring-indigo-400/40'
                              : 'bg-slate-50 hover:bg-slate-100 dark:bg-dark-850/50 dark:hover:bg-dark-800 border-slate-200 dark:border-dark-750 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                            <span className="font-medium text-xs text-slate-800 dark:text-slate-200">{pDisplay}</span>
                          </div>
                          <div className="font-mono text-xs">
                            <span className="font-bold text-emerald-400">{p.totalTonnes} {tnUnit}</span>
                            <span className="text-slate-500 ml-2 text-[11px]">({p.totalKg.toLocaleString()} {kgUnit})</span>
                          </div>
                        </button>
                      )
                    })}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 bg-dark-950/60 border-t border-dark-800 flex justify-end">
              <button
                type="button"
                onClick={() => setShowProductFilterModal(false)}
                className="px-5 py-2 rounded-xl text-xs font-bold text-slate-300 hover:text-white bg-dark-800 hover:bg-dark-750 transition-colors"
              >
                {formatDual("Yopish", "Закрыть", "Close")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Read-Only Modal: Order Detail Drill-down */}
      {selectedOrderModal && (() => {
        const modalOutputs = selectedCategory === 'all'
          ? (selectedOrderModal.allOutputs || [])
          : (selectedOrderModal.allOutputs || []).filter((out: any) => doesOutputMatchSelection(out, selectedCategory))
        const modalRawMaterials = selectedCategory === 'all'
          ? (selectedOrderModal.rawMaterialsDetailed || [])
          : (selectedOrderModal.rawMaterialsDetailed || []).filter((m: any) => doesRawMaterialMatchSelection(m, selectedCategory))

        const modalTotalOutputKg = selectedCategory === 'all'
          ? (selectedOrderModal.status === 'IN_PROGRESS'
              ? (selectedOrderModal.plannedOutput || 0)
              : (selectedOrderModal.actualOutput ?? null))
          : Math.round(modalOutputs.reduce((s: number, o: any) => s + (Number(o.quantityKg) || 0), 0) * 10) / 10

        const modalTotalRawKg = selectedCategory === 'all'
          ? (selectedOrderModal.rawConsumedKg || 0)
          : Math.round(modalRawMaterials.reduce((s: number, m: any) => s + (Number(m.quantityKg) || 0), 0) * 10) / 10

        const modalYieldPercent = modalTotalRawKg > 0 && modalTotalOutputKg != null
          ? Math.round((modalTotalOutputKg / modalTotalRawKg) * 1000) / 10
          : (selectedOrderModal.yieldPercent ?? null)

        let modalExplicitDefectKg = 0
        if (selectedCategory === 'all') {
          modalExplicitDefectKg = Number(selectedOrderModal.explicitDefectKg) || 0
        } else if (selectedOrderModal.explicitDefectByCanonical) {
          for (const [cid, qty] of Object.entries(selectedOrderModal.explicitDefectByCanonical as Record<string, number>)) {
            if (doesRawMaterialMatchSelection({ canonicalId: cid, name: cid }, selectedCategory)) {
              modalExplicitDefectKg += Number(qty) || 0
            }
          }
        }
        const computedModalDefect = computeRowDefectMetrics({
          rawKg: modalTotalRawKg,
          finishedKg: modalTotalOutputKg ?? 0,
          explicitDefectKg: modalExplicitDefectKg,
          status: selectedOrderModal.status,
        })
        // live orders carry the brak calculated when the real output was saved (recipe norm applied)
        const modalDefect = selectedOrderModal.isLiveOrder && selectedOrderModal.status === 'COMPLETED' && selectedOrderModal.brakKg != null
          ? { ...computedModalDefect, brakKg: selectedOrderModal.brakKg, brakPercent: selectedOrderModal.brakPercent ?? 0 }
          : computedModalDefect

        return (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/80 backdrop-blur-sm animate-enter"
          onClick={() => setSelectedOrderModal(null)}
        >
          <div
            className="bg-white dark:bg-dark-900 rounded-3xl w-full max-w-2xl shadow-2xl border border-slate-200 dark:border-dark-700 flex flex-col max-h-[90vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-slate-200 dark:border-dark-800 flex items-center justify-between bg-slate-50 dark:bg-dark-950/60">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30">
                  <Factory size={20} />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-black text-slate-900 dark:text-white font-mono">
                      {/^\d{8}$/.test(String(selectedOrderModal.orderNumber || ''))
                        ? `${String(selectedOrderModal.orderNumber).slice(6, 8)}.${String(selectedOrderModal.orderNumber).slice(4, 6)}.${String(selectedOrderModal.orderNumber).slice(0, 4)}`
                        : selectedOrderModal.orderNumber}
                    </h2>
                    {selectedOrderModal.status === 'IN_PROGRESS' ? (
                      <span className="inline-flex items-center gap-1.5 bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 px-2.5 py-0.5 rounded-full text-xs font-bold animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                        {formatDual("Jarayonda", "В процессе", "In Progress")}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 px-2.5 py-0.5 rounded-full text-xs font-bold">
                        <CheckCircle2 size={13} />
                        {formatDual("Chiqarilgan", "Выпущено", "Completed")}
                      </span>
                    )}
                    {selectedOrderModal.autoCompleted && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-dark-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-dark-700">
                        {selectedOrderModal.completionReason === 'END_OF_WORKDAY_AUTOSAVE'
                          ? formatDual("Ish kuni yakuni avto-save", "Автосохр. в конце дня", "Auto-saved (End of Day)")
                          : formatDual("Avtomatik tugatildi", "Автозавершено", "Auto-completed")}
                      </span>
                    )}
                    {selectedCategory !== 'all' && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
                        {formatDual("Filtr:", "Фильтр:", "Filter:")} {selectedFilterDisplay.name}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedOrderModal(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-dark-800 dark:hover:bg-dark-750 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 space-y-5 overflow-y-auto custom-scrollbar">
              {/* Inline Manual Save Action for IN_PROGRESS orders (non-director) */}
              {!isDirector && selectedOrderModal.isLiveOrder && (selectedOrderModal.status === 'IN_PROGRESS' || (selectedOrderModal.status === 'COMPLETED' && selectedOrderModal.actualOutput == null)) && (
                <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/25 border border-blue-200 dark:border-blue-800/40 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs">
                    <div className="font-bold text-blue-900 dark:text-blue-200">
                      {formatDual("Buyurtma hozir ishlab chiqarish jarayonida", "Заказ сейчас в процессе производства", "Order is currently in progress")}
                    </div>
                    <div className="text-[11px] text-blue-700 dark:text-blue-300/80 mt-0.5">
                      {formatDual(
                        "Smena tugashidan oldin haqiqiy chiqqan miqdorni kiriting. Brak avtomatik hisoblanadi: xomashyo − retsept normasi bo'yicha kutilgan chiqim − haqiqiy chiqim.",
                        'До конца смены введите фактический выпуск. Брак считается автоматически по сырью и норме рецепта.',
                        'Before the shift ends enter the real output. The defect is calculated from the raw material and the recipe norm.'
                      )}
                      {selectedOrderModal.rawIssuedKg != null && (
                        <div className="mt-1 font-semibold">
                          {formatDual('Berilgan xomashyo', 'Выдано сырья', 'Raw issued')}: {selectedOrderModal.rawIssuedKg} {kgUnit}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="text-[11px] font-bold text-blue-900 dark:text-blue-200">
                      {formatDual(`Haqiqiy chiqim, ${kgUnit}`, `Факт выпуск, ${kgUnit}`, `Real output, ${kgUnit}`)}
                      <input
                        type="number"
                        min="0.1"
                        step="0.1"
                        value={manualCompleteQty}
                        onChange={(e) => setManualCompleteQty(e.target.value)}
                        placeholder={kgUnit}
                        className="mt-1 block w-28 rounded-xl border border-blue-200 dark:border-blue-700 bg-white dark:bg-dark-900 px-3 py-2 font-mono font-bold text-sm text-slate-900 dark:text-white"
                      />
                    </label>
                    <label className="text-[11px] font-bold text-blue-900 dark:text-blue-200">
                      {formatDual(`Sarflangan xomashyo, ${kgUnit}`, `Расход сырья, ${kgUnit}`, `Raw used, ${kgUnit}`)}
                      <input
                        type="number"
                        min="0.1"
                        step="0.1"
                        value={manualCompleteRaw}
                        onChange={(e) => setManualCompleteRaw(e.target.value)}
                        placeholder={selectedOrderModal.rawIssuedKg != null ? String(selectedOrderModal.rawIssuedKg) : kgUnit}
                        className="mt-1 block w-28 rounded-xl border border-blue-200 dark:border-blue-700 bg-white dark:bg-dark-900 px-3 py-2 font-mono font-bold text-sm text-slate-900 dark:text-white"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleCompleteOrder(selectedOrderModal, manualCompleteQty)}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-50"
                    >
                      {formatDual("Chiqarildi (Saqlash)", "Сохранить (Выпущено)", "Save as Completed")}
                    </button>
                  </div>
                </div>
              )}

              {/* Summary Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-slate-50 dark:bg-dark-850 p-3 rounded-2xl border border-slate-200 dark:border-dark-750">
                  <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-0.5">
                    {selectedOrderModal.status === 'IN_PROGRESS'
                      ? formatDual("Reja Chiqish", "План. выпуск", "Planned Output")
                      : formatDual("Umumiy Chiqish", "Общий Выпуск", "Total Output")}
                  </span>
                  <span className="text-lg sm:text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
                    {modalTotalOutputKg != null ? `${modalTotalOutputKg.toLocaleString()} ${kgUnit}` : '—'}
                  </span>
                </div>
                <div className="bg-slate-50 dark:bg-dark-850 p-3 rounded-2xl border border-slate-200 dark:border-dark-750">
                  <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-0.5">
                    {formatDual("Sarflangan Xomashyo", "Расход сырья", "Raw Consumed")}
                  </span>
                  <span className="text-lg sm:text-xl font-black text-amber-600 dark:text-amber-400 font-mono">
                    {modalTotalRawKg.toLocaleString()} {kgUnit}
                  </span>
                </div>
                <div className="bg-slate-50 dark:bg-dark-850 p-3 rounded-2xl border border-slate-200 dark:border-dark-750">
                  <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-0.5">
                    {formatDual("Chiqish Normasi", "Норма выхода", "Yield Rate")}
                  </span>
                  <span className="text-lg sm:text-xl font-black text-indigo-600 dark:text-indigo-400 font-mono">
                    {modalYieldPercent == null ? '—' : `${modalYieldPercent}%`}
                  </span>
                </div>
                <div className="bg-slate-50 dark:bg-dark-850 p-3 rounded-2xl border border-slate-200 dark:border-dark-750">
                  <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-0.5">
                    {formatDual("Brak / Yo'qotish", "Брак / Потери", "Defect / Loss")}
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    <span className={`text-lg sm:text-xl font-black font-mono ${
                      modalDefect.brakPercent > 25
                        ? 'text-rose-600 dark:text-rose-400'
                        : modalDefect.brakPercent > 15
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                    }`}>
                      {modalDefect.brakPercent}%
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      ({modalDefect.brakKg.toLocaleString()} {kgUnit})
                    </span>
                  </div>
                </div>
              </div>

              {/* Section 1: Tayyor mahsulotlar (Alohida) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-dark-750">
                  <span className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                    <PackageCheck size={15} />
                    <span>
                      {formatDual("Tayyor Mahsulotlar", "Готовая продукция", "Finished Products")}
                    </span>
                  </span>
                  <span className="text-xs font-mono font-black text-emerald-600 dark:text-emerald-400">
                    {modalTotalOutputKg != null ? `${modalTotalOutputKg.toLocaleString()} ${kgUnit}` : '—'}
                  </span>
                </div>

                {modalOutputs.length === 0 ? (
                  <div className="text-xs text-slate-500 italic p-3 bg-slate-50 dark:bg-dark-850 rounded-2xl border border-slate-200 dark:border-dark-750">
                    {formatDual("Tanlangan mahsulot bo'yicha chiqish qayd etilmagan", "Выпуск по выбранному продукту не зафиксирован", "No finished outputs recorded for selection")}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {modalOutputs.map((out: any, idx: number) => {
                      const outLabel =
                        lang === 'ru'
                          ? (out.nameRu || out.name)
                          : lang === 'en'
                            ? (out.nameEn || out.name)
                            : (out.nameUz || out.name)
                      return (
                        <div
                          key={idx}
                          className="bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/40 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                            <div className="min-w-0">
                              <div className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                {outLabel}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono font-black text-xs text-emerald-700 dark:text-emerald-300 bg-white dark:bg-dark-900 px-2.5 py-1 rounded-xl border border-emerald-200 dark:border-emerald-800/50 whitespace-nowrap">
                            {Number(out.quantityKg || 0).toLocaleString()} {kgUnit}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Section 2: Ishlatilgan xomashyo va FIFO partiyalar (Alohida) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-dark-750">
                  <span className="text-xs font-bold uppercase text-amber-700 dark:text-amber-400 flex items-center gap-2">
                    <GitBranch size={15} />
                    <span>
                      {formatDual("Ishlatilgan Xomashyo va FIFO Partiyalar", "Использованное сырье и партии FIFO", "Raw Materials & FIFO Batch Allocations")}
                    </span>
                  </span>
                  <span className="text-xs font-mono font-black text-amber-600 dark:text-amber-400">
                    {modalTotalRawKg.toLocaleString()} {kgUnit}
                  </span>
                </div>

                {modalRawMaterials.length > 0 ? (
                  <div className="space-y-2.5">
                    {modalRawMaterials.map((mat: any, mIdx: number) => {
                      const matLabel =
                        lang === 'ru'
                          ? (mat.nameRu || mat.name)
                          : lang === 'en'
                            ? (mat.nameEn || mat.name)
                            : (mat.nameUz || mat.name)
                      return (
                        <div
                          key={mat.canonicalId || mIdx}
                          className="bg-slate-50 dark:bg-dark-850 rounded-2xl border border-slate-200 dark:border-dark-750 p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                              <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                                {matLabel}
                              </span>
                            </div>
                            <span className="font-mono font-black text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 px-2.5 py-1 rounded-xl whitespace-nowrap">
                              {formatDual("Jami:", "Всего:", "Total:")} {Number(mat.quantityKg || 0).toLocaleString()} {kgUnit}
                            </span>
                          </div>

                          {mat.allocations && mat.allocations.length > 0 && (
                            <div className="space-y-1.5 pl-3 border-l-2 border-indigo-200 dark:border-indigo-500/30">
                              {mat.allocations.map((alloc: any, aIdx: number) => (
                                <div
                                  key={aIdx}
                                  className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-700/80 px-3 py-2 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs"
                                >
                                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                                    <span className={`font-mono font-black text-[11px] px-2 py-0.5 rounded-lg border ${
                                      alloc.isOpeningBalance
                                        ? 'bg-slate-100 dark:bg-dark-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-dark-700'
                                        : 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/30'
                                    }`}>
                                      {alloc.isOpeningBalance
                                        ? formatDual("Ombor qoldig'i", "Остаток склада", "Prior Stock")
                                        : `${formatDual("Partiya", "Партия", "Batch")} #${alloc.batchNumber}`}
                                    </span>
                                    <span className="text-[11px] text-slate-500 font-mono">
                                      {alloc.arrivalDate}
                                    </span>
                                    {alloc.supplier && (
                                      <span className="text-[11px] text-slate-600 dark:text-slate-400 truncate max-w-[180px]">
                                        · {alloc.supplier === 'Oldingi qoldiq' ? formatDual('Oldingi qoldiq', 'Остаток прошлого дня', 'Carried over') : alloc.supplier}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 font-mono text-xs whitespace-nowrap">
                                    <span className="font-black text-indigo-700 dark:text-indigo-300">
                                      {Number(alloc.allocatedKg || 0).toLocaleString()} {kgUnit}
                                    </span>
                                    {!alloc.isOpeningBalance && Number(alloc.lotTotalKg) > 0 && (
                                      <span className="text-[10px] text-slate-400">
                                        / {Number(alloc.lotTotalKg).toLocaleString()} {kgUnit} {formatDual("partiyadan", "из партии", "of lot")}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ) : selectedOrderModal.rawMaterialBatches && selectedOrderModal.rawMaterialBatches.length > 0 && selectedCategory === 'all' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedOrderModal.rawMaterialBatches.map((inp: any, iIdx: number) => (
                      <div
                        key={iIdx}
                        className="bg-slate-50 dark:bg-dark-850 border border-slate-200 dark:border-dark-700/80 px-3 py-2 rounded-xl flex items-center justify-between text-xs gap-2"
                      >
                        <span className="font-bold text-slate-800 dark:text-slate-200 truncate">{inp.name}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-black text-xs text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/15 px-2 py-0.5 rounded-lg">
                            #{inp.batchNumber}
                          </span>
                          <span className="font-mono font-bold text-amber-700 dark:text-amber-300">
                            {Number(inp.quantityKg || 0).toLocaleString()} {kgUnit}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 italic p-3 bg-slate-50 dark:bg-dark-850 rounded-2xl border border-slate-200 dark:border-dark-750">
                    {formatDual("Xomashyo sarfi qayd etilmagan", "Расход сырья не зафиксирован", "No raw material usage recorded")}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-slate-50 dark:bg-dark-950/60 border-t border-slate-200 dark:border-dark-800 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedOrderModal(null)}
                className="px-5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 hover:bg-slate-200 dark:bg-dark-800 dark:hover:bg-dark-750 transition-colors"
              >
                {formatDual("Yopish", "Закрыть", "Close")}
              </button>
            </div>
          </div>
        </div>
        )
      })()}

      {/* Modal: New Production Order */}
      {!isDirector && showProdModal && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/80 backdrop-blur-sm animate-enter"
          onClick={() => setShowProdModal(false)}
        >
          <div 
            className="bg-white dark:bg-dark-900 rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 dark:border-dark-700 flex flex-col max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-6 py-5 border-b border-slate-200 dark:border-dark-800 flex items-center justify-between bg-slate-50 dark:bg-dark-950/60">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Factory className="text-indigo-600 dark:text-indigo-400" size={20} /> {l.modalProdTitle}
              </h2>
              <button onClick={() => setShowProdModal(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg">
                <X size={20} />
              </button>
            </div>
            
            <div className="p-4 sm:p-6 space-y-4">
              {/* Today's Kunlik Reja quick-pick */}
              {dailyPlans.length > 0 && (
                <div className="bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200 dark:border-indigo-800/40 rounded-2xl p-3 space-y-2">
                  <span className="text-[11px] font-bold uppercase text-indigo-700 dark:text-indigo-300 block">
                    {formatDual("Kunlik Rejadan tanlash (avto-bog'lash):", "Выбрать из дневного плана:", "Pick from Daily Plan:")}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {dailyPlans.slice(0, 8).map((pl: any) => {
                      const active = prodForm.planId === pl.id
                      return (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() =>
                            setProdForm((prev) => ({
                              ...prev,
                              planId: pl.id,
                              productId: String(pl.productId),
                              plannedOutput: String(pl.plannedQuantity),
                              notes: pl.notes || prev.notes,
                            }))
                          }
                          className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all ${
                            active
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white dark:bg-dark-900 text-slate-700 dark:text-slate-200 border-indigo-200 dark:border-indigo-800/50 hover:border-indigo-400'
                          }`}
                        >
                          {resolveLocalizedProductName({ productId: pl.productId, rawName: pl.productName, lang })} ({pl.plannedQuantity} {localizeUnit(pl.unit, lang)})
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                  {formatDual("Tayyor Mahsulot", "Готовый продукт", "Finished Product")} <span className="text-indigo-600 dark:text-indigo-400">*</span>
                </label>
                <select
                  className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none text-slate-900 dark:text-white text-sm"
                  value={prodForm.productId}
                  onChange={(e) => {
                    const nextPid = e.target.value
                    const matchedPlan = dailyPlans.find((pl: any) => String(pl.productId) === nextPid)
                    setProdForm((prev) => ({
                      ...prev,
                      productId: nextPid,
                      planId: matchedPlan ? matchedPlan.id : '',
                      plannedOutput: matchedPlan && !prev.plannedOutput ? String(matchedPlan.plannedQuantity) : prev.plannedOutput,
                    }))
                  }}
                >
                  <option value="">{l.select}</option>
                  {products.map((p: any) => (
                    <option key={p.id} value={p.id}>
                      {resolveLocalizedProductName({ productId: p.id, rawName: p.name, nameUz: p.nameUz, nameRu: p.nameRu, nameEn: p.nameEn, lang })} ({localizeUnit(p.unit, lang)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">{l.planQty} ({kgUnit}) <span className="text-indigo-600 dark:text-indigo-400">*</span></label>
                  <input 
                    type="number" 
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-4 py-2.5 text-lg font-black text-indigo-600 dark:text-indigo-400 focus:ring-2 focus:ring-indigo-500 outline-none text-center font-mono"
                    placeholder="0.0" min="0.1" step="0.1"
                    value={prodForm.plannedOutput}
                    onChange={e => setProdForm(prev => ({...prev, plannedOutput: e.target.value}))}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                    {formatDual("Taxminiy davomiylik", "Ориентировочная длительность", "Expected duration")}
                  </label>
                  <select
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 dark:text-white"
                    value={prodForm.durationMinutes}
                    onChange={(e) => setProdForm((prev) => ({ ...prev, durationMinutes: e.target.value }))}
                  >
                    <option value="">{formatDual("Smena oxirigacha", "До конца смены", "Until the end of the shift")}</option>
                    <option value="30">{formatDual("30 daqiqadan keyin", "Через 30 минут", "In 30 minutes")}</option>
                    <option value="60">{formatDual("1 soatdan keyin", "Через 1 час", "In 1 hour")}</option>
                    <option value="120">{formatDual("2 soatdan keyin", "Через 2 часа", "In 2 hours")}</option>
                    <option value="240">{formatDual("4 soatdan keyin", "Через 4 часа", "In 4 hours")}</option>
                  </select>
                </div>
              </div>

              {(() => {
                const activeRecipe = recipes.find((rc: any) => String(rc.outputProductId) === String(prodForm.productId) && rc.isApproved)
                const ratio = activeRecipe?.yieldPercent ? activeRecipe.yieldPercent / 100 : null
                const plan = Number(prodForm.plannedOutput)
                const suggested = ratio && plan > 0 ? Math.round((plan / ratio) * 10) / 10 : null
                return (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                      {formatDual(`Liniyaga berilgan xomashyo (${kgUnit})`, `Выдано сырья на линию (${kgUnit})`, `Raw material issued (${kgUnit})`)}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min="0.1"
                        step="0.1"
                        className="flex-1 bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-4 py-2.5 text-base font-bold text-slate-900 dark:text-white font-mono"
                        placeholder={suggested != null ? String(suggested) : kgUnit}
                        value={prodForm.rawIssuedKg}
                        onChange={(e) => setProdForm((prev) => ({ ...prev, rawIssuedKg: e.target.value }))}
                      />
                      {suggested != null && prodForm.rawIssuedKg !== String(suggested) && (
                        <button
                          type="button"
                          onClick={() => setProdForm((prev) => ({ ...prev, rawIssuedKg: String(suggested) }))}
                          className="px-3 rounded-xl border border-slate-300 dark:border-dark-700 text-xs font-bold text-slate-700 dark:text-slate-200"
                        >
                          {formatDual('Retsept bo‘yicha', 'По рецепту', 'From recipe')}: {suggested}
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {activeRecipe
                        ? formatDual(
                            `Retsept v${activeRecipe.version}: chiqish normasi ${activeRecipe.yieldPercent ?? '—'}%. Brak shu normaga nisbatan hisoblanadi.`,
                            `Рецепт v${activeRecipe.version}: норма выхода ${activeRecipe.yieldPercent ?? '—'}%. Брак считается от этой нормы.`,
                            `Recipe v${activeRecipe.version}: yield norm ${activeRecipe.yieldPercent ?? '—'}%. Defect is measured against it.`
                          )
                        : formatDual(
                            "Bu mahsulotga retsept yo'q: brak umumiy yo'qotish sifatida hisoblanadi (tabiiy chiqindini ajratib bo'lmaydi).",
                            'Рецепта нет: брак считается как все потери (естественные отходы не отделяются).',
                            'No recipe: the defect is the total loss (natural waste cannot be separated).'
                          )}
                    </p>
                  </div>
                )
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">{l.lineSelect}</label>
                  <select 
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs"
                    value={prodForm.lineName}
                    onChange={e => setProdForm(prev => ({...prev, lineName: e.target.value}))}
                  >
                    <option value="1-Liniya: Salat Yuvish & Kesish">1-Liniya: Salat Yuvish & Kesish</option>
                    <option value="2-Liniya: Sabzavotlarni Qayta Ishlash">2-Liniya: Sabzavotlarni Qayta Ishlash</option>
                    <option value="3-Liniya: Pasterizatsiya & Qadoqlash">3-Liniya: Pasterizatsiya & Qadoqlash</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">{l.supervisorInput}</label>
                  <input 
                    type="text" 
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs"
                    placeholder="Nazoratchi FIO"
                    value={prodForm.supervisorName}
                    onChange={e => setProdForm(prev => ({...prev, supervisorName: e.target.value}))}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">Ishchi identifikatsiyasi (PIN) <span className="text-indigo-600 dark:text-indigo-400">*</span></label>
                <input 
                  type="text" 
                  className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-4 py-2 text-slate-900 dark:text-white text-sm"
                  placeholder="PIN kod yoki ID karta raqami"
                  value={prodForm.workerPinCode}
                  onChange={e => setProdForm(prev => ({...prev, workerPinCode: e.target.value}))}
                  required
                />
              </div>

              {/* Reagents */}
              <div className="bg-slate-50 dark:bg-dark-800/50 p-4 rounded-xl border border-slate-200 dark:border-dark-700">
                <div className="flex justify-between items-center mb-3">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">Reagentlar (Xlor, Tuz va h.k.)</label>
                  <button type="button" onClick={() => setProdForm(p => ({...p, reagentUsages: [...p.reagentUsages, {reagentName: '', quantityUsed: '', unit: 'g'}]}))} className="text-indigo-600 dark:text-indigo-400 text-xs flex items-center gap-1 hover:text-indigo-800 dark:hover:text-indigo-300">
                    <Plus size={14} /> Qo'shish
                  </button>
                </div>
                <div className="space-y-2 max-h-32 overflow-y-auto custom-scrollbar pr-1">
                  {prodForm.reagentUsages.map((r, idx) => (
                    <div key={idx} className="flex gap-2 items-center">
                      <input type="text" placeholder="Reagent nomi" className="flex-1 bg-white dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-white" value={r.reagentName} onChange={e => { const newArr = [...prodForm.reagentUsages]; newArr[idx].reagentName = e.target.value; setProdForm(p => ({...p, reagentUsages: newArr})) }} />
                      <input type="number" placeholder="Miqdor" className="w-20 bg-white dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-white" value={r.quantityUsed} onChange={e => { const newArr = [...prodForm.reagentUsages]; newArr[idx].quantityUsed = e.target.value; setProdForm(p => ({...p, reagentUsages: newArr})) }} />
                      <select className="bg-white dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-white" value={r.unit} onChange={e => { const newArr = [...prodForm.reagentUsages]; newArr[idx].unit = e.target.value; setProdForm(p => ({...p, reagentUsages: newArr})) }}>
                        <option value="g">{formatUnit('g')}</option>
                        <option value="ml">{formatDual('ml', 'мл', 'ml')}</option>
                        <option value="kg">{kgUnit}</option>
                      </select>
                      <button type="button" onClick={() => setProdForm(p => ({...p, reagentUsages: p.reagentUsages.filter((_, i) => i !== idx)}))} className="text-red-500 hover:text-red-700 dark:hover:text-red-300 p-1"><X size={14} /></button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Temps */}
              <div className="bg-slate-50 dark:bg-dark-800/50 p-4 rounded-xl border border-slate-200 dark:border-dark-700">
                <div className="flex justify-between items-center mb-3">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">Jarayon Harorati</label>
                  <button type="button" onClick={() => setProdForm(p => ({...p, processTemps: [...p.processTemps, {processStep: '', temperatureC: ''}]}))} className="text-indigo-600 dark:text-indigo-400 text-xs flex items-center gap-1 hover:text-indigo-800 dark:hover:text-indigo-300">
                    <Plus size={14} /> Qo'shish
                  </button>
                </div>
                <div className="space-y-2 max-h-32 overflow-y-auto custom-scrollbar pr-1">
                  {prodForm.processTemps.map((t, idx) => (
                    <div key={idx} className="flex gap-2 items-center">
                      <input type="text" placeholder="Jarayon (Masalan: Yuvish)" className="flex-1 bg-white dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-white" value={t.processStep} onChange={e => { const newArr = [...prodForm.processTemps]; newArr[idx].processStep = e.target.value; setProdForm(p => ({...p, processTemps: newArr})) }} />
                      <input type="number" step="0.1" placeholder="°C" className="w-24 bg-white dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-white" value={t.temperatureC} onChange={e => { const newArr = [...prodForm.processTemps]; newArr[idx].temperatureC = e.target.value; setProdForm(p => ({...p, processTemps: newArr})) }} />
                      <button type="button" onClick={() => setProdForm(p => ({...p, processTemps: p.processTemps.filter((_, i) => i !== idx)}))} className="text-red-500 hover:text-red-700 dark:hover:text-red-300 p-1"><X size={14} /></button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 dark:bg-dark-800/50 flex justify-end gap-3 border-t border-slate-200 dark:border-dark-800">
              <button onClick={() => setShowProdModal(false)} className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-dark-700">{l.cancel}</button>
              <button onClick={handleProduce} disabled={saving} className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 shadow-lg shadow-indigo-500/30 flex items-center gap-2 transition-all">
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} fill="currentColor" />} {l.start}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Process QC Log (Liniya Harorati) */}
      {!isDirector && showProcessModal && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/80 backdrop-blur-sm animate-enter"
          onClick={() => setShowProcessModal(false)}
        >
          <div 
            className="bg-white dark:bg-dark-900 rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 dark:border-dark-700 flex flex-col max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-6 py-5 border-b border-slate-200 dark:border-dark-800 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Thermometer className="text-indigo-600 dark:text-indigo-400" size={20} /> Sex Texnologik Parametrlarini Kiritish
              </h2>
              <button onClick={() => setShowProcessModal(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveProcessQC} className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Sana</label>
                  <input 
                    type="date"
                    value={processForm.date}
                    onChange={e => setProcessForm({...processForm, date: e.target.value})}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Vaqt</label>
                  <input 
                    type="text"
                    placeholder="HH:mm"
                    value={processForm.time}
                    onChange={e => setProcessForm({...processForm, time: e.target.value})}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Toza Zona Harorati (°C)</label>
                  <input 
                    type="number" step="0.1"
                    value={processForm.cleanZoneTemp}
                    onChange={e => setProcessForm({...processForm, cleanZoneTemp: e.target.value})}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Nopok Zona Harorati (°C)</label>
                  <input 
                    type="number" step="0.1"
                    value={processForm.dirtyZoneTemp}
                    onChange={e => setProcessForm({...processForm, dirtyZoneTemp: e.target.value})}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">P/F Айсберг № Partiya</label>
                  <input 
                    type="text"
                    placeholder="Masalan: B-202"
                    value={processForm.pfIcebergBatch}
                    onChange={e => setProcessForm({...processForm, pfIcebergBatch: e.target.value})}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">GP Айсберг Harorati (°C)</label>
                  <input 
                    type="number" step="0.1"
                    value={processForm.gpIcebergTemp}
                    onChange={e => setProcessForm({...processForm, gpIcebergTemp: e.target.value})}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-mono font-bold"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-dark-800">
                <button type="button" onClick={() => setShowProcessModal(false)} className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 hover:bg-slate-200 dark:bg-dark-800 dark:hover:bg-dark-700">
                  Bekor qilish
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 flex items-center gap-2">
                  {saving && <Loader2 size={14} className="animate-spin" />} Saqlash
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: New BOM */}
      {!isDirector && showBomModal && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/80 backdrop-blur-sm animate-enter"
          onClick={() => setShowBomModal(false)}
        >
          <div 
            className="bg-white dark:bg-dark-900 rounded-[2rem] w-full max-w-2xl shadow-2xl border border-slate-200 dark:border-dark-700 flex flex-col max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-6 py-6 border-b border-slate-200 dark:border-dark-800 flex items-center justify-between bg-slate-50 dark:bg-dark-900/50">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Settings2 className="text-indigo-600 dark:text-indigo-400" /> {l.modalBOMTitle}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{l.modalBOMSub}</p>
              </div>
              <button onClick={() => setShowBomModal(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"><X size={20} /></button>
            </div>
            
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-6 custom-scrollbar">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">{l.outProduct}</label>
                  <select 
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none text-slate-900 dark:text-white"
                    value={bomForm.outputProductId}
                    onChange={e => setBomForm(prev => ({...prev, outputProductId: e.target.value}))}
                  >
                    <option value="">{l.select}</option>
                    {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">{l.yield}</label>
                  <input 
                    type="number" 
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none text-slate-900 dark:text-white"
                    placeholder="1" min="0.1" step="0.1"
                    value={bomForm.baseYieldQty}
                    onChange={e => setBomForm(prev => ({...prev, baseYieldQty: e.target.value}))}
                  />
                </div>
              </div>

              {(() => {
                const totalRaw = bomForm.ingredients.reduce((sum, i) => sum + (Number(i.requiredQty) || 0), 0)
                const out = Number(bomForm.baseYieldQty)
                if (!(totalRaw > 0 && out > 0)) return null
                const pct = Math.round((out / totalRaw) * 1000) / 10
                return (
                  <p className={`text-sm font-semibold ${pct > 100 ? 'text-rose-600' : 'text-slate-700 dark:text-slate-300'}`}>
                    {formatDual('Chiqish normasi', 'Норма выхода', 'Yield norm')}: {out} {kgUnit} / {Math.round(totalRaw * 100) / 100} {kgUnit} = {pct}%
                    {pct > 100 && ' — ' + formatDual("chiqim xomashyodan ko'p bo'lishi mumkin emas", 'выход больше сырья', 'output exceeds raw')}
                  </p>
                )
              })()}

              <div className="h-px w-full bg-slate-200 dark:bg-dark-800" />
              
              <div>
                <div className="flex flex-wrap gap-2 items-center justify-between mb-4">
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300">{l.reqMaterials}</label>
                  <button 
                    onClick={addMatRow} 
                    className="flex items-center gap-1.5 text-sm bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 px-3 py-1.5 rounded-lg font-semibold transition-colors border border-indigo-200 dark:border-indigo-500/20"
                  >
                    <Plus size={16} /> {l.addMat}
                  </button>
                </div>
                
                <div className="space-y-3">
                  {bomForm.ingredients.map((ing, idx) => (
                    <div key={idx} className="flex flex-wrap sm:flex-nowrap gap-3 items-center bg-slate-50 dark:bg-dark-800 p-3 rounded-2xl border border-slate-200 dark:border-dark-700">
                      <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-dark-700 flex items-center justify-center text-xs font-bold text-slate-600 dark:text-slate-400">{idx + 1}</div>
                      <select 
                        className="flex-1 bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-700 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none text-slate-900 dark:text-white"
                        value={ing.inputProductId}
                        onChange={e => updateMat(idx, 'inputProductId', e.target.value)}
                      >
                        <option value="">{l.select}</option>
                        {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                      <input 
                        type="number" 
                        className="w-28 bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-700 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none text-slate-900 dark:text-white text-center font-bold"
                        placeholder="0.0" step="0.01"
                        value={ing.requiredQty}
                        onChange={e => updateMat(idx, 'requiredQty', e.target.value)}
                      />
                      <button 
                        onClick={() => removeMat(idx)} 
                        className="w-10 h-10 flex items-center justify-center text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-xl transition-colors"
                      >
                        <X size={18} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-4 sm:px-6 py-5 border-t border-slate-200 dark:border-dark-800 flex justify-end gap-3 bg-slate-50 dark:bg-dark-900/50">
              <button onClick={() => setShowBomModal(false)} className="px-6 py-2.5 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-dark-800 transition-colors">{l.cancel}</button>
              <button onClick={handleSaveBOM} disabled={saving} className="px-6 py-2.5 rounded-xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-500 shadow-lg shadow-indigo-500/30 transition-all flex items-center gap-2">
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {l.save}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
