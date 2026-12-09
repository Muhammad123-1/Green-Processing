import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { prisma } from '@/lib/prisma'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import { loadInventoryReport, loadRawInventorySource } from '@/lib/inventoryReportService'
import { inventoryMeta } from '@/lib/inventoryReport'
import { resolveReportPeriod, tashkentDate, validDate } from '@/lib/reportPeriod'
import { MAIN_PRODUCT_IDS } from '@/lib/productTier'
import { brakTargetName, dailyBrakOf } from '@/lib/defectAnalyticsService'
import { brakPercentOf, type PeriodFigures } from '@/lib/productPeriod'

export const dynamic = 'force-dynamic'

/**
 * Director's product window.
 *   GET ?list=1                       → the main products (the products page's «Asosiy») with today's stock
 *   GET ?canonicalId=…&ranges=a_b,c_d → per range: stock at the start, receipts, issued to the shop and the
 *                                        kitchen, produced, brak (kg and % of the raw weight it was measured
 *                                        on) and stock at the end, read from the daily reports.
 */
export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session || !['DIRECTOR', 'ADMIN'].includes(session.role)) {
      return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })
    }
    const sp = request.nextUrl.searchParams
    const today = tashkentDate()

    if (sp.get('list')) {
      const products = await prisma.product.findMany({
        where: { id: { in: [...MAIN_PRODUCT_IDS] } },
        select: { id: true, name: true, unit: true },
      })
      const report = await loadInventoryReport(resolveReportPeriod({ from: today, to: today }))
      const byId = new Map(report.items.map((i: any) => [i.canonicalId, i]))
      const raw = await loadRawInventorySource()
      const firstDate = [raw.arrivals[0]?.date, raw.expenses[0]?.date].filter(Boolean).sort()[0] as string | undefined
      const order = new Map(MAIN_PRODUCT_IDS.map((id, i) => [id, i]))
      return NextResponse.json({
        today,
        firstYear: firstDate ? Number(firstDate.slice(0, 4)) : Number(today.slice(0, 4)),
        products: products
          .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
          .map((p) => {
            const canonicalId = inventoryMeta(p.name).canonicalId
            const item: any = byId.get(canonicalId)
            return { id: p.id, name: p.name, unit: p.unit || item?.unit || 'kg', canonicalId, stock: item?.endStock ?? null }
          }),
      })
    }

    const canonicalId = sp.get('canonicalId') || ''
    if (!canonicalId) return NextResponse.json({ error: 'Mahsulot tanlanmagan' }, { status: 400 })
    const ranges = (sp.get('ranges') || '')
      .split(',')
      .map((r) => r.split('_'))
      .filter(([a, b]) => a && b && validDate(a) && validDate(b) && a <= b)
      .slice(0, 40)
    if (!ranges.length) return NextResponse.json({ error: 'Muddat tanlanmagan' }, { status: 400 })

    const raw = await loadRawInventorySource()
    const rows: PeriodFigures[] = []
    for (const [from, to] of ranges) {
      if (from > today) {
        rows.push({ label: from, from, to, startStock: null, inflow: null, outflow: null, kitchen: null, produced: null, brakRawKg: null, brakKg: null, brakPercent: null, endStock: null, future: true })
        continue
      }
      const report = await loadInventoryReport(resolveReportPeriod({ from, to }))
      const item: any = report.items.find((i: any) => i.canonicalId === canonicalId)
      const outputs = report.outputs.filter((o) => o.productId === canonicalId)
      const produced = outputs.length ? outputs.reduce<number | null>((n, o) => (n === null || o.quantity === null ? null : n + o.quantity), 0) : null

      // brak of the production days in the range, as the production report reads it
      let brakKg: number | null = null
      let brakRawKg: number | null = null
      const cap = to > today ? today : to
      for (const exp of raw.expenses) {
        if (exp.date < from || exp.date > cap) continue
        for (const b of dailyBrakOf(exp).items) {
          if (inventoryMeta(brakTargetName(b)).canonicalId !== canonicalId) continue
          brakKg = (brakKg ?? 0) + b.brakKg
          brakRawKg = (brakRawKg ?? 0) + b.rawKg
        }
      }
      const r2 = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100)
      rows.push({
        label: from,
        from,
        to,
        startStock: item?.startStock ?? null,
        inflow: item?.inflow ?? null,
        outflow: item?.outflow ?? null,
        kitchen: item?.kitchenTransfer ?? null,
        produced: r2(produced),
        brakRawKg: r2(brakRawKg),
        brakKg: r2(brakKg),
        brakPercent: brakPercentOf(brakKg, brakRawKg),
        endStock: item?.endStock ?? null,
      })
    }
    return NextResponse.json({ canonicalId, today, rows })
  } catch (error) {
    return serverErrorResponse(error, 'director product period')
  }
}
