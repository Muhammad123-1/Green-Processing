import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { extractIdempotencyKey, withIdempotencyGuard } from '@/lib/idempotencyGuard'
import { claimTransfer, confirmingActor } from '@/lib/chainControlService'
import { chainErrorResponse, personInput, photoInput, qtyInput, requireSession, textInput } from '@/lib/chainApi'

const schema = z.object({ expenseField: z.string(), receivedQty: qtyInput, reason: textInput, planGroupId: z.string().nullish(), photoUrl: photoInput, ...personInput })

/** «I took it from the warehouse without a document» (T6): counts only after the warehouse confirms. */
export async function POST(request: NextRequest) {
  try {
    const { session, actor } = await requireSession()
    const body = await request.json().catch(() => ({}))
    const input = schema.parse(body)
    const person = await confirmingActor(session, input)
    const { pin: _pin, ...payload } = body
    const r = await withIdempotencyGuard({
      scope: `transfer-claim:${actor.id}`,
      key: extractIdempotencyKey(request, body),
      payload,
      execute: async () => ({ statusCode: 201, body: (await claimTransfer(input, person)).value as unknown }),
    })
    return NextResponse.json(r.body, { status: r.statusCode })
  } catch (error) {
    return chainErrorResponse(error, 'Transfer claim')
  }
}
