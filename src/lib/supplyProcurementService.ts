import { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { tashkentDate } from './reportPeriod'
import { resolveProductMeta } from './productTaxonomy'
import { resolveAllProductNames } from './productI18n'
import { loadProductTranslationCatalog } from './productTranslationsStore'

export const SUPPLY_PR_KEY = 'SUPPLY_PURCHASE_REQUESTS_V1'
export const SUPPLY_PO_META_KEY = 'SUPPLY_PO_META_V1'
export const SUPPLY_SUPPLIER_CATALOG_KEY = 'SUPPLY_SUPPLIER_CATALOG_V1'

export type PrStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'ORDERED' | 'CLOSED' | 'CANCELLED'
export type PoStatus = 'DRAFT' | 'APPROVED' | 'ORDERED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED'

export interface PurchaseRequestLine {
  lineId: string
  lineNo: number
  productId: number
  productName: string
  unit: string
  requestedQuantity: number
  orderedQuantity: number
  cancelledQuantity: number
  preferredSupplierId: number | null
  sourceDemandKey: string | null
  notes: string | null
}

export interface PurchaseRequestRecord {
  id: string
  prNumber: string
  requestedDate: string
  needDate: string
  warehouseId: number | null
  department: string | null
  sourceType: 'PRODUCTION_PLAN' | 'REORDER_POINT' | 'MANUAL'
  sourcePlanRef: string | null
  reason: string
  notes: string | null
  status: PrStatus
  isEmergency: boolean
  idempotencyKey: string | null
  version: number
  createdById: number | null
  createdByName: string | null
  approvedById: number | null
  approvedByName: string | null
  approvedAt: string | null
  rejectedReason: string | null
  createdAt: string
  updatedAt: string
  lines: PurchaseRequestLine[]
}

export interface PoReceiptLinkRecord {
  linkId: string
  purchaseOrderId: number
  purchaseOrderItemId: number
  sourceTable: 'SHOP_ARRIVAL' | 'INCOMING_ACT' | 'INSPECTION' | 'PO_RECEIPT'
  sourceId: number
  actNumber: string | null
  batchNumber: string | null
  deliveredQuantity: number
  acceptedQuantity: number
  rejectedQuantity: number
  actualUnitPrice: number | null
  currency: string
  receiptDate: string
  qcStatus: 'VERIFIED' | 'PENDING_INSPECTION' | 'REJECTED'
  idempotencyKey: string | null
  createdBy: string | null
  createdAt: string
  isReversed: boolean
  reversedAt: string | null
  reversalReason: string | null
}

export interface PoExtendedMeta {
  purchaseOrderId: number
  purchaseRequestId: string | null
  warehouseId: number | null
  paymentTerms: string | null
  isEmergency: boolean
  approvedBy: string | null
  approvedAt: string | null
  orderedAt: string | null
  promisedDateHistory: Array<{ date: string; changedAt: string; changedBy: string; reason?: string }>
  version: number
  idempotencyKey?: string | null
  lineMeta: Record<
    number, // PurchaseOrderItem.id
    {
      prLineId: string | null
      unit: string
      cancelledQuantity: number
      notes: string | null
    }
  >
  receiptLinks: PoReceiptLinkRecord[]
}

export interface SupplierProductEntry {
  key: string // `${supplierId}::${productId}`
  supplierId: number
  productId: number
  quotePrice: number | null
  currency: string
  unit: string
  approvedLeadTimeDays: number | null
  contractNumber: string | null
  contractValidTo: string | null
  paymentTerms: string | null
  isPreferred: boolean
  isActive: boolean
  quoteHistory: Array<{
    price: number
    currency: string
    recordedAt: string
    recordedBy: string
  }>
  updatedAt: string
}

const dec = (n: number) => new Prisma.Decimal(String(n))
const roundTo = (n: number, places = 2) => dec(n).toDecimalPlaces(places).toNumber()

/**
 * Computes PO line open & discrepancy quantities strictly per acceptance rules:
 * Rejected qty does NOT reduce OpenQuantity. Over-delivery is flagged instead of silently truncated.
 */
export function computePoLineQuantities(params: {
  orderedQuantity: number
  acceptedQuantity: number
  rejectedQuantity: number
  cancelledQuantity: number
}) {
  const ordered = Math.max(0, params.orderedQuantity || 0)
  const accepted = Math.max(0, params.acceptedQuantity || 0)
  const rejected = Math.max(0, params.rejectedQuantity || 0)
  const cancelled = Math.max(0, params.cancelledQuantity || 0)

  const netFulfilled = dec(accepted).plus(dec(cancelled))
  const rawOpen = dec(ordered).minus(netFulfilled).toNumber()
  const openQuantity = roundTo(Math.max(0, rawOpen), 4)
  const overDeliveredQuantity = rawOpen < -0.0001 ? roundTo(Math.abs(rawOpen), 4) : 0
  const discrepancyStatus: 'NONE' | 'OVER_DELIVERED' | 'SHORT_WITH_REJECTION' =
    overDeliveredQuantity > 0
      ? 'OVER_DELIVERED'
      : rejected > 0 && openQuantity > 0
        ? 'SHORT_WITH_REJECTION'
        : 'NONE'

  return {
    orderedQuantity: ordered,
    acceptedQuantity: accepted,
    rejectedQuantity: rejected,
    cancelledQuantity: cancelled,
    openQuantity,
    overDeliveredQuantity,
    discrepancyStatus,
  }
}

/**
 * Pure PO lifecycle status & overdue calculation:
 * Overdue is a flag derived from expectedDate < today and NEVER overwrites PARTIALLY_RECEIVED.
 */
export function computePoStatusAndOverdue(params: {
  storedStatus: string
  expectedDate: string | null
  todayStr: string
  lines: Array<{
    orderedQuantity: number
    acceptedQuantity: number
    cancelledQuantity: number
  }>
}): { status: PoStatus; isOverdue: boolean } {
  if (params.storedStatus === 'CANCELLED') {
    return { status: 'CANCELLED', isOverdue: false }
  }

  const totals = params.lines.reduce(
    (acc, l) => {
      acc.ordered = dec(acc.ordered).plus(dec(Math.max(0, l.orderedQuantity))).toNumber()
      acc.accepted = dec(acc.accepted).plus(dec(Math.max(0, l.acceptedQuantity))).toNumber()
      acc.cancelled = dec(acc.cancelled).plus(dec(Math.max(0, l.cancelledQuantity))).toNumber()
      return acc
    },
    { ordered: 0, accepted: 0, cancelled: 0 }
  )

  const remaining = roundTo(dec(totals.ordered).minus(totals.accepted).minus(totals.cancelled).toNumber(), 4)
  let status: PoStatus
  if (totals.ordered > 0 && remaining <= 0) {
    status = 'RECEIVED'
  } else if (totals.accepted > 0) {
    status = 'PARTIALLY_RECEIVED'
  } else if (params.storedStatus === 'APPROVED' || params.storedStatus === 'ORDERED') {
    status = params.storedStatus
  } else if (params.storedStatus === 'PARTIALLY_RECEIVED' || params.storedStatus === 'RECEIVED') {
    // A PO that already reached receiving (e.g. all receipts were reversed) was sent to the supplier;
    // it must never fall back to DRAFT and re-enter the approval flow.
    status = 'ORDERED'
  } else {
    status = 'DRAFT'
  }

  const isOverdue = Boolean(
    params.expectedDate &&
      params.expectedDate < params.todayStr &&
      (status === 'APPROVED' || status === 'ORDERED' || status === 'PARTIALLY_RECEIVED')
  )

  return { status, isOverdue }
}

async function readSettingJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const row = await prisma.setting.findUnique({ where: { key }, select: { value: true } })
    if (!row?.value) return fallback
    return JSON.parse(row.value) as T
  } catch (error) {
    console.error(`Supply setting read failed (${key}):`, error)
    return fallback
  }
}

