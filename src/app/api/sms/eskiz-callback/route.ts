import { timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

/**
 * Delivery report of the SMS provider. The field and status names follow common Eskiz examples and have to be
 * checked with a real report: an unknown status changes nothing.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.SMS_CALLBACK_SECRET || ''
  const given = req.nextUrl.searchParams.get('secret') || ''
  if (secret.length < 16 || !same(encodeURIComponent(given), encodeURIComponent(secret))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const raw = await req.text()
  let body: Record<string, unknown> = {}
  try {
    body = JSON.parse(raw)
  } catch {
    body = Object.fromEntries(new URLSearchParams(raw))
  }
  const id = body.request_id ?? body.message_id ?? body.id
  const status = String(body.status ?? '').toUpperCase()
  if (id == null) return NextResponse.json({ ok: true })
  const where = { providerMessageId: String(id), provider: 'eskiz' }
  if (/^DELIV/.test(status)) await prisma.notificationDispatch.updateMany({ where, data: { status: 'DELIVERED', deliveredAt: new Date() } })
  else if (/^(UNDELIV|EXPIRED|REJECT|FAILED|DELETED)/.test(status)) {
    // reported after it was sent: not retried, the SMS has already been paid for
    await prisma.notificationDispatch.updateMany({ where: { ...where, status: 'SENT' }, data: { status: 'FAILED', attempts: 3, error: `Eskiz: ${status}`.slice(0, 100) } })
  }
  return NextResponse.json({ ok: true })
}
