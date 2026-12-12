import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { hashIdempotencyPayload } from '@/lib/idempotencyGuard'
import { CHAIN_SETTING_KEY, deriveChainExpense, isManagement, kitchenFieldOf, materialLabel, parseChainSettings, tashkentMidnight, type ChainSettings } from '@/lib/chainControl'
import { ChainError, loadChainSettings } from '@/lib/chainControlService'
import { chainErrorResponse, requireSession } from '@/lib/chainApi'
import { peopleWithoutPhone } from '@/lib/chainView'
import { readExpenseRow, readKitchenExpenseRow, toNum } from '@/lib/shopReport'
import { tashkentDate } from '@/lib/reportPeriod'

async function requireManager() {
  const { actor } = await requireSession()
  if (!isManagement(actor.role)) throw new ChainError('Sozlamalar faqat direktor va admin uchun', 403)
  return actor
}

async function view(s: ChainSettings) {
  const [withoutPhone, staff] = await Promise.all([
    peopleWithoutPhone(s),
    prisma.user.findMany({ where: { isActive: true, role: { not: 'SUPPLIER' } }, select: { id: true, name: true, role: true }, orderBy: { name: 'asc' } }),
  ])
  return { settings: s, withoutPhone, staff, provider: process.env.SMS_PROVIDER === 'eskiz' ? 'eskiz' : 'console', today: tashkentDate() }
}

export async function GET() {
  try {
    await requireManager()
    return NextResponse.json(await view(await loadChainSettings()))
  } catch (error) {
    return chainErrorResponse(error, 'Chain settings GET')
  }
}

/**
 * Issues typed by hand on days the new settings would count from documents: they would be wiped by the first
 * document of that day, so the start has to be a later day.
 */
async function handTypedDay(next: ChainSettings): Promise<string | null> {
  if (!next.enabled || !next.chainStartDate) return null
  const [rows, docs] = await Promise.all([
    prisma.shopExpense.findMany({ where: { date: { gte: next.chainStartDate } }, orderBy: { date: 'asc' } }),
    prisma.stockTransfer.findMany({ where: { workDate: { gte: next.chainStartDate }, expenseField: { not: null } }, select: { expenseField: true, receiverRole: true, workDate: true, status: true, effectiveQty: true } }),
  ])
  for (const r of rows) {
    const derived = deriveChainExpense(docs, r.date, next)
    const shop = readExpenseRow(r as any) as Record<string, any>
    const kitchen = readKitchenExpenseRow(r) as Record<string, any>
    for (const f of next.chainFields) {
      if (Math.abs(toNum(shop[f]) - (derived.materials[materialLabel(f)] ?? 0)) > 0.0005) return r.date
      const kf = kitchenFieldOf(f)
      const sum = Object.entries(derived.kitchen).reduce((n, [x, q]) => n + (kitchenFieldOf(x) === kf ? q : 0), 0)
      if (Math.abs(toNum(kitchen[kf]) - sum) > 0.0005) return r.date
    }
  }
  return null
}

/** arrays of names / ids are sets here: their order means nothing */
const canonical = (v: unknown): unknown =>
  Array.isArray(v) ? (v.every((x) => typeof x !== 'object') ? [...v].map(String).sort() : v.map(canonical)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, canonical(x)])) : v

export async function PUT(request: NextRequest) {
  try {
    const actor = await requireManager()
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ChainError("Ma'lumot noto'g'ri")
    // derived, never set directly: the deadline is the ladder's first step, the start moment its first midnight
    const { acceptSlaMinutes: _sla, chainStartAt: _at, ...given } = body
    const current = await loadChainSettings()
    const next = parseChainSettings({ ...current, ...given })
    // a wrong value must be refused, not quietly replaced with the default
    for (const k of Object.keys(given)) {
      if (!(k in next)) throw new ChainError(`Noma'lum sozlama: ${k}`)
      if (hashIdempotencyPayload(canonical(given[k])) !== hashIdempotencyPayload(canonical((next as any)[k]))) throw new ChainError(`Sozlama qiymati noto'g'ri: ${k}`)
    }
    const people = [...new Set([...Object.values(next.responsible).flat(), ...Object.values(next.leads).flat(), ...next.directorUserIds])]
    if (people.length !== (await prisma.user.count({ where: { id: { in: people }, isActive: true, role: { not: 'SUPPLIER' } } }))) throw new ChainError("Tanlangan xodimlardan biri topilmadi yoki faol emas")
    if (next.enabled && !next.chainStartDate) throw new ChainError('Zanjir boshlanadigan sanani tanlang')
    const started = !current.enabled && next.enabled
    if (next.enabled && (started || next.chainStartDate !== current.chainStartDate) && next.chainStartDate! < tashkentDate()) throw new ChainError("Zanjir o'tgan sanadan boshlanmaydi")
    if (started || next.chainStartDate !== current.chainStartDate || next.chainFields.some((f) => !current.chainFields.includes(f))) {
      const day = await handTypedDay(next)
      if (day) throw new ChainError(`${day} kunining chiqimi qo'lda kiritilgan: boshlanish sanasini keyingi kunga qo'ying`, 409)
    }
    next.chainStartAt = next.enabled && next.chainStartDate ? tashkentMidnight(next.chainStartDate).toISOString() : null

    const value = JSON.stringify(next)
    await prisma.$transaction([
      prisma.setting.upsert({ where: { key: CHAIN_SETTING_KEY }, create: { key: CHAIN_SETTING_KEY, value, category: 'chain' }, update: { value } }),
      prisma.chainEvent.create({ data: { entityType: 'SETTINGS', entityId: 0, event: 'SETTINGS_CHANGED', data: { before: current, after: next } as any, actorId: actor.id, actorName: actor.name, actorRole: actor.role } }),
    ])
    return NextResponse.json(await view(next))
  } catch (error) {
    return chainErrorResponse(error, 'Chain settings PUT')
  }
}
