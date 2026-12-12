import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { loadChainSettings } from '@/lib/chainRead'
import { chainActiveOn } from '@/lib/chainControl'
import { tashkentDate } from '@/lib/reportPeriod'
import { getTodayTashkent, isAfterShiftHours } from '@/lib/auditRules'
import { autoSyncShopReportForDates } from '@/lib/shopReportSync'
import { assignMonthlyBatches } from '@/lib/batchNumbering'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const arrivals = await prisma.shopArrival.findMany({
      orderBy: [{ date: 'desc' }, { id: 'desc' }]
    })
    const expenses = await prisma.shopExpense.findMany({ orderBy: { date: 'desc' } })
    const todayStr = getTodayTashkent()

    // chain materials: the day's figure comes from documents, the table shows how many
    const chain = await loadChainSettings()
    const chainDocs: Record<string, number> = {}
    if (chain.enabled && chain.chainStartDate) {
      const groups = await prisma.stockTransfer.groupBy({
        by: ['workDate', 'expenseField', 'receiverRole'],
        where: { workDate: { gte: chain.chainStartDate }, expenseField: { not: null }, status: { not: 'CANCELLED' } },
        _count: { _all: true },
      })
      for (const g of groups) chainDocs[`${g.workDate}|${g.receiverRole}|${g.expenseField}`] = g._count._all
    }

    return NextResponse.json({
      arrivals,
      expenses,
      chain: chain.enabled && chain.chainStartDate ? { startDate: chain.chainStartDate, fields: chain.chainFields, docs: chainDocs } : null,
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

    // This endpoint REPLACES all arrivals/expenses (including archived day reports).
    // It must be confirmed explicitly and runs atomically, so a failure never leaves empty tables.
    if (body?.confirmReplaceAll !== true) {
      return NextResponse.json(
        { error: "Butun bazani almashtirish uchun confirmReplaceAll: true yuborilishi shart (barcha kirim/chiqim va arxiv hisobotlari o'chiriladi)" },
        { status: 400 }
      )
    }

    const chain = await loadChainSettings()
    if (body.expenses?.length && chainActiveOn(chain, tashkentDate())) {
      return NextResponse.json({ error: "Tasdiqlash zanjiri yoqilgan: chiqim hujjatlardan hisoblanadi, uni butunlay almashtirib bo'lmaydi" }, { status: 409 })
    }

    await prisma.$transaction(
      async (tx) => {
        const before = {
          arrivals: await tx.shopArrival.count(),
          expenses: await tx.shopExpense.count(),
        }
        if (body.arrivals && body.arrivals.length > 0) {
          await tx.shopArrival.deleteMany()
          const rows = body.arrivals.map((a: any) => ({
            date: a.date || '',
            nomenclature: a.nomenclature || '',
            quantity: Number(a.quantity) || 0,
            supplier: a.supplier || '',
            batch: a.batch ? String(a.batch).trim() : null
          }))
          // a row without a batch gets the product's next number of that month (1 on a new month)
          const batches = assignMonthlyBatches([], rows)
          await tx.shopArrival.createMany({
            data: rows.map((r: any, i: number) => ({ ...r, batch: batches[i] || null }))
          })
        }

        if (body.expenses && body.expenses.length > 0) {
          await tx.shopExpense.deleteMany()
          await tx.shopExpense.createMany({
            data: body.expenses.map((exp: any) => ({
              date: exp.date,
              materials: exp.materials || {}
            }))
          })
        }

        await tx.auditLog.create({
          data: {
            tableName: 'ShopArrival+ShopExpense',
            operation: 'DELETE',
            oldValues: JSON.stringify(before),
            newValues: JSON.stringify({
              bulkReplace: true,
              arrivals: body.arrivals?.length || 0,
              expenses: body.expenses?.length || 0,
            }),
            changedByUserId: typeof session.id === 'number' ? session.id : null,
          },
        })
      },
      { maxWait: 10000, timeout: 60000 }
    )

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
