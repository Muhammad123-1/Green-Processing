import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { prisma } from '@/lib/prisma'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import { loadInventoryReport, loadRawInventorySource } from '@/lib/inventoryReportService'
import { inventoryMeta } from '@/lib/inventoryReport'
import { resolveReportPeriod, shiftDate, tashkentDate, validDate } from '@/lib/reportPeriod'
import { MAIN_PRODUCT_IDS, loadDeletedProductIds } from '@/lib/productTier'
import { brakTargetName, dailyBrakOf } from '@/lib/defectAnalyticsService'
import { brakPercentOf, type PeriodFigures } from '@/lib/productPeriod'

export const dynamic = 'force-dynamic'

/**
 * Director's product window.
 *   GET ?list=1                       → the products page's products: «Asosiy» (MAIN) and «Ikkilamchi» (SECONDARY),
 *                                        one per inventory product, in the unit the figures are counted in
 *   GET ?canonicalId=…&ranges=a_b,c_d → per range: stock at the start, receipts, issued to the shop and the
 *                                        kitchen, produced, brak (kg and % of the raw weight it was measured
 *                                        on) and stock at the end, read from the daily reports.
 *
 * Stock at a date comes from the daily reports' recorded balances. Before the first daily report that
 * records the product (the reports start in July 2026) there is no recorded balance: it is worked back
 * from that first recorded opening through the real receipts and issues in between. A negative result
 * means the history has a gap, and stays unknown; so does anything before the first recorded day.
 */
type Report = Awaited<ReturnType<typeof loadInventoryReport>>

function backwardStock(all: Report, canonicalId: string, firstDataDate: string | null) {
  const anchor = all.reconciliation
    .filter((r) => r.productId === canonicalId && r.opening !== null)
    .sort((a, b) => a.date.localeCompare(b.date))[0]
  if (!anchor) return { anchorDate: null as string | null, at: (_d: string): number | null => null }
  const moves = all.movements.filter((m) => m.productId === canonicalId && m.date < anchor.date)
  return {
    anchorDate: anchor.date,
    /** stock at the start of `date` (date ≤ anchor) */
    at(date: string): number | null {
      if (date > anchor.date || !firstDataDate || date < firstDataDate) return null
      let bal = anchor.opening!
      for (const m of moves) if (m.date >= date) bal += m.type === 'IN' ? -m.quantity : m.quantity
      bal = Math.round(bal * 100) / 100
      return bal < -0.005 ? null : Math.max(0, bal)
    },
  }
}
export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session || !['DIRECTOR', 'ADMIN'].includes(session.role)) {
      return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })
    }
    const sp = request.nextUrl.searchParams
    const today = tashkentDate()

    if (sp.get('list')) {
      const main = new Set<number>(MAIN_PRODUCT_IDS)
      const [all, deleted, raw] = await Promise.all([
        prisma.product.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
        loadDeletedProductIds(),
        loadRawInventorySource(),
      ])
      const firstDate = [raw.arrivals[0]?.date, raw.expenses[0]?.date].filter(Boolean).sort()[0] as string | undefined
      const order = new Map(MAIN_PRODUCT_IDS.map((id, i) => [id, i]))
      // main first (in their fixed order), then secondary; two catalog rows of one inventory product open the same figures, so keep one
      const candidates = all
        .filter((p) => main.has(p.id) || !deleted.has(p.id))
        .sort((a, b) => (main.has(a.id) ? order.get(a.id)! : 1e6) - (main.has(b.id) ? order.get(b.id)! : 1e6) || a.name.length - b.name.length)
      const seen = new Set<string>()
      const products = []
      for (const p of candidates) {
        const meta = inventoryMeta(p.name)
        if (seen.has(meta.canonicalId)) continue
        seen.add(meta.canonicalId)
        products.push({ id: p.id, name: p.name, unit: meta.unit, canonicalId: meta.canonicalId, tier: main.has(p.id) ? 'MAIN' : 'SECONDARY' })
      }
      return NextResponse.json({
        today,
        firstYear: firstDate ? Number(firstDate.slice(0, 4)) : Number(today.slice(0, 4)),
        products,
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
    const firstDataDate = ([raw.arrivals[0]?.date, raw.expenses[0]?.date].filter(Boolean).sort()[0] as string | undefined) ?? null
    const back = backwardStock(await loadInventoryReport(resolveReportPeriod({ period: 'all' })), canonicalId, firstDataDate)
    const stockAt = (date: string, recorded: number | null | undefined) =>
      recorded ?? (back.anchorDate && date <= back.anchorDate ? back.at(date) : null)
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
      const startStock = stockAt(from, item?.startStock ?? item?.expectedOpening)
      // no row in the report = nothing moved in the range; with a known stock that is a real 0
      const moved = (v: number | null | undefined) => (item ? v ?? null : startStock !== null ? 0 : null)
      rows.push({
        label: from,
        from,
        to,
        startStock,
        inflow: moved(item?.inflow),
        outflow: moved(item?.outflow),
        kitchen: moved(item?.kitchenTransfer),
        produced: r2(produced),
        brakRawKg: r2(brakRawKg),
        brakKg: r2(brakKg),
        brakPercent: brakPercentOf(brakKg, brakRawKg),
        endStock: to >= today ? item?.endStock ?? item?.expectedClosing ?? null : stockAt(shiftDate(to, 1), item?.endStock ?? item?.expectedClosing),
      })
    }
    return NextResponse.json({ canonicalId, today, rows })
  } catch (error) {
    return serverErrorResponse(error, 'director product period')
  }
}
