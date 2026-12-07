'use client'

import React, { useState, useEffect } from 'react'
import {
  ClipboardCheck,
  Plus,
  Calendar,
  Layers,
  Edit2,
  Trash2,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Thermometer,
  Boxes,
  ShieldCheck,
  FlaskConical,
  Ruler,
  UtensilsCrossed,
  Truck,
  X,
  Loader2,
  Sparkles,
  ChevronRight,
  AlertOctagon,
  Languages,
  Activity,
  Check,
  Info,
  SlidersHorizontal,
  ArrowUpDown,
  PlusCircle,
  BookOpen,
  XCircle,
  ShieldAlert
} from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import QCInspectorGuideModal from '@/components/inspector/QCInspectorGuideModal'
import {
  validateProductName,
  validatePackageWeight,
  STANDARD_QC_PRODUCTS,
} from '@/lib/qcValidation'

const DICT = {
  uz: {
    hubTitle: 'Sifat Nazoratchisi & Laboratoriya Hubi',
    hubSub: 'FSSC 22000, KKT-1 Dezinfeksiya, Kalibrovka, Degustatsiya va Kirish Xomashyosi bo\'yicha 7 ta to\'liq elektron jurnallar',
    fsscBadge: 'FSSC 22000 & HACCP',
    all7Sheets: '7 ta Jurnal',
    excelBtn: 'Excel (7 Varaq)',
    addBtn: 'Yangi Yozuv',
    addRecordBtn: "Ma'lumot qo'shish",
    addFirstRecord: "+ Birinchi yozuvni qo'shish",
    searchPlaceholder: 'Partiya, mahsulot yoki mas\'ul bo\'yicha qidiruv...',
    allDates: 'Barcha sanalar',
    journalsMenuTitle: 'Nazoratchi Jurnallari',
    totalEntries: 'Jami yozuvlar',

    tabFssc: "1. Qadoqlash & Og'irlik Nazorati (FSSC 22000)",
    tabFsscDesc: 'Har 5-paket vazni (±10g), quti/paket soni, MAP gaz & metall detektor',
    tabDez: '2. Dezinfeksiya Eritmasi & Yuvish (KKT-1)',
    tabDezDesc: 'Yuvish vannalari xlor (50-100 ppm), pH va suv harorati',
    tabCal: '3. Saralash, Kalibrovka & Kesim (ОПШУ-2)',
    tabCalDesc: 'Mahsulot diametri (Ø mm), harorat (0..+5°C) va chiqindi %',
    tabDeg: '4. Degustatsiya & Organoleptika',
    tabDegDesc: 'Aysberg va Koul Slou: rang, hid, qarsillash, begona ta\'m yo\'qligi',
    tabProc: '5. Sex & Mahsulotlar Harorati',
    tabProcDesc: 'Toza/Iflos zona, GP va P/F partiyalari harorati',
    tabRcv: '6. Xomashyo Birlamchi Kirish Qabuli',
    tabRcvDesc: 'Yuk mashinasi harorati, transport tozaligi va birlamchi fizik ko\'rik',

    emptyMsg: 'Ushbu jurnalda hozircha yozuvlar mavjud emas',
    timeLine: 'Vaqt / Liniya',
    productBatch: 'Mahsulot & Partiya',
    nomFact: 'Nominal / Fakt',
    deviation: 'Og\'ish (±10g)',
    seal: 'Germetiklik',
    metal: 'Metall Detektor',
    label: 'Etiketka',
    status: 'Holat',
    responsible: 'Mas\'ul (Nazoratchi)',
    actions: 'Amallar',
    passed: 'O\'tdi / OK',
    failed: 'Nuqson',
    standard: 'Me\'yorda',
    violation: 'Buzilish',
    approved: 'Ruxsat berildi',
    warning: 'Ogohlantirish',
    rejected: 'Rad etildi',
    save: 'Saqlash',
    cancel: 'Bekor qilish',
    deleteConfirm: 'Ushbu yozuvni o\'chirishni tasdiqlaysizmi?',
    timeVat: 'Vaqt / Vanna',
    solType: 'Eritma Turi',
    concPpm: 'Konsentratsiya (ppm)',
    phLevel: 'pH Darajasi',
    waterTemp: 'Suv Harorati (°C)',
    corrAction: 'Tuzatish Chorasi',
    dimMm: 'Diametr (Ø mm)',
    tempSample: 'Harorat (0...+5°C)',
    blade: 'Pichoq O\'tkirligi',
    wastePct: 'Chiqindi %',
    color: 'Rangi',
    smell: 'Hidi',
    crunch: 'Qarsillashi',
    taste: 'Ta\'mi',
    foreignFlavor: 'Begona Ta\'m',
    score: 'Baho',
    conclusion: 'Xulosa',
    cleanZone: 'Toza Zona (°C)',
    dirtyZone: 'Iflos Zona (°C)',
    pfBatches: 'P/F Partiya Raqamlari',
    gpTemps: 'GP Haroratlari',
    docNo: 'Hujjat №',
    supplier: 'Ta\'minotchi',
    qtyKg: 'Miqdor (kg)',
    vehClean: 'Transport Sanitariyasi',
    cargoTemp: 'Yuk Harorati',
    labCert: 'Lab Sertifikat',
    organoleptic: 'Organoleptika',
    accepted: 'Qabul qilindi'
  },
  ru: {
    hubTitle: 'Центр Контроля Качества & Лаборатория (QA/QC)',
    hubSub: 'Единый цифровой комплекс из 7 журналов: FSSC 22000, ККТ-1 Дезраствор, Калибровка, Дегустация и Приемка сырья',
    fsscBadge: 'FSSC 22000 & HACCP',
    all7Sheets: '7 Журналов',
    excelBtn: 'Excel (7 Листов)',
    addBtn: 'Новая Запись',
    addRecordBtn: 'Добавить запись',
    addFirstRecord: '+ Добавить первую запись',
    searchPlaceholder: 'Поиск по партии, продукту или ответственному...',
    allDates: 'Все даты',
    journalsMenuTitle: 'Журналы Контролера',
    totalEntries: 'Всего записей',

    tabFssc: '1. Контроль Упаковки и Веса (FSSC 22000)',
    tabFsscDesc: 'Вес (±10г), герметичность, МГС, металлодетектор, ящики/пакеты',
    tabDez: '2. Дезраствор и Промывка (ККТ-1)',
    tabDezDesc: 'Хлор в ваннах (50-100 ppm), pH, темп-ра воды (+2..+6°C)',
    tabCal: '3. Калибровка, Сортировка и Срез (ОПШУ-2)',
    tabCalDesc: 'Диаметр (Ø мм), темп-ра (0..+5°C), отходы %',
    tabDeg: '4. Дегустация и Органолептика',
    tabDegDesc: 'Айсберг и Коул-слоу: цвет, запах, хруст, вкус',
    tabProc: '5. Температура Цеха и Полуфабрикатов',
    tabProcDesc: 'Чистая/Грязная зона, ГП и П/Ф партии',
    tabRcv: '6. Первичная Приемка Сырья',
    tabRcvDesc: 'Первичный осмотр, темп-ра авто, кол-во ящиков',

    emptyMsg: 'В этом журнале пока нет записей',
    timeLine: 'Время / Линия',
    productBatch: 'Продукт & Партия',
    nomFact: 'Номинал / Факт',
    deviation: 'Откл. (±10г)',
    seal: 'Герметичность',
    metal: 'Металлодетектор',
    label: 'Этикетка',
    status: 'Статус',
    responsible: 'Ответственный (Контролер)',
    actions: 'Действия',
    passed: 'Пройдено / OK',
    failed: 'Брак',
    standard: 'В норме',
    violation: 'Нарушение',
    approved: 'Разрешено',
    warning: 'Предупреждение',
    rejected: 'Отклонено',
    save: 'Сохранить',
    cancel: 'Отмена',
    deleteConfirm: 'Вы уверены, что хотите удалить эту запись?',
    timeVat: 'Время / Ванна',
    solType: 'Тип раствора',
    concPpm: 'Концентрация (ppm)',
    phLevel: 'Уровень pH',
    waterTemp: 'Темп-ра воды (°C)',
    corrAction: 'Корр. действие',
    dimMm: 'Диаметр (Ø мм)',
    tempSample: 'Темп-ра (0...+5°C)',
    blade: 'Острота ножей',
    wastePct: 'Отходы %',
    color: 'Цвет',
    smell: 'Запах',
    crunch: 'Хруст',
    taste: 'Вкус',
    foreignFlavor: 'Посторонний привкус',
    score: 'Оценка',
    conclusion: 'Заключение',
    cleanZone: 'Чистая зона (°C)',
    dirtyZone: 'Грязная зона (°C)',
    pfBatches: 'Номера партий П/Ф',
    gpTemps: 'Темп-ры ГП',
    docNo: 'Документ №',
    supplier: 'Поставщик',
    qtyKg: 'Кол-во (кг)',
    vehClean: 'Санитария авто',
    cargoTemp: 'Темп-ра груза',
    labCert: 'Лаб. сертификат',
    organoleptic: 'Органолептика',
    accepted: 'Принято'
  },
  en: {
    hubTitle: 'Quality Control Center & Laboratory (QA/QC)',
    hubSub: 'Comprehensive 7-journal digital complex: FSSC 22000, CCP-1 Disinfection, Calibration, Degustation & Intake',
    fsscBadge: 'FSSC 22000 & HACCP',
    all7Sheets: '7 Journals',
    excelBtn: 'Excel (7 Sheets)',
    addBtn: 'New Record',
    addRecordBtn: 'Add Record',
    addFirstRecord: '+ Add First Record',
    searchPlaceholder: 'Search by batch, product, or inspector...',
    allDates: 'All dates',
    journalsMenuTitle: 'QC Inspection Journals',
    totalEntries: 'Total records',

    tabFssc: '1. FSSC_22000_QC_Checklist.xlsx',
    tabFsscDesc: 'Weight (±10g), Seal, MAP, Metal detector, Boxes/Packages',
    tabDez: '2. Чек_лист_дезраствора.xlsx (CCP-1)',
    tabDezDesc: 'Vat Chlorine (50-100 ppm), pH, Water temp (+2..+6°C)',
    tabCal: '3. Чек_лист_калибровки.xlsx (OPSHU-2)',
    tabCalDesc: 'Cut Diameter (Ø mm), Sample temp (0..+5°C), Waste %',
    tabDeg: '4. ЧЕК_ЛИСТ_дегустации.xls',
    tabDegDesc: 'Iceberg & Coleslaw: color, aroma, crunch, taste',
    tabProc: '5. chek list harorat.xlsx (Monitoring)',
    tabProcDesc: 'Clean/Dirty zones, FG & Semi-finished batch temps',
    tabRcv: '6. ЖУРНАЛ_ПРИЕМКИ_ВХОДНОГО_СЫРЬЯ_2026.xlsx',
    tabRcvDesc: 'Primary physical intake, Vehicle temp & box count',

    emptyMsg: 'No records found in this journal yet',
    timeLine: 'Time / Line',
    productBatch: 'Product & Batch',
    nomFact: 'Nominal / Actual',
    deviation: 'Dev. (±10g)',
    seal: 'Seal Integrity',
    metal: 'Metal Detector',
    label: 'Label',
    status: 'Status',
    responsible: 'Inspector',
    actions: 'Actions',
    passed: 'Passed / OK',
    failed: 'Defect',
    standard: 'Compliant',
    violation: 'Deviation',
    approved: 'Approved',
    warning: 'Warning',
    rejected: 'Rejected',
    save: 'Save Record',
    cancel: 'Cancel',
    deleteConfirm: 'Are you sure you want to delete this record?',
    timeVat: 'Time / Vat',
    solType: 'Solution Type',
    concPpm: 'Concentration (ppm)',
    phLevel: 'pH Level',
    waterTemp: 'Water Temp (°C)',
    corrAction: 'Corrective Action',
    dimMm: 'Diameter (Ø mm)',
    tempSample: 'Product Temp (0...+5°C)',
    blade: 'Blade Sharpness',
    wastePct: 'Waste %',
    color: 'Color',
    smell: 'Odor / Smell',
    crunch: 'Texture / Crunch',
    taste: 'Taste',
    foreignFlavor: 'Foreign Flavor',
    score: 'Score',
    conclusion: 'Conclusion',
    cleanZone: 'Clean Zone (°C)',
    dirtyZone: 'Dirty Zone (°C)',
    pfBatches: 'Semi-Finished Batches',
    gpTemps: 'Finished Goods Temp',
    docNo: 'Doc #',
    supplier: 'Supplier',
    qtyKg: 'Quantity (kg)',
    vehClean: 'Vehicle Sanitation',
    cargoTemp: 'Cargo Temp',
    labCert: 'Lab Certificate',
    organoleptic: 'Sensory Score',
    accepted: 'Accepted'
  }
}

