import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import {
  canApproveSupplyDocuments,
  canManagePurchaseOrders,
  canViewSupply,
} from '@/lib/supplyAuth'
import {
  createPurchaseOrder,
  loadPurchaseOrdersEnriched,
  transitionOrEditPurchaseOrder,
} from '@/lib/supplyProcurementService'
import { tashkentDate } from '@/lib/reportPeriod'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canViewSupply(session.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { searchParams } = new URL(req.url)
    const status = searchParams.get('status')?.trim().toUpperCase() || ''
    const supplierId = searchParams.get('supplierId') ? Number(searchParams.get('supplierId')) : null
    const q = searchParams.get('q')?.trim().toLowerCase() || ''

    const items = await loadPurchaseOrdersEnriched(tashkentDate())
    const filtered = items.filter((po: any) => {
      if (status && status !== 'ALL') {
        if (status === 'OVERDUE') {
          if (!po.isOverdue) return false
        } else if (po.status !== status) {
          return false
        }
      }
      if (supplierId && po.supplierId !== supplierId) return false
      if (q) {
        const hay = `${po.poNumber} ${po.supplierName} ${po.prNumber || ''} ${po.lines.map((l: any) => `${l.nameUz} ${l.nameRu} ${l.nameEn}`).join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    return NextResponse.json({ items: filtered, total: filtered.length })
  } catch (error: any) {
    console.error('Supply PO GET error:', error)
    return NextResponse.json({ error: error?.message || 'PO ro‘yxatini olishda xatolik' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canManagePurchaseOrders(session.role)) {
      return NextResponse.json({ error: 'Xarid buyurtmasi yaratishga ruxsat yo‘q (RBAC)' }, { status: 403 })
    }

    const body = await req.json()
    const created = await createPurchaseOrder({
      supplierId: Number(body.supplierId),
      purchaseRequestId: body.purchaseRequestId || null,
      expectedDate: body.expectedDate || null,
      currency: body.currency || 'UZS',
      warehouseId: body.warehouseId ? Number(body.warehouseId) : null,
      paymentTerms: body.paymentTerms || null,
      isEmergency: Boolean(body.isEmergency),
      notes: body.notes || null,
      idempotencyKey: body.idempotencyKey || null,
      lines: body.lines || [],
      actor: { id: session.id, name: session.name },
    })

    const { duplicate, ...purchaseOrder } = created
    return NextResponse.json({ purchaseOrder, duplicate }, { status: duplicate ? 200 : 201 })
  } catch (error: any) {
    const msg = error?.message || 'PO yaratishda xatolik'
    const code =
      msg.includes('REQUIRED') ||
      msg.includes('INVALID_') ||
      msg.includes('NOT_FOUND') ||
      msg.includes('UNSUPPORTED_CURRENCY') ||
      msg.includes('PR_MUST_BE_APPROVED') ||
      msg.includes('PR_LINE_OVER_ORDERED') ||
      msg.includes('PR_LINE_PRODUCT_MISMATCH')
        ? 400
        : 500
    return NextResponse.json({ error: msg }, { status: code })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await req.json()
    const action = String(body.action || '').toUpperCase() as 'APPROVE' | 'SEND' | 'CANCEL' | 'UPDATE_TERMS'
    if (!['APPROVE', 'SEND', 'CANCEL', 'UPDATE_TERMS'].includes(action)) {
      return NextResponse.json({ error: 'Noto‘g‘ri amal' }, { status: 400 })
    }

    if (action === 'APPROVE') {
      if (!canApproveSupplyDocuments(session.role)) {
        return NextResponse.json({ error: 'Buyurtmani tasdiqlash faqat Direktor yoki Admin uchun (RBAC)' }, { status: 403 })
      }
    } else if (!canManagePurchaseOrders(session.role)) {
      return NextResponse.json({ error: 'Ruxsat yo‘q (RBAC)' }, { status: 403 })
    }

    const updated = await transitionOrEditPurchaseOrder({
      poId: Number(body.poId),
      action,
      expectedVersion: body.expectedVersion !== undefined ? Number(body.expectedVersion) : undefined,
      expectedDate: body.expectedDate || null,
      reason: body.reason || null,
      lineUpdates: body.lineUpdates,
      actorCanApprove: canApproveSupplyDocuments(session.role),
      actor: { id: session.id, name: session.name },
    })

    return NextResponse.json(updated)
  } catch (error: any) {
    const msg = error?.message || 'PO yangilashda xatolik'
    const code =
      msg === 'VERSION_CONFLICT' ||
      msg.startsWith('INVALID_TRANSITION') ||
      msg.startsWith('QTY_BELOW_ACCEPTED') ||
      msg.startsWith('CANCELLED_EXCEEDS_OPEN') ||
      msg === 'PO_NOT_APPROVED' ||
      msg === 'ALREADY_CANCELLED' ||
      msg === 'CANNOT_EDIT_CANCELLED_PO'
        ? 409
        : msg === 'PO_NOT_FOUND'
          ? 404
          : msg.startsWith('INVALID_')
            ? 400
            : 500
    return NextResponse.json({ error: msg }, { status: code })
  }
}
