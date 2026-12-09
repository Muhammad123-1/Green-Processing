/**
 * Receiving flow API (elektron nakladnoy).
 *   GET                         tasks (orders waiting for the warehouse), open differences, nakladnoys
 *   POST  { orderId, actualQty, invoiceQty?, rejectedQty?, batch?, note? }   Zavsklad records a delivery
 *   PATCH { id, action: 'resolve', acceptedQty?, unitPrice?, note }           Supply / director settles a difference
 *   PATCH { id, action: 'cancel', note }                                       the delivery is refused as a whole
 */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { RECEIVABLE_ORDER_STATUSES, canReceiveGoods, canResolveReceipts, canSeeReceiptAmounts, canViewReceipts } from '@/lib/goodsReceipt'
import { ReceiptError, cancelReceipt, receiveGoods, resolveReceipt } from '@/lib/goodsReceiptService'
import { autoSyncShopReportForDates } from '@/lib/shopReportSync'
import { syncInventoryBatchesFromDailyBalances } from '@/lib/fifoSync'
import { invalidateSupplyDashboardCache } from '@/lib/supplyDashboardCache'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import { canManagePurchaseOrders } from '@/lib/supplyAuth'

export const dynamic = 'force-dynamic'

const AMOUNT_FIELDS = ['unitPrice', 'totalAmount'] as const

function hideAmounts<T extends Record<string, any>>(row: T): T {
  const copy: Record<string, any> = { ...row }
  for (const k of AMOUNT_FIELDS) delete copy[k]
  if ('price' in copy) delete copy.price
  return copy as T
}

export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canViewReceipts(session.role)) return NextResponse.json({ error: 'Ruxsat yo‘q' }, { status: 403 })
    const sp = request.nextUrl.searchParams
    const from = sp.get('from') || undefined
    const to = sp.get('to') || undefined
    const dateFilter = from || to ? { date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}

    const [tasks, discrepancies, receipts] = await Promise.all([
      prisma.order.findMany({
        where: { status: { in: [...RECEIVABLE_ORDER_STATUSES] }, receipt: null },
        include: { product: { select: { id: true, name: true, unit: true } } },
        orderBy: [{ expectedDate: 'asc' }, { id: 'asc' }],
      }),
      prisma.goodsReceipt.findMany({ where: { status: 'DISCREPANCY' }, orderBy: { receivedAt: 'desc' } }),
      prisma.goodsReceipt.findMany({ where: { status: { in: ['CONFIRMED', 'CANCELLED'] }, ...dateFilter }, orderBy: [{ date: 'desc' }, { id: 'desc' }], take: 500 }),
    ])

    const amounts = canSeeReceiptAmounts(session.role)
    const confirmed = receipts.filter((r) => r.status === 'CONFIRMED')
    const summary = {
      tasks: tasks.length,
      discrepancies: discrepancies.length,
      confirmed: confirmed.length,
      totalAmount: amounts ? Math.round(confirmed.reduce((n, r) => n + (r.totalAmount || 0), 0) * 100) / 100 : null,
      unpriced: confirmed.filter((r) => r.totalAmount == null).length,
    }
    return NextResponse.json({
      role: session.role,
      can: { receive: canReceiveGoods(session.role), resolve: canResolveReceipts(session.role), amounts, order: canManagePurchaseOrders(session.role) },
      summary,
      tasks: tasks.map((o) => {
        const row = {
          id: o.id,
          purchaseNo: o.purchaseNo,
          createdBy: o.createdBy,
          supplierId: o.supplierId,
          productId: o.productId,
          productName: o.product?.name || '',
          supplierName: o.supplierName,
          quantity: o.quantity,
          unit: o.unit || o.product?.unit || 'kg',
          expectedDate: o.expectedDate,
          timeRange: o.timeRange,
          status: o.status,
          price: o.price,
          hasPrice: o.price != null,
          notes: o.notes,
          driverPhone: o.driverPhone,
          vehicleNumber: o.vehicleNumber,
        }
        return amounts ? row : hideAmounts(row)
      }),
      discrepancies: discrepancies.map((r) => (amounts ? r : hideAmounts(r))),
      receipts: receipts.map((r) => (amounts ? r : hideAmounts(r))),
    })
  } catch (error) {
    return serverErrorResponse(error, 'Receiving GET error', 'Qabul ma’lumotlarini yuklashda xatolik')
  }
}

async function afterStockChange(date: string | null | undefined) {
  if (!date) return
  await syncInventoryBatchesFromDailyBalances().catch((e) => console.error('FIFO sync after receipt error:', e))
  await autoSyncShopReportForDates([date]).catch((e) => console.error('Shop report sync after receipt error:', e))
  try {
    invalidateSupplyDashboardCache()
  } catch {}
}

const errorResponse = (e: unknown, label: string) =>
  e instanceof ReceiptError ? NextResponse.json({ error: e.message }, { status: e.status }) : serverErrorResponse(e, label, 'Qabulni saqlashda xatolik')

export async function POST(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canReceiveGoods(session.role)) return NextResponse.json({ error: 'Mahsulotni faqat Zavsklad qabul qiladi' }, { status: 403 })
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return NextResponse.json({ error: "So'rov noto'g'ri" }, { status: 400 })
    const result = await receiveGoods(body, session.name || 'Zavsklad')
    if (result.confirmed) await afterStockChange(result.receipt.date)
    const amounts = canSeeReceiptAmounts(session.role)
    return NextResponse.json({ ...result, receipt: amounts ? result.receipt : hideAmounts(result.receipt) }, { status: 201 })
  } catch (e) {
    return errorResponse(e, 'Receiving POST error')
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canResolveReceipts(session.role)) return NextResponse.json({ error: "Farqni faqat Ta'minot yoki Direktor hal qiladi" }, { status: 403 })
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return NextResponse.json({ error: "So'rov noto'g'ri" }, { status: 400 })
    const who = `${session.name || session.role} (${session.role})`
    if (body.action === 'cancel') return NextResponse.json(await cancelReceipt(body, who))
    if (body.action !== 'resolve') return NextResponse.json({ error: "Amal noto'g'ri" }, { status: 400 })
    const receipt = await resolveReceipt(body, who)
    await afterStockChange(receipt.date)
    return NextResponse.json(receipt)
  } catch (e) {
    return errorResponse(e, 'Receiving PATCH error')
  }
}
