import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { canApproveSupplyDocuments, canLinkSupplyReceipts, canViewSupply } from '@/lib/supplyAuth'
import {
  linkReceiptToPoLine,
  loadPurchaseOrdersEnriched,
  reversePoReceiptLink,
} from '@/lib/supplyProcurementService'
import { prisma } from '@/lib/prisma'
import { tashkentDate } from '@/lib/reportPeriod'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canViewSupply(session.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const todayStr = tashkentDate()
    const [pos, recentActs, recentArrivals] = await Promise.all([
      loadPurchaseOrdersEnriched(todayStr),
      prisma.incomingRawMaterialAct.findMany({
        orderBy: [{ actDate: 'desc' }, { id: 'desc' }],
        take: 150,
        select: {
          id: true,
          actNumber: true,
          actDate: true,
          productName: true,
          supplierName: true,
          batchNumber: true,
          warehouseKg: true,
          rejectionActNumber: true,
          pricePerKg: true,
          decisionRating: true,
          decisionText: true,
        },
      }),
      prisma.shopArrival.findMany({
        orderBy: [{ date: 'desc' }, { id: 'desc' }],
        take: 150,
        select: {
          id: true,
          date: true,
          nomenclature: true,
          quantity: true,
          supplier: true,
          batch: true,
          finalDecision: true,
          editReason: true,
        },
      }),
    ])

    const rows = pos.flatMap((po: any) =>
      po.lines.map((line: any) => ({
        poId: po.id,
        poNumber: po.poNumber,
        poLineId: line.id,
        supplierId: po.supplierId,
        supplierName: po.supplierName,
        productId: line.productId,
        nameUz: line.nameUz,
        nameRu: line.nameRu,
        nameEn: line.nameEn,
        unit: line.unit,
        expectedDate: po.expectedDate,
        actualArrivalDate:
          line.receiptLinks.map((rl: any) => rl.receiptDate).sort().slice(-1)[0] || null,
        orderedQuantity: line.orderedQuantity,
        deliveredQuantity: line.deliveredQuantity,
        acceptedQuantity: line.acceptedQuantity,
        rejectedQuantity: line.rejectedQuantity,
        openQuantity: line.openQuantity,
        overDeliveredQuantity: line.overDeliveredQuantity,
        discrepancyStatus: line.discrepancyStatus,
        status: po.status,
        isOverdue: po.isOverdue,
        receiptLinks: line.receiptLinks,
      }))
    )

    return NextResponse.json({
      rows,
      candidateActs: recentActs,
      candidateArrivals: recentArrivals,
    })
  } catch (error: any) {
    console.error('Supply deliveries GET error:', error)
    return NextResponse.json({ error: error?.message || 'Yetkazib berish jadvalini olishda xatolik' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canLinkSupplyReceipts(session.role)) {
      return NextResponse.json({ error: 'Qabul bog‘lashga ruxsat yo‘q (RBAC)' }, { status: 403 })
    }

    const body = await req.json()
    const result = await linkReceiptToPoLine({
      purchaseOrderId: Number(body.purchaseOrderId),
      purchaseOrderItemId: Number(body.purchaseOrderItemId),
      sourceTable: body.sourceTable || 'SHOP_ARRIVAL',
      sourceId: body.sourceId ? Number(body.sourceId) : null,
      actNumber: body.actNumber || null,
      batchNumber: body.batchNumber || null,
      deliveredQuantity: Number(body.deliveredQuantity || 0),
      acceptedQuantity: Number(body.acceptedQuantity || 0),
      rejectedQuantity: Number(body.rejectedQuantity || 0),
      actualUnitPrice: body.actualUnitPrice != null && body.actualUnitPrice !== '' ? Number(body.actualUnitPrice) : null,
      receiptDate: body.receiptDate || tashkentDate(),
      createShopArrivalIfMissing: Boolean(body.createShopArrivalIfMissing),
      idempotencyKey: body.idempotencyKey || null,
      actor: { id: session.id, name: session.name },
    })

    return NextResponse.json(result, { status: result.duplicate ? 200 : 201 })
  } catch (error: any) {
    const msg = error?.message || 'Qabul bog‘lashda xatolik'
    const code =
      msg === 'PO_NOT_APPROVED'
        ? 409
        : msg.includes('INVALID_') || msg.includes('EXCEEDS') || msg.includes('NOT_FOUND') || msg.includes('CANCELLED')
          ? 400
          : 500
    return NextResponse.json({ error: msg }, { status: code })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canApproveSupplyDocuments(session.role)) {
      return NextResponse.json({ error: 'Qabul bog‘lanishini bekor (storno) qilish faqat Direktor/Admin uchun' }, { status: 403 })
    }

    const body = await req.json()
    const res = await reversePoReceiptLink({
      purchaseOrderId: Number(body.purchaseOrderId),
      linkId: String(body.linkId || ''),
      reason: String(body.reason || ''),
      actor: { id: session.id, name: session.name },
    })

    return NextResponse.json(res)
  } catch (error: any) {
    const msg = error?.message || 'Storno bajarishda xatolik'
    const status = msg.includes('REQUIRED')
      ? 400
      : msg === 'RECEIPT_LINK_NOT_FOUND_OR_REVERSED' || msg === 'PO_NOT_FOUND' || msg === 'PO_META_NOT_FOUND'
        ? 404
        : 500
    return NextResponse.json({ error: msg }, { status })
  }
}
