import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { canViewSupply } from '@/lib/supplyAuth'
import { getDigitalDocumentById } from '@/lib/digitalDocumentService'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized: QR orqali ochish uchun tizimga kiring' }, { status: 401 })
    if (!canViewSupply(session.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { id } = await params
    const doc = await getDigitalDocumentById(decodeURIComponent(id))
    if (!doc) return NextResponse.json({ error: 'Hujjat topilmadi' }, { status: 404 })

    return NextResponse.json({ doc })
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Hujjatni ochishda xatolik' }, { status: 500 })
  }
}
