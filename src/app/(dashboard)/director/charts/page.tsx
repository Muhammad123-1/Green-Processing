import { redirect } from 'next/navigation'
import { getSession } from '@/app/actions/auth'
import ProductCharts from '@/components/director/ProductCharts'

export const metadata = { title: 'Grafiklar | Green Processing' }

export default async function DirectorChartsPage() {
  const session = await getSession()
  if (!session || !['DIRECTOR', 'ADMIN'].includes(session.role)) redirect('/')
  return <ProductCharts />
}
