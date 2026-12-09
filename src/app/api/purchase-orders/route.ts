/**
 * Purchase orders (xarid buyurtmasi), see src/lib/purchaseOrder.ts.
 *   POST { supplierId, expectedDate?, timeRange?, note?, lines: [{ productId, quantity, price, unit? }] }
 *        Supply enters what was agreed with the supplier; every line becomes an Order with the same ZK number.
 *        Nothing enters the stock here: the Zavsklad confirms the delivery under «Qabul va nakladnoy».
 *   GET  ?supplierId=  goods still waiting for the Zavsklad (not delivered yet, or delivered with a difference
 *        Supply has not settled) — shown on the suppliers list and on the supplier's page.
 */
import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { canManagePurchaseOrders, canViewSupply } from '@/lib/supplyAuth'
import { RECEIVABLE_ORDER_STATUSES, canSeeReceiptAmounts, canViewReceipts } from '@/lib/goodsReceipt'
import { lineSum, purchaseNumber, validatePurchaseLines } from '@/lib/purchaseOrder'
import { parseExpectedDate } from '@/lib/orderInput'
import { tashkentDate } from '@/lib/reportPeriod'
import { invalidateSupplyDashboardCache } from '@/lib/supplyDashboardCache'
import { serverErrorResponse } from '@/lib/apiErrorResponse'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    // the storekeeper does not see purchase orders and nakladnoys: that is the Zavsklad's part
    if (session.role === 'WAREHOUSE' || (!canViewSupply(session.role) && !canViewReceipts(session.role))) return NextResponse.json({ error: 'Ruxsat yo‘q' }, { status: 403 })
    const sid = request.nextUrl.searchParams.get('supplierId')
    const supplierId = sid ? Number(sid) : null
    if (sid && (!Number.isInteger(supplierId) || supplierId! <= 0)) return NextResponse.json({ error: "Ta'minotchi noto'g'ri" }, { status: 400 })
    const bySupplier = supplierId ? { supplierId } : {}

    const [waiting, differences] = await Promise.all([
      prisma.order.findMany({
        where: { status: { in: [...RECEIVABLE_ORDER_STATUSES] }, receipt: null, ...bySupplier },
        include: { product: { select: { name: true, unit: true } } },
        orderBy: [{ expectedDate: 'asc' }, { id: 'asc' }],
      }),
      prisma.goodsReceipt.findMany({ where: { status: 'DISCREPANCY', ...bySupplier }, orderBy: { receivedAt: 'desc' } }),
    ])
    const amounts = canSeeReceiptAmounts(session.role)
    const items = [
      ...waiting.map((o) => ({
        stage: 'WAITING' as const,
        orderId: o.id,
        purchaseNo: o.purchaseNo,
        supplierId: o.supplierId,
        supplierName: o.supplierName,
        productName: o.product?.name || '',
        unit: o.unit || o.product?.unit || 'kg',
        quantity: o.quantity,
        price: amounts ? o.price : undefined,
        amount: amounts && o.price != null ? lineSum(o.quantity, o.price) : null,
        date: o.expectedDate.toISOString().slice(0, 10),
      })),
      ...differences.map((r) => ({
        stage: 'DISCREPANCY' as const,
        orderId: r.orderId,
        purchaseNo: null as string | null,
        supplierId: r.supplierId,
        supplierName: r.supplierName,
        productName: r.productName,
        unit: r.unit,
        quantity: r.actualQty,
        price: amounts ? r.unitPrice : undefined,
        amount: amounts && r.unitPrice != null ? lineSum(r.actualQty, r.unitPrice) : null,
        date: r.date,
      })),
    ]
    // per supplier: how many lines wait and their agreed value
    const summary: Record<string, { count: number; amount: number | null; waiting: number; differences: number }> = {}
    for (const it of items) {
      const key = it.supplierId != null ? String(it.supplierId) : `name:${(it.supplierName || '').trim().toLowerCase()}`
      const s = (summary[key] ||= { count: 0, amount: amounts ? 0 : null, waiting: 0, differences: 0 })
      s.count++
      if (it.stage === 'WAITING') s.waiting++
      else s.differences++
      if (s.amount != null && it.amount != null) s.amount = Math.round((s.amount + it.amount) * 100) / 100
    }
    return NextResponse.json({ amounts, items, summary })
  } catch (error) {
    return serverErrorResponse(error, 'Purchase orders GET error', 'Kutilayotgan yuklarni yuklashda xatolik')
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canManagePurchaseOrders(session.role)) return NextResponse.json({ error: "Xarid buyurtmasini faqat Ta'minot kiritadi" }, { status: 403 })
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return NextResponse.json({ error: "So'rov noto'g'ri" }, { status: 400 })

    const supplierId = Number(body.supplierId)
    if (!Number.isInteger(supplierId) || supplierId <= 0) return NextResponse.json({ error: "Ta'minotchi tanlanmagan" }, { status: 400 })
    const checked = validatePurchaseLines(body.lines)
    if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 })

    let expectedDate: Date
    if (body.expectedDate === undefined || body.expectedDate === null || body.expectedDate === '') {
      expectedDate = new Date(`${tashkentDate()}T00:00:00.000Z`)
    } else {
      const d = parseExpectedDate(body.expectedDate)
      if (!d.ok) return NextResponse.json({ error: d.error }, { status: 400 })
      expectedDate = d.value
    }

    const [supplier, products] = await Promise.all([
      prisma.supplier.findUnique({ where: { id: supplierId }, select: { id: true, name: true } }),
      prisma.product.findMany({ where: { id: { in: checked.lines.map((l) => l.productId) } }, select: { id: true, name: true, unit: true } }),
    ])
    if (!supplier) return NextResponse.json({ error: "Bunday ta'minotchi topilmadi" }, { status: 404 })
    const productById = new Map(products.map((p) => [p.id, p]))
    const missing = checked.lines.findIndex((l) => !productById.has(l.productId))
    if (missing >= 0) return NextResponse.json({ error: `${missing + 1}-qator: mahsulot topilmadi` }, { status: 404 })

    const timeRange = String(body.timeRange ?? '').trim() || null
    const note = String(body.note ?? '').trim() || null
    const createdBy = session.name || session.role

    const result = await prisma.$transaction(
      async (tx) => {
        const year = tashkentDate().slice(0, 4)
        await tx.$queryRaw(Prisma.sql`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext('purchase-order-number'))`)
        const last = await tx.order.findFirst({ where: { purchaseNo: { startsWith: `ZK-${year}-` } }, orderBy: { purchaseNo: 'desc' }, select: { purchaseNo: true } })
        const purchaseNo = purchaseNumber(year, (last?.purchaseNo ? Number(last.purchaseNo.slice(-5)) || 0 : 0) + 1)
        const orders = []
        for (const l of checked.lines) {
          const p = productById.get(l.productId)!
          orders.push(
            await tx.order.create({
              data: {
                productId: l.productId,
                supplierId: supplier.id,
                supplierName: supplier.name,
                quantity: l.quantity,
                unit: l.unit || p.unit || 'kg',
                price: l.price,
                expectedDate,
                timeRange,
                status: 'PENDING',
                notes: note,
                purchaseNo,
                createdBy,
              },
            })
          )
        }
        return { purchaseNo, orders }
      },
      { timeout: 30000, maxWait: 10000 }
    )
    try {
      invalidateSupplyDashboardCache()
    } catch {}
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    return serverErrorResponse(error, 'Purchase orders POST error', 'Xarid buyurtmasini saqlashda xatolik')
  }
}
