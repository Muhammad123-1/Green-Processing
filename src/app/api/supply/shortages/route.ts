import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { canManagePurchaseOrders, canViewSupply } from '@/lib/supplyAuth'
import { invalidateSupplyDashboardCache } from '@/lib/supplyDashboardCache'
import { loadDeletedProductIds } from '@/lib/productTier'
import { inventoryMeta } from '@/lib/inventoryReport'
import { supplierLookupKey } from '@/lib/inventoryEvidence'
import { loadProductStockResolver } from '@/lib/productStockService'
import { stockSignal, type ProductStockSource } from '@/lib/productStock'

type RequisitionStage = 'PENDING_SUPPLIER' | 'DISPATCHED_TO_SUPPLIER' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED'

function requisitionStage(order: { status: string; supplierId: number | null }): RequisitionStage {
  if (order.status === 'CANCELLED') return 'CANCELLED'
  if (order.status === 'DELIVERED' || order.status === 'ACCEPTED') return 'DELIVERED'
  if (order.status === 'IN_TRANSIT' || order.status === 'SHIPPED') return 'IN_TRANSIT'
  return order.supplierId ? 'DISPATCHED_TO_SUPPLIER' : 'PENDING_SUPPLIER'
}

export async function GET(_request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Avtorizatsiyadan o\'ting / Unauthorized' }, { status: 401 })
    }
    if (!canViewSupply(session.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const [products, deletedIds, rawSuppliers, orders, arrivals, stock] = await Promise.all([
      prisma.product.findMany({
        select: { id: true, name: true, code: true, category: true, unit: true, type: true, minStockLevel: true },
        orderBy: { name: 'asc' },
      }),
      loadDeletedProductIds(),
      prisma.supplier.findMany({
        where: { isActive: true },
        select: { id: true, name: true, shortName: true, phone: true, category: true, address: true },
        orderBy: { name: 'asc' },
      }),
      prisma.order.findMany({
        include: {
          product: { select: { id: true, name: true, code: true, category: true, unit: true, type: true, minStockLevel: true } },
          supplier: { select: { id: true, name: true, phone: true, category: true } },
          inspections: {
            select: { id: true, actNumber: true, inspectionDate: true, quantity: true, status: true },
            orderBy: { inspectionDate: 'desc' },
            take: 1,
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.shopArrival.findMany({ select: { nomenclature: true, quantity: true, supplier: true } }),
      loadProductStockResolver(),
    ])

    // One entry per supplier (names differing only in case/punctuation/legal form are the same supplier)
    const supplierByKey = new Map<string, (typeof rawSuppliers)[number]>()
    for (const s of rawSuppliers) {
      const k = supplierLookupKey(s.name)
      if (k && !supplierByKey.has(k)) supplierByKey.set(k, s)
    }
    const suppliers = [...supplierByKey.values()]

    // Supplier that delivered the most of each product (by real arrivals) -> suggested supplier
    const supplierQtyByProduct = new Map<string, Map<string, number>>()
    for (const a of arrivals) {
      const q = Number(a.quantity)
      const sKey = supplierLookupKey(a.supplier)
      if (!Number.isFinite(q) || q <= 0 || !sKey) continue
      const cid = inventoryMeta(a.nomenclature).canonicalId
      const m = supplierQtyByProduct.get(cid) || new Map<string, number>()
      m.set(sKey, (m.get(sKey) || 0) + q)
      supplierQtyByProduct.set(cid, m)
    }
    const topSupplierOf = (canonicalId: string) => {
      const m = supplierQtyByProduct.get(canonicalId)
      if (!m) return null
      const [key] = [...m.entries()].sort((a, b) => b[1] - a[1])[0]
      return supplierByKey.get(key) || null
    }

    const stockFields = (p: { name: string; type?: string | null; minStockLevel: number | null }) => {
      const s = stock.stockOf(p)
      return {
        canonicalId: s.canonicalId,
        stock: s.quantity,
        stockEstimate: s.estimate,
        stockSource: s.source as ProductStockSource,
        signal: stockSignal(s, p.minStockLevel),
      }
    }

    const stockSignals = products
      .filter((p) => p.type !== 'FINISHED_GOOD' && !deletedIds.has(p.id))
      .map((p) => {
        const f = stockFields(p)
        const top = topSupplierOf(f.canonicalId)
        return {
          id: p.id,
          name: p.name,
          code: p.code,
          category: p.category,
          unit: p.unit || 'kg',
          minStockLevel: p.minStockLevel,
          ...f,
          topSupplierName: top?.name ?? null,
          topSupplierId: top?.id ?? null,
        }
      })

    const requisitions = orders.map((ord) => {
      const f = ord.product ? stockFields(ord.product) : null
      return {
        ...ord,
        currentStock: f?.stock ?? null,
        currentStockEstimate: f?.stockEstimate ?? null,
        stockSource: f?.stockSource ?? 'NO_DATA',
        stage: requisitionStage(ord),
      }
    })

    const count = (pred: (x: (typeof requisitions)[number]) => boolean) => requisitions.filter(pred).length
    return NextResponse.json({
      requisitions,
      stockSignals,
      suppliers,
      stockAsOf: stock.asOf,
      metrics: {
        pendingRequisitions: count((o) => o.stage === 'PENDING_SUPPLIER'),
        dispatchedToSupplier: count((o) => o.stage === 'DISPATCHED_TO_SUPPLIER' || o.stage === 'IN_TRANSIT'),
        deliveredOrders: count((o) => o.stage === 'DELIVERED'),
        depletedCount: stockSignals.filter((p) => p.signal === 'RED').length,
        lowCount: stockSignals.filter((p) => p.signal === 'YELLOW').length,
      },
    })
  } catch (error: any) {
    console.error('Shortages fetch error:', error)
    return NextResponse.json({ error: error.message || 'Failed to fetch shortages' }, { status: 500 })
  }
}

// Assign Supplier / Dispatch Purchase Order
export async function PATCH(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!canManagePurchaseOrders(session.role)) {
      return NextResponse.json({ error: 'Ta\'minotchiga buyurtma berishga ruxsat yo\'q (RBAC)' }, { status: 403 })
    }

    const body = await request.json()
    const { orderId, supplierId, quantity, expectedDate, timeRange, price, notes } = body

    if (!orderId) {
      return NextResponse.json({ error: 'Talabnoma (Order) ID kiritilmagan' }, { status: 400 })
    }
    if (!supplierId) {
      return NextResponse.json({ error: 'Ta\'minotchi tanlanmagan' }, { status: 400 })
    }

    const numOrderId = parseInt(orderId)
    const numSupplierId = parseInt(supplierId)

    const existingOrder = await prisma.order.findUnique({
      where: { id: numOrderId },
      include: { product: true }
    })
    if (!existingOrder) {
      return NextResponse.json({ error: 'Buyurtma topilmadi' }, { status: 404 })
    }
    // Re-dispatching would reset a closed order back to PENDING
    if (['DELIVERED', 'ACCEPTED', 'CANCELLED'].includes(existingOrder.status)) {
      return NextResponse.json({ error: 'Bu talabnoma yopilgan (yetkazilgan yoki bekor qilingan)' }, { status: 409 })
    }

    const supplier = await prisma.supplier.findUnique({
      where: { id: numSupplierId }
    })
    if (!supplier) {
      return NextResponse.json({ error: 'Bunday ta\'minotchi mavjud emas' }, { status: 404 })
    }

    const numQty = quantity && !isNaN(parseFloat(quantity)) ? parseFloat(quantity) : existingOrder.quantity
    let parsedDate = existingOrder.expectedDate
    if (expectedDate) {
      const d = new Date(expectedDate)
      if (!isNaN(d.getTime())) parsedDate = d
    }

    const numPrice = price && !isNaN(parseFloat(price)) ? parseFloat(price) : existingOrder.price

    // Preserve warehouse requisition notes if not already set
    const originalWarehouseNotes = (existingOrder as any).warehouseNotes || (!existingOrder.supplierId ? existingOrder.notes : null)

    // Update order with assigned supplier, price, and supply notes
    const updatedOrder = await prisma.order.update({
      where: { id: numOrderId },
      data: {
        supplierId: supplier.id,
        supplierName: supplier.name,
        quantity: numQty,
        expectedDate: parsedDate,
        timeRange: timeRange || existingOrder.timeRange || '09:00 - 12:00',
        price: numPrice,
        notes: notes !== undefined ? notes : null, // Ta'minot izohi (ta'minotchiga ketadi)
        warehouseNotes: originalWarehouseNotes,    // Sklad izohi (faqat korxona/ta'minotda qoladi)
        status: 'PENDING' // Sets status for supplier portal reception
      },
      include: {
        product: true,
        supplier: true
      }
    })

    // 1. Post notification into the Supplier's Portal Chat
    try {
      const supplierChatText = `🛒 YANGI BUYURTMA (Green Processing Ta'minot Bo'limidan):
Buyurtma №${updatedOrder.id}
Mahsulot: ${updatedOrder.product.name}
Buyurtma miqdori: ${updatedOrder.quantity.toLocaleString()} ${updatedOrder.unit || 'kg'}
Kutilayotgan kelish vaqti: ${new Date(updatedOrder.expectedDate).toLocaleDateString()} (${updatedOrder.timeRange || '09:00 - 12:00'})
${notes ? `Ta'minot izohi: ${notes}\n` : ''}Iltimos, shaxsiy kabinetingiz orqali buyurtmani qabul qiling va haydovchi/mashina ma'lumotlarini biriktiring!`

      await prisma.chatMessage.create({
        data: {
          sender: 'TA\'MINOT BO\'LIMI',
          text: supplierChatText,
          groupId: `supplier_${supplier.id}`
        }
      })
    } catch (chatErr) {
      console.warn('Failed to send supplier chat notification:', chatErr)
    }

    // 2. Post notification into QA & Warehouse Chat (Sifat Nazorati & Ombor)
    try {
      const generalChatText = `🚛 TA'MINOT BUYURTMASI BIRIKTIRILDI:
Sklad talabnomasi №${updatedOrder.id} bo'yicha "${supplier.name}" ta'minotchisiga "${updatedOrder.product.name}" (${updatedOrder.quantity} ${updatedOrder.unit || 'kg'}) buyurtma jo'natildi.
Muddati: ${new Date(updatedOrder.expectedDate).toLocaleDateString()}`

      await prisma.chatMessage.create({
        data: {
          sender: 'TIZIM (Snabjeniye)',
          text: generalChatText,
          groupId: 'qa_warehouse'
        }
      })
    } catch (genErr) {
      console.warn('Failed to post general chat:', genErr)
    }

    try {
      invalidateSupplyDashboardCache()
    } catch {}

    return NextResponse.json({
      success: true,
      message: `${supplier.name} ta'minotchisiga buyurtma muvaffaqiyatli jo'natildi!`,
      order: updatedOrder
    })
  } catch (error: any) {
    console.error('Shortage dispatch error:', error)
    return NextResponse.json({ error: error.message || 'Xatolik yuz berdi' }, { status: 500 })
  }
}

// Create new warehouse requisition or direct purchase order
export async function POST(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!canManagePurchaseOrders(session.role)) {
      return NextResponse.json({ error: 'Ta\'minotchiga buyurtma berishga ruxsat yo\'q (RBAC)' }, { status: 403 })
    }

    const body = await request.json()
    const { productId, supplierId, quantity, expectedDate, timeRange, price, notes } = body

    const numProductId = parseInt(productId)
    if (isNaN(numProductId)) {
      return NextResponse.json({ error: 'Mahsulot tanlanmagan' }, { status: 400 })
    }

    const numQty = parseFloat(quantity)
    if (isNaN(numQty) || numQty <= 0) {
      return NextResponse.json({ error: 'Miqdor 0 dan katta bo\'lishi shart' }, { status: 400 })
    }

    const product = await prisma.product.findUnique({ where: { id: numProductId } })
    if (!product) {
      return NextResponse.json({ error: 'Mahsulot topilmadi' }, { status: 404 })
    }

    const numSupplierId = supplierId && !isNaN(parseInt(supplierId)) ? parseInt(supplierId) : null
    let supplierName: string | null = null
    if (numSupplierId) {
      const s = await prisma.supplier.findUnique({ where: { id: numSupplierId } })
      supplierName = s?.name || null
    }

    let parsedDate = new Date(expectedDate)
    if (isNaN(parsedDate.getTime())) {
      parsedDate = new Date()
      parsedDate.setDate(parsedDate.getDate() + 1)
    }

    const newOrder = await prisma.order.create({
      data: {
        productId: numProductId,
        supplierId: numSupplierId,
        supplierName,
        quantity: numQty,
        unit: product.unit || 'kg',
        expectedDate: parsedDate,
        timeRange: timeRange?.trim() || '09:00 - 12:00',
        price: price && !isNaN(parseFloat(price)) ? parseFloat(price) : null,
        notes: numSupplierId ? (notes?.trim() || null) : null,
        warehouseNotes: !numSupplierId ? (notes?.trim() || null) : (body.warehouseNotes?.trim() || null),
        status: 'PENDING'
      },
      include: {
        product: true,
        supplier: true
      }
    })

    // If a supplier was directly selected, notify their chat
    if (numSupplierId) {
      try {
        const text = `🛒 YANGI BUYURTMA (Green Processing Ta'minot Bo'limidan):
Buyurtma №${newOrder.id}
Mahsulot: ${product.name}
Buyurtma miqdori: ${numQty.toLocaleString()} ${newOrder.unit}
Yetkazib berish sanasi: ${new Date(parsedDate).toLocaleDateString()} (${timeRange || '09:00 - 12:00'})
${notes ? `Izoh: ${notes}\n` : ''}Iltimos, portalingiz orqali buyurtmani tasdiqlang!`

        await prisma.chatMessage.create({
          data: {
            sender: 'TA\'MINOT BO\'LIMI',
            text,
            groupId: `supplier_${numSupplierId}`
          }
        })
      } catch {}
    } else {
      // Requisition from warehouse awaiting supply
      try {
        const text = `🔴 OMBORDAN TALABNOMA (Mahsulot qolmadi):
Mahsulot: ${product.name}
Kerakli miqdor: ${numQty.toLocaleString()} ${newOrder.unit}
Muddati: ${new Date(parsedDate).toLocaleDateString()}
Izoh: ${notes || "Skladda zaxira tugadi, zudlik bilan ta'minotchi biriktirilsin!"}`

        await prisma.chatMessage.create({
          data: {
            sender: 'SKLAD (OMBOR)',
            text,
            groupId: 'qa_warehouse'
          }
        })
      } catch {}
    }

    try {
      invalidateSupplyDashboardCache()
    } catch {}

    return NextResponse.json({
      success: true,
      order: newOrder
    }, { status: 201 })
  } catch (error: any) {
    console.error('Create shortage order error:', error)
    return NextResponse.json({ error: error.message || 'Xatolik yuz berdi' }, { status: 500 })
  }
}
