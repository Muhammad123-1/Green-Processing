import { randomUUID } from 'node:crypto'
import { prisma } from './prisma'
import { getTashkentDate, getTodayTashkent } from './auditRules'
import { resolveProductMeta } from './productTaxonomy'
import { resolveAllProductNames, ProductTranslationCatalogMap } from './productI18n'
import { extractCleanDailyOutputs } from './shopReport'
import { computeOrderBrak, nextDailyOrderNumber, recipeRawForOutput, recipeYieldRatio } from './productionBrak'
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
  /** raw material actually used (kg), entered at finish (or the amount issued at start) */
  rawConsumedKg?: number | null
  /** raw material issued to the line at start (kg) */
  rawIssuedKg?: number | null
  /** recipe used for the norm, and its kg-output per kg-raw at the time of the order */
  recipeId?: number | null
  recipeYield?: number | null
  /** calculated when the real output is saved (see productionBrak.ts) */
  brakKg?: number | null
  brakPercent?: number | null
  totalLossKg?: number | null
  naturalLossKg?: number | null
  normOutputKg?: number | null
  planGapKg?: number | null
  normKnown?: boolean
  reagentUsages?: Array<{ reagentName: string; quantityUsed: number; unit: string }>
  processTemps?: Array<{ processStep: string; temperatureC: number }>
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

/**
 * Read-modify-write of the orders list under a row lock, so two people saving at the same moment
 * cannot overwrite each other's order (the list is one JSON value).
 */
export async function mutateLiveProductionOrders<T>(
  fn: (orders: LiveProductionOrderRecord[]) => Promise<{ orders: LiveProductionOrderRecord[] | null; result: T }> | { orders: LiveProductionOrderRecord[] | null; result: T }
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      // through Prisma (not raw SQL) so the write bumps the client cache epoch like every other write
      await tx.setting.upsert({
        where: { key: PRODUCTION_LIVE_ORDERS_SETTING_KEY },
        create: { key: PRODUCTION_LIVE_ORDERS_SETTING_KEY, value: '[]', category: 'production' },
        update: {},
      })
      const rows = await tx.$queryRaw<Array<{ value: string }>>`SELECT "value" FROM "Setting" WHERE "key" = ${PRODUCTION_LIVE_ORDERS_SETTING_KEY} FOR UPDATE`
      let current: LiveProductionOrderRecord[] = []
      try {
        const parsed = JSON.parse(rows[0]?.value || '[]')
        if (Array.isArray(parsed)) current = parsed
      } catch {
        throw new Error("Ishlab chiqarish buyurtmalari ro'yxatini o'qib bo'lmadi")
      }
      const out = await fn(current)
      if (out.orders) {
        await tx.setting.update({ where: { key: PRODUCTION_LIVE_ORDERS_SETTING_KEY }, data: { value: JSON.stringify(out.orders), category: 'production' } })
      }
      return out.result
    },
    { timeout: 20_000 }
  )
}

