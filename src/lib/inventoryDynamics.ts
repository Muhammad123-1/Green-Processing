import { Prisma } from '@prisma/client'
import { inventoryMeta, sumKnown } from './inventoryReport'
import { loadInventoryReport } from './inventoryReportService'
import { ReportPeriod, shiftDate } from './reportPeriod'

export async function loadInventoryDynamics(period: ReportPeriod) {
  const report = await loadInventoryReport(period)
  const outputs = report.outputs.map(o => ({ date: o.date, id: o.productId, quantity: o.quantity }))
  const names = new Map(report.items.map(i => [i.canonicalId, { name: i.name, unit: i.unit }]))
  for (const o of report.outputs) {
    const meta = inventoryMeta(o.name)
    names.set(meta.canonicalId, { name: meta.ru, unit: meta.unit })
  }
  const actualDates = [...new Set([...report.movements.map(m => m.date), ...outputs.map(o => o.date)])]
  const monthKey = (d: string) => d.slice(0, 7)
  const weekKey = (d: string) => shiftDate(d, -((new Date(d).getUTCDay() + 6) % 7))
  const sum = (numbers: (number | null | undefined)[]) => {
    const n = sumKnown(numbers)
    return n === null ? null : new Prisma.Decimal(n).toDecimalPlaces(2).toNumber()
  }
  const group = (key: (d: string) => string, field: 'monthly' | 'weekly') => {
    const periods = [...new Set(actualDates.map(key))].sort()
    const expenseKg: any[] = [], expenseSum: any[] = [], gpKg: any[] = [], wastePercent: any[] = []
    for (const [id, name] of names) {
      const movements = report.movements.filter(m => m.productId === id && m.type !== 'IN')
      const out = outputs.filter(o => o.id === id)
      const quantities = periods.map(p => sum(movements.filter(m => key(m.date) === p).map(m => m.quantity)))
      const values = periods.map(p => sum(movements.filter(m => key(m.date) === p).map(m => m.value)))
      const production = periods.map(p => { const rows = out.filter(o => key(o.date) === p); return rows.length ? sum(rows.map(o => o.quantity)) : null })
      const waste = quantities.map((q, i) => q !== null && q > 0 && production[i] !== null && production[i]! <= q ? Math.round((q - production[i]!) / q * 10000) / 100 : null)
      expenseKg.push({ ...name, [field]: quantities, total: sum(quantities) })
      expenseSum.push({ ...name, [field]: values, total: sum(values) })
      gpKg.push({ ...name, [field]: production, total: sum(production) })
      const totalIn = sum(quantities), totalOut = sum(production)
      wastePercent.push({ ...name, [field]: waste, total: totalIn !== null && totalIn > 0 && totalOut !== null && totalOut <= totalIn ? Math.round((totalIn - totalOut) / totalIn * 10000) / 100 : null })
    }
    return { periods, expenseKg, expenseSum, gpKg, wastePercent, notes: [] }
  }
  const monthly = group(monthKey, 'monthly'), weekly = group(weekKey, 'weekly')
  return { success: true, hasData: actualDates.length > 0, period, months: monthly.periods, ...monthly, weekly, notes: [], summary: {}, methodology: report.methodology, issues: report.issues }
}
