import { Prisma } from '@prisma/client'
import { resolveProductMeta } from './productTaxonomy'
import { resolveAllProductNames, ProductTranslationCatalogMap } from './productI18n'
import { actualDayReport, acceptedArrival, realNumber } from './inventoryReport'
import { tashkentDate } from './reportPeriod'
import { computeDailyBrak, computeDailyGroupTotals, getDayReport, hasReportData, isPackagingDefectKey, packagingDefectsOf, PACKAGING_DEFECTS } from './shopReport'
import { allocateBrakFifo, FifoDayResult, FifoLot } from './brakFifo'

export type DefectStage = 'INCOMING' | 'STORAGE' | 'PROCESSING' | 'PACKAGING'
export type WastageCategory = 'ACTUAL_DEFECT' | 'NATURAL_TECH_WASTE'

export interface ProcessBalanceResult {
  rawInput: number
  finishedOutput: number
  totalProcessDifference: number
  confirmedDefect: number
  confirmedTechWaste: number
  reworkQty: number
  wipQty: number
  unexplainedProcessDiff: number
  yieldPercent: number | null
  defectPercent: number | null
  techWastePercent: number | null
  totalDifferencePercent: number | null
}

export interface NormalizedDefectRecord {
  id: string
  sourceTable: 'ExecutiveWastageLog' | 'DefectLog' | 'Inspection' | 'ShopExpense'
  sourceId: string | number
  actNumber: string | null
  date: string
  time: string | null
  productId: number | null
  canonicalId: string
  rawProductName: string
  category: 'PRIMARY' | 'SECONDARY' | 'UNLINKED'
  unit: string
  batchNumber: string | null
  supplierName: string | null
  stage: DefectStage
  wastageType: WastageCategory
  quantity: number
  baseQuantity: number | null
  reason: string
  notes: string | null
  responsible: string | null
  approvalStatus: string
  rawWasteTypeLabel?: string | null
  /** daily production brak tied to a delivery by FIFO: the delivery it was taken from */
  fifoLot?: { key: string; date: string; qty: number } | null
}

export interface DefectLevel3Act {
  id: string
  date: string
  time: string | null
  actNumber: string | null
  productName: string
  batchNumber: string | null
  stage: DefectStage
  wastageType: WastageCategory
  baseQty: number | null
  defectQty: number
  defectPercent: number | null
  unit: string
  reason: string
  notes: string | null
  responsible: string | null
  approvalStatus: string
  sourceRef: string
}

export interface DefectLevel2Batch {
  batchKey: string
  batchNumber: string | null
  hasBatchNumber: boolean
  receiptDate: string | null
  actNumbers: string[]
  supplierName: string | null
  batchTotalQty: number | null
  unit: string
  incomingDefectQty: number
  storageDefectQty: number
  productionDefectQty: number
  techWasteQty: number
  totalDefectQty: number
  defectRatePercent: number | null
  /** FIFO batches: kg of the batch the production reports used so far (the base of the brak %) */
  consumedQty: number | null
  /** brak of this batch is the daily production brak tied to it by FIFO */
  fifo: boolean
  reasons: string[]
  responsiblePersons: string[]
  acts: DefectLevel3Act[]
}

export interface DefectLevel1Product {
  canonicalId: string
  productId: number | null
  nameUz: string
  nameRu: string
  nameEn: string
  rawName: string
  category: 'PRIMARY' | 'SECONDARY' | 'UNLINKED'
  unit: string
  inspectedIncomingQty: number
  rawUsedQty: number
  storageExposedQty: number | null
  relevantBaseQty: number
  incomingDefectQty: number
  incomingDefectRate: number | null
  storageDefectQty: number
  storageDefectRate: number | null
  productionDefectQty: number
  productionDefectRate: number | null
  techWasteQty: number
  techWasteRate: number | null
  totalConfirmedDefectQty: number
  actsCount: number
  batchCount: number
  highestDefectBatchRate: number | null
  batches: DefectLevel2Batch[]
}

const dec = (n: number) => new Prisma.Decimal(String(n))
const roundTo = (n: number, places = 2) => dec(n).toDecimalPlaces(places).toNumber()

export function calculateProcessBalance(params: {
  rawInput: number
  finishedOutput: number
  confirmedDefect?: number
  confirmedTechWaste?: number
  reworkQty?: number
  wipQty?: number
}): ProcessBalanceResult {
  const rawInput = Number.isFinite(params.rawInput) ? Math.max(0, params.rawInput) : 0
  const finishedOutput = Number.isFinite(params.finishedOutput) ? Math.max(0, params.finishedOutput) : 0
  const confirmedDefect = Number.isFinite(params.confirmedDefect) ? Math.max(0, params.confirmedDefect!) : 0
  const confirmedTechWaste = Number.isFinite(params.confirmedTechWaste) ? Math.max(0, params.confirmedTechWaste!) : 0
  const reworkQty = Number.isFinite(params.reworkQty) ? Math.max(0, params.reworkQty!) : 0
  const wipQty = Number.isFinite(params.wipQty) ? Math.max(0, params.wipQty!) : 0

  const totalProcessDifference = roundTo(dec(rawInput).minus(dec(finishedOutput)).toNumber(), 4)
  const explainedLoss = dec(confirmedDefect).plus(confirmedTechWaste).plus(reworkQty).plus(wipQty)
  const unexplainedProcessDiff = roundTo(dec(totalProcessDifference).minus(explainedLoss).toNumber(), 4)

  const rate = (num: number) => (rawInput > 0 ? roundTo(dec(num).div(dec(rawInput)).times(100).toNumber(), 2) : null)

  return {
    rawInput,
    finishedOutput,
    totalProcessDifference,
    confirmedDefect,
    confirmedTechWaste,
    reworkQty,
    wipQty,
    unexplainedProcessDiff,
    yieldPercent: rate(finishedOutput),
    defectPercent: rate(confirmedDefect),
    techWastePercent: rate(confirmedTechWaste),
    totalDifferencePercent: rate(totalProcessDifference),
  }
}

