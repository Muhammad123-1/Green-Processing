import SupplierDebtsTable from '@/components/accounting/SupplierDebtsTable'
import SupplierDebtsHeader from '@/components/accounting/SupplierDebtsHeader'

export const metadata = {
  title: "Ta'minotchi qarzdorligi | Green Processing",
}

export default function SupplierDebtsPage() {
  return (
    <div className="space-y-5">
      <SupplierDebtsHeader />
      <SupplierDebtsTable isProcurementView initialStatusFilter="UNPAID" />
    </div>
  )
}
