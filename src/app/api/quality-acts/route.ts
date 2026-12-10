import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { QualityActError, presentAct, syncQualityActOfIncoming } from '@/lib/qualityActsService'

export const dynamic = 'force-dynamic'

const fail = (e: any) =>
  e instanceof QualityActError
    ? NextResponse.json({ error: e.message }, { status: e.status })
    : (console.error('quality-acts', e), NextResponse.json({ error: e?.message || 'Server xatosi' }, { status: 500 }))

/** GET /api/quality-acts?kind=&status=&from=&to=&incomingActId= — the acts, newest first */
export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const sp = new URL(req.url).searchParams
    const where: any = {}
    const kind = sp.get('kind')
    if (kind === 'CONDITIONAL' || kind === 'REJECTION') where.kind = kind
    const status = sp.get('status')
    if (status) where.status = status
    else if (sp.get('withCancelled') !== '1') where.NOT = { status: 'CANCELLED' }
    const incomingActId = Number(sp.get('incomingActId'))
    if (incomingActId) where.incomingActId = incomingActId
    const from = sp.get('from')
    const to = sp.get('to')
    if (from || to) where.actDate = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) }
    const acts = await prisma.qualityDecisionAct.findMany({ where, orderBy: [{ actDate: 'desc' }, { id: 'desc' }], take: 500 })
    return NextResponse.json({ acts: acts.map(presentAct) })
  } catch (e) {
    return fail(e)
  }
}

/**
 * POST /api/quality-acts { incomingActId, findings?, decision?, returnText?, disposalText? }
 * Makes (or updates, or cancels) the act an incoming act's decision asks for.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const body = await req.json().catch(() => ({}))
    const incomingActId = Number(body?.incomingActId)
    if (!incomingActId) return NextResponse.json({ error: 'incomingActId kerak' }, { status: 400 })
    const act = await syncQualityActOfIncoming(
      incomingActId,
      { findings: body.findings, decision: body.decision, returnText: body.returnText, disposalText: body.disposalText },
      { id: (session as any).id, name: session.name, role: session.role }
    )
    return NextResponse.json({ act })
  } catch (e) {
    return fail(e)
  }
}
