import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import { isYmd, nextOrderNumber, tashkentToday, type ParseResult } from '@/lib/sanpinJournals'

type Delegate = {
  findMany: (args: any) => Promise<any[]>
  findUnique: (args: any) => Promise<any>
  aggregate: (args: any) => Promise<any>
  groupBy: (args: any) => Promise<any[]>
  create: (args: any) => Promise<any>
  update: (args: any) => Promise<any>
  delete: (args: any) => Promise<any>
}

interface JournalConfig {
  /** prisma model accessor name, e.g. 'firstAidLog' */
  model: 'kitchenBrakerageLog' | 'dailyFoodSampleLog' | 'firstAidLog' | 'driverTripExam'
  canUse: (role?: string | null) => boolean
  parse: (body: Record<string, unknown>, partial: boolean, existing?: Record<string, unknown>) => ParseResult<Record<string, unknown>>
  label: string
  /** the model has a createdById column */
  tracksAuthor?: boolean
}

const delegate = (tx: any, model: JournalConfig['model']): Delegate => tx[model]

/**
 * GET    ?date=YYYY-MM-DD        one day's rows (by №)
 * GET    ?date=ALL               every row (newest day first)
 * GET    ?days=1                 [{ date, count }] for the archive list
 * POST   { ...fields }           new row; № = last № of that day + 1
 * PUT    { id, ...changed }      only the fields sent change, each validated
 * DELETE ?id=
 */
export function makeJournalRoute(cfg: JournalConfig) {
  async function auth() {
    const session = await getSession()
    if (!session) return { error: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }) }
    if (!cfg.canUse(session.role)) return { error: NextResponse.json({ success: false, error: 'Ruxsat etilmagan' }, { status: 403 }) }
    return { session }
  }
  const bad = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })

  async function GET(req: NextRequest) {
    try {
      const a = await auth()
      if (a.error) return a.error
      const sp = new URL(req.url).searchParams
      const db = delegate(prisma, cfg.model)
      if (sp.get('days')) {
        const groups = await db.groupBy({ by: ['date'], _count: { _all: true }, orderBy: { date: 'desc' } })
        return NextResponse.json({ success: true, days: groups.map((g: any) => ({ date: g.date, count: g._count._all })) })
      }
      const date = sp.get('date')?.trim() || tashkentToday()
      if (date !== 'ALL' && !isYmd(date)) return bad("Sana noto'g'ri")
      const items = await db.findMany({
        where: date === 'ALL' ? {} : { date },
        orderBy: [{ date: 'desc' }, { orderNumber: 'asc' }, { id: 'asc' }],
      })
      return NextResponse.json({ success: true, items })
    } catch (error) {
      return serverErrorResponse(error, `Error fetching ${cfg.label}`, "Jurnalni yuklashda xatolik")
    }
  }

  async function POST(req: NextRequest) {
    try {
      const a = await auth()
      if (a.error) return a.error
      const body = await req.json().catch(() => null)
      if (!body || typeof body !== 'object') return bad("So'rov noto'g'ri")
      const parsed = cfg.parse(body, false)
      if (!parsed.ok) return bad(parsed.error)
      const data = parsed.value
      const create = () =>
        prisma.$transaction(
          async (tx) => {
            const db = delegate(tx, cfg.model)
            const max = await db.aggregate({ where: { date: data.date }, _max: { orderNumber: true } })
            return db.create({
              data: { ...data, orderNumber: nextOrderNumber(max._max.orderNumber), ...(cfg.tracksAuthor ? { createdById: a.session!.id } : {}) },
            })
          },
          { isolationLevel: 'Serializable' }
        )
      let item
      try {
        item = await create()
      } catch (e: any) {
        if (e?.code !== 'P2034') throw e
        item = await create() // two rows saved at the same moment: take the next number
      }
      return NextResponse.json({ success: true, item }, { status: 201 })
    } catch (error) {
      return serverErrorResponse(error, `Error creating ${cfg.label}`, "Yozuvni saqlashda xatolik")
    }
  }

  async function PUT(req: NextRequest) {
    try {
      const a = await auth()
      if (a.error) return a.error
      const body = await req.json().catch(() => null)
      if (!body || typeof body !== 'object') return bad("So'rov noto'g'ri")
      const id = Number(body.id)
      if (!Number.isInteger(id) || id <= 0) return bad('ID topilmadi')
      const db = delegate(prisma, cfg.model)
      const existing = await db.findUnique({ where: { id } })
      if (!existing) return bad('Yozuv topilmadi', 404)
      const { id: _id, ...fields } = body
      const parsed = cfg.parse(fields, true, existing)
      if (!parsed.ok) return bad(parsed.error)
      if (!Object.keys(parsed.value).length) return NextResponse.json({ success: true, item: existing })
      const item = await db.update({ where: { id }, data: parsed.value })
      return NextResponse.json({ success: true, item })
    } catch (error) {
      return serverErrorResponse(error, `Error updating ${cfg.label}`, "Yozuvni saqlashda xatolik")
    }
  }

  async function DELETE(req: NextRequest) {
    try {
      const a = await auth()
      if (a.error) return a.error
      const id = Number(new URL(req.url).searchParams.get('id'))
      if (!Number.isInteger(id) || id <= 0) return bad('ID topilmadi')
      const db = delegate(prisma, cfg.model)
      if (!(await db.findUnique({ where: { id } }))) return bad('Yozuv topilmadi', 404)
      await db.delete({ where: { id } })
      return NextResponse.json({ success: true })
    } catch (error) {
      return serverErrorResponse(error, `Error deleting ${cfg.label}`, "Yozuvni o'chirishda xatolik")
    }
  }

  return { GET, POST, PUT, DELETE }
}
