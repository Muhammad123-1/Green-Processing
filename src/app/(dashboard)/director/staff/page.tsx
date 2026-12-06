import { redirect } from 'next/navigation'
import StaffDirectory from '@/components/director/StaffDirectory'
import { getSession } from '@/app/actions/auth'
import { canViewStaffPay } from '@/lib/staffAccess'

export default async function StaffPage() {
  // phone / salary / pay day: HR and the director only (not the administrator)
  const session = await getSession()
  if (!session || !canViewStaffPay(session.role)) redirect('/')
  return (
    <div className="p-0 sm:p-4 lg:p-6 w-full max-w-7xl mx-auto">
      <StaffDirectory />
    </div>
  )
}
