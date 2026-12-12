import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { actOnTransfer } from '@/lib/chainControlService'
import { chainErrorResponse, finishLater, parseId, requireSession, qtyInput, versionInput } from '@/lib/chainApi'

const schema = z.object({ issuedQty: qtyInput, version: versionInput })

/** The warehouse confirms what it gave without a document (T7). */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { actor: me } = await requireSession()
    const id = parseId((await params).id)
    const input = schema.parse(await request.json().catch(() => ({})))
    const r = await actOnTransfer(id, 'confirmIssue', { qty: input.issuedQty, version: input.version }, me)
    finishLater(r)
    return NextResponse.json(r.value)
  } catch (error) {
    return chainErrorResponse(error, 'Transfer confirm-issue')
  }
}
