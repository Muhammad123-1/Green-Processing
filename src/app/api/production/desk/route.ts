/**
 * Production work desk (see lib/productionDesk.ts).
 *   GET    ?date=YYYY-MM-DD        the day's plan per product with what is made / left, raw taken, stock, entries
 *   POST   { date, groupId, kind: OUTPUT|RAW, qty, note? }   one entry (production)
 *   POST   { action: 'addProduct', name }                    a product added to the desk for good (Settings)
 *   DELETE ?id=&reason=            strike an entry out (its author, director, admin) while the day is open:
 *                                  it stays in the database with who and why, and stops counting
 */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { tashkentDate } from '@/lib/reportPeriod'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import { canViewPlan, loadPlanView } from '@/lib/dailyPlanService'
import { chainActiveOn, isChainManagedGroup } from '@/lib/chainControl'
import { loadChainSettings } from '@/lib/chainRead'
import {
  DESK_PRODUCTS_SETTING_KEY,
  canDeleteDeskEntry,
  canWriteDesk,
  deskProductKey,
  deskProductName,
  deskRows,
  isDeskGroup,
  parseDeleteReason,
  parseDeskProducts,
  parseDeskQty,
  type DeskEntry,
} from '@/lib/productionDesk'

async function savedProducts() {
  const row = await prisma.setting.findUnique({ where: { key: DESK_PRODUCTS_SETTING_KEY } })
  return parseDeskProducts(row?.value)
}

export const dynamic = 'force-dynamic'

const isYmd = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)

