import { redirect } from 'next/navigation'
import { getSession } from '@/app/actions/auth'
import ProductOverview from '@/components/director/ProductOverview'

export const metadata = { title: "Umumiy ma'lumotlar | Green Processing" }

export default async function DirectorOverviewPage() {
  const session = await getSession()
  if (!session || !['DIRECTOR', 'ADMIN'].includes(session.role)) redirect('/')
  return <ProductOverview />
}
