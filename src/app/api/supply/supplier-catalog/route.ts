import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { canManageSupplierCatalog, canViewSupply } from '@/lib/supplyAuth'
import {
  loadSupplierProductCatalog,
  upsertSupplierProductEntry,
} from '@/lib/supplyProcurementService'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canViewSupply(session.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { searchParams } = new URL(req.url)
    const supplierId = searchParams.get('supplierId') ? Number(searchParams.get('supplierId')) : null
    const catalog = await loadSupplierProductCatalog()
    const items = Object.values(catalog).filter((c) => !supplierId || c.supplierId === supplierId)

    return NextResponse.json({ items })
  } catch (error: any) {
    console.error('Supplier catalog GET error:', error)
    return NextResponse.json({ error: error?.message || 'Katalog yuklashda xatolik' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canManageSupplierCatalog(session.role)) {
      return NextResponse.json({ error: 'Ta’minotchi katalogini tahrirlash uchun ruxsat yo‘q (RBAC)' }, { status: 403 })
    }

    const body = await req.json()
    const entry = await upsertSupplierProductEntry({
      supplierId: Number(body.supplierId),
      productId: Number(body.productId),
      quotePrice: body.quotePrice !== undefined && body.quotePrice !== '' ? Number(body.quotePrice) : null,
      currency: body.currency || 'UZS',
      unit: body.unit || undefined,
      approvedLeadTimeDays:
        body.approvedLeadTimeDays !== undefined && body.approvedLeadTimeDays !== ''
          ? Number(body.approvedLeadTimeDays)
          : null,
      contractNumber: body.contractNumber ?? undefined,
      contractValidTo: body.contractValidTo ?? undefined,
      paymentTerms: body.paymentTerms ?? undefined,
      isPreferred: body.isPreferred !== undefined ? Boolean(body.isPreferred) : undefined,
      actor: { id: session.id, name: session.name },
    })

    return NextResponse.json({ item: entry })
  } catch (error: any) {
    const msg = error?.message || 'Katalog saqlashda xatolik'
    return NextResponse.json({ error: msg }, { status: msg.includes('NOT_FOUND') ? 404 : 500 })
  }
}
