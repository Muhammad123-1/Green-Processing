import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'

/** Written only by their own routes and never listed: provider tokens, the chain's rules, the request registry. */
const isInternal = (key: string) => ['CHAIN_CONTROL_V1', 'ESKIZ_TOKEN_V1', 'ERP_IDEMPOTENCY_KEYS_V1'].includes(key)
async function staffOnly() {
  const session = await getSession()
  return session && String(session.role).toUpperCase() !== 'SUPPLIER' ? null : NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}

export async function GET() {
  try {
    const denied = await staffOnly()
    if (denied) return denied
    const settings = await prisma.setting.findMany({ orderBy: { category: 'asc' } })
    return NextResponse.json(settings.filter((s) => !isInternal(s.key)))
  } catch {
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const denied = await staffOnly()
    if (denied) return denied
    const body = await request.json()
    const settings = Array.isArray(body) ? body : [body]

    if (settings.length === 0 || !settings[0]?.key) {
      return NextResponse.json({ error: 'Invalid data' }, { status: 400 })
    }
    if (settings.some((s) => isInternal(String(s?.key)))) return NextResponse.json({ error: "Bu sozlama o'z sahifasidan o'zgartiriladi" }, { status: 403 })

    await Promise.all(
      settings.map((s: { key: string; value: string; category?: string }) =>
        prisma.setting.upsert({
          where: { key: s.key },
          update: { value: String(s.value ?? '') },
          create: { key: s.key, value: String(s.value ?? ''), category: s.category || 'general' },
        })
      )
    )

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to save settings' }, { status: 500 })
  }
}
