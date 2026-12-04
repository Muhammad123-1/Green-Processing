import { randomUUID } from 'node:crypto'
import { prisma } from './prisma'
import { getTashkentDate, getTodayTashkent } from './auditRules'
import { resolveProductMeta } from './productTaxonomy'
import { resolveAllProductNames, ProductTranslationCatalogMap } from './productI18n'
import { extractCleanDailyOutputs } from './shopReport'
import {
  DailyProductionPlanRecord,
  loadDailyProductionPlans,
  saveDailyProductionPlans,
} from './productionPlanService'

export const PRODUCTION_LIVE_ORDERS_SETTING_KEY = 'PRODUCTION_LIVE_ORDERS_V1'

export type ProductionCompletionReason =
  | 'MANUAL_SAVE'
  | 'PRODUCTION_FINISHED'
  | 'END_OF_WORKDAY_AUTOSAVE'
  | null

export interface LiveProductionOrderRecord {
  id: string
  orderNumber: string
  date: string // YYYY-MM-DD (Asia/Tashkent)
  productId: number
  productName: string
  nameUz: string
  nameRu: string
  nameEn: string
  canonicalId: string
  unit: string
  plannedOutput: number
  actualOutput: number | null
  rawConsumedKg?: number
  lineName: string
  supervisorName: string
  workerPinCode: string
  notes: string | null
  status: 'IN_PROGRESS' | 'COMPLETED'
  planId: string | null
  startedAt: string
  estimatedFinishAt: string | null
  workdayCutoffAt: string
  endedAt: string | null
  autoCompleted: boolean
  completionReason: ProductionCompletionReason
  createdBy: string
  createdById: number
  updatedBy: string
  updatedById: number
  updatedAt: string
}

/**
 * Computes the Asia/Tashkent end-of-workday auto-save cutoff timestamp.
 * Daytime orders started before 18:00 auto-save at 18:00 (+05:00);
 * evening orders started at/after 18:00 auto-save at 23:55 (+05:00).
 */
export function computeWorkdayCutoffIso(dateYmd: string, startedAt: Date): string {
  const hour = getTashkentDate(startedAt).hour % 24
  const hhmmss = hour < 18 ? '18:00:00' : '23:55:00'
  return new Date(`${dateYmd}T${hhmmss}+05:00`).toISOString()
}

