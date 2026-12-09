import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { canManageSupplierCatalog, canViewSupply } from '@/lib/supplyAuth'
import { findSupplierByName } from '@/lib/supplierLookup'
import { serverErrorResponse } from '@/lib/apiErrorResponse'

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id } = await params
    const numId = parseInt(id)
    if (isNaN(numId)) {
      return NextResponse.json({ error: 'Noto\'g\'ri ta\'minotchi ID' }, { status: 400 })
    }

    // staff with supply access, or a supplier account looking at its own card
    const ownCard = session.role === 'SUPPLIER' && session.supplierId === numId
    if (!canViewSupply(session.role) && !ownCard) {
      return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })
    }

    const supplier = await prisma.supplier.findUnique({
      where: { id: numId },
      include: {
        users: {
          where: { role: 'SUPPLIER' },
          select: {
            id: true,
            name: true,
            username: true,
            password: true,
            role: true,
            isActive: true,
            createdAt: true,
          },
        },
        orders: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                unit: true,
                category: true,
              },
            },
            inspections: {
              select: {
                id: true,
                actNumber: true,
                status: true,
                quantity: true,
                acceptedQuantity: true,
                rejectedQuantity: true,
                inspectionDate: true,
                conclusion: true,
              },
              orderBy: { inspectionDate: 'desc' },
              take: 1,
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    })

    if (!supplier) {
      return NextResponse.json({ error: 'Ta\'minotchi topilmadi' }, { status: 404 })
    }
    // the portal password is shown to Supply and management only (they pass it on to the supplier)
    const seesPassword = ['ADMIN', 'DIRECTOR', 'SUPPLY'].includes(String(session.role || '').toUpperCase())
    if (!seesPassword) for (const u of supplier.users as Array<{ password?: string }>) delete u.password

    // Also find arrivals for this supplier in ShopArrival
    const searchTerms = [supplier.name, supplier.shortName].filter(Boolean) as string[]
    const arrivals = await prisma.shopArrival.findMany({
      where: {
        OR: searchTerms.map((term) => ({
          supplier: { contains: term, mode: 'insensitive' },
        })),
      },
      select: {
        id: true,
        date: true,
        nomenclature: true,
        quantity: true,
        supplier: true,
        batch: true,
      },
      orderBy: { date: 'desc' },
      take: 50,
    })

    // Compute stats
    let totalDeliveredKg = 0
    let pendingCount = 0
    let inTransitCount = 0
    let deliveredCount = 0

    supplier.orders.forEach((ord) => {
      if (ord.status === 'PENDING') pendingCount++
      if (ord.status === 'IN_TRANSIT') inTransitCount++
      if (ord.status === 'DELIVERED') {
        deliveredCount++
        totalDeliveredKg += ord.deliveredQuantity || ord.acceptedQuantity || ord.quantity || 0
      }
    })

    // Sum up shopArrival deliveries as well
    const arrivalTotalKg = arrivals.reduce((sum, a) => sum + (Number(a.quantity) || 0), 0)

    return NextResponse.json({
      supplier,
      arrivals,
      stats: {
        totalOrders: supplier.orders.length,
        pendingOrders: pendingCount,
        inTransitOrders: inTransitCount,
        deliveredOrders: deliveredCount,
        totalDeliveredKg: Math.round(totalDeliveredKg || arrivalTotalKg),
        arrivalsCount: arrivals.length,
      },
    })
  } catch (err: any) {
    console.error('Fetch supplier details error:', err)
    return NextResponse.json({ error: err.message || 'Xatolik' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest, { params }: Params) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canManageSupplierCatalog(session.role)) return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })
    const { id } = await params
    const numId = Number(id)
    if (!Number.isInteger(numId)) return NextResponse.json({ error: "Noto'g'ri ta'minotchi ID" }, { status: 400 })
    const existing = await prisma.supplier.findUnique({ where: { id: numId }, select: { id: true } })
    if (!existing) return NextResponse.json({ error: "Ta'minotchi topilmadi" }, { status: 404 })

    const body = await request.json().catch(() => ({}))
    // only the fields that were sent change (a missing category no longer resets it to a default)
    const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
    const data: Record<string, string | null> = {}
    if (body.name !== undefined) {
      const name = text(body.name)
      if (!name) return NextResponse.json({ error: "Ta'minotchi nomi kiritilishi shart" }, { status: 400 })
      const duplicate = await findSupplierByName(name, numId)
      if (duplicate) {
        return NextResponse.json({ error: `Bunday nomli ta'minotchi allaqachon bor: "${duplicate.name}"`, existingId: duplicate.id }, { status: 409 })
      }
      data.name = name
    }
    for (const k of ['shortName', 'address', 'phone', 'email', 'certificate'] as const) {
      if (body[k] !== undefined) data[k] = text(body[k])
    }
    if (body.category !== undefined && text(body.category)) data.category = text(body.category)

    const supplier = await prisma.supplier.update({ where: { id: numId }, data })
    return NextResponse.json(supplier)
  } catch (error) {
    return serverErrorResponse(error, 'Error updating supplier', "Ta'minotchini saqlashda xatolik")
  }
}

/** Deactivates (history — arrivals, acts, orders, payments — stays linked). */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canManageSupplierCatalog(session.role)) return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })
    const { id } = await params
    const numId = Number(id)
    if (!Number.isInteger(numId)) return NextResponse.json({ error: "Noto'g'ri ta'minotchi ID" }, { status: 400 })
    const existing = await prisma.supplier.findUnique({ where: { id: numId }, select: { id: true } })
    if (!existing) return NextResponse.json({ error: "Ta'minotchi topilmadi" }, { status: 404 })
    await prisma.supplier.update({ where: { id: numId }, data: { isActive: false } })
    return NextResponse.json({ success: true })
  } catch (error) {
    return serverErrorResponse(error, 'Error deactivating supplier', "Ta'minotchini o'chirishda xatolik")
  }
}
