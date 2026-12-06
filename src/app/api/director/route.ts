import { NextRequest, NextResponse } from 'next/server'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import { calculateSupplierDebts } from '@/lib/supplierDebts'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { detectItemUnit } from '@/lib/units'
import { getDayReport, hasReportData, extractCleanDailyOutputs, computeDailyBrak } from '@/lib/shopReport'
import { acceptedArrival, sumKnown, actualDayReport } from '@/lib/inventoryReport'
import { loadInventoryReport, loadRawInventorySource, inventoryProductBalances } from '@/lib/inventoryReportService'
import { resolveReportPeriod, ReportInputError, tashkentDate } from '@/lib/reportPeriod'
import { resolveProductMeta, ProductMeta } from '@/lib/productTaxonomy'
import { resolveAllProductNames } from '@/lib/productI18n'
import { loadProductTranslationCatalog } from '@/lib/productTranslationsStore'
import { summarizeWarehouseTotals } from '@/lib/warehouseStockMetrics'
import { consumptionFromDailyReports, productStockFromInventoryItem } from '@/lib/productStock'
import { inventoryMeta } from '@/lib/inventoryReport'
import { calculateStockStatus } from '@/lib/warehouseStockMetrics'
import { ALL_CACHE_DOMAINS, getCachedComputed } from '@/lib/erpCache'
import { reconcileAndAutoCompleteLiveOrders } from '@/lib/productionLiveOrderService'
import {
  calculatePlanVsActual,
  extractVerifiedActualProductionFromRecords,
  loadDailyProductionPlans,
} from '@/lib/productionPlanService'

export const dynamic = 'force-dynamic'
// the whole-period ("Barchasi") report takes ~9 s: do not let the host cut it at the 10 s default
export const maxDuration = 60

function hasOverdueLiveOrder(liveOrders: any[], nowMs = Date.now()): boolean {
  if (!Array.isArray(liveOrders)) return false
  for (const lo of liveOrders) {
    if (!lo || lo.status !== 'IN_PROGRESS') continue
    if (lo.estimatedFinishAt && new Date(lo.estimatedFinishAt).getTime() <= nowMs) return true
    if (lo.workdayCutoffAt && new Date(lo.workdayCutoffAt).getTime() <= nowMs) return true
  }
  return false
}

