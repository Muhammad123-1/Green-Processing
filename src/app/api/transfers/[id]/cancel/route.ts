import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { actOnTransfer } from '@/lib/chainControlService'
import { chainErrorResponse, finishLater, parseId, requireSession, textInput, versionInput } from '@/lib/chainApi'

const schema = z.object({ reason: textInput, version: versionInput })

/** The issuer withdraws a waiting document (T5): soon after issuing, later only the director or admin. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { actor: me } = await requireSession()
    const id = parseId((await params).id)
    const input = schema.parse(await request.json().catch(() => ({})))
    const r = await actOnTransfer(id, 'cancel', input, me)
    finishLater(r)
    return NextResponse.json(r.value)
  } catch (error) {
    return chainErrorResponse(error, 'Transfer cancel')
  }
}