export function calculateIncomingDefectRate(params: {
  rejectedQty: number
  acceptedQty: number
  totalInspectedQty?: number | null
}): number | null {
  const rejected = Math.max(0, params.rejectedQty || 0)
  const accepted = Math.max(0, params.acceptedQty || 0)
  const totalInspected =
    params.totalInspectedQty != null && Number.isFinite(params.totalInspectedQty) && params.totalInspectedQty > 0
      ? params.totalInspectedQty
      : dec(accepted).plus(dec(rejected)).toNumber()

  if (totalInspected <= 0) return null
  return roundTo(dec(rejected).div(dec(totalInspected)).times(100).toNumber(), 2)
}

export function calculateProductionDefectRate(params: { defectQty: number; rawInputQty: number }): number | null {
  if (!Number.isFinite(params.rawInputQty) || params.rawInputQty <= 0) return null
  return roundTo(dec(Math.max(0, params.defectQty)).div(dec(params.rawInputQty)).times(100).toNumber(), 2)
}

export function calculateTechWasteRate(params: { techWasteQty: number; rawInputQty: number }): number | null {
  if (!Number.isFinite(params.rawInputQty) || params.rawInputQty <= 0) return null
  return roundTo(dec(Math.max(0, params.techWasteQty)).div(dec(params.rawInputQty)).times(100).toNumber(), 2)
}

export function calculateStorageDefectRate(params: {
  storageDefectQty: number
  exposedQty: number | null | undefined
}): number | null {
  if (params.exposedQty == null || !Number.isFinite(params.exposedQty) || params.exposedQty <= 0) return null
  return roundTo(dec(Math.max(0, params.storageDefectQty)).div(dec(params.exposedQty)).times(100).toNumber(), 2)
}

export function calculateWeightedDefectRate(rows: Array<{ defectQty: number; baseQty: number | null | undefined }>): number | null {
  let sumDefect = dec(0)
  let sumBase = dec(0)
  for (const r of rows) {
    if (r.baseQty != null && Number.isFinite(r.baseQty) && r.baseQty > 0) {
      sumDefect = sumDefect.plus(Math.max(0, r.defectQty || 0))
      sumBase = sumBase.plus(r.baseQty)
    }
  }
  if (sumBase.lte(0)) return null
  return roundTo(sumDefect.div(sumBase).times(100).toNumber(), 2)
}

/** brak of one production day per product, read the way the production report reads it */
/** the day's matrix/outputs the brak is read from: the completed daily report, else the flat import */
function brakSourceOf(exp: any) {
  const dayReport = getDayReport(exp)
  const reportExpenses = dayReport?.balances?.expense || {}
  const useReport =
    hasReportData(dayReport) &&
    !dayReport?.isAutoGenerated &&
    Object.values(reportExpenses).some((v) => Number(v) > 0) &&
    Object.values(dayReport?.outputs || {}).some((v) => Number((v as any)?.kg) > 0)
  const matrix = (useReport ? dayReport?.matrix : exp?.matrix) as Record<string, Record<string, number>> | undefined
  const outputs = (useReport ? dayReport?.outputs : exp?.outputs) as Record<string, any> | undefined
  return { useReport, matrix, outputs, materials: exp.materials as any }
}

export function dailyBrakOf(exp: any) {
  const src = brakSourceOf(exp)
  return { useReport: src.useReport, items: computeDailyBrak(src) }
}

/** raw used and finished product made per product group on the day (output counted even without brak) */
export function dailyGroupTotalsOf(exp: any) {
  return computeDailyGroupTotals(brakSourceOf(exp))
}

/** daily report key of defective boxes («Коробки БРАК», «Коробки2 БРАК») */
export const BOX_DEFECT_KEY = /коробк.*брак|каробк.*брак|короб.*брак/i

export const brakTargetName = (b: { id: string; name: string }) => (b.id === 'koul' ? 'Коул Слоу' : b.name)
/** the product the analytics files a group's daily production brak under (coleslaw, salad mix, leaf iceberg…) */
export const brakTargetCanonicalId = (b: { id: string; name: string }) => classifyProductOrUnlinked(brakTargetName(b)).canonicalId

