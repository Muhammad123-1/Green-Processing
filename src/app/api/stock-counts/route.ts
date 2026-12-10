import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { inventoryMeta } from '@/lib/inventoryReport'
import { HYGIENE_EXPENSE_FIELDS, isDateStr } from '@/lib/shopReport'

export const dynamic = 'force-dynamic'

const WRITERS = ['ADMIN', 'DIRECTOR', 'WAREHOUSE', 'WAREHOUSE_MANAGER']

/** GET /api/stock-counts — the counts, newest first (per product the latest is first) */
export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const canonicalId = new URL(req.url).searchParams.get('canonicalId')
  const counts = await prisma.stockCount.findMany({
    where: canonicalId ? { canonicalId } : {},
    orderBy: [{ date: 'desc' }, { id: 'desc' }],
    take: 500,
  })
  return NextResponse.json({ counts })
}

/**
 * POST /api/stock-counts { date, countedBy?, note?, items: [{ field, quantity }] }
 * The count at the end of `date` of the gloves / hygiene columns; an empty quantity is not counted.
 */
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!WRITERS.includes(String(session.role || '').toUpperCase())) {
    return NextResponse.json({ error: "Sanoqni omborchi, zavsklad, direktor yoki administrator kiritadi" }, { status: 403 })
  }
  const body = await req.json().catch(() => ({}))
  const date = String(body?.date || '')
  if (!isDateStr(date)) return NextResponse.json({ error: "Sana noto'g'ri" }, { status: 400 })
  const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10)
  if (date > today) return NextResponse.json({ error: "Kelajakdagi sana uchun sanoq kiritib bo'lmaydi" }, { status: 400 })
  const items: { field: string; quantity: unknown }[] = Array.isArray(body?.items) ? body.items : []
  const rows = items
    .map((it) => {
      const f = HYGIENE_EXPENSE_FIELDS.find((x) => x.field === it.field)
      const raw = it.quantity
      if (!f || raw === '' || raw === null || raw === undefined) return null
      const q = Number(String(raw).replace(',', '.'))
      if (!Number.isFinite(q) || q < 0) throw new Error(`${f?.label}: son noto'g'ri`)
      return { f, q }
    })
    .filter(Boolean) as { f: (typeof HYGIENE_EXPENSE_FIELDS)[number]; q: number }[]
  if (!rows.length) return NextResponse.json({ error: "Hech bo'lmasa bitta mahsulot sonini kiriting" }, { status: 400 })
  const countedBy = String(body?.countedBy || '').trim() || null
  const note = String(body?.note || '').trim() || null
  await prisma.$transaction(
    rows.map(({ f, q }) => {
      const canonicalId = inventoryMeta(f.aliases[0]).canonicalId
      const data = { productName: f.label, quantity: q, unit: 'dona', countedBy, note, createdBy: session.name || session.role || null }
      return prisma.stockCount.upsert({
        where: { date_canonicalId: { date, canonicalId } },
        create: { date, canonicalId, ...data },
        update: data,
      })
    })
  )
  return NextResponse.json({ saved: rows.length })
}

/** DELETE ?id= — a wrong count (administrator) */
export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (String(session.role || '').toUpperCase() !== 'ADMIN') return NextResponse.json({ error: "Sanoqni faqat administrator o'chiradi" }, { status: 403 })
  const id = Number(new URL(req.url).searchParams.get('id'))
  if (!id) return NextResponse.json({ error: 'id kerak' }, { status: 400 })
  await prisma.stockCount.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
