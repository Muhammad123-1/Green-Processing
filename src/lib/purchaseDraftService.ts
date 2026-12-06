/**
 * Purchase drafts from the daily plan: production sends the shortage, the draft appears on the Supply
 * orders page with product, quantity and need date filled in; Supply adds supplier, price and delivery time
 * and the draft becomes a normal order (PENDING) -> warehouse receiving task -> electronic nakladnoy.
 */
import { prisma } from './prisma'
import { parseExpectedDate } from './orderInput'

export class DraftError extends Error {
  constructor(message: string, public status = 400) {
    super(message)
  }
}

const positive = (raw: unknown, label: string): number => {
  const n = typeof raw === 'number' ? raw : Number(String(raw ?? '').replace(/\s/g, '').replace(',', '.'))
  if (String(raw ?? '').trim() === '' || !Number.isFinite(n) || n <= 0) throw new DraftError(`${label} kiritilmagan`)
  return n
}

export async function loadDrafts() {
  const since = new Date(Date.now() - 7 * 24 * 3600 * 1000)
  const [open, recent, suppliers] = await Promise.all([
    prisma.purchaseDraft.findMany({ where: { status: 'OPEN' }, orderBy: [{ needDate: 'asc' }, { id: 'asc' }] }),
    prisma.purchaseDraft.findMany({
      where: { status: { in: ['ORDERED', 'CANCELLED'] }, updatedAt: { gte: since } },
      include: { order: { select: { id: true, supplierName: true, price: true, expectedDate: true, timeRange: true, status: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 30,
    }),
    prisma.supplier.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ])
  return { open, recent, suppliers }
}

/** Supply fills supplier, price and time: the draft becomes an order the warehouse will receive. */
export async function orderDraft(input: Record<string, unknown>, user: string) {
  const id = Number(input.id)
  if (!Number.isInteger(id) || id <= 0) throw new DraftError('Zayavka tanlanmagan')
  const price = positive(input.price, 'Narx')
  const quantity = input.quantity === undefined || input.quantity === '' ? null : positive(input.quantity, 'Miqdor')
  const date = parseExpectedDate(input.expectedDate)
  if (!date.ok) throw new DraftError(date.error)
  const timeRange = String(input.timeRange ?? '').trim() || null
  let supplierId: number | null = null
  let supplierName = String(input.supplierName ?? '').trim() || null
  if (input.supplierId !== undefined && input.supplierId !== null && input.supplierId !== '') {
    supplierId = Number(input.supplierId)
    if (!Number.isInteger(supplierId) || supplierId <= 0) throw new DraftError("Ta'minotchi noto'g'ri")
  }
  if (!supplierId && !supplierName) throw new DraftError("Ta'minotchini tanlang")

  const result = await prisma.$transaction(async (tx) => {
    const d = await tx.purchaseDraft.findUnique({ where: { id } })
    if (!d) throw new DraftError('Zayavka topilmadi', 404)
    if (d.status !== 'OPEN') throw new DraftError('Bu zayavka allaqachon yopilgan', 409)
    if (supplierId) {
      const s = await tx.supplier.findUnique({ where: { id: supplierId }, select: { name: true } })
      if (!s) throw new DraftError("Ta'minotchi topilmadi", 404)
      supplierName = s.name
    }
    const detail = (d.detail || {}) as Record<string, any>
    const order = await tx.order.create({
      data: {
        productId: d.productId,
        supplierId,
        supplierName,
        quantity: quantity ?? d.quantity,
        unit: d.unit,
        expectedDate: date.value,
        timeRange,
        status: 'PENDING',
        price,
        notes: String(input.notes ?? '').trim() || null,
        warehouseNotes: `Kunlik rejadan (${Array.isArray(detail.planDates) ? detail.planDates.join(', ') : d.needDate}): ishlab chiqarishga ${d.needDate} gacha kerak`,
      },
      include: { product: { select: { name: true } } },
    })
    await tx.purchaseDraft.update({ where: { id }, data: { status: 'ORDERED', orderId: order.id, orderedBy: user, orderedAt: new Date(), ...(quantity ? { quantity } : {}) } })
    await tx.chatMessage.create({
      data: {
        sender: 'TIZIM',
        groupId: 'qa_warehouse',
        text: `🟢 YANGI ZAYAVKA / BUYURTMA (kunlik rejadan):
Mahsulot: ${order.product.name}
Miqdor: ${order.quantity} ${order.unit}
Kelish vaqti: ${date.value.toISOString().slice(0, 10)} (${timeRange || 'Vaqt belgilanmagan'})
Ta'minotchi: ${supplierName}
Buyurtma berdi: ${user}`,
      },
    })
    return order
  })
  return result
}

export async function cancelDraft(input: Record<string, unknown>, user: string) {
  const id = Number(input.id)
  const note = String(input.note ?? '').trim()
  if (!Number.isInteger(id) || id <= 0) throw new DraftError('Zayavka tanlanmagan')
  if (!note) throw new DraftError('Bekor qilish sababini yozing')
  const d = await prisma.purchaseDraft.findUnique({ where: { id } })
  if (!d) throw new DraftError('Zayavka topilmadi', 404)
  if (d.status !== 'OPEN') throw new DraftError('Bu zayavka allaqachon yopilgan', 409)
  return prisma.purchaseDraft.update({ where: { id }, data: { status: 'CANCELLED', cancelNote: `${note} (${user})` } })
}
