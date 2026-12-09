/**
 * Ties the production report's daily brak to the incoming batches by FIFO.
 *
 * The shop report only says "on this day X kg of tomatoes were used and Y kg of it became brak"; it does not
 * say which batch the tomatoes came from. Assuming the oldest delivered batch is used first, each day's raw
 * use is taken from the batches in arrival order, and every portion carries that day's brak share
 * (portion kg × day brak / day raw). This is a calculation, not a record: the UI labels it as FIFO.
 *
 * A batch is only used on or after its arrival day. Raw use with no batch left to take it from (stock that
 * came in before the first recorded arrival, or an arrival never entered) stays unallocated: it is never
 * spread over batches that were not there.
 */

export interface FifoLot {
  /** unique key of the delivery (batch numbers repeat every month) */
  key: string
  date: string
  batch: string | null
  supplier: string | null
  qty: number
}

export interface FifoDay {
  key: string
  date: string
  rawKg: number
  brakKg: number
}

export interface FifoPortion {
  lot: FifoLot
  kg: number
  brakKg: number
}

export interface FifoDayResult {
  portions: FifoPortion[]
  unallocatedKg: number
  unallocatedBrakKg: number
}

const r2 = (n: number) => Math.round(n * 100) / 100

/** lots and days in any order; lots of the same day keep their given order */
export function allocateBrakFifo(lots: FifoLot[], days: FifoDay[]): Map<string, FifoDayResult> {
  const queue = lots
    .map((lot, i) => ({ lot, i, left: lot.qty }))
    .filter((q) => q.lot.qty > 0)
    .sort((a, b) => a.lot.date.localeCompare(b.lot.date) || a.i - b.i)
  const out = new Map<string, FifoDayResult>()
  let head = 0
  for (const day of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    const portions: FifoPortion[] = []
    let need = day.rawKg > 0 ? day.rawKg : 0
    let brakLeft = day.brakKg > 0 ? day.brakKg : 0
    while (need > 1e-9 && head < queue.length && queue[head].lot.date <= day.date) {
      const q = queue[head]
      const kg = Math.min(q.left, need)
      q.left -= kg
      need -= kg
      if (q.left <= 1e-9) head++
      portions.push({ lot: q.lot, kg: r2(kg), brakKg: 0 })
    }
    // brak shares follow the kg shares; the rounding rest goes to the last share so the day's brak adds up
    const share = (kg: number) => (day.rawKg > 0 ? r2((day.brakKg * kg) / day.rawKg) : 0)
    for (const p of portions) {
      p.brakKg = share(p.kg)
      brakLeft = r2(brakLeft - p.brakKg)
    }
    const unallocatedKg = r2(need)
    if (unallocatedKg <= 0 && portions.length) {
      portions[portions.length - 1].brakKg = r2(portions[portions.length - 1].brakKg + brakLeft)
      brakLeft = 0
    }
    out.set(day.key, { portions, unallocatedKg, unallocatedBrakKg: unallocatedKg > 0 ? Math.max(0, brakLeft) : 0 })
  }
  return out
}
