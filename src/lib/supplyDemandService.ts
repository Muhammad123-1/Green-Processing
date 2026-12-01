import { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { loadDailyProductionPlans, DailyProductionPlanRecord } from './productionPlanService'
import { loadInventoryReport } from './inventoryReportService'
import { resolveReportPeriod, tashkentDate } from './reportPeriod'
import { resolveProductMeta } from './productTaxonomy'
import { resolveAllProductNames, ProductTranslationCatalogMap } from './productI18n'
import { loadProductTranslationCatalog } from './productTranslationsStore'
import {
  calculateStockCoverage,
  calculateStockStatus,
  calculateTheoreticalMaxStock,
  normalizeWarehouseUnit,
} from './warehouseStockMetrics'

export const SUPPLY_PLANNING_CONFIG_KEY = 'SUPPLY_PLANNING_CONFIG_V1'

export interface SupplyPlanningNorm {
  productId: number
  canonicalId: string
  approvedYieldFraction: number | null // e.g. 0.85 for 85%; NEVER defaulted automatically
  bomIncludesLoss: boolean
  approvedSafetyStock: number | null
  approvedLeadTimeDays: number | null
  approvedMaxStorageDays: number | null // NEVER defaulted to 30 days
  shelfLifeDays: number | null
  approvedBaselinePrice: number | null
  currency: string
  approvedBy: string | null
  approvedAt: string | null
  notes: string | null
  version: number
}

export type DemandStockStatus =
  | 'OUT_OF_STOCK'
  | 'BLOCKED_ONLY'
  | 'LOW'
  | 'SUFFICIENT'
  | 'EXCESS'
  | 'UNKNOWN'
  | 'NEGATIVE_INTEGRITY_ERROR'

export interface SupplyDemandRow {
  demandKey: string
  productId: number | null
  canonicalId: string
  nameUz: string
  nameRu: string
  nameEn: string
  category: 'PRIMARY' | 'SECONDARY'
  unit: string
  needDate: string
  plannedFinishedQty: number | null
  planVersionRef: string | null
  approvedYieldFraction: number | null
  bomSource: 'APPROVED_RECIPE' | 'APPROVED_NORM' | 'SINGLE_PRODUCT_UNCONFIGURED' | 'NONE'
  grossRequirement: number | null
  verifiedUsableOnHand: number | null
  blockedOrExpiredQty: number
  blockedReason: string | null
  reservedForOtherDemand: number
  usableStockAfterReservations: number | null
  confirmedInboundDueByNeedDate: number
  targetSafetyStock: number | null
  netPurchaseNeed: number | null
  hasReliableRecommendation: boolean
  reliabilityReason: string | null
  avgWeeklyConsumption: number | null
  avgDailyConsumption: number | null
  stockCoverageDays: number | null
  approvedLeadTimeDays: number | null
  approvedMaxStorageDays: number | null
  reorderPoint: number | null
  inventoryPosition: number | null
  theoreticalMaxStock: number | null
  theoreticalMaxStockSource: 'APPROVED_CONFIG' | 'THEORETICAL_CALCULATION' | 'UNCONFIGURED'
  stockStatus: DemandStockStatus
  existingOpenPrQty: number
  sourceSummary: string
}

const dec = (n: number) => new Prisma.Decimal(String(n))
const roundTo = (n: number, places = 2) => dec(n).toDecimalPlaces(places).toNumber()

export async function loadSupplyPlanningNorms(): Promise<Record<number, SupplyPlanningNorm>> {
  try {
    const row = await prisma.setting.findUnique({
      where: { key: SUPPLY_PLANNING_CONFIG_KEY },
      select: { value: true },
    })
    if (!row?.value) return {}
    const parsed = JSON.parse(row.value)
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as Record<number, SupplyPlanningNorm>
  } catch {
    return {}
  }
}

export async function saveSupplyPlanningNorm(
  norm: SupplyPlanningNorm,
  actor: { id?: number | null; name: string }
): Promise<SupplyPlanningNorm> {
  const existing = await loadSupplyPlanningNorms()
  const prev = existing[norm.productId]
  const next: SupplyPlanningNorm = {
    ...norm,
    approvedBy: actor.name,
    approvedAt: new Date().toISOString(),
    version: (prev?.version || 0) + 1,
  }
  existing[norm.productId] = next

  await prisma.$transaction(async (tx) => {
    await tx.setting.upsert({
      where: { key: SUPPLY_PLANNING_CONFIG_KEY },
      create: {
        key: SUPPLY_PLANNING_CONFIG_KEY,
        value: JSON.stringify(existing),
        category: 'supply',
      },
      update: {
        value: JSON.stringify(existing),
        category: 'supply',
      },
    })
    await tx.auditLog.create({
      data: {
        tableName: 'SupplyPlanningSetting',
        operation: prev ? 'UPDATE' : 'INSERT',
        oldValues: prev ? JSON.stringify(prev) : null,
        newValues: JSON.stringify({ ...next, actorName: actor.name }),
        changedByUserId: actor.id ?? null,
      },
    })
  })

  return next
}

/**
 * Pure calculation for Gross Raw Material Requirement.
 * Never defaults yield to 85% and never applies yield twice if BOM already includes loss.
 */
export function calculateRawRequirement(params: {
  plannedFinishedQty: number | null | undefined
  approvedYieldFraction: number | null | undefined
  bomQtyPerUnit?: number | null | undefined
  bomIncludesLoss?: boolean
}): number | null {
  const planned = params.plannedFinishedQty
  if (planned === null || planned === undefined || !Number.isFinite(planned) || planned <= 0) {
    return 0
  }

  if (params.bomQtyPerUnit != null && Number.isFinite(params.bomQtyPerUnit) && params.bomQtyPerUnit > 0) {
    const baseQty = dec(planned).times(dec(params.bomQtyPerUnit))
    if (params.bomIncludesLoss) {
      return roundTo(baseQty.toNumber(), 4)
    }
    if (
      params.approvedYieldFraction != null &&
      Number.isFinite(params.approvedYieldFraction) &&
      params.approvedYieldFraction > 0 &&
      params.approvedYieldFraction <= 1
    ) {
      return roundTo(baseQty.div(dec(params.approvedYieldFraction)).toNumber(), 4)
    }
    return roundTo(baseQty.toNumber(), 4)
  }

  if (
    params.approvedYieldFraction != null &&
    Number.isFinite(params.approvedYieldFraction) &&
    params.approvedYieldFraction > 0 &&
    params.approvedYieldFraction <= 1
  ) {
    return roundTo(dec(planned).div(dec(params.approvedYieldFraction)).toNumber(), 4)
  }

  // Unapproved or missing yield / BOM -> cannot fabricate 85%
  return null
}

/**
 * Pure calculation for Net Purchase Need.
 * Explicitly subtracts prior reservations and confirmed open inbound due by needDate without double counting.
 */
export function calculateNetPurchaseNeed(params: {
  grossRequirement: number | null
  targetSafetyStock: number | null
  verifiedUsableOnHand: number | null
  reservationsForOtherDemand?: number
  confirmedInboundDueByNeedDate?: number
}): {
  usableStock: number | null
  netPurchaseNeed: number | null
  isReliable: boolean
  reason: string | null
} {
  if (params.verifiedUsableOnHand === null || !Number.isFinite(params.verifiedUsableOnHand)) {
    return {
      usableStock: null,
      netPurchaseNeed: null,
      isReliable: false,
      reason: 'UNVERIFIED_ON_HAND_STOCK',
    }
  }
  if (params.verifiedUsableOnHand < 0) {
    return {
      usableStock: params.verifiedUsableOnHand,
      netPurchaseNeed: null,
      isReliable: false,
      reason: 'NEGATIVE_STOCK_DISCREPANCY',
    }
  }

  const reserved = Math.max(0, params.reservationsForOtherDemand || 0)
  const usableStock = roundTo(Math.max(0, dec(params.verifiedUsableOnHand).minus(dec(reserved)).toNumber()), 4)

  if (params.grossRequirement === null || !Number.isFinite(params.grossRequirement)) {
    return {
      usableStock,
      netPurchaseNeed: null,
      isReliable: false,
      reason: 'UNAPPROVED_YIELD_OR_BOM',
    }
  }

  const safety = params.targetSafetyStock != null && Number.isFinite(params.targetSafetyStock)
    ? Math.max(0, params.targetSafetyStock)
    : 0
  const inbound = Math.max(0, params.confirmedInboundDueByNeedDate || 0)

  const rawNeed = dec(params.grossRequirement)
    .plus(dec(safety))
    .minus(dec(usableStock))
    .minus(dec(inbound))

  const netPurchaseNeed = roundTo(Math.max(0, rawNeed.toNumber()), 4)

  return {
    usableStock,
    netPurchaseNeed,
    isReliable: true,
    reason: null,
  }
}

/**
 * Pure calculation for Reorder Point, Coverage Days, Stock Status, and Theoretical Max Stock.
 * Strictly separates unit types and distinguishes positive vs zero vs blocked-only vs unknown stock.
 */
export function calculateReorderMetrics(params: {
  usableStock: number | null | undefined
  blockedOrExpiredQty?: number
  hasBlockedStock?: boolean
  eligibleOpenInbound?: number
  verifiedWeeklyConsumption: number | null | undefined
  consumptionReliable?: boolean
  approvedLeadTimeDays?: number | null
  safetyStock?: number | null
  minStockLevel?: number | null
  approvedStorageDays?: number | null
  approvedMaxRecommendedStock?: number | null
}) {
  const usable = params.usableStock ?? null
  const coverage = calculateStockCoverage({
    currentStock: usable,
    avgWeeklyConsumption: params.verifiedWeeklyConsumption,
    consumptionReliable: params.consumptionReliable,
  })

  const effectiveSafety =
    params.safetyStock != null && Number.isFinite(params.safetyStock)
      ? Math.max(0, params.safetyStock)
      : params.minStockLevel != null && Number.isFinite(params.minStockLevel)
        ? Math.max(0, params.minStockLevel)
        : null

  const reorderPoint =
    coverage.avgDailyConsumption !== null &&
    coverage.avgDailyConsumption >= 0 &&
    params.consumptionReliable !== false &&
    params.approvedLeadTimeDays != null &&
    Number.isFinite(params.approvedLeadTimeDays) &&
    params.approvedLeadTimeDays >= 0
      ? roundTo(
          dec(coverage.avgDailyConsumption)
            .times(dec(params.approvedLeadTimeDays))
            .plus(dec(effectiveSafety ?? 0))
            .toNumber(),
          2
        )
      : null

  const inbound = Math.max(0, params.eligibleOpenInbound || 0)
  const inventoryPosition =
    usable !== null && Number.isFinite(usable) ? roundTo(dec(usable).plus(dec(inbound)).toNumber(), 2) : null

  const theoreticalMax = calculateTheoreticalMaxStock({
    avgDailyConsumption: coverage.avgDailyConsumption,
    maxStorageDays: params.approvedStorageDays ?? null,
    approvedMaxRecommendedStock: params.approvedMaxRecommendedStock ?? null,
  })

  let stockStatus: DemandStockStatus
  if (usable === 0 && (params.hasBlockedStock || (params.blockedOrExpiredQty ?? 0) > 0)) {
    stockStatus = 'BLOCKED_ONLY'
  } else {
    const baseStatus = calculateStockStatus({
      currentStock: usable,
      minStockLevel: reorderPoint ?? effectiveSafety,
      maxRecommendedStock: params.approvedMaxRecommendedStock ?? null,
      maxStorageDays: params.approvedStorageDays ?? null,
      coverageDays: coverage.days,
    })
    stockStatus = baseStatus
  }

  return {
    avgDailyConsumption: coverage.avgDailyConsumption !== null ? roundTo(coverage.avgDailyConsumption, 2) : null,
    stockCoverageDays: coverage.days,
    coverageState: coverage.state,
    reorderPoint,
    inventoryPosition,
    theoreticalMaxStock: theoreticalMax.value,
    theoreticalMaxStockSource: theoreticalMax.source,
    stockStatus,
  }
}

/**
 * Pure demand planning engine combining verified usable stock, non-overlapping reservations,
 * eligible open inbound orders, production plans, approved BOM/recipes, and approved norms.
 */
export function buildSupplyDemandPlanFromData(params: {
  todayStr: string
  needDate?: string
  products: Array<{
    id: number
    name: string
    type: string
    unit: string
    category?: string | null
    isActive: boolean
    minStockLevel?: number | null
    maxStorageDays?: number | null
    shelfLifeDays?: number | null
    maxRecommendedStock?: number | null
  }>
  inventoryItems: Array<{
    canonicalId: string
    productId?: number | null
    name: string
    category: 'PRIMARY' | 'SECONDARY'
    unit: string
    endStock: number | null
    weeklyAvg: number | null
    consumptionDiagnostics?: { reliable?: boolean }
    configuration?: {
      minStockLevel?: number | null
      maxStorageDays?: number | null
      shelfLifeDays?: number | null
      maxRecommendedStock?: number | null
    } | null
  }>
  batches: Array<{
    productId: number
    quantity: number
    qcStatus: string
    expirationDate?: Date | string | null
  }>
  productionPlans: DailyProductionPlanRecord[]
  approvedRecipes: Array<{
    id: number
    outputProductId: number
    version: number
    baseYieldQty: number
    isApproved: boolean
    ingredients: Array<{
      inputProductId: number
      requiredQty: number
      tolerancePercent?: number | null
    }>
  }>
  openPoLines: Array<{
    productId: number
    openQuantity: number
    expectedDate: string | null
    unit: string
  }>
  openPrQtyByProduct?: Map<number, number>
  normsByProductId: Record<number, SupplyPlanningNorm>
  translationCatalog?: ProductTranslationCatalogMap
}) {
  const recalculatedAt = new Date().toISOString()
  const todayStr = params.todayStr
  const needDate = params.needDate || todayStr

  // 1. Blocked / Rejected / Quarantine / Expired stock evidence from InventoryBatch
  const blockedByProductId = new Map<number, { qty: number; reasons: Set<string> }>()
  for (const b of params.batches) {
    if (!b.quantity || b.quantity <= 0) continue
    const expStr = b.expirationDate
      ? typeof b.expirationDate === 'string'
        ? b.expirationDate.slice(0, 10)
        : tashkentDate(new Date(b.expirationDate))
      : null
    const isExpiredByNeedDate = Boolean(expStr && expStr <= needDate)
    const isBlockedQc = b.qcStatus !== 'APPROVED'

    if (isBlockedQc || isExpiredByNeedDate) {
      const cur = blockedByProductId.get(b.productId) || { qty: 0, reasons: new Set<string>() }
      cur.qty = roundTo(dec(cur.qty).plus(dec(b.quantity)).toNumber(), 4)
      if (isBlockedQc) cur.reasons.add(`QC:${b.qcStatus}`)
      if (isExpiredByNeedDate) cur.reasons.add(`EXPIRED_BY_${needDate}`)
      blockedByProductId.set(b.productId, cur)
    }
  }

  // Map inventory items by canonicalId & productId
  const invByCanonical = new Map<string, (typeof params.inventoryItems)[number]>()
  for (const item of params.inventoryItems) {
    invByCanonical.set(item.canonicalId, item)
  }

  // Group open PO inbound eligible on or before a target date (allocated monotonically so never double-counted)
  const inboundPoolByProduct = new Map<number, Array<{ expectedDate: string | null; remaining: number }>>()
  for (const line of params.openPoLines) {
    if (line.openQuantity <= 0) continue
    const arr = inboundPoolByProduct.get(line.productId) || []
    arr.push({ expectedDate: line.expectedDate, remaining: line.openQuantity })
    arr.sort((a, b) => (a.expectedDate || '9999-12-31').localeCompare(b.expectedDate || '9999-12-31'))
    inboundPoolByProduct.set(line.productId, arr)
  }

  // Build recipes lookup by outputProductId (latest approved version)
  const recipeByOutputId = new Map<number, (typeof params.approvedRecipes)[number]>()
  for (const r of params.approvedRecipes) {
    if (!r.isApproved) continue
    const prev = recipeByOutputId.get(r.outputProductId)
    if (!prev || r.version > prev.version) {
      recipeByOutputId.set(r.outputProductId, r)
    }
  }

  // Explode active future/current Daily Production Plans into chronologically sorted raw demands
  interface ExplodedDemand {
    demandKey: string
    needDate: string
    rawProductId: number
    plannedFinishedQty: number
    planVersionRef: string
    bomQtyPerUnit: number | null
    bomIncludesLoss: boolean
    bomSource: SupplyDemandRow['bomSource']
  }

  const explodedDemands: ExplodedDemand[] = []
  const activePlans = params.productionPlans
    .filter((p) => p.status === 'ACTIVE' && p.planDate >= todayStr && p.planDate <= needDate && p.plannedQuantity > 0)
    .sort((a, b) => a.planDate.localeCompare(b.planDate))

  for (const plan of activePlans) {
    const recipe = recipeByOutputId.get(plan.productId)
    if (recipe && recipe.ingredients.length > 0 && recipe.baseYieldQty > 0) {
      for (const ing of recipe.ingredients) {
        const bomQtyPerUnit = dec(ing.requiredQty).div(dec(recipe.baseYieldQty)).toNumber()
        explodedDemands.push({
          demandKey: `PLAN:${plan.id}:ING:${ing.inputProductId}`,
          needDate: plan.planDate,
          rawProductId: ing.inputProductId,
          plannedFinishedQty: plan.plannedQuantity,
          planVersionRef: `${plan.id} (BOM v${recipe.version})`,
          bomQtyPerUnit,
          bomIncludesLoss: Boolean(params.normsByProductId[ing.inputProductId]?.bomIncludesLoss),
          bomSource: 'APPROVED_RECIPE',
        })
      }
    } else {
      // Single-material correspondence if configured in approved planning norms
      explodedDemands.push({
        demandKey: `PLAN:${plan.id}:PROD:${plan.productId}`,
        needDate: plan.planDate,
        rawProductId: plan.productId,
        plannedFinishedQty: plan.plannedQuantity,
        planVersionRef: `${plan.id}`,
        bomQtyPerUnit: null,
        bomIncludesLoss: Boolean(params.normsByProductId[plan.productId]?.bomIncludesLoss),
        bomSource:
          params.normsByProductId[plan.productId]?.approvedYieldFraction != null
            ? 'APPROVED_NORM'
            : 'SINGLE_PRODUCT_UNCONFIGURED',
      })
    }
  }

  // Track cumulative stock reservations per rawProductId across chronological demands
  const reservedCumulativeByProduct = new Map<number, number>()
  const demandsByRawProduct = new Map<number, ExplodedDemand[]>()
  for (const d of explodedDemands) {
    const arr = demandsByRawProduct.get(d.rawProductId) || []
    arr.push(d)
    demandsByRawProduct.set(d.rawProductId, arr)
  }

  const rawProducts = params.products.filter((p) => p.isActive && p.type !== 'FINISHED_GOOD')
  const rows: SupplyDemandRow[] = []

  const consumeInboundUpTo = (productId: number, targetDate: string, maxNeeded: number): number => {
    const pool = inboundPoolByProduct.get(productId) || []
    let taken = 0
    for (const slot of pool) {
      if (slot.remaining <= 0) continue
      if (slot.expectedDate && slot.expectedDate > targetDate) continue
      if (maxNeeded <= 0) break
      const alloc = Math.min(slot.remaining, maxNeeded - taken)
      if (alloc > 0) {
        slot.remaining = roundTo(dec(slot.remaining).minus(dec(alloc)).toNumber(), 4)
        taken = roundTo(dec(taken).plus(dec(alloc)).toNumber(), 4)
      }
      if (taken >= maxNeeded) break
    }
    return taken
  }

  const peekTotalEligibleInbound = (productId: number, targetDate: string): number => {
    const pool = inboundPoolByProduct.get(productId) || []
    return roundTo(
      pool
        .filter((s) => !s.expectedDate || s.expectedDate <= targetDate)
        .reduce((acc, s) => dec(acc).plus(dec(s.remaining)).toNumber(), 0),
      4
    )
  }

  for (const prod of rawProducts) {
    const meta = resolveProductMeta(prod.name)
    const inv = invByCanonical.get(meta.canonicalId)
    const norm = params.normsByProductId[prod.id]
    const names = resolveAllProductNames({
      productId: prod.id,
      rawName: prod.name,
      catalogMap: params.translationCatalog,
    })

    const blockedInfo = blockedByProductId.get(prod.id)
    const blockedQty = blockedInfo?.qty || 0
    const blockedReason = blockedInfo && blockedInfo.reasons.size > 0 ? [...blockedInfo.reasons].join(', ') : null

    // Verify stock: subtract blocked/expired batches only when verified onHand exists
    let rawOnHand = inv?.endStock ?? null
    if (rawOnHand !== null && blockedQty > 0) {
      rawOnHand = roundTo(Math.max(0, dec(rawOnHand).minus(dec(blockedQty)).toNumber()), 4)
    }

    const safetyStock =
      norm?.approvedSafetyStock ??
      inv?.configuration?.minStockLevel ??
      prod.minStockLevel ??
      null
    const leadTimeDays = norm?.approvedLeadTimeDays ?? null
    const maxStorageDays =
      norm?.approvedMaxStorageDays ??
      inv?.configuration?.maxStorageDays ??
      prod.maxStorageDays ??
      null
    const shelfLifeDays = norm?.shelfLifeDays ?? inv?.configuration?.shelfLifeDays ?? prod.shelfLifeDays ?? null
    const approvedMaxRec = inv?.configuration?.maxRecommendedStock ?? prod.maxRecommendedStock ?? null
    const unit = normalizeWarehouseUnit(inv?.unit || prod.unit || meta.unit)
    const category: 'PRIMARY' | 'SECONDARY' =
      inv?.category === 'SECONDARY' || meta.category === 'SECONDARY' ? 'SECONDARY' : 'PRIMARY'

    const prodDemands = demandsByRawProduct.get(prod.id) || []

    if (prodDemands.length === 0) {
      const eligibleInbound = peekTotalEligibleInbound(prod.id, needDate)
      const reorder = calculateReorderMetrics({
        usableStock: rawOnHand,
        blockedOrExpiredQty: blockedQty,
        hasBlockedStock: blockedQty > 0,
        eligibleOpenInbound: eligibleInbound,
        verifiedWeeklyConsumption: inv?.weeklyAvg ?? null,
        consumptionReliable: inv?.consumptionDiagnostics?.reliable,
        approvedLeadTimeDays: leadTimeDays,
        safetyStock,
        minStockLevel: prod.minStockLevel ?? null,
        approvedStorageDays: maxStorageDays ?? shelfLifeDays,
        approvedMaxRecommendedStock: approvedMaxRec,
      })

      // If no production plan demand exists, still expose ROP breach need if ROP is configured & reliable
      let ropPurchaseNeed: number | null = null
      let hasReliableRec = false
      let recReason: string | null = activePlans.length === 0 ? 'NO_PRODUCTION_PLAN' : 'NO_PLAN_FOR_PRODUCT'
      if (
        reorder.reorderPoint !== null &&
        reorder.inventoryPosition !== null &&
        rawOnHand !== null &&
        rawOnHand >= 0
      ) {
        hasReliableRec = true
        recReason = 'ROP_POLICY'
        ropPurchaseNeed =
          reorder.inventoryPosition <= reorder.reorderPoint
            ? roundTo(Math.max(0, dec(reorder.reorderPoint).minus(dec(reorder.inventoryPosition)).toNumber()), 2)
            : 0
      }

      rows.push({
        demandKey: `ROP:${prod.id}:${needDate}`,
        productId: prod.id,
        canonicalId: meta.canonicalId,
        nameUz: names.uz,
        nameRu: names.ru,
        nameEn: names.en,
        category,
        unit,
        needDate,
        plannedFinishedQty: null,
        planVersionRef: null,
        approvedYieldFraction: norm?.approvedYieldFraction ?? null,
        bomSource: 'NONE',
        grossRequirement: null,
        verifiedUsableOnHand: rawOnHand,
        blockedOrExpiredQty: blockedQty,
        blockedReason,
        reservedForOtherDemand: 0,
        usableStockAfterReservations: rawOnHand,
        confirmedInboundDueByNeedDate: eligibleInbound,
        targetSafetyStock: safetyStock,
        netPurchaseNeed: ropPurchaseNeed,
        hasReliableRecommendation: hasReliableRec,
        reliabilityReason: recReason,
        avgWeeklyConsumption: inv?.weeklyAvg != null ? roundTo(inv.weeklyAvg, 2) : null,
        avgDailyConsumption: reorder.avgDailyConsumption,
        stockCoverageDays: reorder.stockCoverageDays,
        approvedLeadTimeDays: leadTimeDays,
        approvedMaxStorageDays: maxStorageDays,
        reorderPoint: reorder.reorderPoint,
        inventoryPosition: reorder.inventoryPosition,
        theoreticalMaxStock: reorder.theoreticalMaxStock,
        theoreticalMaxStockSource: reorder.theoreticalMaxStockSource,
        stockStatus: reorder.stockStatus,
        existingOpenPrQty: params.openPrQtyByProduct?.get(prod.id) || 0,
        sourceSummary:
          inv
            ? `Zaxira hisoboti (${needDate})`
            : 'Tasdiqlangan qoldiq ma’lumoti mavjud emas',
      })
      continue
    }

    for (const demand of prodDemands) {
      const grossReq = calculateRawRequirement({
        plannedFinishedQty: demand.plannedFinishedQty,
        approvedYieldFraction: norm?.approvedYieldFraction ?? null,
        bomQtyPerUnit: demand.bomQtyPerUnit,
        bomIncludesLoss: demand.bomIncludesLoss,
      })

      const priorReserved = reservedCumulativeByProduct.get(prod.id) || 0
      const eligibleInboundForDemand =
        grossReq !== null
          ? consumeInboundUpTo(
              prod.id,
              demand.needDate,
              grossReq + (safetyStock || 0)
            )
          : peekTotalEligibleInbound(prod.id, demand.needDate)

      const netCalc = calculateNetPurchaseNeed({
        grossRequirement: grossReq,
        targetSafetyStock: safetyStock,
        verifiedUsableOnHand: rawOnHand,
        reservationsForOtherDemand: priorReserved,
        confirmedInboundDueByNeedDate: eligibleInboundForDemand,
      })

      // Reserve the satisfied portion so later dates do not double-count usable stock
      if (grossReq !== null && netCalc.usableStock !== null && netCalc.usableStock > 0) {
        const consumedFromStock = Math.min(netCalc.usableStock, grossReq)
        reservedCumulativeByProduct.set(
          prod.id,
          roundTo(dec(priorReserved).plus(dec(consumedFromStock)).toNumber(), 4)
        )
      }

      const reorder = calculateReorderMetrics({
        usableStock: netCalc.usableStock,
        blockedOrExpiredQty: blockedQty,
        hasBlockedStock: blockedQty > 0,
        eligibleOpenInbound: eligibleInboundForDemand,
        verifiedWeeklyConsumption: inv?.weeklyAvg ?? null,
        consumptionReliable: inv?.consumptionDiagnostics?.reliable,
        approvedLeadTimeDays: leadTimeDays,
        safetyStock,
        minStockLevel: prod.minStockLevel ?? null,
        approvedStorageDays: maxStorageDays ?? shelfLifeDays,
        approvedMaxRecommendedStock: approvedMaxRec,
      })

      rows.push({
        demandKey: demand.demandKey,
        productId: prod.id,
        canonicalId: meta.canonicalId,
        nameUz: names.uz,
        nameRu: names.ru,
        nameEn: names.en,
        category,
        unit,
        needDate: demand.needDate,
        plannedFinishedQty: demand.plannedFinishedQty,
        planVersionRef: demand.planVersionRef,
        approvedYieldFraction: norm?.approvedYieldFraction ?? null,
        bomSource: demand.bomSource,
        grossRequirement: grossReq,
        verifiedUsableOnHand: rawOnHand,
        blockedOrExpiredQty: blockedQty,
        blockedReason,
        reservedForOtherDemand: priorReserved,
        usableStockAfterReservations: netCalc.usableStock,
        confirmedInboundDueByNeedDate: eligibleInboundForDemand,
        targetSafetyStock: safetyStock,
        netPurchaseNeed: netCalc.netPurchaseNeed,
        hasReliableRecommendation: netCalc.isReliable,
        reliabilityReason: netCalc.reason,
        avgWeeklyConsumption: inv?.weeklyAvg != null ? roundTo(inv.weeklyAvg, 2) : null,
        avgDailyConsumption: reorder.avgDailyConsumption,
        stockCoverageDays: reorder.stockCoverageDays,
        approvedLeadTimeDays: leadTimeDays,
        approvedMaxStorageDays: maxStorageDays,
        reorderPoint: reorder.reorderPoint,
        inventoryPosition: reorder.inventoryPosition,
        theoreticalMaxStock: reorder.theoreticalMaxStock,
        theoreticalMaxStockSource: reorder.theoreticalMaxStockSource,
        stockStatus: reorder.stockStatus,
        existingOpenPrQty: params.openPrQtyByProduct?.get(prod.id) || 0,
        sourceSummary: `Reja ${demand.planVersionRef}`,
      })
    }
  }

  return {
    recalculatedAt,
    todayStr,
    needDate,
    dependencyStatus: {
      hasProductionPlans: activePlans.length > 0,
      activePlanCount: activePlans.length,
      approvedRecipesCount: params.approvedRecipes.filter((r) => r.isApproved).length,
      configuredNormsCount: Object.keys(params.normsByProductId).length,
      needsBusinessConfirmation: [
        ...(Object.values(params.normsByProductId).length === 0 ? ['APPROVED_YIELD_AND_LEAD_TIME'] : []),
        ...(activePlans.length === 0 ? ['DAILY_PRODUCTION_PLANS'] : []),
      ],
    },
    rows,
  }
}

export async function loadSupplyDemandPlan(params?: { needDate?: string }) {
  const todayStr = tashkentDate()
  const needDate = params?.needDate && /^\d{4}-\d{2}-\d{2}$/.test(params.needDate) ? params.needDate : todayStr
  const period = resolveReportPeriod({ period: 'month' })

  const [
    products,
    invReport,
    batches,
    productionPlans,
    approvedRecipes,
    purchaseOrders,
    legacyOrders,
    normsByProductId,
    translationCatalog,
  ] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        type: true,
        unit: true,
        category: true,
        isActive: true,
        minStockLevel: true,
        maxStorageDays: true,
        shelfLifeDays: true,
        maxRecommendedStock: true,
      },
      orderBy: { name: 'asc' },
    }),
    loadInventoryReport(period),
    prisma.inventoryBatch.findMany({
      where: { quantity: { gt: 0 } },
      select: { productId: true, quantity: true, qcStatus: true, expirationDate: true },
    }),
    loadDailyProductionPlans(),
    prisma.recipe.findMany({
      where: { isApproved: true },
      include: { ingredients: true },
    }),
    prisma.purchaseOrder.findMany({
      where: { status: { in: ['APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED'] } },
      include: { items: true },
    }),
    prisma.order.findMany({
      where: { status: { in: ['PENDING', 'PARTIAL', 'DELAYED', 'IN_TRANSIT'] } },
      select: {
        productId: true,
        quantity: true,
        acceptedQuantity: true,
        expectedDate: true,
        unit: true,
      },
    }),
    loadSupplyPlanningNorms(),
    loadProductTranslationCatalog(),
  ])

  const openPoLines: Array<{ productId: number; openQuantity: number; expectedDate: string | null; unit: string }> = []
  for (const po of purchaseOrders) {
    const expStr = po.expectedDate ? tashkentDate(new Date(po.expectedDate)) : null
    for (const item of po.items) {
      if (item.quantity > 0) {
        openPoLines.push({
          productId: item.productId,
          openQuantity: item.quantity,
          expectedDate: expStr,
          unit: 'kg',
        })
      }
    }
  }
  for (const ord of legacyOrders) {
    const open = Math.max(0, (ord.quantity || 0) - (ord.acceptedQuantity || 0))
    if (open > 0) {
      openPoLines.push({
        productId: ord.productId,
        openQuantity: open,
        expectedDate: ord.expectedDate ? tashkentDate(new Date(ord.expectedDate)) : null,
        unit: ord.unit || 'kg',
      })
    }
  }

  return buildSupplyDemandPlanFromData({
    todayStr,
    needDate,
    products,
    inventoryItems: invReport.items,
    batches,
    productionPlans,
    approvedRecipes,
    openPoLines,
    normsByProductId,
    translationCatalog,
  })
}
