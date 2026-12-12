import { NextRequest, NextResponse } from 'next/server'
import { canViewControl } from '@/lib/chainControl'
import { ChainError } from '@/lib/chainControlService'
import { chainErrorResponse, requireSession } from '@/lib/chainApi'
import { loadControl, loadControlSummary } from '@/lib/chainView'
import { tashkentDate } from '@/lib/reportPeriod'

const isYmd = (s: string | null): s is string => /^\d{4}-\d{2}-\d{2}$/.test(s || '')

/** GET ?date= — the director's control centre; ?summary=1 — only the two counts for the home page */
export async function GET(request: NextRequest) {
  try {
    const { actor } = await requireSession()
    if (!canViewControl(actor.role)) throw new ChainError("Ruxsat yo'q", 403)
    const sp = request.nextUrl.searchParams
    if (sp.get('summary')) return NextResponse.json(await loadControlSummary())
    const date = sp.get('date')
    return NextResponse.json(await loadControl(isYmd(date) ? date : tashkentDate(), actor))
  } catch (error) {
    return chainErrorResponse(error, 'Chain control')
  }
}
