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

// Waiting on an advisory lock counts toward the interactive-transaction timeout (Prisma default 5s)
const SUPPLY_TX_OPTIONS = { maxWait: 10000, timeout: 20000 }

// Fixed lock order prevents deadlocks when one transaction touches several supply documents.
const SUPPLY_LOCK_ORDER = [SUPPLY_PR_KEY, SUPPLY_PO_META_KEY, SUPPLY_SUPPLIER_CATALOG_KEY]

/**
 * Read-modify-write helper for JSON documents stored in `Setting`.
 * Takes a transaction-scoped advisory lock (released automatically on commit/rollback) and reads through `tx`,
 * so concurrent writers are serialized instead of silently overwriting each other's changes.
 * Unlike readSettingJson it NEVER falls back on a corrupt/unreadable value: writing the fallback back
 * would wipe every stored document.
 */
async function lockAndReadSettingJson<T>(tx: Prisma.TransactionClient, key: string, fallback: T): Promise<T> {
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${key}))`
  const row = await tx.setting.findUnique({ where: { key }, select: { value: true } })
  if (!row?.value) return fallback
  try {
    return JSON.parse(row.value) as T
  } catch {
    throw new Error(`SETTING_CORRUPTED:${key}`)
  }
}

async function lockSupplyKeys(tx: Prisma.TransactionClient, keys: string[]) {
  const ordered = SUPPLY_LOCK_ORDER.filter((k) => keys.includes(k))
  for (const key of ordered) {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${key}))`
  }
}

const isIsoDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)

async function writeSettingWithAudit(
  tx: Prisma.TransactionClient,
  key: string,
  value: unknown,
  audit: { userId?: number | null; userName: string; action: string; entity: string; entityId: string; details: unknown }
) {
  await tx.setting.upsert({
    where: { key },
    create: { key, value: JSON.stringify(value), category: 'supply' },
    update: { value: JSON.stringify(value), category: 'supply' },
  })
  await tx.auditLog.create({
    data: {
      tableName: audit.entity,
      operation: audit.action,
      oldValues: null,
      newValues: JSON.stringify({ entityId: audit.entityId, actorName: audit.userName, details: audit.details }),
      changedByUserId: audit.userId ?? null,
    },
  })
}

export async function loadPurchaseRequests(): Promise<PurchaseRequestRecord[]> {
  const list = await readSettingJson<PurchaseRequestRecord[]>(SUPPLY_PR_KEY, [])
  return Array.isArray(list) ? list : []
}

export async function createPurchaseRequest(params: {
  needDate: string
  warehouseId?: number | null
  department?: string | null
  sourceType?: 'PRODUCTION_PLAN' | 'REORDER_POINT' | 'MANUAL'
  sourcePlanRef?: string | null
  reason: string
  notes?: string | null
  isEmergency?: boolean
  submitImmediately?: boolean
  idempotencyKey?: string | null
  lines: Array<{
    productId: number
    requestedQuantity: number
    unit?: string | null
    preferredSupplierId?: number | null
    sourceDemandKey?: string | null
    notes?: string | null
  }>
  actor: { id?: number | null; name: string }
}): Promise<{ pr: PurchaseRequestRecord; duplicate: boolean }> {
  const todayStr = tashkentDate()
  if (!params.needDate || !/^\d{4}-\d{2}-\d{2}$/.test(params.needDate)) {
    throw new Error('INVALID_NEED_DATE')
  }
  if (!params.reason || !params.reason.trim()) {
    throw new Error('REASON_REQUIRED')
  }
  if (!Array.isArray(params.lines) || params.lines.length === 0) {
    throw new Error('AT_LEAST_ONE_LINE_REQUIRED')
  }

  return prisma.$transaction(async (tx) => {
    const stored = await lockAndReadSettingJson<PurchaseRequestRecord[]>(tx, SUPPLY_PR_KEY, [])
    const existing = Array.isArray(stored) ? stored : []
    if (params.idempotencyKey) {
      const dup = existing.find(
        (r) => r.idempotencyKey === params.idempotencyKey && !['REJECTED', 'CANCELLED'].includes(r.status)
      )
      if (dup) return { pr: dup, duplicate: true }
    }

    // Prevent duplicate PR from identical active sourceDemandKey
    for (const line of params.lines) {
      if (line.sourceDemandKey) {
        const activeDup = existing.find(
          (r) =>
            !['REJECTED', 'CANCELLED'].includes(r.status) &&
            r.lines.some((l) => l.sourceDemandKey === line.sourceDemandKey && l.productId === line.productId)
        )
        if (activeDup) {
          return { pr: activeDup, duplicate: true }
        }
      }
    }

    const prodIds = [...new Set(params.lines.map((l) => Number(l.productId)))]
    const products = await tx.product.findMany({
      where: { id: { in: prodIds }, isActive: true },
      select: { id: true, name: true, unit: true },
    })
    const prodMap = new Map(products.map((p) => [p.id, p]))

    const builtLines: PurchaseRequestLine[] = params.lines.map((l, idx) => {
      const prod = prodMap.get(Number(l.productId))
      if (!prod) throw new Error(`PRODUCT_NOT_FOUND:${l.productId}`)
      const qty = Number(l.requestedQuantity)
      if (!Number.isFinite(qty) || qty <= 0) throw new Error('INVALID_QUANTITY')
      const lineUnit = String(l.unit || prod.unit || 'kg').trim()
      return {
        lineId: `PRL-${Date.now()}-${idx + 1}`,
        lineNo: idx + 1,
        productId: prod.id,
        productName: prod.name,
        unit: lineUnit,
        requestedQuantity: roundTo(qty, 4),
        orderedQuantity: 0,
        cancelledQuantity: 0,
        preferredSupplierId: l.preferredSupplierId ?? null,
        sourceDemandKey: l.sourceDemandKey ?? null,
        notes: l.notes?.trim() || null,
      }
    })

    const seq = String(existing.length + 1).padStart(4, '0')
    const nowIso = new Date().toISOString()
    const pr: PurchaseRequestRecord = {
      id: `pr_${Date.now()}_${seq}`,
      prNumber: `PR-${todayStr.replace(/-/g, '')}-${seq}`,
      requestedDate: todayStr,
      needDate: params.needDate,
      warehouseId: params.warehouseId ?? null,
      department: params.department?.trim() || null,
      sourceType: params.sourceType || 'MANUAL',
      sourcePlanRef: params.sourcePlanRef || null,
      reason: params.reason.trim(),
      notes: params.notes?.trim() || null,
      status: params.submitImmediately ? 'SUBMITTED' : 'DRAFT',
      isEmergency: Boolean(params.isEmergency),
      idempotencyKey: params.idempotencyKey || null,
      version: 1,
      createdById: params.actor.id ?? null,
      createdByName: params.actor.name,
      approvedById: null,
      approvedByName: null,
      approvedAt: null,
      rejectedReason: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      lines: builtLines,
    }

    const updated = [pr, ...existing]
    await writeSettingWithAudit(tx, SUPPLY_PR_KEY, updated, {
      userId: params.actor.id,
      userName: params.actor.name,
      action: 'CREATE_PURCHASE_REQUEST',
      entity: 'PurchaseRequest',
      entityId: pr.prNumber,
      details: { pr },
    })

    return { pr, duplicate: false }
  }, SUPPLY_TX_OPTIONS)
}

