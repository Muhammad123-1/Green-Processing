import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { qcReviewCase } from '@/lib/chainControlService'
import { chainErrorResponse, parseId, requireSession, textInput } from '@/lib/chainApi'

const schema = z.object({ note: textInput })

/** Quality control's conclusion on goods refused for quality. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { actor } = await requireSession()
    const id = parseId((await params).id)
    const input = schema.parse(await request.json().catch(() => ({})))
    return NextResponse.json(await qcReviewCase(id, input.note, actor))
  } catch (error) {
    return chainErrorResponse(error, 'Chain case qc-review')
  }
}
