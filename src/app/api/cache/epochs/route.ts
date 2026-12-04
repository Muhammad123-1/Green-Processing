import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { ALL_CACHE_DOMAINS, type CacheDomain, getCacheEpochs } from '@/lib/erpCache'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

const VALID_DOMAINS = new Set<string>(ALL_CACHE_DOMAINS)

export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const rawDomainsParam = request.nextUrl.searchParams.get('domains') || ''
    const requestedDomains: CacheDomain[] = rawDomainsParam
      ? rawDomainsParam
          .split(',')
          .map((d) => d.trim())
          .filter((d): d is CacheDomain => VALID_DOMAINS.has(d))
      : ALL_CACHE_DOMAINS

    const targetDomains = requestedDomains.length > 0 ? requestedDomains : ALL_CACHE_DOMAINS
    const state = await getCacheEpochs({ client: prisma })

    const epochs: Partial<Record<CacheDomain, number>> = {}
    for (const domain of targetDomains) {
      epochs[domain] = state.domains[domain] ?? 0
    }
    const signature = targetDomains.map((d) => `${d}:${state.domains[d] ?? 0}`).join('|')

    return NextResponse.json(
      {
        epochs,
        signature,
        lastWeeklyRefreshAt: state.lastWeeklyRefreshAt,
        // Lets clients verify that a locally cached snapshot belongs to the current user/role
        viewer: `${session.id ?? ''}:${String(session.role || '').toUpperCase()}`,
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    )
  } catch (error) {
    console.error('Cache epochs fetch error:', error)
    return NextResponse.json({ error: 'Failed to load cache epochs' }, { status: 500 })
  }
}
