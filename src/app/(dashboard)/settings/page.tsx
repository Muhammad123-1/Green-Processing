import { Suspense } from 'react'
import { getSession } from '@/app/actions/auth'
import SettingsContent from '@/components/settings/SettingsContent'
import MySignatureCard from '@/components/settings/MySignatureCard'

export const metadata = {
  title: 'Sozlamalar | Green Processing',
}

export default async function SettingsPage() {
  const session = await getSession()
  // production and the warehouse head have no settings of their own: only their signature
  if (session?.role === 'PRODUCTION' || session?.role === 'WAREHOUSE_MANAGER') {
    return (
      <div className="max-w-4xl mx-auto pb-16">
        <MySignatureCard />
      </div>
    )
  }

  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-400">Yuklanmoqda...</div>}>
      <SettingsContent
        userRole={session?.role || 'OPERATOR'}
        userName={session?.name || 'Foydalanuvchi'}
      />
    </Suspense>
  )
}
