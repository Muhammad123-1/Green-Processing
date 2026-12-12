import { redirect } from 'next/navigation'
import { getSession } from '@/app/actions/auth'
import { canViewControl, isManagement } from '@/lib/chainControl'
import ControlCentre from '@/components/chain/ControlCentre'

export const metadata = { title: 'Nazorat markazi | Green Processing' }

export default async function ControlPage() {
  const session = await getSession()
  if (!session || !canViewControl(session.role)) redirect('/')
  return <ControlCentre canManage={isManagement(session.role)} />
}