function classifyProductOrUnlinked(rawName: string): {
  canonicalId: string
  category: 'PRIMARY' | 'SECONDARY' | 'UNLINKED'
  unit: string
  wasteTypeLabel: string | null
} {
  const trimmed = String(rawName || '').trim()
  const lower = trimmed.toLowerCase()

  // Generic natural cleaning waste is a waste type, NOT a specific vegetable product
  if (/естествен.*отход|табиий.*чиқинди|очистк.*отход|natural.*waste|общие отходы/i.test(lower)) {
    return {
      canonicalId: 'UNLINKED_PRODUCT',
      category: 'UNLINKED',
      unit: 'kg',
      wasteTypeLabel: trimmed,
    }
  }

  // Defective packaging records should resolve to their real packaging product
  if (/пакет.*брак|пакеты.*брак/i.test(lower)) {
    const meta = resolveProductMeta('Пакеты полиэтиленовые')
    return { canonicalId: meta.canonicalId, category: 'SECONDARY', unit: 'dona', wasteTypeLabel: trimmed }
  }
  if (BOX_DEFECT_KEY.test(lower)) {
    // the factory's boxes are the corrugated ones (owner, 2026-12-10): «Коробки БРАК» and «Коробки2 БРАК» are theirs
    const meta = resolveProductMeta('Гофрокоробка картонная')
    return { canonicalId: meta.canonicalId, category: 'SECONDARY', unit: 'dona', wasteTypeLabel: trimmed }
  }

  const meta = resolveProductMeta(trimmed)
  if (!meta || meta.canonicalId === 'unknown' || meta.canonicalId.startsWith('custom_')) {
    return {
      canonicalId: trimmed ? `unlinked:${lower}` : 'UNLINKED_PRODUCT',
      category: 'UNLINKED',
      unit: /пакет|короб|шт|dona/i.test(lower) ? 'dona' : 'kg',
      wasteTypeLabel: null,
    }
  }
  return {
    canonicalId: meta.canonicalId,
    category: meta.category,
    unit: meta.unit,
    wasteTypeLabel: null,
  }
}

/**
 * Builds the 3-level Product -> Batch -> Act analytics structure from real DB records.
 * Strictly deduplicates acts so identical incidents are never counted twice.
 */
