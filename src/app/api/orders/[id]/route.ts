import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { canLinkSupplyReceipts, canManagePurchaseOrders } from '@/lib/supplyAuth'
import { invalidateSupplyDashboardCache } from '@/lib/supplyDashboardCache'
import { tashkentDate } from '@/lib/reportPeriod'
import { checkReceivedQuantities, isOrderStatus, optionalQuantity, parseExpectedDate } from '@/lib/orderInput'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import { getNextShopArrivalBatch } from '@/lib/batchNumbering'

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

    const existing = await prisma.order.findUnique({ where: { id: numId } })
    if (!existing) {
      return NextResponse.json({ error: 'Buyurtma topilmadi' }, { status: 404 })
    }

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: "So'rov noto'g'ri" }, { status: 400 })
    }

    // Once the warehouse weighed the load under Receiving & invoices, that receipt owns the received
    // quantities and the stock entry; a manual reconcile would add the same load to stock a second time.
    if (['deliveredQuantity', 'acceptedQuantity', 'rejectedQuantity', 'syncArrival'].some((k) => body[k] !== undefined && body[k] !== false)) {
      const receipt = await prisma.goodsReceipt.findUnique({ where: { orderId: numId }, select: { status: true } })
      if (receipt && receipt.status !== 'CANCELLED') {
        return NextResponse.json(
          { error: "Bu buyurtma «Qabul va nakladnoy» orqali qabul qilingan: miqdor va kirim o'sha yerda. Farq bo'lsa, «Farqlar» tabida hal qiling." },
          { status: 409 },
        )
      }
      // a purchase order (ZK-…) enters the stock only when the Zavsklad confirms it under «Qabul va nakladnoy»
      if (!receipt && existing.purchaseNo) {
        return NextResponse.json(
          { error: `${existing.purchaseNo} xarid buyurtmasi: yukni Zavsklad «Qabul va nakladnoy» sahifasida tortib tasdiqlaydi — omborga kirim faqat shundan keyin bo'ladi.` },
          { status: 409 },
        )
      }
    }
    const bad = (error: string) => NextResponse.json({ error }, { status: 400 })
    const updateData: any = {}

    // Warehouse / QC record what arrived; product, supplier, price and plan belong to procurement
    const isProcurement = canManagePurchaseOrders(session.role)
    const procurementFields = ['productId', 'supplierId', 'supplierName', 'quantity', 'unit', 'expectedDate', 'timeRange', 'price']
    if (!isProcurement) {
      const denied = procurementFields.filter((k) => body[k] !== undefined)
      if (denied.length) {
        return NextResponse.json({ error: `Bu maydonlarni faqat ta'minot bo'limi o'zgartiradi: ${denied.join(', ')}` }, { status: 403 })
      }
    }

    if (body.status !== undefined) {
      if (!isOrderStatus(body.status)) return bad("Buyurtma holati noto'g'ri")
      updateData.status = body.status
    }
    if (body.imageUrl !== undefined) updateData.imageUrl = body.imageUrl
    if (body.productId !== undefined) {
      const productId = Number(body.productId)
      if (!Number.isInteger(productId) || !(await prisma.product.findUnique({ where: { id: productId }, select: { id: true } }))) {
        return bad('Mahsulot topilmadi')
      }
      updateData.productId = productId
    }
    if (body.supplierId !== undefined) {
      if (body.supplierId === null || body.supplierId === '') updateData.supplierId = null
      else {
        const supplierId = Number(body.supplierId)
        if (!Number.isInteger(supplierId) || !(await prisma.supplier.findUnique({ where: { id: supplierId }, select: { id: true } }))) {
          return bad("Ta'minotchi topilmadi")
        }
        updateData.supplierId = supplierId
      }
    }
    if (body.supplierName !== undefined) updateData.supplierName = body.supplierName?.trim() || null
    if (body.quantity !== undefined) {
      const q = optionalQuantity(body.quantity, 'Miqdor')
      if (!q.ok) return bad(q.error)
      if (!q.value || q.value <= 0) return bad("Buyurtma miqdori 0 dan katta bo'lishi shart")
      updateData.quantity = q.value
    }
    if (body.unit !== undefined) updateData.unit = body.unit
    if (body.expectedDate !== undefined) {
      const d = parseExpectedDate(body.expectedDate)
      if (!d.ok) return bad(d.error)
      updateData.expectedDate = d.value
    }
    if (body.timeRange !== undefined) updateData.timeRange = body.timeRange
    if (body.notes !== undefined) updateData.notes = body.notes
    if (body.warehouseNotes !== undefined) updateData.warehouseNotes = body.warehouseNotes
    for (const [field, label] of [
      ['price', 'Narx'],
      ['deliveredQuantity', 'Yetkazilgan miqdor'],
      ['acceptedQuantity', 'Qabul qilingan miqdor'],
      ['rejectedQuantity', 'Rad etilgan miqdor'],
    ] as const) {
      const r = optionalQuantity(body[field], label)
      if (!r.ok) return bad(r.error)
      if (r.value !== undefined) updateData[field] = r.value
    }
    const qtyError = checkReceivedQuantities({
      delivered: updateData.deliveredQuantity !== undefined ? updateData.deliveredQuantity : existing.deliveredQuantity,
      accepted: updateData.acceptedQuantity !== undefined ? updateData.acceptedQuantity : existing.acceptedQuantity,
      rejected: updateData.rejectedQuantity !== undefined ? updateData.rejectedQuantity : existing.rejectedQuantity,
    })
    if (qtyError) return bad(qtyError)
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
        const today = tashkentDate()
        // the same delivery sent twice must not become two arrivals
        const existingArr = await prisma.shopArrival.findFirst({
          where: {
            date: today,
            nomenclature: order.product.name,
            supplier: order.supplierName || "Ta'minotchi",
            quantity: usableAccepted,
          }
        })
        if (!existingArr) {
          // no batch given: the product's next number of this month (1 on a new month)
          const batchTag = body.arrivalBatch?.trim() || (await getNextShopArrivalBatch(order.product.name, today))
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
    return serverErrorResponse(error, 'Update order error', 'Buyurtmani yangilashda xatolik')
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
    return serverErrorResponse(error, 'Delete order error', "Buyurtmani o'chirishda xatolik")
  }
}
