import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { explainCase } from '@/lib/chainControlService'
import { chainErrorResponse, parseId, requireSession, textInput } from '@/lib/chainApi'

const schema = z.object({ text: textInput, returned: z.boolean().optional() })

/** The issuer explains the difference. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { actor } = await requireSession()
    const id = parseId((await params).id)
    const input = schema.parse(await request.json().catch(() => ({})))
    return NextResponse.json(await explainCase(id, input, actor))
  } catch (error) {
    return chainErrorResponse(error, 'Chain case explain')
  }
}
