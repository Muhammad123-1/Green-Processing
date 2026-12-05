import { redirect } from 'next/navigation'

// Requisitions and stock signals now live on the Supply page.
export default function SupplyShortagesPage() {
  redirect('/supply?tab=requisitions')
}
