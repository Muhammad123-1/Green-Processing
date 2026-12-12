import { NextResponse } from 'next/server'
import { loadMyTasks } from '@/lib/chainView'
import { chainErrorResponse, requireSession } from '@/lib/chainApi'

/** GET — what the signed-in person (or their role) still has to confirm */
export async function GET() {
  try {
    const { actor } = await requireSession()
    return NextResponse.json({ now: new Date().toISOString(), tasks: await loadMyTasks(actor) })
  } catch (error) {
    return chainErrorResponse(error, 'Chain tasks')
  }
}
