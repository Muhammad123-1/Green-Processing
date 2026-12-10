import { loadInventoryReport, loadRawInventorySource } from './inventoryReportService'
import { prisma } from './prisma'
import { inventoryMeta } from './inventoryReport'
import { issueBatchesOf, mergeAllocations, type IssueAllocation, type IssueBatch } from './issueBatches'
import { resolveReportPeriod, shiftDate } from './reportPeriod'
import { dailyGroupTotalsOf } from './defectAnalyticsService'
import { PACKAGING_DEFECTS, packagingDefectsOf } from './shopReport'
import { actualDayReport } from './inventoryReport'
import { brakPercentOf, FINISHED_GROUPS, type FinishedFigure, type PeriodFigures } from './productPeriod'

/**
 * Director's product window: figures of one product for each range.
 *   GET ?list=1                       → the products page's products: «Asosiy» (MAIN) and «Ikkilamchi» (SECONDARY),
 *                                        one per inventory product, in the unit the figures are counted in
 *   GET ?canonicalId=…&ranges=a_b,c_d → per range: stock at the start, receipts, issued to the shop and the
 *                                        kitchen, produced, brak (kg and % of the raw weight it was measured
 *                                        on) and stock at the end, read from the daily reports.
 *
 * Produced and brak are those of the finished products made of the raw material (FINISHED_GROUPS): the
 * output of every production day, and brak = raw used − finished made on the days both are recorded,
 * exactly as the production report's «% Брака». A range before the product was first received or issued
 * is unknown, not 0.
 *
 * Stock at a date: the daily report's balance where it has one. Elsewhere it is carried from the nearest
 * recorded point through the real receipts and issues of the product:
 *   - the first daily report that records the product (the reports start in July 2026), worked back;
 *   - for boxes and chlorine, the stock written on a daily report («consumables»), worked back and forward;
 *   - when working back goes below zero (the history has a gap) and the product was first received after
 *     the records began, it had nothing before that receipt: 0, carried forward up to the recorded point.
 * A receipt recorded without a quantity is unknown, not 0: the receipts of its period and any stock carried
 * across it stay unknown; so do negative results and anything before the first recorded day.
 * Boxes are counted out by the finished output's box count (the production report's «Коробки»), which the
 * daily reports since July 2026 do not repeat as an issue.
 */
type Report = Awaited<ReturnType<typeof loadInventoryReport>>
type Raw = Awaited<ReturnType<typeof loadRawInventorySource>>

const BOX_ID = 'pkg_box_corrugated'
const CONSUMABLE_FIELDS: Record<string, string> = { box: BOX_ID, chlorine: 'chem_sodium_hypochlorite' }
const round2 = (n: number) => Math.round(n * 100) / 100

interface Move { date: string; type: 'IN' | 'OUT' | 'KITCHEN'; quantity: number }