export function buildDefectAnalytics(params: {
  wastageLogs: any[]
  defectLogs: any[]
  inspections: any[]
  incomingActs: any[]
  shopArrivals: any[]
  shopExpenses: any[]
  inventoryBatches?: any[]
  productsCatalog?: Array<{ id: number; name: string; unit?: string | null }>
  translationCatalog?: ProductTranslationCatalogMap
  from?: string
  to?: string
  todayStr?: string
}) {
  const todayStr = params.todayStr || tashkentDate()
  const from = params.from || ''
  const to = params.to && params.to <= todayStr ? params.to : todayStr
  const inRange = (d: string) => Boolean(d && (!from || d >= from) && d <= to && d <= todayStr)

  const records: NormalizedDefectRecord[] = []
  const seenActProductKeys = new Set<string>()
  const loggedTechWasteKeys = new Set<string>()
  const makeDedupeKey = (actNo: string | null | undefined, date: string, canonicalId: string, stage: string, qty: number) =>
    actNo ? `ACT:${actNo.trim().toLowerCase()}:${canonicalId}:${stage}` : `ROW:${date}:${canonicalId}:${stage}:${qty}`

  // Base denominators per product and batch
  const incomingBaseByProduct = new Map<string, number>() // accepted + rejected inspected
  const rawUsedByProduct = new Map<string, number>() // ShopExpense materials / production input
  const storageBaseByProduct = new Map<string, number>() // Batches exposed to storage (when available)
  const batchInfoMap = new Map<string, { receiptDate: string; supplierName: string | null; totalQty: number; unit: string }>()

  for (const b of params.inventoryBatches || []) {
    if (!b.batchNumber || !b.product?.name) continue
    const cls = classifyProductOrUnlinked(b.product.name)
    const bKey = `${cls.canonicalId}::${String(b.batchNumber).trim().toLowerCase()}`
    const recDate = b.receivedAt ? tashkentDate(new Date(b.receivedAt)) : ''
    batchInfoMap.set(bKey, {
      receiptDate: recDate,
      supplierName: b.supplier?.name || null,
      totalQty: b.quantity || 0,
      unit: b.product.unit || cls.unit,
    })
    if (b.quantity > 0) {
      storageBaseByProduct.set(cls.canonicalId, (storageBaseByProduct.get(cls.canonicalId) || 0) + b.quantity)
    }
  }

  for (const arr of params.shopArrivals || []) {
    if (!inRange(arr.date) || !acceptedArrival(arr)) continue
    const cls = classifyProductOrUnlinked(arr.nomenclature || '')
    const qty = realNumber(arr.quantity) || 0
    if (qty > 0) {
      incomingBaseByProduct.set(cls.canonicalId, (incomingBaseByProduct.get(cls.canonicalId) || 0) + qty)
    }
    if (arr.batch && qty > 0) {
      const bKey = `${cls.canonicalId}::${String(arr.batch).trim().toLowerCase()}`
      const prev = batchInfoMap.get(bKey)
      batchInfoMap.set(bKey, {
        receiptDate: prev?.receiptDate || arr.date,
        supplierName: prev?.supplierName || arr.supplier || null,
        totalQty: (prev?.totalQty || 0) + qty,
        unit: cls.unit,
      })
    }
  }

  // IncomingRawMaterialAct inspected quantities (include rejected too!)
  for (const act of params.incomingActs || []) {
    if (!inRange(act.actDate)) continue
    const cls = classifyProductOrUnlinked(act.productName || '')
    const accepted = realNumber(act.acceptedQty ?? act.warehouseKg) || 0
    const rejected = realNumber(act.rejectedQty) || 0
    const totalInsp = accepted + rejected
    if (totalInsp > 0 && !incomingBaseByProduct.has(cls.canonicalId)) {
      // Only use act denominator if ShopArrival didn't already establish it cleanly, or track inspected separately
    }
    if (rejected > 0) {
      const key = makeDedupeKey(act.actNumber, act.actDate, cls.canonicalId, 'INCOMING', rejected)
      if (!seenActProductKeys.has(key)) {
        seenActProductKeys.add(key)
        records.push({
          id: `inc-act-${act.id}`,
          sourceTable: 'Inspection',
          sourceId: act.id,
          actNumber: act.actNumber || null,
          date: act.actDate,
          time: null,
          productId: null,
          canonicalId: cls.canonicalId,
          rawProductName: act.productName || 'Noma’lum',
          category: cls.category,
          unit: cls.unit,
          batchNumber: act.batchNumber || null,
          supplierName: act.supplierName || null,
          stage: 'INCOMING',
          wastageType: 'ACTUAL_DEFECT',
          quantity: rejected,
          baseQuantity: totalInsp > 0 ? totalInsp : null,
          reason: String(act.notes || act.conclusion || '').trim() || 'Sabab ko‘rsatilmagan',
          notes: act.notes || null,
          responsible: act.inspectorName || null,
          approvalStatus: 'RECORDED',
        })
      }
    }
  }

  // Inspections rejected quantities
  for (const insp of params.inspections || []) {
    const dt = insp.inspectionDate ? tashkentDate(new Date(insp.inspectionDate)) : ''
    if (!inRange(dt)) continue
    const prodName = insp.product?.name || ''
    const cls = classifyProductOrUnlinked(prodName)
    const acc = realNumber(insp.acceptedQuantity ?? insp.quantity) || 0
    const rej = realNumber(insp.rejectedQuantity) || 0
    const base = acc + rej
    if (base > 0) {
      incomingBaseByProduct.set(cls.canonicalId, Math.max(incomingBaseByProduct.get(cls.canonicalId) || 0, base))
    }
    if (rej > 0) {
      const actNo = insp.rejectionActNumber || insp.actNumber || null
      const key = makeDedupeKey(actNo, dt, cls.canonicalId, 'INCOMING', rej)
      if (!seenActProductKeys.has(key)) {
        seenActProductKeys.add(key)
        records.push({
          id: `insp-${insp.id}`,
          sourceTable: 'Inspection',
          sourceId: insp.id,
          actNumber: actNo,
          date: dt,
          time: null,
          productId: insp.productId ?? null,
          canonicalId: cls.canonicalId,
          rawProductName: prodName,
          category: cls.category,
          unit: insp.quantityUnit || cls.unit,
          batchNumber: insp.batchNumber || null,
          supplierName: insp.supplier?.name || null,
          stage: 'INCOMING',
          wastageType: 'ACTUAL_DEFECT',
          quantity: rej,
          baseQuantity: base > 0 ? base : null,
          reason: String(insp.rejectionReason || '').trim() || 'Sabab ko‘rsatilmagan',
          notes: insp.notes || null,
          responsible: insp.inspector || null,
          approvalStatus: insp.status || 'RECORDED',
        })
      }
    }
  }

  // ExecutiveWastageLog (Primary structured 3-stage audit source)
  for (const w of params.wastageLogs || []) {
    if (w.isCancelled) continue
    if (!inRange(w.incidentDate)) continue
    const cls = classifyProductOrUnlinked(w.productName || '')
    const stage: DefectStage =
      w.stage === 'INCOMING' ? 'INCOMING' : w.stage === 'STORAGE' ? 'STORAGE' : 'PROCESSING'
    const wastageType: WastageCategory =
      w.wastageType === 'NATURAL_TECH_WASTE' ? 'NATURAL_TECH_WASTE' : 'ACTUAL_DEFECT'
    const qty = realNumber(w.weightKg) || 0
    if (qty <= 0) continue

    const key = makeDedupeKey(w.actNumber, w.incidentDate, cls.canonicalId, stage, qty)
    if (!seenActProductKeys.has(key)) {
      seenActProductKeys.add(key)
      if (wastageType === 'NATURAL_TECH_WASTE') {
        loggedTechWasteKeys.add(`${w.incidentDate}::${cls.canonicalId}`)
      }
      records.push({
        id: `ewl-${w.id}`,
        sourceTable: 'ExecutiveWastageLog',
        sourceId: w.id,
        actNumber: w.actNumber || null,
        date: w.incidentDate,
        time: w.incidentTime || null,
        productId: w.productId ?? null,
        canonicalId: cls.canonicalId,
        rawProductName: w.productName,
        category: cls.category,
        unit: cls.unit,
        batchNumber: w.batchNumber || null,
        supplierName: w.supplierName || null,
        stage,
        wastageType,
        quantity: qty,
        baseQuantity: null,
        reason: String(w.reasonCategory || '').trim() || 'Sabab ko‘rsatilmagan',
        notes: w.detailedComment || null,
        responsible: w.responsiblePersonName || w.reportedByName || w.inspectedByName || null,
        approvalStatus: w.responsibilityStatus || 'RECORDED',
        rawWasteTypeLabel: cls.wasteTypeLabel,
      })
    }
  }

  // DefectLog (if not already duplicated by ExecutiveWastageLog)
  for (const d of params.defectLogs || []) {
    const dt = d.createdAt ? tashkentDate(new Date(d.createdAt)) : ''
    if (!inRange(dt)) continue
    const prodName = d.product?.name || ''
    const cls = classifyProductOrUnlinked(prodName)
    const stage: DefectStage =
      d.location === 'INSPECTION' ? 'INCOMING' : d.location === 'WAREHOUSE' ? 'STORAGE' : 'PROCESSING'
    const qty = realNumber(d.quantity) || 0
    if (qty <= 0) continue

    const key = makeDedupeKey(d.defectNumber, dt, cls.canonicalId, stage, qty)
    if (!seenActProductKeys.has(key)) {
      seenActProductKeys.add(key)
      records.push({
        id: `def-${d.id}`,
        sourceTable: 'DefectLog',
        sourceId: d.id,
        actNumber: d.defectNumber || null,
        date: dt,
        time: null,
        productId: d.productId ?? null,
        canonicalId: cls.canonicalId,
        rawProductName: prodName,
        category: cls.category,
        unit: d.unit || cls.unit,
        batchNumber: d.batchNumber || null,
        supplierName: d.supplier?.name || null,
        stage,
        wastageType: 'ACTUAL_DEFECT',
        quantity: qty,
        baseQuantity: null,
        reason: String(d.reason || '').trim() || 'Sabab ko‘rsatilmagan',
        notes: null,
        responsible: d.responsible || null,
        approvalStatus: d.status || 'RECORDED',
      })
    }
  }

  // Daily production brak → deliveries by FIFO, per product. Arrivals and reports before the period are
  // needed too: the period starts with stock delivered earlier.
  const fifoByDay = new Map<string, FifoDayResult>()
  {
    const lotsByProduct = new Map<string, FifoLot[]>()
    for (const arr of [...(params.shopArrivals || [])].sort((a, b) => String(a.date).localeCompare(String(b.date)) || (a.id ?? 0) - (b.id ?? 0))) {
      if (!arr.date || arr.date > to || !acceptedArrival(arr)) continue
      const qty = realNumber(arr.quantity) || 0
      if (qty <= 0) continue
      const cls = classifyProductOrUnlinked(arr.nomenclature || '')
      const list = lotsByProduct.get(cls.canonicalId) || []
      list.push({ key: `arrival:${arr.id ?? `${arr.date}:${list.length}`}`, date: arr.date, batch: arr.batch ? String(arr.batch).trim() : null, supplier: arr.supplier || null, qty })
      lotsByProduct.set(cls.canonicalId, list)
    }
    const daysByProduct = new Map<string, Array<{ key: string; date: string; rawKg: number; brakKg: number }>>()
    for (const exp of params.shopExpenses || []) {
      if (!exp.date || exp.date > to) continue
      for (const b of dailyBrakOf(exp).items) {
        const cls = classifyProductOrUnlinked(brakTargetName(b))
        if (!lotsByProduct.has(cls.canonicalId)) continue
        const list = daysByProduct.get(cls.canonicalId) || []
        list.push({ key: `${exp.id}::${cls.canonicalId}`, date: exp.date, rawKg: b.rawKg, brakKg: b.brakKg })
        daysByProduct.set(cls.canonicalId, list)
      }
    }
    for (const [canonicalId, days] of daysByProduct) {
      for (const [k, v] of allocateBrakFifo(lotsByProduct.get(canonicalId) || [], days)) fifoByDay.set(k, v)
    }
  }

  // ShopExpense materials, packaging defect keys, and matrix-vs-output technological waste
  for (const exp of params.shopExpenses || []) {
    if (!inRange(exp.date)) continue
    const report = actualDayReport(exp)
    const matMap = (report?.balances?.expense ?? exp.balances?.expense ?? exp.materials) || {}
    const dayMatRawByProduct = new Map<string, number>()

    for (const [keyName, rawVal] of Object.entries(matMap as Record<string, any>)) {
      if (/^(кухня|ошхона|сес)$/i.test(keyName.trim())) continue
      const qty = realNumber(rawVal) || 0
      if (qty <= 0) continue
      const lowerKey = keyName.toLowerCase()
      // defective packaging is read below, per product, from the issues row
      if (isPackagingDefectKey(keyName)) continue
      if (/брак/i.test(lowerKey)) {
        const cls = classifyProductOrUnlinked(keyName)
        const key = makeDedupeKey(`EXP-${exp.id}`, exp.date, cls.canonicalId, 'PROCESSING', qty)
        if (!seenActProductKeys.has(key)) {
          seenActProductKeys.add(key)
          records.push({
            id: `exp-brak-${exp.id}-${cls.canonicalId}`,
            sourceTable: 'ShopExpense',
            sourceId: exp.id,
            actNumber: `SEX-${exp.date}`,
            date: exp.date,
            time: null,
            productId: null,
            canonicalId: cls.canonicalId,
            rawProductName: keyName,
            category: cls.category,
            unit: cls.unit,
            batchNumber: null,
            supplierName: null,
            stage: 'PROCESSING',
            wastageType: 'ACTUAL_DEFECT',
            quantity: qty,
            baseQuantity: null,
            reason: 'Ishlab chiqarish / qadoqlash braki (kunlik hisobot)',
            notes: null,
            responsible: null,
            approvalStatus: report ? 'COMPLETED_DOCUMENT' : 'RECORDED',
          })
        }
      } else {
        const cls = classifyProductOrUnlinked(keyName)
        rawUsedByProduct.set(cls.canonicalId, (rawUsedByProduct.get(cls.canonicalId) || 0) + qty)
        dayMatRawByProduct.set(cls.canonicalId, (dayMatRawByProduct.get(cls.canonicalId) || 0) + qty)
      }
    }

    // Defective packaging of the day (boxes, bags by type): the issues row holds it also on the days the
    // daily report replaces the row's raw materials
    for (const [canonicalId, qty] of packagingDefectsOf([exp.materials as any, matMap as any])) {
      const key = makeDedupeKey(`EXP-${exp.id}`, exp.date, canonicalId, 'PROCESSING', qty)
      if (seenActProductKeys.has(key)) continue
      seenActProductKeys.add(key)
      const meta = resolveProductMeta(canonicalId)
      records.push({
        id: `exp-brak-${exp.id}-${canonicalId}`,
        sourceTable: 'ShopExpense',
        sourceId: exp.id,
        actNumber: `SEX-${exp.date}`,
        date: exp.date,
        time: null,
        productId: null,
        canonicalId,
        rawProductName: PACKAGING_DEFECTS.find((f) => f.canonicalId === canonicalId)?.aliases[0] || meta.ru || canonicalId,
        category: 'SECONDARY',
        unit: 'dona',
        batchNumber: null,
        supplierName: null,
        stage: 'PROCESSING',
        wastageType: 'ACTUAL_DEFECT',
        quantity: qty,
        baseQuantity: null,
        reason: 'Qadoq braki (kunlik chiqim)',
        notes: null,
        responsible: null,
        approvalStatus: report ? 'COMPLETED_DOCUMENT' : 'RECORDED',
      })
    }

    // Daily brak of the production report ("% Брака"): raw material used − finished product, per product.
    // This is the workbook's own brak, so it is counted as production brak (not as "natural" waste).
    const { useReport, items: dayBrak } = dailyBrakOf(exp)
    for (const b of dayBrak) {
      const targetName = brakTargetName(b)
      const cls = classifyProductOrUnlinked(targetName)
      const existingMatQty = dayMatRawByProduct.get(cls.canonicalId) || 0
      if (b.rawKg > existingMatQty) {
        rawUsedByProduct.set(cls.canonicalId, (rawUsedByProduct.get(cls.canonicalId) || 0) + roundTo(dec(b.rawKg).minus(dec(existingMatQty)).toNumber(), 4))
        dayMatRawByProduct.set(cls.canonicalId, b.rawKg)
      }
      if (loggedTechWasteKeys.has(`${exp.date}::${cls.canonicalId}`)) continue
      const key = makeDedupeKey(`EXP-BRAK-${exp.id}`, exp.date, cls.canonicalId, 'PROCESSING', b.brakKg)
      if (seenActProductKeys.has(key)) continue
      seenActProductKeys.add(key)
      const reason = `Kunlik brak: xomashyo ${b.rawKg} kg − tayyor mahsulot ${b.outputKg} kg = ${b.brakPercent}%${b.norm ? ` (me'yor ${b.norm}%)` : ''}`
      const fifo = fifoByDay.get(`${exp.id}::${cls.canonicalId}`)
      if (fifo && fifo.portions.length) {
        // one record per delivery the day's raw material came from (FIFO); what no delivery covers stays batchless
        for (const p of fifo.portions) {
          records.push({
            id: `exp-tech-${exp.id}-${cls.canonicalId}-${p.lot.key}`,
            sourceTable: 'ShopExpense',
            sourceId: exp.id,
            actNumber: `SEX-${exp.date}`,
            date: exp.date,
            time: null,
            productId: null,
            canonicalId: cls.canonicalId,
            rawProductName: targetName,
            category: cls.category,
            unit: 'kg',
            batchNumber: p.lot.batch,
            supplierName: p.lot.supplier,
            stage: 'PROCESSING',
            wastageType: 'ACTUAL_DEFECT',
            quantity: p.brakKg,
            baseQuantity: p.kg,
            reason,
            notes: null,
            responsible: null,
            approvalStatus: useReport ? 'COMPLETED_DOCUMENT' : 'RECORDED',
            fifoLot: { key: p.lot.key, date: p.lot.date, qty: p.lot.qty },
          })
        }
        if (fifo.unallocatedKg <= 0) continue
      }
      records.push({
        id: `exp-tech-${exp.id}-${cls.canonicalId}`,
        sourceTable: 'ShopExpense',
        sourceId: exp.id,
        actNumber: `SEX-${exp.date}`,
        date: exp.date,
        time: null,
        productId: null,
        canonicalId: cls.canonicalId,
        rawProductName: targetName,
        category: cls.category,
        unit: 'kg',
        batchNumber: null,
        supplierName: null,
        stage: 'PROCESSING',
        wastageType: 'ACTUAL_DEFECT',
        quantity: fifo && fifo.portions.length ? fifo.unallocatedBrakKg : b.brakKg,
        baseQuantity: fifo && fifo.portions.length ? fifo.unallocatedKg : b.rawKg,
        reason,
        notes: null,
        responsible: null,
        approvalStatus: useReport ? 'COMPLETED_DOCUMENT' : 'RECORDED',
      })
    }
  }

  // Group records strictly by canonicalId (Product Level 1)
  const productGroups = new Map<string, NormalizedDefectRecord[]>()
  for (const r of records) {
    const arr = productGroups.get(r.canonicalId) || []
    arr.push(r)
    productGroups.set(r.canonicalId, arr)
  }

  const level1Products: DefectLevel1Product[] = [...productGroups.entries()].map(([canonicalId, recs]) => {
    const first = recs[0]
    const catalogProd = params.productsCatalog?.find(
      (p) => (first.productId && p.id === first.productId) || resolveProductMeta(p.name).canonicalId === canonicalId
    )
    const names =
      canonicalId === 'UNLINKED_PRODUCT'
        ? {
            uz: 'Mahsuloti aniqlanmagan (umumiy chiqindi)',
            ru: 'Продукт не определен (общие отходы)',
            en: 'Unlinked Product (General Waste)',
          }
        : resolveAllProductNames({
            productId: first.productId ?? catalogProd?.id ?? null,
            rawName: catalogProd?.name || first.rawProductName,
            catalogMap: params.translationCatalog,
          })

    const inspectedIncomingQty = roundTo(incomingBaseByProduct.get(canonicalId) || 0, 2)
    const rawUsedQty = roundTo(rawUsedByProduct.get(canonicalId) || 0, 2)
    const storageExposedQty = storageBaseByProduct.has(canonicalId)
      ? roundTo(storageBaseByProduct.get(canonicalId)!, 2)
      : null

    let incomingDefectQty = 0
    let storageDefectQty = 0
    let productionDefectQty = 0
    let techWasteQty = 0

    // Level 2: Group by Batch
    const batchGroups = new Map<string, NormalizedDefectRecord[]>()
    for (const r of recs) {
      if (r.wastageType === 'NATURAL_TECH_WASTE') {
        techWasteQty = dec(techWasteQty).plus(r.quantity).toNumber()
      } else if (r.stage === 'INCOMING') {
        incomingDefectQty = dec(incomingDefectQty).plus(r.quantity).toNumber()
      } else if (r.stage === 'STORAGE') {
        storageDefectQty = dec(storageDefectQty).plus(r.quantity).toNumber()
      } else {
        productionDefectQty = dec(productionDefectQty).plus(r.quantity).toNumber()
      }

      const cleanBatch = r.batchNumber ? r.batchNumber.trim() : ''
      // Do NOT merge batchless records into a giant artificial '__NO_BATCH__' bucket: each batchless
      // act (a shop report day, a waste act) is its own row with its own base and act number; the brak and
      // the tech waste of the same act stay together.
      const bKey = r.fifoLot ? `FIFO::${r.fifoLot.key}` : cleanBatch || `__NO_BATCH__::${r.actNumber || `${r.date}::${r.sourceTable}:${r.sourceId}`}`
      const bArr = batchGroups.get(bKey) || []
      bArr.push(r)
      batchGroups.set(bKey, bArr)
    }

    const batches: DefectLevel2Batch[] = [...batchGroups.entries()].map(([bKey, bRecs]) => {
      const fifoLot = bRecs[0]?.fifoLot || null
      const fifoBatch = fifoLot ? bRecs[0].batchNumber : null
      const hasBatch = fifoLot ? Boolean(fifoBatch) : !bKey.startsWith('__NO_BATCH__::')
      const batchDisplay = fifoLot ? fifoBatch : hasBatch ? bKey : null
      const info = fifoLot
        ? { receiptDate: fifoLot.date, supplierName: bRecs[0].supplierName, totalQty: fifoLot.qty, unit: first.unit }
        : hasBatch
          ? batchInfoMap.get(`${canonicalId}::${bKey.toLowerCase()}`)
          : undefined
      let bIn = 0
      let bStor = 0
      let bProd = 0
      let bTech = 0
      const actNumbers = new Set<string>()
      const reasons = new Set<string>()
      const responsibles = new Set<string>()
      const suppliers = new Set<string>()

      const acts: DefectLevel3Act[] = bRecs
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((r) => {
          if (r.wastageType === 'NATURAL_TECH_WASTE') bTech = dec(bTech).plus(r.quantity).toNumber()
          else if (r.stage === 'INCOMING') bIn = dec(bIn).plus(r.quantity).toNumber()
          else if (r.stage === 'STORAGE') bStor = dec(bStor).plus(r.quantity).toNumber()
          else bProd = dec(bProd).plus(r.quantity).toNumber()

          if (r.actNumber) actNumbers.add(r.actNumber)
          if (r.reason) reasons.add(r.reason)
          if (r.responsible) responsibles.add(r.responsible)
          if (r.supplierName) suppliers.add(r.supplierName)

          const actBase = r.baseQuantity ?? info?.totalQty ?? null
          const actPct = actBase && actBase > 0 ? roundTo(dec(r.quantity).div(dec(actBase)).times(100).toNumber(), 2) : null

          return {
            id: r.id,
            date: r.date,
            time: r.time,
            actNumber: r.actNumber,
            productName: names.uz,
            batchNumber: batchDisplay,
            stage: r.stage,
            wastageType: r.wastageType,
            baseQty: actBase,
            defectQty: roundTo(r.quantity, 2),
            defectPercent: actPct,
            unit: r.unit,
            reason: r.reason || 'Sabab ko‘rsatilmagan',
            notes: r.notes,
            responsible: r.responsible,
            approvalStatus: r.approvalStatus,
            sourceRef: `${r.sourceTable}:${r.sourceId}`,
          }
        })

      const totalBatchDefect = dec(bIn).plus(bStor).plus(bProd).toNumber()
      const summedActBase = (() => {
        const baseByDoc = new Map<string, number>()
        for (const r of bRecs) {
          if (r.baseQuantity != null && r.baseQuantity > 0) {
            const docKey = `${r.date}::${r.sourceTable}::${r.sourceId}`
            if (!baseByDoc.has(docKey)) {
              baseByDoc.set(docKey, r.baseQuantity)
            }
          }
        }
        if (baseByDoc.size === 0) return null
        return [...baseByDoc.values()].reduce((acc, v) => dec(acc).plus(v).toNumber(), 0)
      })()
      const batchTotalQty = info?.totalQty ?? summedActBase ?? null
      // a FIFO batch's brak is measured against the kg of it the reports used, not the whole delivery
      const rateBase = fifoLot ? summedActBase : batchTotalQty
      const defectRatePercent =
        rateBase && rateBase > 0
          ? roundTo(dec(totalBatchDefect).div(dec(rateBase)).times(100).toNumber(), 2)
          : null

      return {
        batchKey: bKey,
        batchNumber: batchDisplay,
        hasBatchNumber: hasBatch,
        receiptDate: info?.receiptDate || bRecs[0]?.date || null,
        actNumbers: [...actNumbers],
        supplierName: info?.supplierName || [...suppliers][0] || null,
        batchTotalQty: batchTotalQty !== null ? roundTo(batchTotalQty, 2) : null,
        unit: first.unit,
        incomingDefectQty: roundTo(bIn, 2),
        storageDefectQty: roundTo(bStor, 2),
        productionDefectQty: roundTo(bProd, 2),
        techWasteQty: roundTo(bTech, 2),
        totalDefectQty: roundTo(totalBatchDefect, 2),
        defectRatePercent,
        consumedQty: fifoLot && summedActBase != null ? roundTo(summedActBase, 2) : null,
        fifo: Boolean(fifoLot),
        reasons: [...reasons],
        responsiblePersons: [...responsibles],
        acts,
      }
    }).sort((a, b) => String(b.receiptDate || '').localeCompare(String(a.receiptDate || '')) || b.totalDefectQty - a.totalDefectQty)

    const highestBatch = batches
      .map((b) => b.defectRatePercent)
      .filter((r): r is number => r !== null)
      .sort((a, b) => b - a)[0] ?? null

    const totalConfirmedDefectQty = roundTo(dec(incomingDefectQty).plus(storageDefectQty).plus(productionDefectQty).toNumber(), 2)
    const relevantBaseQty = Math.max(inspectedIncomingQty, rawUsedQty)

    return {
      canonicalId,
      productId: first.productId ?? catalogProd?.id ?? null,
      nameUz: names.uz,
      nameRu: names.ru,
      nameEn: names.en,
      rawName: first.rawProductName,
      category: first.category,
      unit: first.unit,
      inspectedIncomingQty,
      rawUsedQty,
      storageExposedQty,
      relevantBaseQty,
      incomingDefectQty: roundTo(incomingDefectQty, 2),
      incomingDefectRate: calculateIncomingDefectRate({
        rejectedQty: incomingDefectQty,
        acceptedQty: Math.max(0, inspectedIncomingQty - incomingDefectQty),
        totalInspectedQty: inspectedIncomingQty,
      }),
      storageDefectQty: roundTo(storageDefectQty, 2),
      storageDefectRate: calculateStorageDefectRate({
        storageDefectQty,
        exposedQty: storageExposedQty,
      }),
      productionDefectQty: roundTo(productionDefectQty, 2),
      productionDefectRate: calculateProductionDefectRate({
        defectQty: productionDefectQty,
        rawInputQty: rawUsedQty,
      }),
      techWasteQty: roundTo(techWasteQty, 2),
      techWasteRate: calculateTechWasteRate({
        techWasteQty,
        rawInputQty: rawUsedQty,
      }),
      totalConfirmedDefectQty,
      actsCount: recs.length,
      batchCount: batches.filter((b) => b.hasBatchNumber).length,
      highestDefectBatchRate: highestBatch,
      batches,
    }
  }).sort((a, b) => b.totalConfirmedDefectQty + b.techWasteQty - (a.totalConfirmedDefectQty + a.techWasteQty))

  // Stage-separated overall KPIs (weighted strictly by stage denominator, separated by unit!)
  const kgProducts = level1Products.filter((p) => p.unit === 'kg')
  const incomingKgRate = calculateWeightedDefectRate(
    kgProducts.map((p) => ({ defectQty: p.incomingDefectQty, baseQty: p.inspectedIncomingQty }))
  )
  const productionKgRate = calculateWeightedDefectRate(
    kgProducts.map((p) => ({ defectQty: p.productionDefectQty, baseQty: p.rawUsedQty }))
  )
  const techWasteKgRate = calculateWeightedDefectRate(
    kgProducts.map((p) => ({ defectQty: p.techWasteQty, baseQty: p.rawUsedQty }))
  )
  const storageKgRate = calculateWeightedDefectRate(
    kgProducts.map((p) => ({ defectQty: p.storageDefectQty, baseQty: p.storageExposedQty }))
  )

  const sumField = (arr: DefectLevel1Product[], fn: (p: DefectLevel1Product) => number) =>
    roundTo(arr.reduce((s, p) => dec(s).plus(fn(p)).toNumber(), 0), 2)

  const donaProducts = level1Products.filter((p) => p.unit === 'dona')

  return {
    selectedPeriod: { from: from || null, to },
    kpis: {
      kg: {
        incomingDefectQty: sumField(kgProducts, (p) => p.incomingDefectQty),
        incomingBaseQty: sumField(kgProducts, (p) => p.inspectedIncomingQty),
        incomingDefectRate: incomingKgRate,
        productionDefectQty: sumField(kgProducts, (p) => p.productionDefectQty),
        productionBaseQty: sumField(kgProducts, (p) => p.rawUsedQty),
        productionDefectRate: productionKgRate,
        techWasteQty: sumField(kgProducts, (p) => p.techWasteQty),
        techWasteRate: techWasteKgRate,
        storageDefectQty: sumField(kgProducts, (p) => p.storageDefectQty),
        storageBaseQty: sumField(kgProducts, (p) => p.storageExposedQty || 0),
        storageDefectRate: storageKgRate,
        totalConfirmedDefectQty: sumField(kgProducts, (p) => p.totalConfirmedDefectQty),
      },
      dona: {
        totalDefectQty: sumField(donaProducts, (p) => p.totalConfirmedDefectQty),
        actsCount: donaProducts.reduce((s, p) => s + p.actsCount, 0),
      },
      totalActsCount: records.length,
    },
    products: level1Products,
    totalRecords: records.length,
  }
}