/** Stores the brak calculation of an order that has its real output. */
export function withBrak(order: LiveProductionOrderRecord): LiveProductionOrderRecord {
  const raw = order.rawConsumedKg ?? order.rawIssuedKg ?? null
  const b = computeOrderBrak({
    unit: order.unit,
    rawUsedKg: raw,
    actualOutputKg: order.actualOutput,
    plannedOutputKg: order.plannedOutput,
    recipeYield: order.recipeYield ?? null,
  })
  return {
    ...order,
    rawConsumedKg: raw,
    brakKg: b.brakKg,
    brakPercent: b.brakPercent,
    totalLossKg: b.totalLossKg,
    naturalLossKg: b.naturalLossKg,
    normOutputKg: b.normOutputKg,
    planGapKg: b.planGapKg,
    normKnown: b.normKnown,
  }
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
 * Pure reconciliation engine. An IN_PROGRESS order is closed automatically only when its REAL output
 * is known (entered on the order, or recorded as finished output in the daily shop report) and either
 * 1. its scheduled finish time (`estimatedFinishAt`) has passed;
 * 2. the recorded output reached the plan;
 * 3. the workday has ended.
 * Without a real output the order stays IN_PROGRESS (shown as "enter the real quantity"): an order is
 * never completed with an empty output, because brak could not be calculated for it.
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
    // no real output yet: wait for the operator to enter it
    if (!(finalActual != null && finalActual > 0)) return order

    changed = true
    const updated: LiveProductionOrderRecord = withBrak({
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
    })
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
    // re-evaluate on the locked, current list so a parallel save is not lost
    await mutateLiveProductionOrders((current) => {
      const again = evaluateLiveOrderAutoCompletion(current, { now, todayYmd: getTodayTashkent(now), shopExpenseOutputs: expOutputs })
      return { orders: again.changed ? again.orders : null, result: null }
    })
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
  /** raw material issued to the line (kg); when omitted the recipe amount for the plan is used */
  rawIssuedKg?: number | null
  reagentUsages?: LiveProductionOrderRecord['reagentUsages']
  processTemps?: LiveProductionOrderRecord['processTemps']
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

  // the newest approved recipe of the product is the norm for raw material and brak
  const recipe = await prisma.recipe.findFirst({
    where: { outputProductId: product.id, isApproved: true },
    orderBy: [{ version: 'desc' }, { id: 'desc' }],
    include: { outputProduct: { select: { unit: true } }, ingredients: { include: { inputProduct: { select: { unit: true } } } } },
  })
  const recipeYield = recipeYieldRatio(recipe)
  const rawIssuedKg =
    params.rawIssuedKg != null && params.rawIssuedKg > 0
      ? Math.round(params.rawIssuedKg * 10) / 10
      : recipeRawForOutput(recipe, params.plannedOutput)

  const existingPlans = await loadDailyProductionPlans()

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

  const durMin = params.durationMinutes && params.durationMinutes > 0 ? Number(params.durationMinutes) : null
  const estimatedFinishAt = durMin ? new Date(now.getTime() + durMin * 60_000).toISOString() : null

  const completeNow = Boolean(params.markCompletedNow)
  if (completeNow && !(params.actualOutput && params.actualOutput > 0)) {
    throw new Error('Haqiqiy chiqim miqdorini kiriting (reja miqdori fakt sifatida saqlanmaydi)')
  }
  const base: Omit<LiveProductionOrderRecord, 'orderNumber'> = {
    id: randomUUID(),
    date: todayYmd,
    productId: product.id,
    productName: names.uz || product.name,
    nameUz: names.uz || product.name,
    nameRu: names.ru || product.name,
    nameEn: names.en || product.name,
    canonicalId: meta.canonicalId,
    unit: product.unit || meta.unit || 'kg',
    recipeId: recipe?.id ?? null,
    recipeYield: recipeYield != null ? Math.round(recipeYield * 10000) / 10000 : null,
    rawIssuedKg,
    rawConsumedKg: null,
    reagentUsages: params.reagentUsages || [],
    processTemps: params.processTemps || [],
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

  const record = await mutateLiveProductionOrders((orders) => {
    let rec: LiveProductionOrderRecord = { ...base, orderNumber: nextDailyOrderNumber(orders, todayYmd) }
    if (completeNow) rec = withBrak(rec)
    return { orders: [rec, ...orders], result: rec }
  })

  return { order: record, createdPlan }
}

export async function completeLiveProductionOrder(params: {
  orderId: string
  actualOutput?: number | null
  /** raw material actually used (kg); when omitted the amount issued at start is used */
  rawConsumedKg?: number | null
  notes?: string | null
  user: { id: number; name: string }
}): Promise<LiveProductionOrderRecord> {
  return mutateLiveProductionOrders((existingOrders) => {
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

  const raw =
    params.rawConsumedKg != null && Number(params.rawConsumedKg) > 0
      ? Math.round(Number(params.rawConsumedKg) * 10) / 10
      : prev.rawConsumedKg ?? prev.rawIssuedKg ?? null
  if (raw != null && raw < finalActual && (prev.unit || 'kg').toLowerCase() === 'kg') {
    throw new Error(`Chiqim (${finalActual} kg) sarflangan xomashyodan (${raw} kg) ko'p bo'lishi mumkin emas — raqamlarni tekshiring`)
  }

  const updated: LiveProductionOrderRecord = withBrak({
    ...prev,
    status: 'COMPLETED',
    actualOutput: finalActual,
    rawConsumedKg: raw,
    notes: params.notes !== undefined ? (params.notes ? String(params.notes).trim() : null) : prev.notes,
    endedAt: prev.endedAt || nowIso,
    autoCompleted: false,
    completionReason: 'MANUAL_SAVE',
    updatedBy: params.user.name,
    updatedById: params.user.id,
    updatedAt: nowIso,
  })

  const next = [...existingOrders]
  next[idx] = updated
  return { orders: next, result: updated }
  })
}
