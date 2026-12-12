import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { resolveCase } from '@/lib/chainControlService'
import { chainErrorResponse, finishLater, parseId, requireSession, textInput } from '@/lib/chainApi'

const schema = z.object({ 
  resolution: z.enum(['ISSUER_ERROR', 'RECEIVER_ERROR', 'LOSS', 'RETURNED'], { errorMap: () => ({ message: 'Qarorni tanlang' }) }),
  lossType: z.enum(['NATURAL', 'RESPONSIBLE', 'UNKNOWN']).nullish(),
  responsibleUserId: z.number().int().positive().nullish(),
  note: textInput,
 })

/** The director's decision. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { actor } = await requireSession()
    const id = parseId((await params).id)
    const input = schema.parse(await request.json().catch(() => ({})))
    const r = await resolveCase(id, input, actor)
    finishLater(r)
    return NextResponse.json(r.value)
  } catch (error) {
    return chainErrorResponse(error, 'Chain case resolve')
  }
}
