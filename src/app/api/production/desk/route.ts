/**
 * Production work desk (see lib/productionDesk.ts).
 *   GET    ?date=YYYY-MM-DD        the day's plan per product with what is made / left, raw taken, stock, entries
 *   POST   { date, groupId, kind: OUTPUT|RAW, qty, note? }   one entry (production)
 *   DELETE ?id=                    remove an entry (its author, director, admin) while the day is open
 */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { tashkentDate } from '@/lib/reportPeriod'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import { canViewPlan, loadPlanView } from '@/lib/dailyPlanService'
import { canDeleteDeskEntry, canWriteDesk, deskProductName, deskRows, isDeskGroup, parseDeskQty, type DeskEntry } from '@/lib/productionDesk'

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

    const [view, entries] = await Promise.all([
      loadPlanView(date),
      prisma.productionDeskEntry.findMany({ where: { date }, orderBy: { createdAt: 'desc' } }),
    ])
    const stock: Record<string, number | null> = {}
    for (const r of view.coverage.rows) stock[r.canonicalId] = r.stockKg
    const { rows, totals } = deskRows(view.lines as any, entries as unknown as DeskEntry[], stock)

    return NextResponse.json({
      date,
      today,
      plan: view.day ? { status: view.day.status, shipDate: view.day.shipDate, customer: view.day.customer } : null,
      rows,
      totals,
      entries,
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
    const today = tashkentDate()
    const date = isYmd(body.date) ? body.date : today
    if (date > today) return NextResponse.json({ error: 'Kelgusi sanaga yozib bo\'lmaydi' }, { status: 400 })
    if (!isDeskGroup(body.groupId)) return NextResponse.json({ error: 'Mahsulot tanlanmagan' }, { status: 400 })
    const kind = body.kind === 'RAW' ? 'RAW' : body.kind === 'OUTPUT' ? 'OUTPUT' : null
    if (!kind) return NextResponse.json({ error: 'Yozuv turi noto\'g\'ri' }, { status: 400 })
    const qty = parseDeskQty(body.qty)
    if (qty == null) return NextResponse.json({ error: 'Miqdorni kg da kiriting (0 dan katta)' }, { status: 400 })

    const day = await prisma.productionPlanDay.findUnique({ where: { planDate: date }, select: { status: true, lines: { select: { product: true, groupId: true, unit: true } } } })
    if (day?.status === 'CLOSED') return NextResponse.json({ error: 'Bu kun yopilgan — yozib bo\'lmaydi' }, { status: 409 })
    const line = day?.lines.find((l) => l.groupId === body.groupId)

    const entry = await prisma.productionDeskEntry.create({
      data: {
        date,
        groupId: body.groupId,
        product: line?.product || deskProductName(body.groupId, 'ru'),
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
    const id = Number(request.nextUrl.searchParams.get('id'))
    if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "ID noto'g'ri" }, { status: 400 })
    const entry = await prisma.productionDeskEntry.findUnique({ where: { id } })
    if (!entry) return NextResponse.json({ error: 'Yozuv topilmadi' }, { status: 404 })
    if (!canDeleteDeskEntry(session.role, Number(session.id) || null, entry)) return NextResponse.json({ error: "Faqat yozgan odam o'chira oladi" }, { status: 403 })
    const day = await prisma.productionPlanDay.findUnique({ where: { planDate: entry.date }, select: { status: true } })
    if (day?.status === 'CLOSED') return NextResponse.json({ error: 'Bu kun yopilgan' }, { status: 409 })
    await prisma.productionDeskEntry.delete({ where: { id } })
    await prisma.log
      .create({ data: { action: 'PRODUCTION_DESK_ENTRY_DELETED', entity: 'ProductionDeskEntry', entityId: id, userId: Number(session.id) || null, details: `${entry.date} ${entry.product} ${entry.kind} ${entry.qty} ${entry.unit} (${entry.createdBy}) o'chirildi` } })
      .catch(() => {})
    return NextResponse.json({ ok: true })
  } catch (e) {
    return serverErrorResponse(e, 'Production desk DELETE')
  }
}
