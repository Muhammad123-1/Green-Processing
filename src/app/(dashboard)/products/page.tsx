import { getSession } from '@/app/actions/auth'
import ProductsContent from '@/components/products/ProductsContent'
import ProductNamesList from '@/components/products/ProductNamesList'
import WarehouseProducts from '@/components/products/WarehouseProducts'

export default async function ProductsPage() {
  const session = await getSession()
  // Supply only needs to know what the plant buys: names, nothing else
  if (session?.role === 'SUPPLY') return <ProductNamesList />
  // the warehouse adds products, but their parameters are fixed afterwards
  if (session?.role === 'WAREHOUSE' || session?.role === 'WAREHOUSE_MANAGER') return <WarehouseProducts />
  return <ProductsContent canEdit={session?.role === 'ADMIN'} />
}
