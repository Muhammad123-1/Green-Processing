import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { autoSyncShopReportForDates } from '@/lib/shopReportSync'
import { reconcileAndAutoCompleteLiveOrders } from '@/lib/productionLiveOrderService'
import { tashkentDate } from '@/lib/reportPeriod'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** Roles allowed to trigger the archive run from the UI (catch-up for missed days); others only view. */
const ARCHIVE_TRIGGER_ROLES = new Set(['ADMIN', 'DIRECTOR'])

function isCronRequest(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret || secret.length < 16) {
    console.warn('[auto-archive] CRON_SECRET (>=16 chars) is not configured: the nightly archive cron cannot run')
  }
  // Vercel cron sends "Authorization: Bearer <CRON_SECRET>" when CRON_SECRET is configured
  return Boolean(secret && secret.length >= 16 && req.headers.get('authorization') === `Bearer ${secret}`)
}

function shiftDate(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/**
 * End-of-day archive of the workshop report (Sex hisoboti).
 * Recomputes the last 30 days + today from kirim/chiqim in date order (opening = previous closing),
 * never overwrites manually saved reports and stamps finished days as archived (closedAt).
 */
async function runArchive(actorUserId: number | null, fromDate?: string) {
  const today = tashkentDate()
  // Single-day resync recalculates that day and ALL following days up to today
  // (each day's opening balance depends on the previous day's closing). fromDate is validated by the caller.
  const archiveFrom = fromDate || shiftDate(today, -30)
  const archiveTo = today

  const [arrivals, expenses] = await Promise.all([
    prisma.shopArrival.findMany({ where: { date: { gte: archiveFrom, lte: archiveTo } }, select: { date: true } }),
    prisma.shopExpense.findMany({ where: { date: { gte: archiveFrom, lte: archiveTo } }, select: { date: true } }),
  ])

  const dateSet = new Set<string>([fromDate ? archiveFrom : today])
  arrivals.forEach((a) => a.date && dateSet.add(a.date))
  expenses.forEach((e) => e.date && dateSet.add(e.date))
  const sortedDates = Array.from(dateSet).sort()

  const processedCount = await autoSyncShopReportForDates(sortedDates, { today, actorUserId })
  // Live production orders are persisted here (GET endpoints only compute them in memory)
  const { autoCompletedCount } = await reconcileAndAutoCompleteLiveOrders()

  return { success: true, todayUz: today, processedCount, autoCompletedProductionOrders: autoCompletedCount, dates: sortedDates }
}

export async function POST(req: NextRequest) {
  try {
    let actorUserId: number | null = null
    if (!isCronRequest(req)) {
      const session = await getSession()
      if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      if (!ARCHIVE_TRIGGER_ROLES.has(String(session.role || '').toUpperCase())) {
        return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 })
      }
      actorUserId = typeof session.id === 'number' ? session.id : null
    }
    const body = await req.json().catch(() => ({}))
    let fromDate: string | undefined
    if (body?.date !== undefined) {
      const today = tashkentDate()
      const valid = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
      if (!valid || body.date > today || body.date < shiftDate(today, -366)) {
        return NextResponse.json(
          { error: "Sana noto'g'ri: bugundan keyin yoki 1 yildan eski kunni qayta hisoblab bo'lmaydi" },
          { status: 400 }
        )
      }
      fromDate = body.date
    }
    return NextResponse.json(await runArchive(actorUserId, fromDate))
  } catch (error: any) {
    console.error('Auto archive error:', error)
    return NextResponse.json({ error: 'Arxivlashda xatolik' }, { status: 500 })
  }
}

/**
 * Vercel cron can only call GET. A GET writes ONLY for the authenticated cron (CRON_SECRET);
 * any other GET is rejected, so normal GET traffic stays read-only.
 */
export async function GET(req: NextRequest) {
  if (!isCronRequest(req)) {
    return NextResponse.json({ error: 'Faqat POST yoki cron (CRON_SECRET) orqali' }, { status: 405 })
  }
  try {
    return NextResponse.json(await runArchive(null))
  } catch (error: any) {
    console.error('Auto archive cron error:', error)
    return NextResponse.json({ error: 'Arxivlashda xatolik' }, { status: 500 })
  }
}
