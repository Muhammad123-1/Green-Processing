import { NextRequest, NextResponse } from 'next/server'
import { isCronRequest } from '@/lib/cronAuth'
import { loadChainSettings } from '@/lib/chainControlService'
import { runDueEscalations } from '@/lib/chainNotify'
import { serverErrorResponse } from '@/lib/apiErrorResponse'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Reminders and escalations of the confirmation chain; every 5 minutes from a scheduler (GET or POST). */
async function run(req: NextRequest) {
  if (!isCronRequest(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    return NextResponse.json(await runDueEscalations(await loadChainSettings()))
  } catch (e) {
    return serverErrorResponse(e, 'Chain escalations')
  }
}
export const GET = run
export const POST = run
