import { prisma } from '@/lib/prisma'
import { supplierLookupKey } from '@/lib/inventoryEvidence'

/** "ECO-GROW MChJ", "eco grow" and "Eco-Grow" are the same supplier (deleted ones included). */
export async function findSupplierByName(name: string, exceptId?: number) {
  const key = supplierLookupKey(name)
  if (!key) return null
  const all = await prisma.supplier.findMany({ select: { id: true, name: true, isActive: true } })
  return all.find((s) => s.id !== exceptId && supplierLookupKey(s.name) === key) || null
}