export async function loadPurchaseRequests(): Promise<PurchaseRequestRecord[]> {
  const list = await readSettingJson<PurchaseRequestRecord[]>(SUPPLY_PR_KEY, [])
  return Array.isArray(list) ? list : []
}

export async function loadPoMetaMap(): Promise<Record<number, PoExtendedMeta>> {
  return readSettingJson<Record<number, PoExtendedMeta>>(SUPPLY_PO_META_KEY, {})
}

export async function loadPurchaseOrdersEnriched(todayStr = tashkentDate()) {
  const [rawPos, metaMap, prList, translationCatalog] = await Promise.all([
    prisma.purchaseOrder.findMany({
      include: {
        supplier: { select: { id: true, name: true, shortName: true, phone: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, code: true, unit: true, category: true } },
          },
        },
        invoices: { select: { id: true, invoiceNumber: true, totalAmount: true, paidAmount: true, status: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    loadPoMetaMap(),
    loadPurchaseRequests(),
    loadProductTranslationCatalog(),
  ])

  return rawPos.map((po: any) => {
    const meta = metaMap[po.id]
    const expectedDateStr = po.expectedDate ? tashkentDate(new Date(po.expectedDate)) : null
    const receiptLinks = (meta?.receiptLinks || []).filter((l: any) => !l.isReversed)

    const enrichedLines = po.items.map((item: any) => {
      const lMeta = meta?.lineMeta?.[item.id]
      const itemLinks = receiptLinks.filter((l: any) => l.purchaseOrderItemId === item.id)
      const deliveredQty = roundTo(
        itemLinks.reduce((s: number, l: any) => dec(s).plus(dec(l.deliveredQuantity)).toNumber(), 0),
        4
      )
      const acceptedQty = roundTo(
        itemLinks.reduce((s: number, l: any) => dec(s).plus(dec(l.acceptedQuantity)).toNumber(), 0),
        4
      )
      const rejectedQty = roundTo(
        itemLinks.reduce((s: number, l: any) => dec(s).plus(dec(l.rejectedQuantity)).toNumber(), 0),
        4
      )
      const qtySummary = computePoLineQuantities({
        orderedQuantity: item.quantity,
        acceptedQuantity: acceptedQty,
        rejectedQuantity: rejectedQty,
        cancelledQuantity: lMeta?.cancelledQuantity || 0,
      })

      const names = resolveAllProductNames({
        productId: item.productId,
        rawName: item.product.name,
        catalogMap: translationCatalog,
      })

      return {
        id: item.id,
        purchaseOrderId: po.id,
        productId: item.productId,
        canonicalId: resolveProductMeta(item.product.name).canonicalId,
        nameUz: names.uz,
        nameRu: names.ru,
        nameEn: names.en,
        unit: lMeta?.unit || item.product.unit || 'kg',
        unitPrice: item.unitPrice,
        lineAmount: roundTo(dec(item.quantity).times(dec(item.unitPrice)).toNumber(), 2),
        deliveredQuantity: deliveredQty,
        ...qtySummary,
        prLineId: lMeta?.prLineId || null,
        notes: lMeta?.notes || null,
        receiptLinks: itemLinks,
      }
    })

    const computed = computePoStatusAndOverdue({
      storedStatus: po.status,
      expectedDate: expectedDateStr,
      todayStr,
      lines: enrichedLines,
    })

    const prRef = meta?.purchaseRequestId
      ? prList.find((r: any) => r.id === meta.purchaseRequestId || r.prNumber === meta.purchaseRequestId)
      : null

    const totalOrderedAmount = roundTo(
      enrichedLines.reduce((s: number, l: any) => dec(s).plus(dec(l.lineAmount)).toNumber(), 0),
      2
    )

    return {
      id: po.id,
      poNumber: po.poNumber,
      supplierId: po.supplierId,
      supplierName: po.supplier.name,
      status: computed.status,
      storedStatus: po.status,
      isOverdue: computed.isOverdue,
      currency: po.currency,
      totalAmount: totalOrderedAmount,
      orderDate: tashkentDate(new Date(po.orderDate)),
      expectedDate: expectedDateStr,
      notes: po.notes,
      purchaseRequestId: meta?.purchaseRequestId || null,
      prNumber: prRef?.prNumber || null,
      warehouseId: meta?.warehouseId || null,
      paymentTerms: meta?.paymentTerms || null,
      isEmergency: Boolean(meta?.isEmergency),
      approvedBy: meta?.approvedBy || null,
      approvedAt: meta?.approvedAt || null,
      orderedAt: meta?.orderedAt || null,
      promisedDateHistory: meta?.promisedDateHistory || [],
      version: meta?.version || 1,
      lines: enrichedLines,
      receiptLinks: meta?.receiptLinks || [],
      invoices: po.invoices,
      createdAt: po.createdAt.toISOString(),
    }
  })
}

export async function loadSupplierProductCatalog(): Promise<Record<string, SupplierProductEntry>> {
  return readSettingJson<Record<string, SupplierProductEntry>>(SUPPLY_SUPPLIER_CATALOG_KEY, {})
}
