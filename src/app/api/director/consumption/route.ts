import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { loadInventoryReport, loadRawInventorySource } from '@/lib/inventoryReportService'
import { resolveReportPeriod, ReportInputError, tashkentDate } from '@/lib/reportPeriod'
import { issueBatchesOf } from '@/lib/issueBatches'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import { consumptionItemsFromReport, consumptionRecordsPage, filterConsumptionScope, summarizeConsumption } from '@/lib/consumptionQuery'

/**
 * Consumption (rasxod) for the director dashboard, in pages.
 *   ?period&from&to&scope=workshop|kitchen -> totals + one row per product (workshop is the default;
 *                                    the kitchen's issues are a separate list)
 *   ...&product=<canonicalId>&q&sort=asc|desc&page&pageSize -> also one page of that product's rows, each
 *                                    with the deliveries it came from (FIFO, lib/issueBatches)
 * Same period rules and the same cached inventory report as /api/director.
 */
export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session || (session.role !== 'DIRECTOR' && session.role !== 'ADMIN')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const sp = new URL(request.url).searchParams
    const reportPeriod = resolveReportPeriod({ from: sp.get('from'), to: sp.get('to'), period: sp.get('period') || 'all' })
    const report = await loadInventoryReport(reportPeriod)
    const scope = sp.get('scope') === 'kitchen' ? 'kitchen' : 'workshop'
    const items = filterConsumptionScope(consumptionItemsFromReport(report), scope)
    const summary = summarizeConsumption(items)
    const product = sp.get('product')
    const page = product
      ? consumptionRecordsPage(items, {
          canonicalId: product,
          q: sp.get('q') || '',
          sort: sp.get('sort') === 'asc' ? 'asc' : 'desc',
          page: Number(sp.get('page')) || 1,
          pageSize: Number(sp.get('pageSize')) || undefined,
        })
      : null
    if (page && product) {
      // issues carry no batch: the deliveries they were taken from, by FIFO over the whole history
      const [raw, all] = await Promise.all([loadRawInventorySource(), loadInventoryReport(resolveReportPeriod({ period: 'all' }))])
      const fifo = issueBatchesOf(product, raw.arrivals as any[], all.movements, tashkentDate())
      page.records = page.records.map((r) => {
        const f = fifo.get(r.id)
        return f ? { ...r, batches: f.batches, unallocatedKg: f.unallocatedKg } : r
      })
    }
    return NextResponse.json({ ...summary, ...(page ? { page } : {}) })
  } catch (error: any) {
    if (error instanceof ReportInputError) return NextResponse.json({ error: error.message }, { status: 400 })
    return serverErrorResponse(error, 'Error fetching consumption', "Chiqim ma'lumotlarini yuklashda xatolik")
  }
}
