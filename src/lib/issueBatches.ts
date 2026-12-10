/**
 * Which deliveries an issue of a product was taken from, by FIFO.
 *
 * The shop's issues (to the workshop and to the kitchen) are recorded without a batch. Assuming the oldest
 * delivery is used first, every issue of the product, in date order, takes its kg from the accepted
 * arrivals in arrival order (lib/brakFifo, the same rule the brak by batch uses). This is a calculation,
 * not a record: the UI labels it as FIFO. Kg no delivery covers (stock from before the records, or an
 * arrival never entered) stays unallocated.
 */
import { acceptedArrival, inventoryMeta, realNumber } from './inventoryReport'
import { allocateBrakFifo, type FifoLot } from './brakFifo'

export interface IssueBatch {
  batch: string | null
  supplier: string | null
  /** arrival day of the delivery */
  arrivalDate: string
  kg: number
}

export interface IssueAllocation {
  /** oldest delivery first; the last one is the newest */
  batches: IssueBatch[]
  unallocatedKg: number
}

interface MoveLike {
  id: string
  date: string
  productId: string
  type: string
  quantity: number
}

/** allocations of every issue (OUT and KITCHEN movement) of the product up to `cap`, keyed by movement id */
export function issueBatchesOf(canonicalId: string, arrivals: any[], movements: MoveLike[], cap: string): Map<string, IssueAllocation> {
  const lots: FifoLot[] = []
  for (const a of arrivals) {
    if (!a.date || a.date > cap || !acceptedArrival(a)) continue
    const qty = realNumber(a.quantity) || 0
    if (qty <= 0 || inventoryMeta(String(a.nomenclature || '')).canonicalId !== canonicalId) continue
    lots.push({ key: `arrival:${a.id}`, date: String(a.date), batch: a.batch ? String(a.batch).trim() : null, supplier: a.supplier || null, qty })
  }
  const issues = movements
    .filter((m) => m.productId === canonicalId && (m.type === 'OUT' || m.type === 'KITCHEN') && m.date <= cap && m.quantity > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .map((m) => ({ key: m.id, date: m.date, rawKg: m.quantity, brakKg: 0 }))
  const out = new Map<string, IssueAllocation>()
  for (const [key, r] of allocateBrakFifo(lots, issues)) {
    out.set(key, {
      batches: r.portions.map((p) => ({ batch: p.lot.batch, supplier: p.lot.supplier, arrivalDate: p.lot.date, kg: p.kg })),
      unallocatedKg: r.unallocatedKg,
    })
  }
  return out
}

/** several allocations (the issues of one day) as one: a delivery used twice is listed once */
export function mergeAllocations(list: IssueAllocation[]): IssueAllocation {
  const batches: IssueBatch[] = []
  let unallocatedKg = 0
  for (const a of list) {
    unallocatedKg += a.unallocatedKg
    for (const b of a.batches) {
      const same = batches.find((x) => x.batch === b.batch && x.supplier === b.supplier && x.arrivalDate === b.arrivalDate)
      if (same) same.kg = Math.round((same.kg + b.kg) * 100) / 100
      else batches.push({ ...b })
    }
  }
  batches.sort((a, b) => a.arrivalDate.localeCompare(b.arrivalDate))
  return { batches, unallocatedKg: Math.round(unallocatedKg * 100) / 100 }
}
