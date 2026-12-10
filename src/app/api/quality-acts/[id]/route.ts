import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { QualityActError, editQualityActTexts, presentAct } from '@/lib/qualityActsService'

export const dynamic = 'force-dynamic'

const fail = (e: any) =>
  e instanceof QualityActError
    ? NextResponse.json({ error: e.message }, { status: e.status })
    : (console.error('quality-acts/[id]', e), NextResponse.json({ error: e?.message || 'Server xatosi' }, { status: 500 }))

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const act = await prisma.qualityDecisionAct.findUnique({ where: { id: Number((await params).id) } })
    if (!act) return NextResponse.json({ error: 'Akt topilmadi' }, { status: 404 })
    return NextResponse.json({ act: presentAct(act) })
  } catch (e) {
    return fail(e)
  }
}

/** PATCH { findings?, decision?, returnText?, disposalText? } — the quality control writes the act's text */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const body = await req.json().catch(() => ({}))
    const act = await editQualityActTexts(
      Number((await params).id),
      { findings: body.findings, decision: body.decision, returnText: body.returnText, disposalText: body.disposalText },
      { id: (session as any).id, name: session.name, role: session.role }
    )
    return NextResponse.json({ act })
  } catch (e) {
    return fail(e)
  }
}
