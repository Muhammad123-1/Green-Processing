import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import {
  canApproveSupplyDocuments,
  canCreatePurchaseRequest,
  canViewSupply,
} from '@/lib/supplyAuth'
import {
  createPurchaseRequest,
  loadPurchaseRequests,
  transitionPurchaseRequest,
} from '@/lib/supplyProcurementService'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canViewSupply(session.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { searchParams } = new URL(req.url)
    const status = searchParams.get('status')?.trim().toUpperCase() || ''
    const q = searchParams.get('q')?.trim().toLowerCase() || ''

    const list = await loadPurchaseRequests()
    const filtered = list.filter((r) => {
      if (status && status !== 'ALL' && r.status !== status) return false
      if (q) {
        const hay = `${r.prNumber} ${r.reason} ${r.lines.map((l) => l.productName).join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    return NextResponse.json({ items: filtered, total: filtered.length })
  } catch (error: any) {
    console.error('Supply requests GET error:', error)
    return NextResponse.json({ error: error?.message || 'PR ro‘yxatini olishda xatolik' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canCreatePurchaseRequest(session.role)) {
      return NextResponse.json({ error: 'Talabnoma yaratishga ruxsat yo‘q (RBAC)' }, { status: 403 })
    }

    const body = await req.json()
    const result = await createPurchaseRequest({
      needDate: body.needDate,
      warehouseId: body.warehouseId ? Number(body.warehouseId) : null,
      department: body.department || null,
      sourceType: body.sourceType || 'MANUAL',
      sourcePlanRef: body.sourcePlanRef || null,
      reason: body.reason,
      notes: body.notes || null,
      isEmergency: Boolean(body.isEmergency),
      submitImmediately: Boolean(body.submitImmediately),
      idempotencyKey: body.idempotencyKey || null,
      lines: body.lines || [],
      actor: { id: session.id, name: session.name },
    })

    return NextResponse.json(result, { status: result.duplicate ? 200 : 201 })
  } catch (error: any) {
    const msg = error?.message || 'PR yaratishda xatolik'
    const code = msg.startsWith('INVALID_') || msg.endsWith('_REQUIRED') || msg.startsWith('PRODUCT_NOT_FOUND') ? 400 : 500
    return NextResponse.json({ error: msg }, { status: code })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await req.json()
    const action = String(body.action || '').toUpperCase() as 'SUBMIT' | 'APPROVE' | 'REJECT' | 'CANCEL'
    if (!['SUBMIT', 'APPROVE', 'REJECT', 'CANCEL'].includes(action)) {
      return NextResponse.json({ error: 'Noto‘g‘ri amal (action)' }, { status: 400 })
    }

    if (action === 'APPROVE' || action === 'REJECT') {
      if (!canApproveSupplyDocuments(session.role)) {
        return NextResponse.json({ error: 'Talabnomani tasdiqlash/rad etish faqat Direktor yoki Admin uchun (RBAC)' }, { status: 403 })
      }
    } else if (!canCreatePurchaseRequest(session.role)) {
      return NextResponse.json({ error: 'Ruxsat yo‘q (RBAC)' }, { status: 403 })
    }

    const updated = await transitionPurchaseRequest({
      id: body.id,
      action,
      expectedVersion: body.expectedVersion !== undefined ? Number(body.expectedVersion) : undefined,
      rejectedReason: body.rejectedReason || null,
      actor: { id: session.id, name: session.name },
    })

    return NextResponse.json({ pr: updated })
  } catch (error: any) {
    const msg = error?.message || 'PR holatini o‘zgartirishda xatolik'
    const status =
      msg === 'VERSION_CONFLICT' || msg === 'ALREADY_APPROVED_CONFLICT' || msg.startsWith('INVALID_TRANSITION') || msg === 'CANNOT_CANCEL_ORDERED_PR'
        ? 409
        : msg === 'PR_NOT_FOUND'
          ? 404
          : 500
    return NextResponse.json({ error: msg }, { status })
  }
}
