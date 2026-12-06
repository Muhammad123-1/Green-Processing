import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { loadInventoryReport } from '@/lib/inventoryReportService'
import { resolveReportPeriod, ReportInputError } from '@/lib/reportPeriod'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import { consumptionItemsFromReport, consumptionRecordsPage, filterConsumptionScope, summarizeConsumption } from '@/lib/consumptionQuery'

/**
 * Consumption (rasxod) for the director dashboard, in pages.
 *   ?period&from&to&scope=workshop|kitchen -> totals + one row per product (workshop is the default;
 *                                    the kitchen's issues are a separate list)
 *   ...&product=<canonicalId>&q&sort=asc|desc&page&pageSize -> also one page of that product's rows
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
    return NextResponse.json({ ...summary, ...(page ? { page } : {}) })
  } catch (error: any) {
    if (error instanceof ReportInputError) return NextResponse.json({ error: error.message }, { status: 400 })
    return serverErrorResponse(error, 'Error fetching consumption', "Chiqim ma'lumotlarini yuklashda xatolik")
  }
}
