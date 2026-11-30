import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { loadInventoryReport, inventoryTable } from '@/lib/inventoryReportService'
import { ReportInputError, resolveReportPeriod } from '@/lib/reportPeriod'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session || !['DIRECTOR', 'ADMIN'].includes(session.role)) return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })
    const p = request.nextUrl.searchParams
    const id = p.get('date') || ''
    let from = p.get('startDate') || p.get('from') || ''
    let to = p.get('endDate') || p.get('to') || ''
    let period = p.get('period') || 'today'
    if (id === 'all' || id.startsWith('all_')) { period = 'all'; from = ''; to = '' }
    else if (id.includes('_')) {
      if (id.split('_').length !== 2) throw new ReportInputError('Sana oralig‘i noto‘g‘ri')
      ;[from, to] = id.split('_')
    }
    else if (/^\d{4}$/.test(id)) { from = `${id}-01-01`; to = `${id}-12-31` }
    else if (id && id !== 'today') from = to = id
    const report = await loadInventoryReport(resolveReportPeriod({ from, to, period }))
    return NextResponse.json({ success: true, currentTable: inventoryTable(report), availableDates: [], totalTables: report.hasData ? 1 : 0, isLiveDb: true, hasData: report.hasData, message: report.hasData ? null : 'Tanlangan davr uchun hali real ma’lumotlar mavjud emas.', report, updatedAt: report.generatedAt }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof ReportInputError) return NextResponse.json({ error: error.message }, { status: 400 })
    console.error('Stock balance report failed:', error)
    return NextResponse.json({ success: false, error: 'Ombor hisoboti yuklanmadi' }, { status: 500 })
  }
}
