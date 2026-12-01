import { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { generateCollisionSafeDocNumber } from './idempotencyGuard'
import { loadPurchaseOrdersEnriched, linkReceiptToPoLine } from './supplyProcurementService'
import { resolveProductMeta } from './productTaxonomy'
import { resolveAllProductNames } from './productI18n'
import { loadProductTranslationCatalog } from './productTranslationsStore'
import { tashkentDate } from './reportPeriod'

export const DIGITAL_DOCUMENTS_KEY = 'ERP_DIGITAL_DOCUMENTS_V1'

export type DigitalDocumentType =
  | 'PURCHASE_REQUEST'
  | 'PURCHASE_ORDER'
  | 'INCOMING_WAYBILL'
  | 'RECEIVING_ACT'
  | 'OUTGOING_WAYBILL'
  | 'WAREHOUSE_TRANSFER'
  | 'PRODUCTION_REPORT'
  | 'DEFECT_ACT'
  | 'WASTE_ACT'
  | 'STOCKTAKE_ACT'
  | 'RETURN_DOCUMENT'

export type DigitalDocumentStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'POSTED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'REVERSED'

export interface DigitalDocumentLine {
  lineNo: number
  sourceLineId?: string | null
  productId: number | null
  canonicalId: string
  productNameUz: string
  productNameRu: string
  productNameEn: string
  batchNumber?: string | null
  warehouseId?: number | null
  plannedQuantity?: number | null
  actualQuantity: number
  rejectedQuantity?: number
  unit: string
  unitPrice?: number | null
  lineAmount?: number | null
  movementType: 'IN' | 'OUT' | 'TRANSFER_OUT' | 'TRANSFER_IN' | 'DEFECT' | 'WASTE' | 'ADJUSTMENT' | 'INFO'
  notes?: string | null
}

export interface DigitalDocumentRecord {
  id: string
  docNumber: string
  docType: DigitalDocumentType
  status: DigitalDocumentStatus
  effectiveDate: string
  warehouseId: number | null
  warehouseName: string | null
  supplierId: number | null
  supplierName: string | null
  sourceTable: string | null
  sourceId: string | number | null
  relatedDocuments: Array<{ type: string; id: string | number; docNumber?: string }>
  linkedReceiptIds: string[]
  currency: string
  totalAmount: number | null
  reason: string
  notes: string | null
  idempotencyKey: string | null
  version: number
  createdAt: string
  createdById: number | null
  createdByName: string
  approvedById: number | null
  approvedByName: string | null
  approvedAt: string | null
  postedAt: string | null
  postedByName: string | null
  reversedAt: string | null
  reversedByName: string | null
  reversalReason: string | null
  lines: DigitalDocumentLine[]
  auditHistory: Array<{
    timestamp: string
    actorName: string
    actorId: number | null
    action: string
    previousStatus: DigitalDocumentStatus | null
    newStatus: DigitalDocumentStatus
    reason?: string | null
  }>
}

const dec = (n: number) => new Prisma.Decimal(String(n))
const roundTo = (n: number, places = 2) => dec(n).toDecimalPlaces(places).toNumber()

const DOC_PREFIX_MAP: Record<DigitalDocumentType, string> = {
  PURCHASE_REQUEST: 'PR',
  PURCHASE_ORDER: 'PO',
  INCOMING_WAYBILL: 'NAK-IN',
  RECEIVING_ACT: 'ACT-REC',
  OUTGOING_WAYBILL: 'NAK-OUT',
  WAREHOUSE_TRANSFER: 'TRF',
  PRODUCTION_REPORT: 'PRD-REP',
  DEFECT_ACT: 'BRK',
  WASTE_ACT: 'WST',
  STOCKTAKE_ACT: 'INV',
  RETURN_DOCUMENT: 'RET',
}

export async function loadDigitalDocuments(): Promise<DigitalDocumentRecord[]> {
  try {
    const row = await prisma.setting.findUnique({ where: { key: DIGITAL_DOCUMENTS_KEY }, select: { value: true } })
    if (!row?.value) return []
    const parsed = JSON.parse(row.value)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export async function getDigitalDocumentById(idOrNumber: string): Promise<DigitalDocumentRecord | null> {
  const docs = await loadDigitalDocuments()
  return docs.find((d) => d.id === idOrNumber || d.docNumber === idOrNumber) || null
}

/**
 * Pure lifecycle state guard: enforces DRAFT -> SUBMITTED -> APPROVED -> POSTED
 * and strict immutability of POSTED documents against direct edits/deletes.
 */
export function validateDigitalDocTransition(params: {
  currentStatus: DigitalDocumentStatus
  action: 'SUBMIT' | 'APPROVE' | 'POST' | 'REJECT' | 'CANCEL' | 'REVERSE' | 'EDIT'
}): DigitalDocumentStatus {
  const { currentStatus, action } = params
  if (action === 'EDIT') {
    if (currentStatus === 'POSTED' || currentStatus === 'REVERSED' || currentStatus === 'CANCELLED') {
      throw new Error(`IMMUTABLE_DOCUMENT:${currentStatus}`)
    }
    return currentStatus
  }
  if (action === 'SUBMIT') {
    if (currentStatus !== 'DRAFT') throw new Error(`INVALID_TRANSITION:${currentStatus}->SUBMITTED`)
    return 'SUBMITTED'
  }
  if (action === 'APPROVE') {
    if (currentStatus === 'APPROVED') throw new Error('ALREADY_APPROVED_CONFLICT')
    if (!['DRAFT', 'SUBMITTED'].includes(currentStatus)) {
      throw new Error(`INVALID_TRANSITION:${currentStatus}->APPROVED`)
    }
    return 'APPROVED'
  }
  if (action === 'POST') {
    if (currentStatus === 'POSTED') throw new Error('ALREADY_POSTED_CONFLICT')
    if (currentStatus !== 'APPROVED') {
      throw new Error(`MUST_BE_APPROVED_BEFORE_POST:${currentStatus}`)
    }
    return 'POSTED'
  }
  if (action === 'REJECT') {
    if (!['DRAFT', 'SUBMITTED'].includes(currentStatus)) {
      throw new Error(`INVALID_TRANSITION:${currentStatus}->REJECTED`)
    }
    return 'REJECTED'
  }
  if (action === 'CANCEL') {
    if (currentStatus === 'POSTED' || currentStatus === 'REVERSED' || currentStatus === 'CANCELLED') {
      throw new Error(`CANNOT_CANCEL_POSTED_USE_REVERSE:${currentStatus}`)
    }
    return 'CANCELLED'
  }
  if (action === 'REVERSE') {
    if (currentStatus === 'REVERSED') throw new Error('ALREADY_REVERSED')
    if (currentStatus !== 'POSTED') throw new Error(`ONLY_POSTED_CAN_REVERSED:${currentStatus}`)
    return 'REVERSED'
  }
  throw new Error('UNKNOWN_ACTION')
}

export async function createDigitalDocument(params: {
  docType: DigitalDocumentType
  effectiveDate?: string
  warehouseId?: number | null
  supplierId?: number | null
  sourceTable?: string | null
  sourceId?: string | number | null
  fromPoId?: number | null
  currency?: string
  reason?: string
  notes?: string | null
  idempotencyKey?: string | null
  lines?: Array<{
    productId: number | null
    batchNumber?: string | null
    plannedQuantity?: number | null
    actualQuantity: number
    rejectedQuantity?: number
    unit?: string
    unitPrice?: number | null
    sourceLineId?: string | null
    movementType?: DigitalDocumentLine['movementType']
    notes?: string | null
  }>
  actor: { id?: number | null; name: string }
}): Promise<{ doc: DigitalDocumentRecord; duplicate: boolean }> {
  const todayStr = tashkentDate()
  const effDate = params.effectiveDate && /^\d{4}-\d{2}-\d{2}$/.test(params.effectiveDate)
    ? params.effectiveDate
    : todayStr

  const [existingDocs, translationCatalog, warehouses, products] = await Promise.all([
    loadDigitalDocuments(),
    loadProductTranslationCatalog(),
    prisma.warehouse.findMany({ select: { id: true, name: true } }),
    prisma.product.findMany({ select: { id: true, name: true, unit: true } }),
  ])

  if (params.idempotencyKey) {
    const dup = existingDocs.find((d) => d.idempotencyKey === params.idempotencyKey)
    if (dup) return { doc: dup, duplicate: true }
  }

  let resolvedSupplierId = params.supplierId ?? null
  let resolvedSupplierName: string | null = null
  let resolvedWarehouseId = params.warehouseId ?? null
  let resolvedCurrency = String(params.currency || 'UZS').toUpperCase()
  let resolvedSourceTable = params.sourceTable || null
  let resolvedSourceId: string | number | null = params.sourceId ?? null
  const relatedDocs: DigitalDocumentRecord['relatedDocuments'] = []
  let draftLines: DigitalDocumentLine[] = []

  // Auto-populate Electronic Nakladnoy from an existing Purchase Order (eliminate manual re-entry!)
  if (params.fromPoId) {
    const pos = await loadPurchaseOrdersEnriched(todayStr)
    const po = pos.find((p: any) => p.id === Number(params.fromPoId))
    if (!po) throw new Error('PO_NOT_FOUND')
    if (po.status === 'CANCELLED') throw new Error('PO_IS_CANCELLED')

    resolvedSupplierId = po.supplierId
    resolvedSupplierName = po.supplierName
    resolvedWarehouseId = resolvedWarehouseId ?? po.warehouseId ?? warehouses[0]?.id ?? null
    resolvedCurrency = po.currency
    resolvedSourceTable = 'PurchaseOrder'
    resolvedSourceId = po.id
    relatedDocs.push({ type: 'PURCHASE_ORDER', id: po.id, docNumber: po.poNumber })
    if (po.prNumber) {
      relatedDocs.push({ type: 'PURCHASE_REQUEST', id: po.purchaseRequestId || po.prNumber, docNumber: po.prNumber })
    }

    draftLines = po.lines.map((l: any, idx: number) => {
      const overrideLine = params.lines?.find((ov) => ov.productId === l.productId || ov.sourceLineId === String(l.id))
      const actualQty = overrideLine?.actualQuantity ?? l.openQuantity
      const rejQty = overrideLine?.rejectedQuantity ?? 0
      const uPrice = overrideLine?.unitPrice ?? l.unitPrice
      const names = resolveAllProductNames({
        productId: l.productId,
        rawName: l.nameRu || l.nameUz,
        catalogMap: translationCatalog,
      })
      return {
        lineNo: idx + 1,
        sourceLineId: `PO_ITEM:${l.id}`,
        productId: l.productId,
        canonicalId: l.canonicalId,
        productNameUz: names.uz,
        productNameRu: names.ru,
        productNameEn: names.en,
        batchNumber: overrideLine?.batchNumber || null,
        warehouseId: resolvedWarehouseId,
        plannedQuantity: l.openQuantity,
        actualQuantity: roundTo(actualQty, 4),
        rejectedQuantity: roundTo(rejQty, 4),
        unit: l.unit,
        unitPrice: uPrice,
        lineAmount: uPrice != null ? roundTo(dec(actualQty).times(dec(uPrice)).toNumber(), 2) : null,
        movementType: 'IN',
        notes: overrideLine?.notes || null,
      }
    })
  } else {
    if (!params.lines || params.lines.length === 0) {
      throw new Error('AT_LEAST_ONE_LINE_REQUIRED')
    }
    const prodMap = new Map(products.map((p) => [p.id, p]))
    if (resolvedSupplierId) {
      const sup = await prisma.supplier.findUnique({ where: { id: resolvedSupplierId }, select: { name: true } })
      resolvedSupplierName = sup?.name || null
    }

    draftLines = params.lines.map((l, idx) => {
      const prod = l.productId ? prodMap.get(Number(l.productId)) : null
      if (l.productId && !prod) throw new Error(`PRODUCT_NOT_FOUND:${l.productId}`)
      const actualQty = Number(l.actualQuantity)
      if (!Number.isFinite(actualQty) || actualQty <= 0) throw new Error('INVALID_QUANTITY')
      const names = resolveAllProductNames({
        productId: prod?.id ?? null,
        rawName: prod?.name || 'Noma’lum mahsulot',
        catalogMap: translationCatalog,
      })
      const uPrice = l.unitPrice != null && Number.isFinite(Number(l.unitPrice)) ? Number(l.unitPrice) : null
      return {
        lineNo: idx + 1,
        sourceLineId: l.sourceLineId || null,
        productId: prod?.id ?? null,
        canonicalId: resolveProductMeta(prod?.name || '').canonicalId,
        productNameUz: names.uz,
        productNameRu: names.ru,
        productNameEn: names.en,
        batchNumber: l.batchNumber || null,
        warehouseId: resolvedWarehouseId,
        plannedQuantity: l.plannedQuantity != null ? roundTo(Number(l.plannedQuantity), 4) : null,
        actualQuantity: roundTo(actualQty, 4),
        rejectedQuantity: roundTo(Math.max(0, Number(l.rejectedQuantity || 0)), 4),
        unit: l.unit || prod?.unit || 'kg',
        unitPrice: uPrice,
        lineAmount: uPrice != null ? roundTo(dec(actualQty).times(dec(uPrice)).toNumber(), 2) : null,
        movementType:
          l.movementType ||
          (params.docType === 'INCOMING_WAYBILL' || params.docType === 'RECEIVING_ACT'
            ? 'IN'
            : params.docType === 'DEFECT_ACT'
              ? 'DEFECT'
              : params.docType === 'WASTE_ACT'
                ? 'WASTE'
                : 'OUT'),
        notes: l.notes || null,
      }
    })
  }

  const wh = resolvedWarehouseId ? warehouses.find((w) => w.id === resolvedWarehouseId) : null
  const totalAmount = draftLines.every((l) => l.lineAmount != null)
    ? roundTo(draftLines.reduce((s, l) => dec(s).plus(dec(l.lineAmount || 0)).toNumber(), 0), 2)
    : null

  const nowIso = new Date().toISOString()
  const docNumber = generateCollisionSafeDocNumber(DOC_PREFIX_MAP[params.docType], effDate, existingDocs.length + 1)

  const doc: DigitalDocumentRecord = {
    id: `doc_${Date.now()}_${docNumber}`,
    docNumber,
    docType: params.docType,
    status: 'DRAFT',
    effectiveDate: effDate,
    warehouseId: resolvedWarehouseId,
    warehouseName: wh?.name || null,
    supplierId: resolvedSupplierId,
    supplierName: resolvedSupplierName,
    sourceTable: resolvedSourceTable,
    sourceId: resolvedSourceId,
    relatedDocuments: relatedDocs,
    linkedReceiptIds: [],
    currency: resolvedCurrency,
    totalAmount,
    reason: params.reason?.trim() || `${params.docType} hujjati`,
    notes: params.notes?.trim() || null,
    idempotencyKey: params.idempotencyKey || null,
    version: 1,
    createdAt: nowIso,
    createdById: params.actor.id ?? null,
    createdByName: params.actor.name,
    approvedById: null,
    approvedByName: null,
    approvedAt: null,
    postedAt: null,
    postedByName: null,
    reversedAt: null,
    reversedByName: null,
    reversalReason: null,
    lines: draftLines,
    auditHistory: [
      {
        timestamp: nowIso,
        actorName: params.actor.name,
        actorId: params.actor.id ?? null,
        action: 'CREATE_DRAFT',
        previousStatus: null,
        newStatus: 'DRAFT',
        reason: params.reason || null,
      },
    ],
  }

  await prisma.$transaction(async (tx) => {
    const nextList = [doc, ...existingDocs]
    await tx.setting.upsert({
      where: { key: DIGITAL_DOCUMENTS_KEY },
      create: { key: DIGITAL_DOCUMENTS_KEY, value: JSON.stringify(nextList), category: 'documents' },
      update: { value: JSON.stringify(nextList), category: 'documents' },
    })
    await tx.auditLog.create({
      data: {
        tableName: 'DigitalDocument',
        operation: 'INSERT',
        oldValues: null,
        newValues: JSON.stringify({ docNumber: doc.docNumber, docType: doc.docType, actorName: params.actor.name }),
        changedByUserId: params.actor.id ?? null,
      },
    })
  })

  return { doc, duplicate: false }
}

export async function transitionDigitalDocument(params: {
  id: string
  action: 'SUBMIT' | 'APPROVE' | 'POST' | 'REJECT' | 'CANCEL' | 'REVERSE'
  expectedVersion?: number
  reason?: string | null
  actor: { id?: number | null; name: string }
}): Promise<DigitalDocumentRecord> {
  const docs = await loadDigitalDocuments()
  const idx = docs.findIndex((d) => d.id === params.id || d.docNumber === params.id)
  if (idx === -1) throw new Error('DOCUMENT_NOT_FOUND')

  const cur = docs[idx]
  if (params.expectedVersion !== undefined && cur.version !== params.expectedVersion) {
    throw new Error('VERSION_CONFLICT')
  }

  const nextStatus = validateDigitalDocTransition({
    currentStatus: cur.status,
    action: params.action,
  })

  if (params.action === 'REVERSE' && !params.reason?.trim()) {
    throw new Error('REVERSAL_REASON_REQUIRED')
  }

  const nowIso = new Date().toISOString()
  const next: DigitalDocumentRecord = {
    ...cur,
    status: nextStatus,
    version: cur.version + 1,
    auditHistory: [
      ...cur.auditHistory,
      {
        timestamp: nowIso,
        actorName: params.actor.name,
        actorId: params.actor.id ?? null,
        action: params.action,
        previousStatus: cur.status,
        newStatus: nextStatus,
        reason: params.reason || null,
      },
    ],
  }

  if (params.action === 'APPROVE') {
    next.approvedById = params.actor.id ?? null
    next.approvedByName = params.actor.name
    next.approvedAt = nowIso
  }

  if (params.action === 'REVERSE') {
    next.reversedAt = nowIso
    next.reversedByName = params.actor.name
    next.reversalReason = params.reason!.trim()
  }

  // Atomic posting: if INCOMING_WAYBILL is linked to a PurchaseOrder, create idempotent receipt + ShopArrival for accepted qty only
  if (params.action === 'POST') {
    next.postedAt = nowIso
    next.postedByName = params.actor.name

    if (cur.docType === 'INCOMING_WAYBILL' && cur.sourceTable === 'PurchaseOrder' && cur.sourceId) {
      const poId = Number(cur.sourceId)
      for (const line of cur.lines) {
        if (line.sourceLineId?.startsWith('PO_ITEM:')) {
          const itemId = Number(line.sourceLineId.replace('PO_ITEM:', ''))
          if (itemId > 0 && line.actualQuantity > 0) {
            const linked = await linkReceiptToPoLine({
              purchaseOrderId: poId,
              purchaseOrderItemId: itemId,
              sourceTable: 'PO_RECEIPT',
              actNumber: cur.docNumber,
              batchNumber: line.batchNumber || `${cur.docNumber}-L${line.lineNo}`,
              deliveredQuantity: dec(line.actualQuantity).plus(dec(line.rejectedQuantity || 0)).toNumber(),
              acceptedQuantity: line.actualQuantity,
              rejectedQuantity: line.rejectedQuantity || 0,
              actualUnitPrice: line.unitPrice ?? null,
              receiptDate: cur.effectiveDate,
              createShopArrivalIfMissing: true,
              idempotencyKey: `DOCPOST:${cur.id}:L${line.lineNo}`,
              actor: params.actor,
            })
            next.linkedReceiptIds = [...new Set([...next.linkedReceiptIds, linked.link.linkId])]
          }
        }
      }
    }
  }

  docs[idx] = next
  await prisma.$transaction(async (tx) => {
    await tx.setting.upsert({
      where: { key: DIGITAL_DOCUMENTS_KEY },
      create: { key: DIGITAL_DOCUMENTS_KEY, value: JSON.stringify(docs), category: 'documents' },
      update: { value: JSON.stringify(docs), category: 'documents' },
    })
    await tx.auditLog.create({
      data: {
        tableName: 'DigitalDocument',
        operation: params.action,
        oldValues: JSON.stringify({ status: cur.status, version: cur.version }),
        newValues: JSON.stringify({ docNumber: cur.docNumber, status: nextStatus, version: next.version, reason: params.reason || null, actorName: params.actor.name }),
        changedByUserId: params.actor.id ?? null,
      },
    })
  })

  return next
}
