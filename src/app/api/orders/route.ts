import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { canManagePurchaseOrders, canViewSupply } from '@/lib/supplyAuth'
import { invalidateSupplyDashboardCache } from '@/lib/supplyDashboardCache'
import { checkReceivedQuantities, optionalQuantity, parseExpectedDate } from '@/lib/orderInput'
import { serverErrorResponse } from '@/lib/apiErrorResponse'

export async function GET() {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!canViewSupply(session.role) && session.role !== 'SUPPLIER') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    // a supplier account sees only its own orders; one not linked to a supplier sees none (was: all)
    const where = session.role === 'SUPPLIER' ? { supplierId: session.supplierId ?? -1 } : {}
    const orders = await prisma.order.findMany({
      where,
      include: {
        product: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    })
    return NextResponse.json(orders)
  } catch (error) {
    return serverErrorResponse(error, 'Fetch orders error', 'Buyurtmalarni yuklashda xatolik')
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!canManagePurchaseOrders(session.role)) {
      return NextResponse.json({ error: 'Ruxsat yo‘q (RBAC)' }, { status: 403 })
    }
    const body = await request.json()

    const numProductId = parseInt(body.productId)
    if (isNaN(numProductId)) {
      return NextResponse.json({ error: 'Mahsulot tanlanmagan yoki noto\'g\'ri' }, { status: 400 })
    }

    const numQuantity = parseFloat(body.quantity)
    if (isNaN(numQuantity) || numQuantity <= 0) {
      return NextResponse.json({ error: "Buyurtma miqdori 0 dan katta bo'lishi shart" }, { status: 400 })
    }

    // No date sent: tomorrow (the forms' default). A date that was sent but is not a date is an error,
    // not silently replaced.
    let parsedExpectedDate: Date
    if (body.expectedDate === undefined || body.expectedDate === null || body.expectedDate === '') {
      parsedExpectedDate = new Date()
      parsedExpectedDate.setDate(parsedExpectedDate.getDate() + 1)
    } else {
      const d = parseExpectedDate(body.expectedDate)
      if (!d.ok) return NextResponse.json({ error: d.error }, { status: 400 })
      parsedExpectedDate = d.value
    }

    // a new order always starts open; receiving goes through the QC / reconcile flow
    if (body.status !== undefined && body.status !== null && body.status !== 'PENDING') {
      return NextResponse.json({ error: 'Yangi buyurtma faqat PENDING holatida yaratiladi' }, { status: 400 })
    }

    let numSupplierId: number | null = null
    if (body.supplierId !== undefined && body.supplierId !== null && body.supplierId !== '') {
      numSupplierId = Number(body.supplierId)
      if (!Number.isInteger(numSupplierId) || numSupplierId <= 0) return NextResponse.json({ error: 'Ta‘minotchi noto‘g‘ri' }, { status: 400 })
    }
    const price = optionalQuantity(body.price, 'Narx')
    const delivered = optionalQuantity(body.deliveredQuantity, 'Yetkazilgan miqdor')
    const accepted = optionalQuantity(body.acceptedQuantity, 'Qabul qilingan miqdor')
    const rejected = optionalQuantity(body.rejectedQuantity, 'Rad etilgan miqdor')
    for (const r of [price, delivered, accepted, rejected]) if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 })
    const numPrice = price.ok ? price.value ?? null : null
    const numDelivered = delivered.ok ? delivered.value ?? null : null
    const numAccepted = accepted.ok ? accepted.value ?? null : null
    const numRejected = rejected.ok ? rejected.value ?? null : null
    const qtyError = checkReceivedQuantities({ delivered: numDelivered, accepted: numAccepted, rejected: numRejected })
    if (qtyError) return NextResponse.json({ error: qtyError }, { status: 400 })

    // Verify product exists
    const product = await prisma.product.findUnique({
      where: { id: numProductId }
    })
    if (!product) {
      return NextResponse.json({ error: 'Bunday mahsulot topilmadi' }, { status: 404 })
    }
    let supplierName: string | null = body.supplierName?.trim() || null
    if (numSupplierId !== null) {
      const supplier = await prisma.supplier.findUnique({ where: { id: numSupplierId }, select: { name: true } })
      if (!supplier) return NextResponse.json({ error: 'Bunday ta‘minotchi topilmadi' }, { status: 404 })
      supplierName = supplierName || supplier.name
    }

    const order = await prisma.order.create({
      data: {
        productId: numProductId,
        supplierId: numSupplierId,
        supplierName,
        quantity: numQuantity,
        unit: body.unit || product.unit || 'kg',
        expectedDate: parsedExpectedDate,
        timeRange: body.timeRange?.trim() || null,
        status: 'PENDING',
        price: numPrice,
        notes: body.notes?.trim() || null,
        warehouseNotes: body.warehouseNotes?.trim() || (numSupplierId ? null : body.notes?.trim()) || null,
        deliveredQuantity: numDelivered,
        acceptedQuantity: numAccepted,
        rejectedQuantity: numRejected,
      },
      include: {
        product: true,
      }
    })

    // Avtomatik ravishda chatga xabar yuborish (Sklad yoki Ta'minotchi zayavkasi)
    try {
      const zayavkaText = `🟢 YANGI ZAYAVKA / BUYURTMA:
Mahsulot: ${order.product.name}
Miqdor: ${order.quantity} ${order.unit}
Kelish vaqti: ${new Date(order.expectedDate).toLocaleDateString()} (${order.timeRange || 'Vaqt belgilanmagan'})
Ta'minotchi: ${order.supplierName || 'Hali tanlanmagan'}
Izoh: ${order.notes || 'Yo\'q'}`

      await prisma.chatMessage.create({
        data: {
          sender: 'TIZIM',
          text: zayavkaText,
          groupId: 'qa_warehouse'
        }
      })
    } catch (chatErr) {
      console.warn('Could not post order notification to chat:', chatErr)
    }

    try {
      invalidateSupplyDashboardCache()
    } catch {}

    return NextResponse.json(order, { status: 201 })
  } catch (error: any) {
    return serverErrorResponse(error, 'Create order error', 'Buyurtmani yaratishda xatolik')
  }
}