export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canViewPlan(session.role)) return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 })
    const today = tashkentDate()
    const q = request.nextUrl.searchParams.get('date')
    const date = isYmd(q) ? q : today

    const [view, entries, saved, chain] = await Promise.all([
      loadPlanView(date),
      prisma.productionDeskEntry.findMany({ where: { date }, orderBy: { createdAt: 'desc' } }),
      savedProducts(),
      loadChainSettings(),
    ])
    const stock: Record<string, number | null> = {}
    for (const r of view.coverage.rows) stock[r.canonicalId] = r.stockKg
    const { rows, totals } = deskRows(view.lines as any, entries as unknown as DeskEntry[], stock, saved)

    return NextResponse.json({
      date,
      today,
      plan: view.day ? { status: view.day.status, shipDate: view.day.shipDate, customer: view.day.customer } : null,
      rows,
      totals,
      entries,
      products: saved,
      // groups whose raw material is written by the warehouse documents, not by hand
      autoRawGroups: chainActiveOn(chain, date) ? rows.map((r) => r.groupId).filter((g) => isChainManagedGroup(g, chain)) : [],
      can: { write: canWriteDesk(session.role) && date <= today && view.day?.status !== 'CLOSED' },
      me: Number(session.id) || null,
    })
  } catch (e) {
    return serverErrorResponse(e, 'Production desk GET')
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canWriteDesk(session.role)) return NextResponse.json({ error: 'Faqat ishlab chiqarish yozadi' }, { status: 403 })
    const body = await request.json().catch(() => ({}))
    const saved = await savedProducts()

    if (body.action === 'addProduct') {
      const name = String(body.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 60)
      const groupId = deskProductKey(name)
      if (!groupId || name.length < 2) return NextResponse.json({ error: 'Mahsulot nomini yozing' }, { status: 400 })
      if (saved.some((p) => p.groupId === groupId)) return NextResponse.json({ products: saved, groupId })
      const known = deskProductName(groupId, 'uz') !== groupId
      const product = {
        groupId,
        uz: known ? deskProductName(groupId, 'uz') : name,
        ru: known ? deskProductName(groupId, 'ru') : name,
        createdBy: session.name || 'Xodim',
        createdAt: new Date().toISOString(),
      }
      const products = [...saved, product]
      await prisma.setting.upsert({
        where: { key: DESK_PRODUCTS_SETTING_KEY },
        create: { key: DESK_PRODUCTS_SETTING_KEY, value: JSON.stringify(products), category: 'production' },
        update: { value: JSON.stringify(products) },
      })
      await prisma.log
        .create({ data: { action: 'PRODUCTION_DESK_PRODUCT_ADDED', entity: 'Setting', entityId: 0, userId: Number(session.id) || null, details: `Ish stoliga mahsulot qo'shildi: ${product.uz}` } })
        .catch(() => {})
      return NextResponse.json({ products, groupId }, { status: 201 })
    }

    const today = tashkentDate()
    const date = isYmd(body.date) ? body.date : today
    if (date > today) return NextResponse.json({ error: 'Kelgusi sanaga yozib bo\'lmaydi' }, { status: 400 })
    if (!isDeskGroup(body.groupId, saved)) return NextResponse.json({ error: 'Mahsulot tanlanmagan' }, { status: 400 })
    const kind = body.kind === 'RAW' ? 'RAW' : body.kind === 'OUTPUT' ? 'OUTPUT' : null
    if (!kind) return NextResponse.json({ error: 'Yozuv turi noto\'g\'ri' }, { status: 400 })
    const qty = parseDeskQty(body.qty)
    if (qty == null) return NextResponse.json({ error: 'Miqdorni kg da kiriting (0 dan katta)' }, { status: 400 })

    const chain = await loadChainSettings()
    if (kind === 'RAW' && chainActiveOn(chain, date) && isChainManagedGroup(body.groupId, chain)) {
      return NextResponse.json({ error: "Xomashyo skladdan qabul qilganda avtomatik yoziladi. Hujjatsiz olgan bo'lsangiz «Skladdan hujjatsiz oldim»ni bosing" }, { status: 409 })
    }

    const day = await prisma.productionPlanDay.findUnique({ where: { planDate: date }, select: { status: true, lines: { select: { product: true, groupId: true, unit: true } } } })
    if (day?.status === 'CLOSED') return NextResponse.json({ error: 'Bu kun yopilgan — yozib bo\'lmaydi' }, { status: 409 })
    const line = day?.lines.find((l) => l.groupId === body.groupId)

    const entry = await prisma.productionDeskEntry.create({
      data: {
        date,
        groupId: body.groupId,
        product: line?.product || deskProductName(body.groupId, 'ru', saved),
        kind,
        qty,
        unit: kind === 'OUTPUT' && line?.unit ? line.unit : 'kg',
        note: String(body.note ?? '').trim().slice(0, 300) || null,
        createdBy: session.name || 'Xodim',
        createdById: Number(session.id) || null,
      },
    })
    return NextResponse.json(entry, { status: 201 })
  } catch (e) {
    return serverErrorResponse(e, 'Production desk POST')
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const sp = request.nextUrl.searchParams
    const id = Number(sp.get('id'))
    if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "ID noto'g'ri" }, { status: 400 })
    const reason = parseDeleteReason(sp.get('reason'))
    if (!reason) return NextResponse.json({ error: "O'chirish sababini yozing" }, { status: 400 })
    const entry = await prisma.productionDeskEntry.findUnique({ where: { id } })
    if (!entry) return NextResponse.json({ error: 'Yozuv topilmadi' }, { status: 404 })
    if (entry.deletedAt) return NextResponse.json({ error: "Bu yozuv allaqachon o'chirilgan" }, { status: 409 })
    if (!canDeleteDeskEntry(session.role, Number(session.id) || null, entry)) return NextResponse.json({ error: "Faqat yozgan odam o'chira oladi" }, { status: 403 })
    if (entry.source === 'TRANSFER') return NextResponse.json({ error: "Bu yozuv sklad hujjatidan olingan: u faqat direktorning farq bo'yicha qarori bilan tuzatiladi" }, { status: 409 })
    const day = await prisma.productionPlanDay.findUnique({ where: { planDate: entry.date }, select: { status: true } })
    if (day?.status === 'CLOSED') return NextResponse.json({ error: 'Bu kun yopilgan' }, { status: 409 })
    // never erased: the entry stays with who struck it out and why
    const updated = await prisma.productionDeskEntry.update({
      where: { id },
      data: { deletedAt: new Date(), deletedBy: session.name || 'Xodim', deletedById: Number(session.id) || null, deleteReason: reason },
    })
    await prisma.log
      .create({ data: { action: 'PRODUCTION_DESK_ENTRY_DELETED', entity: 'ProductionDeskEntry', entityId: id, userId: Number(session.id) || null, details: `${entry.date} ${entry.product} ${entry.kind} ${entry.qty} ${entry.unit} (${entry.createdBy}) o'chirildi. Sabab: ${reason}` } })
      .catch(() => {})
    return NextResponse.json(updated)
  } catch (e) {
    return serverErrorResponse(e, 'Production desk DELETE')
  }
}
