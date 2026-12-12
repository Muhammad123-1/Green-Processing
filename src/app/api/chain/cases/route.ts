import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canViewControl } from '@/lib/chainControl'
import { chainErrorResponse, requireSession } from '@/lib/chainApi'
import { viewCase } from '@/lib/chainView'

const isYmd = (s: string | null): s is string => /^\d{4}-\d{2}-\d{2}$/.test(s || '')

/** GET ?status=&from=&to= — the sides see their own cases; the director, admin and QC see all */
export async function GET(request: NextRequest) {
  try {
    const { actor } = await requireSession()
    const sp = request.nextUrl.searchParams
    const status = sp.get('status')
    const from = sp.get('from')
    const to = sp.get('to')
    const mine = { OR: [{ issuerUserId: actor.id ?? -1 }, { receiverUserId: actor.id ?? -1 }] }
    const cases = await prisma.discrepancyCase.findMany({
      where: {
        AND: [
          canViewControl(actor.role) ? {} : mine,
          status === 'ACTIVE' ? { status: { not: 'RESOLVED' } } : status ? { status } : {},
          { workDate: { ...(isYmd(from) ? { gte: from } : {}), ...(isYmd(to) ? { lte: to } : {}) } },
        ],
      },
      orderBy: { id: 'desc' },
      take: 200,
    })
    return NextResponse.json({ cases: cases.map((c) => viewCase(c, actor, new Date())) })
  } catch (error) {
    return chainErrorResponse(error, 'Chain cases')
  }
}