function getDualDict(lang: string) {
  const uz = DICT.uz
  const ru = DICT.ru
  const en = DICT.en

  if (lang === 'uz') return uz
  if (lang === 'ru') return ru
  if (lang === 'en') return en

  let lang1 = uz
  let lang2 = ru

  if (lang === 'uz_en') {
    lang1 = uz
    lang2 = en
  } else if (lang === 'ru_en') {
    lang1 = ru
    lang2 = en
  }

  const combined: Record<string, string> = {}
  for (const key of Object.keys(lang1)) {
    const v1 = (lang1 as any)[key] || ''
    const v2 = (lang2 as any)[key] || ''
    if (v1 && v2 && v1.toLowerCase().trim() !== v2.toLowerCase().trim()) {
      combined[key] = `${v1} / ${v2}`
    } else {
      combined[key] = v1 || v2
    }
  }
  return combined as typeof DICT.uz
}

export default function ShopQCContent({ userRole = 'OPERATOR', userName = '', isArchive = false }: { userRole?: string, userName?: string, isArchive?: boolean }) {
  const { lang, formatUnit } = useLanguage()
  const kgUnit = formatUnit('kg')
  const d = getDualDict(lang)

  const renderArchiveInfo = (createdAt: string, responsible: string) => {
    if (!createdAt) return null;
    const date = new Date(createdAt);
    const hour = date.getHours();
    const shift = (hour >= 8 && hour < 20) ? '1-Smena' : '2-Smena';
    return (
      <div className="text-right flex flex-col items-end">
        <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-900/30 px-1.5 py-0.5 rounded">{shift}</span>
        <span className="text-[10px] text-slate-700 dark:text-slate-300 font-medium mt-0.5">{responsible}</span>
        <span className="text-[10px] text-slate-500 font-mono mt-0.5">{date.toLocaleDateString('uz-UZ')} {date.toLocaleTimeString('uz-UZ', {hour:'2-digit', minute:'2-digit'})}</span>
      </div>
    );
  };

  // Active Tab: fssc | disinfection | calibration | degustation | temperature | receiving
  const [activeTab, setActiveTab] = useState<'fssc' | 'disinfection' | 'calibration' | 'degustation' | 'temperature' | 'receiving'>('fssc')

  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterDate, setFilterDate] = useState('')

  // Data states
  const [fsscLogs, setFsscLogs] = useState<any[]>([])
  const [disinfectionLogs, setDisinfectionLogs] = useState<any[]>([])
  const [calibrationLogs, setCalibrationLogs] = useState<any[]>([])
  const [degustationLogs, setDegustationLogs] = useState<any[]>([])
  const [temperatureLogs, setTemperatureLogs] = useState<any[]>([])
  const [receivingLogs, setReceivingLogs] = useState<any[]>([])

  // Modal State
  const [modalType, setModalType] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [viewingRecord, setViewingRecord] = useState<any | null>(null)
  const [showGuideModal, setShowGuideModal] = useState(false)
  const [guideInitialTab, setGuideInitialTab] = useState<'units' | 'products' | 'standards' | 'calc'>('units')

  // Forms
  const [fsscForm, setFsscForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    time: new Date().toTimeString().slice(0, 5),
    lineName: '',
    productName: '',
    batchNumber: '',
    nominalWeight: '',
    actualWeight: '',
    packageCheckNo: '',
    sealIntegrityOk: true,
    metalDetectorOk: true,
    labelCorrectOk: true,
    gasMixLevel: '',
    correctiveAction: '',
    responsible: userName || ''
  })

  const [dezForm, setDezForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    time: new Date().toTimeString().slice(0, 5),
    vannaNumber: '',
    solutionType: '',
    concentrationPpm: '',
    phLevel: '',
    waterTemp: '',
    correctiveAction: '',
    responsible: userName || ''
  })

  const [calForm, setCalForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    time: new Date().toTimeString().slice(0, 5),
    productName: '',
    batchNumber: '',
    diameterMm: '',
    sampleTemp: '',
    bladeSharpness: '',
    wastePercent: '',
    correctiveAction: '',
    responsible: userName || ''
  })

  const [degForm, setDegForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    time: new Date().toTimeString().slice(0, 5),
    productType: '',
    batchNumber: '',
    colorOk: true,
    smellOk: true,
    crunchOk: true,
    tasteOk: true,
    foreignFlavorOk: true,
    overallScore: '5',
    conclusion: '',
    correctiveAction: '',
    responsible: userName || ''
  })

  const [procForm, setProcForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    time: new Date().toTimeString().slice(0, 5),
    cleanZoneTemp: '',
    dirtyZoneTemp: '',
    pfColeCarrotBatch: '',
    pfColeCabbageBatch: '',
    pfIcebergBatch: '',
    pfOnionBatch: '',
    pfTomatoBatch: '',
    gpColeTemp: '',
    gpIcebergTemp: '',
    gpTomatoTemp: '',
    gpOnionTemp: '',
    correctiveAction: '',
    responsible: userName || ''
  })

  // Dynamic Product Types for Degustation & FSSC (Local Storage + DB)
  const [productTypes, setProductTypes] = useState<string[]>(['Айсберг', 'Коулслоу', 'Романо', 'Салат Микс', 'Томат', 'Бодринг', 'Пиёз'])
  
  const [dbProducts, setDbProducts] = useState<string[]>([])

  useEffect(() => {
    const saved = localStorage.getItem('qc_product_types')
    if (saved) {
      try { setProductTypes(JSON.parse(saved)) } catch {}
    }
  }, [])

  const saveProductTypes = (newTypes: string[]) => {
    setProductTypes(newTypes)
    localStorage.setItem('qc_product_types', JSON.stringify(newTypes))
  }
  
  // Kombinatsiya qilingan (DB + Local) mahsulotlar ro'yxati
  const combinedProductTypes = Array.from(new Set([...dbProducts, ...productTypes]))

  const [rcvForm, setRcvForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    time: new Date().toTimeString().slice(0, 5),
    supplierName: '',
    productName: '',
    batchNumber: '',
    quantityKg: '',
    vehicleNumber: '',
    vehicleCleanOk: true,
    cargoTemp: '',
    hasLabCertificate: true,
    organolepticScore: '5',
    status: 'ACCEPTED',
    rejectReason: '',
    responsible: userName || ''
  })

  // Real-time FSSC Validations (bo'sh bo'lganda xato chiqarmaydi)
  const fsscNameValidation = fsscForm.productName ? validateProductName(fsscForm.productName) : { isValid: true, error: null }
  const fsscWeightValidation = (fsscForm.nominalWeight && fsscForm.actualWeight)
    ? validatePackageWeight(fsscForm.nominalWeight, fsscForm.actualWeight)
    : { isValid: true, error: null, warning: false, helperText: null }
  const isFsscValid = Boolean(
    fsscForm.productName.trim() &&
    fsscNameValidation.isValid &&
    fsscForm.nominalWeight &&
    fsscForm.actualWeight &&
    fsscWeightValidation.isValid
  )

  const handleOpenAddModal = (type: string) => {
    setEditingId(null)
    const today = new Date().toISOString().slice(0, 10)
    const now = new Date().toTimeString().slice(0, 5)
    if (type === 'fssc') {
      setFsscForm({
        date: today,
        time: now,
        lineName: '',
        productName: '',
        batchNumber: '',
        nominalWeight: '',
        actualWeight: '',
        packageCheckNo: '',
        sealIntegrityOk: true,
        metalDetectorOk: true,
        labelCorrectOk: true,
        gasMixLevel: '',
        correctiveAction: '',
        responsible: userName || ''
      })
    } else if (type === 'disinfection') {
      setDezForm({
        date: today,
        time: now,
        vannaNumber: '',
        solutionType: '',
        concentrationPpm: '',
        phLevel: '',
        waterTemp: '',
        correctiveAction: '',
        responsible: userName || ''
      })
    } else if (type === 'calibration') {
      setCalForm({
        date: today,
        time: now,
        productName: '',
        batchNumber: '',
        diameterMm: '',
        sampleTemp: '',
        bladeSharpness: '',
        wastePercent: '',
        correctiveAction: '',
        responsible: userName || ''
      })
    } else if (type === 'degustation') {
      setDegForm({
        date: today,
        time: now,
        productType: '',
        batchNumber: '',
        colorOk: true,
        smellOk: true,
        crunchOk: true,
        tasteOk: true,
        foreignFlavorOk: true,
        overallScore: '5',
        conclusion: '',
        correctiveAction: '',
        responsible: userName || ''
      })
    } else if (type === 'temperature') {
      setProcForm({
        date: today,
        time: now,
        cleanZoneTemp: '',
        dirtyZoneTemp: '',
        pfColeCarrotBatch: '',
        pfColeCabbageBatch: '',
        pfIcebergBatch: '',
        pfOnionBatch: '',
        pfTomatoBatch: '',
        gpColeTemp: '',
        gpIcebergTemp: '',
        gpTomatoTemp: '',
        gpOnionTemp: '',
        correctiveAction: '',
        responsible: userName || ''
      })
    } else if (type === 'receiving') {
      setRcvForm({
        date: today,
        time: now,
        supplierName: '',
        productName: '',
        batchNumber: '',
        quantityKg: '',
        vehicleNumber: '',
        vehicleCleanOk: true,
        cargoTemp: '',
        hasLabCertificate: true,
        organolepticScore: '5',
        status: 'ACCEPTED',
        rejectReason: '',
        responsible: userName || ''
      })
    }
    setModalType(type)
  }

  useEffect(() => {
    fetchAllData()
  }, [filterDate])

  async function fetchAllData() {
    setLoading(true)
    try {
      const q = filterDate ? `?date=${filterDate}` : ''
      const [resFssc, resDez, resCal, resDeg, resProc, resRcv, resProducts] = await Promise.all([
        fetch(`/api/inspector/fssc-logs${q}`).then(r => r.json()).catch(() => []),
        fetch(`/api/inspector/disinfection-logs${q}`).then(r => r.json()).catch(() => []),
        fetch(`/api/inspector/calibration-logs${q}`).then(r => r.json()).catch(() => []),
        fetch(`/api/inspector/degustation-logs${q}`).then(r => r.json()).catch(() => []),
        fetch(`/api/inspector/process-logs${q}`).then(r => r.json()).catch(() => []),
        fetch(`/api/inspector/receiving-logs${q}`).then(r => r.json()).catch(() => []),
        fetch(`/api/products`).then(r => r.json()).catch(() => []),
      ])

      if (Array.isArray(resProducts)) {
        // "Jarayon uchun" yoki "KITCHEN" bo'lganlarni ham olish mumkin, hozir "FINISHED_GOOD" larni ajratamiz
        const pNames = resProducts.filter((p: any) => p.type === 'FINISHED_GOOD').map((p: any) => p.name);
        setDbProducts(pNames);
      }

      setFsscLogs(Array.isArray(resFssc) ? resFssc : [])
      setDisinfectionLogs(Array.isArray(resDez) ? resDez : [])
      setCalibrationLogs(Array.isArray(resCal) ? resCal : [])
      setDegustationLogs(Array.isArray(resDeg) ? resDeg : [])
      setTemperatureLogs(Array.isArray(resProc) ? resProc : [])
      setReceivingLogs(Array.isArray(resRcv) ? resRcv : [])
    } catch {
      toast.error('Xatolik')
    } finally {
      setLoading(false)
    }
  }

  async function handleDownloadExcel() {
    setExporting(true)
    try {
      const res = await fetch('/api/inspector/export-excel')
      if (!res.ok) throw new Error('Eksport xatosi')
      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `Q_Nazorat_7_Jadval_QC_Jurnallari_${new Date().toISOString().split('T')[0]}.xlsx`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
      toast.success(lang === 'ru' ? 'Все 7 листов Excel успешно скачаны!' : lang === 'en' ? 'All 7 QC sheets exported successfully!' : 'Barcha 7 ta sifat jurnallari Excel faylga yuklandi!')
    } catch {
      toast.error('Excel export error')
    } finally {
      setExporting(false)
    }
  }

  const handleEditRecord = (type: string, record: any) => {
    setEditingId(record.id)
    setModalType(type)
    if (type === 'fssc') setFsscForm({ ...record })
    if (type === 'disinfection') setDezForm({ ...record })
    if (type === 'calibration') setCalForm({ ...record })
    if (type === 'degustation') setDegForm({ ...record })
    if (type === 'temperature') setProcForm({ ...record })
    if (type === 'receiving') setRcvForm({ ...record })
  }

  const submitForm = async (endpoint: string, table: string, formState: any, successMsg: string) => {
    setSaving(true)
    try {
      const url = editingId ? '/api/inspector/update-log' : `/api/inspector/${endpoint}`
      const method = editingId ? 'PUT' : 'POST'
      
      const payload = { ...formState }
      delete payload.id
      delete payload.createdAt
      delete payload.updatedAt
      delete payload.inspector
      delete payload.batch
      delete payload.qcInspector
      delete payload.updatedBy

      const body = editingId ? JSON.stringify({ table, id: editingId, payload }) : JSON.stringify(payload)
      
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body })
      if (res.ok) {
        toast.success(successMsg)
        setModalType(null)
        setEditingId(null)
        fetchAllData()
      } else {
        const err = await res.json()
        toast.error(err.error || 'Error')
      }
    } catch {
      toast.error('Network Error')
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveFssc(e: React.FormEvent) {
    e.preventDefault();
    if (!fsscNameValidation.isValid) {
      toast.error(fsscNameValidation.error || "Mahsulot nomida xatolik bor!");
      return;
    }
    if (!fsscWeightValidation.isValid) {
      toast.error(fsscWeightValidation.error || "Vazn noto'g'ri kiritilgan!");
      return;
    }
    submitForm('fssc-logs', 'FsscQcLog', fsscForm, lang === 'ru' ? 'Запись FSSC 22000 сохранена' : 'FSSC 22000 qadoqlash nazorati saqlandi!');
  }
  async function handleSaveDez(e: React.FormEvent) {
    e.preventDefault(); submitForm('disinfection-logs', 'DisinfectionLog', dezForm, lang === 'ru' ? 'Запись ККТ-1 дезраствора сохранена' : 'KKT-1 Dezinfeksiya eritmasi qaydi saqlandi!');
  }
  async function handleSaveCal(e: React.FormEvent) {
    e.preventDefault(); submitForm('calibration-logs', 'CalibrationLog', calForm, lang === 'ru' ? 'Запись калибровки сохранена' : 'Kalibrovka va tozalash qaydi saqlandi!');
  }
  async function handleSaveDeg(e: React.FormEvent) {
    e.preventDefault(); submitForm('degustation-logs', 'DegustationLog', degForm, lang === 'ru' ? 'Запись дегустации сохранена' : 'Degustatsiya qaydi saqlandi!');
  }
  async function handleSaveProc(e: React.FormEvent) {
    e.preventDefault(); submitForm('process-logs', 'ProcessQCLog', procForm, lang === 'ru' ? 'Запись температуры цеха сохранена' : 'Sex harorati qaydi saqlandi!');
  }
  async function handleSaveRcv(e: React.FormEvent) {
    e.preventDefault(); submitForm('receiving-logs', 'ReceivingLog', rcvForm, lang === 'ru' ? 'Акт приемки сырья сохранен' : 'Xomashyoni qabul qilish akti saqlandi!');
  }


  
  // Filter helper
  const filterList = (list: any[], fields: string[]) => {
    if (!searchQuery) return list
    const q = searchQuery.toLowerCase()
    return list.filter(item => 
      fields.some(field => String(item[field] || '').toLowerCase().includes(q))
    )
  }

  const filteredFssc = filterList(fsscLogs, ['batchNumber', 'productName', 'responsible', 'lineName'])
  const filteredDez = filterList(disinfectionLogs, ['vannaNumber', 'solutionType', 'responsible', 'correctiveAction'])
  const filteredCal = filterList(calibrationLogs, ['batchNumber', 'productName', 'responsible'])
  const filteredDeg = filterList(degustationLogs, ['batchNumber', 'productType', 'responsible', 'conclusion'])
  const filteredProc = filterList(temperatureLogs, ['pfIcebergBatch', 'pfColeCarrotBatch', 'pfColeCabbageBatch', 'responsible'])
  const filteredRcv = filterList(receivingLogs, ['docNumber', 'supplierName', 'productName', 'batchNumber', 'responsible'])

  // Checklists sidebar definitions
  const checklistItems = [
    {
      id: 'fssc',
      icon: ClipboardCheck,
      title: d.tabFssc,
      desc: d.tabFsscDesc,
      count: fsscLogs.length,
      activeBg: 'bg-emerald-600 text-white',
      btnColor: 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/30'
    },
    {
      id: 'disinfection',
      icon: FlaskConical,
      title: d.tabDez,
      desc: d.tabDezDesc,
      count: disinfectionLogs.length,
      activeBg: 'bg-cyan-600 text-white',
      btnColor: 'bg-cyan-600 hover:bg-cyan-500 shadow-cyan-600/30'
    },
    {
      id: 'calibration',
      icon: Ruler,
      title: d.tabCal,
      desc: d.tabCalDesc,
      count: calibrationLogs.length,
      activeBg: 'bg-purple-600 text-white',
      btnColor: 'bg-purple-600 hover:bg-purple-500 shadow-purple-600/30'
    },
    {
      id: 'degustation',
      icon: UtensilsCrossed,
      title: d.tabDeg,
      desc: d.tabDegDesc,
      count: degustationLogs.length,
      activeBg: 'bg-pink-600 text-white',
      btnColor: 'bg-pink-600 hover:bg-pink-500 shadow-pink-600/30'
    },
    {
      id: 'temperature',
      icon: Thermometer,
      title: d.tabProc,
      desc: d.tabProcDesc,
      count: temperatureLogs.length,
      activeBg: 'bg-blue-600 text-white',
      btnColor: 'bg-blue-600 hover:bg-blue-500 shadow-blue-600/30'
    },
    {
      id: 'receiving',
      icon: Truck,
      title: d.tabRcv,
      desc: d.tabRcvDesc,
      count: receivingLogs.length,
      activeBg: 'bg-amber-600 text-white',
      btnColor: 'bg-amber-600 hover:bg-amber-500 shadow-amber-600/30'
    }
  ]

  const activeItem = checklistItems.find(item => item.id === activeTab) || checklistItems[0]

  const isInspector = userRole === 'INSPECTOR'

  return (
    <div className="flex flex-col min-h-full space-y-3 sm:space-y-5 animate-enter">
      
      {/* Top Header Card - Crisp Light & Dark Mode */}
      <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl md:rounded-3xl p-4 md:p-5 shadow-sm dark:shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
            isInspector 
              ? 'bg-blue-500/10 text-blue-500 dark:text-blue-400'
              : 'bg-emerald-500/10 text-emerald-500 dark:text-emerald-400'
          }`}>
            {isInspector ? <ClipboardCheck size={22} /> : <ShieldCheck size={22} />}
          </div>
          <div>
            <h1 className="text-base md:text-lg font-bold text-slate-900 dark:text-white">
              {isInspector
                ? (lang === 'uz_ru' ? 'Nazoratchi Jurnallari / Журналы Контролера' : lang === 'uz_en' ? 'Nazoratchi Jurnallari / Inspector Journals' : lang === 'ru_en' ? 'Журналы Контролера / Inspector Journals' : 'Nazoratchi Jurnallari')
                : (lang === 'uz_ru' ? 'Sifat Nazorati / Контроль Качества' : lang === 'uz_en' ? 'Sifat Nazorati / Quality Control' : lang === 'ru_en' ? 'Контроль Качества / Quality Control' : 'Sifat Nazorati')}
            </h1>
            <p className="text-[11px] text-slate-400 mt-0.5">
              FSSC 22000 • {isInspector ? 'Smena o\'lchovlari' : 'Audit va tasdiqlash'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto flex-wrap">
          <button 
            onClick={() => { setGuideInitialTab('units'); setShowGuideModal(true); }}
            className="flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95"
            title="Sifat nazorati va o'lchov birliklari bo'yicha to'liq qo'llanma"
          >
            <BookOpen size={14} className="text-emerald-600 dark:text-emerald-400" />
            <span>📘 {lang === 'ru' ? 'Инструкция для сотрудников' : 'Xodimlar uchun Qo\'llanma'}</span>
          </button>
          <button 
            onClick={handleDownloadExcel}
            disabled={exporting}
            className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-dark-800 dark:hover:bg-dark-700 dark:text-slate-300 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
          >
            {exporting ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
            <span>Excel</span>
          </button>
        </div>
      </div>

      {/* Main 1-Column Responsive Layout: Top Navigation + Bottom Table Area */}
      <div className="flex flex-col gap-5 items-start">
        
        {/* Top Column: Horizontal Checklist Navigation */}
        <div className="w-full bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-xl md:rounded-2xl px-2 py-2 shadow-sm dark:shadow-xl">
          <div className="flex overflow-x-auto gap-1 hide-scrollbar">
              {checklistItems.map((item) => {
                const Icon = item.icon
                const isActive = activeTab === item.id

                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id as any)}
                    className={`flex-shrink-0 text-left px-3 py-2 rounded-lg transition-all flex items-center gap-2 ${
                      isActive
                        ? `${item.activeBg} text-white shadow-md`
                        : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-dark-800 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon size={15} />
                    <span className="font-medium text-xs whitespace-nowrap">{item.title.split('.')[1]?.split('(')[0]?.trim() || item.title}</span>
                    <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                      isActive 
                        ? 'bg-white/20' 
                        : 'bg-slate-100 dark:bg-dark-700 text-slate-500 dark:text-slate-400'
                    }`}>
                      {item.count}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        
        {/* Bottom Area: Search, Filter, Dedicated Add Button and Table */}
        <div className="w-full space-y-4">
          
          {/* Compact Filters + Add Button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 px-3 py-2.5 rounded-xl shadow-sm dark:shadow-xl">
            <div className="flex items-center gap-2 flex-wrap flex-1">
              {/* Date Search */}
              <div className="flex items-center bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-lg px-2 py-1">
                <Calendar size={13} className="text-slate-400 mr-1.5" />
                <input 
                  type="text" 
                  placeholder="KK" 
                  maxLength={2}
                  className="w-6 text-center text-xs bg-transparent outline-none text-slate-700 dark:text-slate-200 placeholder:text-slate-300"
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '');
                    if(val.length === 2 && parseInt(val) > 0 && parseInt(val) <= 31) {
                      (e.target.nextElementSibling?.nextElementSibling as HTMLElement)?.focus();
                    }
                    e.target.value = val;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const btn = document.getElementById('search-date-btn');
                      if (btn) btn.click();
                    }
                  }}
                  id="search-day"
                />
                <span className="text-slate-300 text-xs">/</span>
                <input 
                  type="text" 
                  placeholder="OO" 
                  maxLength={2}
                  className="w-6 text-center text-xs bg-transparent outline-none text-slate-700 dark:text-slate-200 placeholder:text-slate-300"
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '');
                    if(val.length === 2 && parseInt(val) > 0 && parseInt(val) <= 12) {
                      (e.target.nextElementSibling?.nextElementSibling as HTMLElement)?.focus();
                    }
                    e.target.value = val;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const btn = document.getElementById('search-date-btn');
                      if (btn) btn.click();
                    }
                  }}
                  id="search-month"
                />
                <span className="text-slate-300 text-xs">/</span>
                <input 
                  type="text" 
                  placeholder="YYYY" 
                  maxLength={4}
                  className="w-9 text-center text-xs bg-transparent outline-none text-slate-700 dark:text-slate-200 placeholder:text-slate-300"
                  onChange={(e) => {
                    e.target.value = e.target.value.replace(/\D/g, '');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const btn = document.getElementById('search-date-btn');
                      if (btn) btn.click();
                    }
                  }}
                  id="search-year"
                />
                <button 
                  id="search-date-btn"
                  onClick={() => {
                    const d2 = (document.getElementById('search-day') as HTMLInputElement)?.value;
                    const m = (document.getElementById('search-month') as HTMLInputElement)?.value;
                    const y = (document.getElementById('search-year') as HTMLInputElement)?.value;
                    if(d2 && m && y) {
                      const formattedDate = `${y}-${m.padStart(2, '0')}-${d2.padStart(2, '0')}`;
                      setFilterDate(formattedDate);
                    } else if (!d2 && !m && !y) {
                      setFilterDate('');
                    }
                  }}
                  className="text-emerald-600 hover:text-emerald-500 p-0.5 ml-1 transition-colors"
                >
                  <Search size={13} />
                </button>
                {filterDate && (
                  <button 
                    onClick={() => {
                      setFilterDate('');
                      if(document.getElementById('search-day')) (document.getElementById('search-day') as HTMLInputElement).value = '';
                      if(document.getElementById('search-month')) (document.getElementById('search-month') as HTMLInputElement).value = '';
                      if(document.getElementById('search-year')) (document.getElementById('search-year') as HTMLInputElement).value = '';
                    }}
                    className="text-slate-400 hover:text-red-500 p-0.5 ml-0.5 transition-colors"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              {/* Live Search */}
              <div className="relative flex-1 min-w-[140px]">
                <Search size={13} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
                <input 
                  type="text"
                  placeholder="Qidirish..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-lg pl-7 pr-2 py-1.5 text-xs text-slate-900 dark:text-white outline-none focus:ring-1 focus:ring-emerald-500 placeholder:text-slate-400"
                />
              </div>
            </div>

            {/* Add Button */}
            <button 
              onClick={() => handleOpenAddModal(activeTab)}
              className={`flex items-center gap-1.5 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex-shrink-0 ${activeItem.btnColor}`}
            >
              <Plus size={14} />
              <span>Qo&apos;shish</span>
            </button>
          </div>

          {/* Data Tables Container */}
          <div className="relative">
            {loading ? (
              <div className="p-20 flex items-center justify-center bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl md:rounded-3xl shadow-sm dark:shadow-xl">
                <Loader2 size={36} className="animate-spin text-emerald-500" />
              </div>
            ) : activeTab === 'fssc' ? (
              <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl md:rounded-3xl overflow-hidden shadow-sm dark:shadow-xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-dark-800/50 border-b border-slate-200 dark:border-dark-750 text-slate-600 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                        <th className="p-3 pl-4">Sana</th>
                        <th className="p-3">Mahsulot</th>
                        <th className="p-3 text-center">Vazn (g)</th>
                        <th className="p-3 text-center">Og&apos;ish</th>
                        <th className="p-3 text-center">Tekshiruvlar</th>
                        <th className="p-3 text-center">Holat</th>
                        <th className="p-3">Mas&apos;ul</th>
                        <th className="p-3 text-right pr-4">{isArchive ? '' : ''}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-dark-750">
                      {filteredFssc.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="p-12 text-center text-slate-500 dark:text-slate-400">
                            <ClipboardCheck size={36} className="mx-auto text-slate-400 dark:text-slate-600 mb-2" />
                            <p className="font-bold text-xs text-slate-700 dark:text-slate-400 mb-3">{d.emptyMsg}</p>
                            {!isArchive && (
                              <button
                                onClick={() => handleOpenAddModal('fssc')}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-md active:scale-95"
                              >
                                <Plus size={14} />
                                {d.addFirstRecord}
                              </button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        filteredFssc.map(l => (
                          <tr key={l.id} className="hover:bg-slate-50/50 dark:hover:bg-dark-800/30 transition-colors">
                            <td className="p-3 pl-4">
                              <div className="font-semibold text-slate-900 dark:text-white text-xs">{l.date}</div>
                              <div className="text-[10px] text-slate-400">{l.time} • {l.lineName}</div>
                            </td>
                            <td className="p-3">
                              <div className="font-semibold text-slate-900 dark:text-white text-xs">{l.productName}</div>
                              <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">{l.batchNumber}</div>
                            </td>
                            <td className="p-3 text-center font-mono text-xs">
                              <span className="text-slate-400">{l.nominalWeight}</span> / <span className="font-bold text-slate-900 dark:text-white">{l.actualWeight}</span>
                            </td>
                            <td className="p-3 text-center">
                              <span className={`px-1.5 py-0.5 rounded text-[11px] font-bold font-mono ${
                                Math.abs(l.weightDeviation) <= 10 
                                  ? 'text-emerald-600 dark:text-emerald-400' 
                                  : 'text-red-600 dark:text-red-400'
                              }`}>
                                {l.weightDeviation > 0 ? `+${l.weightDeviation}` : l.weightDeviation}g
                              </span>
                            </td>
                            <td className="p-3 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <span title="Germetiklik" className={`w-5 h-5 rounded flex items-center justify-center text-[10px] ${l.sealIntegrityOk ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400' : 'bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400'}`}>
                                  {l.sealIntegrityOk ? '✓' : '✗'}
                                </span>
                                <span title="Metall detektor" className={`w-5 h-5 rounded flex items-center justify-center text-[10px] ${l.metalDetectorOk ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400' : 'bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400'}`}>
                                  {l.metalDetectorOk ? '✓' : '✗'}
                                </span>
                                <span title="Etiketka" className={`w-5 h-5 rounded flex items-center justify-center text-[10px] ${l.labelCorrectOk ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400' : 'bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400'}`}>
                                  {l.labelCorrectOk ? '✓' : '✗'}
                                </span>
                              </div>
                            </td>
                            <td className="p-3 text-center">
                              <span className={`w-2 h-2 inline-block rounded-full ${
                                l.status === 'APPROVED' 
                                  ? 'bg-emerald-500' 
                                  : 'bg-amber-500'
                              }`} />
                            </td>
                            <td className="p-3 text-xs text-slate-600 dark:text-slate-300">
                              <div>{l.responsible}</div>
                              {l.updatedBy && <div className="text-[10px] text-blue-500 font-mono mt-0.5">✍️ {l.updatedBy}</div>}
                            </td>
                            <td className="p-3 text-right pr-4">
                              {isArchive ? (
                                renderArchiveInfo(l.createdAt, l.responsible)
                              ) : (
                                <button onClick={() => handleEditRecord('fssc', l)} className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 p-1 transition-colors" title="Tahrirlash">
    <Edit2 size={14} />
  </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : activeTab === 'disinfection' ? (
              <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl md:rounded-3xl overflow-hidden shadow-sm dark:shadow-xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-dark-800/50 border-b border-slate-200 dark:border-dark-750 text-slate-600 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                        <th className="p-3 pl-4">Sana / Vanna</th>
                        <th className="p-3">Eritma</th>
                        <th className="p-3 text-center">PPM</th>
                        <th className="p-3 text-center">pH</th>
                        <th className="p-3 text-center">Suv °C</th>
                        <th className="p-3 text-center">Holat</th>
                        <th className="p-3">Tuzatish</th>
                        <th className="p-3">Mas&apos;ul</th>
                        <th className="p-3 text-right pr-4"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-dark-750">
                      {filteredDez.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="p-12 text-center text-slate-500 dark:text-slate-400">
                            <FlaskConical size={36} className="mx-auto text-slate-400 dark:text-slate-600 mb-2" />
                            <p className="font-bold text-xs text-slate-700 dark:text-slate-400 mb-3">{d.emptyMsg}</p>
                            {!isArchive && (
                              <button
                                onClick={() => handleOpenAddModal('disinfection')}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium transition-all"
                              >
                                <Plus size={14} />
                                {d.addFirstRecord}
                              </button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        filteredDez.map(l => (
                          <tr key={l.id} className="hover:bg-slate-50/50 dark:hover:bg-dark-800/30 transition-colors">
                            <td className="p-3 pl-4">
                              <div className="font-semibold text-slate-900 dark:text-white text-xs">{l.date}</div>
                              <div className="text-[10px] text-slate-400">{l.time} • {l.vannaNumber}</div>
                            </td>
                            <td className="p-3 text-xs text-slate-600 dark:text-slate-300">{l.solutionType}</td>
                            <td className="p-3 text-center">
                              <span className={`text-[11px] font-bold font-mono ${
                                l.concentrationPpm >= 50 && l.concentrationPpm <= 100 
                                  ? 'text-cyan-600 dark:text-cyan-400' 
                                  : 'text-red-600 dark:text-red-400'
                              }`}>
                                {l.concentrationPpm}
                              </span>
                            </td>
                            <td className="p-3 text-center font-mono text-xs text-slate-600 dark:text-slate-300">{l.phLevel || '—'}</td>
                            <td className="p-3 text-center font-mono text-xs text-emerald-600 dark:text-emerald-400">{l.waterTemp !== null ? `${l.waterTemp}°` : '—'}</td>
                            <td className="p-3 text-center">
                              <span className={`w-2 h-2 inline-block rounded-full ${l.isStandard ? 'bg-emerald-500' : 'bg-red-500'}`} />
                            </td>
                            <td className="p-3 text-[11px] text-slate-500 dark:text-slate-400 max-w-[120px] truncate">{l.correctiveAction || '—'}</td>
                            <td className="p-3 text-xs text-slate-600 dark:text-slate-300">
                              <div>{l.responsible}</div>
                              {l.updatedBy && <div className="text-[10px] text-blue-500 font-mono mt-0.5">✍️ {l.updatedBy}</div>}
                            </td>
                            <td className="p-3 text-right pr-4">
                              {isArchive ? (
                                renderArchiveInfo(l.createdAt, l.responsible)
                              ) : (
                                <button onClick={() => handleEditRecord('disinfection', l)} className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 p-1 transition-colors" title="Tahrirlash">
    <Edit2 size={14} />
  </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : activeTab === 'calibration' ? (
              <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl md:rounded-3xl overflow-hidden shadow-sm dark:shadow-xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-dark-800/50 border-b border-slate-200 dark:border-dark-750 text-slate-600 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                        <th className="p-3 pl-4">Sana</th>
                        <th className="p-3">Mahsulot</th>
                        <th className="p-3 text-center">Ø mm</th>
                        <th className="p-3 text-center">°C</th>
                        <th className="p-3 text-center">Pichoq</th>
                        <th className="p-3 text-center">Chiqindi %</th>
                        <th className="p-3 text-center">Holat</th>
                        <th className="p-3">Mas&apos;ul</th>
                        <th className="p-3 text-right pr-4"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-dark-750">
                      {filteredCal.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="p-12 text-center text-slate-500 dark:text-slate-400">
                            <Ruler size={36} className="mx-auto text-slate-400 dark:text-slate-600 mb-2" />
                            <p className="font-bold text-xs text-slate-700 dark:text-slate-400 mb-3">{d.emptyMsg}</p>
                            <button
                              onClick={() => handleOpenAddModal('calibration')}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-medium transition-all"
                            >
                              <Plus size={14} />
                              {d.addFirstRecord}
                            </button>
                          </td>
                        </tr>
                      ) : (
                        filteredCal.map(l => (
                          <tr key={l.id} className="hover:bg-slate-50/50 dark:hover:bg-dark-800/30 transition-colors">
                            <td className="p-3 pl-4">
                              <div className="font-semibold text-slate-900 dark:text-white text-xs">{l.date}</div>
                              <div className="text-[10px] text-slate-400">{l.time}</div>
                            </td>
                            <td className="p-3">
                              <div className="font-semibold text-slate-900 dark:text-white text-xs">{l.productName}</div>
                              <div className="text-[10px] font-mono text-purple-600 dark:text-purple-400">{l.batchNumber || '—'}</div>
                            </td>
                            <td className="p-3 text-center font-mono text-xs text-slate-700 dark:text-slate-200">
                              {l.diameterMm ? `${l.diameterMm}` : '—'}
                            </td>
                            <td className="p-3 text-center font-mono text-xs text-emerald-600 dark:text-emerald-400">
                              {l.sampleTemp !== null ? `${l.sampleTemp}°` : '—'}
                            </td>
                            <td className="p-3 text-center text-xs text-slate-600 dark:text-slate-300">{l.bladeSharpness || 'OK'}</td>
                            <td className="p-3 text-center font-mono text-xs text-amber-600 dark:text-amber-300">{l.wastePercent ? `${l.wastePercent}%` : '—'}</td>
                            <td className="p-3 text-center">
                              <span className={`w-2 h-2 inline-block rounded-full ${l.isStandard ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                            </td>
                            <td className="p-3 text-xs text-slate-600 dark:text-slate-300">
                              <div>{l.responsible}</div>
                              {l.updatedBy && <div className="text-[10px] text-blue-500 font-mono mt-0.5">✍️ {l.updatedBy}</div>}
                            </td>
                            <td className="p-3 text-right pr-4">
                              {isArchive ? (
                                renderArchiveInfo(l.createdAt, l.responsible)
                              ) : (
                                <button onClick={() => handleEditRecord('calibration', l)} className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 p-1 transition-colors" title="Tahrirlash">
    <Edit2 size={14} />
  </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : activeTab === 'degustation' ? (
              <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl md:rounded-3xl overflow-hidden shadow-sm dark:shadow-xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-dark-800/50 border-b border-slate-200 dark:border-dark-750 text-slate-600 dark:text-slate-400 text-xs font-black uppercase tracking-wider">
                        <th className="p-3.5">{d.timeLine}</th>
                        <th className="p-3.5">{d.productBatch}</th>
                        <th className="p-3.5 text-center">{d.color}</th>
                        <th className="p-3.5 text-center">{d.smell}</th>
                        <th className="p-3.5 text-center">{d.crunch}</th>
                        <th className="p-3.5 text-center">{d.taste}</th>
                        <th className="p-3.5 text-center">{d.foreignFlavor}</th>
                        <th className="p-3.5 text-center">{d.score}</th>
                        <th className="p-3.5">{d.conclusion}</th>
                        <th className="p-3.5">{d.responsible}</th>
                        <th className="p-3.5 text-center text-[10px]">RASM</th>
                        <th className="p-3.5 text-right">{isArchive ? 'Arxiv Ma\'lumoti' : d.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-dark-750">
                      {filteredDeg.length === 0 ? (
                        <tr>
                          <td colSpan={11} className="p-12 text-center text-slate-500 dark:text-slate-400">
                            <UtensilsCrossed size={36} className="mx-auto text-slate-400 dark:text-slate-600 mb-2" />
                            <p className="font-bold text-xs text-slate-700 dark:text-slate-400 mb-3">{d.emptyMsg}</p>
                            {!isArchive && (
                              <button
                                onClick={() => handleOpenAddModal('degustation')}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-bold transition-all shadow-md active:scale-95"
                              >
                                <Plus size={14} />
                                {d.addFirstRecord}
                              </button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        filteredDeg.map(l => (
                          <tr key={l.id} className="hover:bg-slate-50/80 dark:hover:bg-dark-800/30 transition-colors">
                            <td className="p-3.5">
                              <div className="font-bold text-slate-900 dark:text-white text-xs">{l.date} <span className="text-pink-600 dark:text-pink-400">{l.time}</span></div>
                            </td>
                            <td className="p-3.5">
                              <div className="font-bold text-slate-900 dark:text-white text-xs">{l.productType}</div>
                              <div className="text-[11px] font-mono font-bold text-pink-600 dark:text-pink-400">{l.batchNumber}</div>
                            </td>
                            <td className="p-3.5 text-center text-xs font-bold">{l.colorOk ? <span className="text-emerald-600 dark:text-emerald-400">OK</span> : <span className="text-red-600 dark:text-red-400">X</span>}</td>
                            <td className="p-3.5 text-center text-xs font-bold">{l.smellOk ? <span className="text-emerald-600 dark:text-emerald-400">OK</span> : <span className="text-red-600 dark:text-red-400">X</span>}</td>
                            <td className="p-3.5 text-center text-xs font-bold">{l.crunchOk ? <span className="text-emerald-600 dark:text-emerald-400">OK</span> : <span className="text-red-600 dark:text-red-400">X</span>}</td>
                            <td className="p-3.5 text-center text-xs font-bold">{l.tasteOk ? <span className="text-emerald-600 dark:text-emerald-400">OK</span> : <span className="text-red-600 dark:text-red-400">X</span>}</td>
                            <td className="p-3.5 text-center text-xs font-bold">{l.foreignFlavorOk ? <span className="text-emerald-600 dark:text-emerald-400">OK</span> : <span className="text-red-600 dark:text-red-400">X</span>}</td>
                            <td className="p-3.5 text-center font-bold text-xs text-amber-600 dark:text-yellow-400">⭐ {l.overallScore}/5</td>
                            <td className="p-3.5 text-xs text-emerald-700 dark:text-emerald-300 font-bold">{l.conclusion}</td>
                            <td className="p-3.5 text-xs text-slate-700 dark:text-slate-300 font-medium">
                              <div>{l.responsible}</div>
                              {l.updatedBy && <div className="text-[10px] text-blue-500 font-mono mt-0.5">✍️ {l.updatedBy}</div>}
                            </td>
                            <td className="p-3.5 text-center">
                              <div className="w-8 h-8 mx-auto bg-slate-200 dark:bg-dark-700 rounded flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 border border-slate-300 dark:border-dark-600 shadow-sm cursor-pointer hover:bg-slate-300 dark:hover:bg-dark-600 transition-colors" title="Rasm yo'q">
                                📷
                              </div>
                            </td>
                            <td className="p-3.5 text-right">
                              {isArchive ? (
                                renderArchiveInfo(l.createdAt, l.responsible)
                              ) : (
                                <button onClick={() => handleEditRecord('degustation', l)} className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 p-1 transition-colors" title="Tahrirlash">
    <Edit2 size={14} />
  </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : activeTab === 'temperature' ? (
              <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl md:rounded-3xl overflow-hidden shadow-sm dark:shadow-xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-dark-800/50 border-b border-slate-200 dark:border-dark-750 text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                        <th className="p-2 pl-3">Sana</th>
                        <th className="p-2 text-center text-emerald-600 dark:text-emerald-400">Toza</th>
                        <th className="p-2 text-center text-amber-600 dark:text-amber-400">Nopok</th>
                        <th className="p-2 text-center" colSpan={5}>PF (Yarim tayyor)</th>
                        <th className="p-2 text-center text-blue-600 dark:text-blue-400" colSpan={4}>GP (Tayyor)</th>
                        <th className="p-2">Tuzatish</th>
                        <th className="p-2">Mas&apos;ul</th>
                          <th className="p-2 pr-3 text-right"></th>
                      </tr>
                      <tr className="bg-slate-50/50 dark:bg-dark-800/30 border-b border-slate-200 dark:border-dark-750 text-[9px] text-slate-400 dark:text-slate-500 uppercase">
                        <th className="p-1 pl-3"></th>
                        <th className="p-1 text-center">°C</th>
                        <th className="p-1 text-center">°C</th>
                        <th className="p-1 text-center">Sabzi</th>
                        <th className="p-1 text-center">Karam</th>
                        <th className="p-1 text-center">Aysb</th>
                        <th className="p-1 text-center">Piyoz</th>
                        <th className="p-1 text-center">Pom</th>
                        <th className="p-1 text-center">K-S</th>
                        <th className="p-1 text-center">Aysb</th>
                        <th className="p-1 text-center">Pom</th>
                        <th className="p-1 text-center">Piyoz</th>
                        <th className="p-1"></th>
                        <th className="p-1"></th>
                          <th className="p-1 pr-3 text-right"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-dark-750 text-xs">
                      {filteredProc.length === 0 ? (
                        <tr>
                          <td colSpan={14} className="p-12 text-center text-slate-500 dark:text-slate-400">
                            <Thermometer size={36} className="mx-auto text-slate-400 dark:text-slate-600 mb-2" />
                            <p className="font-bold text-xs text-slate-700 dark:text-slate-400 mb-3">{d.emptyMsg}</p>
                            {!isArchive && (
                              <button
                                onClick={() => handleOpenAddModal('temperature')}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-all"
                              >
                                <Plus size={14} />
                                {d.addFirstRecord}
                              </button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        filteredProc.map(l => (
                          <tr key={l.id} className="hover:bg-slate-50/50 dark:hover:bg-dark-800/30 transition-colors">
                            <td className="p-2 pl-3">
                              <div className="font-semibold text-slate-900 dark:text-white text-[11px]">{l.date}</div>
                              <div className="text-[10px] text-slate-400">{l.time}</div>
                            </td>
                            <td className="p-2 text-center font-mono text-emerald-600 dark:text-emerald-400">
                              {l.cleanZoneTemp !== null ? `${l.cleanZoneTemp}°` : '—'}
                            </td>
                            <td className="p-2 text-center font-mono text-amber-600 dark:text-amber-400">
                              {l.dirtyZoneTemp !== null ? `${l.dirtyZoneTemp}°` : '—'}
                            </td>
                            <td className="p-2 text-center font-mono text-slate-500 dark:text-slate-400">{l.pfColeCarrotBatch || '—'}</td>
                            <td className="p-2 text-center font-mono text-slate-500 dark:text-slate-400">{l.pfColeCabbageBatch || '—'}</td>
                            <td className="p-2 text-center font-mono text-slate-500 dark:text-slate-400">{l.pfIcebergBatch || '—'}</td>
                            <td className="p-2 text-center font-mono text-slate-500 dark:text-slate-400">{l.pfOnionBatch || '—'}</td>
                            <td className="p-2 text-center font-mono text-slate-500 dark:text-slate-400">{l.pfTomatoBatch || '—'}</td>
                            <td className="p-2 text-center font-mono text-blue-600 dark:text-blue-400">{l.gpColeTemp !== null ? `${l.gpColeTemp}°` : '—'}</td>
                            <td className="p-2 text-center font-mono text-blue-600 dark:text-blue-400">{l.gpIcebergTemp !== null ? `${l.gpIcebergTemp}°` : '—'}</td>
                            <td className="p-2 text-center font-mono text-blue-600 dark:text-blue-400">{l.gpTomatoTemp !== null ? `${l.gpTomatoTemp}°` : '—'}</td>
                            <td className="p-2 text-center font-mono text-blue-600 dark:text-blue-400">{l.gpOnionTemp !== null ? `${l.gpOnionTemp}°` : '—'}</td>
                            <td className="p-2 text-[10px] text-slate-500 max-w-[100px] truncate">{l.correctiveAction || '—'}</td>
                            <td className="p-2 text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              <div>{l.responsible}</div>
                              {l.updatedBy && <div className="text-[10px] text-blue-500 font-mono mt-0.5">✍️ {l.updatedBy}</div>}
                            </td>
                              <td className="p-2 pr-3 text-right">
                                {isArchive ? (
                                  renderArchiveInfo(l.createdAt, l.responsible)
                                ) : (
                                  <button onClick={() => handleEditRecord('temperature', l)} className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 p-1 transition-colors" title="Tahrirlash">
                                    <Edit2 size={14} />
                                  </button>
                                )}
                              </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl md:rounded-3xl overflow-hidden shadow-sm dark:shadow-xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-dark-800/50 border-b border-slate-200 dark:border-dark-750 text-slate-600 dark:text-slate-400 text-xs font-black uppercase tracking-wider">
                        <th className="p-3.5">{d.docNo} / {d.timeLine}</th>
                        <th className="p-3.5">{d.supplier}</th>
                        <th className="p-3.5">{d.productBatch}</th>
                        <th className="p-3.5 text-center">{d.qtyKg}</th>
                        <th className="p-3.5 text-center">{d.vehClean}</th>
                        <th className="p-3.5 text-center">{d.cargoTemp}</th>
                        <th className="p-3.5 text-center">{d.labCert}</th>
                        <th className="p-3.5 text-center">{d.organoleptic}</th>
                        <th className="p-3.5 text-center">{d.status}</th>
                        <th className="p-3.5">{d.responsible}</th>
                        <th className="p-3.5 text-center text-[10px]">RASM</th>
                        <th className="p-3.5 text-right">{isArchive ? 'Arxiv Ma\'lumoti' : d.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-dark-750">
                      {filteredRcv.length === 0 ? (
                        <tr>
                          <td colSpan={11} className="p-12 text-center text-slate-500 dark:text-slate-400">
                            <Truck size={36} className="mx-auto text-slate-400 dark:text-slate-600 mb-2" />
                            <p className="font-bold text-xs text-slate-700 dark:text-slate-400 mb-3">{d.emptyMsg}</p>
                            {!isArchive && (
                              <button
                                onClick={() => handleOpenAddModal('receiving')}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition-all shadow-md active:scale-95"
                              >
                                <Plus size={14} />
                                {d.addFirstRecord}
                              </button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        filteredRcv.map(l => (
                          <tr key={l.id} className="hover:bg-slate-50/80 dark:hover:bg-dark-800/30 transition-colors">
                            <td className="p-3.5">
                              <div className="font-mono font-bold text-amber-600 dark:text-amber-400 text-xs">{l.docNumber}</div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">{l.date} {l.time}</div>
                            </td>
                            <td className="p-3.5 text-xs font-bold text-slate-900 dark:text-white">{l.supplierName}</td>
                            <td className="p-3.5">
                              <div className="font-bold text-slate-900 dark:text-white text-xs">{l.productName}</div>
                              <div className="text-[11px] font-mono font-bold text-amber-600 dark:text-amber-400">{l.batchNumber}</div>
                            </td>
                            <td className="p-3.5 text-center font-mono font-bold text-xs text-slate-900 dark:text-white">{l.quantityKg} {kgUnit}</td>
                            <td className="p-3.5 text-center text-xs font-bold">{l.vehicleCleanOk ? <span className="text-emerald-600 dark:text-emerald-400">OK</span> : <span className="text-red-600 dark:text-red-400">X</span>}</td>
                            <td className="p-3.5 text-center font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">{l.cargoTemp !== null ? `${l.cargoTemp}°C` : '—'}</td>
                            <td className="p-3.5 text-center text-xs font-bold">{l.hasLabCertificate ? <span className="text-emerald-600 dark:text-emerald-400">OK</span> : <span className="text-red-600 dark:text-red-400">X</span>}</td>
                            <td className="p-3.5 text-center font-bold text-xs text-amber-600 dark:text-yellow-400">⭐ {l.organolepticScore || 5}/5</td>
                            <td className="p-3.5 text-center">
                              <span className={`px-2.5 py-0.5 rounded text-[11px] font-bold ${
                                l.status === 'ACCEPTED' 
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300' 
                                  : 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-300'
                              }`}>
                                {l.status === 'ACCEPTED' ? d.accepted : d.rejected}
                              </span>
                            </td>
                            <td className="p-3.5 text-xs text-slate-700 dark:text-slate-300 font-medium">
                              <div>{l.responsible}</div>
                              {l.updatedBy && <div className="text-[10px] text-blue-500 font-mono mt-0.5">✍️ {l.updatedBy}</div>}
                            </td>
                            <td className="p-3.5 text-center">
                              <div className="w-8 h-8 mx-auto bg-slate-200 dark:bg-dark-700 rounded flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 border border-slate-300 dark:border-dark-600 shadow-sm cursor-pointer hover:bg-slate-300 dark:hover:bg-dark-600 transition-colors" title="Rasm yo'q">
                                📷
                              </div>
                            </td>
                            <td className="p-3.5 text-right">
                              {isArchive ? (
                                renderArchiveInfo(l.createdAt, l.responsible)
                              ) : (
                                <button onClick={() => handleEditRecord('receiving', l)} className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 p-1 transition-colors" title="Tahrirlash">
    <Edit2 size={14} />
  </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal 1: FSSC 22000 */}
      {modalType === 'fssc' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setModalType(null)}>
          <div className="bg-white dark:bg-dark-900 rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-dark-700" onClick={e => e.stopPropagation()}>
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200 dark:border-dark-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ClipboardCheck className="text-emerald-600 dark:text-emerald-400" /> {d.tabFssc}
              </h2>
              <button onClick={() => setModalType(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white"><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveFssc} className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.timeLine} (Sana)</label>
                  <input type="date" value={fsscForm.date} onChange={e => setFsscForm({...fsscForm, date: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium" required />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Vaqt</label>
                  <input type="time" value={fsscForm.time} onChange={e => setFsscForm({...fsscForm, time: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium" required />
                </div>
              </div>

              <div>
                <div className="flex flex-wrap gap-1 items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">{d.productBatch}</label>
                  <button
                    type="button"
                    onClick={() => { setGuideInitialTab('products'); setShowGuideModal(true); }}
                    className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold hover:underline flex items-center gap-1"
                  >
                    <BookOpen size={12} />
                    <span>{lang === 'ru' ? 'Справочник названий' : 'Standart nomlar'}</span>
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    list="fssc-product-list"
                    placeholder="Masalan: Aysberg (1 kg paket)"
                    value={fsscForm.productName}
                    onChange={e => setFsscForm({...fsscForm, productName: e.target.value})}
                    className={`flex-1 bg-slate-50 dark:bg-dark-800 border rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium outline-none transition-all ${
                      fsscForm.productName.trim() && !fsscNameValidation.isValid ? 'border-rose-500 focus:ring-1 focus:ring-rose-500 bg-rose-50/20' : 'border-slate-300 dark:border-dark-700'
                    }`}
                    required
                  />
                  {fsscForm.productName.trim() && !combinedProductTypes.includes(fsscForm.productName.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        const val = fsscForm.productName.trim()
                        if (val && !productTypes.includes(val)) {
                          saveProductTypes([...productTypes, val])
                          toast.success(`"${val}" ro'yxatga qo'shildi!`)
                        }
                      }}
                      className="px-2.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm shrink-0"
                      title="Yangi mahsulotni tanlov ro'yxatiga saqlash"
                    >
                      <Plus size={13} />
                      <span>{lang === 'ru' ? 'Добавить' : 'Saqlash'}</span>
                    </button>
                  )}
                </div>

                <datalist id="fssc-product-list">
                  {combinedProductTypes.map(p => (
                    <option key={p} value={p} />
                  ))}
                  {STANDARD_QC_PRODUCTS.map(p => (
                    <option key={p.name} value={p.name} />
                  ))}
                </datalist>
                
                {/* Standard quick chips */}
                <div className="flex items-center gap-1.5 flex-wrap mt-2">
                  <span className="text-[10px] text-slate-400 font-bold">{lang === 'ru' ? 'Быстрый выбор:' : 'Tezkor tanlash:'}</span>
                  {combinedProductTypes.slice(0, 6).map((p) => {
                    const std = STANDARD_QC_PRODUCTS.find(s => s.name === p)
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setFsscForm({ ...fsscForm, productName: p, ...(std ? { nominalWeight: String(std.nominal) } : {}) })}
                        className="text-[10px] px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-dark-800 hover:bg-emerald-100 hover:text-emerald-700 dark:hover:bg-emerald-950/60 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-dark-700 font-semibold transition-all"
                      >
                        {p} {std ? `(${std.nominal}g)` : ''}
                      </button>
                    )
                  })}
                </div>

                {fsscForm.productName.trim() && !fsscNameValidation.isValid && fsscNameValidation.error && (
                  <div className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold mt-1.5 flex items-center gap-1">
                    <XCircle size={13} className="shrink-0 text-rose-500" />
                    <span>{fsscNameValidation.error}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Partiya Raqami</label>
                  <input type="text" placeholder="Masalan: FG-20261108-01" value={fsscForm.batchNumber} onChange={e => setFsscForm({...fsscForm, batchNumber: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-mono font-bold" required />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Liniya</label>
                  <input type="text" placeholder="Masalan: 1-Qadoqlash Liniyasi" value={fsscForm.lineName} onChange={e => setFsscForm({...fsscForm, lineName: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Nominal Vazn (g)</label>
                  <input
                    type="number"
                    step="1"
                    placeholder="Masalan: 500 yoki 1000"
                    value={fsscForm.nominalWeight}
                    onChange={e => setFsscForm({...fsscForm, nominalWeight: e.target.value})}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <div className="flex flex-wrap gap-1 items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">Haqiqiy Vazn (g)</label>
                    <button
                      type="button"
                      onClick={() => { setGuideInitialTab('calc'); setShowGuideModal(true); }}
                      className="text-[10px] text-blue-600 dark:text-blue-400 font-bold hover:underline"
                    >
                      {lang === 'ru' ? 'Калькулятор' : 'Kalkulyator'}
                    </button>
                  </div>
                  <input
                    type="number"
                    step="1"
                    placeholder="Masalan: 1004"
                    value={fsscForm.actualWeight}
                    onChange={e => setFsscForm({...fsscForm, actualWeight: e.target.value})}
                    className={`w-full bg-slate-50 dark:bg-dark-800 border rounded-xl px-3 py-2 text-xs font-mono font-bold outline-none transition-all ${
                      !fsscWeightValidation.isValid
                        ? 'border-rose-500 text-rose-600 bg-rose-50/20'
                        : fsscWeightValidation.warning
                        ? 'border-amber-500 text-amber-600 bg-amber-50/20'
                        : 'border-slate-300 dark:border-dark-700 text-emerald-600 dark:text-emerald-400'
                    }`}
                    required
                  />
                </div>
              </div>

              {/* Real-time Weight Validation Feedback */}
              {!fsscWeightValidation.isValid && fsscWeightValidation.error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800/80 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-start gap-2.5">
                  <XCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">{lang === 'ru' ? 'Ошибка ввода:' : 'Xatolik aniqlandi:'} </span>
                    {fsscWeightValidation.error}
                    <div className="text-[10px] text-rose-500 mt-1 font-normal">
                      💡 {lang === 'ru' ? 'Пример: для 1 кг пакета писать 104 г — ошибка. Если на весах 1 кг 4 г, пишите 1004!' : 'Misol: 1 kg paket uchun 104 g deb yozish xato. Agar tarozida 1 kg 4 g bo\'lsa, \'1004\' deb yozing!'}
                    </div>
                  </div>
                </div>
              )}

              {fsscWeightValidation.isValid && fsscWeightValidation.helperText && (
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center gap-2">
                  <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                  <span>{fsscWeightValidation.helperText}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
                <label className="flex items-center gap-2 bg-slate-50 dark:bg-dark-800 p-2.5 rounded-xl border border-slate-200 dark:border-dark-700 cursor-pointer text-xs">
                  <input type="checkbox" checked={fsscForm.sealIntegrityOk} onChange={e => setFsscForm({...fsscForm, sealIntegrityOk: e.target.checked})} />
                  <span className="text-slate-800 dark:text-slate-200 font-semibold">{d.seal}</span>
                </label>
                <label className="flex items-center gap-2 bg-slate-50 dark:bg-dark-800 p-2.5 rounded-xl border border-slate-200 dark:border-dark-700 cursor-pointer text-xs">
                  <input type="checkbox" checked={fsscForm.metalDetectorOk} onChange={e => setFsscForm({...fsscForm, metalDetectorOk: e.target.checked})} />
                  <span className="text-slate-800 dark:text-slate-200 font-semibold">{d.metal}</span>
                </label>
                <label className="flex items-center gap-2 bg-slate-50 dark:bg-dark-800 p-2.5 rounded-xl border border-slate-200 dark:border-dark-700 cursor-pointer text-xs">
                  <input type="checkbox" checked={fsscForm.labelCorrectOk} onChange={e => setFsscForm({...fsscForm, labelCorrectOk: e.target.checked})} />
                  <span className="text-slate-800 dark:text-slate-200 font-semibold">{d.label}</span>
                </label>
              </div>

              <div className="col-span-full mb-3">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.responsible}</label>
                <input type="text" placeholder="Masalan: Sifat Nazoratchisi" value={fsscForm.responsible} onChange={e => setFsscForm({...fsscForm, responsible: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-indigo-600 dark:text-indigo-400 text-xs font-medium font-bold" required />
              </div>

              <div className="col-span-full mb-3">
                <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 mb-1 uppercase tracking-tight">Rasm yuklash (Ixtiyoriy)</label>
                <input type="file" accept="image/*" className="w-full bg-slate-100 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 outline-none file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-[10px] file:font-black file:uppercase file:bg-emerald-100 file:text-emerald-700 dark:file:bg-emerald-900/30 dark:file:text-emerald-400 hover:file:bg-emerald-200 transition-all cursor-pointer" />
              </div>

              <div className="space-y-2 pt-4 border-t border-slate-200 dark:border-dark-800">
                {!isFsscValid && (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-bold flex items-center gap-2">
                    <ShieldAlert size={16} className="text-rose-600 shrink-0" />
                    <span>{lang === 'ru' ? '⛔ Сохранение заблокировано до устранения ошибок (Требование руководства)!' : '⛔ Ma\'lumotdagi xatoni to\'g\'irlamaguningizcha saqlash taqiqlanadi (Direktor buyrug\'i)!'}</span>
                  </div>
                )}
                <div className="flex justify-end gap-3">
                  <button type="button" onClick={() => setModalType(null)} className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-dark-800">{d.cancel}</button>
                  <button
                    type="submit"
                    disabled={!isFsscValid || saving}
                    className={`px-5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-2 transition-all ${
                      !isFsscValid
                        ? 'bg-slate-300 dark:bg-dark-750 text-slate-500 cursor-not-allowed opacity-60'
                        : 'bg-emerald-600 hover:bg-emerald-500 shadow-md shadow-emerald-600/20 active:scale-95'
                    }`}
                  >
                    {saving && <Loader2 size={14} className="animate-spin" />} {d.save}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Disinfection KKT-1 */}
      {modalType === 'disinfection' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setModalType(null)}>
          <div className="bg-white dark:bg-dark-900 rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-dark-700" onClick={e => e.stopPropagation()}>
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200 dark:border-dark-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FlaskConical className="text-cyan-600 dark:text-cyan-400" /> {d.tabDez}
              </h2>
              <button onClick={() => setModalType(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white"><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveDez} className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Sana</label>
                  <input type="date" value={dezForm.date} onChange={e => setDezForm({...dezForm, date: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium" required />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Vaqt</label>
                  <input type="time" value={dezForm.time} onChange={e => setDezForm({...dezForm, time: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium" required />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.timeVat}</label>
                <input type="text" placeholder="Masalan: 1-Vanna (Dezinfeksiya & Yuvish)" value={dezForm.vannaNumber} onChange={e => setDezForm({...dezForm, vannaNumber: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium" required />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.concPpm}</label>
                  <input type="number" step="0.1" value={dezForm.concentrationPpm} onChange={e => setDezForm({...dezForm, concentrationPpm: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-cyan-600 dark:text-cyan-400 text-xs font-mono font-bold" placeholder="50-100 (Masalan: 65.0)" required />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.phLevel}</label>
                  <input type="number" step="0.1" value={dezForm.phLevel} onChange={e => setDezForm({...dezForm, phLevel: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-mono font-medium" placeholder="6.5-7.5 (Masalan: 6.8)" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.waterTemp}</label>
                  <input type="number" step="0.1" value={dezForm.waterTemp} onChange={e => setDezForm({...dezForm, waterTemp: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-emerald-600 dark:text-emerald-400 text-xs font-mono font-bold" placeholder="+2...+6 (Masalan: 3.5)" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.corrAction}</label>
                  <input type="text" placeholder="Masalan: Me'yorda, chora ko'rilmadi" value={dezForm.correctiveAction} onChange={e => setDezForm({...dezForm, correctiveAction: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.responsible}</label>
                  <input type="text" placeholder="Masalan: Sifat Nazoratchisi" value={dezForm.responsible} onChange={e => setDezForm({...dezForm, responsible: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-indigo-600 dark:text-indigo-400 text-xs font-medium font-bold" required />
                </div>
              </div>

              <div className="col-span-full mb-3">
                <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 mb-1 uppercase tracking-tight">Rasm yuklash (Ixtiyoriy)</label>
                <input type="file" accept="image/*" className="w-full bg-slate-100 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 outline-none file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-[10px] file:font-black file:uppercase file:bg-emerald-100 file:text-emerald-700 dark:file:bg-emerald-900/30 dark:file:text-emerald-400 hover:file:bg-emerald-200 transition-all cursor-pointer" />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-dark-800">
                <button type="button" onClick={() => setModalType(null)} className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-dark-800">{d.cancel}</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-cyan-600 hover:bg-cyan-500 flex items-center gap-2">
                  {saving && <Loader2 size={14} className="animate-spin" />} {d.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Calibration */}
      {modalType === 'calibration' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setModalType(null)}>
          <div className="bg-white dark:bg-dark-900 rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-dark-700" onClick={e => e.stopPropagation()}>
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200 dark:border-dark-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Ruler className="text-purple-600 dark:text-purple-400" /> {d.tabCal}
              </h2>
              <button onClick={() => setModalType(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white"><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveCal} className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Sana</label>
                  <input type="date" value={calForm.date} onChange={e => setCalForm({...calForm, date: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium" required />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Vaqt</label>
                  <input type="time" value={calForm.time} onChange={e => setCalForm({...calForm, time: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium" required />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.productBatch}</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      list="qc-cal-products-datalist"
                      placeholder="Masalan: Aysberg"
                      value={calForm.productName}
                      onChange={e => setCalForm({...calForm, productName: e.target.value})}
                      className="flex-1 bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium"
                      required
                    />
                    {calForm.productName.trim() && !combinedProductTypes.includes(calForm.productName.trim()) && (
                      <button
                        type="button"
                        onClick={() => {
                          const val = calForm.productName.trim()
                          if (val && !productTypes.includes(val)) {
                            saveProductTypes([...productTypes, val])
                            toast.success(`"${val}" ro'yxatga qo'shildi!`)
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm shrink-0"
                        title="Yangi mahsulotni tanlov ro'yxatiga saqlash"
                      >
                        <Plus size={13} />
                        <span>{lang === 'ru' ? 'Добавить' : 'Saqlash'}</span>
                      </button>
                    )}
                  </div>
                  <datalist id="qc-cal-products-datalist">
                    {combinedProductTypes.map(p => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Partiya Raqami</label>
                  <input type="text" placeholder="Masalan: RAW-001" value={calForm.batchNumber} onChange={e => setCalForm({...calForm, batchNumber: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-mono font-bold" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.dimMm}</label>
                  <input type="number" step="0.1" placeholder="Masalan: 45.0" value={calForm.diameterMm} onChange={e => setCalForm({...calForm, diameterMm: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-purple-600 dark:text-purple-400 text-xs font-mono font-bold" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.tempSample}</label>
                  <input type="number" step="0.1" placeholder="Masalan: 3.2" value={calForm.sampleTemp} onChange={e => setCalForm({...calForm, sampleTemp: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-emerald-600 dark:text-emerald-400 text-xs font-mono font-bold" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.wastePct}</label>
                  <input type="number" step="0.1" placeholder="Masalan: 4.5" value={calForm.wastePercent} onChange={e => setCalForm({...calForm, wastePercent: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-amber-700 dark:text-amber-400 text-xs font-mono font-bold" />
                </div>
              </div>

              <div className="col-span-full mb-3">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.responsible}</label>
                <input type="text" placeholder="Masalan: Sex Nazoratchisi" value={calForm.responsible} onChange={e => setCalForm({...calForm, responsible: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-indigo-600 dark:text-indigo-400 text-xs font-medium font-bold" required />
              </div>

              <div className="col-span-full mb-3">
                <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 mb-1 uppercase tracking-tight">Rasm yuklash (Ixtiyoriy)</label>
                <input type="file" accept="image/*" className="w-full bg-slate-100 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 outline-none file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-[10px] file:font-black file:uppercase file:bg-emerald-100 file:text-emerald-700 dark:file:bg-emerald-900/30 dark:file:text-emerald-400 hover:file:bg-emerald-200 transition-all cursor-pointer" />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-dark-800">
                <button type="button" onClick={() => setModalType(null)} className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-dark-800">{d.cancel}</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-purple-600 hover:bg-purple-500 flex items-center gap-2">
                  {saving && <Loader2 size={14} className="animate-spin" />} {d.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 4: Degustation */}
      {modalType === 'degustation' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setModalType(null)}>
          <div className="bg-white dark:bg-dark-900 rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-dark-700" onClick={e => e.stopPropagation()}>
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200 dark:border-dark-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <UtensilsCrossed className="text-pink-600 dark:text-pink-400" /> {d.tabDeg}
              </h2>
              <button onClick={() => setModalType(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white"><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveDeg} className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Sana</label>
                  <input type="date" value={degForm.date} onChange={e => setDegForm({...degForm, date: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium" required />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Vaqt</label>
                  <input type="time" value={degForm.time} onChange={e => setDegForm({...degForm, time: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium" required />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Mahsulot Turi</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      list="qc-deg-products-datalist"
                      placeholder="Masalan: Aysberg yoki Koulslou"
                      value={degForm.productType}
                      onChange={e => setDegForm({...degForm, productType: e.target.value})}
                      className="flex-1 bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium"
                      required
                    />
                    {degForm.productType.trim() && !combinedProductTypes.includes(degForm.productType.trim()) && (
                      <button
                        type="button"
                        onClick={() => {
                          const val = degForm.productType.trim()
                          if (val && !productTypes.includes(val)) {
                            saveProductTypes([...productTypes, val])
                            toast.success(`"${val}" ro'yxatga qo'shildi!`)
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm shrink-0"
                        title="Yangi mahsulotni ro'yxatga qo'shish"
                      >
                        <Plus size={13} />
                        <span>{lang === 'ru' ? 'Добавить' : 'Saqlash'}</span>
                      </button>
                    )}
                  </div>
                  <datalist id="qc-deg-products-datalist">
                    {combinedProductTypes.map(t => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Partiya Raqami</label>
                  <input type="text" placeholder="Masalan: FG-001" value={degForm.batchNumber} onChange={e => setDegForm({...degForm, batchNumber: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-mono font-bold" required />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="flex items-center gap-2 bg-slate-50 dark:bg-dark-800 p-2.5 rounded-xl border border-slate-200 dark:border-dark-700 cursor-pointer text-xs">
                  <input type="checkbox" checked={degForm.colorOk} onChange={e => setDegForm({...degForm, colorOk: e.target.checked})} />
                  <span className="text-slate-800 dark:text-slate-200 font-medium">{d.color} (OK)</span>
                </label>
                <label className="flex items-center gap-2 bg-slate-50 dark:bg-dark-800 p-2.5 rounded-xl border border-slate-200 dark:border-dark-700 cursor-pointer text-xs">
                  <input type="checkbox" checked={degForm.smellOk} onChange={e => setDegForm({...degForm, smellOk: e.target.checked})} />
                  <span className="text-slate-800 dark:text-slate-200 font-medium">{d.smell} (OK)</span>
                </label>
                <label className="flex items-center gap-2 bg-slate-50 dark:bg-dark-800 p-2.5 rounded-xl border border-slate-200 dark:border-dark-700 cursor-pointer text-xs">
                  <input type="checkbox" checked={degForm.crunchOk} onChange={e => setDegForm({...degForm, crunchOk: e.target.checked})} />
                  <span className="text-slate-800 dark:text-slate-200 font-medium">{d.crunch} (OK)</span>
                </label>
                <label className="flex items-center gap-2 bg-slate-50 dark:bg-dark-800 p-2.5 rounded-xl border border-slate-200 dark:border-dark-700 cursor-pointer text-xs">
                  <input type="checkbox" checked={degForm.foreignFlavorOk} onChange={e => setDegForm({...degForm, foreignFlavorOk: e.target.checked})} />
                  <span className="text-slate-800 dark:text-slate-200 font-medium">{d.foreignFlavor} (OK)</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.conclusion}</label>
                  <input type="text" placeholder="Masalan: Ruxsat berildi (Standartga to'liq mos)" value={degForm.conclusion} onChange={e => setDegForm({...degForm, conclusion: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.responsible}</label>
                  <input type="text" placeholder="Masalan: Degustator" value={degForm.responsible} onChange={e => setDegForm({...degForm, responsible: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-indigo-600 dark:text-indigo-400 text-xs font-medium font-bold" required />
                </div>
              </div>

              <div className="col-span-full mb-3">
                <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 mb-1 uppercase tracking-tight">Rasm yuklash (Ixtiyoriy)</label>
                <input type="file" accept="image/*" className="w-full bg-slate-100 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 outline-none file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-[10px] file:font-black file:uppercase file:bg-emerald-100 file:text-emerald-700 dark:file:bg-emerald-900/30 dark:file:text-emerald-400 hover:file:bg-emerald-200 transition-all cursor-pointer" />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-dark-800">
                <button type="button" onClick={() => setModalType(null)} className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-dark-800">{d.cancel}</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-pink-600 hover:bg-pink-500 flex items-center gap-2">
                  {saving && <Loader2 size={14} className="animate-spin" />} {d.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 5: Process Temp */}
      {modalType === 'temperature' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setModalType(null)}>
          <div className="bg-white dark:bg-dark-900 rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-dark-700" onClick={e => e.stopPropagation()}>
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200 dark:border-dark-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Thermometer className="text-blue-600 dark:text-blue-400" /> {d.tabProc}
              </h2>
              <button onClick={() => setModalType(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white"><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveProc} className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Sana</label>
                  <input type="date" value={procForm.date} onChange={e => setProcForm({...procForm, date: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium" required />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Vaqt</label>
                  <input type="time" value={procForm.time} onChange={e => setProcForm({...procForm, time: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium" required />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.cleanZone}</label>
                  <input type="number" step="0.1" placeholder="Masalan: 3.5" value={procForm.cleanZoneTemp} onChange={e => setProcForm({...procForm, cleanZoneTemp: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-blue-600 dark:text-blue-400 text-xs font-mono font-bold" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.dirtyZone}</label>
                  <input type="number" step="0.1" placeholder="Masalan: 4.0" value={procForm.dirtyZoneTemp} onChange={e => setProcForm({...procForm, dirtyZoneTemp: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-amber-700 dark:text-amber-400 text-xs font-mono font-bold" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-3 p-3 bg-slate-50 dark:bg-dark-800 rounded-xl border border-slate-200 dark:border-dark-700">
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 border-b border-slate-200 dark:border-dark-700 pb-1">Yarim tayyor mahsulot (PF) Partiya №</h4>
                  
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase">Koul-slou (Sabzi)</label>
                    <input type="text" placeholder="Masalan: PF-CAR-01" value={procForm.pfColeCarrotBatch} onChange={e => setProcForm({...procForm, pfColeCarrotBatch: e.target.value})} className="w-full bg-white dark:bg-dark-900 border border-slate-300 dark:border-dark-600 rounded-lg px-2 py-1.5 text-xs font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase">Koul-slou (Karam)</label>
                    <input type="text" placeholder="Masalan: PF-CAB-01" value={procForm.pfColeCabbageBatch} onChange={e => setProcForm({...procForm, pfColeCabbageBatch: e.target.value})} className="w-full bg-white dark:bg-dark-900 border border-slate-300 dark:border-dark-600 rounded-lg px-2 py-1.5 text-xs font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase">Aysberg</label>
                    <input type="text" placeholder="Masalan: PF-ICE-01" value={procForm.pfIcebergBatch} onChange={e => setProcForm({...procForm, pfIcebergBatch: e.target.value})} className="w-full bg-white dark:bg-dark-900 border border-slate-300 dark:border-dark-600 rounded-lg px-2 py-1.5 text-xs font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase">Piyoz</label>
                    <input type="text" placeholder="Masalan: PF-ON-01" value={procForm.pfOnionBatch} onChange={e => setProcForm({...procForm, pfOnionBatch: e.target.value})} className="w-full bg-white dark:bg-dark-900 border border-slate-300 dark:border-dark-600 rounded-lg px-2 py-1.5 text-xs font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase">Pomidor</label>
                    <input type="text" placeholder="Masalan: PF-TOM-01" value={procForm.pfTomatoBatch} onChange={e => setProcForm({...procForm, pfTomatoBatch: e.target.value})} className="w-full bg-white dark:bg-dark-900 border border-slate-300 dark:border-dark-600 rounded-lg px-2 py-1.5 text-xs font-mono" />
                  </div>
                </div>

                <div className="space-y-3 p-3 bg-slate-50 dark:bg-dark-800 rounded-xl border border-slate-200 dark:border-dark-700">
                  <h4 className="text-xs font-bold text-blue-700 dark:text-blue-400 border-b border-slate-200 dark:border-dark-700 pb-1">Tayyor mahsulot (GP) Harorati °C</h4>
                  
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase">Koul-slou °C</label>
                    <input type="number" step="0.1" placeholder="Masalan: 3.8" value={procForm.gpColeTemp} onChange={e => setProcForm({...procForm, gpColeTemp: e.target.value})} className="w-full bg-white dark:bg-dark-900 border border-slate-300 dark:border-dark-600 rounded-lg px-2 py-1.5 text-xs font-mono font-bold text-blue-600" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase">Aysberg °C</label>
                    <input type="number" step="0.1" placeholder="Masalan: 3.5" value={procForm.gpIcebergTemp} onChange={e => setProcForm({...procForm, gpIcebergTemp: e.target.value})} className="w-full bg-white dark:bg-dark-900 border border-slate-300 dark:border-dark-600 rounded-lg px-2 py-1.5 text-xs font-mono font-bold text-blue-600" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase">Pomidor °C</label>
                    <input type="number" step="0.1" placeholder="Masalan: 4.1" value={procForm.gpTomatoTemp} onChange={e => setProcForm({...procForm, gpTomatoTemp: e.target.value})} className="w-full bg-white dark:bg-dark-900 border border-slate-300 dark:border-dark-600 rounded-lg px-2 py-1.5 text-xs font-mono font-bold text-blue-600" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase">Piyoz °C</label>
                    <input type="number" step="0.1" placeholder="Masalan: 3.9" value={procForm.gpOnionTemp} onChange={e => setProcForm({...procForm, gpOnionTemp: e.target.value})} className="w-full bg-white dark:bg-dark-900 border border-slate-300 dark:border-dark-600 rounded-lg px-2 py-1.5 text-xs font-mono font-bold text-blue-600" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase">{d.corrAction}</label>
                    <input type="text" placeholder="Masalan: Chora ko'rilmadi" value={procForm.correctiveAction} onChange={e => setProcForm({...procForm, correctiveAction: e.target.value})} className="w-full bg-white dark:bg-dark-900 border border-slate-300 dark:border-dark-600 rounded-lg px-2 py-1.5 text-xs font-medium text-amber-700" />
                  </div>
                </div>
              </div>

              <div className="col-span-full mb-3">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.responsible}</label>
                <input type="text" placeholder="Masalan: Sex Nazoratchisi" value={procForm.responsible} onChange={e => setProcForm({...procForm, responsible: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-indigo-600 dark:text-indigo-400 text-xs font-medium font-bold" required />
              </div>

              <div className="col-span-full mb-3">
                <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 mb-1 uppercase tracking-tight">Rasm yuklash (Ixtiyoriy)</label>
                <input type="file" accept="image/*" className="w-full bg-slate-100 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 outline-none file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-[10px] file:font-black file:uppercase file:bg-emerald-100 file:text-emerald-700 dark:file:bg-emerald-900/30 dark:file:text-emerald-400 hover:file:bg-emerald-200 transition-all cursor-pointer" />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-dark-800">
                <button type="button" onClick={() => setModalType(null)} className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-dark-800">{d.cancel}</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 flex items-center gap-2">
                  {saving && <Loader2 size={14} className="animate-spin" />} {d.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 6-7: Receiving */}
      {modalType === 'receiving' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setModalType(null)}>
          <div className="bg-white dark:bg-dark-900 rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-dark-700" onClick={e => e.stopPropagation()}>
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200 dark:border-dark-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Truck className="text-amber-600 dark:text-amber-400" /> {d.tabRcv}
              </h2>
              <button onClick={() => setModalType(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white"><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveRcv} className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Sana</label>
                  <input type="date" value={rcvForm.date} onChange={e => setRcvForm({...rcvForm, date: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium" required />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Vaqt</label>
                  <input type="time" value={rcvForm.time} onChange={e => setRcvForm({...rcvForm, time: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium" required />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.supplier}</label>
                  <input type="text" placeholder="Masalan: Agro Fresh Agro" value={rcvForm.supplierName} onChange={e => setRcvForm({...rcvForm, supplierName: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium" required />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.productBatch}</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      list="qc-rcv-products-datalist"
                      placeholder="Masalan: Karam (Cabbage)"
                      value={rcvForm.productName}
                      onChange={e => setRcvForm({...rcvForm, productName: e.target.value})}
                      className="flex-1 bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-medium"
                      required
                    />
                    {rcvForm.productName.trim() && !combinedProductTypes.includes(rcvForm.productName.trim()) && (
                      <button
                        type="button"
                        onClick={() => {
                          const val = rcvForm.productName.trim()
                          if (val && !productTypes.includes(val)) {
                            saveProductTypes([...productTypes, val])
                            toast.success(`"${val}" ro'yxatga qo'shildi!`)
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm shrink-0"
                        title="Yangi mahsulotni tanlov ro'yxatiga saqlash"
                      >
                        <Plus size={13} />
                        <span>{lang === 'ru' ? 'Добавить' : 'Saqlash'}</span>
                      </button>
                    )}
                  </div>
                  <datalist id="qc-rcv-products-datalist">
                    {combinedProductTypes.map(p => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Partiya Raqami</label>
                  <input type="text" placeholder="Masalan: SUP-20260815-01" value={rcvForm.batchNumber} onChange={e => setRcvForm({...rcvForm, batchNumber: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-amber-700 dark:text-amber-400 text-xs font-mono font-bold" required />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.qtyKg}</label>
                  <input type="number" step="0.1" placeholder="Masalan: 1500" value={rcvForm.quantityKg} onChange={e => setRcvForm({...rcvForm, quantityKg: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-mono font-bold" required />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.cargoTemp} (°C)</label>
                  <input type="number" step="0.1" placeholder="Masalan: 3.8" value={rcvForm.cargoTemp} onChange={e => setRcvForm({...rcvForm, cargoTemp: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-emerald-600 dark:text-emerald-400 text-xs font-mono font-bold" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Mashina Raqami</label>
                  <input type="text" placeholder="Masalan: 01 A 777 AA" value={rcvForm.vehicleNumber} onChange={e => setRcvForm({...rcvForm, vehicleNumber: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-xs font-mono font-medium" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                <label className="flex items-center gap-2 bg-slate-50 dark:bg-dark-800 p-2.5 rounded-xl border border-slate-200 dark:border-dark-700 cursor-pointer text-xs">
                  <input type="checkbox" checked={rcvForm.vehicleCleanOk} onChange={e => setRcvForm({...rcvForm, vehicleCleanOk: e.target.checked})} />
                  <span className="text-slate-800 dark:text-slate-200 font-medium">{d.vehClean} (OK)</span>
                </label>
                <label className="flex items-center gap-2 bg-slate-50 dark:bg-dark-800 p-2.5 rounded-xl border border-slate-200 dark:border-dark-700 cursor-pointer text-xs">
                  <input type="checkbox" checked={rcvForm.hasLabCertificate} onChange={e => setRcvForm({...rcvForm, hasLabCertificate: e.target.checked})} />
                  <span className="text-slate-800 dark:text-slate-200 font-medium">{d.labCert} (OK)</span>
                </label>
              </div>

              <div className="col-span-full mb-3">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">{d.responsible}</label>
                <input type="text" placeholder="Masalan: Kirish Nazoratchisi" value={rcvForm.responsible} onChange={e => setRcvForm({...rcvForm, responsible: e.target.value})} className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2 text-indigo-600 dark:text-indigo-400 text-xs font-medium font-bold" required />
              </div>

              <div className="col-span-full mb-3">
                <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 mb-1 uppercase tracking-tight">Rasm yuklash (Ixtiyoriy)</label>
                <input type="file" accept="image/*" className="w-full bg-slate-100 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 outline-none file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-[10px] file:font-black file:uppercase file:bg-emerald-100 file:text-emerald-700 dark:file:bg-emerald-900/30 dark:file:text-emerald-400 hover:file:bg-emerald-200 transition-all cursor-pointer" />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-dark-800">
                <button type="button" onClick={() => setModalType(null)} className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-dark-800">{d.cancel}</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-500 flex items-center gap-2">
                  {saving && <Loader2 size={14} className="animate-spin" />} {d.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Sifat Nazoratchisi Qo'llanma & Yo'riqnoma Modali */}
      <QCInspectorGuideModal
        isOpen={showGuideModal}
        onClose={() => setShowGuideModal(false)}
        initialTab={guideInitialTab}
      />
    </div>
  )
}
