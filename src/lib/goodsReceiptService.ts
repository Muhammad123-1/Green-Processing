/**
 * Database side of the receiving flow (see goodsReceipt.ts for the rules).
 * A confirmed receipt gets its nakladnoy number, writes the accepted quantity with its purchase price
 * into the warehouse ledger (ShopArrival) and closes the order — all in one transaction.
 */
import { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { tashkentDate } from './reportPeriod'
import { getNextShopArrivalBatch } from './batchNumbering'
import {
  RECEIVABLE_ORDER_STATUSES,
  defaultAcceptedQty,
  detectDiscrepancies,
  nakladnoyNumber,
  orderStatusAfterReceipt,
  receiptAmount,
} from './goodsReceipt'

export class ReceiptError extends Error {
  constructor(message: string, public status = 400) {
    super(message)
  }
}

type Tx = Prisma.TransactionClient

const num = (raw: unknown, label: string, opts: { required?: boolean } = {}): number | null => {
  if (raw === undefined || raw === null || raw === '') {
    if (opts.required) throw new ReceiptError(`${label} kiritilmagan`)
    return null
  }
  const n = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.').trim())
  if (!Number.isFinite(n) || n < 0) throw new ReceiptError(`${label} manfiy bo‘lmagan son bo‘lishi kerak`)
  return n
}

async function nextNakladnoyNumber(tx: Tx, year: string): Promise<string> {
  await tx.$queryRaw(Prisma.sql`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext('goods-receipt-number'))`)
  const last = await tx.goodsReceipt.findFirst({
    where: { number: { startsWith: `NAK-${year}-` } },
    orderBy: { number: 'desc' },
    select: { number: true },
  })
  const seq = last?.number ? Number(last.number.slice(-6)) || 0 : 0
  return nakladnoyNumber(year, seq + 1)
}

/** Steps 6-7: number the nakladnoy, put the goods into the warehouse ledger, close the order. */
async function confirmInTx(
  tx: Tx,
  receiptId: number,
  final: { acceptedQty: number; unitPrice: number | null; resolvedBy?: string; note?: string | null }
) {
  const r = await tx.goodsReceipt.findUnique({ where: { id: receiptId }, include: { order: true } })
  if (!r) throw new ReceiptError('Qabul hujjati topilmadi', 404)
  if (r.status !== 'DISCREPANCY') throw new ReceiptError('Bu hujjat allaqachon yopilgan', 409)
  if (final.acceptedQty > r.actualQty + 1e-9) throw new ReceiptError('Kirim miqdori haqiqatda kelgan miqdordan ko‘p bo‘lishi mumkin emas')
  if (final.unitPrice === null) throw new ReceiptError("Xarid narxi kiritilmagan: nakladnoy narxsiz yaratilmaydi")
  if (!(final.acceptedQty > 0)) throw new ReceiptError('Kirim miqdori 0: yuk to‘liq qaytarilsa «Rad etish» tugmasidan foydalaning')

  const number = await nextNakladnoyNumber(tx, r.date.slice(0, 4))
  const totalAmount = receiptAmount(final.acceptedQty, final.unitPrice)
  let shopArrivalId: number | null = null
  {
    const batch = r.batch || (await getNextShopArrivalBatch(r.productName, r.date, tx))
    const arrival = await tx.shopArrival.create({
      data: {
        date: r.date,
        nomenclature: r.productName,
        quantity: final.acceptedQty,
        invoiceQuantity: r.invoiceQty,
        supplier: r.supplierName || null,
        ttnNumber: number,
        batch,
        finalDecision: 'Принято',
        warehouseSign: r.receivedBy,
        unitPrice: final.unitPrice,
        goodsReceiptId: r.id,
      },
    })
    shopArrivalId = arrival.id
    if (!r.batch) await tx.goodsReceipt.update({ where: { id: r.id }, data: { batch } })
  }

  const updated = await tx.goodsReceipt.update({
    where: { id: r.id },
    data: {
      number,
      status: 'CONFIRMED',
      acceptedQty: final.acceptedQty,
      unitPrice: final.unitPrice,
      totalAmount,
      shopArrivalId,
      confirmedAt: new Date(),
      ...(final.resolvedBy ? { resolvedBy: final.resolvedBy, resolvedAt: new Date(), resolutionNote: final.note || null } : {}),
    },
  })
  await tx.order.update({
    where: { id: r.orderId },
    data: {
      deliveredQuantity: r.actualQty,
      acceptedQuantity: final.acceptedQty,
      rejectedQuantity: Math.max(0, Math.round((r.actualQty - final.acceptedQty) * 1000) / 1000),
      price: final.unitPrice,
      status: orderStatusAfterReceipt(r.orderedQty, final.acceptedQty),
      actualDeliveryTime: r.order.actualDeliveryTime || r.receivedAt,
    },
  })
  return updated
}

/** Steps 4-6: Zavsklad records the delivery; without differences the nakladnoy is created at once. */
export async function receiveGoods(input: Record<string, unknown>, receivedBy: string) {
  const orderId = Number(input.orderId)
  if (!Number.isInteger(orderId) || orderId <= 0) throw new ReceiptError('Buyurtma tanlanmagan')
  const actualQty = num(input.actualQty, 'Haqiqiy miqdor', { required: true })!
  const invoiceQty = num(input.invoiceQty, "Ta'minotchi nakladnoyidagi miqdor")
  const rejectedQty = num(input.rejectedQty, 'Yaroqsiz miqdor') ?? 0
  if (rejectedQty > actualQty + 1e-9) throw new ReceiptError('Yaroqsiz miqdor kelgan miqdordan ko‘p bo‘lishi mumkin emas')
  const batch = String(input.batch ?? '').trim() || null
  const warehouseNote = String(input.note ?? '').trim() || null

  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${'order-receipt:' + orderId}))`)
      const order = await tx.order.findUnique({ where: { id: orderId }, include: { product: true, receipt: true } })
      if (!order) throw new ReceiptError('Buyurtma topilmadi', 404)
      if (order.receipt) throw new ReceiptError('Bu buyurtma allaqachon qabul qilingan', 409)
      if (!(RECEIVABLE_ORDER_STATUSES as readonly string[]).includes(order.status)) {
        throw new ReceiptError(`Buyurtma holati "${order.status}": qabul qilib bo‘lmaydi`, 409)
      }
      const unit = order.unit || order.product.unit || 'kg'
      const discrepancies = detectDiscrepancies({ orderedQty: order.quantity, invoiceQty, actualQty, rejectedQty, unitPrice: order.price, unit })
      const receipt = await tx.goodsReceipt.create({
        data: {
          orderId,
          date: tashkentDate(),
          productId: order.productId,
          productName: order.product.name,
          supplierId: order.supplierId,
          supplierName: order.supplierName,
          unit,
          orderedQty: order.quantity,
          invoiceQty,
          actualQty,
          rejectedQty,
          unitPrice: order.price,
          batch,
          status: 'DISCREPANCY',
          discrepancies: discrepancies as unknown as Prisma.InputJsonValue,
          receivedBy,
          warehouseNote,
        },
      })
      if (discrepancies.length) {
        // step 5: the order waits for Supply / the director; the warehouse has done its part
        await tx.order.update({ where: { id: orderId }, data: { deliveredQuantity: actualQty, actualDeliveryTime: new Date() } })
        return { receipt, confirmed: false, discrepancies }
      }
      const confirmed = await confirmInTx(tx, receipt.id, { acceptedQty: defaultAcceptedQty(actualQty, rejectedQty), unitPrice: order.price })
      return { receipt: confirmed, confirmed: true, discrepancies }
    },
    { timeout: 30000, maxWait: 10000 }
  )
}

/** Step 5: Supply / the director settles the difference and the nakladnoy is created. */
export async function resolveReceipt(input: Record<string, unknown>, resolvedBy: string) {
  const id = Number(input.id)
  if (!Number.isInteger(id) || id <= 0) throw new ReceiptError('Hujjat tanlanmagan')
  const note = String(input.note ?? '').trim()
  if (!note) throw new ReceiptError('Farq qanday hal qilinganini izohda yozing')
  return prisma.$transaction(
    async (tx) => {
      const r = await tx.goodsReceipt.findUnique({ where: { id } })
      if (!r) throw new ReceiptError('Qabul hujjati topilmadi', 404)
      const acceptedQty = num(input.acceptedQty, 'Kirim miqdori') ?? defaultAcceptedQty(r.actualQty, r.rejectedQty)
      const unitPrice = input.unitPrice === undefined ? r.unitPrice : num(input.unitPrice, 'Xarid narxi')
      return confirmInTx(tx, id, { acceptedQty, unitPrice, resolvedBy, note })
    },
    { timeout: 30000, maxWait: 10000 }
  )
}

/** The delivery is refused as a whole (returned to the supplier): no stock movement, order cancelled. */
export async function cancelReceipt(input: Record<string, unknown>, resolvedBy: string) {
  const id = Number(input.id)
  const note = String(input.note ?? '').trim()
  if (!Number.isInteger(id) || id <= 0) throw new ReceiptError('Hujjat tanlanmagan')
  if (!note) throw new ReceiptError('Rad etish sababini yozing')
  return prisma.$transaction(async (tx) => {
    const r = await tx.goodsReceipt.findUnique({ where: { id } })
    if (!r) throw new ReceiptError('Qabul hujjati topilmadi', 404)
    if (r.status !== 'DISCREPANCY') throw new ReceiptError('Faqat hal qilinmagan farqni rad etish mumkin', 409)
    await tx.order.update({ where: { id: r.orderId }, data: { status: 'CANCELLED', acceptedQuantity: 0, rejectedQuantity: r.actualQty } })
    return tx.goodsReceipt.update({
      where: { id },
      data: { status: 'CANCELLED', acceptedQty: 0, totalAmount: 0, resolvedBy, resolvedAt: new Date(), resolutionNote: note },
    })
  })
}
