import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { refreshAllCacheDomains } from '@/lib/erpCache'
import { loadRawInventorySource } from '@/lib/inventoryReportService'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

async function isAuthorizedRefreshRequest(request: NextRequest): Promise<boolean> {
  const cronSecret = process.env.CRON_SECRET
  const authHeader = request.headers.get('authorization') || ''
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return true
  }
  if (request.headers.get('x-vercel-cron') === '1' && !cronSecret) {
    return true
  }

  const session = await getSession()
  if (!session) return false
  const role = String(session.role || '').toUpperCase()
  return role === 'DIRECTOR' || role === 'ADMIN'
}

async function handleCacheRefresh(request: NextRequest) {
  try {
    const allowed = await isAuthorizedRefreshRequest(request)
    if (!allowed) {
      return NextResponse.json({ error: 'Ruxsat yo‘q' }, { status: 403 })
    }

    const nextState = await refreshAllCacheDomains(prisma)
    // Re-warm core raw database slices immediately so subsequent dashboard opens stay instant.
    const raw = await loadRawInventorySource(true)

    return NextResponse.json(
      {
        ok: true,
        refreshedAt: nextState.lastWeeklyRefreshAt,
        domains: nextState.domains,
        warmedSlices: {
          arrivals: raw.arrivals.length,
          expenses: raw.expenses.length,
          acts: raw.acts.length,
          products: raw.products.length,
        },
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    )
  } catch (error) {
    console.error('Weekly cache refresh error:', error)
    return NextResponse.json({ error: 'Keshni yangilashda xatolik' }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  return handleCacheRefresh(request)
}

export async function POST(request: NextRequest) {
  return handleCacheRefresh(request)
}