export async function transitionPurchaseRequest(params: {
  id: string
  action: 'SUBMIT' | 'APPROVE' | 'REJECT' | 'CANCEL'
  expectedVersion?: number
  rejectedReason?: string | null
  actor: { id?: number | null; name: string }
}): Promise<PurchaseRequestRecord> {
  return prisma.$transaction(async (tx) => {
    const stored = await lockAndReadSettingJson<PurchaseRequestRecord[]>(tx, SUPPLY_PR_KEY, [])
    const list = Array.isArray(stored) ? stored : []
    const idx = list.findIndex((r) => r.id === params.id || r.prNumber === params.id)
    if (idx === -1) throw new Error('PR_NOT_FOUND')
    const cur = list[idx]

    if (params.expectedVersion !== undefined && cur.version !== params.expectedVersion) {
      throw new Error('VERSION_CONFLICT')
    }

    const next: PurchaseRequestRecord = { ...cur, version: cur.version + 1, updatedAt: new Date().toISOString() }
    if (params.action === 'SUBMIT') {
      if (cur.status !== 'DRAFT') throw new Error(`INVALID_TRANSITION:${cur.status}->SUBMITTED`)
      next.status = 'SUBMITTED'
    } else if (params.action === 'APPROVE') {
      if (cur.status === 'APPROVED') throw new Error('ALREADY_APPROVED_CONFLICT')
      if (!['DRAFT', 'SUBMITTED'].includes(cur.status)) throw new Error(`INVALID_TRANSITION:${cur.status}->APPROVED`)
      next.status = 'APPROVED'
      next.approvedById = params.actor.id ?? null
      next.approvedByName = params.actor.name
      next.approvedAt = new Date().toISOString()
    } else if (params.action === 'REJECT') {
      if (!['DRAFT', 'SUBMITTED'].includes(cur.status)) throw new Error(`INVALID_TRANSITION:${cur.status}->REJECTED`)
      next.status = 'REJECTED'
      next.rejectedReason = params.rejectedReason?.trim() || 'Rad etilgan'
    } else if (params.action === 'CANCEL') {
      if (cur.status === 'CLOSED' || cur.status === 'CANCELLED') {
        throw new Error(`INVALID_TRANSITION:${cur.status}->CANCELLED`)
      }
      if (cur.lines.some((l) => l.orderedQuantity > 0)) {
        throw new Error('CANNOT_CANCEL_ORDERED_PR')
      }
      next.status = 'CANCELLED'
    }

    list[idx] = next
    await writeSettingWithAudit(tx, SUPPLY_PR_KEY, list, {
      userId: params.actor.id,
      userName: params.actor.name,
      action: `PR_${params.action}`,
      entity: 'PurchaseRequest',
      entityId: cur.prNumber,
      details: { previousStatus: cur.status, newStatus: next.status, version: next.version },
    })
    return next
  }, SUPPLY_TX_OPTIONS)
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

export async function createPurchaseOrder(params: {
  supplierId: number
  purchaseRequestId?: string | null
  expectedDate?: string | null
  currency?: string
  warehouseId?: number | null
  paymentTerms?: string | null
  isEmergency?: boolean
  notes?: string | null
  idempotencyKey?: string | null
  lines: Array<{
    productId: number
    quantity: number
    unitPrice: number
    unit?: string | null
    prLineId?: string | null
    notes?: string | null
  }>
  actor: { id?: number | null; name: string }
}) {
  const currency = String(params.currency || 'UZS').trim().toUpperCase()
  if (!['UZS', 'USD', 'EUR', 'RUB'].includes(currency)) {
    throw new Error('UNSUPPORTED_CURRENCY')
  }
  if (!Array.isArray(params.lines) || params.lines.length === 0) {
    throw new Error('AT_LEAST_ONE_LINE_REQUIRED')
  }
  if (!Number.isInteger(Number(params.supplierId)) || Number(params.supplierId) <= 0) {
    throw new Error('INVALID_SUPPLIER_ID')
  }
  if (params.expectedDate && !isIsoDate(params.expectedDate)) {
    throw new Error('INVALID_EXPECTED_DATE')
  }

  return prisma.$transaction(async (tx) => {
    // Lock both documents up-front (fixed order) so PR allocations and PO meta cannot be lost by concurrent writers
    await lockSupplyKeys(tx, [SUPPLY_PR_KEY, SUPPLY_PO_META_KEY])
    const metaMap = await lockAndReadSettingJson<Record<number, PoExtendedMeta>>(tx, SUPPLY_PO_META_KEY, {})

    if (params.idempotencyKey) {
      const dupMeta = Object.values(metaMap).find((m) => m?.idempotencyKey === params.idempotencyKey)
      if (dupMeta) {
        const dupPo = await tx.purchaseOrder.findUnique({
          where: { id: dupMeta.purchaseOrderId },
          include: { items: true },
        })
        if (dupPo) return { ...dupPo, duplicate: true as const }
      }
    }

    const supplier = await tx.supplier.findUnique({ where: { id: Number(params.supplierId) } })
    if (!supplier) throw new Error('SUPPLIER_NOT_FOUND')

    const prodIds = [...new Set(params.lines.map((l) => Number(l.productId)))]
    const prods = await tx.product.findMany({
      where: { id: { in: prodIds }, isActive: true },
      select: { id: true, name: true, unit: true },
    })
    const prodMap = new Map(prods.map((p) => [p.id, p]))

    // Validate PR allocations cleanly so one PR line cannot be over-ordered across multiple POs
    const storedPrs = await lockAndReadSettingJson<PurchaseRequestRecord[]>(tx, SUPPLY_PR_KEY, [])
    const prList = Array.isArray(storedPrs) ? storedPrs : []
    let linkedPrIdx = -1
    if (params.purchaseRequestId) {
      linkedPrIdx = prList.findIndex(
        (r) => r.id === params.purchaseRequestId || r.prNumber === params.purchaseRequestId
      )
      if (linkedPrIdx === -1) throw new Error('PR_NOT_FOUND')
      const pr = prList[linkedPrIdx]
      if (!['APPROVED', 'ORDERED'].includes(pr.status)) {
        throw new Error('PR_MUST_BE_APPROVED_FIRST')
      }
    }

    let orderTotal = dec(0)
    const itemsToCreate = params.lines.map((l) => {
      const prod = prodMap.get(Number(l.productId))
      if (!prod) throw new Error(`PRODUCT_NOT_FOUND:${l.productId}`)
      const qty = Number(l.quantity)
      const price = Number(l.unitPrice)
      if (!Number.isFinite(qty) || qty <= 0) throw new Error('INVALID_QUANTITY')
      if (!Number.isFinite(price) || price < 0) throw new Error('INVALID_UNIT_PRICE')

      const lineTotal = dec(qty).times(dec(price)).toDecimalPlaces(2)
      orderTotal = orderTotal.plus(lineTotal)

      if (linkedPrIdx >= 0 && l.prLineId) {
        const prLine = prList[linkedPrIdx].lines.find((pl) => pl.lineId === l.prLineId)
        if (!prLine) throw new Error(`PR_LINE_NOT_FOUND:${l.prLineId}`)
        if (prLine.productId !== prod.id) throw new Error(`PR_LINE_PRODUCT_MISMATCH:${prLine.lineNo}`)
        const remainingPrQty = dec(prLine.requestedQuantity)
          .minus(dec(prLine.orderedQuantity))
          .minus(dec(prLine.cancelledQuantity))
          .toNumber()
        if (qty > remainingPrQty + 0.0001) {
          throw new Error(`PR_LINE_OVER_ORDERED:${prLine.lineNo}`)
        }
        prLine.orderedQuantity = roundTo(dec(prLine.orderedQuantity).plus(dec(qty)).toNumber(), 4)
      }

      return {
        productId: prod.id,
        quantity: roundTo(qty, 4),
        unitPrice: roundTo(price, 4),
        totalPrice: lineTotal.toNumber(),
        _unit: String(l.unit || prod.unit || 'kg').trim(),
        _prLineId: l.prLineId || null,
        _notes: l.notes?.trim() || null,
      }
    })

    // Sequence = max existing number for today's prefix + 1 (a global count() collides with the unique
    // poNumber after any deletion or when earlier days used a different numbering).
    const todayStr = tashkentDate()
    const poPrefix = `PO-${todayStr.replace(/-/g, '')}-`
    const todaysPos = await tx.purchaseOrder.findMany({
      where: { poNumber: { startsWith: poPrefix } },
      select: { poNumber: true },
    })
    const maxSeq = todaysPos.reduce((m, p) => {
      const n = Number(p.poNumber.slice(poPrefix.length))
      return Number.isInteger(n) && n > m ? n : m
    }, 0)
    const poNumber = `${poPrefix}${String(maxSeq + 1).padStart(4, '0')}`
    const parsedExpected = params.expectedDate ? new Date(`${params.expectedDate}T12:00:00Z`) : null

    const createdPo = await tx.purchaseOrder.create({
      data: {
        poNumber,
        supplierId: supplier.id,
        status: 'DRAFT',
        totalAmount: orderTotal.toDecimalPlaces(2).toNumber(),
        currency,
        expectedDate: parsedExpected,
        notes: params.notes?.trim() || null,
        items: {
          create: itemsToCreate.map((it) => ({
            productId: it.productId,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            totalPrice: it.totalPrice,
          })),
        },
      },
      include: { items: true },
    })

    const lineMeta: PoExtendedMeta['lineMeta'] = {}
    createdPo.items.forEach((createdItem, i) => {
      lineMeta[createdItem.id] = {
        prLineId: itemsToCreate[i]._prLineId,
        unit: itemsToCreate[i]._unit,
        cancelledQuantity: 0,
        notes: itemsToCreate[i]._notes,
      }
    })

    metaMap[createdPo.id] = {
      purchaseOrderId: createdPo.id,
      purchaseRequestId: linkedPrIdx >= 0 ? prList[linkedPrIdx].id : null,
      warehouseId: params.warehouseId ?? null,
      paymentTerms: params.paymentTerms?.trim() || null,
      isEmergency: Boolean(params.isEmergency),
      approvedBy: null,
      approvedAt: null,
      orderedAt: null,
      promisedDateHistory: params.expectedDate
        ? [{ date: params.expectedDate, changedAt: new Date().toISOString(), changedBy: params.actor.name, reason: 'Initial' }]
        : [],
      version: 1,
      idempotencyKey: params.idempotencyKey || null,
      lineMeta,
      receiptLinks: [],
    }

    await writeSettingWithAudit(tx, SUPPLY_PO_META_KEY, metaMap, {
      userId: params.actor.id,
      userName: params.actor.name,
      action: 'CREATE_PURCHASE_ORDER',
      entity: 'PurchaseOrder',
      entityId: createdPo.poNumber,
      details: { poId: createdPo.id, currency, totalAmount: createdPo.totalAmount, linesCount: createdPo.items.length },
    })

    if (linkedPrIdx >= 0) {
      const pr = prList[linkedPrIdx]
      const allOrdered = pr.lines.every(
        (l) => dec(l.orderedQuantity).plus(dec(l.cancelledQuantity)).gte(dec(l.requestedQuantity))
      )
      pr.status = allOrdered ? 'ORDERED' : pr.status
      pr.version += 1
      pr.updatedAt = new Date().toISOString()
      await writeSettingWithAudit(tx, SUPPLY_PR_KEY, prList, {
        userId: params.actor.id,
        userName: params.actor.name,
        action: 'LINK_PR_TO_PO',
        entity: 'PurchaseRequest',
        entityId: pr.prNumber,
        details: { poNumber: createdPo.poNumber },
      })
    }

    return { ...createdPo, duplicate: false as const }
  }, SUPPLY_TX_OPTIONS)
}

function emptyPoMeta(poId: number): PoExtendedMeta {
  return {
    purchaseOrderId: poId,
    purchaseRequestId: null,
    warehouseId: null,
    paymentTerms: null,
    isEmergency: false,
    approvedBy: null,
    approvedAt: null,
    orderedAt: null,
    promisedDateHistory: [],
    version: 1,
    lineMeta: {},
    receiptLinks: [],
  }
}

export async function transitionOrEditPurchaseOrder(params: {
  poId: number
  action: 'APPROVE' | 'SEND' | 'CANCEL' | 'UPDATE_TERMS'
  expectedVersion?: number
  expectedDate?: string | null
  reason?: string | null
  lineUpdates?: Array<{ itemId: number; quantity?: number; unitPrice?: number; cancelledQuantity?: number }>
  /** Server-side RBAC flag: only approvers may send a PO that skipped the APPROVED step. */
  actorCanApprove?: boolean
  actor: { id?: number | null; name: string }
}) {
  if (!Number.isInteger(params.poId) || params.poId <= 0) throw new Error('INVALID_PO_ID')
  if (params.expectedDate && !isIsoDate(params.expectedDate)) throw new Error('INVALID_EXPECTED_DATE')

  return prisma.$transaction(async (tx) => {
    // Lock first, then read the PO: a PO read before the lock may be stale once the lock is granted
    await lockSupplyKeys(
      tx,
      params.action === 'CANCEL' ? [SUPPLY_PR_KEY, SUPPLY_PO_META_KEY] : [SUPPLY_PO_META_KEY]
    )
    const po = await tx.purchaseOrder.findUnique({
      where: { id: params.poId },
      include: { items: true },
    })
    if (!po) throw new Error('PO_NOT_FOUND')

    const metaMap = await lockAndReadSettingJson<Record<number, PoExtendedMeta>>(tx, SUPPLY_PO_META_KEY, {})
    const meta: PoExtendedMeta = metaMap[po.id] || emptyPoMeta(po.id)

    if (params.expectedVersion !== undefined && meta.version !== params.expectedVersion) {
      throw new Error('VERSION_CONFLICT')
    }

    const activeLinks = meta.receiptLinks.filter((l) => !l.isReversed)
    const acceptedByItem = (itemId: number) =>
      activeLinks
        .filter((l) => l.purchaseOrderItemId === itemId)
        .reduce((s, l) => dec(s).plus(dec(l.acceptedQuantity)).toNumber(), 0)

    let nextStatus = po.status
    const nowIso = new Date().toISOString()
    const releasedPrQuantities: Array<{ prLineId: string; quantity: number }> = []

    if (params.action === 'APPROVE') {
      if (po.status !== 'DRAFT') throw new Error(`INVALID_TRANSITION:${po.status}->APPROVED`)
      nextStatus = 'APPROVED'
      meta.approvedBy = params.actor.name
      meta.approvedAt = nowIso
    } else if (params.action === 'SEND') {
      if (po.status === 'DRAFT') {
        // Sending a DRAFT would silently skip Director/Admin approval.
        if (!params.actorCanApprove) throw new Error('PO_NOT_APPROVED')
        meta.approvedBy = params.actor.name
        meta.approvedAt = nowIso
      } else if (po.status !== 'APPROVED') {
        throw new Error(`INVALID_TRANSITION:${po.status}->ORDERED`)
      }
      nextStatus = 'ORDERED'
      meta.orderedAt = nowIso
    } else if (params.action === 'CANCEL') {
      if (po.status === 'CANCELLED') throw new Error('ALREADY_CANCELLED')
      if (po.status === 'RECEIVED') throw new Error('INVALID_TRANSITION:RECEIVED->CANCELLED')
      // Cancelling a PO never deletes prior receipts; it cancels only the remaining open quantities
      // and returns them to the source purchase request so the demand is not lost.
      nextStatus = 'CANCELLED'
      for (const item of po.items) {
        const lMeta = meta.lineMeta[item.id]
        const open = roundTo(
          Math.max(0, dec(item.quantity).minus(dec(acceptedByItem(item.id))).minus(dec(lMeta?.cancelledQuantity || 0)).toNumber()),
          4
        )
        if (lMeta) lMeta.cancelledQuantity = roundTo(dec(lMeta.cancelledQuantity || 0).plus(dec(open)).toNumber(), 4)
        if (lMeta?.prLineId && open > 0) releasedPrQuantities.push({ prLineId: lMeta.prLineId, quantity: open })
      }
    } else if (params.action === 'UPDATE_TERMS') {
      if (po.status === 'CANCELLED') throw new Error('CANNOT_EDIT_CANCELLED_PO')
      if (params.expectedDate) {
        meta.promisedDateHistory.push({
          date: params.expectedDate,
          changedAt: nowIso,
          changedBy: params.actor.name,
          reason: params.reason?.trim() || 'Jadval yangilandi',
        })
        await tx.purchaseOrder.update({
          where: { id: po.id },
          data: { expectedDate: new Date(`${params.expectedDate}T12:00:00Z`) },
        })
      }
      if (Array.isArray(params.lineUpdates) && params.lineUpdates.length > 0) {
        let newTotal = dec(0)
        for (const item of po.items) {
          const upd = params.lineUpdates.find((u) => Number(u.itemId) === item.id)
          const q = upd?.quantity !== undefined ? Number(upd.quantity) : item.quantity
          const p = upd?.unitPrice !== undefined ? Number(upd.unitPrice) : item.unitPrice
          if (!Number.isFinite(q) || !Number.isFinite(p) || q <= 0 || p < 0) throw new Error('INVALID_LINE_VALUES')
          const qty = roundTo(q, 4)
          const price = roundTo(p, 4)
          const acceptedOnItem = acceptedByItem(item.id)
          if (qty < acceptedOnItem) throw new Error(`QTY_BELOW_ACCEPTED:${item.id}`)
          const lt = dec(qty).times(dec(price)).toDecimalPlaces(2)
          newTotal = newTotal.plus(lt)
          await tx.purchaseOrderItem.update({
            where: { id: item.id },
            data: { quantity: qty, unitPrice: price, totalPrice: lt.toNumber() },
          })
          if (upd?.cancelledQuantity !== undefined) {
            const cq = Number(upd.cancelledQuantity)
            if (!Number.isFinite(cq) || cq < 0) throw new Error('INVALID_LINE_VALUES')
            const maxCancellable = dec(qty).minus(dec(acceptedOnItem)).toNumber()
            if (cq > maxCancellable + 0.0001) throw new Error(`CANCELLED_EXCEEDS_OPEN:${item.id}`)
            meta.lineMeta[item.id] = {
              prLineId: meta.lineMeta[item.id]?.prLineId ?? null,
              unit: meta.lineMeta[item.id]?.unit ?? 'kg',
              notes: meta.lineMeta[item.id]?.notes ?? null,
              cancelledQuantity: roundTo(cq, 4),
            }
          }
        }
        await tx.purchaseOrder.update({
          where: { id: po.id },
          data: { totalAmount: newTotal.toDecimalPlaces(2).toNumber() },
        })
      }
    }

    await tx.purchaseOrder.update({
      where: { id: po.id },
      data: { status: nextStatus },
    })

    meta.version += 1
    metaMap[po.id] = meta

    await writeSettingWithAudit(tx, SUPPLY_PO_META_KEY, metaMap, {
      userId: params.actor.id,
      userName: params.actor.name,
      action: `PO_${params.action}`,
      entity: 'PurchaseOrder',
      entityId: po.poNumber,
      details: {
        previousStatus: po.status,
        newStatus: nextStatus,
        priorReceiptsPreserved: activeLinks.length,
        releasedPrQuantities,
        reason: params.reason || null,
        version: meta.version,
      },
    })

    if (releasedPrQuantities.length > 0 && meta.purchaseRequestId) {
      const storedPrs = await lockAndReadSettingJson<PurchaseRequestRecord[]>(tx, SUPPLY_PR_KEY, [])
      const prList = Array.isArray(storedPrs) ? storedPrs : []
      const pr = prList.find((r) => r.id === meta.purchaseRequestId || r.prNumber === meta.purchaseRequestId)
      if (pr) {
        for (const rel of releasedPrQuantities) {
          const prLine = pr.lines.find((l) => l.lineId === rel.prLineId)
          if (prLine) {
            prLine.orderedQuantity = roundTo(
              Math.max(0, dec(prLine.orderedQuantity).minus(dec(rel.quantity)).toNumber()),
              4
            )
          }
        }
        if (pr.status === 'ORDERED') pr.status = 'APPROVED'
        pr.version += 1
        pr.updatedAt = nowIso
        await writeSettingWithAudit(tx, SUPPLY_PR_KEY, prList, {
          userId: params.actor.id,
          userName: params.actor.name,
          action: 'PR_RELEASE_FROM_CANCELLED_PO',
          entity: 'PurchaseRequest',
          entityId: pr.prNumber,
          details: { poNumber: po.poNumber, releasedPrQuantities },
        })
      }
    }

    return { poId: po.id, poNumber: po.poNumber, status: nextStatus, version: meta.version }
  }, SUPPLY_TX_OPTIONS)
}

/**
 * Atomically links an incoming receipt/QC result to a PO item without ever creating duplicate warehouse inflows
 * and without adding rejected quantities to usable stock.
 */
export async function linkReceiptToPoLine(params: {
  purchaseOrderId: number
  purchaseOrderItemId: number
  sourceTable: 'SHOP_ARRIVAL' | 'INCOMING_ACT' | 'INSPECTION' | 'PO_RECEIPT'
  sourceId?: number | null
  actNumber?: string | null
  batchNumber?: string | null
  deliveredQuantity: number
  acceptedQuantity: number
  rejectedQuantity: number
  actualUnitPrice?: number | null
  receiptDate: string
  createShopArrivalIfMissing?: boolean
  idempotencyKey?: string | null
  actor: { id?: number | null; name: string }
}): Promise<{ link: PoReceiptLinkRecord; duplicate: boolean; createdArrivalId: number | null }> {
  const delivered = Math.max(0, Number(params.deliveredQuantity) || 0)
  const accepted = Math.max(0, Number(params.acceptedQuantity) || 0)
  const rejected = Math.max(0, Number(params.rejectedQuantity) || 0)
  if (accepted <= 0 && rejected <= 0 && delivered <= 0) {
    throw new Error('INVALID_RECEIPT_QUANTITIES')
  }
  if (accepted + rejected > delivered + 0.0001 && delivered > 0) {
    throw new Error('ACCEPTED_PLUS_REJECTED_EXCEEDS_DELIVERED')
  }
  if (!isIsoDate(params.receiptDate)) {
    throw new Error('INVALID_RECEIPT_DATE')
  }
  if ((params.sourceTable === 'INCOMING_ACT' || params.sourceTable === 'SHOP_ARRIVAL') && !(Number(params.sourceId) > 0)) {
    // Linking "an existing act/arrival" without naming it used to fall through to creating a new ShopArrival
    throw new Error('INVALID_SOURCE_ID')
  }

  return prisma.$transaction(async (tx) => {
    // Lock first, then read the PO status: otherwise a concurrent CANCEL could be overwritten with RECEIVED
    await lockSupplyKeys(tx, [SUPPLY_PO_META_KEY])
    const po = await tx.purchaseOrder.findUnique({
      where: { id: params.purchaseOrderId },
      include: {
        supplier: true,
        items: { include: { product: true } },
      },
    })
    if (!po) throw new Error('PO_NOT_FOUND')
    if (po.status === 'CANCELLED') throw new Error('PO_IS_CANCELLED')
    // Goods can only be received against an approved/sent PO; a DRAFT has not passed Director approval.
    if (po.status === 'DRAFT') throw new Error('PO_NOT_APPROVED')
    const item = po.items.find((i) => i.id === params.purchaseOrderItemId)
    if (!item) throw new Error('PO_ITEM_NOT_FOUND')

    const metaMap = await lockAndReadSettingJson<Record<number, PoExtendedMeta>>(tx, SUPPLY_PO_META_KEY, {})
    const meta: PoExtendedMeta = metaMap[po.id] || emptyPoMeta(po.id)

    if (params.idempotencyKey) {
      const dup = meta.receiptLinks.find((l) => !l.isReversed && l.idempotencyKey === params.idempotencyKey)
      if (dup) return { link: dup, duplicate: true, createdArrivalId: null }
    }

    let resolvedSourceTable = params.sourceTable
    let resolvedSourceId = params.sourceId ?? 0
    let createdArrivalId: number | null = null

    if (resolvedSourceId > 0) {
      const existingSourceLink = meta.receiptLinks.find(
        (l) =>
          !l.isReversed &&
          l.purchaseOrderItemId === item.id &&
          l.sourceTable === resolvedSourceTable &&
          l.sourceId === resolvedSourceId
      )
      if (existingSourceLink) {
        return { link: existingSourceLink, duplicate: true, createdArrivalId: null }
      }
    } else if (params.createShopArrivalIfMissing && accepted > 0) {
      // Only accepted usable quantity enters ShopArrival; rejected qty NEVER enters usable stock!
      const batchTag = params.batchNumber?.trim() || `${po.poNumber}-${item.id}-${Date.now()}`
      const existingArr = await tx.shopArrival.findFirst({
        where: { batch: batchTag, nomenclature: item.product.name, date: params.receiptDate },
      })
      if (existingArr) {
        resolvedSourceTable = 'SHOP_ARRIVAL'
        resolvedSourceId = existingArr.id
      } else {
        const createdArr = await tx.shopArrival.create({
          data: {
            date: params.receiptDate,
            nomenclature: item.product.name,
            quantity: roundTo(accepted, 4), // strictly accepted usable stock
            supplier: po.supplier.name,
            batch: batchTag,
            finalDecision: 'Принято',
            editReason: rejected > 0 ? `Qabulda rad etilgan: ${rejected}` : null,
          },
        })
        resolvedSourceTable = 'SHOP_ARRIVAL'
        resolvedSourceId = createdArr.id
        createdArrivalId = createdArr.id
      }
    } else {
      // No physical source document: record as a manual PO receipt instead of inventing a fake row id
      // that would point at an unrelated ShopArrival / act.
      resolvedSourceTable = 'PO_RECEIPT'
      resolvedSourceId = 0
    }

    // The same warehouse arrival / incoming act must not be allocated (and later invoiced) more than once
    // across PO lines or across different POs.
    if (resolvedSourceId > 0 && createdArrivalId === null) {
      let sourceQty: number | null = null
      if (resolvedSourceTable === 'SHOP_ARRIVAL') {
        const arr = await tx.shopArrival.findUnique({ where: { id: resolvedSourceId }, select: { quantity: true } })
        if (!arr) throw new Error(`SOURCE_NOT_FOUND:SHOP_ARRIVAL#${resolvedSourceId}`)
        sourceQty = arr.quantity
      } else if (resolvedSourceTable === 'INCOMING_ACT') {
        const act = await tx.incomingRawMaterialAct.findUnique({ where: { id: resolvedSourceId }, select: { warehouseKg: true } })
        if (!act) throw new Error(`SOURCE_NOT_FOUND:INCOMING_ACT#${resolvedSourceId}`)
        sourceQty = act.warehouseKg ?? null
      }
      if (sourceQty !== null) {
        const alreadyAllocated = Object.values(metaMap)
          .filter((m) => m && m.purchaseOrderId !== po.id)
          .flatMap((m) => m.receiptLinks || [])
          .concat(meta.receiptLinks)
          .filter((l) => !l.isReversed && l.sourceTable === resolvedSourceTable && l.sourceId === resolvedSourceId)
          .reduce((s, l) => dec(s).plus(dec(l.acceptedQuantity)).toNumber(), 0)
        if (dec(alreadyAllocated).plus(dec(accepted)).toNumber() > sourceQty + 0.0001) {
          throw new Error(`SOURCE_QTY_EXCEEDS:${resolvedSourceTable}#${resolvedSourceId}`)
        }
      }
    }

    const link: PoReceiptLinkRecord = {
      linkId: `REC-${po.id}-${item.id}-${Date.now()}`,
      purchaseOrderId: po.id,
      purchaseOrderItemId: item.id,
      sourceTable: resolvedSourceTable,
      sourceId: resolvedSourceId,
      actNumber: params.actNumber?.trim() || null,
      batchNumber: params.batchNumber?.trim() || null,
      deliveredQuantity: roundTo(delivered || accepted + rejected, 4),
      acceptedQuantity: roundTo(accepted, 4),
      rejectedQuantity: roundTo(rejected, 4),
      actualUnitPrice: params.actualUnitPrice != null ? roundTo(Number(params.actualUnitPrice), 4) : null,
      currency: po.currency,
      receiptDate: params.receiptDate,
      qcStatus: 'VERIFIED',
      idempotencyKey: params.idempotencyKey || null,
      createdBy: params.actor.name,
      createdAt: new Date().toISOString(),
      isReversed: false,
      reversedAt: null,
      reversalReason: null,
    }

    meta.receiptLinks.push(link)
    meta.version += 1

    const activeLinks = meta.receiptLinks.filter((l) => !l.isReversed)
    const statusCheck = computePoStatusAndOverdue({
      storedStatus: po.status,
      expectedDate: po.expectedDate ? tashkentDate(new Date(po.expectedDate)) : null,
      todayStr: tashkentDate(),
      lines: po.items.map((it) => {
        const itLinks = activeLinks.filter((l) => l.purchaseOrderItemId === it.id)
        const acc = itLinks.reduce((s, l) => dec(s).plus(dec(l.acceptedQuantity)).toNumber(), 0)
        return {
          orderedQuantity: it.quantity,
          acceptedQuantity: acc,
          cancelledQuantity: meta.lineMeta[it.id]?.cancelledQuantity || 0,
        }
      }),
    })

    await tx.purchaseOrder.update({
      where: { id: po.id },
      data: { status: statusCheck.status },
    })

    metaMap[po.id] = meta
    await writeSettingWithAudit(tx, SUPPLY_PO_META_KEY, metaMap, {
      userId: params.actor.id,
      userName: params.actor.name,
      action: 'LINK_PO_RECEIPT',
      entity: 'PurchaseOrder',
      entityId: po.poNumber,
      details: { link, createdArrivalId, newStatus: statusCheck.status },
    })

    return { link, duplicate: false, createdArrivalId }
  }, SUPPLY_TX_OPTIONS)
}

export async function reversePoReceiptLink(params: {
  purchaseOrderId: number
  linkId: string
  reason: string
  actor: { id?: number | null; name: string }
}) {
  if (!params.reason?.trim()) throw new Error('REVERSAL_REASON_REQUIRED')
  return prisma.$transaction(async (tx) => {
    await lockSupplyKeys(tx, [SUPPLY_PO_META_KEY])
    const po = await tx.purchaseOrder.findUnique({ where: { id: params.purchaseOrderId }, include: { items: true } })
    if (!po) throw new Error('PO_NOT_FOUND')
    const metaMap = await lockAndReadSettingJson<Record<number, PoExtendedMeta>>(tx, SUPPLY_PO_META_KEY, {})
    const meta = metaMap[po.id]
    if (!meta) throw new Error('PO_META_NOT_FOUND')
    const link = meta.receiptLinks.find((l) => l.linkId === params.linkId)
    if (!link || link.isReversed) throw new Error('RECEIPT_LINK_NOT_FOUND_OR_REVERSED')

    link.isReversed = true
    link.reversedAt = new Date().toISOString()
    link.reversalReason = params.reason.trim()
    meta.version += 1

    const activeLinks = meta.receiptLinks.filter((l) => !l.isReversed)
    const statusCheck = computePoStatusAndOverdue({
      storedStatus: po.status === 'RECEIVED' ? 'ORDERED' : po.status,
      expectedDate: po.expectedDate ? tashkentDate(new Date(po.expectedDate)) : null,
      todayStr: tashkentDate(),
      lines: po.items.map((it) => {
        const itLinks = activeLinks.filter((l) => l.purchaseOrderItemId === it.id)
        const acc = itLinks.reduce((s, l) => dec(s).plus(dec(l.acceptedQuantity)).toNumber(), 0)
        return {
          orderedQuantity: it.quantity,
          acceptedQuantity: acc,
          cancelledQuantity: meta.lineMeta[it.id]?.cancelledQuantity || 0,
        }
      }),
    })

    await tx.purchaseOrder.update({ where: { id: po.id }, data: { status: statusCheck.status } })
    metaMap[po.id] = meta
    await writeSettingWithAudit(tx, SUPPLY_PO_META_KEY, metaMap, {
      userId: params.actor.id,
      userName: params.actor.name,
      action: 'REVERSE_PO_RECEIPT',
      entity: 'PurchaseOrder',
      entityId: po.poNumber,
      details: { linkId: params.linkId, reason: params.reason, newStatus: statusCheck.status },
    })

    return { ok: true, status: statusCheck.status }
  }, SUPPLY_TX_OPTIONS)
}

export async function loadSupplierProductCatalog(): Promise<Record<string, SupplierProductEntry>> {
  return readSettingJson<Record<string, SupplierProductEntry>>(SUPPLY_SUPPLIER_CATALOG_KEY, {})
}

export async function upsertSupplierProductEntry(params: {
  supplierId: number
  productId: number
  quotePrice?: number | null
  currency?: string
  unit?: string
  approvedLeadTimeDays?: number | null
  contractNumber?: string | null
  contractValidTo?: string | null
  paymentTerms?: string | null
  isPreferred?: boolean
  actor: { id?: number | null; name: string }
}): Promise<SupplierProductEntry> {
  return prisma.$transaction(async (tx) => {
    const [sup, prod] = await Promise.all([
      tx.supplier.findUnique({ where: { id: Number(params.supplierId) } }),
      tx.product.findUnique({ where: { id: Number(params.productId) } }),
    ])
    if (!sup) throw new Error('SUPPLIER_NOT_FOUND')
    if (!prod) throw new Error('PRODUCT_NOT_FOUND')

    const catalog = await lockAndReadSettingJson<Record<string, SupplierProductEntry>>(tx, SUPPLY_SUPPLIER_CATALOG_KEY, {})
    const key = `${sup.id}::${prod.id}`
    const prev = catalog[key]
    const nowIso = new Date().toISOString()
    const cur = String(params.currency || prev?.currency || 'UZS').toUpperCase()

    const quoteHistory = [...(prev?.quoteHistory || [])]
    if (
      params.quotePrice !== undefined &&
      params.quotePrice !== null &&
      Number.isFinite(params.quotePrice) &&
      params.quotePrice >= 0 &&
      params.quotePrice !== prev?.quotePrice
    ) {
      // Never overwrite historical quote prices — append new entry
      quoteHistory.unshift({
        price: roundTo(params.quotePrice, 4),
        currency: cur,
        recordedAt: nowIso,
        recordedBy: params.actor.name,
      })
    }

    const next: SupplierProductEntry = {
      key,
      supplierId: sup.id,
      productId: prod.id,
      quotePrice: params.quotePrice !== undefined ? (params.quotePrice !== null ? roundTo(params.quotePrice, 4) : null) : prev?.quotePrice ?? null,
      currency: cur,
      unit: params.unit || prev?.unit || prod.unit || 'kg',
      approvedLeadTimeDays:
        params.approvedLeadTimeDays !== undefined
          ? params.approvedLeadTimeDays
          : prev?.approvedLeadTimeDays ?? null,
      contractNumber: params.contractNumber !== undefined ? params.contractNumber : prev?.contractNumber ?? null,
      contractValidTo: params.contractValidTo !== undefined ? params.contractValidTo : prev?.contractValidTo ?? null,
      paymentTerms: params.paymentTerms !== undefined ? params.paymentTerms : prev?.paymentTerms ?? null,
      isPreferred: params.isPreferred !== undefined ? params.isPreferred : prev?.isPreferred ?? false,
      isActive: true,
      quoteHistory: quoteHistory.slice(0, 50),
      updatedAt: nowIso,
    }

    catalog[key] = next
    await writeSettingWithAudit(tx, SUPPLY_SUPPLIER_CATALOG_KEY, catalog, {
      userId: params.actor.id,
      userName: params.actor.name,
      action: 'UPSERT_SUPPLIER_PRODUCT',
      entity: 'SupplierProduct',
      entityId: key,
      details: { previous: prev || null, updated: next },
    })

    return next
  }, SUPPLY_TX_OPTIONS)
}
