import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { canLinkSupplyReceipts, canManagePurchaseOrders } from '@/lib/supplyAuth'
import { invalidateSupplyDashboardCache } from '@/lib/supplyDashboardCache'
import { tashkentDate } from '@/lib/reportPeriod'

type Params = { params: Promise<{ id: string }> }

export async function PUT(request: NextRequest, { params }: Params) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!canManagePurchaseOrders(session.role) && !canLinkSupplyReceipts(session.role)) {
      return NextResponse.json({ error: 'Ruxsat yo‘q (RBAC)' }, { status: 403 })
    }
    const { id } = await params
    const numId = parseInt(id)
    if (isNaN(numId)) {
      return NextResponse.json({ error: 'Noto\'g\'ri buyurtma ID' }, { status: 400 })
    }

    const body = await request.json()
    const updateData: any = {}

    if (body.status !== undefined) updateData.status = body.status
    if (body.imageUrl !== undefined) updateData.imageUrl = body.imageUrl
    if (body.productId !== undefined && !isNaN(parseInt(body.productId))) updateData.productId = parseInt(body.productId)
    if (body.supplierId !== undefined) {
      updateData.supplierId = body.supplierId && !isNaN(parseInt(body.supplierId)) ? parseInt(body.supplierId) : null
    }
    if (body.supplierName !== undefined) updateData.supplierName = body.supplierName?.trim() || null
    if (body.quantity !== undefined && !isNaN(parseFloat(body.quantity))) updateData.quantity = parseFloat(body.quantity)
    if (body.unit !== undefined) updateData.unit = body.unit
    if (body.expectedDate !== undefined) {
      const d = new Date(body.expectedDate)
      if (!isNaN(d.getTime())) updateData.expectedDate = d
    }
    if (body.timeRange !== undefined) updateData.timeRange = body.timeRange
    if (body.price !== undefined) {
      updateData.price = body.price && !isNaN(parseFloat(body.price)) ? parseFloat(body.price) : null
    }
    if (body.notes !== undefined) updateData.notes = body.notes
    if (body.warehouseNotes !== undefined) updateData.warehouseNotes = body.warehouseNotes
    if (body.deliveredQuantity !== undefined) {
      updateData.deliveredQuantity = body.deliveredQuantity !== null && !isNaN(parseFloat(body.deliveredQuantity)) ? parseFloat(body.deliveredQuantity) : null
    }
    if (body.acceptedQuantity !== undefined) {
      updateData.acceptedQuantity = body.acceptedQuantity !== null && !isNaN(parseFloat(body.acceptedQuantity)) ? parseFloat(body.acceptedQuantity) : null
    }
    if (body.rejectedQuantity !== undefined) {
      updateData.rejectedQuantity = body.rejectedQuantity !== null && !isNaN(parseFloat(body.rejectedQuantity)) ? parseFloat(body.rejectedQuantity) : null
    }
    if (body.actualDeliveryTime !== undefined) {
      const d = new Date(body.actualDeliveryTime)
      updateData.actualDeliveryTime = !isNaN(d.getTime()) ? d : null
    }

    const order = await prisma.order.update({
      where: { id: numId },
      data: updateData,
      include: { product: true }
    })

    // If syncArrival is requested, record ONLY accepted usable quantity into ShopArrival (never rejected qty!)
    const usableAccepted = updateData.acceptedQuantity ?? order.acceptedQuantity ?? 0
    if (body.syncArrival && usableAccepted > 0) {
      try {
        const batchTag = body.arrivalBatch?.trim() || `PRX-ORD-${order.id}`
        const existingArr = await prisma.shopArrival.findFirst({
          where: {
            batch: batchTag,
            nomenclature: order.product.name
          }
        })
        if (!existingArr) {
          const today = tashkentDate()
          await prisma.shopArrival.create({
            data: {
              date: today,
              nomenclature: order.product.name,
              quantity: usableAccepted,
              supplier: order.supplierName || 'Ta\'minotchi',
              batch: batchTag,
              finalDecision: 'Принято',
              editReason: (order.rejectedQuantity || 0) > 0 ? `Qabulda rad etilgan: ${order.rejectedQuantity}` : null
            }
          })
        }
      } catch (arrErr) {
        console.warn('Sync to shop arrival error:', arrErr)
      }
    }

    try {
      invalidateSupplyDashboardCache()
    } catch {}

    return NextResponse.json(order)
  } catch (error: any) {
    console.error('Update order error:', error)
    return NextResponse.json({ error: error.message || 'Failed to update order' }, { status: 500 })
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!canManagePurchaseOrders(session.role)) {
      return NextResponse.json({ error: 'Ruxsat yo‘q (RBAC)' }, { status: 403 })
    }
    const { id } = await params
    const numId = parseInt(id)
    if (isNaN(numId)) {
      return NextResponse.json({ error: 'Noto\'g\'ri buyurtma ID' }, { status: 400 })
    }

    const existing = await prisma.order.findUnique({
      where: { id: numId },
      include: { inspections: { select: { id: true } } },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Buyurtma topilmadi' }, { status: 404 })
    }
    if (existing.inspections.length > 0 || (existing.acceptedQuantity || 0) > 0) {
      return NextResponse.json(
        { error: 'Tasdiqlangan qabulga ega buyurtmani o‘chirib bo‘lmaydi; bekor qilish (CANCELLED) dan foydalaning' },
        { status: 409 }
      )
    }

    await prisma.order.delete({
      where: { id: numId }
    })
    try {
      invalidateSupplyDashboardCache()
    } catch {}
    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Delete order error:', error)
    return NextResponse.json({ error: error.message || 'Failed to delete order' }, { status: 500 })
  }
}
