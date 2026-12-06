import { redirect } from 'next/navigation'
import ReceivingWorkflow from '@/components/receiving/ReceivingWorkflow'
import { getSession } from '@/app/actions/auth'
import { canReceiveGoods, canResolveReceipts, canViewReceipts } from '@/lib/goodsReceipt'

export default async function ReceivingPage() {
  const session = await getSession()
  if (!session || !canViewReceipts(session.role)) redirect('/')
  // the warehouse starts at its tasks, Supply at the differences, management and accounting at the nakladnoys
  const initialTab = canReceiveGoods(session.role) ? 'tasks' : canResolveReceipts(session.role) && session.role === 'SUPPLY' ? 'discrepancies' : 'receipts'
  return (
    <div className="p-0 sm:p-4 lg:p-6 w-full max-w-7xl mx-auto">
      <ReceivingWorkflow initialTab={initialTab} />
    </div>
  )
}
