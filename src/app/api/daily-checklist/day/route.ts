import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { toGrams, type DayJournals } from '@/lib/dailyChecklist'

const maxOf = (...v: (number | null | undefined)[]) => {
  const n = v.filter((x): x is number => typeof x === 'number' && Number.isFinite(x))
  return n.length ? Math.max(...n) : null
}

/**
 * Everything the daily checklist needs for one date + shift:
 * the checklist already saved for it (edited instead of creating a second one),
 * the day's journals (readings), the production plan (products, planned / actual kg, brak),
 * and the names used before (lines, batches) for quick picking.
 */
export async function GET(req: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Avtorizatsiyadan o\'tilmagan' }, { status: 401 })

  const url = new URL(req.url)
  const date = url.searchParams.get('date') || ''
  const shift = url.searchParams.get('shift') === '2' ? '2' : '1'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "Sana noto'g'ri" }, { status: 400 })

  try {
    const [existing, rawTemp, disinfection, calibration, fssc, processLogs, plan, lineRows] = await Promise.all([
      prisma.dailyQCChecklist.findFirst({ where: { date, shift }, orderBy: { id: 'desc' } }),
      prisma.temperatureLog.findMany({ where: { date }, orderBy: { time: 'asc' } }),
      prisma.disinfectionLog.findMany({ where: { date }, orderBy: { time: 'asc' } }),
      prisma.calibrationLog.findMany({ where: { date }, orderBy: { time: 'asc' } }),
      prisma.fsscQcLog.findMany({ where: { date }, orderBy: { time: 'asc' } }),
      prisma.processQCLog.findMany({ where: { date }, orderBy: { time: 'asc' } }),
      prisma.productionPlanDay.findUnique({ where: { planDate: date }, include: { lines: true } }),
      prisma.dailyQCChecklist.findMany({ where: { lineName: { not: null } }, select: { lineName: true }, distinct: ['lineName'], orderBy: { id: 'desc' }, take: 20 }),
    ])

    const journals: DayJournals = {
      rawTemp: rawTemp.map((r) => ({
        time: r.time.replace('-', ':'),
        temp: maxOf(r.icebergTemp, r.onionTemp, r.tomatoTemp, r.carrotTemp, r.cabbageTemp),
        ok: !/нарушен|buzil/i.test(r.deviation || ''),
      })),
      disinfection: disinfection.map((r) => ({ time: r.time, ppm: r.concentrationPpm, temp: r.waterTemp, ok: r.isStandard, note: r.correctiveAction })),
      calibration: calibration.map((r) => ({ time: r.time, product: r.productName, mm: r.diameterMm, ok: r.isStandard })),
      fssc: fssc.map((r) => ({
        time: r.time,
        product: r.productName,
        nominalG: toGrams(r.nominalWeight),
        actualG: toGrams(r.actualWeight),
        seal: r.sealIntegrityOk,
        metal: r.metalDetectorOk,
        ok: r.status !== 'REJECTED',
      })),
      process: processLogs.map((r) => ({
        time: r.time,
        gpTemp: maxOf(r.gpColeTemp, r.gpIcebergTemp, r.gpTomatoTemp, r.gpOnionTemp),
        ok: r.status !== 'REJECTED',
      })),
    }

    const batches = [...new Set([...fssc.map((f) => f.batchNumber), ...calibration.map((c) => c.batchNumber || '')].map((b) => b.trim()).filter(Boolean))].slice(0, 15)

    return NextResponse.json({
      date,
      shift,
      user: { id: session.id, name: session.name, role: session.role },
      existing,
      journals,
      plan: plan
        ? {
            status: plan.status,
            lines: plan.lines.map((l) => ({
              product: l.product,
              group: l.groupId,
              unit: l.unit,
              plannedQty: l.plannedQty,
              actualQty: l.actualQty,
              brakQty: l.brakQty,
            })),
          }
        : null,
      lines: lineRows.map((l) => l.lineName!).filter(Boolean),
      batches,
    })
  } catch (error: any) {
    console.error('Daily checklist day error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
