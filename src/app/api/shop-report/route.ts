import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { getTodayTashkent, isAfterShiftHours } from '@/lib/auditRules'
import { autoSyncShopReportForDates } from '@/lib/shopReportSync'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const arrivals = await prisma.shopArrival.findMany({
      orderBy: [{ date: 'desc' }, { id: 'desc' }]
    })
    const expenses = await prisma.shopExpense.findMany({ orderBy: { date: 'desc' } })
    const todayStr = getTodayTashkent()

    return NextResponse.json({
      arrivals,
      expenses,
      today: todayStr,
      isAfter17: isAfterShiftHours(),
    })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const isAdmin = session.role === 'ADMIN' || session.role === 'DIRECTOR'
    if (!isAdmin) {
      return NextResponse.json(
        { error: "To'liq bazani yangilash va o'chirish faqat Administrator tomonidan amalga oshirilishi mumkin!" },
        { status: 403 }
      )
    }

    const body = await req.json()

    if (body.arrivals && body.arrivals.length > 0) {
      await prisma.shopArrival.deleteMany()
      await prisma.shopArrival.createMany({
        data: body.arrivals.map((a: any) => ({
          date: a.date || '',
          nomenclature: a.nomenclature || '',
          quantity: Number(a.quantity) || 0,
          supplier: a.supplier || '',
          batch: a.batch ? String(a.batch).trim() : null
        }))
      })
    }

    if (body.expenses && body.expenses.length > 0) {
      await prisma.shopExpense.deleteMany()
      const dataToInsert = body.expenses.map((exp: any) => ({
        date: exp.date,
        materials: exp.materials || {}
      }))
      await prisma.shopExpense.createMany({
        data: dataToInsert
      })
    }

    const allDates = Array.from(
      new Set([
        ...(body.arrivals || []).map((a: any) => a.date),
        ...(body.expenses || []).map((e: any) => e.date),
      ].filter(Boolean))
    )
    if (allDates.length > 0) {
      autoSyncShopReportForDates(allDates).catch((err) =>
        console.error('Error auto-syncing shop report after bulk import:', err)
      )
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Shop report import error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
