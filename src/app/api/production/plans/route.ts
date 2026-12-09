import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { prisma } from '@/lib/prisma'
import { getCachedComputed } from '@/lib/erpCache'
import { resolveProductMeta } from '@/lib/productTaxonomy'
import { resolveReportPeriod, shiftDate, tashkentDate, ReportInputError } from '@/lib/reportPeriod'
import { loadProductTranslationCatalog } from '@/lib/productTranslationsStore'
import {
  calculatePlanVsActual,
  DailyProductionPlanRecord,
  extractVerifiedActualProductionFromRecords,
  loadDailyProductionPlans,
  saveDailyProductionPlans,
} from '@/lib/productionPlanService'
import { reconcileAndAutoCompleteLiveOrders } from '@/lib/productionLiveOrderService'
import { randomUUID } from 'node:crypto'

export const dynamic = 'force-dynamic'

const READ_ROLES = new Set(['DIRECTOR', 'ADMIN', 'PRODUCTION_MANAGER', 'PRODUCTION', 'OPERATOR'])
const WRITE_ROLES = new Set(['ADMIN', 'PRODUCTION_MANAGER', 'PRODUCTION', 'OPERATOR'])

export function canReadProductionPlans(role?: string | null): boolean {
  return Boolean(role && READ_ROLES.has(role.toUpperCase()))
}

export function canManageProductionPlans(role?: string | null): boolean {
  return Boolean(role && WRITE_ROLES.has(role.toUpperCase()))
}

