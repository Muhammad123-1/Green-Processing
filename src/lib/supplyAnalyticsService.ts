import { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import {
  extractDeduplicatedPurchaseReceipts,
  calculateProductPriceAnalytics,
  NormalizedPurchaseReceipt,
} from './priceAnalyticsService'
import { loadSupplyDemandPlan, loadSupplyPlanningNorms, SupplyPlanningNorm } from './supplyDemandService'
import {
  loadPurchaseOrdersEnriched,
  loadPurchaseRequests,
  loadSupplierProductCatalog,
} from './supplyProcurementService'
import { resolveProductMeta } from './productTaxonomy'
import { resolveAllProductNames } from './productI18n'
import { loadProductTranslationCatalog } from './productTranslationsStore'
import { normalizedName } from './inventoryEvidence'
import { realNumber } from './inventoryReport'
import { tashkentDate } from './reportPeriod'

export const SUPPLY_BUDGET_KEY = 'SUPPLY_BUDGET_V1'

export interface SupplyBudgetEntry {
  key: string // `${periodKey}::${currency}::${scope}`
  periodKey: string // YYYY or YYYY-MM
  currency: string
  scope: string
  approvedAmount: number
  approvedBy: string
  notes: string | null
  updatedAt: string
}

const dec = (n: number) => new Prisma.Decimal(String(n))
const roundTo = (n: number, places = 2) => dec(n).toDecimalPlaces(places).toNumber()

/**
 * Computes OTD & OTIF, Lead Time, and Fill Rate strictly per consistent line-level policy:
 * - Excludes CANCELLED orders and lines whose expectedDate > todayStr (not due yet) unless already delivered.
 * - Includes overdue open lines in denominator (never hidden!).
 * - Zero denominator strictly returns null.
 */
export function calculatePoDeliveryKpis(params: {
  todayStr: string
  lines: Array<{
    poStatus: string
    expectedDate: string | null
    orderedAt: string | null // approvedAt || orderDate
    orderedQuantity: number
    acceptedQuantity: number
    rejectedQuantity: number
    cancelledQuantity: number
    lastReceiptDate: string | null
  }>
}) {
  let eligibleForOtdTotal = 0
  let otdHit = 0
  let otifHit = 0
  let sumOrderedForFill = 0
  let sumAcceptedForFill = 0
  const leadTimesDays: number[] = []

  for (const line of params.lines) {
    if (line.poStatus === 'CANCELLED' || line.poStatus === 'DRAFT') continue
    const netOrdered = Math.max(0, dec(line.orderedQuantity).minus(dec(line.cancelledQuantity)).toNumber())
    if (netOrdered <= 0) continue

    const isReceived = line.acceptedQuantity > 0 && line.lastReceiptDate
    const duePassed = Boolean(line.expectedDate && line.expectedDate <= params.todayStr)

    // Evaluate OTD/OTIF on due lines or lines already delivered
    if (line.expectedDate && (duePassed || isReceived)) {
      eligibleForOtdTotal += 1
      const arrivedOnOrBeforeDue = Boolean(line.lastReceiptDate && line.lastReceiptDate <= line.expectedDate)
      if (arrivedOnOrBeforeDue) {
        otdHit += 1
        if (line.acceptedQuantity + 0.0001 >= netOrdered && line.rejectedQuantity === 0) {
          otifHit += 1
        }
      }
    }

    if (isReceived || duePassed) {
      sumOrderedForFill = dec(sumOrderedForFill).plus(dec(netOrdered)).toNumber()
      sumAcceptedForFill = dec(sumAcceptedForFill).plus(dec(Math.min(netOrdered, line.acceptedQuantity))).toNumber()
    }

    if (line.orderedAt && line.lastReceiptDate && line.lastReceiptDate >= line.orderedAt) {
      const d1 = new Date(`${line.orderedAt}T00:00:00Z`).getTime()
      const d2 = new Date(`${line.lastReceiptDate}T00:00:00Z`).getTime()
      const diffDays = Math.round((d2 - d1) / 86400000)
      if (Number.isFinite(diffDays) && diffDays >= 0) {
        leadTimesDays.push(diffDays)
      }
    }
  }

  return {
    eligibleLinesCount: eligibleForOtdTotal,
    otdRatePercent:
      eligibleForOtdTotal > 0 ? roundTo(dec(otdHit).div(eligibleForOtdTotal).times(100).toNumber(), 2) : null,
    otifRatePercent:
      eligibleForOtdTotal > 0 ? roundTo(dec(otifHit).div(eligibleForOtdTotal).times(100).toNumber(), 2) : null,
    fillRatePercent:
      sumOrderedForFill > 0 ? roundTo(dec(sumAcceptedForFill).div(dec(sumOrderedForFill)).times(100).toNumber(), 2) : null,
    avgLeadTimeDays:
      leadTimesDays.length > 0
        ? roundTo(leadTimesDays.reduce((s, v) => s + v, 0) / leadTimesDays.length, 2)
        : null,
    leadTimeSampleCount: leadTimesDays.length,
  }
}

/**
 * Pure ABC calculation ordered descending by verified purchase value in a single currency.
 * Marks thresholds as UNCONFIRMED_POLICY so unapproved rules are never presented as official policy.
 */
export function calculateAbcAnalysis(
  items: Array<{
    canonicalId: string
    productId: number | null
    nameUz: string
    nameRu: string
    nameEn: string
    unit: string
    verifiedValue: number
    acceptedQty: number
    pricedQty: number
    docCount: number
  }>,
  thresholds = { aCutoffPercent: 80, bCutoffPercent: 95, isPolicyApproved: false }
) {
  const valid = items.filter((i) => i.verifiedValue > 0).sort((a, b) => b.verifiedValue - a.verifiedValue)
  const totalValue = valid.reduce((s, i) => dec(s).plus(dec(i.verifiedValue)).toNumber(), 0)
  let cumulative = 0

  const rows = valid.map((item, idx) => {
    const sharePercent = totalValue > 0 ? roundTo(dec(item.verifiedValue).div(dec(totalValue)).times(100).toNumber(), 2) : 0
    cumulative = dec(cumulative).plus(dec(item.verifiedValue)).toNumber()
    const cumulativePercent = totalValue > 0 ? roundTo(dec(cumulative).div(dec(totalValue)).times(100).toNumber(), 2) : 0

    let abcClass: 'A' | 'B' | 'C' = 'C'
    if (cumulativePercent <= thresholds.aCutoffPercent || idx === 0) abcClass = 'A'
    else if (cumulativePercent <= thresholds.bCutoffPercent) abcClass = 'B'

    return {
      ...item,
      rank: idx + 1,
      verifiedValue: roundTo(item.verifiedValue, 2),
      sharePercent,
      cumulativePercent,
      abcClass,
    }
  })

  return {
    totalVerifiedValue: roundTo(totalValue, 2),
    currency: 'UZS',
    thresholdPolicyStatus: thresholds.isPolicyApproved ? 'APPROVED_POLICY' : 'WAITING_FOR_BUSINESS_CONFIRMATION',
    thresholds: { aCutoffPercent: thresholds.aCutoffPercent, bCutoffPercent: thresholds.bCutoffPercent },
    rows,
  }
}

export async function loadSupplyBudgets(): Promise<Record<string, SupplyBudgetEntry>> {
  try {
    const row = await prisma.setting.findUnique({ where: { key: SUPPLY_BUDGET_KEY }, select: { value: true } })
    if (!row?.value) return {}
    return JSON.parse(row.value)
  } catch {
    return {}
  }
}

export async function saveSupplyBudget(
  entry: Omit<SupplyBudgetEntry, 'key' | 'updatedAt' | 'approvedBy'>,
  actor: { id?: number | null; name: string }
): Promise<SupplyBudgetEntry> {
  if (!Number.isFinite(entry.approvedAmount) || entry.approvedAmount < 0) {
    throw new Error('INVALID_BUDGET_AMOUNT')
  }
  const key = `${entry.periodKey}::${entry.currency.toUpperCase()}::${entry.scope || 'ALL'}`
  const existing = await loadSupplyBudgets()
  const prev = existing[key]
  const next: SupplyBudgetEntry = {
    ...entry,
    key,
    currency: entry.currency.toUpperCase(),
    scope: entry.scope || 'ALL',
    approvedAmount: roundTo(entry.approvedAmount, 2),
    approvedBy: actor.name,
    updatedAt: new Date().toISOString(),
  }
  existing[key] = next

  await prisma.$transaction(async (tx) => {
    await tx.setting.upsert({
      where: { key: SUPPLY_BUDGET_KEY },
      create: { key: SUPPLY_BUDGET_KEY, value: JSON.stringify(existing), category: 'supply' },
      update: { value: JSON.stringify(existing), category: 'supply' },
    })
    await tx.auditLog.create({
      data: {
        tableName: 'SupplyBudget',
        operation: prev ? 'UPDATE' : 'INSERT',
        oldValues: prev ? JSON.stringify(prev) : null,
        newValues: JSON.stringify({ key, actorName: actor.name, updated: next }),
        changedByUserId: actor.id ?? null,
      },
    })
  })

  return next
}

/**
 * Loads complete read-only Supply Performance, Receipts, ABC, Supplier Comparison, Finance Buckets & Drill-Down.
 */
export async function loadSupplyAnalyticsData(params: {
  from?: string
  to?: string
  productId?: number | null
  canonicalId?: string | null
  supplierId?: number | null
}) {
  const todayStr = tashkentDate()
  const from = params.from && /^\d{4}-\d{2}-\d{2}$/.test(params.from) ? params.from : ''
  const to = params.to && /^\d{4}-\d{2}-\d{2}$/.test(params.to) && params.to <= todayStr ? params.to : todayStr
  const inRange = (d: string) => Boolean(d && (!from || d >= from) && d <= to && d <= todayStr)

  const [
    suppliers,
    products,
    arrivals,
    acts,
    inspections,
    pos,
    prs,
    supplierCatalog,
    normsByProduct,
    translationCatalog,
    invoices,
    expenseTx,
    budgets,
  ] = await Promise.all([
    prisma.supplier.findMany({
      where: { isActive: true },
      select: { id: true, name: true, shortName: true, phone: true, email: true, address: true, category: true, certificate: true, qaRequirements: true, auditSchedule: true },
      orderBy: { name: 'asc' },
    }),
    prisma.product.findMany({
      where: { isActive: true },
      select: { id: true, name: true, unit: true, category: true, type: true },
    }),
    prisma.shopArrival.findMany({ orderBy: [{ date: 'desc' }, { id: 'desc' }] }),
    prisma.incomingRawMaterialAct.findMany({ orderBy: { actDate: 'desc' } }),
    prisma.inspection.findMany({ include: { supplier: true, product: true } }),
    loadPurchaseOrdersEnriched(todayStr),
    loadPurchaseRequests(),
    loadSupplierProductCatalog(),
    loadSupplyPlanningNorms(),
    loadProductTranslationCatalog(),
    prisma.invoice.findMany({ where: { type: 'PURCHASE_INVOICE' }, include: { purchaseOrder: true } }),
    prisma.transaction.findMany({ where: { type: 'EXPENSE' }, orderBy: { date: 'desc' } }),
    loadSupplyBudgets(),
  ])

  const allReceipts = extractDeduplicatedPurchaseReceipts({
    arrivals,
    acts,
    productsCatalog: products,
    todayStr,
  })
  const periodReceipts = allReceipts.filter((r) => inRange(r.date))

  // Group supplier metrics (combining historical verified receipts + acts + POs + inspections)
  const supplierById = new Map<number, (typeof suppliers)[number]>(suppliers.map((s) => [s.id, s]))
  const resolveSupplierMatchId = (rawName: string | null | undefined): number | null => {
    const n = normalizedName(rawName)
    if (!n) return null
    const exact = suppliers.find((s) => normalizedName(s.name) === n || normalizedName(s.shortName) === n)
    if (exact) return exact.id
    const partial = suppliers.find((s) => n.includes(normalizedName(s.name)) || normalizedName(s.name).includes(n))
    return partial ? partial.id : null
  }

  // Filter receipts by supplierId / product if requested
  const targetSupplier = params.supplierId ? supplierById.get(params.supplierId) : null
  const filteredReceipts = periodReceipts.filter((r) => {
    if (params.canonicalId && r.canonicalId !== params.canonicalId) return false
    if (params.productId && r.productId !== params.productId) return false
    if (params.supplierId && targetSupplier) {
      const mId = resolveSupplierMatchId(r.supplierName)
      if (mId !== params.supplierId) return false
    }
    return true
  })

  // Ratio-of-sums incoming defect metrics per supplier from real acts & inspections
  const defectBySupplier = new Map<number, { accepted: number; rejected: number; actsCount: number }>()
  for (const act of acts) {
    if (!inRange(act.actDate)) continue
    const supId = resolveSupplierMatchId(act.supplierName)
    if (!supId) continue
    const qty = realNumber(act.warehouseKg) || 0
    if (qty <= 0) continue
    const acc = act.decisionRating >= 4 ? qty : 0
    const rej = act.decisionRating === 2 ? qty : 0
    if (acc + rej <= 0) continue
    const prev = defectBySupplier.get(supId) || { accepted: 0, rejected: 0, actsCount: 0 }
    prev.accepted = dec(prev.accepted).plus(dec(acc)).toNumber()
    prev.rejected = dec(prev.rejected).plus(dec(rej)).toNumber()
    prev.actsCount += 1
    defectBySupplier.set(supId, prev)
  }
  for (const insp of inspections) {
    const dt = tashkentDate(new Date(insp.inspectionDate))
    if (!inRange(dt)) continue
    if (insp.status === 'PENDING') continue // do not mix unverified inspection into finalized rate
    const acc = realNumber(insp.acceptedQuantity ?? insp.quantity) || 0
    const rej = realNumber(insp.rejectedQuantity) || 0
    if (acc + rej <= 0) continue
    const prev = defectBySupplier.get(insp.supplierId) || { accepted: 0, rejected: 0, actsCount: 0 }
    prev.accepted = dec(prev.accepted).plus(dec(acc)).toNumber()
    prev.rejected = dec(prev.rejected).plus(dec(rej)).toNumber()
    prev.actsCount += 1
    defectBySupplier.set(insp.supplierId, prev)
  }

  const totalPeriodVerifiedValueUzs = periodReceipts
    .filter((r) => r.hasVerifiedPrice && r.totalValue != null)
    .reduce((s, r) => dec(s).plus(dec(r.totalValue!)).toNumber(), 0)

  const supplierCards = suppliers.map((sup) => {
    const supReceipts = periodReceipts.filter((r) => resolveSupplierMatchId(r.supplierName) === sup.id)
    const pricedReceipts = supReceipts.filter((r) => r.hasVerifiedPrice && r.totalValue != null)
    const verifiedSpendUzs = roundTo(
      pricedReceipts.reduce((s, r) => dec(s).plus(dec(r.totalValue!)).toNumber(), 0),
      2
    )
    const pricedQtyKg = pricedReceipts
      .filter((r) => r.unit === 'kg')
      .reduce((s, r) => dec(s).plus(dec(r.quantity)).toNumber(), 0)
    const totalQtyKg = supReceipts
      .filter((r) => r.unit === 'kg')
      .reduce((s, r) => dec(s).plus(dec(r.quantity)).toNumber(), 0)
    const weightedAvgPriceKg =
      pricedQtyKg > 0
        ? roundTo(
            pricedReceipts
              .filter((r) => r.unit === 'kg')
              .reduce((s, r) => dec(s).plus(dec(r.totalValue!)).toNumber(), 0) / pricedQtyKg,
            2
          )
        : null

    const defStats = defectBySupplier.get(sup.id)
    const inspDenom = defStats ? dec(defStats.accepted).plus(dec(defStats.rejected)).toNumber() : 0
    const incomingDefectRate =
      inspDenom > 0 ? roundTo(dec(defStats!.rejected).div(dec(inspDenom)).times(100).toNumber(), 2) : null

    const supPos = pos.filter((p: any) => p.supplierId === sup.id)
    const poLinesForKpi = supPos.flatMap((po: any) =>
      po.lines.map((l: any) => {
        const latestLinkDate = l.receiptLinks
          .map((rl: any) => rl.receiptDate)
          .sort()
          .slice(-1)[0] || null
        return {
          poStatus: po.status,
          expectedDate: po.expectedDate,
          orderedAt: po.approvedAt ? po.approvedAt.slice(0, 10) : po.orderDate,
          orderedQuantity: l.orderedQuantity,
          acceptedQuantity: l.acceptedQuantity,
          rejectedQuantity: l.rejectedQuantity,
          cancelledQuantity: l.cancelledQuantity,
          lastReceiptDate: latestLinkDate,
        }
      })
    )
    const deliveryKpis = calculatePoDeliveryKpis({ todayStr, lines: poLinesForKpi })

    const emergencyCount = supPos.filter((p: any) => p.status !== 'CANCELLED' && p.isEmergency).length
    const activePoCount = supPos.filter((p: any) => p.status !== 'CANCELLED').length
    const emergencyRatePercent =
      activePoCount > 0 ? roundTo(dec(emergencyCount).div(activePoCount).times(100).toNumber(), 2) : null

    // Purchase Price Variance vs approved baseline when available
    let ppvTotalUzs: number | null = null
    let ppvBaseCount = 0
    for (const r of pricedReceipts) {
      if (r.productId && normsByProduct[r.productId]?.approvedBaselinePrice != null) {
        const base = normsByProduct[r.productId].approvedBaselinePrice!
        const diff = dec(r.unitPrice!).minus(dec(base)).times(dec(r.quantity)).toNumber()
        ppvTotalUzs = roundTo((ppvTotalUzs || 0) + diff, 2)
        ppvBaseCount += 1
      }
    }

    const concentrationPercent =
      totalPeriodVerifiedValueUzs > 0 && verifiedSpendUzs > 0
        ? roundTo(dec(verifiedSpendUzs).div(dec(totalPeriodVerifiedValueUzs)).times(100).toNumber(), 2)
        : null

    const catalogItems = Object.values(supplierCatalog).filter((c: any) => c.supplierId === sup.id)
    const distinctProducts = [...new Set(supReceipts.map((r) => r.canonicalId))]

    return {
      id: sup.id,
      name: sup.name,
      shortName: sup.shortName,
      phone: sup.phone,
      email: sup.email,
      address: sup.address,
      category: sup.category,
      certificate: sup.certificate,
      qaRequirements: sup.qaRequirements,
      auditSchedule: sup.auditSchedule,
      catalogProductsCount: catalogItems.length,
      catalogEntries: catalogItems,
      suppliedCanonicalIds: distinctProducts,
      receiptsCount: supReceipts.length,
      pricedReceiptsCount: pricedReceipts.length,
      totalAcceptedKg: roundTo(totalQtyKg, 2),
      verifiedSpendUzs,
      weightedAvgPriceKg,
      priceCoveragePercent:
        totalQtyKg > 0 ? roundTo(dec(pricedQtyKg).div(dec(totalQtyKg)).times(100).toNumber(), 2) : null,
      incomingDefectRate,
      inspectedQty: inspDenom > 0 ? roundTo(inspDenom, 2) : null,
      rejectedQty: defStats ? roundTo(defStats.rejected, 2) : null,
      poCount: supPos.length,
      ...deliveryKpis,
      emergencyRatePercent,
      ppvTotalUzs: ppvBaseCount > 0 ? ppvTotalUzs : null,
      concentrationPercent,
    }
  })

  // ABC Analysis grouped by canonicalId + unit across verified UZS purchases
  const abcGroups = new Map<
    string,
    {
      canonicalId: string
      productId: number | null
      nameUz: string
      nameRu: string
      nameEn: string
      unit: string
      verifiedValue: number
      acceptedQty: number
      pricedQty: number
      docCount: number
    }
  >()
  for (const r of filteredReceipts) {
    const k = `${r.canonicalId}::${r.unit}`
    const names = resolveAllProductNames({
      productId: r.productId,
      rawName: r.productName,
      catalogMap: translationCatalog,
    })
    const prev = abcGroups.get(k) || {
      canonicalId: r.canonicalId,
      productId: r.productId,
      nameUz: names.uz,
      nameRu: names.ru,
      nameEn: names.en,
      unit: r.unit,
      verifiedValue: 0,
      acceptedQty: 0,
      pricedQty: 0,
      docCount: 0,
    }
    prev.acceptedQty = dec(prev.acceptedQty).plus(dec(r.quantity)).toNumber()
    prev.docCount += 1
    if (r.hasVerifiedPrice && r.totalValue != null) {
      prev.verifiedValue = dec(prev.verifiedValue).plus(dec(r.totalValue)).toNumber()
      prev.pricedQty = dec(prev.pricedQty).plus(dec(r.quantity)).toNumber()
    }
    abcGroups.set(k, prev)
  }
  const abcAnalysis = calculateAbcAnalysis([...abcGroups.values()])

  // Supplier comparison for selected product (same product, currency UZS, period)
  const supplierComparison = (() => {
    if (!params.canonicalId && !params.productId) return []
    const bySup = new Map<string, NormalizedPurchaseReceipt[]>()
    for (const r of filteredReceipts) {
      const supName = r.supplierName?.trim() || 'Noma’lum ta’minotchi'
      const arr = bySup.get(supName) || []
      arr.push(r)
      bySup.set(supName, arr)
    }
    return [...bySup.entries()].map(([supName, recs]) => {
      const mId = resolveSupplierMatchId(supName)
      const supCard = mId ? supplierCards.find((s: any) => s.id === mId) : null
      const priced = recs.filter((r) => r.hasVerifiedPrice && r.totalValue != null)
      const acceptedQty = recs.reduce((s, r) => dec(s).plus(dec(r.quantity)).toNumber(), 0)
      const pricedQty = priced.reduce((s, r) => dec(s).plus(dec(r.quantity)).toNumber(), 0)
      const verifiedValue = priced.reduce((s, r) => dec(s).plus(dec(r.totalValue!)).toNumber(), 0)
      return {
        supplierId: mId,
        supplierName: supName,
        currency: 'UZS',
        unit: recs[0]?.unit || 'kg',
        docCount: recs.length,
        acceptedQty: roundTo(acceptedQty, 2),
        pricedQty: roundTo(pricedQty, 2),
        verifiedValue: roundTo(verifiedValue, 2),
        weightedAvgPrice: pricedQty > 0 ? roundTo(verifiedValue / pricedQty, 2) : null,
        priceCoveragePercent: acceptedQty > 0 ? roundTo((pricedQty / acceptedQty) * 100, 2) : null,
        incomingDefectRate: supCard?.incomingDefectRate ?? null,
        avgLeadTimeDays: supCard?.avgLeadTimeDays ?? null,
        otifRatePercent: supCard?.otifRatePercent ?? null,
      }
    }).sort((a, b) => (a.weightedAvgPrice ?? Infinity) - (b.weightedAvgPrice ?? Infinity))
  })()

  // Finance separation (Commitments vs Received Value vs Invoices vs Paid Transactions vs Budget)
  const openPoCommitmentsByCurrency: Record<string, number> = {}
  for (const po of pos as any[]) {
    if (['APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED'].includes(po.status)) {
      const openAmt = po.lines.reduce(
        (s: number, l: any) => dec(s).plus(dec(l.openQuantity).times(dec(l.unitPrice))).toNumber(),
        0
      )
      openPoCommitmentsByCurrency[po.currency] = roundTo(
        (openPoCommitmentsByCurrency[po.currency] || 0) + openAmt,
        2
      )
    }
  }

  const periodInvoices = invoices.filter((inv) => inRange(tashkentDate(new Date(inv.issuedDate))))
  const invoicedTotal = roundTo(periodInvoices.reduce((s: number, i) => dec(s).plus(dec(i.totalAmount)).toNumber(), 0), 2)
  const invoicePaidTotal = roundTo(periodInvoices.reduce((s: number, i) => dec(s).plus(dec(i.paidAmount)).toNumber(), 0), 2)
  const periodPaidTx = expenseTx.filter((t) => inRange(tashkentDate(new Date(t.date))))
  const cashExpenseTotal = roundTo(periodPaidTx.reduce((s: number, t) => dec(s).plus(dec(t.amount)).toNumber(), 0), 2)

  // Overall defect KPI for period
  const overallAccepted = [...defectBySupplier.values()].reduce((s, d) => dec(s).plus(dec(d.accepted)).toNumber(), 0)
  const overallRejected = [...defectBySupplier.values()].reduce((s, d) => dec(s).plus(dec(d.rejected)).toNumber(), 0)
  const overallInspDenom = dec(overallAccepted).plus(dec(overallRejected)).toNumber()
  const overallIncomingDefectRate =
    overallInspDenom > 0 ? roundTo(dec(overallRejected).div(dec(overallInspDenom)).times(100).toNumber(), 2) : null

  // 3-Level Director Drilldown: Product -> POs & Receipt Batches -> Acts
  const drillDownByProduct = [...abcGroups.values()].map((g) => {
    const prodReceipts = filteredReceipts.filter((r) => r.canonicalId === g.canonicalId && r.unit === g.unit)
    const linkedPos = (pos as any[]).filter((po: any) => po.lines.some((l: any) => l.canonicalId === g.canonicalId))
    return {
      canonicalId: g.canonicalId,
      productId: g.productId,
      nameUz: g.nameUz,
      nameRu: g.nameRu,
      nameEn: g.nameEn,
      unit: g.unit,
      acceptedQty: roundTo(g.acceptedQty, 2),
      verifiedValue: roundTo(g.verifiedValue, 2),
      weightedAvgPrice: g.pricedQty > 0 ? roundTo(g.verifiedValue / g.pricedQty, 2) : null,
      pos: linkedPos.map((po: any) => ({
        poNumber: po.poNumber,
        supplierName: po.supplierName,
        status: po.status,
        orderDate: po.orderDate,
        expectedDate: po.expectedDate,
        currency: po.currency,
        totalAmount: po.totalAmount,
      })),
      operations: prodReceipts.slice(0, 100).map((r) => ({
        sourceRef: r.id,
        date: r.date,
        actNumber: r.actNumber,
        batchNumber: r.batchNumber,
        supplierName: r.supplierName,
        quantity: r.quantity,
        unit: r.unit,
        unitPrice: r.unitPrice,
        totalValue: r.totalValue,
        priceSource: r.priceSource,
      })),
    }
  })

  // Price Analytics preview for selected product (default Tomat or first product)
  const previewCanonicalId =
    params.canonicalId ||
    abcAnalysis.rows[0]?.canonicalId ||
    'prod_tomato'
  const priceSeries = calculateProductPriceAnalytics({
    receipts: allReceipts,
    productId: params.productId ?? null,
    canonicalId: previewCanonicalId,
    mode: 'year',
    year: Number(to.slice(0, 4)) || Number(todayStr.slice(0, 4)),
    todayStr,
  })

  return {
    period: { from: from || null, to, todayStr },
    kpis: {
      verifiedSpendUzs: roundTo(totalPeriodVerifiedValueUzs, 2),
      openPoCount: (pos as any[]).filter((p: any) => ['DRAFT', 'APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED'].includes(p.status)).length,
      overduePoCount: (pos as any[]).filter((p: any) => p.isOverdue).length,
      openPrCount: prs.filter((r: any) => ['DRAFT', 'SUBMITTED', 'APPROVED'].includes(r.status)).length,
      receivedByUnit: filteredReceipts.reduce<Record<string, number>>((acc, r) => {
        acc[r.unit] = roundTo((acc[r.unit] || 0) + r.quantity, 2)
        return acc
      }, {}),
      overallIncomingDefectRate,
      overallInspectedQty: roundTo(overallInspDenom, 2),
      overallRejectedQty: roundTo(overallRejected, 2),
      poDeliveryKpis: calculatePoDeliveryKpis({
        todayStr,
        lines: (pos as any[]).flatMap((po: any) =>
          po.lines.map((l: any) => ({
            poStatus: po.status,
            expectedDate: po.expectedDate,
            orderedAt: po.approvedAt ? po.approvedAt.slice(0, 10) : po.orderDate,
            orderedQuantity: l.orderedQuantity,
            acceptedQuantity: l.acceptedQuantity,
            rejectedQuantity: l.rejectedQuantity,
            cancelledQuantity: l.cancelledQuantity,
            lastReceiptDate: l.receiptLinks.map((rl: any) => rl.receiptDate).sort().slice(-1)[0] || null,
          }))
        ),
      }),
    },
    suppliers: supplierCards,
    abcAnalysis,
    supplierComparison,
    priceSeries,
    finance: {
      openPoCommitmentsByCurrency,
      verifiedReceiptValueUzs: roundTo(
        filteredReceipts.filter((r) => r.hasVerifiedPrice).reduce((s, r) => dec(s).plus(dec(r.totalValue || 0)).toNumber(), 0),
        2
      ),
      invoicedTotalUzs: invoicedTotal,
      invoicePaidTotalUzs: invoicePaidTotal,
      cashExpenseTransactionsTotalUzs: cashExpenseTotal,
      budgets: Object.values(budgets),
      invoices: periodInvoices.slice(0, 50),
    },
    drillDownByProduct,
  }
}

export async function buildSupplyOverviewWithAlerts(todayStr = tashkentDate()) {
  const demandPlan = await loadSupplyDemandPlan({ needDate: todayStr })
  const monthStart = `${todayStr.slice(0, 7)}-01`
  const analytics = await loadSupplyAnalyticsData({ from: monthStart, to: todayStr })
  const pos = await loadPurchaseOrdersEnriched(todayStr)
  const prs = await loadPurchaseRequests()
  const catalog = await loadSupplierProductCatalog()

  const alerts: Array<{
    code: string
    severity: 'HIGH' | 'MEDIUM' | 'INFO'
    titleUz: string
    titleRu: string
    titleEn: string
    detail: string
    ref?: string
  }> = []

  // 1. Overdue PO alerts
  for (const po of (pos as any[]).filter((p: any) => p.isOverdue)) {
    alerts.push({
      code: 'OVERDUE_PO',
      severity: 'HIGH',
      titleUz: `Kechikkan buyurtma: ${po.poNumber}`,
      titleRu: `Просроченный заказ: ${po.poNumber}`,
      titleEn: `Overdue PO: ${po.poNumber}`,
      detail: `${po.supplierName} • Reja sana: ${po.expectedDate}`,
      ref: po.poNumber,
    })
  }

  // 2. Approved demand purchase need & ROP breaches
  for (const row of demandPlan.rows) {
    if (row.hasReliableRecommendation && (row.netPurchaseNeed || 0) > 0) {
      alerts.push({
        code: 'PURCHASE_NEED',
        severity: row.stockStatus === 'OUT_OF_STOCK' || row.stockStatus === 'BLOCKED_ONLY' ? 'HIGH' : 'MEDIUM',
        titleUz: `Xarid zarurati: ${row.nameUz}`,
        titleRu: `Потребность в закупке: ${row.nameRu}`,
        titleEn: `Purchase need: ${row.nameEn}`,
        detail: `${row.netPurchaseNeed} ${row.unit} (${row.needDate})`,
        ref: row.demandKey,
      })
    }
    if (row.blockedOrExpiredQty > 0) {
      alerts.push({
        code: 'BLOCKED_OR_EXPIRING_STOCK',
        severity: 'MEDIUM',
        titleUz: `Bloklangan / muddati tugayotgan partiya: ${row.nameUz}`,
        titleRu: `Заблокировано / истекает срок: ${row.nameRu}`,
        titleEn: `Blocked / Expiring batch: ${row.nameEn}`,
        detail: `${row.blockedOrExpiredQty} ${row.unit} (${row.blockedReason || ''})`,
      })
    }
  }

  // 3. Over-delivery discrepancies
  for (const po of pos) {
    for (const line of po.lines) {
      if (line.discrepancyStatus === 'OVER_DELIVERED') {
        alerts.push({
          code: 'OVER_DELIVERY_DISCREPANCY',
          severity: 'MEDIUM',
          titleUz: `Ortiqcha qabul tafovuti: ${po.poNumber}`,
          titleRu: `Излишек приёмки: ${po.poNumber}`,
          titleEn: `Over-delivery discrepancy: ${po.poNumber}`,
          detail: `${line.nameUz}: +${line.overDeliveredQuantity} ${line.unit}`,
          ref: po.poNumber,
        })
      }
    }
  }

  // 4. Expiring supplier contracts (within 14 days)
  const plus14 = new Date(`${todayStr}T00:00:00Z`)
  plus14.setUTCDate(plus14.getUTCDate() + 14)
  const cutoff14 = plus14.toISOString().slice(0, 10)
  for (const c of Object.values(catalog)) {
    if (c.contractValidTo && c.contractValidTo <= cutoff14) {
      alerts.push({
        code: 'CONTRACT_EXPIRING',
        severity: c.contractValidTo < todayStr ? 'HIGH' : 'INFO',
        titleUz: `Shartnoma muddati: ${c.contractNumber || c.key}`,
        titleRu: `Срок договора: ${c.contractNumber || c.key}`,
        titleEn: `Contract expiry: ${c.contractNumber || c.key}`,
        detail: `${c.contractValidTo}`,
      })
    }
  }

  return {
    todayStr,
    demandSummary: {
      totalRows: demandPlan.rows.length,
      buyNeededCount: demandPlan.rows.filter((r) => (r.netPurchaseNeed || 0) > 0).length,
      outOfStockCount: demandPlan.rows.filter((r) => r.stockStatus === 'OUT_OF_STOCK').length,
      blockedOnlyCount: demandPlan.rows.filter((r) => r.stockStatus === 'BLOCKED_ONLY').length,
      unknownCount: demandPlan.rows.filter((r) => r.stockStatus === 'UNKNOWN').length,
      dependencyStatus: demandPlan.dependencyStatus,
    },
    analytics,
    openPos: (pos as any[]).filter((p: any) => ['DRAFT', 'APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED'].includes(p.status)),
    openPrs: prs.filter((r) => ['DRAFT', 'SUBMITTED', 'APPROVED'].includes(r.status)),
    alerts: alerts.slice(0, 40),
  }
}
