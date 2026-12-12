import { Suspense } from 'react'
import { getSession } from '@/app/actions/auth'
import SettingsContent from '@/components/settings/SettingsContent'
import MySignatureCard from '@/components/settings/MySignatureCard'
import MyPinCard from '@/components/settings/MyPinCard'
import ChainSettingsPanel from '@/components/chain/ChainSettingsPanel'
import { isManagement } from '@/lib/chainControl'

export const metadata = {
  title: 'Sozlamalar | Green Processing',
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await getSession()
  if ((await searchParams).tab === 'chain' && isManagement(session?.role)) return <ChainSettingsPanel />
  // production and the warehouse head have no settings of their own: only their signature and PIN
  if (session?.role === 'PRODUCTION' || session?.role === 'WAREHOUSE_MANAGER') {
    return (
      <div className="max-w-4xl mx-auto space-y-6 pb-16">
        <MySignatureCard />
        {session.role === 'PRODUCTION' && <MyPinCard />}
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
