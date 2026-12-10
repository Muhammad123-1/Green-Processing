import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { prisma } from '@/lib/prisma'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import { loadInventoryReport, loadRawInventorySource } from '@/lib/inventoryReportService'
import { inventoryMeta } from '@/lib/inventoryReport'
import { resolveReportPeriod, tashkentDate, validDate } from '@/lib/reportPeriod'
import { MAIN_PRODUCT_IDS, loadDeletedProductIds } from '@/lib/productTier'
import { productPeriodRows, productProductionDays } from '@/lib/productPeriodService'
import { BRAK_GROUPS } from '@/lib/shopReport'
import { brakTargetCanonicalId } from '@/lib/defectAnalyticsService'
import { FINISHED_GROUPS } from '@/lib/productPeriod'

export const dynamic = 'force-dynamic'

/**
 * Director's product window: GET ?list=1 → the products; GET ?canonicalId=…&ranges=a_b,c_d → figures per range;
 * GET ?canonicalId=…&production=a_b → its production days in that range (productPeriodService).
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
      const main = new Set<number>(MAIN_PRODUCT_IDS)
      const [all, deleted, raw, report] = await Promise.all([
        prisma.product.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
        loadDeletedProductIds(),
        loadRawInventorySource(),
        loadInventoryReport(resolveReportPeriod({ period: 'all' })),
      ])
      // a product the database has nothing for (never received, issued or in stock) is not listed at all
      const real = (v: unknown) => typeof v === 'number' && Math.abs(v) > 1e-9
      const withData = new Set(
        report.items
          .filter((i: any) => [i.startStock, i.inflow, i.outflow, i.kitchenTransfer, i.endStock].some(real))
          .map((i: any) => i.canonicalId as string)
      )
      const firstDate = [raw.arrivals[0]?.date, raw.expenses[0]?.date].filter(Boolean).sort()[0] as string | undefined
      const order = new Map(MAIN_PRODUCT_IDS.map((id, i) => [id, i]))
      // main first (in their fixed order), then secondary; two catalog rows of one inventory product open the same figures, so keep one
      const candidates = all
        .filter((p) => main.has(p.id) || !deleted.has(p.id))
        .sort((a, b) => (main.has(a.id) ? order.get(a.id)! : 1e6) - (main.has(b.id) ? order.get(b.id)! : 1e6) || a.name.length - b.name.length)
      // the window's brak of a raw material is that of the finished products made of it; the brak analytics
      // files those under the finished product (coleslaw, salad mix, leaf iceberg), so its Brak tab reads them too
      const relatedOf = (canonicalId: string) =>
        FINISHED_GROUPS.filter((g) => g.raw.some((n) => inventoryMeta(n).canonicalId === canonicalId)).flatMap((g) => {
          const b = BRAK_GROUPS.find((x) => x.id === g.id)
          const id = b ? brakTargetCanonicalId(b) : null
          return id && id !== canonicalId ? [{ canonicalId: id, shared: g.raw.length > 1, uz: g.uz, ru: g.ru, en: g.en }] : []
        })
      const seen = new Set<string>()
      const products = []
      for (const p of candidates) {
        const meta = inventoryMeta(p.name)
        if (seen.has(meta.canonicalId) || !withData.has(meta.canonicalId)) continue
        seen.add(meta.canonicalId)
        const related = relatedOf(meta.canonicalId)
        products.push({ id: p.id, name: p.name, unit: meta.unit, canonicalId: meta.canonicalId, tier: main.has(p.id) ? 'MAIN' : 'SECONDARY', ...(related.length ? { related } : {}) })
      }
      // bags issued and found defective without their type (until 2026-12-10): no catalog row, listed on their own
      if (withData.has('pkg_bag_general') && !seen.has('pkg_bag_general')) {
        products.push({
          id: 0,
          name: 'Пакет',
          unit: 'dona',
          canonicalId: 'pkg_bag_general',
          tier: 'SECONDARY',
          label: { uz: "Paket (turi noma'lum)", ru: 'Пакет (тип не указан)', en: 'Bags (type not recorded)' },
        } as any)
      }
      return NextResponse.json({
        today,
        firstYear: firstDate ? Number(firstDate.slice(0, 4)) : Number(today.slice(0, 4)),
        products,
      })
    }

    const canonicalId = sp.get('canonicalId') || ''
    if (!canonicalId) return NextResponse.json({ error: 'Mahsulot tanlanmagan' }, { status: 400 })
    const production = sp.get('production')
    if (production) {
      // the product's production days in one range: issued, the deliveries it came from, finished and brak
      const [from, to] = production.split('_')
      if (!from || !to || !validDate(from) || !validDate(to) || from > to) return NextResponse.json({ error: 'Muddat tanlanmagan' }, { status: 400 })
      const days = await productProductionDays(canonicalId, from, to, today)
      return NextResponse.json({ canonicalId, today, days })
    }
    const ranges = (sp.get('ranges') || '')
      .split(',')
      .map((r) => r.split('_'))
      .filter(([a, b]) => a && b && validDate(a) && validDate(b) && a <= b)
      .slice(0, 40)
    if (!ranges.length) return NextResponse.json({ error: 'Muddat tanlanmagan' }, { status: 400 })

    const rows = await productPeriodRows(canonicalId, ranges, today)
    return NextResponse.json({ canonicalId, today, rows })
  } catch (error) {
    return serverErrorResponse(error, 'director product period')
  }
}