function productLedger(all: Report, raw: Raw, canonicalId: string, firstDataDate: string | null, counts: { date: string; quantity: number }[] = []) {
  const moves: Move[] = all.movements.filter((m) => m.productId === canonicalId).map((m) => ({ date: m.date, type: m.type as Move['type'], quantity: m.quantity }))
  if (canonicalId === BOX_ID) {
    const outDays = new Set(moves.filter((m) => m.type === 'OUT').map((m) => m.date))
    const boxes = new Map<string, number>()
    for (const o of all.outputs) if (o.boxes && o.boxes > 0 && !outDays.has(o.date)) boxes.set(o.date, (boxes.get(o.date) || 0) + o.boxes)
    for (const [date, quantity] of boxes) moves.push({ date, type: 'OUT', quantity })
  }
  const unknownIn = raw.arrivals
    .filter((a: any) => (a.quantity === 0 || a.quantity === null) && inventoryMeta(String(a.nomenclature || '')).canonicalId === canonicalId)
    .map((a: any) => String(a.date))
    .sort()
  const firstMove = [...moves.map((m) => m.date), ...unknownIn].sort()[0] ?? null
  const startedLate = Boolean(firstMove && firstDataDate && firstMove > firstDataDate)

  // the recorded point: { date, value } = stock at the start of date
  let anchor: { date: string; value: number } | null = null
  const rec = all.reconciliation.filter((r) => r.productId === canonicalId && r.opening !== null).sort((x, y) => x.date.localeCompare(y.date))[0]
  if (rec) anchor = { date: rec.date, value: rec.opening! }
  else {
    const field = Object.entries(CONSUMABLE_FIELDS).find(([, id]) => id === canonicalId)?.[0]
    const exp = field ? [...raw.expenses].reverse().find((e: any) => e.balances?.consumables?.[field] !== undefined) : null
    const v = exp ? Number((exp as any).balances.consumables[field!]) : NaN
    if (exp && Number.isFinite(v)) anchor = { date: shiftDate(exp.date, 1), value: v }
  }

  const net = (from: string, to: string) => moves.reduce((n, m) => (m.date >= from && m.date < to ? n + (m.type === 'IN' ? m.quantity : -m.quantity) : n), 0)
  const unknownBetween = (from: string, to: string) => unknownIn.some((d) => d >= from && d < to)
  const ok = (v: number) => (v < -0.005 ? null : Math.max(0, round2(v)))
  // working back from the recorded point stays at or above zero on every day since the first movement
  const backOk = Boolean(
    anchor && firstMove &&
      [...new Set([firstMove, ...moves.map((m) => m.date)])]
        .filter((d) => d >= firstMove && d < anchor!.date && !unknownBetween(d, anchor!.date))
        .every((d) => anchor!.value - net(d, anchor!.date) >= -0.005),
  )
  const forward = startedLate && !backOk
  // issues first written more than a month after the first receipt (gloves, hygiene: entered since
  // 2026-12-10): what was used before is unknown, so without a recorded count the stock is unknown too
  const firstIn = [...moves.filter((m) => m.type === 'IN').map((m) => m.date), ...unknownIn].sort()[0]
  const firstOut = moves.filter((m) => m.type !== 'IN').map((m) => m.date).sort()[0]
  const lateIssues = Boolean(firstIn && firstOut && (Date.parse(firstOut) - Date.parse(firstIn)) / 864e5 > 31)
  // warehouse counts (end of their day): the stock from the latest count before a date, carried through
  // the receipts and issues after it
  const sortedCounts = [...counts].sort((a, b) => a.date.localeCompare(b.date))
  const countBefore = (date: string) => [...sortedCounts].reverse().find((c) => shiftDate(c.date, 1) <= date) || null
  return {
    firstMove,
    /** an issue (to the shop or the kitchen) was ever recorded: without one, nothing is known of the use */
    issuesRecorded: moves.some((m) => m.type !== 'IN'),
    counted: sortedCounts.length > 0,
    /**
     * The day from which the product's use is written, when that was not from its first receipt (issues
     * started late, or only counted): before it the issues are unknown. null: written all along.
     */
    trackedFrom: ((): string | null => {
      const hasIssues = moves.some((m) => m.type !== 'IN')
      if (hasIssues && !lateIssues) return null
      const starts = [hasIssues ? firstOut : null, sortedCounts.length ? shiftDate(sortedCounts[0].date, 1) : null].filter(Boolean) as string[]
      return starts.sort()[0] ?? '9999-12-31'
    })(),
    /** stock at the start of `date` from the ledger, or null */
    at(date: string): number | null {
      const c = countBefore(date)
      if (c) {
        const start = shiftDate(c.date, 1)
        return unknownBetween(start, date) ? null : ok(c.quantity + net(start, date))
      }
      if (!firstDataDate || date < firstDataDate || !firstMove) return null
      // before the first count of a product whose earlier use is unknown: unknown
      if (lateIssues && (sortedCounts.length || !anchor)) return null
      if (!moves.some((m) => m.type !== 'IN') && sortedCounts.length) return null
      if (forward && date <= firstMove) return 0
      if (forward && (!anchor || date < anchor.date)) return unknownBetween(firstMove, date) ? null : ok(net(firstMove, date))
      if (!anchor) return null
      if (date <= anchor.date) return unknownBetween(date, anchor.date) ? null : ok(anchor.value - net(date, anchor.date))
      return unknownBetween(anchor.date, date) ? null : ok(anchor.value + net(anchor.date, date))
    },
    sum(from: string, to: string, type: Move['type']) {
      return round2(moves.reduce((n, m) => (m.type === type && m.date >= from && m.date <= to ? n + m.quantity : n), 0))
    },
    unknownInflow: (from: string, to: string) => unknownIn.some((d) => d >= from && d <= to),
    unknownInflowDates: (from: string, to: string) => unknownIn.filter((d) => d >= from && d <= to),
  }
}

