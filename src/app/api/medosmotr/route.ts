import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { canUseMedicalExams, isBloodPressure, tashkentToday } from '@/lib/sanpinJournals'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import { isDriverPosition, MEDICAL_EXAM_ATTENTION, MEDICAL_EXAM_STATUSES, parseExamDate, refreshMedicalExamStatuses } from '@/lib/medicalExamStatus'

/**
 * Periodic medical examinations (every 6 months). Status and next exam date are calculated by the
 * database on every read and write (src/lib/medicalExamStatus.ts):
 * GREEN < 5 months, RED from 5, EXPIRED from 6, NO_DATE without a valid date.
 *
 * GET    ?status=GREEN|RED|EXPIRED|NO_DATE|ATTENTION &department= &isDriver=true &search=
 * POST   { fullName, department, position, lastExamDate, ... }
 * PUT    { id, ...changed }
 * DELETE ?id=
 */

async function auth() {
  const session = await getSession()
  if (!session) return { error: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }) }
  if (!canUseMedicalExams(session.role)) return { error: NextResponse.json({ success: false, error: 'Ruxsat etilmagan' }, { status: 403 }) }
  return { session }
}
const bad = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })

const TEXT_FIELDS = ['fullName', 'department', 'position', 'bloodPressure', 'conclusion', 'signature', 'nurseSignature', 'notes'] as const
const REQUIRED: Record<string, string> = { fullName: 'Xodim F.I.Sh.', department: "Bo'lim", position: 'Lavozim' }

/** Validates the fields present in body (all required ones when creating). */
function parse(body: any, partial: boolean): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  const data: Record<string, unknown> = {}
  for (const f of TEXT_FIELDS) {
    if (body[f] === undefined) {
      if (!partial && REQUIRED[f]) return { ok: false, error: `${REQUIRED[f]} kiritilmagan` }
      continue
    }
    const v = typeof body[f] === 'string' ? body[f].trim().slice(0, 300) : ''
    if (REQUIRED[f] && !v) return { ok: false, error: `${REQUIRED[f]} kiritilmagan` }
    data[f] = v || null
  }
  if (data.bloodPressure && !isBloodPressure(data.bloodPressure)) return { ok: false, error: "Arterial bosim noto'g'ri (masalan 120/80)" }
  // the sheet has no driver column: a driver is whoever holds a driver's position, and only they are
  // offered in the drivers' pre-trip journal
  if (typeof data.position === 'string') data.isDriver = isDriverPosition(data.position)
  if (body.lastExamDate !== undefined || !partial) {
    const d = parseExamDate(body.lastExamDate)
    if (!d) return { ok: false, error: "Oxirgi ko'rik sanasini kiriting" }
    data.lastExamDate = new Date(`${d}T00:00:00Z`)
    data.examDate = d
    data.parsedDate = new Date(`${d}T00:00:00Z`)
  }
  return { ok: true, data }
}

export async function GET(req: NextRequest) {
  try {
    const a = await auth()
    if (a.error) return a.error
    await refreshMedicalExamStatuses(prisma) // today may have moved a row into the next colour

    const sp = new URL(req.url).searchParams
    const department = sp.get('department')?.trim()
    const status = sp.get('status')?.trim()
    const search = sp.get('search')?.trim()

    const base: any = {}
    if (department && department !== 'ALL') base.department = department
    if (sp.get('isDriver') === 'true') base.isDriver = true
    if (search) {
      base.OR = ['fullName', 'department', 'position', 'conclusion'].map((f) => ({ [f]: { contains: search, mode: 'insensitive' } }))
    }
    const where: any = { ...base }
    if (status === 'ATTENTION' || status === 'RED_ALL') where.status = { in: MEDICAL_EXAM_ATTENTION }
    else if (status && status !== 'ALL') where.status = status

    const [items, groups, driverGroups] = await Promise.all([
      prisma.employeeMedicalExam.findMany({ where, orderBy: [{ nextExamDate: { sort: 'asc', nulls: 'first' } }, { fullName: 'asc' }] }),
      prisma.employeeMedicalExam.groupBy({ by: ['status'], where: base, _count: { _all: true } }),
      prisma.employeeMedicalExam.groupBy({ by: ['status'], where: { ...base, isDriver: true }, _count: { _all: true } }),
    ])
    const count = (g: typeof groups, s: string) => g.find((x) => x.status === s)?._count._all ?? 0
    const summary: Record<string, number> = { total: groups.reduce((n, g) => n + g._count._all, 0) }
    for (const s of MEDICAL_EXAM_STATUSES) summary[s] = count(groups, s)
    summary.driversTotal = driverGroups.reduce((n, g) => n + g._count._all, 0)
    summary.driversAttention = MEDICAL_EXAM_ATTENTION.reduce((n, s) => n + count(driverGroups, s), 0)

    // most urgent first (the database already ordered by next exam date)
    const rank = (s: string) => MEDICAL_EXAM_STATUSES.indexOf(s as any)
    items.sort((x, y) => rank(x.status) - rank(y.status))

    return NextResponse.json({ success: true, today: tashkentToday(), items, summary })
  } catch (error) {
    return serverErrorResponse(error, 'Error fetching medical exams', "Medosmotr ro'yxatini yuklashda xatolik")
  }
}

export async function POST(req: NextRequest) {
  try {
    const a = await auth()
    if (a.error) return a.error
    const p = parse((await req.json().catch(() => null)) || {}, false)
    if (!p.ok) return bad(p.error)
    const record = await prisma.$transaction(async (tx) => {
      const max = await tx.employeeMedicalExam.aggregate({ _max: { orderNumber: true } })
      const created = await tx.employeeMedicalExam.create({ data: { ...(p.data as any), orderNumber: (max._max.orderNumber ?? 0) + 1 } })
      await refreshMedicalExamStatuses(tx, [created.id])
      return tx.employeeMedicalExam.findUnique({ where: { id: created.id } })
    })
    return NextResponse.json({ success: true, record }, { status: 201 })
  } catch (error) {
    return serverErrorResponse(error, 'Error creating medical exam', 'Saqlashda xatolik')
  }
}

export async function PUT(req: NextRequest) {
  try {
    const a = await auth()
    if (a.error) return a.error
    const body = (await req.json().catch(() => null)) || {}
    const id = Number(body.id)
    if (!Number.isInteger(id) || id <= 0) return bad('ID talab qilinadi')
    const p = parse(body, true)
    if (!p.ok) return bad(p.error)
    if (!(await prisma.employeeMedicalExam.findUnique({ where: { id }, select: { id: true } }))) return bad('Yozuv topilmadi', 404)
    const record = await prisma.$transaction(async (tx) => {
      await tx.employeeMedicalExam.update({ where: { id }, data: p.data as any })
      await refreshMedicalExamStatuses(tx, [id])
      return tx.employeeMedicalExam.findUnique({ where: { id } })
    })
    return NextResponse.json({ success: true, record })
  } catch (error) {
    return serverErrorResponse(error, 'Error updating medical exam', 'Saqlashda xatolik')
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const a = await auth()
    if (a.error) return a.error
    const id = Number(new URL(req.url).searchParams.get('id'))
    if (!Number.isInteger(id) || id <= 0) return bad('ID talab qilinadi')
    if (!(await prisma.employeeMedicalExam.findUnique({ where: { id }, select: { id: true } }))) return bad('Yozuv topilmadi', 404)
    await prisma.employeeMedicalExam.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (error) {
    return serverErrorResponse(error, 'Error deleting medical exam', "O'chirishda xatolik")
  }
}
