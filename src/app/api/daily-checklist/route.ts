import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'

const num = (v: unknown): number | null => {
  if (v === '' || v == null) return null
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

export async function GET() {
  try {
    const checklists = await prisma.dailyQCChecklist.findMany({
      orderBy: [{ date: 'desc' }, { shift: 'desc' }, { id: 'desc' }],
    })
    return NextResponse.json(checklists)
  } catch (error: any) {
    console.error('Checklist GET error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Avtorizatsiyadan o\'tilmagan' }, { status: 401 })

    const body = await req.json()
    const { date, shift, lineName, batchNumber, rejectedKg, totalOutputBox, supervisor, inspector, formData } = body
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) {
      return NextResponse.json({ error: "Sana noto'g'ri" }, { status: 400 })
    }
    const shiftNo = String(shift) === '2' ? '2' : '1'

    // One checklist per date + shift: a second save of the same shift edits the first (PUT), never duplicates it
    const existing = await prisma.dailyQCChecklist.findFirst({ where: { date, shift: shiftNo }, select: { id: true } })
    if (existing) {
      return NextResponse.json({ error: `${date}, ${shiftNo}-smena uchun checklist allaqachon bor`, existingId: existing.id }, { status: 409 })
    }

    const created = await prisma.dailyQCChecklist.create({
      data: {
        date,
        shift: shiftNo,
        lineName: lineName || null,
        batchNumber: batchNumber || null,
        rejectedKg: num(rejectedKg),
        totalOutputBox: num(totalOutputBox),
        supervisor: supervisor || null,
        inspector: inspector || session.name || null,
        inspectorId: Number(session.id) || null,
        formData: JSON.stringify(formData ?? {}),
      },
    })

    await prisma.log
      .create({
        data: {
          action: 'QC_CHECKLIST_CREATED',
          entity: 'DailyQCChecklist',
          entityId: created.id,
          userId: Number(session.id) || null,
          details: `Kunlik checklist #${created.id} (${created.date}, ${created.shift}-smena) ${session.name || 'Xodim'} tomonidan saqlandi`,
        },
      })
      .catch(() => {})

    return NextResponse.json(created)
  } catch (error: any) {
    console.error('Checklist POST error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
