import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { QualityActError, signQualityAct, withdrawQualityActSignature } from '@/lib/qualityActsService'

export const dynamic = 'force-dynamic'

const fail = (e: any) =>
  e instanceof QualityActError
    ? NextResponse.json({ error: e.message }, { status: e.status })
    : (console.error('quality-acts sign', e), NextResponse.json({ error: e?.message || 'Server xatosi' }, { status: 500 }))

/** POST { slot } — sign one line of the act with the logged-in account */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const body = await req.json().catch(() => ({}))
    const act = await signQualityAct(Number((await params).id), String(body?.slot || ''), { id: (session as any).id, name: session.name, role: session.role })
    return NextResponse.json({ act })
  } catch (e) {
    return fail(e)
  }
}

/** DELETE ?slot= — take one's signature back */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const slot = new URL(req.url).searchParams.get('slot') || ''
    const act = await withdrawQualityActSignature(Number((await params).id), slot, { id: (session as any).id, name: session.name, role: session.role })
    return NextResponse.json({ act })
  } catch (e) {
    return fail(e)
  }
}
