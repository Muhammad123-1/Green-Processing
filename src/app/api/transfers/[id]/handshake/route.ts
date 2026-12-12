import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { actOnTransfer, confirmingActor } from '@/lib/chainControlService'
import { chainErrorResponse, finishLater, parseId, personInput, qtyInput, refuseOnBehalf, requireSession, textInput } from '@/lib/chainApi'

const schema = z.object({ receivedQuantity: qtyInput, discrepancyReason: textInput.nullish(), version: z.number().int().nullish(), ...personInput })

/** The old address of «accept»: the same rules, the old field names. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session } = await requireSession()
    const id = parseId((await params).id)
    const body = await request.json().catch(() => ({}))
    refuseOnBehalf(body)
    const input = schema.parse(body)
    const r = await actOnTransfer(id, 'accept', { qty: input.receivedQuantity, reason: input.discrepancyReason, version: input.version }, await confirmingActor(session, input))
    finishLater(r)
    return NextResponse.json(r.value)
  } catch (error) {
    return chainErrorResponse(error, 'Transfer handshake')
  }
}
