import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { actOnTransfer, confirmingActor } from '@/lib/chainControlService'
import { chainErrorResponse, finishLater, parseId, requireSession, personInput, photoInput, textInput, versionInput } from '@/lib/chainApi'

const schema = z.object({ category: z.string(), reason: textInput, photoUrl: photoInput, version: versionInput, ...personInput })

/** The receiver refuses the goods (T4): a discrepancy case is opened. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session } = await requireSession()
    const id = parseId((await params).id)
    const input = schema.parse(await request.json().catch(() => ({})))
    const r = await actOnTransfer(id, 'reject', input, await confirmingActor(session, input))
    finishLater(r)
    return NextResponse.json(r.value)
  } catch (error) {
    return chainErrorResponse(error, 'Transfer reject')
  }
}
