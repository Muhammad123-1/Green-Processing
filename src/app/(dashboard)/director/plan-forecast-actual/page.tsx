import React from 'react'
import { redirect } from 'next/navigation'
import { getSession } from '@/app/actions/auth'
import PlanForecastActualAnalytics from '@/components/director/executive/PlanForecastActualAnalytics'

export const metadata = {
  title: 'Analitika | ERP Green Processing',
  description: 'Purchase price dynamics (and, outside the director menu, the daily plan)',
}

export default async function PlanForecastActualPage() {
  const session = await getSession()
  if (!session || !['DIRECTOR', 'ADMIN'].includes(session.role)) redirect('/')
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <PlanForecastActualAnalytics role={session.role} />
    </div>
  )
}
