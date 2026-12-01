import { NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { runReadOnlyIntegrityAudit } from '@/lib/dataIntegrityService'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const role = String(session.role || '').toUpperCase().trim()
    if (!['ADMIN', 'DIRECTOR'].includes(role)) {
      return NextResponse.json({ error: 'Data Integrity nazorati faqat Admin yoki Direktor uchun (RBAC)' }, { status: 403 })
    }

    const audit = await runReadOnlyIntegrityAudit()
    return NextResponse.json(audit)
  } catch (error: any) {
    console.error('Reconciliation integrity GET error:', error)
    return NextResponse.json({ error: error?.message || 'Data Integrity tekshiruvida xatolik' }, { status: 500 })
  }
}
