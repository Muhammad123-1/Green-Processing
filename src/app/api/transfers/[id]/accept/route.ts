import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { actOnTransfer, confirmingActor } from '@/lib/chainControlService'
import { chainErrorResponse, finishLater, parseId, personInput, photoInput, qtyInput, refuseOnBehalf, requireSession, textInput, versionInput } from '@/lib/chainApi'

const schema = z.object({
  receivedQty: qtyInput,
  reason: textInput.nullish(),
  planGroupId: z.string().nullish(),
  photoUrl: photoInput,
  version: versionInput,
  ...personInput,
})

/** The receiver confirms what they weighed themselves (T2, T3). */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session } = await requireSession()
    const id = parseId((await params).id)
    const body = await request.json().catch(() => ({}))
    refuseOnBehalf(body)
    const { receivedQty, ...input } = schema.parse(body)
    const r = await actOnTransfer(id, 'accept', { ...input, qty: receivedQty }, await confirmingActor(session, input))
    finishLater(r)
    return NextResponse.json(r.value)
  } catch (error) {
    return chainErrorResponse(error, 'Transfer accept')
  }
}
