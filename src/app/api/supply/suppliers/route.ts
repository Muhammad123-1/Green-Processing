import { NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { prisma } from '@/lib/prisma'
import { canViewSupply } from '@/lib/supplyAuth'

export const dynamic = 'force-dynamic'

/**
 * READ-ONLY supplier directory for PR/PO forms. Unlike the analytics supplier cards it does not
 * depend on the selected date range, so forms always have the real supplier list.
 */
export async function GET() {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canViewSupply(session.role)) return NextResponse.json({ error: 'Ruxsat yo‘q (RBAC)' }, { status: 403 })

    const items = await prisma.supplier.findMany({
      where: { isActive: true },
      select: { id: true, name: true, shortName: true, phone: true, category: true },
      orderBy: { name: 'asc' },
    })
    return NextResponse.json({ items })
  } catch (error) {
    console.error('Supply suppliers GET error:', error)
    return NextResponse.json({ error: 'Ta’minotchilarni yuklashda xatolik' }, { status: 500 })
  }
}
