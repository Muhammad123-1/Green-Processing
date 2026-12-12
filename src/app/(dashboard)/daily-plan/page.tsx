import { redirect } from 'next/navigation'
import DailyPlanBoard from '@/components/production/DailyPlanBoard'
import PlanIssueBoard from '@/components/warehouse/PlanIssueBoard'
import { getSession } from '@/app/actions/auth'
import { canViewPlan } from '@/lib/dailyPlanService'

export const dynamic = 'force-dynamic'

export default async function DailyPlanPage() {
  const session = await getSession()
  if (!session || !canViewPlan(session.role)) redirect('/')
  return (
    <div className="p-0 sm:p-4 lg:p-6 w-full max-w-7xl mx-auto">
      {/* the storekeeper only hands the planned goods over */}
      {session.role === 'WAREHOUSE' ? <PlanIssueBoard /> : <DailyPlanBoard />}
    </div>
  )
}
