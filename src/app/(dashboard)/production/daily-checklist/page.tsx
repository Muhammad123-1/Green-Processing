import { getSession } from '@/app/actions/auth'
import DailyChecklistContent from '@/components/inspector/DailyChecklistContent'
import { redirect } from 'next/navigation'

export const metadata = {
  title: 'Kunlik checklist | Green Processing ERP',
  description: 'Smena yakuni nazorati',
}

export default async function ProductionDailyChecklistPage() {
  const session = await getSession()
  if (!session) {
    redirect('/login')
  }

  return <DailyChecklistContent />
}