export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session || !canReadProductionPlans(session.role)) {
      return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const fromParam = searchParams.get('from') || searchParams.get('dateFrom') || ''
    const toParam = searchParams.get('to') || searchParams.get('dateTo') || ''
    const periodParam = searchParams.get('period') || (fromParam || toParam ? 'custom' : 'month')

    const resolved = resolveReportPeriod({
      from: fromParam || undefined,
      to: toParam || undefined,
      period: periodParam,
    })

    // one product (the director sees one product at a time): its plan, estimate and output only
    const productParam = (searchParams.get('product') || '').trim()
    const forceFreshParam = searchParams.get('fresh')
    const forceFresh = forceFreshParam === '1' || forceFreshParam === 'true'
    const todayStr = resolved.today
    const effectiveFrom = resolved.from || `${todayStr.slice(0, 7)}-01`
    const effectiveTo = resolved.requestedTo

    // chart: years for a span of years, months for a year, calendar weeks for a month, else days
    const spanDays = Math.round((Date.parse(`${effectiveTo}T00:00:00Z`) - Date.parse(`${effectiveFrom}T00:00:00Z`)) / 86_400_000) + 1
    const groupByChart: 'years' | 'months' | 'weeks' | 'days' =
      effectiveFrom.slice(0, 4) !== effectiveTo.slice(0, 4)
        ? 'years'
        : periodParam === 'year' || (effectiveFrom.endsWith('-01-01') && effectiveTo.endsWith('-12-31')) || spanDays > 62
          ? 'months'
          : periodParam === 'month' && effectiveFrom.slice(0, 7) === effectiveTo.slice(0, 7)
            ? 'weeks'
            : 'days'
    // the estimated plan needs the 4 weeks before the period (or before today, for a period ahead)
    const historyFrom = shiftDate(effectiveFrom < todayStr ? effectiveFrom : todayStr, -35)
    const historyTo = resolved.to > todayStr ? todayStr : resolved.to

    const yearNum = Number(effectiveFrom.slice(0, 4))
    const monthNum = Number(effectiveFrom.slice(5, 7))
    const cacheKey = `production:plans:${todayStr}:${effectiveFrom}:${effectiveTo}:${resolved.to}:${groupByChart}:${productParam}`

    const computePlansPayload = async (bypassSubCaches: boolean) => {
      const [{ data: plans }, orders, { data: expenses }, { data: products }, { data: translationCatalog }] = await Promise.all([
        getCachedComputed(
          'slice:production:dailyPlans',
          ['production'],
          () => loadDailyProductionPlans(),
          { forceFresh: bypassSubCaches, client: prisma }
        ),
        prisma.productionOrder.findMany({
          where: {
            createdAt: {
              ...(resolved.startInstant ? { gte: resolved.startInstant } : {}),
              lt: resolved.endExclusive,
            },
          },
          include: {
            recipe: {
              include: {
                outputProduct: { select: { id: true, name: true, unit: true } },
              },
            },
          },
        }),
        getCachedComputed(
          `slice:plans:expenses:${historyFrom}:${historyTo}`,
          ['expenses'],
          () =>
            prisma.shopExpense.findMany({
              where: {
                date: {
                  gte: historyFrom,
                  lte: historyTo,
                },
              },
              select: { id: true, date: true, outputs: true, balances: true, matrix: true, materials: true, createdAt: true, updatedAt: true, editedAt: true },
            }),
          { forceFresh: bypassSubCaches, client: prisma }
        ),
        getCachedComputed(
          'slice:plans:activeProducts',
          ['products'],
          () =>
            prisma.product.findMany({
              where: { isActive: true },
              select: { id: true, name: true, unit: true, type: true },
              orderBy: { name: 'asc' },
            }),
          { forceFresh: bypassSubCaches, client: prisma }
        ),
        getCachedComputed(
          'slice:shared:translationCatalog',
          ['products'],
          () => loadProductTranslationCatalog(),
          { forceFresh: bypassSubCaches, client: prisma }
        ),
      ])

      const { orders: liveOrders } = await reconcileAndAutoCompleteLiveOrders({ shopExpenses: expenses, persist: false })

      const actuals = extractVerifiedActualProductionFromRecords({
        orders,
        expenses,
        liveOrders,
        todayStr,
      })

      // a day counts as reported when its daily report has finished output (empty auto-created days do not)
      const reportDays = [...new Set(actuals.filter((a) => a.source.startsWith('ShopExpense:')).map((a) => a.date))]
      const calc = (planList: typeof plans, actualList: typeof actuals, chartUnit?: string) => calculatePlanVsActual({
        plans: planList,
        actuals: actualList,
        from: effectiveFrom,
        to: effectiveTo,
        todayStr,
        groupByChart,
        year: yearNum,
        month: monthNum,
        productsCatalog: products,
        translationCatalog,
        history: actualList,
        reportDays,
        chartUnit,
      })
      const everything = calc(plans, actuals)
      // the products of the period, the largest (output, else estimate, else plan) first
      const size = (r: (typeof everything.rows)[number]) => r.actualQty ?? r.estimatedQty ?? r.plannedQty ?? 0
      const productOptions = [...everything.rows].sort((x, y) => size(y) - size(x)).map((r) => ({
        canonicalId: r.canonicalId,
        productId: r.productId,
        productName: r.productName,
        nameUz: r.nameUz,
        nameRu: r.nameRu,
        nameEn: r.nameEn,
        unit: r.unit,
      }))
      const chosen = productParam ? productOptions.find((o) => o.canonicalId === productParam) : null
      const summary = productParam
        ? calc(
            plans.filter((p) => p.canonicalId === productParam),
            actuals.filter((a) => a.canonicalId === productParam),
            chosen?.unit || 'kg'
          )
        : everything

      const periodPlans = plans
        .filter((p) => p.status === 'ACTIVE' && p.planDate >= effectiveFrom && p.planDate <= effectiveTo)
        .sort((a, b) => b.planDate.localeCompare(a.planDate))

      const periodLiveOrders = liveOrders.filter(
        (lo) => lo.date >= effectiveFrom && lo.date <= effectiveTo
      )

      return {
        success: true,
        selectedPeriod: { from: effectiveFrom, to: effectiveTo },
        effectivePeriod: summary.effectivePeriod,
        generatedAt: new Date().toISOString(),
        plans: periodPlans,
        liveOrders: periodLiveOrders,
        allLiveOrders: liveOrders,
        summary,
        productOptions,
      }
    }

    let cachedPlans = await getCachedComputed(
      cacheKey,
      ['production', 'expenses', 'products'],
      () => computePlansPayload(forceFresh),
      { forceFresh, client: prisma }
    )

    const nowMs = Date.now()
    const hasDueLiveOrder =
      !forceFresh &&
      cachedPlans.hit &&
      (cachedPlans.data.allLiveOrders || []).some(
        (lo) =>
          lo.status === 'IN_PROGRESS' &&
          ((lo.estimatedFinishAt && new Date(lo.estimatedFinishAt).getTime() <= nowMs) ||
            (lo.workdayCutoffAt && new Date(lo.workdayCutoffAt).getTime() <= nowMs))
      )

    if (hasDueLiveOrder) {
      cachedPlans = await getCachedComputed(
        cacheKey,
        ['production', 'expenses', 'products'],
        () => computePlansPayload(true),
        { forceFresh: true, client: prisma }
      )
    }

    const { allLiveOrders: _ignoredLiveOrders, ...responsePayload } = cachedPlans.data

    return NextResponse.json(responsePayload, {
      headers: {
        'Cache-Control': 'no-store',
        'X-Plans-Cache': cachedPlans.hit ? 'HIT' : 'MISS',
        'X-Cache-Dep-Sig': cachedPlans.depSig,
      },
    })
  } catch (error: any) {
    if (error instanceof ReportInputError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    console.error('GET /api/production/plans failed:', error)
    return NextResponse.json({ error: error?.message || 'Server xatoligi' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session || !canManageProductionPlans(session.role)) {
      return NextResponse.json({ error: 'Ruxsat etilmagan: Faqat ishlab chiqarish mudiri yoki admin reja kirita oladi' }, { status: 403 })
    }

    const body = await request.json()
    const planDate = String(body.planDate || '').trim()
    const productId = Number(body.productId)
    const plannedQuantity = Number(body.plannedQuantity)
    const unit = String(body.unit || 'kg').trim() || 'kg'
    const notes = body.notes ? String(body.notes).trim() : null

    if (!/^\d{4}-\d{2}-\d{2}$/.test(planDate)) {
      return NextResponse.json({ error: 'Reja sanasi YYYY-MM-DD formatida bo‘lishi kerak' }, { status: 400 })
    }
    if (!Number.isInteger(productId) || productId <= 0) {
      return NextResponse.json({ error: 'Yaroqli mahsulot tanlanishi shart' }, { status: 400 })
    }
    if (!Number.isFinite(plannedQuantity) || plannedQuantity <= 0) {
      return NextResponse.json({ error: 'Rejalashtirilgan miqdor 0 dan katta bo‘lishi shart' }, { status: 400 })
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, name: true, unit: true, type: true },
    })
    if (!product) {
      return NextResponse.json({ error: 'Mahsulot katalogda topilmadi' }, { status: 404 })
    }

    const plans = await loadDailyProductionPlans()
    const duplicate = plans.find(
      (p) => p.status === 'ACTIVE' && p.planDate === planDate && p.productId === productId
    )
    if (duplicate) {
      return NextResponse.json(
        { error: `${planDate} sanasi uchun "${product.name}" bo'yicha faol reja allaqachon mavjud. Uni tahrirlang.` },
        { status: 409 }
      )
    }

    const nowIso = new Date().toISOString()
    const newPlan: DailyProductionPlanRecord = {
      id: randomUUID(),
      planDate,
      productId: product.id,
      productName: product.name,
      canonicalId: resolveProductMeta(product.name).canonicalId,
      plannedQuantity,
      unit: unit || product.unit || 'kg',
      status: 'ACTIVE',
      notes,
      createdBy: session.name,
      createdById: session.id,
      updatedBy: session.name,
      updatedById: session.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    }

    plans.push(newPlan)
    await saveDailyProductionPlans(plans)

    await prisma.auditLog.create({
      data: {
        tableName: 'ProductionPlan',
        operation: 'INSERT',
        oldValues: null,
        newValues: JSON.stringify(newPlan),
        changedByUserId: session.id,
      },
    })

    return NextResponse.json({ success: true, plan: newPlan }, { status: 201 })
  } catch (error: any) {
    console.error('POST /api/production/plans failed:', error)
    return NextResponse.json({ error: error?.message || 'Server xatoligi' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session || !canManageProductionPlans(session.role)) {
      return NextResponse.json({ error: 'Ruxsat etilmagan: Faqat ishlab chiqarish mudiri yoki admin tahrirlay oladi' }, { status: 403 })
    }

    const body = await request.json()
    const id = String(body.id || '').trim()
    if (!id) {
      return NextResponse.json({ error: 'Reja ID si ko‘rsatilmagan' }, { status: 400 })
    }

    const plans = await loadDailyProductionPlans()
    const idx = plans.findIndex((p) => p.id === id)
    if (idx === -1) {
      return NextResponse.json({ error: 'Reja topilmadi' }, { status: 404 })
    }

    const oldPlan = { ...plans[idx] }
    const nextQty = body.plannedQuantity !== undefined ? Number(body.plannedQuantity) : oldPlan.plannedQuantity
    if (!Number.isFinite(nextQty) || nextQty <= 0) {
      return NextResponse.json({ error: 'Rejalashtirilgan miqdor 0 dan katta bo‘lishi shart' }, { status: 400 })
    }

    const nextStatus = body.status === 'CANCELLED' ? 'CANCELLED' : oldPlan.status
    const updated: DailyProductionPlanRecord = {
      ...oldPlan,
      plannedQuantity: nextQty,
      unit: body.unit ? String(body.unit).trim() : oldPlan.unit,
      notes: body.notes !== undefined ? (body.notes ? String(body.notes).trim() : null) : oldPlan.notes,
      status: nextStatus,
      updatedBy: session.name,
      updatedById: session.id,
      updatedAt: new Date().toISOString(),
    }

    plans[idx] = updated
    await saveDailyProductionPlans(plans)

    await prisma.auditLog.create({
      data: {
        tableName: 'ProductionPlan',
        operation: 'UPDATE',
        oldValues: JSON.stringify(oldPlan),
        newValues: JSON.stringify(updated),
        changedByUserId: session.id,
      },
    })

    return NextResponse.json({ success: true, plan: updated })
  } catch (error: any) {
    console.error('PUT /api/production/plans failed:', error)
    return NextResponse.json({ error: error?.message || 'Server xatoligi' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session || !canManageProductionPlans(session.role)) {
      return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const id = String(searchParams.get('id') || '').trim()
    if (!id) {
      return NextResponse.json({ error: 'Reja ID si talab qilinadi' }, { status: 400 })
    }

    const plans = await loadDailyProductionPlans()
    const idx = plans.findIndex((p) => p.id === id)
    if (idx === -1) {
      return NextResponse.json({ error: 'Reja topilmadi' }, { status: 404 })
    }

    const oldPlan = { ...plans[idx] }
    const cancelled: DailyProductionPlanRecord = {
      ...oldPlan,
      status: 'CANCELLED',
      updatedBy: session.name,
      updatedById: session.id,
      updatedAt: new Date().toISOString(),
    }
    plans[idx] = cancelled
    await saveDailyProductionPlans(plans)

    await prisma.auditLog.create({
      data: {
        tableName: 'ProductionPlan',
        operation: 'DELETE',
        oldValues: JSON.stringify(oldPlan),
        newValues: JSON.stringify(cancelled),
        changedByUserId: session.id,
      },
    })

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('DELETE /api/production/plans failed:', error)
    return NextResponse.json({ error: error?.message || 'Server xatoligi' }, { status: 500 })
  }
}
