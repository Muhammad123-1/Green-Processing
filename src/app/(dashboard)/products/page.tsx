import { getSession } from '@/app/actions/auth'
import ProductsContent from '@/components/products/ProductsContent'
import ProductNamesList from '@/components/products/ProductNamesList'

export default async function ProductsPage() {
  const session = await getSession()
  // Supply only needs to know what the plant buys: names, nothing else
  return session?.role === 'SUPPLY' ? <ProductNamesList /> : <ProductsContent />
}
