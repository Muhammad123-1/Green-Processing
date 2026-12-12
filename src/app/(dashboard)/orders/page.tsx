import OrdersContent from '@/components/orders/OrdersContent'
import { getSession } from '@/app/actions/auth'
import { canManagePurchaseOrders } from '@/lib/supplyAuth'
import { canReceiveGoods } from '@/lib/goodsReceipt'

export default async function OrdersPage() {
  const session = await getSession()
  return (
    <div className="p-0 sm:p-2">
      <div className="max-w-7xl mx-auto">
        {/* Supply enters priced purchase orders; the warehouse sends requisitions to Supply; the Zavsklad accepts */}
        <OrdersContent canOrder={canManagePurchaseOrders(session?.role)} canReceive={canReceiveGoods(session?.role)} />
      </div>
    </div>
  )
}
