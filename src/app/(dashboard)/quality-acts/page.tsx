import QualityActsContent from '@/components/quality-acts/QualityActsContent'
import { getSession } from '@/app/actions/auth'

export const metadata = {
  title: 'Акты условной приёмки и забраковки | Green Processing ERP',
}

export default async function QualityActsPage() {
  const session = await getSession()
  return <QualityActsContent userRole={session?.role || ''} />
}