export async function loadLiveProductionOrders(): Promise<LiveProductionOrderRecord[]> {
  try {
    const row = await prisma.setting.findUnique({
      where: { key: PRODUCTION_LIVE_ORDERS_SETTING_KEY },
      select: { value: true },
    })
    if (!row?.value) return []
    const parsed = JSON.parse(row.value)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export async function saveLiveProductionOrders(orders: LiveProductionOrderRecord[]): Promise<void> {
  await prisma.setting.upsert({
    where: { key: PRODUCTION_LIVE_ORDERS_SETTING_KEY },
    create: {
      key: PRODUCTION_LIVE_ORDERS_SETTING_KEY,
      value: JSON.stringify(orders),
      category: 'production',
    },
    update: {
      value: JSON.stringify(orders),
      category: 'production',
    },
  })
}

export interface ShopExpenseOutputIndexEntry {
  date: string
  canonicalId: string
  kg: number
  updatedAtMs: number
}

export function buildShopExpenseOutputIndex(shopExpenses: Array<Record<string, any>>): ShopExpenseOutputIndexEntry[] {
  const result: ShopExpenseOutputIndexEntry[] = []
  for (const exp of shopExpenses) {
    if (!exp?.date) continue
    const clean = extractCleanDailyOutputs(exp)
    const reportUpdated = exp?.balances?.report?.updatedAt || exp?.editedAt || exp?.updatedAt || exp?.createdAt
    const updatedAtMs = reportUpdated ? new Date(reportUpdated).getTime() : 0
    for (const [rawName, val] of Object.entries(clean)) {
      const kg = Number(val?.kg) || 0
      if (kg <= 0) continue
      const meta = resolveProductMeta(rawName)
      result.push({
        date: String(exp.date),
        canonicalId: meta.canonicalId,
        kg: Math.round(kg * 10) / 10,
        updatedAtMs: Number.isFinite(updatedAtMs) ? updatedAtMs : 0,
      })
    }
  }
  return result
}

/**
 * Pure reconciliation engine: marks overdue IN_PROGRESS orders COMPLETED when either:
 * 1. Their scheduled finish time (`estimatedFinishAt`) has elapsed;
 * 2. Matching finished GP output was recorded in ShopExpense after the order started;
 * 3. The workday has ended (`order.date < todayYmd` or `now >= order.workdayCutoffAt`).
 */
export function evaluateLiveOrderAutoCompletion(
  orders: LiveProductionOrderRecord[],
  params: {
    now?: Date
    todayYmd?: string
    shopExpenseOutputs?: ShopExpenseOutputIndexEntry[]
  } = {}
): {
  orders: LiveProductionOrderRecord[]
  autoCompletedOrders: LiveProductionOrderRecord[]
  changed: boolean
} {
  const now = params.now || new Date()
  const nowMs = now.getTime()
  const nowIso = now.toISOString()
  const todayYmd = params.todayYmd || getTodayTashkent(now)
  const expOutputs = params.shopExpenseOutputs || []

  let changed = false
  const autoCompletedOrders: LiveProductionOrderRecord[] = []

  const nextOrders = orders.map((order) => {
    if (order.status === 'COMPLETED') return order

    const startedMs = Date.parse(order.startedAt || nowIso)
    const estMs = order.estimatedFinishAt ? Date.parse(order.estimatedFinishAt) : Number.NaN
    const cutoffMs = order.workdayCutoffAt
      ? Date.parse(order.workdayCutoffAt)
      : Date.parse(computeWorkdayCutoffIso(order.date, new Date(startedMs)))

    // Sum GP output recorded for this product on this date after the order started
    const matchingOutputs = expOutputs.filter(
      (e) =>
        e.date === order.date &&
        e.canonicalId === order.canonicalId &&
        e.canonicalId !== 'unknown'
    )
    const gpTotalKg = matchingOutputs.reduce((s, e) => s + e.kg, 0)
    const latestGpMs = matchingOutputs.reduce((m, e) => Math.max(m, e.updatedAtMs), 0)
    const gpRecordedAfterStart = gpTotalKg > 0 && Number.isFinite(startedMs) && latestGpMs > startedMs

    let reason: ProductionCompletionReason = null
    let endIso = nowIso
    let finalActual = order.actualOutput

    // The plan only shows what should be produced per day; it is NEVER written as actual output.
    // Without recorded GP output the actual stays null until someone enters the real quantity.
    if (Number.isFinite(estMs) && nowMs >= estMs) {
      reason = 'PRODUCTION_FINISHED'
      endIso = new Date(estMs).toISOString()
      if (finalActual == null || finalActual <= 0) {
        finalActual = gpTotalKg > 0 ? Math.round(gpTotalKg * 10) / 10 : null
      }
    } else if (gpRecordedAfterStart && gpTotalKg >= order.plannedOutput) {
      reason = 'PRODUCTION_FINISHED'
      endIso = nowIso
      if (finalActual == null || finalActual <= 0) {
        finalActual = Math.round(gpTotalKg * 10) / 10
      }
    } else if (order.date < todayYmd || (Number.isFinite(cutoffMs) && nowMs >= cutoffMs)) {
      reason = 'END_OF_WORKDAY_AUTOSAVE'
      endIso = Number.isFinite(cutoffMs) && nowMs >= cutoffMs ? new Date(cutoffMs).toISOString() : nowIso
      if (finalActual == null || finalActual <= 0) {
        finalActual = gpTotalKg > 0 ? Math.round(gpTotalKg * 10) / 10 : null
      }
    }

    if (!reason) return order

    changed = true
    const updated: LiveProductionOrderRecord = {
      ...order,
      status: 'COMPLETED',
      actualOutput: finalActual != null && finalActual > 0 ? finalActual : null,
      endedAt: endIso,
      autoCompleted: true,
      completionReason: reason,
      updatedBy:
        reason === 'END_OF_WORKDAY_AUTOSAVE'
          ? 'Avtomatik (Ish kuni yakuni avto-save)'
          : 'Avtomatik (Ishlab chiqarish yakunlandi)',
      updatedById: 0,
      updatedAt: nowIso,
    }
    autoCompletedOrders.push(updated)
    return updated
  })

  return { orders: nextOrders, autoCompletedOrders, changed }
}

/**
 * Loads live production orders, auto-completes any finished/workday-ended IN_PROGRESS orders,
 * and persists the updated state if any transitions occurred.
 */
export async function reconcileAndAutoCompleteLiveOrders(params?: {
  shopExpenses?: Array<Record<string, any>>
  now?: Date
  /** false = evaluate in memory only (for read-only GET endpoints); nothing is written to the DB */
  persist?: boolean
}): Promise<{
  orders: LiveProductionOrderRecord[]
  autoCompletedCount: number
}> {
  const now = params?.now || new Date()
  const existing = await loadLiveProductionOrders()
  const hasInProgress = existing.some((o) => o.status === 'IN_PROGRESS')
  if (!hasInProgress) {
    return { orders: existing, autoCompletedCount: 0 }
  }

  let expenses = params?.shopExpenses
  if (!expenses) {
    const activeDates = Array.from(new Set(existing.filter((o) => o.status === 'IN_PROGRESS').map((o) => o.date)))
    expenses = await prisma.shopExpense.findMany({
      where: { date: { in: activeDates } },
      select: { id: true, date: true, outputs: true, balances: true, createdAt: true, updatedAt: true, editedAt: true },
    })
  }

  const expOutputs = buildShopExpenseOutputIndex(expenses)
  const result = evaluateLiveOrderAutoCompletion(existing, {
    now,
    todayYmd: getTodayTashkent(now),
    shopExpenseOutputs: expOutputs,
  })

  if (result.changed && params?.persist !== false) {
    await saveLiveProductionOrders(result.orders)
    try {
      await prisma.auditLog.create({
        data: {
          tableName: 'LiveProductionOrder',
          operation: 'AUTO_COMPLETE',
          oldValues: null,
          newValues: JSON.stringify(
            result.autoCompletedOrders.map((o) => ({
              id: o.id,
              orderNumber: o.orderNumber,
              productName: o.productName,
              actualOutput: o.actualOutput,
              completionReason: o.completionReason,
            }))
          ),
          changedByUserId: 1,
        },
      })
    } catch {
      // Non-critical if system userId 1 not present in isolated tests
    }
  }

  return {
    orders: result.orders,
    autoCompletedCount: result.autoCompletedOrders.length,
  }
}

export async function createLiveProductionOrder(params: {
  productId: number
  plannedOutput: number
  actualOutput?: number | null
  durationMinutes?: number | null
  planId?: string | null
  linkToDailyPlan?: boolean
  lineName?: string
  supervisorName?: string
  workerPinCode?: string
  notes?: string | null
  markCompletedNow?: boolean
  user: { id: number; name: string }
  catalogMap?: ProductTranslationCatalogMap
}): Promise<{ order: LiveProductionOrderRecord; createdPlan: DailyProductionPlanRecord | null }> {
  const now = new Date()
  const nowIso = now.toISOString()
  const todayYmd = getTodayTashkent(now)

  const product = await prisma.product.findUnique({
    where: { id: params.productId },
    select: { id: true, name: true, unit: true },
  })
  if (!product) {
    throw new Error('Tanlangan mahsulot topilmadi')
  }

  const meta = resolveProductMeta(product.name)
  const names = resolveAllProductNames({
    productId: product.id,
    rawName: product.name,
    catalogMap: params.catalogMap,
  })

  const [existingOrders, existingPlans] = await Promise.all([
    loadLiveProductionOrders(),
    loadDailyProductionPlans(),
  ])

  let linkedPlanId = params.planId || null
  let createdPlan: DailyProductionPlanRecord | null = null

  if (linkedPlanId) {
    const foundPlan = existingPlans.find((p) => p.id === linkedPlanId && p.status === 'ACTIVE')
    if (!foundPlan) linkedPlanId = null
  }

  if (!linkedPlanId) {
    const existingTodayPlan = existingPlans.find(
      (p) =>
        p.status === 'ACTIVE' &&
        p.planDate === todayYmd &&
        (p.productId === product.id || (p.canonicalId === meta.canonicalId && meta.canonicalId !== 'unknown'))
    )
    if (existingTodayPlan) {
      linkedPlanId = existingTodayPlan.id
    } else if (params.linkToDailyPlan !== false) {
      createdPlan = {
        id: randomUUID(),
        planDate: todayYmd,
        productId: product.id,
        productName: product.name,
        canonicalId: meta.canonicalId,
        plannedQuantity: params.plannedOutput,
        unit: product.unit || meta.unit || 'kg',
        status: 'ACTIVE',
        notes: params.notes || 'Buyurtma asosida Kunlik Rejaga biriktirildi',
        createdBy: params.user.name,
        createdById: params.user.id,
        updatedBy: params.user.name,
        updatedById: params.user.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      }
      existingPlans.push(createdPlan)
      await saveDailyProductionPlans(existingPlans)
      linkedPlanId = createdPlan.id
    }
  }

  const seq = existingOrders.length + 1
  const orderNumber = `PRD-${todayYmd.replace(/-/g, '')}-${String(seq).padStart(3, '0')}`
  const durMin = params.durationMinutes && params.durationMinutes > 0 ? Number(params.durationMinutes) : null
  const estimatedFinishAt = durMin ? new Date(now.getTime() + durMin * 60_000).toISOString() : null

  const completeNow = Boolean(params.markCompletedNow)
  if (completeNow && !(params.actualOutput && params.actualOutput > 0)) {
    throw new Error('Haqiqiy chiqim miqdorini kiriting (reja miqdori fakt sifatida saqlanmaydi)')
  }
  const record: LiveProductionOrderRecord = {
    id: randomUUID(),
    orderNumber,
    date: todayYmd,
    productId: product.id,
    productName: names.uz || product.name,
    nameUz: names.uz || product.name,
    nameRu: names.ru || product.name,
    nameEn: names.en || product.name,
    canonicalId: meta.canonicalId,
    unit: product.unit || meta.unit || 'kg',
    plannedOutput: Math.round(params.plannedOutput * 10) / 10,
    actualOutput: params.actualOutput && params.actualOutput > 0 ? Math.round(params.actualOutput * 10) / 10 : null,
    lineName: (params.lineName || '1-Sex / Asosiy Liniya').trim(),
    supervisorName: (params.supervisorName || params.user.name || 'Ishlab Chiqarish').trim(),
    workerPinCode: (params.workerPinCode || '').trim(),
    notes: params.notes ? String(params.notes).trim() : null,
    status: completeNow ? 'COMPLETED' : 'IN_PROGRESS',
    planId: linkedPlanId,
    startedAt: nowIso,
    estimatedFinishAt,
    workdayCutoffAt: computeWorkdayCutoffIso(todayYmd, now),
    endedAt: completeNow ? nowIso : null,
    autoCompleted: false,
    completionReason: completeNow ? 'MANUAL_SAVE' : null,
    createdBy: params.user.name,
    createdById: params.user.id,
    updatedBy: params.user.name,
    updatedById: params.user.id,
    updatedAt: nowIso,
  }

  existingOrders.unshift(record)
  await saveLiveProductionOrders(existingOrders)

  return { order: record, createdPlan }
}

export async function completeLiveProductionOrder(params: {
  orderId: string
  actualOutput?: number | null
  notes?: string | null
  user: { id: number; name: string }
}): Promise<LiveProductionOrderRecord> {
  const existingOrders = await loadLiveProductionOrders()
  const idx = existingOrders.findIndex(
    (o) => o.id === params.orderId || o.orderNumber === params.orderId
  )
  if (idx === -1) {
    throw new Error('Buyurtma topilmadi')
  }

  const prev = existingOrders[idx]
  const nowIso = new Date().toISOString()
  const finalActual =
    params.actualOutput !== undefined && params.actualOutput !== null && Number(params.actualOutput) > 0
      ? Math.round(Number(params.actualOutput) * 10) / 10
      : prev.actualOutput && prev.actualOutput > 0
        ? prev.actualOutput
        : null
  if (finalActual === null) {
    // Saving as "completed" requires the real produced quantity; the plan is not a substitute
    throw new Error('Haqiqiy chiqim miqdorini kiriting (reja miqdori fakt sifatida saqlanmaydi)')
  }

  const updated: LiveProductionOrderRecord = {
    ...prev,
    status: 'COMPLETED',
    actualOutput: finalActual,
    notes: params.notes !== undefined ? (params.notes ? String(params.notes).trim() : null) : prev.notes,
    endedAt: prev.endedAt || nowIso,
    autoCompleted: false,
    completionReason: 'MANUAL_SAVE',
    updatedBy: params.user.name,
    updatedById: params.user.id,
    updatedAt: nowIso,
  }

  existingOrders[idx] = updated
  await saveLiveProductionOrders(existingOrders)

  return updated
}