export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session || (session.role !== 'DIRECTOR' && session.role !== 'ADMIN')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const period = searchParams.get('period') || 'all'
    const from = searchParams.get('from')
    const to = searchParams.get('to')
    const forceFresh = searchParams.get('fresh') === '1' || searchParams.get('fresh') === 'true'

    // Configurable thresholds from query or defaults
    const discrepancyThreshold = parseFloat(searchParams.get('discrepancyThreshold') || '3') // %
    const minYieldThreshold = parseFloat(searchParams.get('minYieldThreshold') || '85') // %
    const maxRejectThreshold = parseFloat(searchParams.get('maxRejectThreshold') || '10') // %

    const reportPeriod = resolveReportPeriod({ from, to, period })
    const cacheKey = `director:main:${reportPeriod.today}|${period}|${reportPeriod.from || ''}|${reportPeriod.to}|${discrepancyThreshold}|${minYieldThreshold}|${maxRejectThreshold}`

    const computeDirectorPayload = async (bypassRawCache: boolean) => {

    const now = new Date()
    const startDate = reportPeriod.startInstant
    const endDate = new Date(reportPeriod.endExclusive.getTime() - 1)
    const startDateStr = reportPeriod.from
    const endDateStr = reportPeriod.to
    const dateFilter = { createdAt: { ...(startDate ? { gte: startDate } : {}), lt: reportPeriod.endExclusive } }
    const stringRange = { ...(startDateStr ? { gte: startDateStr } : {}), lte: reportPeriod.future ? '0000-00-00' : endDateStr }
    const stringDateFilter = { date: stringRange }
    const actDateFilter = { actDate: stringRange }
    const incidentDateFilter = { incidentDate: stringRange }
    const toYMD = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)

    const stringMax = reportPeriod.future ? '0000-00-00' : endDateStr
    const inStringRange = (d: string) => (!startDateStr || d >= startDateStr) && d <= stringMax

    // Execute inventoryReport & shared raw source snapshot concurrently inside the same Promise.all
    const [
      inventoryReport,
      rawSource,
      users,
      stockTransfers,
      products,
      salesOrders,
      surveys,
      logs,
      defectLogs,
      wastageLogs,
      shippingLogs,
      mealLogs,
      dailyChecklists,
      logActivity,
      supplierDebtsResult,
    ] = await Promise.all([
      loadInventoryReport(reportPeriod, { forceFresh: bypassRawCache }),
      loadRawInventorySource(bypassRawCache),
      // Staff only: SUPPLIER accounts are external supplier-portal logins, not employees
      prisma.user.findMany({
        where: { role: { not: 'SUPPLIER' } },
        select: {
          id: true,
          name: true,
          username: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
        orderBy: { name: 'asc' },
      }),
      // 4. Warehouse Stock Transfers
      prisma.stockTransfer.findMany({
        where: dateFilter,
        include: {
          product: { select: { id: true, name: true, unit: true } },
          batch: { select: { id: true, batchNumber: true, expirationDate: true, receivedAt: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      // 5. Products catalog (with storage standards)
      prisma.product.findMany({
        select: {
          id: true,
          name: true,
          unit: true,
          shelfLifeDays: true,
          maxStorageDays: true,
          minStockLevel: true,
          maxRecommendedStock: true,
          batches: {
            select: { id: true, batchNumber: true, quantity: true, qcStatus: true, expirationDate: true, receivedAt: true },
          },
        },
        orderBy: { name: 'asc' },
      }),
      // 6. Sales — by the order's own date (createdAt is the import time: a batch imported on one day
      // would put every order, of any month, into that day's revenue)
      prisma.salesOrder.findMany({
        where: { orderDate: dateFilter.createdAt },
        include: {
          customer: { select: { id: true, name: true } },
          items: true,
        },
        orderBy: { orderDate: 'desc' },
      }),
      // 7. Customer Surveys
      prisma.survey.findMany({
        where: { responses: { some: { submittedAt: { ...(startDate ? { gte: startDate } : {}), lt: reportPeriod.endExclusive } } } },
        include: {
          responses: {
            where: { submittedAt: { ...(startDate ? { gte: startDate } : {}), lt: reportPeriod.endExclusive } },
            include: { answers: true },
            // not limited: the rating KPIs average every response of the period
            orderBy: { submittedAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      // 8. System Logs
      prisma.log.findMany({
        where: dateFilter,
        include: {
          user: { select: { id: true, name: true, username: true, role: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 150, // display list only; activity counts come from logActivity below
      }),
      // 9. Defect Logs
      prisma.defectLog.findMany({
        where: dateFilter,
        include: {
          product: { select: { id: true, name: true, unit: true } },
          supplier: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      // 10. Executive Wastage Logs (3-Stage Defect & Tech Waste Audit)
      prisma.executiveWastageLog.findMany({
        where: { ...incidentDateFilter, isCancelled: false },
        orderBy: { incidentDate: 'desc' },
      }),
      // 11. Shipping Logs (Stage D — Final QC before dispatch). Not limited: the final QC totals add them up.
      prisma.shippingLog.findMany({
        where: stringDateFilter,
        orderBy: { date: 'desc' },
      }),
      // 12. Kitchen Logs
      (prisma as any).mealLog?.findMany
        ? (prisma as any).mealLog.findMany({
            where: stringDateFilter.date ? { cookedDate: stringDateFilter.date } : {},
            include: { feedbacks: true },
            orderBy: { cookedDate: 'desc' },
            // not limited: kitchen satisfaction averages every feedback of the period
          })
        : Promise.resolve([]),
      // 13. Smena hisobotlari va QC Cheklistlar
      prisma.dailyQCChecklist.findMany({
        where: stringDateFilter.date ? { date: stringDateFilter.date } : {},
        include: {
          user: { select: { id: true, name: true, username: true } },
        },
        orderBy: [{ date: 'desc' }, { id: 'desc' }],
        // not limited: shift output and employee activity are summed from these
      }),
      // 14. Per-user audit-log activity over the whole period (the log list above is only the latest 150)
      prisma.log.groupBy({
        by: ['userId'],
        where: { ...dateFilter, userId: { not: null } },
        _count: { _all: true },
        _max: { createdAt: true },
      }),
      // 15. Supplier balances (one formula with the Supplier debts page)
      calculateSupplierDebts(),
    ])

    const shopArrivals = rawSource.arrivals.filter((a) => inStringRange(a.date)).slice().sort((a, b) => b.date.localeCompare(a.date))
    const incomingActs = rawSource.acts.filter((a) => inStringRange(a.actDate))
    const shopExpenses = rawSource.expenses.filter((e) => inStringRange(e.date)).slice().sort((a, b) => b.date.localeCompare(a.date))

    const [{ orders: allLiveProductionOrders }, dailyProductionPlans] = await Promise.all([
      // GET must stay read-only (AGENTS.md): evaluate auto-completion in memory, never persist from here
      reconcileAndAutoCompleteLiveOrders({ shopExpenses: rawSource.expenses, persist: false }),
      loadDailyProductionPlans(),
    ])
    const planById = new Map(dailyProductionPlans.map((p) => [p.id, p]))
    const liveProductionOrders = allLiveProductionOrders
      .filter((lo) => lo.status === 'IN_PROGRESS' || lo.date === reportPeriod.today || inStringRange(lo.date))
      .sort((a, b) => {
        if (a.status === 'IN_PROGRESS' && b.status !== 'IN_PROGRESS') return -1
        if (b.status === 'IN_PROGRESS' && a.status !== 'IN_PROGRESS') return 1
        return b.startedAt.localeCompare(a.startedAt)
      })
      .map((lo) => {
        const linkedPlan = lo.planId ? planById.get(lo.planId) : null
        return {
          ...lo,
          planTargetQty: linkedPlan?.plannedQuantity ?? null,
        }
      })

    // Product config lookup by normalized name
    const productConfigMap = new Map<string, (typeof products)[0]>()
    products.forEach((p) => productConfigMap.set(p.name.trim().toLowerCase(), p))

    // Real price lookup from IncomingRawMaterialAct (Zero fake pricing!)
    const priceByProductMap = new Map<string, number>()
    let totalRecordedPriceSum = 0
    let totalRecordedPriceCount = 0
    incomingActs.forEach((act) => {
      if (act.pricePerKg && act.pricePerKg > 0 && act.productName) {
        const key = act.productName.trim().toLowerCase()
        if (!priceByProductMap.has(key)) {
          priceByProductMap.set(key, act.pricePerKg)
        }
        totalRecordedPriceSum += act.pricePerKg
        totalRecordedPriceCount++
      }
    })
    const realAvgRawCostPerKg: number | null =
      totalRecordedPriceCount > 0 ? Math.round(totalRecordedPriceSum / totalRecordedPriceCount) : null

    // -------------------------------------------------------------------------
    // 1. PRIXOD (KIRIM) — REAL OPERATIONAL DATA (REQUIREMENT 6: ACCEPTED VS REJECTED)
    // -------------------------------------------------------------------------
    let totalPrixodKg = 0
    let totalPrixodDona = 0
    let totalPrixodCount = shopArrivals.length
    let acceptedPrixodKg = 0
    let acceptedPrixodDona = 0
    let rejectedPrixodKg = 0
    let rejectedPrixodDona = 0
    const prixodItems: any[] = []

    const actByBatchMap = new Map<string, any>()
    const actByDateProductMap = new Map<string, any>()
    incomingActs.forEach((act) => {
      if (act.batchNumber) {
        actByBatchMap.set(String(act.batchNumber).trim().toLowerCase(), act)
      }
      const key = `${act.actDate}_${(act.productName || '').trim().toLowerCase()}`
      if (!actByDateProductMap.has(key)) actByDateProductMap.set(key, act)
    })

    // A. Accepted arrivals from ShopArrival
    shopArrivals.forEach((sa) => {
      if (!acceptedArrival(sa)) return
      const qty = sa.quantity || 0
      const unit = detectItemUnit(sa.nomenclature)
      if (unit === 'kg') {
        totalPrixodKg += qty
        acceptedPrixodKg += qty
      } else {
        totalPrixodDona += qty
        acceptedPrixodDona += qty
      }

      const batchKey = sa.batch ? String(sa.batch).trim().toLowerCase() : ''
      const actMatch =
        (batchKey && actByBatchMap.get(batchKey)) ||
        actByDateProductMap.get(`${sa.date}_${(sa.nomenclature || '').trim().toLowerCase()}`)
      const supplierName = sa.supplier || actMatch?.supplierName || "Ko'rsatilmagan"
      const inspectorStr = actMatch?.inspectorName || "Ko'rsatilmagan"
      const batchNum = sa.batch
        ? `Partiya #${sa.batch}`
        : actMatch?.batchNumber
          ? `Partiya #${actMatch.batchNumber}`
          : 'Partiya yozilmagan'

      prixodItems.push({
        id: `sa-${sa.id}`,
        type: 'PRIXOD',
        acceptanceType: 'ACCEPTED',
        productName: sa.nomenclature,
        batchNumber: batchNum,
        rejectionActNumber: null,
        rawBatch: sa.batch || actMatch?.batchNumber || '',
        quantityKg: Math.round(qty * 10) / 10,
        acceptedQuantityKg: Math.round(qty * 10) / 10,
        rejectedQuantityKg: 0,
        unit,
        date: sa.date,
        status: actMatch?.decisionText || 'Qabul qilingan',
        supplierName,
        receivedBy: inspectorStr,
        temperature: actMatch?.temperature || null,
        actNumber: null,
      })
    })

    // B. Rejected deliveries from IncomingRawMaterialAct (Requirement 6: Rejection Act Number, NEVER an accepted batch number!)
    incomingActs.forEach((act) => {
      if (act.decisionRating === 2) {
        const rejQty = act.warehouseKg || 0
        const unit = detectItemUnit(act.productName)
        if (unit === 'kg') {
          rejectedPrixodKg += rejQty
          totalPrixodKg += rejQty
        } else {
          rejectedPrixodDona += rejQty
          totalPrixodDona += rejQty
        }
        totalPrixodCount++
        const rejActNum = act.rejectionActNumber || `REJ-AKT-${act.actNumber}`
        prixodItems.push({
          id: `act-rej-${act.id}`,
          type: 'PRIXOD',
          acceptanceType: 'REJECTED',
          productName: act.productName,
          batchNumber: `Rad etish akti: ${rejActNum}`, // Never a normal accepted batch number!
          rejectionActNumber: rejActNum,
          rawBatch: '',
          quantityKg: rejQty,
          acceptedQuantityKg: 0,
          rejectedQuantityKg: rejQty,
          unit,
          date: act.actDate,
          status: 'Rad etilgan (Omborga kiritilmadi)',
          supplierName: act.supplierName,
          receivedBy: act.inspectorName || 'Sifat nazorati inspektori',
          temperature: act.temperature || null,
          reason: act.decisionText || act.notes || 'Sifat talabiga nomuvofiq',
        })
      }
    })

    // -------------------------------------------------------------------------
    // 2. RASXOD (CHIQIM / SARF) — REAL SHOP EXPENSE & PRODUCTION OUTPUTS
    // -------------------------------------------------------------------------
    let totalRasxodKg = 0
    let totalRasxodDona = 0
    let totalOutputKg = 0
    let totalOutputBoxes = 0
    let totalOpeningStockKg = 0

    // Helper to normalize material keys between ShopArrival (inbound), ShopExpense (outbound), and balances
    const normalizeMaterialKey = (raw: string): string => {
      const s = raw.trim().toLowerCase()
      if (s === 'tomato' || s === 'tomatoes' || s.includes('томат') || s.includes('tomat') || s.includes('помидор')) {
        if (!s.includes('пакет') && !s.includes('каробк') && !s.includes('коробк')) return 'Томат'
      }
      if (s === 'iceberg' || s === 'icebergleaf' || s.includes('айсберг') || s.includes('айзберг') || s.includes('ayzberg') || s.includes('aysberg')) {
        if (!s.includes('пакет') && !s.includes('каробк') && !s.includes('коробк')) return 'Салат Айсберг'
      }
      if (s === 'cabbage' || (s.includes('капуст') && !s.includes('красная') && !s.includes('коул'))) return 'Капуста белокачанная'
      if (s === 'onion' || s.includes('лук')) {
        if (!s.includes('пакет')) return 'Лук салатный белый'
      }
      if (s === 'carrot' || s.includes('морков')) return 'Морковь'
      if (s === 'cucumber' || s === 'cucumbers' || s.includes('огур')) return 'Огурцы свежие'
      if (s === 'lemon' || s.includes('лимон')) {
        if (!s.includes('пакет') && !s.includes('кислот')) return 'Лимон'
      }
      if (s === 'celery' || s.includes('сельдер')) return 'Сельдерей'
      if (s === 'spinach' || s.includes('шпинат')) return 'Шпинат'
      if (s === 'rukkola' || s.includes('руккол')) return 'Руккола'
      if (s === 'lollorosso' || s.includes('lollo') || s.includes('лолло')) return 'Lollo Rosso'
      if (s === 'mint' || s.includes('мят')) return 'Мята'
      return raw.trim()
    }

    const recordedOpeningByProduct = new Map<string, number>()
    const recordedClosingByProduct = new Map<string, number>()
    const operationalDaysSet = new Set<string>()
    const rasxodItems: any[] = []
    const dailyProductionMap = new Map<
      string,
      { date: string; consumedKg: number; outputKg: number; outputBoxes: number; scrapKg: number }
    >()

    const categoryOutputMap = new Map<string, { boxes: number; kg: number }>()

    const sortedArrivals = [...shopArrivals].sort((a, b) => a.date.localeCompare(b.date))
    const arrivalBatchLookup = new Map<string, string>()
    const latestBatchByProduct = new Map<string, string>()

    sortedArrivals.forEach((sa) => {
      const normName = sa.nomenclature.trim().toLowerCase()
      if (sa.batch) {
        latestBatchByProduct.set(normName, sa.batch)
        arrivalBatchLookup.set(`${sa.date}_${normName}`, sa.batch)
      }
    })

    incomingActs.forEach((act) => {
      if (act.decisionRating === 2) return // Never link rejected acts as usable batches
      const normName = (act.productName || '').trim().toLowerCase()
      if (act.batchNumber) {
        if (!arrivalBatchLookup.has(`${act.actDate}_${normName}`)) {
          arrivalBatchLookup.set(`${act.actDate}_${normName}`, String(act.batchNumber))
        }
        if (!latestBatchByProduct.has(normName)) {
          latestBatchByProduct.set(normName, String(act.batchNumber))
        }
      }
    })

    const findBatchForMaterial = (
      dateStr: string,
      matName: string
    ): { actNumber: string; batchNumber: string; rawBatch: string } => {
      const norm = matName.trim().toLowerCase()
      let matchedBatch = arrivalBatchLookup.get(`${dateStr}_${norm}`)
      if (!matchedBatch) {
        for (const [key, b] of arrivalBatchLookup.entries()) {
          if (key.startsWith(dateStr + '_')) {
            const prodPart = key.slice(dateStr.length + 1)
            if (norm.includes(prodPart) || prodPart.includes(norm)) {
              matchedBatch = b
              break
            }
          }
        }
      }
      if (!matchedBatch) {
        matchedBatch = latestBatchByProduct.get(norm)
        if (!matchedBatch) {
          for (const [prodPart, b] of latestBatchByProduct.entries()) {
            if (norm.includes(prodPart) || prodPart.includes(norm)) {
              matchedBatch = b
              break
            }
          }
        }
      }
      return {
        actNumber: `AKT-EXP-${dateStr.replace(/-/g, '')}`,
        batchNumber: matchedBatch ? `Partiya #${matchedBatch}` : 'Partiya yozilmagan',
        rawBatch: matchedBatch || '',
      }
    }

    // Sort expenses chronologically to capture earliest opening balance and latest closing balance
    const chronologicalExpenses = [...shopExpenses].sort((a, b) => a.date.localeCompare(b.date))
    chronologicalExpenses.forEach((exp) => {
      const balances = (exp.balances || {}) as Record<string, any>
      const startObj = balances?.report?.balances?.start || balances?.start
      if (startObj && typeof startObj === 'object') {
        Object.entries(startObj).forEach(([rawName, val]) => {
          const num = typeof val === 'number' ? val : parseFloat(String(val))
          const k = normalizeMaterialKey(rawName)
          if (!isNaN(num) && num >= 0 && !recordedOpeningByProduct.has(k)) {
            recordedOpeningByProduct.set(k, Math.round(num * 100) / 100)
            totalOpeningStockKg += num
          }
        })
      }
      const endObj = balances?.report?.balances?.end || balances?.end
      if (endObj && typeof endObj === 'object') {
        Object.entries(endObj).forEach(([rawName, val]) => {
          const num = typeof val === 'number' ? val : parseFloat(String(val))
          const k = normalizeMaterialKey(rawName)
          if (!isNaN(num) && num >= 0) {
            recordedClosingByProduct.set(k, Math.round(num * 100) / 100)
          }
        })
      }
    })

    shopExpenses.forEach((exp) => {
      let dayConsumedKg = 0
      let dayConsumedDona = 0
      let dayOutputKg = 0
      let dayOutputBoxes = 0

      const consumedKgMap: Record<string, number> = {}
      const consumedDonaMap: Record<string, number> = {}

      if (exp.materials && typeof exp.materials === 'object') {
        Object.entries(exp.materials).forEach(([matName, matVal]) => {
          // Kitchen / sanitary issues are not production consumption (same exclusion as inventoryReport.ts)
          if (/^(кухня|ошхона|сес)$/i.test(matName.trim())) return
          const num = typeof matVal === 'number' ? matVal : parseFloat(String(matVal))
          if (!isNaN(num) && num > 0) {
            const unit = detectItemUnit(matName)
            if (unit === 'kg') {
              consumedKgMap[matName] = (consumedKgMap[matName] || 0) + num
              dayConsumedKg += num
            } else {
              consumedDonaMap[matName] = (consumedDonaMap[matName] || 0) + num
              dayConsumedDona += num
            }
          }
        })
      }

      // The edited daily report is stored separately from the imported fields.
      // Use its recorded consumption and output together when both are present.
      const dailyReport = getDayReport(exp)
      const reportExpenses = dailyReport?.balances?.expense || {}
      const reportOutputs = dailyReport?.outputs || {}
      const hasReportExpenses = Object.values(reportExpenses).some(v => Number(v) > 0)
      const hasReportOutputs = Object.values(reportOutputs).some(v => Number(v?.kg) > 0)
      const useDailyReport = hasReportData(dailyReport) && !dailyReport?.isAutoGenerated && hasReportExpenses && hasReportOutputs
      if (useDailyReport) {
        dayConsumedKg = 0
        Object.keys(consumedKgMap).forEach(key => delete consumedKgMap[key])
        Object.entries(reportExpenses).forEach(([name, value]) => {
          const amount = Number(value)
          if (Number.isFinite(amount) && amount > 0) {
            consumedKgMap[name] = amount
            dayConsumedKg += amount
          }
        })
      }

      if (dayConsumedKg === 0 && exp.matrix && typeof exp.matrix === 'object') {
        Object.entries(exp.matrix).forEach(([, rowVal]) => {
          if (typeof rowVal === 'object' && rowVal !== null) {
            Object.entries(rowVal).forEach(([k, v]) => {
              const num = typeof v === 'number' ? v : parseFloat(String(v))
              if (!isNaN(num) && num > 0 && num < 100000 && !k.toLowerCase().includes('col_')) {
                const unit = detectItemUnit(k)
                if (unit === 'kg') {
                  consumedKgMap[k] = (consumedKgMap[k] || 0) + num
                  dayConsumedKg += num
                } else {
                  consumedDonaMap[k] = (consumedDonaMap[k] || 0) + num
                  dayConsumedDona += num
                }
              }
            })
          }
        })
      }

      if (dayConsumedKg > 0) {
        operationalDaysSet.add(exp.date)
      }

      totalRasxodKg += dayConsumedKg
      totalRasxodDona += dayConsumedDona

      const outputsSummaryList: string[] = []
      const cleanOutputs = extractCleanDailyOutputs(exp)
      Object.entries(cleanOutputs).forEach(([prodName, out]) => {
        const pKg = out.kg || 0
        const pBox = out.korobki || 0
        dayOutputKg += pKg
        dayOutputBoxes += pBox
        totalOutputKg += pKg
        totalOutputBoxes += pBox

        if (pBox > 0) {
          outputsSummaryList.push(`${prodName} (${pBox} quti)`)
          const cat = prodName.includes('Айсберг')
            ? 'Aysberg salati'
            : prodName.includes('Томат') || prodName.includes('ТОМАТ')
              ? 'Tomatlar'
              : prodName.includes('Коул') || prodName.includes('Капуста')
                ? 'Koul Slou / Kapusta'
                : prodName.includes('Микс')
                  ? 'Mix salat'
                  : prodName.includes('Лук')
                    ? 'Piyoz'
                    : prodName

          const curr = categoryOutputMap.get(cat) || { boxes: 0, kg: 0 }
          categoryOutputMap.set(cat, { boxes: curr.boxes + pBox, kg: curr.kg + pKg })
        }
      })

      const dayScrapKg = Math.max(0, dayConsumedKg - dayOutputKg)
      dailyProductionMap.set(exp.date, {
        date: exp.date,
        consumedKg: dayConsumedKg,
        outputKg: dayOutputKg,
        outputBoxes: dayOutputBoxes,
        scrapKg: dayOutputKg > 0 ? Math.round(dayScrapKg * 10) / 10 : 0,
      })

      const targetProdSummary = outputsSummaryList.slice(0, 3).join(', ') || 'Tayyor mahsulot ishlab chiqarish'

      Object.entries(consumedKgMap).forEach(([matName, matKg]) => {
        const batchInfo = findBatchForMaterial(exp.date, matName)
        rasxodItems.push({
          id: `exp-${exp.id}-${matName}`,
          type: 'RASXOD',
          productName: matName,
          actNumber: `AKT-${exp.id}`,
          batchNumber: batchInfo.batchNumber,
          rawBatch: batchInfo.rawBatch,
          quantityKg: Math.round(matKg * 10) / 10,
          unit: 'kg',
          date: exp.date,
          workshop: 'Tayyorlash va qayta ishlash sexi',
          status: 'COMPLETED',
          targetProducts: targetProdSummary,
        })
      })

      Object.entries(consumedDonaMap).forEach(([matName, matDona]) => {
        const batchInfo = findBatchForMaterial(exp.date, matName)
        rasxodItems.push({
          id: `exp-${exp.id}-${matName}`,
          type: 'RASXOD',
          productName: matName,
          actNumber: `AKT-${exp.id}`,
          batchNumber: batchInfo.batchNumber,
          rawBatch: batchInfo.rawBatch,
          quantityKg: Math.round(matDona * 10) / 10,
          unit: 'dona',
          date: exp.date,
          workshop: 'Qadoqlash va komplektatsiya sexi',
          status: 'COMPLETED',
          targetProducts: targetProdSummary,
        })
      })
    })

    // Include Stock Transfers in Rasxod & track FIFO Controlled Exceptions (Requirement 1)
    let totalTransfersIssuedKg = 0
    let totalTransfersReceivedKg = 0
    let totalTransfersDiscrepancyKg = 0

    stockTransfers.forEach((tr) => {
      const qty = tr.issuedQuantity || 0
      const unit = detectItemUnit(tr.product?.name || '', tr.issuedUnit || '')
      if (unit === 'kg') {
        totalTransfersIssuedKg += qty
      }
      totalTransfersReceivedKg += tr.receivedQuantity || 0
      totalTransfersDiscrepancyKg += tr.discrepancy || 0

      rasxodItems.push({
        id: `tr-${tr.id}`,
        type: 'RASXOD',
        productName: tr.product?.name || 'Xomashyo',
        actNumber: tr.transferNumber || `TR-${tr.id}`,
        batchNumber: tr.batch?.batchNumber ? `Partiya #${tr.batch.batchNumber}` : 'Partiya yozilmagan',
        rawBatch: tr.batch?.batchNumber || '',
        quantityKg: qty,
        unit,
        date: tashkentDate(tr.createdAt),
        workshop: tr.targetLocation || 'Sex',
        status: tr.status,
        issuedByName: tr.issuedByName || null,
        receivedByName: tr.receivedByName || null,
        isFifoException: tr.isFifoException,
        originalFifoBatchNumber: tr.originalFifoBatchNumber,
        exceptionReason: tr.exceptionReason,
        authorizedByQcName: tr.authorizedByQcName,
      })
    })

    // -------------------------------------------------------------------------
    // 3. BRAK (ACTUAL DEFECTS) VS NATURAL TECHNOLOGICAL WASTE (PHYSICAL METRICS ONLY - NO MONETARY VALUATION)
    // -------------------------------------------------------------------------
    let totalActualBrakKg = 0
    let totalActualBrakDona = 0
    let totalNaturalTechWasteKg = 0
    const brakItems: any[] = []

    // A. ExecutiveWastageLog records (Real 3-stage INCOMING, PROCESSING, STORAGE + Accountability)
    wastageLogs.forEach((w) => {
      const qty = w.weightKg || 0
      if (qty <= 0) return
      const unit = detectItemUnit(w.productName)

      if (w.wastageType === 'NATURAL_TECH_WASTE') {
        totalNaturalTechWasteKg += qty
      } else {
        if (unit === 'kg') {
          totalActualBrakKg += qty
        } else {
          totalActualBrakDona += qty
        }
      }

      brakItems.push({
        id: `wlog-${w.id}`,
        type: 'BRAK',
        wastageCategory: w.wastageType, // ACTUAL_DEFECT | NATURAL_TECH_WASTE
        stage: w.stage, // INCOMING | PROCESSING | STORAGE
        defectNumber: w.actNumber,
        productName: w.productName,
        batchNumber: w.batchNumber ? `Partiya #${w.batchNumber}` : 'Partiya yozilmagan',
        quantityKg: Math.round(qty * 10) / 10,
        unit,
        defectType: w.reasonCategory,
        reason: w.detailedComment || w.reasonCategory,
        actionTaken: w.wastageType === 'NATURAL_TECH_WASTE' ? 'NATURAL_TECH_WASTE' : 'ACTUAL_DEFECT',
        date: w.incidentDate,
        // Requirement 9: Strict Accountability Separation
        reportedByName: w.reportedByName || null,
        inspectedByName: w.inspectedByName || w.reportedByName || null,
        processedByName: w.processedByName || null,
        receivedByName: w.receivedByName || null,
        responsibleDepartment: w.responsibleDepartment || w.stage,
        responsibilityStatus: w.responsibilityStatus,
        responsible:
          w.responsibilityStatus === 'DETERMINED' && w.responsiblePersonName
            ? w.responsiblePersonName
            : 'Javobgar aniqlanmagan (Tekshiruvda)',
        photoUrl: w.photoUrl || null,
        documentUrl: w.documentUrl || null,
        status: w.responsibilityStatus,
        cost: null,
      })
    })

    // B. Defect Logs from inspectors
    defectLogs.forEach((def) => {
      const qty = def.quantity || 0
      const unit = detectItemUnit(def.product?.name || '', def.unit)
      const pName = def.product?.name || 'Mahsulot'

      if (unit === 'kg') {
        totalActualBrakKg += qty
      } else {
        totalActualBrakDona += qty
      }

      brakItems.push({
        id: `def-${def.id}`,
        type: 'BRAK',
        wastageCategory: 'ACTUAL_DEFECT',
        stage: def.location === 'WAREHOUSE' ? 'STORAGE' : def.location === 'WORKSHOP' ? 'PROCESSING' : 'INCOMING',
        defectNumber: def.defectNumber,
        productName: pName,
        batchNumber: def.batchNumber || 'Partiya yozilmagan',
        quantityKg: qty,
        unit,
        defectType: def.defectType,
        reason: def.reason,
        actionTaken: def.actionTaken,
        date: tashkentDate(def.createdAt),
        reportedByName: def.responsible || null,
        inspectedByName: def.responsible || null,
        responsibleDepartment: def.location,
        responsibilityStatus: def.responsible ? 'DETERMINED' : 'NOT_DETERMINED',
        responsible: def.responsible || 'Javobgar aniqlanmagan',
        status: def.status,
        cost: null,
      })
    })

    // C. Daily brak of the production report ("% Брака"): raw material used − finished product, per product.
    // Same calculation as the workbook's own brak table (see computeDailyBrak); counted as production brak.
    shopExpenses.forEach((exp) => {
      const report = getDayReport(exp)
      const reportExpenses = report?.balances?.expense || {}
      const useReport = hasReportData(report) && !report?.isAutoGenerated &&
        Object.values(reportExpenses).some(v => Number(v) > 0) &&
        Object.values(report?.outputs || {}).some(v => Number(v?.kg) > 0)
      const matrix = (useReport ? report?.matrix : exp.matrix) as Record<string, Record<string, number>> | undefined
      const outputs = (useReport ? report?.outputs : exp.outputs) as Record<string, any> | undefined
      computeDailyBrak({ matrix, outputs, materials: exp.materials as any }).forEach((b) => {
        totalActualBrakKg += b.brakKg
        brakItems.push({
          id: `brak-${exp.date}-${b.id}`,
          type: 'BRAK',
          wastageCategory: 'ACTUAL_DEFECT',
          stage: 'PROCESSING',
          defectNumber: null,
          productName: b.name,
          batchNumber: 'Partiya yozilmagan',
          quantityKg: b.brakKg,
          unit: 'kg',
          defectType: 'PRODUCTION_BRAK',
          reason: `Kunlik brak: xomashyo ${b.rawKg} kg − tayyor mahsulot ${b.outputKg} kg = ${b.brakPercent}%${b.norm ? ` (me'yor ${b.norm}%)` : ''}`,
          actionTaken: 'ACTUAL_DEFECT',
          date: exp.date,
          responsibleDepartment: 'PRODUCTION',
          responsibilityStatus: 'NOT_DETERMINED',
          responsible: 'Javobgar aniqlanmagan',
          status: 'RECORDED',
          cost: null,
        })
      })
    })

    // C2. Brak from closed daily plans (production enters raw used and real output at the end of the day).
    // Counted only where the production report has no brak for that day and product group (no double count).
    {
      const reportBrakKeys = new Set(brakItems.filter((b) => b.defectType === 'PRODUCTION_BRAK').map((b) => String(b.id).replace(/^brak-/, '')))
      const planLines = await prisma.productionPlanLine.findMany({
        where: { brakQty: { gt: 0 }, day: { status: 'CLOSED', planDate: { ...(startDateStr ? { gte: startDateStr } : {}), lte: stringMax } } },
        include: { day: { select: { planDate: true, closedBy: true } } },
      })
      for (const l of planLines) {
        if (l.groupId && reportBrakKeys.has(`${l.day.planDate}-${l.groupId}`)) continue
        totalActualBrakKg += l.brakQty!
        brakItems.push({
          id: `plan-brak-${l.id}`,
          type: 'BRAK',
          wastageCategory: 'ACTUAL_DEFECT',
          stage: 'PROCESSING',
          defectNumber: null,
          productName: l.product,
          batchNumber: 'Partiya yozilmagan',
          quantityKg: l.brakQty!,
          unit: 'kg',
          defectType: 'PRODUCTION_BRAK',
          reason: `Kunlik reja yopilishi: xomashyo ${l.rawUsedQty} kg − tayyor mahsulot ${l.actualQty} kg = ${l.brakPercent}%${l.reason ? ` · ${l.reason}` : ''}`,
          actionTaken: 'ACTUAL_DEFECT',
          date: l.day.planDate,
          responsibleDepartment: 'PRODUCTION',
          responsibilityStatus: 'NOT_DETERMINED',
          responsible: l.day.closedBy || 'Javobgar aniqlanmagan',
          status: 'RECORDED',
          cost: null,
        })
      }
    }

    // D. Packaging defects recorded in production (dona)
    shopExpenses.forEach((exp) => {
      if (exp.materials && typeof exp.materials === 'object') {
        Object.entries(exp.materials).forEach(([matName, matVal]) => {
          const num = typeof matVal === 'number' ? matVal : parseFloat(String(matVal))
          if (!isNaN(num) && num > 0 && matName.toLowerCase().includes('брак')) {
            totalActualBrakDona += num
            brakItems.push({
              id: `scrap-pkg-${exp.id}-${matName}`,
              type: 'BRAK',
              wastageCategory: 'ACTUAL_DEFECT',
              stage: 'PROCESSING',
              defectNumber: null,
              productName: matName,
              batchNumber: 'Partiya yozilmagan',
              quantityKg: Math.round(num * 10) / 10,
              unit: 'dona',
              defectType: 'PACKAGING_DEFECT',
              reason: 'Qadoqlash jarayonida yaroqsizga chiqqan quti/paket',
              actionTaken: 'SCRAP_DISPOSAL',
              date: exp.date,
              responsibleDepartment: 'PRODUCTION',
              responsibilityStatus: 'NOT_DETERMINED',
              responsible: 'Javobgar aniqlanmagan',
              status: 'RECORDED',
              cost: null,
            })
          }
        })
      }
    })

    const totalBrakItemsKg = brakItems
      .filter((b) => b.unit === 'kg' || !b.unit)
      .reduce((sum, b) => sum + (Number(b.quantityKg) || 0), 0)

    const totalBrakItemsDona = brakItems
      .filter((b) => b.unit === 'dona')
      .reduce((sum, b) => sum + (Number(b.quantityKg) || 0), 0)

    const totalBrakKg = totalBrakItemsKg || (totalActualBrakKg + totalNaturalTechWasteKg)
    const totalBrakDona = totalBrakItemsDona || totalActualBrakDona
    // Real defects only (natural tech waste is reported separately); unknown base -> null, never 0
    const defectRatePercent =
      totalRasxodKg > 0
        ? (totalActualBrakKg / totalRasxodKg) * 100
        : acceptedPrixodKg > 0
          ? (totalActualBrakKg / acceptedPrixodKg) * 100
          : null

    // -------------------------------------------------------------------------
    // 4. WAREHOUSE STOCK BALANCES & INVENTORY NORMALIZATION (REQUIREMENTS 3 & 4)
    // -------------------------------------------------------------------------
    const productInMap = new Map<string, number>()

    shopArrivals.forEach((a) => {
      const raw = (a.nomenclature || '').trim()
      if (!raw || /^[\s?\uFFFD\-_.]+$/.test(raw) || raw.replace(/[\uFFFD\s?\-_.]/g, '').length < 2) return
      const name = normalizeMaterialKey(raw)
      if (name) productInMap.set(name, (productInMap.get(name) || 0) + (a.quantity || 0))
    })

    const productOutMap = new Map<string, number>()
    const productDaysMap = new Map<string, Set<string>>()
    shopExpenses.forEach((exp) => {
      let hasMaterials = false
      if (exp.materials && typeof exp.materials === 'object' && Object.keys(exp.materials).length > 0) {
        Object.entries(exp.materials).forEach(([k, v]) => {
          const num = typeof v === 'number' ? v : parseFloat(String(v))
          if (!isNaN(num) && num > 0) {
            hasMaterials = true
            const key = normalizeMaterialKey(k)
            productOutMap.set(key, (productOutMap.get(key) || 0) + num)
            if (!productDaysMap.has(key)) productDaysMap.set(key, new Set())
            productDaysMap.get(key)!.add(exp.date)
          }
        })
      }
      if (!hasMaterials && exp.matrix && typeof exp.matrix === 'object') {
        Object.entries(exp.matrix).forEach(([, rowVal]) => {
          if (typeof rowVal === 'object' && rowVal !== null) {
            Object.entries(rowVal).forEach(([k, v]) => {
              const num = typeof v === 'number' ? v : parseFloat(String(v))
              if (!isNaN(num) && num > 0 && num < 100000 && !k.toLowerCase().includes('col_')) {
                const key = normalizeMaterialKey(k)
                productOutMap.set(key, (productOutMap.get(key) || 0) + num)
                if (!productDaysMap.has(key)) productDaysMap.set(key, new Set())
                productDaysMap.get(key)!.add(exp.date)
              }
            })
          }
        })
      }
    })

    // Canonical Grouping of all inventory products using ProductTaxonomy engine
    // Deduplicates raw items (e.g. Пакеты 30х35, пакеты 30х35, karobka, гофра каробка, Огурцы, Огурцы свежие)
    interface CanonicalStockAcc {
      canonicalId: string
      nameUz: string
      nameRu: string
      nameEn: string
      category: 'PRIMARY' | 'SECONDARY'
      unit: 'kg' | 'dona'
      subCategory: string
      isNonPerishable: boolean
      rawNames: Set<string>
      inQty: number
      outQty: number
      recordedEndSum?: number
      hasRecordedEnd: boolean
      activeDaysSet: Set<string>
      approvedMaxStorageDays: number | null
      minStock: number | null
      maxRecommendedStockKg: number | null
    }

    const canonicalMap = new Map<string, CanonicalStockAcc>()
    const allRawMaterialNames = new Set<string>([
      ...productInMap.keys(),
      ...productOutMap.keys(),
      ...recordedClosingByProduct.keys()
    ])

    allRawMaterialNames.forEach((raw) => {
      const trimmed = raw.trim()
      if (!trimmed || /^[\s?\uFFFD\-_.]+$/.test(trimmed) || trimmed.replace(/[\uFFFD\s?\-_.]/g, '').length < 2) return

      const meta = resolveProductMeta(trimmed)
      const canonicalId = meta.canonicalId

      if (!canonicalMap.has(canonicalId)) {
        const isNonPerishable = meta.category === 'SECONDARY'
        let approvedMaxStorageDays: number | null = null
        if (!isNonPerishable) {
          const sLower = meta.ru.toLowerCase()
          if (sLower.includes('айсберг') || sLower.includes('aysberg')) approvedMaxStorageDays = 21
          else if (sLower.includes('томат') || sLower.includes('pomidor')) approvedMaxStorageDays = 10
          else if (sLower.includes('лимон')) approvedMaxStorageDays = 10
          else if (sLower.includes('сельдер')) approvedMaxStorageDays = 3
          else if (sLower.includes('капуст')) approvedMaxStorageDays = 30
          else if (sLower.includes('лук')) approvedMaxStorageDays = 25
          else if (sLower.includes('морков')) approvedMaxStorageDays = 30
          else if (sLower.includes('огур')) approvedMaxStorageDays = 10
          else if (sLower.includes('шпинат')) approvedMaxStorageDays = 5
          else if (sLower.includes('руккол')) approvedMaxStorageDays = 5
          else if (sLower.includes('lollo') || sLower.includes('лолло')) approvedMaxStorageDays = 7
          else if (sLower.includes('мят')) approvedMaxStorageDays = 5
          else approvedMaxStorageDays = 30
        }

        canonicalMap.set(canonicalId, {
          canonicalId,
          nameUz: meta.uz,
          nameRu: meta.ru,
          nameEn: meta.en,
          category: meta.category,
          unit: meta.unit,
          subCategory: meta.subCategory,
          isNonPerishable,
          rawNames: new Set([trimmed]),
          inQty: 0,
          outQty: 0,
          recordedEndSum: undefined,
          hasRecordedEnd: false,
          activeDaysSet: new Set(),
          approvedMaxStorageDays,
          minStock: null,
          maxRecommendedStockKg: null,
        })
      }

      const acc = canonicalMap.get(canonicalId)!
      acc.rawNames.add(trimmed)
      acc.inQty += (productInMap.get(trimmed) || 0)
      acc.outQty += (productOutMap.get(trimmed) || 0)

      const rec = recordedClosingByProduct.get(trimmed)
      if (rec !== undefined) {
        acc.hasRecordedEnd = true
        acc.recordedEndSum = (acc.recordedEndSum || 0) + rec
      }

      const days = productDaysMap.get(trimmed)
      if (days) {
        days.forEach(d => acc.activeDaysSet.add(d))
      }

      const cfg = productConfigMap.get(trimmed.toLowerCase())
      if (cfg) {
        if (cfg.maxStorageDays !== undefined || cfg.shelfLifeDays !== undefined) {
          acc.approvedMaxStorageDays = cfg.maxStorageDays ?? cfg.shelfLifeDays ?? acc.approvedMaxStorageDays
        }
        if (cfg.minStockLevel && cfg.minStockLevel > 0) {
          acc.minStock = cfg.minStockLevel
        }
        if (cfg.maxRecommendedStock && cfg.maxRecommendedStock > 0) {
          acc.maxRecommendedStockKg = cfg.maxRecommendedStock
        }
      }
    })

    let sufficientCount = 0
    let lowStockCount = 0
    let outOfStockCount = 0
    let excessStockCount = 0
    let unknownStockCount = 0
    let negativeStockCount = 0
    let totalStockRemainingKg = 0
    let totalStockRemainingDona: number | null = null
    const translationCatalog = await loadProductTranslationCatalog()
    // Products without a recorded daily balance (packaging, chemicals): stock = all arrivals − consumption
    // written in the daily reports, exactly like the Products page; unknown (null) when consumption is not
    // recorded on enough days, with the plain difference kept as a flagged estimate.
    const allTimeReport = reportPeriod.from
      ? await loadInventoryReport({ ...reportPeriod, from: undefined, startInstant: undefined }, { forceFresh: bypassRawCache })
      : inventoryReport
    const allTimeByProduct = new Map<string, any>(allTimeReport.items.map((i: any) => [i.canonicalId, i]))
    const dailyConsumption = consumptionFromDailyReports(
      rawSource.expenses.filter((e) => e.date <= reportPeriod.to),
      (name) => inventoryMeta(name).canonicalId,
    )
    const balances = inventoryProductBalances(inventoryReport).map((p: any) => {
      if (p.currentStockKg !== null && p.currentStockKg !== undefined) return { ...p, stockSource: 'DAILY_REPORT', stockEstimate: p.currentStockKg }
      const stock = productStockFromInventoryItem(allTimeByProduct.get(p.canonicalId), reportPeriod.to, dailyConsumption.get(p.canonicalId) ?? { quantity: 0, coverage: 0 })
      if (stock.quantity === null) return { ...p, stockSource: stock.source, stockEstimate: stock.estimate }
      const status = calculateStockStatus({
        currentStock: stock.quantity,
        minStockLevel: p.minStockThresholdKg,
        maxRecommendedStock: p.maxRecommendedInventoryKg,
        maxStorageDays: p.approvedMaxStorageDays,
        coverageDays: p.stockCoverageDays,
      })
      return { ...p, currentStockKg: stock.quantity, stockSource: stock.source, stockEstimate: stock.estimate, inventoryStatus: status, status: status === 'OUT_OF_STOCK' ? 'CRITICAL' : status === 'LOW' || status === 'EXCESS' ? 'WARNING' : 'NORMAL' }
    })
    const productStockDetails: any[] = balances.map(p => {
      const names = resolveAllProductNames({
        productId: p.inventoryDetails?.productId ?? null,
        rawName: p.productName,
        catalogMap: translationCatalog,
      })
      return {
        ...p,
        id: p.canonicalId,
        name: p.productName,
        nameUz: names.uz,
        nameRu: names.ru,
        nameEn: names.en,
        currentStock: p.currentStockKg,
        stockSource: p.stockSource,
        stockEstimate: p.stockEstimate,
        totalInKg: p.inflowKg,
        totalOutKg: p.consumedKg,
        minStock: p.minStockThresholdKg,
        approvedMaxStorageDays: p.approvedMaxStorageDays,
        maxRecommendedStockKg: p.maxRecommendedInventoryKg,
        maxRecommendedSource: p.maxRecommendedSource,
        status: p.inventoryStatus,
        isNonPerishable: p.category !== 'PRIMARY',
      }
    })
    const warehouseSummary = summarizeWarehouseTotals(
      balances.map((p) => ({
        category: p.category,
        unit: p.unit,
        currentStock: p.currentStockKg,
        minStockLevel: p.minStockThresholdKg,
        maxRecommendedStock: p.maxRecommendedInventoryKg,
        maxStorageDays: p.approvedMaxStorageDays,
        coverageDays: p.stockCoverageDays,
      }))
    )
    sufficientCount = warehouseSummary.statusCounts.sufficient
    lowStockCount = warehouseSummary.statusCounts.low
    outOfStockCount = warehouseSummary.statusCounts.outOfStock
    excessStockCount = warehouseSummary.statusCounts.excess
    unknownStockCount = warehouseSummary.statusCounts.unknown
    negativeStockCount = warehouseSummary.statusCounts.negative
    totalStockRemainingKg = (warehouseSummary.primaryByUnit.kg?.partialKnownQty ?? inventoryReport.totals.endStock) as any
    totalStockRemainingDona = warehouseSummary.secondaryByUnit.dona?.totalQty ?? null
    const globalOperationalDays = operationalDaysSet.size
    const sufficiencyRate = balances.length ? Math.round((sufficientCount / balances.length) * 100) : null

    const inventoryOutflows = inventoryReport.movements.filter(m => m.type !== 'IN')
    const operationsSummary = {
      prixod: {
        totalKg: inventoryReport.totals.inflow,
        rejectedKg: Math.round(rejectedPrixodKg * 10) / 10,
        totalDona: Math.round(acceptedPrixodDona),
        totalCount: totalPrixodCount,
        items: prixodItems,
      },
      rasxod: {
        totalKg: inventoryReport.totals.outflow === null || inventoryReport.totals.kitchenTransfer === null ? null : inventoryReport.totals.outflow + inventoryReport.totals.kitchenTransfer,
        totalDona: inventoryOutflows.filter(m => m.unit === 'dona').reduce((n, m) => n + m.quantity, 0),
        totalCount: inventoryOutflows.length,
        // rows are served in pages by /api/director/consumption (they were ~2 MB of every load)
        items: [],
      },
      brak: {
        totalKg: Math.round(totalBrakKg * 10) / 10,
        actualDefectKg: Math.round(totalActualBrakKg * 10) / 10,
        naturalTechWasteKg: Math.round(totalNaturalTechWasteKg * 10) / 10,
        totalDona: Math.round(totalBrakDona),
        totalCount: brakItems.length,
        actualDefectCount: brakItems.filter((b) => b.wastageCategory === 'ACTUAL_DEFECT').length,
        defectRate: defectRatePercent === null ? null : Math.round(defectRatePercent * 10) / 10,
        items: brakItems,
      },
      ombor: {
        totalKg: inventoryReport.totals.endStock,
        totalDona: totalStockRemainingDona,
        totalCount: productStockDetails.length,
        sufficientCount,
        lowStockCount,
        outOfStockCount,
        unknownStockCount,
        negativeStockCount,
        primaryByUnit: warehouseSummary.primaryByUnit,
        secondaryByUnit: warehouseSummary.secondaryByUnit,
        scopeLabel: warehouseSummary.scopeLabel,
        items: productStockDetails.map((p) => ({
          productName: p.name,
          canonicalId: p.canonicalId,
          category: p.category,
          subCategory: p.subCategory,
          unit: p.unit || 'kg',
          currentStockKg: p.currentStock,
          stockSource: p.stockSource,
          stockEstimate: p.stockEstimate,
          inflowKg: p.totalInKg || 0,
          consumedKg: p.totalOutKg || 0,
          outputKg: null, // finished output is not part of the stock summary (totalOutKg is consumption)
          techWasteKg: 0,
          actualDefectKg: 0,
          avgDailyConsumptionKg: p.avgDailyConsumptionKg,
          avgWeeklyConsumptionKg: p.avgWeeklyConsumptionKg,
          maxRecommendedInventoryKg: p.maxRecommendedStockKg,
          maxRecommendedSource: p.maxRecommendedSource,
          stockCoverageDays: p.stockCoverageDays,
          stockCoverageWeeks: p.stockCoverageWeeks,
          approvedMaxStorageDays: p.approvedMaxStorageDays,
          minStockThresholdKg: p.minStock,
          inventoryStatus: p.status,
          status: p.status === 'OUT_OF_STOCK' || p.status === 'NEGATIVE_INTEGRITY_ERROR' ? 'CRITICAL' : p.status === 'LOW' || p.status === 'EXCESS' ? 'WARNING' : p.status === 'UNKNOWN' ? 'NO_DATA' : 'NORMAL',
          standardLossPercent: null,
          actualLossPercent: null,
          actualDefectPercent: null,
          yieldPercent: null,
          variancePercent: null,
          stages: {
            incoming: { defectKg: 0, reasons: {}, suppliers: {} },
            processing: { techWasteKg: 0, defectKg: 0, reasons: {} },
            storage: { defectKg: 0, reasons: {} },
          },
        })),
      },
    }

    // -------------------------------------------------------------------------
    // 5. CHARTS: 6 EXECUTIVE OPERATIONAL ANALYTICS
    // -------------------------------------------------------------------------
    
    // CHART 1: PRODUCTION DYNAMICS (Raw Material Consumed vs Finished Product Output over time)
    // The whole selected period is shown (not the last 30 days): up to 62 days day by day, up to ~a year by
    // week, longer by month. Sums are added up, the yield is recomputed from the sums.
    const dynDays = Array.from(dailyProductionMap.values()).sort((a, b) => a.date.localeCompare(b.date))
    const dynSpan = dynDays.length
      ? Math.round((Date.parse(dynDays[dynDays.length - 1].date) - Date.parse(dynDays[0].date)) / 86_400_000) + 1
      : 0
    const dynBucket: 'day' | 'week' | 'month' = dynSpan <= 62 ? 'day' : dynSpan <= 400 ? 'week' : 'month'
    const dd = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
    const bucketOf = (date: string): { key: string; label: string } => {
      if (dynBucket === 'day') return { key: date, label: dd(date) }
      if (dynBucket === 'month') return { key: date.slice(0, 7), label: `${date.slice(5, 7)}.${date.slice(0, 4)}` }
      const dow = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7
      const monday = new Date(Date.parse(`${date}T00:00:00Z`) - dow * 86_400_000).toISOString().slice(0, 10)
      const sunday = new Date(Date.parse(`${monday}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10)
      return { key: monday, label: `${dd(monday)}–${dd(sunday)}` }
    }
    const dynBuckets = new Map<string, { date: string; label: string; consumedKg: number; outputKg: number; outputBoxes: number; scrapKg: number }>()
    for (const day of dynDays) {
      const { key, label } = bucketOf(day.date)
      const cur = dynBuckets.get(key) || { date: dynBucket === 'month' ? `${key}-01` : key, label, consumedKg: 0, outputKg: 0, outputBoxes: 0, scrapKg: 0 }
      cur.consumedKg += day.consumedKg
      cur.outputKg += day.outputKg
      cur.outputBoxes += day.outputBoxes
      cur.scrapKg += day.scrapKg
      dynBuckets.set(key, cur)
    }
    const productionDynamics = Array.from(dynBuckets.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((item) => {
        const yieldPercent = item.consumedKg > 0 ? Math.round((item.outputKg / item.consumedKg) * 1000) / 10 : null
        return {
          date: item.date,
          label: item.label,
          bucket: dynBucket,
          consumedKg: Math.round(item.consumedKg * 10) / 10,
          outputKg: Math.round(item.outputKg * 10) / 10,
          outputBoxes: Math.round(item.outputBoxes),
          scrapKg: Math.round(item.scrapKg * 10) / 10,
          yieldPercent,
        }
      })

    // Legacy dailyTrends for backward compatibility
    const dailyTrends = productionDynamics.map((p) => ({
      date: p.date,
      arrivalsKg: p.consumedKg,
      outputBoxes: p.outputBoxes,
      rejectedKg: p.scrapKg,
      yieldPercent: p.yieldPercent,
    }))

    // CHART 2: DEFECT ANALYSIS BY STAGE (Incoming, Processing, Storage - Physical kg only, NO monetary valuation)
    // Strictly separates NATURAL_TECH_WASTE from ACTUAL_DEFECT
    const defectByProductMap = new Map<
      string,
      {
        product: string
        incomingKg: number
        processingKg: number
        storageKg: number
        totalDefectKg: number
        incidentsCount: number
        techWasteKg: number
        acts: any[]
      }
    >()

    // Helper to get or init defect entry
    const getOrInitDefect = (rawName: string) => {
      const pName = (rawName || "Noma'lum").trim()
      let curr = defectByProductMap.get(pName)
      if (!curr) {
        curr = {
          product: pName,
          incomingKg: 0,
          processingKg: 0,
          storageKg: 0,
          totalDefectKg: 0,
          incidentsCount: 0,
          techWasteKg: 0,
          acts: [],
        }
        defectByProductMap.set(pName, curr)
      }
      return curr
    }

    // A. Incoming rejected & conditional QC acts (Stage 1: INCOMING)
    incomingActs.forEach((act) => {
      const raw = (act.rawValues || {}) as any
      const isRejected = act.decisionRating === 2
      const isConditional =
        act.decisionRating === 3 ||
        raw?.isYellow === true ||
        (act.internalOxidation && act.internalOxidation > 0) ||
        (act.insectTraces && act.insectTraces > 0) ||
        (act.rotDiseases && act.rotDiseases > 0) ||
        act.noMechanicalDamage === 0 ||
        act.transportCondition === 0

      if (isRejected || isConditional) {
        const pName = (act.productName || "Noma'lum xomashyo").trim()
        // Only a rejected act with a recorded weight has a known defect quantity.
        // Conditional acceptance has no measured defect kg, and a missing weight stays unknown (null).
        const qty: number | null =
          isRejected && act.warehouseKg != null && act.warehouseKg > 0 ? act.warehouseKg : null
        const curr = getOrInitDefect(pName)
        if (qty !== null) {
          curr.incomingKg += qty
          curr.totalDefectKg += qty
        }
        curr.incidentsCount += 1
        curr.acts.push({
          id: `inc-act-${act.id}`,
          actNumber: act.actNumber,
          rejectionActNumber: act.rejectionActNumber || `RAD-${act.actNumber}`,
          stage: 'INCOMING',
          date: act.actDate,
          quantityKg: qty,
          reason: isRejected
            ? (act.decisionText || act.notes || "Sifat talabiga javob bermadi (Rad etilgan)")
            : (act.decisionText || "Shartli qabul (Harorat yoki sifat me'yordan chetlashgan)"),
          responsible: act.supplierName || "Ta'minotchi",
          inspector: act.inspectorName || 'Sifat nazoratchisi',
          isTechWaste: false,
        })
      }
    })

    // B. Inspector Defect Logs (Stages: INCOMING, PROCESSING, STORAGE)
    defectLogs.forEach((def) => {
      const pName = (def.product?.name || 'Mahsulot').trim()
      const qty = def.quantity || 0
      if (qty <= 0) return
      const stage =
        def.location === 'WAREHOUSE'
          ? 'STORAGE'
          : def.location === 'WORKSHOP' || def.location === 'PRODUCTION'
          ? 'PROCESSING'
          : 'INCOMING'

      const curr = getOrInitDefect(pName)
      if (stage === 'INCOMING') curr.incomingKg += qty
      else if (stage === 'STORAGE') curr.storageKg += qty
      else curr.processingKg += qty
      curr.totalDefectKg += qty
      curr.incidentsCount += 1

      curr.acts.push({
        id: `def-${def.id}`,
        actNumber: def.defectNumber || `BRAK-${def.id}`,
        stage,
        date: tashkentDate(def.createdAt),
        quantityKg: qty,
        reason: def.reason || def.defectType || 'Sifat talabiga javob bermadi',
        responsible: def.responsible || 'Javobgar aniqlanmagan',
        inspector: def.responsible || 'Sifat nazoratchisi',
        isTechWaste: false,
      })
    })

    // C. Packaging defects recorded in Production Shop Expenses (Stage 2: PROCESSING)
    shopExpenses.forEach((exp) => {
      if (exp.materials && typeof exp.materials === 'object') {
        Object.entries(exp.materials).forEach(([matName, matVal]) => {
          const num = typeof matVal === 'number' ? matVal : parseFloat(String(matVal))
          if (!isNaN(num) && num > 0 && matName.toLowerCase().includes('брак')) {
            const cleanName = matName.replace(/\s*брак\s*/gi, '').trim() || matName
            const curr = getOrInitDefect(cleanName)
            curr.processingKg += num
            curr.totalDefectKg += num
            curr.incidentsCount += 1
            curr.acts.push({
              id: `scrap-pkg-${exp.id}-${matName}`,
              actNumber: `PKG-${exp.date}`,
              stage: 'PROCESSING',
              date: exp.date,
              quantityKg: Math.round(num * 10) / 10,
              reason: 'Qadoqlash jarayonida yaroqsizga chiqqan quti/paket',
              responsible: 'Qadoqlash sexi',
              inspector: "Sex mas'uli",
              isTechWaste: false,
            })
          }
        })
      }
    })

    // D. Executive wastage logs (Processing & Storage, separating tech waste)
    wastageLogs.forEach((w) => {
      const pName = (w.productName || "Noma'lum mahsulot").trim()
      const qty = w.weightKg || 0
      if (qty <= 0) return
      const isTech = w.wastageType === 'NATURAL_TECH_WASTE'

      const curr = getOrInitDefect(pName)

      if (isTech) {
        curr.techWasteKg += qty
      } else {
        if (w.stage === 'INCOMING') curr.incomingKg += qty
        else if (w.stage === 'STORAGE') curr.storageKg += qty
        else curr.processingKg += qty
        curr.totalDefectKg += qty
        curr.incidentsCount += 1
      }

      curr.acts.push({
        id: `wlog-${w.id}`,
        actNumber: w.actNumber,
        stage: w.stage,
        date: w.incidentDate,
        quantityKg: qty,
        reason: w.detailedComment || w.reasonCategory || (isTech ? "Me'yoriy tabiiy tozalash chiqindisi" : 'Yaroqsiz mahsulot'),
        responsible: w.responsiblePersonName || 'Aniqlanmagan',
        inspector: w.reportedByName || "Mas'ul xodim",
        isTechWaste: isTech,
      })
    })

    const defectsByStage = Array.from(defectByProductMap.values())
      .filter((d) => d.totalDefectKg > 0 || d.techWasteKg > 0)
      .sort((a, b) => b.totalDefectKg - a.totalDefectKg)
      .slice(0, 10)
      .map((d) => {
        const names = resolveAllProductNames({
          rawName: d.product,
          catalogMap: translationCatalog,
        })
        return {
          ...d,
          nameUz: names.uz,
          nameRu: names.ru,
          nameEn: names.en,
          incomingKg: Math.round(d.incomingKg * 10) / 10,
          processingKg: Math.round(d.processingKg * 10) / 10,
          storageKg: Math.round(d.storageKg * 10) / 10,
          totalDefectKg: Math.round(d.totalDefectKg * 10) / 10,
          techWasteKg: Math.round(d.techWasteKg * 10) / 10,
        }
      })

    // CHART 3: INVENTORY STOCK COVERAGE (Perishable produce prioritized for director operational control)
    const inventoryStockCoverage = productStockDetails
      .filter((p) => !p.isNonPerishable && p.currentStock !== null && (p.currentStock > 0 || p.minStock !== null))
      .slice(0, 10)
      .map((p) => {
        const hasStrictCoverage = p.stockCoverageDays !== null && Number.isFinite(p.stockCoverageDays)
        const effectiveCoverageDays = hasStrictCoverage
          ? p.stockCoverageDays
          : p.currentStock === 0
            ? 0
            : p.currentStock !== null && p.currentStock > 0 && p.avgDailyConsumptionKg !== null && p.avgDailyConsumptionKg > 0
              ? Math.round((p.currentStock / p.avgDailyConsumptionKg) * 10) / 10
              : null
        return {
          id: p.id,
          name: p.name,
          nameUz: p.nameUz,
          nameRu: p.nameRu,
          nameEn: p.nameEn,
          unit: p.unit,
          currentStock: p.currentStock,
          avgDailyConsumptionKg: p.avgDailyConsumptionKg,
          stockCoverageDays: effectiveCoverageDays,
          isEstimatedCoverage: !hasStrictCoverage && effectiveCoverageDays !== null && p.currentStock > 0,
          approvedMaxStorageDays: p.approvedMaxStorageDays,
          maxRecommendedStockKg: p.maxRecommendedStockKg,
          minStock: p.minStock,
          status: p.status,
          totalInKg: p.totalInKg,
          totalOutKg: p.totalOutKg,
        }
      })

    // CHART 4: SUPPLIER OUTSTANDING DEBT (Not Yet Due vs Overdue in UZS)
    // The same balance as the Supplier debts page (src/lib/supplierDebts.ts): verified deliveries minus
    // payments, overdue after the payment term. A debt is a balance as of today, so it is not cut to the
    // selected period, and the totals cover every supplier (the chart shows the largest 10).
    const debtsAll = supplierDebtsResult.suppliers.filter((s: any) => s.remainingDebtUzs > 0)
    const supplierDebts = debtsAll.slice(0, 10).map((s: any) => {
      const priced = s.acts.filter((a: any) => a.totalAmount !== null)
      return {
        supplierName: s.name,
        totalDebtUzs: s.remainingDebtUzs,
        notYetDueUzs: s.notYetDueUzs,
        overdueUzs: s.overdueDebtUzs,
        actsCount: priced.length,
        totalKg: Math.round(priced.reduce((sum: number, a: any) => sum + (a.quantityKg || 0), 0) * 10) / 10,
        lastDeliveryDate: s.lastDeliveryDate,
        // unpaid deliveries, newest first (what the debt consists of)
        invoices: priced
          .filter((a: any) => a.settled === false)
          .slice(0, 100)
          .map((a: any) => ({
            id: `arrival-${a.id}`,
            actNumber: a.actNumber,
            date: a.date,
            dueDate: a.dueDate,
            productName: a.product,
            warehouseKg: a.quantityKg,
            pricePerKg: a.pricePerKg,
            amountUzs: a.totalAmount,
            isOverdue: a.isOverdue,
          })),
      }
    })

    const totalSupplierDebtUzs = supplierDebtsResult.summary.totalOutstandingDebtUzs
    const totalOverdueDebtUzs = supplierDebtsResult.summary.totalOverdueDebtUzs

    // CHART 5: PRODUCTION PLAN VS ACTUAL (linked to real DailyProductionPlans + LiveOrders + ShopExpenses)
    const topCategories = Array.from(categoryOutputMap.entries())
      .sort((a, b) => b[1].boxes - a[1].boxes)
      .slice(0, 5)

    const planFrom = reportPeriod.from || (dailyProductionPlans.length > 0 ? dailyProductionPlans.reduce((m, p) => (p.planDate < m ? p.planDate : m), reportPeriod.today) : reportPeriod.today)
    const planTo = reportPeriod.requestedTo || reportPeriod.today
    const scopedPlans = dailyProductionPlans.filter(
      (p) => p.status === 'ACTIVE' && p.planDate >= planFrom && p.planDate <= planTo
    )

    let productionPlanVsActual: any
    if (scopedPlans.length > 0) {
      const planActuals = extractVerifiedActualProductionFromRecords({
        orders: [],
        expenses: shopExpenses,
        liveOrders: allLiveProductionOrders,
        todayStr: reportPeriod.today,
      })
      const pvaSummary = calculatePlanVsActual({
        plans: dailyProductionPlans,
        actuals: planActuals,
        from: planFrom,
        to: planTo,
        todayStr: reportPeriod.today,
        productsCatalog: products,
        translationCatalog,
      })
      productionPlanVsActual = {
        hasPlan: true,
        message: null,
        items: pvaSummary.rows.slice(0, 8).map((r) => ({
          product: r.nameUz,
          nameUz: r.nameUz,
          nameRu: r.nameRu,
          nameEn: r.nameEn,
          plannedKg: Math.round(r.comparablePlanQty || r.plannedQty),
          actualKg: Math.round(r.actualQty || 0),
          actualBoxes: 0,
          deviationKg: Math.round(r.variance || 0),
          completionPercent: Math.round(r.achievementPercent || 0),
          status: r.status,
        })),
      }
    } else {
      productionPlanVsActual = {
        hasPlan: false,
        message: "Tasdiqlangan ishlab chiqarish rejasi (ProductionPlan) kiritilmagan",
        items: topCategories.map(([catName, val]) => ({
          product: catName,
          plannedKg: null,
          actualKg: Math.round(val.kg),
          actualBoxes: Math.round(val.boxes),
          deviationKg: null,
          completionPercent: null,
          status: 'NO_PLAN',
        })),
      }
    }

    // CHART 6: SUPPLIER DELIVERY PERFORMANCE & QUALITY
    const supplierPerfMap = new Map<
      string,
      {
        supplierName: string
        totalDeliveries: number
        acceptedKg: number
        rejectedKg: number
        rejectionCount: number
        qualityRatePercent: number | null
        rejections: any[]
      }
    >()

    incomingActs.forEach((act) => {
      const sName = (act.supplierName || 'Boshqa').trim()
      const qty = act.warehouseKg || 0
      const isRej = act.decisionRating === 2
      const curr = supplierPerfMap.get(sName) || {
        supplierName: sName,
        totalDeliveries: 0,
        acceptedKg: 0,
        rejectedKg: 0,
        rejectionCount: 0,
        qualityRatePercent: null,
        rejections: [],
      }
      curr.totalDeliveries += 1
      if (isRej) {
        curr.rejectedKg += qty
        curr.rejectionCount += 1
        curr.rejections.push({
          actNumber: act.actNumber,
          rejectionActNumber: act.rejectionActNumber || `RAD-${act.actNumber}`,
          date: act.actDate,
          product: act.productName,
          quantityKg: qty,
          reason: act.decisionText || act.notes || 'Sifat talabiga nomuvofiq',
        })
      } else {
        curr.acceptedKg += qty
      }
      supplierPerfMap.set(sName, curr)
    })

    const supplierPerformance = Array.from(supplierPerfMap.values())
      .filter((s) => s.totalDeliveries >= 2)
      .map((s) => {
        const totalKg = s.acceptedKg + s.rejectedKg
        const rate = totalKg > 0 ? Math.round((s.acceptedKg / totalKg) * 1000) / 10 : null
        return {
          supplierName: s.supplierName,
          totalDeliveries: s.totalDeliveries,
          acceptedKg: Math.round(s.acceptedKg),
          rejectedKg: Math.round(s.rejectedKg),
          rejectionCount: s.rejectionCount,
          qualityRatePercent: rate,
          rejections: s.rejections,
        }
      })
      .sort((a, b) => b.acceptedKg + b.rejectedKg - (a.acceptedKg + a.rejectedKg))
      .slice(0, 10)

    const stockDistribution = [
      { name: 'Yetarli', value: sufficientCount, color: '#10b981' },
      { name: 'Kam qolgan', value: lowStockCount, color: '#f59e0b' },
      { name: 'Tugagan', value: outOfStockCount, color: '#ef4444' },
      ...(excessStockCount > 0 ? [{ name: 'Ortiqcha (Me’yordan ko‘p)', value: excessStockCount, color: '#8b5cf6' }] : []),
      ...(unknownStockCount > 0 ? [{ name: 'Noma’lum', value: unknownStockCount, color: '#94a3b8' }] : []),
      ...(negativeStockCount > 0 ? [{ name: 'Manfiy xato', value: negativeStockCount, color: '#be123c' }] : []),
    ]

    // Real Shift Comparison from DailyQCChecklist or actual Category Outputs (Zero fake 0.075 or 0.6/0.4 multipliers!)
    const shiftAggMap = new Map<string, { outputBoxes: number; rejectedKg: number }>()
    dailyChecklists.forEach((chk) => {
      const sName = chk.shift || '1-Smena'
      const curr = shiftAggMap.get(sName) || { outputBoxes: 0, rejectedKg: 0 }
      curr.outputBoxes += chk.totalOutputBox || 0
      curr.rejectedKg += chk.rejectedKg || 0
      shiftAggMap.set(sName, curr)
    })

    const shiftComparison =
      shiftAggMap.size > 0
        ? Array.from(shiftAggMap.entries()).map(([shiftName, val]) => ({
            shift: shiftName,
            outputBoxes: Math.round(val.outputBoxes),
            rejectedKg: Math.round(val.rejectedKg),
          }))
        : topCategories.map(([catName, val]) => ({
            shift: catName,
            outputBoxes: Math.round(val.boxes),
            rejectedKg: 0,
          }))

    // -------------------------------------------------------------------------
    // 6. EMPLOYEE ACTIVITY & AUDIT SUMMARY (REQUIREMENT 11)
    // -------------------------------------------------------------------------
    const employeeActivityMap: Record<
      number,
      {
        userId: number
        name: string
        username: string
        role: string
        inspectionsCount: number
        checklistsCount: number
        transfersCount: number
        wastageActsCount: number
        logsCount: number
        totalActions: number
        lastActionAt: string | null
      }
    > = {}

    const userByNameMap = new Map<string, number>()
    const roleCountsMap: Record<string, number> = {}

    users.forEach((u) => {
      roleCountsMap[u.role] = (roleCountsMap[u.role] || 0) + 1
      userByNameMap.set(u.name.trim().toLowerCase(), u.id)
      employeeActivityMap[u.id] = {
        userId: u.id,
        name: u.name,
        username: u.username,
        role: u.role,
        inspectionsCount: 0,
        checklistsCount: 0,
        transfersCount: 0,
        wastageActsCount: 0,
        logsCount: 0,
        totalActions: 0,
        lastActionAt: null,
      }
    })

    const updateLastAction = (uid: number, dateStr: string) => {
      const emp = employeeActivityMap[uid]
      if (!emp) return
      if (!emp.lastActionAt || new Date(dateStr) > new Date(emp.lastActionAt)) {
        emp.lastActionAt = dateStr
      }
    }

    // 6A. Stock Transfers
    stockTransfers.forEach((tr) => {
      const dStr = tr.createdAt.toISOString()
      if (tr.issuedById && employeeActivityMap[tr.issuedById]) {
        employeeActivityMap[tr.issuedById].transfersCount++
        employeeActivityMap[tr.issuedById].totalActions++
        updateLastAction(tr.issuedById, dStr)
      }
      if (tr.receivedById && employeeActivityMap[tr.receivedById]) {
        employeeActivityMap[tr.receivedById].transfersCount++
        employeeActivityMap[tr.receivedById].totalActions++
        updateLastAction(tr.receivedById, dStr)
      }
    })

    // 6B. Daily QC Checklists
    dailyChecklists.forEach((chk) => {
      const uid = chk.inspectorId || (chk.inspector ? userByNameMap.get(chk.inspector.trim().toLowerCase()) : undefined)
      if (uid && employeeActivityMap[uid]) {
        employeeActivityMap[uid].checklistsCount++
        employeeActivityMap[uid].totalActions++
        updateLastAction(uid, chk.createdAt.toISOString())
      }
    })

    // 6C. Incoming Raw Material Acts
    incomingActs.forEach((act) => {
      const uid = act.inspectorName ? userByNameMap.get(act.inspectorName.trim().toLowerCase()) : undefined
      if (uid && employeeActivityMap[uid]) {
        employeeActivityMap[uid].inspectionsCount++
        employeeActivityMap[uid].totalActions++
        updateLastAction(uid, act.createdAt.toISOString())
      }
    })

    // 6D. Executive Wastage Logs
    wastageLogs.forEach((w) => {
      const uid = w.reportedById || (w.reportedByName ? userByNameMap.get(w.reportedByName.trim().toLowerCase()) : undefined)
      if (uid && employeeActivityMap[uid]) {
        employeeActivityMap[uid].wastageActsCount++
        employeeActivityMap[uid].totalActions++
        updateLastAction(uid, w.createdAt.toISOString())
      }
    })

    // 6E. System Audit Logs (counted over the whole period)
    logActivity.forEach((row) => {
      const uid = row.userId
      if (uid && employeeActivityMap[uid]) {
        employeeActivityMap[uid].logsCount += row._count._all
        employeeActivityMap[uid].totalActions += row._count._all
        if (row._max.createdAt) updateLastAction(uid, row._max.createdAt.toISOString())
      }
    })

    const employeeStats = Object.values(employeeActivityMap).sort((a, b) => b.totalActions - a.totalActions)

    const employeeActivityChart = employeeStats
      .filter((emp) => emp.totalActions > 0)
      .slice(0, 7)
      .map((emp) => ({
        name: emp.name,
        actions: emp.totalActions,
        checklists: emp.checklistsCount,
        inspections: emp.inspectionsCount,
        transfers: emp.transfersCount,
        role: emp.role,
      }))

    // -------------------------------------------------------------------------
    // 7. SUSPICIOUS ALERTS EVALUATION
    // -------------------------------------------------------------------------
    interface AlertItem {
      id: string
      type: 'CRITICAL' | 'WARNING' | 'ATTENTION'
      alertCategory: 'CRITICAL' | 'LOW_STOCK' | 'EXCESS' | 'OTHER'
      section: string
      sectionUz: string
      sectionRu: string
      sectionEn: string
      title: string
      titleUz: string
      titleRu: string
      titleEn: string
      description: string
      descriptionUz: string
      descriptionRu: string
      descriptionEn: string
      responsiblePerson: string
      date: string
      value: string
      threshold: string
    }

    const alerts: AlertItem[] = []

    stockTransfers.forEach((tr) => {
      const pNames = resolveAllProductNames({
        productId: tr.productId ?? null,
        rawName: tr.product?.name || 'Mahsulot',
        catalogMap: translationCatalog,
      })
      const issued = tr.issuedQuantity || 0
      const disc = tr.discrepancy || 0
      if (issued > 0 && disc > 0) {
        const pct = (disc / issued) * 100
        if (pct >= discrepancyThreshold) {
          const titleUz = `Ombordan berishda nomuvofiqlik (kamomad: ${pct.toFixed(1)}%) — ${pNames.uz}`
          const titleRu = `Недостача при отпуске со склада (${pct.toFixed(1)}%) — ${pNames.ru}`
          const titleEn = `Warehouse issue discrepancy (${pct.toFixed(1)}%) — ${pNames.en}`
          const descUz = `${pNames.uz}: Ombor chiqardi ${issued} ${tr.issuedUnit}, qabul qilindi ${tr.receivedQuantity} ${tr.issuedUnit}. Kamomad farqi: ${disc} ${tr.issuedUnit}. Sababi: ${tr.discrepancyReason || "Izoh yo'q"}`
          const descRu = `${pNames.ru}: Отпущено со склада ${issued} ${tr.issuedUnit}, принято ${tr.receivedQuantity} ${tr.issuedUnit}. Расхождение: ${disc} ${tr.issuedUnit}. Причина: ${tr.discrepancyReason || 'Не указана'}`
          const descEn = `${pNames.en}: Issued ${issued} ${tr.issuedUnit}, received ${tr.receivedQuantity} ${tr.issuedUnit}. Discrepancy: ${disc} ${tr.issuedUnit}.`
          alerts.push({
            id: `transfer-${tr.id}`,
            type: 'CRITICAL',
            alertCategory: 'CRITICAL',
            section: 'Ombor',
            sectionUz: 'Ombor',
            sectionRu: 'Склад',
            sectionEn: 'Warehouse',
            title: titleUz,
            titleUz,
            titleRu,
            titleEn,
            description: descUz,
            descriptionUz: descUz,
            descriptionRu: descRu,
            descriptionEn: descEn,
            responsiblePerson: tr.issuedByName || tr.receivedByName || 'Ombor xodimi',
            date: tr.createdAt.toISOString(),
            value: `${pct.toFixed(1)}% (${disc} kg)`,
            threshold: `${discrepancyThreshold}%`,
          })
        }
      }
      if (tr.isFifoException) {
        const titleUz = `FIFO navbatidan QC ruxsati bilan istisno: ${pNames.uz}`
        const titleRu = `Исключение FIFO с разрешения QC: ${pNames.ru}`
        const titleEn = `QC-approved FIFO exception: ${pNames.en}`
        const descUz = `Asl partiya #${tr.originalFifoBatchNumber} o'rniga #${tr.batch?.batchNumber} berildi (${tr.issuedQuantity} ${tr.issuedUnit}). Sabab: ${tr.exceptionReason}`
        const descRu = `Вместо партии #${tr.originalFifoBatchNumber} выдана #${tr.batch?.batchNumber} (${tr.issuedQuantity} ${tr.issuedUnit}). Причина: ${tr.exceptionReason}`
        const descEn = `Issued #${tr.batch?.batchNumber} instead of #${tr.originalFifoBatchNumber} (${tr.issuedQuantity} ${tr.issuedUnit}). Reason: ${tr.exceptionReason}`
        alerts.push({
          id: `fifo-exc-${tr.id}`,
          type: 'ATTENTION',
          alertCategory: 'OTHER',
          section: 'FIFO / QC Istisnosi',
          sectionUz: 'FIFO / QC istisnosi',
          sectionRu: 'Исключение FIFO / QC',
          sectionEn: 'FIFO / QC Exception',
          title: titleUz,
          titleUz,
          titleRu,
          titleEn,
          description: descUz,
          descriptionUz: descUz,
          descriptionRu: descRu,
          descriptionEn: descEn,
          responsiblePerson: `QC: ${tr.authorizedByQcName || '-'} / Ombor: ${tr.issuedByName || '-'}`,
          date: (tr.exceptionTimestamp || tr.issuedAt).toISOString(),
          value: `#${tr.batch?.batchNumber}`,
          threshold: `FIFO: #${tr.originalFifoBatchNumber}`,
        })
      }
    })

    productStockDetails.forEach((prod) => {
      const uzName = prod.nameUz || prod.name
      const ruName = prod.nameRu || prod.name
      const enName = prod.nameEn || prod.name
      const inKg = prod.totalInKg ?? 0
      const outKg = prod.totalOutKg ?? 0
      if (prod.status === 'OUT_OF_STOCK') {
        const titleUz = `Omborda mahsulot tugagan: ${uzName}`
        const titleRu = `На складе закончился товар: ${ruName}`
        const titleEn = `Out of stock: ${enName}`
        const descUz = `Hozirgi qoldiq: 0 ${prod.unit}. Jami kirim: ${inKg} ${prod.unit}, Sarf: ${outKg} ${prod.unit}.`
        const descRu = `Текущий остаток: 0 ${prod.unit}. Всего приход: ${inKg} ${prod.unit}, Расход: ${outKg} ${prod.unit}.`
        const descEn = `Current stock: 0 ${prod.unit}. Total in: ${inKg} ${prod.unit}, Out: ${outKg} ${prod.unit}.`
        alerts.push({
          id: `stock-out-${prod.id}`,
          type: 'CRITICAL',
          alertCategory: 'CRITICAL',
          section: 'Ombor',
          sectionUz: 'Ombor',
          sectionRu: 'Склад',
          sectionEn: 'Warehouse',
          title: titleUz,
          titleUz,
          titleRu,
          titleEn,
          description: descUz,
          descriptionUz: descUz,
          descriptionRu: descRu,
          descriptionEn: descEn,
          responsiblePerson: 'Ombor xodimi',
          date: new Date().toISOString(),
          value: `0 ${prod.unit}`,
          threshold: prod.minStock ? `Min ${prod.minStock} ${prod.unit}` : ' > 0 kg',
        })
      } else if (prod.status === 'EXCESS') {
        const titleUz = `Me'yordan ortiqcha zaxira (buzilish xavfi): ${uzName}`
        const titleRu = `Избыточный запас (риск порчи): ${ruName}`
        const titleEn = `Excess stock (spoilage risk): ${enName}`
        const descUz = `Hozirgi qoldiq: ${prod.currentStock} ${prod.unit}${prod.stockCoverageDays != null ? ` (${prod.stockCoverageDays} kunlik zaxira)` : ''}. Tasdiqlangan maksimal me'yor: ${prod.maxRecommendedStockKg} ${prod.unit} (${prod.approvedMaxStorageDays} kun).`
        const descRu = `Текущий остаток: ${prod.currentStock} ${prod.unit}${prod.stockCoverageDays != null ? ` (на ${prod.stockCoverageDays} дн.)` : ''}. Макс. норма: ${prod.maxRecommendedStockKg} ${prod.unit} (${prod.approvedMaxStorageDays} дн.).`
        const descEn = `Current stock: ${prod.currentStock} ${prod.unit}${prod.stockCoverageDays != null ? ` (${prod.stockCoverageDays} days)` : ''}. Max recommended: ${prod.maxRecommendedStockKg} ${prod.unit} (${prod.approvedMaxStorageDays} days).`
        alerts.push({
          id: `stock-excess-${prod.id}`,
          type: 'WARNING',
          alertCategory: 'EXCESS',
          section: 'Ombor',
          sectionUz: 'Ombor',
          sectionRu: 'Склад',
          sectionEn: 'Warehouse',
          title: titleUz,
          titleUz,
          titleRu,
          titleEn,
          description: descUz,
          descriptionUz: descUz,
          descriptionRu: descRu,
          descriptionEn: descEn,
          responsiblePerson: "Ta'minot va Ombor",
          date: new Date().toISOString(),
          value: `${prod.currentStock} ${prod.unit}`,
          threshold: `Max ${prod.maxRecommendedStockKg} ${prod.unit}`,
        })
      } else if (prod.status === 'LOW') {
        const titleUz = `Mahsulot zaxirasi kam qoldi: ${uzName}`
        const titleRu = `Низкий остаток товара: ${ruName}`
        const titleEn = `Low stock warning: ${enName}`
        // coverage is unknown when consumption is not reliable: then it is left out, not shown as "- kun"
        const cov = prod.stockCoverageDays
        const descUz = `Hozirgi qoldiq: ${prod.currentStock} ${prod.unit}${cov != null ? ` (Qoplash muddati: ${cov} kun)` : ''}.`
        const descRu = `Текущий остаток: ${prod.currentStock} ${prod.unit}${cov != null ? ` (Покрытие: ${cov} дн.)` : ''}.`
        const descEn = `Current stock: ${prod.currentStock} ${prod.unit}${cov != null ? ` (Coverage: ${cov} days)` : ''}.`
        alerts.push({
          id: `stock-low-${prod.id}`,
          type: 'ATTENTION',
          alertCategory: 'LOW_STOCK',
          section: 'Ombor',
          sectionUz: 'Ombor',
          sectionRu: 'Склад',
          sectionEn: 'Warehouse',
          title: titleUz,
          titleUz,
          titleRu,
          titleEn,
          description: descUz,
          descriptionUz: descUz,
          descriptionRu: descRu,
          descriptionEn: descEn,
          responsiblePerson: "Ombor / Ta'minot",
          date: new Date().toISOString(),
          value: `${prod.currentStock} ${prod.unit}`,
          threshold: prod.minStock ? `Min ${prod.minStock} ${prod.unit}` : '1 kunlik sarf',
        })
      }
    })

    incomingActs.forEach((act) => {
      if (act.decisionRating === 2) {
        const pNames = resolveAllProductNames({
          rawName: act.productName,
          catalogMap: translationCatalog,
        })
        const titleUz = `Rad etilgan xomashyo yetkazib berilishi: ${pNames.uz}`
        const titleRu = `Отклоненная поставка сырья: ${pNames.ru}`
        const titleEn = `Rejected raw material delivery: ${pNames.en}`
        const descUz = `Ta'minotchi: ${act.supplierName}. Rad etish akti: ${act.rejectionActNumber || `REJ-AKT-${act.actNumber}`}. Miqdor: ${act.warehouseKg} kg. Sababi: ${act.decisionText || 'Sifat talablariga nomuvofiq'}.`
        const descRu = `Поставщик: ${act.supplierName}. Акт отклонения: ${act.rejectionActNumber || `REJ-AKT-${act.actNumber}`}. Кол-во: ${act.warehouseKg} кг. Причина: ${act.decisionText || 'Не соответствует требованиям качества'}.`
        const descEn = `Supplier: ${act.supplierName}. Rejection act: ${act.rejectionActNumber || `REJ-AKT-${act.actNumber}`}. Qty: ${act.warehouseKg} kg. Reason: ${act.decisionText || 'Quality mismatch'}.`
        alerts.push({
          id: `act-alert-${act.id}`,
          type: 'CRITICAL',
          alertCategory: 'CRITICAL',
          section: 'Sifat nazorati',
          sectionUz: 'Sifat nazorati',
          sectionRu: 'Контроль качества',
          sectionEn: 'Quality Control',
          title: titleUz,
          titleUz,
          titleRu,
          titleEn,
          description: descUz,
          descriptionUz: descUz,
          descriptionRu: descRu,
          descriptionEn: descEn,
          responsiblePerson: act.inspectorName || 'Sifat inspektori',
          date: act.actDate,
          value: `${act.warehouseKg} kg`,
          threshold: '0 kg (Rad etildi)',
        })
      }
    })

    // -------------------------------------------------------------------------
    // 8. SALES, STAGE D FINAL QC, SURVEYS & KITCHEN
    // -------------------------------------------------------------------------
    let totalSalesRevenue = 0
    salesOrders.forEach((so) => {
      if (so.status !== 'CANCELLED') {
        totalSalesRevenue += so.totalAmount || 0
      }
    })

    let totalFinalQcCheckedKg = 0
    let totalFinalQcApprovedKg = 0
    let totalFinalQcRejectedKg = 0
    shippingLogs.forEach((sh) => {
      const w = sh.weight || 0
      totalFinalQcCheckedKg += w
      if (sh.finalQcStatus === 'REJECTED') totalFinalQcRejectedKg += w
      else totalFinalQcApprovedKg += w
    })

    let totalSurveyResponses = 0
    let totalSurveyRatingSum = 0
    let totalSurveyRatingCount = 0

    surveys.forEach((s) => {
      s.responses.forEach((resp) => {
        totalSurveyResponses++
        resp.answers.forEach((ans) => {
          const val = parseFloat(ans.answerValue)
          if (!isNaN(val) && val >= 1 && val <= 5) {
            totalSurveyRatingSum += val
            totalSurveyRatingCount++
          }
        })
      })
    })

    const avgSurveyRating =
      totalSurveyRatingCount > 0 ? Math.round((totalSurveyRatingSum / totalSurveyRatingCount) * 100) / 100 : null
    const surveySatisfactionPercent =
      avgSurveyRating !== null ? Math.round((avgSurveyRating / 5) * 100 * 10) / 10 : null

    let totalMealFeedbacks = 0
    let goodFeedbacks = 0
    const safeMealLogs = Array.isArray(mealLogs) ? mealLogs : []
    safeMealLogs.forEach((m: any) => {
      ;(m.feedbacks || []).forEach((f: any) => {
        totalMealFeedbacks++
        if (f.rating === 'GOOD') goodFeedbacks++
      })
    })
    const kitchenSatisfactionPercent =
      totalMealFeedbacks > 0 ? Math.round((goodFeedbacks / totalMealFeedbacks) * 100) : null
    const latestMeal = safeMealLogs[0] || null

    // Requirement 5: Production Yield (%) vs Stock-Relative Output (%)
    const totalAvailableRawMaterialsKg = sumKnown([inventoryReport.totals.startStock, inventoryReport.totals.inflow])
    const actualOutputKg = sumKnown(inventoryReport.outputs.map(o => o.quantity))
    const actualConsumedKg = inventoryReport.totals.outflow
    const avgYieldPercent = actualOutputKg !== null && actualConsumedKg !== null && actualConsumedKg > 0 ? Math.round(actualOutputKg / actualConsumedKg * 1000) / 10 : null
    const stockRelativeOutputPercent =
      totalAvailableRawMaterialsKg !== null && totalAvailableRawMaterialsKg > 0 && actualOutputKg !== null
        ? Math.round((actualOutputKg / totalAvailableRawMaterialsKg) * 1000) / 10
        : null

    const payload = {
      period,
      hasData: inventoryReport.hasData,
      // the full inventory report (~1 MB: movements, issues, reconciliation) is not used by the page;
      // only its totals are sent. /api/director/stock-balance serves the report itself.
      inventoryTotals: inventoryReport.totals,
      startDate: startDate ? startDate.toISOString() : null,
      endDate: endDate.toISOString(),
      operationalDaysCount: globalOperationalDays,
      thresholds: {
        discrepancyThreshold,
        minYieldThreshold,
        maxRejectThreshold,
      },
      charts: {
        dailyTrends,
        productionDynamics,
        defectsByStage,
        inventoryStockCoverage,
        supplierDebts,
        productionPlanVsActual,
        liveProductionOrders,
        supplierPerformance,
        stockDistribution,
        shiftComparison,
        employeeActivityChart,
      },
      kpis: {
        arrivals: {
          totalKg: Math.round(totalPrixodKg * 10) / 10, // same precision as acceptedKg (accepted must never exceed total)
          acceptedKg: inventoryReport.totals.inflow,
          rejectedKg: Math.round(rejectedPrixodKg * 10) / 10,
          rejectionRate: totalPrixodKg > 0 ? Math.round((rejectedPrixodKg / totalPrixodKg) * 1000) / 10 : null,
          totalCount: totalPrixodCount,
          rejectedCount: incomingActs.filter((a) => a.decisionRating === 2).length,
        },
        production: {
          totalOutputBoxes: Math.round(totalOutputBoxes),
          totalOutputKg: actualOutputKg,
          totalConsumedKg: inventoryReport.totals.outflow,
          openingUsableStockKg: inventoryReport.totals.startStock,
          totalAvailableRawMaterialsKg,
          rejectedKg: Math.round(totalActualBrakKg),
          naturalTechWasteKg: Math.round(totalNaturalTechWasteKg),
          checklistsCount: shopExpenses.length,
          ordersCount: shopExpenses.length,
          avgYieldPercent,
          productionYieldPercent: avgYieldPercent,
          stockRelativeOutputPercent,
          plannedOutput: Math.round(totalRasxodKg),
          actualOutput: actualOutputKg,
        },
        warehouse: {
          totalProductsCount: productStockDetails.length,
          sufficientCount,
          lowStockCount,
          outOfStockCount,
          excessStockCount,
          unknownStockCount,
          negativeStockCount,
          sufficiencyRate,
          totalInventoryKg: inventoryReport.totals.endStock,
          totalInventoryDona: totalStockRemainingDona,
          primaryByUnit: warehouseSummary.primaryByUnit,
          secondaryByUnit: warehouseSummary.secondaryByUnit,
          scopeLabel: warehouseSummary.scopeLabel,
          totalsByUnit: inventoryReport.totals.byUnit,
          transfersCount: stockTransfers.length,
          fifoExceptionsCount: stockTransfers.filter((t) => t.isFifoException).length,
          transfersIssuedKg: Math.round(totalTransfersIssuedKg),
          transfersReceivedKg: Math.round(totalTransfersReceivedKg),
          transfersDiscrepancyKg: Math.round(totalTransfersDiscrepancyKg),
        },
        finalQc: {
          checkedKg: Math.round(totalFinalQcCheckedKg),
          approvedKg: Math.round(totalFinalQcApprovedKg),
          rejectedKg: Math.round(totalFinalQcRejectedKg),
          shipmentsCount: shippingLogs.length,
        },
        sales: {
          ordersCount: salesOrders.length,
          revenue: totalSalesRevenue,
        },
        surveys: {
          responsesCount: totalSurveyResponses,
          avgRating: avgSurveyRating,
          satisfactionPercent: surveySatisfactionPercent,
        },
        employees: {
          totalUsers: users.length,
          activeUsersWithActions: employeeStats.filter((e) => e.totalActions > 0).length,
          roleBreakdown: roleCountsMap,
        },
        defectAnalytics: {
          totalBrakKg: Math.round(totalBrakKg),
          actualDefectKg: Math.round(totalActualBrakKg),
          totalBrakDona: Math.round(totalBrakDona),
          naturalTechWasteKg: Math.round(totalNaturalTechWasteKg),
          defectRatePercent: defectRatePercent === null ? null : Math.round(defectRatePercent * 10) / 10,
        },
        debts: {
          totalSupplierDebtUzs,
          totalOverdueDebtUzs,
          indebtedSuppliersCount: supplierDebtsResult.summary.suppliersWithDebtCount,
        },
        financialLoss: {
          totalBrakKg: Math.round(totalActualBrakKg),
          naturalTechWasteKg: Math.round(totalNaturalTechWasteKg),
          avgRawCostPerKg: null,
          estimatedLossUzs: null,
        },
        kitchen: {
          mealsCount: safeMealLogs.length,
          latestMeal: latestMeal
            ? {
                mealName: latestMeal.mealName,
                preparedBy: latestMeal.preparedBy,
                cookedDate: latestMeal.cookedDate,
                servings: latestMeal.servings || 0,
              }
            : null,
          totalFeedbacks: totalMealFeedbacks,
          satisfactionPercent: kitchenSatisfactionPercent,
        },
      },
      operationsSummary,
      alerts,
      details: {
        productStockDetails,
        productBalances: balances,
        recentChecklists: dailyChecklists.slice(0, 100),
        recentShopArrivals: shopArrivals
          .filter((sa) => {
            const raw = (sa.nomenclature || '').trim()
            if (!raw || /^[\s?\uFFFD\-_.]+$/.test(raw) || raw.replace(/[\uFFFD\s?\-_.]/g, '').length < 2) return false
            return true
          })
          .map((sa) => {
            const norm = (sa.nomenclature || '').trim().toLowerCase()
            const matchedBatch =
              (sa.batch && sa.batch.trim() !== '')
                ? sa.batch
                : arrivalBatchLookup.get(`${sa.date}_${norm}`) || latestBatchByProduct.get(norm) || ''
            // only the fields the page shows (the full rows of a long period weigh megabytes)
            return {
              id: sa.id,
              date: sa.date,
              nomenclature: sa.nomenclature,
              quantity: sa.quantity,
              supplier: sa.supplier,
              batch: matchedBatch,
              ttnNumber: sa.ttnNumber,
              temperature: sa.temperature,
              finalDecision: sa.finalDecision,
              createdAt: sa.createdAt,
            }
          }),
        recentShopExpenses: shopExpenses.slice(0, 100),
        recentIncomingActs: incomingActs.map((act) => ({
          id: act.id,
          actNumber: act.actNumber,
          actDate: act.actDate,
          productName: act.productName,
          supplierName: act.supplierName,
          temperature: act.temperature,
          batchNumber: act.batchNumber,
          decisionRating: act.decisionRating,
          decisionText: act.decisionText,
          warehouseKg: act.warehouseKg,
          rejectionActNumber: act.rejectionActNumber,
          inspectorName: act.inspectorName,
          pricePerKg: act.pricePerKg,
          notes: act.notes,
          createdAt: act.createdAt,
        })),
        recentTransfers: stockTransfers.slice(0, 50),
        recentSalesOrders: salesOrders.slice(0, 50),
        recentDefectLogs: defectLogs.slice(0, 50),
        recentWastageLogs: wastageLogs.slice(0, 50),
        recentShippingLogs: shippingLogs.slice(0, 50),
        recentLogs: logs.slice(0, 100),
        employeeStats,
        recentSurveys: surveys.slice(0, 20).map((s) => ({ ...s, responses: s.responses.slice(0, 50) })),
        recentMealLogs: safeMealLogs.slice(0, 20),
      },
    }

      return payload
    }

    let cachedResult = await getCachedComputed(
      cacheKey,
      ALL_CACHE_DOMAINS,
      () => computeDirectorPayload(forceFresh),
      { forceFresh, client: prisma }
    )

    if (!forceFresh && cachedResult.hit && hasOverdueLiveOrder(cachedResult.data?.charts?.liveProductionOrders)) {
      cachedResult = await getCachedComputed(
        cacheKey,
        ALL_CACHE_DOMAINS,
        () => computeDirectorPayload(true),
        { forceFresh: true, client: prisma }
      )
    }

    return NextResponse.json(cachedResult.data, {
      headers: {
        'X-Director-Cache': cachedResult.hit ? 'HIT' : 'MISS',
        // Not part of the shared cached payload: identifies who this response was served to
        'X-Director-Viewer': `${session.id ?? ''}:${String(session.role || '').toUpperCase()}`,
        'X-Cache-Dep-Sig': cachedResult.depSig,
      },
    })
  } catch (error: any) {
    if (error instanceof ReportInputError) return NextResponse.json({ error: error.message }, { status: 400 })
    return serverErrorResponse(error, 'Error fetching director dashboard stats', 'Statistikani yuklashda xatolik')
  }
}
