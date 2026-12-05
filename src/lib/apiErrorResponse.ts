import { NextResponse } from 'next/server'

/**
 * The 500 answer of an API route. The full error goes to the server log. The browser gets a message a
 * user can act on: a database outage is reported as such (503), a Prisma/engine error never shows its
 * raw text (it carries the database host and query details), and a message the route threw on purpose
 * (a plain Error) is passed through.
 */
export function isDatabaseUnreachable(error: unknown): boolean {
  const e = error as { name?: string; code?: string; errorCode?: string; message?: string } | null
  if (!e) return false
  if (e.name === 'PrismaClientInitializationError') return true
  if (['P1001', 'P1002', 'P1008', 'P1017', 'P2024'].includes(String(e.code ?? e.errorCode ?? ''))) return true
  return /can't reach database server|connection (reset|refused|terminated)|timed out fetching a new connection/i.test(String(e.message ?? ''))
}

function isInternalError(error: unknown): boolean {
  const e = error as { name?: string; message?: string } | null
  if (!e) return true
  if (String(e.name ?? '').startsWith('PrismaClient')) return true
  return /prisma|invocation|ECONN|ETIMEDOUT|ENOTFOUND|TypeError|is not a function|Cannot read prop/i.test(String(e.message ?? ''))
}

export function serverErrorResponse(error: unknown, context: string, fallbackMessage = 'Server xatoligi. Iltimos, qayta urinib ko‘ring.') {
  console.error(`${context}:`, error)
  if (isDatabaseUnreachable(error)) {
    return NextResponse.json(
      { error: 'Ma’lumotlar bazasiga ulanib bo‘lmadi. Bir necha soniyadan so‘ng qayta urinib ko‘ring.', code: 'DB_UNAVAILABLE' },
      { status: 503 },
    )
  }
  const message = (error as { message?: string } | null)?.message
  const safe = error instanceof Error && error.constructor === Error && message && !isInternalError(error) ? message : fallbackMessage
  return NextResponse.json({ error: safe }, { status: 500 })
}
