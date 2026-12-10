import { redirect } from 'next/navigation'
import QualityActsContent from '@/components/quality-acts/QualityActsContent'
import { getSession } from '@/app/actions/auth'
import { QUALITY_ACT_ROLES } from '@/lib/qualityActs'

export const metadata = {
  title: 'Акты условной приёмки и забраковки | Green Processing ERP',
}

/** quality control, the warehouse and production sign the acts (the director sees them in the reports) */
export default async function QualityActsPage() {
  const session = await getSession()
  const role = String(session?.role || '').toUpperCase()
  if (role !== 'ADMIN' && !QUALITY_ACT_ROLES.includes(role)) redirect('/dashboard')
  return <QualityActsContent userRole={role} />
}
