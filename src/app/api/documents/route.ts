import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import {
  canApproveSupplyDocuments,
  canCreatePurchaseRequest,
  canLinkSupplyReceipts,
  canViewSupply,
} from '@/lib/supplyAuth'
import {
  createDigitalDocument,
  DigitalDocumentType,
  loadDigitalDocuments,
  transitionDigitalDocument,
} from '@/lib/digitalDocumentService'
import { extractIdempotencyKey, withIdempotencyGuard } from '@/lib/idempotencyGuard'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canViewSupply(session.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { searchParams } = new URL(req.url)
    const docType = searchParams.get('docType')?.trim().toUpperCase() || ''
    const status = searchParams.get('status')?.trim().toUpperCase() || ''
    const q = searchParams.get('q')?.trim().toLowerCase() || ''

    const docs = await loadDigitalDocuments()
    const filtered = docs.filter((d) => {
      if (docType && docType !== 'ALL' && d.docType !== docType) return false
      if (status && status !== 'ALL' && d.status !== status) return false
      if (q) {
        const hay = `${d.docNumber} ${d.docType} ${d.supplierName || ''} ${d.reason} ${d.lines.map((l) => `${l.productNameUz} ${l.productNameRu} ${l.productNameEn} ${l.batchNumber || ''}`).join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    return NextResponse.json({ items: filtered, total: filtered.length })
  } catch (error: any) {
    console.error('Digital documents GET error:', error)
    return NextResponse.json({ error: error?.message || 'Hujjatlarni olishda xatolik' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canCreatePurchaseRequest(session.role) && !canLinkSupplyReceipts(session.role)) {
      return NextResponse.json({ error: 'Hujjat yaratishga ruxsat yo‘q (RBAC)' }, { status: 403 })
    }

    const body = await req.json()
    const idempotencyKey = extractIdempotencyKey(req, body)

    const guarded = await withIdempotencyGuard({
      scope: 'DIGITAL_DOCUMENT_CREATE',
      key: idempotencyKey,
      payload: body,
      execute: async () => {
        const res = await createDigitalDocument({
          docType: (body.docType || 'INCOMING_WAYBILL') as DigitalDocumentType,
          effectiveDate: body.effectiveDate,
          warehouseId: body.warehouseId ? Number(body.warehouseId) : null,
          supplierId: body.supplierId ? Number(body.supplierId) : null,
          fromPoId: body.fromPoId ? Number(body.fromPoId) : null,
          currency: body.currency || 'UZS',
          reason: body.reason,
          notes: body.notes,
          idempotencyKey,
          lines: body.lines,
          actor: { id: session.id, name: session.name },
        })
        return { statusCode: res.duplicate ? 200 : 201, body: res }
      },
    })

    return NextResponse.json(guarded.body, { status: guarded.statusCode })
  } catch (error: any) {
    const msg = error?.message || 'Hujjat yaratishda xatolik'
    const code = msg.startsWith('IDEMPOTENCY_PAYLOAD_CONFLICT')
      ? 409
      : msg.includes('REQUIRED') || msg.includes('INVALID_') || msg.includes('NOT_FOUND') || msg.includes('CANCELLED')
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
    const action = String(body.action || '').toUpperCase() as
      | 'SUBMIT'
      | 'APPROVE'
      | 'POST'
      | 'REJECT'
      | 'CANCEL'
      | 'REVERSE'
    if (!['SUBMIT', 'APPROVE', 'POST', 'REJECT', 'CANCEL', 'REVERSE'].includes(action)) {
      return NextResponse.json({ error: 'Noto‘g‘ri hujjat amali (action)' }, { status: 400 })
    }

    if (action === 'APPROVE' || action === 'REJECT' || action === 'REVERSE') {
      if (!canApproveSupplyDocuments(session.role)) {
        return NextResponse.json({ error: 'Tasdiqlash/Rad etish/Storno faqat Direktor yoki Admin uchun (RBAC)' }, { status: 403 })
      }
    } else if (action === 'POST') {
      if (!canLinkSupplyReceipts(session.role)) {
        return NextResponse.json({ error: 'Posting uchun ruxsat yo‘q (RBAC)' }, { status: 403 })
      }
    } else if (!canCreatePurchaseRequest(session.role) && !canLinkSupplyReceipts(session.role)) {
      return NextResponse.json({ error: 'Ruxsat yo‘q (RBAC)' }, { status: 403 })
    }

    const updated = await transitionDigitalDocument({
      id: String(body.id || ''),
      action,
      expectedVersion: body.expectedVersion !== undefined ? Number(body.expectedVersion) : undefined,
      reason: body.reason || null,
      actor: { id: session.id, name: session.name },
    })

    return NextResponse.json({ doc: updated })
  } catch (error: any) {
    const msg = error?.message || 'Hujjat holatini o‘zgartirishda xatolik'
    const code =
      msg === 'DOCUMENT_NOT_FOUND'
        ? 404
        : msg === 'REVERSAL_REASON_REQUIRED'
          ? 400
          : msg.includes('CONFLICT') ||
              msg.includes('IMMUTABLE') ||
              msg.includes('INVALID_TRANSITION') ||
              msg.includes('MUST_BE_APPROVED') ||
              msg.includes('ALREADY_REVERSED') ||
              msg.includes('ONLY_POSTED') ||
              msg.includes('CANNOT_CANCEL') ||
              msg === 'PO_NOT_APPROVED' ||
              msg === 'PO_IS_CANCELLED' ||
              msg.startsWith('SOURCE_QTY_EXCEEDS')
            ? 409
            : 500
    return NextResponse.json({ error: msg }, { status: code })
  }
}

export async function DELETE() {
  return NextResponse.json(
    { error: 'Tasdiqlangan va posting qilingan hujjatlarni DELETE qilish taqiqlangan. REVERSE amali ishlating.' },
    { status: 405 }
  )
}