export async function productPeriodRows(canonicalId: string, ranges: string[][], today: string): Promise<PeriodFigures[]> {
  const raw = await loadRawInventorySource()
  const firstDataDate = ([raw.arrivals[0]?.date, raw.expenses[0]?.date].filter(Boolean).sort()[0] as string | undefined) ?? null
  const all = await loadInventoryReport(resolveReportPeriod({ period: 'all' }))
  const counts = await prisma.stockCount.findMany({ where: { canonicalId }, select: { date: true, quantity: true } })
  const ledger = productLedger(all, raw, canonicalId, firstDataDate, counts)
  const firstMove = ledger.firstMove
  const groups = FINISHED_GROUPS.filter((g) => g.raw.some((name) => inventoryMeta(name).canonicalId === canonicalId))
  const groupIds = new Set(groups.map((g) => g.id))
  const shared = new Set(groups.filter((g) => g.raw.length > 1).map((g) => g.id))
  const blank = (from: string, to: string, future?: boolean): PeriodFigures => ({ label: from, from, to, startStock: null, inflow: null, outflow: null, kitchen: null, produced: null, brakRawKg: null, brakKg: null, brakPercent: null, endStock: null, ...(future ? { future: true } : {}) })
  const stockAt = (date: string, recorded: number | null | undefined) => recorded ?? ledger.at(date)
  const rows: PeriodFigures[] = []
  for (const [from, to] of ranges) {
    if (from > today) {
      rows.push(blank(from, to, true))
      continue
    }
    if (!firstMove || to < firstMove) {
      rows.push(blank(from, to))
      continue
    }
    // receipts only (gloves, hygiene, …): how much was used is not written anywhere, so neither are the
    // issues nor the stock; never a made-up 0 or a stock that only grows
    // a count makes it tracked from that day: the stock is the count, then receipts − issues written since
    const noIssues = !ledger.issuesRecorded && !ledger.counted
    const report = await loadInventoryReport(resolveReportPeriod({ from, to }))
    const item: any = report.items.find((i: any) => i.canonicalId === canonicalId)

    // finished products of the production days in the range, as the production report reads them
    const fin = new Map<string, FinishedFigure>()
    const cap = to > today ? today : to
    for (const exp of raw.expenses) {
      if (exp.date < from || exp.date > cap) continue
      for (const t of dailyGroupTotalsOf(exp)) {
        if (!groupIds.has(t.id)) continue
        const f = fin.get(t.id) ?? { id: t.id, outputKg: 0, brakRawKg: 0, brakKg: 0, brakPercent: null, shared: shared.has(t.id) }
        f.outputKg += t.outputKg
        if (t.rawKg > 0 && t.outputKg > 0 && t.outputKg < t.rawKg) {
          f.brakRawKg += t.rawKg
          f.brakKg += t.rawKg - t.outputKg
        }
        fin.set(t.id, f)
      }
    }
    const r2 = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100)
    const finished = groups.flatMap((g) => {
      const f = fin.get(g.id)
      if (!f) return []
      return [{ ...f, outputKg: r2(f.outputKg)!, brakRawKg: r2(f.brakRawKg)!, brakKg: r2(f.brakKg)!, brakPercent: brakPercentOf(f.brakKg, f.brakRawKg) }]
    })
    const produced = finished.some((f) => f.outputKg > 0) ? finished.reduce((n, f) => n + f.outputKg, 0) : null
    const brakRawKg = finished.some((f) => f.brakRawKg > 0) ? finished.reduce((n, f) => n + f.brakRawKg, 0) : null
    const brakKg = brakRawKg === null ? null : finished.reduce((n, f) => n + f.brakKg, 0)
    // nothing is known before the records begin: a range that starts earlier opens on their first day
    const openDate = firstDataDate && from < firstDataDate ? firstDataDate : from
    const startStock = openDate === from ? stockAt(from, item?.startStock ?? item?.expectedOpening) : ledger.at(openDate)
    const cap2 = to > today ? today : to
    // the report marks a product's receipts/issues unknown when a source row is invalid: keep that
    const flagged = (v: number | null | undefined) => Boolean(item) && (v === null || v === undefined)
    const inflow = ledger.unknownInflow(from, cap2) || flagged(item?.inflow) ? null : ledger.sum(from, cap2, 'IN')
    // a range that begins before the product's use was written: its issues are not known
    const untracked = noIssues || (ledger.trackedFrom !== null && from < ledger.trackedFrom)
    const outflow = untracked || flagged(item?.outflow) ? null : ledger.sum(from, cap2, 'OUT')
    const kitchen = untracked || flagged(item?.kitchenTransfer) ? null : ledger.sum(from, cap2, 'KITCHEN')
    const unknownDates = ledger.unknownInflowDates(from, cap2)
    // packaging: the defective ones written on the day's issues (boxes, bags by type), as a share of those issued
    let boxBrak: number | null = null
    if (PACKAGING_DEFECTS.some((f) => f.canonicalId === canonicalId)) {
      for (const exp of raw.expenses as any[]) {
        if (exp.date < from || exp.date > cap2) continue
        const q = packagingDefectsOf([exp.materials, actualDayReport(exp)?.balances?.expense ?? exp.balances?.expense]).get(canonicalId)
        if (q) boxBrak = (boxBrak || 0) + q
      }
    }
    rows.push({
      label: from,
      from,
      to,
      startStock: noIssues ? null : startStock,
      ...(openDate !== from && !noIssues ? { startStockDate: openDate } : {}),
      inflow,
      outflow,
      kitchen,
      // not made into a finished product at all (packaging, hygiene, …): nothing to show; nothing issued: nothing made
      produced: groups.length === 0 ? null : produced === null && outflow === 0 ? 0 : r2(produced),
      ...(boxBrak !== null
        ? { brakRawKg: outflow, brakKg: r2(boxBrak), brakPercent: outflow ? brakPercentOf(boxBrak, outflow) : null }
        : { brakRawKg: r2(brakRawKg), brakKg: r2(brakKg), brakPercent: brakPercentOf(brakKg, brakRawKg) }),
      endStock: noIssues ? null : stockAt(shiftDate(cap2, 1), item?.endStock ?? item?.expectedClosing),
      finished,
      ...(noIssues ? { issuesNotRecorded: true } : {}),
      ...(unknownDates.length ? { inflowUnknownDates: unknownDates } : {}),
    })
  }
  return rows
}

