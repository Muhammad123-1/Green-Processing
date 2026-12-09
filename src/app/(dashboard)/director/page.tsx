import { redirect } from 'next/navigation'
import { getSession } from '@/app/actions/auth'
import DirectorProductMatrix from '@/components/director/DirectorProductMatrix'

// Director panel: the main products as a matrix; a product opens its window (today / week / month /
// year / years). The factory figures per product are on «Umumiy ma'lumotlar» (/director/overview).
export default async function DirectorPage() {
  const session = await getSession()
  if (!session || !['DIRECTOR', 'ADMIN'].includes(session.role)) redirect('/')
  return <DirectorProductMatrix />
}