export type ProductionDayBatch = IssueBatch

export interface ProductionDayGroup {
  /** FINISHED_GROUPS id */
  id: string
  /** raw used for the finished product that day (all its raw materials when shared) */
  rawKg: number | null
  outputKg: number | null
  /** only when both are recorded and the output is below the raw, as in the period figures */
  brakKg: number | null
  brakPercent: number | null
  shared: boolean
}

export interface ProductionDay {
  date: string
  /** this product issued to the shop that day */
  issued: number | null
  /** the deliveries the issue was taken from, oldest first (a FIFO calculation, not a record) */
  batches: ProductionDayBatch[]
  /** issued kg no recorded delivery covers (stock from before the records) */
  unallocatedKg: number
  groups: ProductionDayGroup[]
}

/**
 * The production days of one product in [from, to], newest first: what was issued to the shop, which
 * deliveries it came from (FIFO over the accepted arrivals, as the brak by batch), and the finished
 * products made of it with their brak, read exactly as the period figures read them.
 */
export async function productProductionDays(canonicalId: string, from: string, to: string, today: string): Promise<ProductionDay[]> {
  const raw = await loadRawInventorySource()
  const all = await loadInventoryReport(resolveReportPeriod({ period: 'all' }))
  const cap = to > today ? today : to
  if (from > cap) return []
  const groups = FINISHED_GROUPS.filter((g) => g.raw.some((name) => inventoryMeta(name).canonicalId === canonicalId))
  const groupIds = new Set(groups.map((g) => g.id))
  const shared = new Set(groups.filter((g) => g.raw.length > 1).map((g) => g.id))

  // the shop's issues of the day; the deliveries they came from by FIFO over the whole history (the
  // kitchen's issues take their share of the queue too)
  const issuedByDay = new Map<string, number>()
  const outIdsByDay = new Map<string, string[]>()
  for (const m of all.movements) {
    if (m.productId !== canonicalId || m.type !== 'OUT' || m.date > cap) continue
    issuedByDay.set(m.date, (issuedByDay.get(m.date) || 0) + m.quantity)
    outIdsByDay.set(m.date, [...(outIdsByDay.get(m.date) || []), m.id])
  }
  const fifo = issueBatchesOf(canonicalId, raw.arrivals as any[], all.movements, cap)

  const days = new Map<string, ProductionDay>()
  const dayOf = (date: string) => {
    let d = days.get(date)
    if (!d) {
      const issued = issuedByDay.get(date)
      const f = mergeAllocations((outIdsByDay.get(date) || []).map((id) => fifo.get(id)).filter((x): x is IssueAllocation => Boolean(x)))
      d = {
        date,
        issued: issued === undefined ? null : round2(issued),
        batches: f.batches,
        unallocatedKg: f.unallocatedKg,
        groups: [],
      }
      days.set(date, d)
    }
    return d
  }
  for (const date of issuedByDay.keys()) if (date >= from) dayOf(date)
  for (const exp of raw.expenses) {
    if (exp.date < from || exp.date > cap) continue
    for (const t of dailyGroupTotalsOf(exp)) {
      if (!groupIds.has(t.id)) continue
      const d = dayOf(exp.date)
      let g = d.groups.find((x) => x.id === t.id)
      if (!g) {
        g = { id: t.id, rawKg: null, outputKg: null, brakKg: null, brakPercent: null, shared: shared.has(t.id) }
        d.groups.push(g)
      }
      if (t.rawKg > 0) g.rawKg = round2((g.rawKg || 0) + t.rawKg)
      if (t.outputKg > 0) g.outputKg = round2((g.outputKg || 0) + t.outputKg)
    }
  }
  const order = new Map(groups.map((g, i) => [g.id, i]))
  for (const d of days.values()) {
    d.groups.sort((a, b) => order.get(a.id)! - order.get(b.id)!)
    for (const g of d.groups) {
      if (g.rawKg && g.outputKg && g.outputKg < g.rawKg) {
        g.brakKg = round2(g.rawKg - g.outputKg)
        g.brakPercent = brakPercentOf(g.brakKg, g.rawKg)
      }
    }
  }
  return [...days.values()].sort((a, b) => b.date.localeCompare(a.date))
}
