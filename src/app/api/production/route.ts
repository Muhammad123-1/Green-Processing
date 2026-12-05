import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { getTodayTashkent } from '@/lib/auditRules'
import { tashkentDate } from '@/lib/reportPeriod'
import { getCachedComputed } from '@/lib/erpCache'
import { extractCleanDailyOutputs } from '@/lib/shopReport'
import { acceptedArrival, inventoryMeta } from '@/lib/inventoryReport'
import { resolveAllProductNames } from '@/lib/productI18n'
import { loadProductTranslationCatalog } from '@/lib/productTranslationsStore'
import { computeRowDefectMetrics } from '@/lib/productionFilters'
import { isKgUnit } from '@/lib/units'
import {
  completeLiveProductionOrder,
  createLiveProductionOrder,
  LiveProductionOrderRecord,
  reconcileAndAutoCompleteLiveOrders,
} from '@/lib/productionLiveOrderService'
import { loadDailyProductionPlans } from '@/lib/productionPlanService'

export const dynamic = 'force-dynamic'

const PRODUCTION_WRITE_ROLES = new Set(['ADMIN', 'PRODUCTION_MANAGER', 'PRODUCTION', 'OPERATOR', 'TECHNOLOGY'])

/** optional positive kg value: undefined/'' -> null, anything else must be a number > 0 */
function optionalPositive(v: unknown, label: string): number | null {
  if (v === undefined || v === null || v === '') return null
  const n = Number(v)
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${label} 0 dan katta son bo'lishi kerak`)
  return n
}

function cleanReagents(list: unknown) {
  if (!Array.isArray(list)) return []
  return list
    .filter((r: any) => String(r?.reagentName || '').trim())
    .map((r: any, i: number) => {
      const q = Number(r.quantityUsed)
      if (!Number.isFinite(q) || q <= 0) throw new Error(`Reagent ${i + 1}: miqdorni kiriting`)
      return { reagentName: String(r.reagentName).trim().slice(0, 100), quantityUsed: q, unit: String(r.unit || 'g').slice(0, 10) }
    })
}

function cleanTemps(list: unknown) {
  if (!Array.isArray(list)) return []
  return list
    .filter((t: any) => String(t?.processStep || '').trim())
    .map((t: any, i: number) => {
      const c = Number(t.temperatureC)
      if (t.temperatureC === '' || !Number.isFinite(c) || c < -40 || c > 120) throw new Error(`Harorat ${i + 1}: o'lchangan qiymatni kiriting`)
      return { processStep: String(t.processStep).trim().slice(0, 100), temperatureC: c }
    })
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const role = String(session.role || '').toUpperCase().trim()
    if (!PRODUCTION_WRITE_ROLES.has(role)) {
      return NextResponse.json({ error: 'Ishlab chiqarish buyurtmasi kiritishga ruxsat yo‘q (RBAC)' }, { status: 403 })
    }

    const body = await request.json()
    const {
      productId,
      planId = null,
      recipeId,
      plannedOutput,
      actualOutput,
      durationMinutes = null,
      linkToDailyPlan = true,
      markCompletedNow = false,
      deductInventory = false,
      lineName = '1-Sex / Asosiy Liniya',
      supervisorName = session.name || 'Sex Nazoratchisi',
      notes,
      workerPinCode = '',
      reagentUsages = [],
      processTemps = []
    } = body

    const parsedPlanned = Number(plannedOutput)
    if (!Number.isFinite(parsedPlanned) || parsedPlanned <= 0) {
      return NextResponse.json({ error: "Rejalashtirilgan miqdor 0 dan katta bo'lishi kerak" }, { status: 400 })
    }

    // Standard live-order workflow linked with Kunlik Reja (supports any product in catalog)
    if (!deductInventory) {
      let resolvedProductId = productId ? Number(productId) : 0
      if (!resolvedProductId && recipeId) {
        const rec = await prisma.recipe.findUnique({
          where: { id: parseInt(String(recipeId)) },
          select: { outputProductId: true }
        })
        if (rec) resolvedProductId = rec.outputProductId
      }

      if (!resolvedProductId || !Number.isInteger(resolvedProductId)) {
        return NextResponse.json({ error: 'Tayyor mahsulot yoki retseptni tanlang' }, { status: 400 })
      }

      const catalogMap = await loadProductTranslationCatalog()
      const { order, createdPlan } = await createLiveProductionOrder({
        productId: resolvedProductId,
        plannedOutput: parsedPlanned,
        actualOutput: actualOutput ? Number(actualOutput) : null,
        durationMinutes: durationMinutes ? Number(durationMinutes) : null,
        planId: planId ? String(planId) : null,
        linkToDailyPlan: Boolean(linkToDailyPlan),
        lineName: String(lineName || '1-Sex / Asosiy Liniya'),
        supervisorName: String(supervisorName || session.name || 'Ishlab Chiqarish'),
        workerPinCode: String(workerPinCode || ''),
        notes: notes ? String(notes) : null,
        markCompletedNow: Boolean(markCompletedNow),
        rawIssuedKg: optionalPositive(body.rawIssuedKg, 'Berilgan xomashyo'),
        reagentUsages: cleanReagents(reagentUsages),
        processTemps: cleanTemps(processTemps),
        user: { id: session.id, name: session.name },
        catalogMap,
      })

      await prisma.log.create({
        data: {
          userId: session.id,
          action: order.status === 'COMPLETED' ? 'EXECUTE_PRODUCTION' : 'START_PRODUCTION',
          entity: 'LiveProductionOrder',
          entityId: 0,
          details: `Ishlab chiqarish buyurtmasi (${order.orderNumber}): ${order.nameUz}, Reja: ${order.plannedOutput} ${order.unit}, Holat: ${order.status}`,
        },
      })

      return NextResponse.json({ ...order, order, createdPlan }, { status: 201 })
    }

    if (!recipeId || !plannedOutput || parseFloat(plannedOutput) <= 0) {
      return NextResponse.json({ error: 'Noto\'g\'ri ma\'lumotlar' }, { status: 400 })
    }

    const outputQty = parseFloat(plannedOutput)
    // Finished-goods stock is created from the REAL output only; the plan is never booked as produced stock
    const actOutputQty =
      actualOutput !== undefined && actualOutput !== null && actualOutput !== '' ? parseFloat(actualOutput) : NaN
    if (!Number.isFinite(actOutputQty) || actOutputQty <= 0) {
      return NextResponse.json({ error: 'Haqiqiy chiqim miqdorini (actualOutput) kiriting' }, { status: 400 })
    }

    // 1. Fetch recipe with ingredients
    const recipe = await prisma.recipe.findUnique({
      where: { id: parseInt(recipeId) },
      include: {
        outputProduct: true,
        ingredients: {
          include: { inputProduct: true }
        }
      }
    })

    if (!recipe) return NextResponse.json({ error: 'Retsept topilmadi' }, { status: 404 })

    // 2. Calculate required ingredient quantities based on output ratio
    const ratio = outputQty / recipe.baseYieldQty
    let totalRawKg = 0
    const usedBatchCodes: string[] = []

    // We will do this inside a transaction to ensure atomic deducts
    const result = await prisma.$transaction(async (tx) => {
      
      const batchInputsData: any[] = []

      // Step A: Check and deduct inventory for each ingredient (FEFO)
      for (const ingredient of recipe.ingredients) {
        const requiredQty = ingredient.requiredQty * ratio
        totalRawKg += requiredQty
        let remainingToDeduct = requiredQty

        // Find available approved batches for this ingredient, ordered by expirationDate ASC (FEFO)
        const batches = await tx.inventoryBatch.findMany({
          where: {
            productId: ingredient.inputProductId,
            qcStatus: 'APPROVED',
            quantity: { gt: 0 }
          },
          orderBy: {
            expirationDate: 'asc'
          }
        })

        // Check total available
        const totalAvailable = batches.reduce((sum, b) => sum + b.quantity, 0)
        if (totalAvailable < requiredQty) {
          throw new Error(`Yetarli xomashyo yo'q: ${ingredient.inputProduct.name}. Talab: ${requiredQty} ${ingredient.inputProduct.unit}, Ombor qoldig'i: ${totalAvailable} ${ingredient.inputProduct.unit}`)
        }

        // Deduct from batches
        for (const batch of batches) {
          if (remainingToDeduct <= 0) break

          const deductAmt = Math.min(batch.quantity, remainingToDeduct)
          usedBatchCodes.push(`#${batch.batchNumber}`)

          // Update batch
          await tx.inventoryBatch.update({
            where: { id: batch.id },
            data: {
              quantity: { decrement: deductAmt }
            }
          })

          // Record transaction
          await tx.inventoryTransaction.create({
            data: {
              batchId: batch.id,
              transactionType: 'OUT',
              quantity: deductAmt,
              userId: session.id,
              referenceDocId: `RECIPE-${recipe.id}`
            }
          })

          // Record Traceability Input
          batchInputsData.push({
            inputBatchId: batch.id,
            quantityUsed: deductAmt,
            unit: ingredient.inputProduct.unit,
            usedByName: session.name,
            usedById: session.id
          })

          remainingToDeduct -= deductAmt
        }
      }

      // Step B: Calculate Yield Rate (%)
      // No recorded raw input -> yield unknown (null), never an assumed 100%
      const yieldPercent = totalRawKg > 0 ? (actOutputQty / totalRawKg) * 100 : null
      const orderCount = await tx.productionOrder.count()
      const orderNumber = `ORD-${new Date().getFullYear()}-${String(orderCount + 1).padStart(4, '0')}`
      const finishedBatchCode = `FG-${getTodayTashkent().replace(/-/g, '')}-${String(orderCount + 1).padStart(3, '0')}`
      const rawBatchCode = Array.from(new Set(usedBatchCodes)).join(', ')

      // Step C: Create finished product batch into inventory (FINISHED GOODS)
      const outputBatch = await tx.inventoryBatch.create({
        data: {
          productId: recipe.outputProductId,
          batchNumber: finishedBatchCode,
          quantity: actOutputQty,
          qcStatus: 'APPROVED'
        }
      })

      // Step D: Create Production Order record with full traceability relations
      const order = await tx.productionOrder.create({
        data: {
          orderNumber,
          recipeId: recipe.id,
          plannedOutput: outputQty,
          actualOutput: actOutputQty,
          yieldPercent: yieldPercent == null ? null : parseFloat(yieldPercent.toFixed(1)),
          rawBatchCode,
          finishedBatchCode,
          outputBatchId: outputBatch.id, // NEW: Link to batch
          lineName,
          supervisorName,
          workerPinCode, // NEW
          status: 'COMPLETED',
          notes: notes || null,
          startedAt: new Date(),
          endedAt: new Date(),
          
          // NEW: Create all traceability relations in one go
          batchInputs: {
            create: batchInputsData
          },
          reagentUsages: {
            create: reagentUsages.map((ru: any) => ({
              reagentName: ru.reagentName,
              reagentBatchCode: ru.reagentBatchCode,
              quantityUsed: ru.quantityUsed,
              unit: ru.unit || 'g',
              appliedByName: ru.appliedByName || session.name,
              processStep: ru.processStep,
              temperatureAtUse: ru.temperatureAtUse
            }))
          },
          processTemps: {
            create: processTemps.map((pt: any) => ({
              batchId: pt.batchId,
              processStep: pt.processStep,
              temperatureC: pt.temperatureC,
              measuredByName: pt.measuredByName || session.name,
              measuredById: session.id,
              isWithinNorm: pt.isWithinNorm ?? true,
              photoUrl: pt.photoUrl
            }))
          }
        }
      })

      return order
    })

    // Log action
    await prisma.log.create({
      data: {
        userId: session.id,
        action: 'EXECUTE_PRODUCTION',
        entity: 'ProductionOrder',
        entityId: result.id,
        details: `Ishlab chiqarish yakunlandi: ${recipe.outputProduct?.name}, Chiqish: ${actOutputQty} ${recipe.outputProduct?.unit}, Partiya: ${result.finishedBatchCode}`,
      },
    })

    return NextResponse.json(result, { status: 201 })
  } catch (error: any) {
    console.error('Error executing production:', error)
    return NextResponse.json({ error: error.message || 'Ishlab chiqarishda xatolik' }, { status: 400 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const role = String(session.role || '').toUpperCase().trim()
    if (!PRODUCTION_WRITE_ROLES.has(role)) {
      return NextResponse.json({ error: 'Ishlab chiqarish buyurtmasini yakunlashga ruxsat yo‘q (RBAC)' }, { status: 403 })
    }

    const body = await request.json()
    const orderId = String(body?.orderId || body?.id || '').trim()
    if (!orderId) {
      return NextResponse.json({ error: 'Buyurtma ID si ko‘rsatilmagan' }, { status: 400 })
    }

    const actualOutput =
      body?.actualOutput !== undefined && body?.actualOutput !== null && body?.actualOutput !== ''
        ? Number(body.actualOutput)
        : null
    if (actualOutput !== null && (!Number.isFinite(actualOutput) || actualOutput <= 0)) {
      return NextResponse.json({ error: "Amaldagi chiqish miqdori 0 dan katta bo'lishi kerak" }, { status: 400 })
    }

    const updated = await completeLiveProductionOrder({
      orderId,
      actualOutput,
      rawConsumedKg: optionalPositive(body?.rawConsumedKg, 'Sarflangan xomashyo'),
      notes: body?.notes !== undefined ? String(body.notes) : undefined,
      user: { id: session.id, name: session.name },
    })

    await prisma.log.create({
      data: {
        userId: session.id,
        action: 'COMPLETE_PRODUCTION',
        entity: 'LiveProductionOrder',
        entityId: 0,
        details: `Ishlab chiqarish chiqarildi deb saqlandi (${updated.orderNumber}): ${updated.nameUz}, Chiqish: ${updated.actualOutput} ${updated.unit}, Xomashyo: ${updated.rawConsumedKg ?? '—'} kg, Brak: ${updated.brakKg ?? '—'} kg${updated.brakPercent != null ? ` (${updated.brakPercent}%)` : ''}${updated.normKnown ? `, tabiiy chiqindi: ${updated.naturalLossKg} kg` : ', retsept normasi yo‘q'}`,
      },
    })

    return NextResponse.json({ success: true, order: updated })
  } catch (error: any) {
    console.error('Error completing production order:', error)
    return NextResponse.json({ error: error.message || 'Buyurtmani saqlashda xatolik' }, { status: 400 })
  }
}

function getProductCategory(allNames: string): 'tomato' | 'iceberg' | 'coleslaw' | 'onion' | 'other' {
  const p = (allNames || '').toLowerCase()
  if (p.includes('томат') || p.includes('помидор') || p.includes('tomat') || p.includes('pomidor')) return 'tomato'
  if (p.includes('айсберг') || p.includes('айзберг') || p.includes('aysberg') || p.includes('iceberg')) return 'iceberg'
  if (p.includes('коул') || p.includes('капуст') || p.includes('coleslaw') || p.includes('karam') || p.includes('koul') || p.includes('slou')) return 'coleslaw'
  if (p.includes('лук') || p.includes('пиёз') || p.includes('onion') || p.includes('piyoz')) return 'onion'
  return 'other'
}

function getCleanUzbekProductName(rawName: string): string {
  const s = (rawName || '').toLowerCase()
  if (s.includes('томаты целые') || s.includes('butun pomidor')) return 'Butun pomidor'
  if (s.includes('томат') || s.includes('помидор') || s.includes('tomat') || s.includes('pomidor')) return 'Pomidor (Tomat)'
  if (s.includes('салат айсберг нарезанный') || s.includes('kesilgan aysberg')) return 'Kesilgan Aysberg salati'
  if (s.includes('айсберг (листовой)') || s.includes('bargli aysberg')) return 'Bargli Aysberg'
  if (s.includes('айсберг') || s.includes('айзберг') || s.includes('aysberg') || s.includes('iceberg')) return 'Salat Aysberg'
  if (s.includes('коул') || s.includes('koul') || s.includes('coleslaw')) return 'Koul Slou salati'
  if (s.includes('лук салатный белый нарезанный') || s.includes('kesilgan oq piyoz')) return 'Kesilgan oq salat piyozi'
  if (s.includes('лук салатный белый') || s.includes('oq salat piyozi')) return 'Oq salat piyozi'
  if (s.includes('лук') || s.includes('пиёз') || s.includes('onion') || s.includes('piyoz')) return 'Tozalangan piyoz'
  if (s.includes('капуст') || s.includes('karam')) return 'Karam'
  if (s.includes('морков') || s.includes('sabzi')) return 'Sabzi'
  if (s.includes('огурц') || s.includes('bodring')) return 'Bodring'
  if (s.includes('мята') || s.includes('yalpiz') || s.includes('myata')) return 'Yalpiz (Myata)'
  if (s.includes('лимон') || s.includes('limon')) return 'Limon'
  if (s.includes('сельдерей') || s.includes('selderey')) return 'Selderey'
  if (s.includes('микс') || s.includes('mix') || s.includes('miks')) return 'Miks salat'
  if (s.includes('шпинат') || s.includes('shpinat')) return 'Shpinat'
  if (s.includes('руккол') || s.includes('rukkola')) return 'Rukkola'
  return rawName
}

function hasOverdueInProgressLiveOrder(orders: Array<Pick<LiveProductionOrderRecord, 'status' | 'estimatedFinishAt' | 'workdayCutoffAt'>>, nowMs = Date.now()): boolean {
  for (const lo of orders) {
    if (lo.status !== 'IN_PROGRESS') continue
    if (lo.estimatedFinishAt && new Date(lo.estimatedFinishAt).getTime() <= nowMs) return true
    if (lo.workdayCutoffAt && new Date(lo.workdayCutoffAt).getTime() <= nowMs) return true
  }
  return false
}

export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const format = request.nextUrl.searchParams.get('format')
    const fromParam = (request.nextUrl.searchParams.get('from') || '').trim()
    const toParam = (request.nextUrl.searchParams.get('to') || '').trim()
    const forceFreshParam = request.nextUrl.searchParams.get('fresh')
    const forceFresh = forceFreshParam === '1' || forceFreshParam === 'true'
    const today = getTodayTashkent()
    const cacheKey = `production:get:${format || 'list'}:${fromParam}:${toParam}:${today}`

    const computeProductionPayload = async (bypassSubCaches: boolean) => {
      const [
        { data: dbOrders },
        { data: expenses },
        { data: arrivals },
        { data: catalogMap },
        { data: wastageLogs },
        { data: defectLogs },
      ] = await Promise.all([
        getCachedComputed(
          'slice:production:dbOrders',
          ['production'],
          () =>
            prisma.productionOrder.findMany({
              include: {
                recipe: {
                  include: {
                    outputProduct: true,
                    ingredients: {
                      include: { inputProduct: true },
                    },
                  },
                },
              },
              orderBy: { createdAt: 'desc' },
            }),
          { forceFresh: bypassSubCaches, client: prisma }
        ),
        getCachedComputed(
          'slice:production:shopExpenses',
          ['expenses'],
          () =>
            prisma.shopExpense.findMany({
              orderBy: [{ date: 'asc' }, { id: 'asc' }],
            }),
          { forceFresh: bypassSubCaches, client: prisma }
        ),
        getCachedComputed(
          'slice:production:shopArrivals',
          ['arrivals'],
          () =>
            prisma.shopArrival.findMany({
              select: { id: true, date: true, nomenclature: true, batch: true, quantity: true, supplier: true, finalDecision: true },
              orderBy: [{ date: 'asc' }, { id: 'asc' }],
            }),
          { forceFresh: bypassSubCaches, client: prisma }
        ),
        getCachedComputed(
          'slice:shared:translationCatalog',
          ['products'],
          () => loadProductTranslationCatalog(),
          { forceFresh: bypassSubCaches, client: prisma }
        ),
        getCachedComputed(
          'slice:production:wastageLogs',
          ['inspections'],
          () =>
            prisma.executiveWastageLog.findMany({
              where: { isCancelled: false },
              select: {
                id: true,
                incidentDate: true,
                productName: true,
                stage: true,
                wastageType: true,
                weightKg: true,
              },
            }),
          { forceFresh: bypassSubCaches, client: prisma }
        ),
        getCachedComputed(
          'slice:production:defectLogs',
          ['inspections', 'products'],
          () =>
            prisma.defectLog.findMany({
              select: {
                id: true,
                createdAt: true,
                quantity: true,
                unit: true,
                location: true,
                product: { select: { name: true } },
              },
            }),
          { forceFresh: bypassSubCaches, client: prisma }
        ),
      ])

    const round1 = (n: number) => Math.round(n * 10) / 10

    const explicitDefectByDate = new Map<string, { totalKg: number; byCanonical: Record<string, number> }>()
    const addExplicitDefect = (date: string, productName: string, qtyKg: number) => {
      if (!date || !(qtyKg > 0)) return
      const cid = inventoryMeta(productName || '').canonicalId || 'unknown'
      const entry = explicitDefectByDate.get(date) || { totalKg: 0, byCanonical: {} }
      entry.totalKg += qtyKg
      entry.byCanonical[cid] = (entry.byCanonical[cid] || 0) + qtyKg
      explicitDefectByDate.set(date, entry)
    }

    for (const w of wastageLogs) {
      if (w.wastageType === 'NATURAL_TECH_WASTE') continue
      if (w.stage && w.stage !== 'PROCESSING' && w.stage !== 'PRODUCTION' && w.stage !== 'PACKAGING') continue
      addExplicitDefect(w.incidentDate, w.productName, Number(w.weightKg) || 0)
    }
    for (const d of defectLogs) {
      const unitLower = String(d.unit || 'kg').toLowerCase()
      if (unitLower === 'dona' || unitLower === 'pcs') continue
      if (d.location && d.location !== 'WORKSHOP' && d.location !== 'PRODUCTION') continue
      const dt = d.createdAt ? tashkentDate(new Date(d.createdAt)) : ''
      addExplicitDefect(dt, d.product?.name || '', Number(d.quantity) || 0)
    }

    interface FifoLot {
      id: number
      date: string
      batchNumber: string
      supplier: string
      lotTotalKg: number
      remainingKg: number
    }

    interface FifoAllocation {
      batchNumber: string
      arrivalDate: string
      supplier: string
      allocatedKg: number
      lotTotalKg: number
      remainingAfterKg: number
      isOpeningBalance?: boolean
    }

    const fifoPools = new Map<string, FifoLot[]>()
    for (const a of arrivals) {
      const qty = Number(a.quantity) || 0
      if (qty <= 0) continue
      if (a.finalDecision && !acceptedArrival(a) && /отказ|брак|reject|rad|возврат|return/i.test(String(a.finalDecision))) {
        continue
      }
      const meta = inventoryMeta(a.nomenclature)
      const batchNumber = String(a.batch || '').replace(/^#/, '').trim() || String(a.id)
      const list = fifoPools.get(meta.canonicalId) || []
      list.push({
        id: a.id,
        date: a.date,
        batchNumber,
        supplier: String(a.supplier || 'Ombor').trim() || 'Ombor',
        lotTotalKg: round1(qty),
        remainingKg: qty
      })
      fifoPools.set(meta.canonicalId, list)
    }

    function isPackaging(name: string) {
      const s = name.toLowerCase()
      return (
        s.includes('пакет') ||
        s.includes('коробк') ||
        s.includes('гофр') ||
        s.includes('этикет') ||
        s.includes('ящик') ||
        s.includes('скотч') ||
        s.includes('стретч') ||
        s.includes('перчат') ||
        s.includes('халат') ||
        s.includes('шапка') ||
        s.includes('маска') ||
        s.includes('салфет') ||
        s.includes('бумаг') ||
        s.includes('брак')
      )
    }

    const chronologicalExpenses = [...expenses].sort(
      (a, b) => a.date.localeCompare(b.date) || a.id - b.id
    )

    // Replay ShopExpense daily records chronologically so FIFO pools deplete in strict date order
    const mappedExpenseOrders = chronologicalExpenses.map((exp) => {
      const cleanOutputs = extractCleanDailyOutputs(exp)
      const materials = (exp.materials || {}) as Record<string, any>

      let totalOutputKg = 0
      const outputAgg = new Map<
        string,
        {
          name: string
          nameUz: string
          nameRu: string
          nameEn: string
          quantityKg: number
          korobki: number
          unit: string
        }
      >()

      for (const [pName, val] of Object.entries(cleanOutputs)) {
        const kg = Number(val?.kg) || 0
        const korobki = Number(val?.korobki) || 0
        if (kg <= 0) continue
        if (isPackaging(pName)) continue

        const resolved = resolveAllProductNames({ rawName: pName, catalogMap })
        const cleanName = resolved.hasExplicitCatalog || resolved.hasTaxonomyMatch
          ? resolved.uz
          : getCleanUzbekProductName(pName)

        totalOutputKg += kg

        const prev = outputAgg.get(cleanName)
        if (prev) {
          prev.quantityKg = round1(prev.quantityKg + kg)
          prev.korobki += korobki
        } else {
          outputAgg.set(cleanName, {
            name: cleanName,
            nameUz: cleanName,
            nameRu: resolved.ru || pName,
            nameEn: resolved.en || cleanName,
            quantityKg: round1(kg),
            korobki,
            unit: 'kg'
          })
        }
      }

      const outputItems = Array.from(outputAgg.values())

      let totalRawKg = 0
      let packagingDefectDona = 0
      const materialItems: { name: string; nameUz: string; nameRu: string; nameEn: string; quantityKg: number; unit: string; isPackaging?: boolean }[] = []
      const rawMatAgg = new Map<
        string,
        {
          canonicalId: string
          name: string
          nameUz: string
          nameRu: string
          nameEn: string
          consumedKg: number
        }
      >()

      for (const [mName, val] of Object.entries(materials)) {
        const num = typeof val === 'object' && val !== null ? ((val as any).kg ?? (val as any).val ?? 0) : Number(val) || 0
        if (num <= 0) continue

        if (mName.toLowerCase().includes('брак')) {
          packagingDefectDona += num
        }

        const packaging = isPackaging(mName)
        const resolvedMat = resolveAllProductNames({ rawName: mName, catalogMap })
        const cleanMatName = resolvedMat.hasExplicitCatalog || resolvedMat.hasTaxonomyMatch
          ? resolvedMat.uz
          : getCleanUzbekProductName(mName)
        const unit = packaging ? 'dona' : 'kg'

        materialItems.push({
          name: cleanMatName,
          nameUz: cleanMatName,
          nameRu: resolvedMat.ru || mName,
          nameEn: resolvedMat.en || cleanMatName,
          quantityKg: round1(num),
          unit,
          isPackaging: packaging
        })

        // Sum non-packaging raw inputs and group by canonical material for FIFO lot allocation
        if (!packaging) {
          totalRawKg += num
          const meta = inventoryMeta(mName)
          const existing = rawMatAgg.get(meta.canonicalId)
          if (existing) {
            existing.consumedKg += num
          } else {
            rawMatAgg.set(meta.canonicalId, {
              canonicalId: meta.canonicalId,
              name: cleanMatName,
              nameUz: cleanMatName,
              nameRu: resolvedMat.ru || mName,
              nameEn: resolvedMat.en || cleanMatName,
              consumedKg: num
            })
          }
        }
      }

      const rawMaterialsDetailed: Array<{
        canonicalId: string
        name: string
        nameUz: string
        nameRu: string
        nameEn: string
        quantityKg: number
        unit: string
        allocations: FifoAllocation[]
      }> = []
      const rawBatchesList: Array<{
        name: string
        quantityKg: number
        batchNumber: string
        supplier: string
        arrivalDate: string
      }> = []

      for (const mat of Array.from(rawMatAgg.values())) {
        let need = mat.consumedKg
        const lots = fifoPools.get(mat.canonicalId) || []
        const allocations: FifoAllocation[] = []

        for (const lot of lots) {
          if (need <= 0.001) break
          if (lot.date > exp.date || lot.remainingKg <= 0.001) continue
          const take = Math.min(need, lot.remainingKg)
          lot.remainingKg = Math.max(0, lot.remainingKg - take)
          need -= take
          allocations.push({
            batchNumber: lot.batchNumber,
            arrivalDate: lot.date,
            supplier: lot.supplier,
            allocatedKg: round1(take),
            lotTotalKg: lot.lotTotalKg,
            remainingAfterKg: round1(lot.remainingKg)
          })
        }

        if (need > 0.05) {
          const roundedNeed = round1(need)
          allocations.push({
            batchNumber: "Ombor qoldig'i",
            arrivalDate: exp.date,
            supplier: 'Oldingi qoldiq',
            allocatedKg: roundedNeed,
            lotTotalKg: roundedNeed,
            remainingAfterKg: 0,
            isOpeningBalance: true
          })
        }

        const totalMatKg = round1(mat.consumedKg)
        rawMaterialsDetailed.push({
          canonicalId: mat.canonicalId,
          name: mat.name,
          nameUz: mat.nameUz,
          nameRu: mat.nameRu,
          nameEn: mat.nameEn,
          quantityKg: totalMatKg,
          unit: 'kg',
          allocations
        })

        for (const alloc of allocations) {
          rawBatchesList.push({
            name: mat.name,
            quantityKg: alloc.allocatedKg,
            batchNumber: alloc.batchNumber,
            supplier: alloc.supplier,
            arrivalDate: alloc.arrivalDate
          })
        }
      }

      // Days with zero finished product output (e.g. inactive Sundays or raw-transfer-only logs)
      // still deplete FIFO pools above, but must not appear as "0 xil" production orders.
      if (outputItems.length === 0 || totalOutputKg <= 0) {
        return null
      }

      const yieldPercent = totalRawKg > 0 ? Math.round((totalOutputKg / totalRawKg) * 1000) / 10 : null
      const status: 'COMPLETED' | 'IN_PROGRESS' | 'PLANNED' = 'COMPLETED'
      const explicitDefectInfo = explicitDefectByDate.get(exp.date)
      const defectMetrics = computeRowDefectMetrics({
        rawKg: round1(totalRawKg),
        finishedKg: round1(totalOutputKg),
        explicitDefectKg: explicitDefectInfo?.totalKg || 0,
        status,
      })

      const dayCategories = Array.from(new Set(outputItems.map((o) => getProductCategory(o.name))))
      const primaryProduct = outputItems[0]?.name || (materialItems[0]?.name ? `${materialItems[0].name} (Tayyorlash)` : 'Aralash sabzavotlar')
      const displayName = outputItems.length > 1 ? `${primaryProduct} (+${outputItems.length - 1} xil)` : primaryProduct
      const primaryCategory = dayCategories[0] || getProductCategory(primaryProduct)

      let lineName = 'Salat yuvish va qadoqlash liniyasi'
      if (dayCategories.includes('tomato')) {
        lineName = 'Pomidor saralash va qayta ishlash liniyasi'
      } else if (dayCategories.includes('coleslaw')) {
        lineName = 'Koul Slou va karam qirqish liniyasi'
      } else if (dayCategories.includes('onion')) {
        lineName = 'Piyoz tozalash va qadoqlash liniyasi'
      }

      // Build traceability linking: which raw batches went into which finished goods
      const traceability = outputItems.map((out) => {
        const outNorm = out.name.toLowerCase()
        const matchedInputs = rawBatchesList.filter((b) => {
          const bn = b.name.toLowerCase()
          if (outNorm.includes('pomidor') || outNorm.includes('tomat') || outNorm.includes('томат')) {
            return bn.includes('pomidor') || bn.includes('tomat') || bn.includes('томат')
          }
          if (outNorm.includes('aysberg') || outNorm.includes('айсберг')) {
            return bn.includes('aysberg') || bn.includes('айсберг')
          }
          if (outNorm.includes('koul') || outNorm.includes('slou') || outNorm.includes('коул')) {
            return bn.includes('karam') || bn.includes('sabzi') || bn.includes('капуст') || bn.includes('морков')
          }
          if (outNorm.includes('piyoz') || outNorm.includes('лук')) {
            return bn.includes('piyoz') || bn.includes('лук')
          }
          if (outNorm.includes('miks') || outNorm.includes('mix') || outNorm.includes('микс')) {
            return bn.includes('shpinat') || bn.includes('rukkola') || bn.includes('lollo') || bn.includes('шпинат') || bn.includes('руккол')
          }
          if (outNorm.includes('yalpiz') || outNorm.includes('myata') || outNorm.includes('мята')) {
            return bn.includes('yalpiz') || bn.includes('myata') || bn.includes('мята')
          }
          if (outNorm.includes('selderey') || outNorm.includes('сельдерей')) {
            return bn.includes('selderey') || bn.includes('сельдерей')
          }
          if (outNorm.includes('bodring') || outNorm.includes('огур')) {
            return bn.includes('bodring') || bn.includes('огур')
          }
          if (outNorm.includes('limon') || outNorm.includes('лимон')) {
            return bn.includes('limon') || bn.includes('лимон')
          }
          return false
        })

        const totalInputKg = matchedInputs.reduce((sum, i) => sum + i.quantityKg, 0)
        // No matched raw input -> unknown (null), never an assumed 78%
        const lineYield = totalInputKg > 0 ? Math.min(100, Math.round((out.quantityKg / totalInputKg) * 100)) : null

        return {
          outputName: out.name,
          outputKg: out.quantityKg,
          yieldPercent: lineYield,
          inputs: matchedInputs
        }
      })

      // Formatted summary for the table column
      let usedBatchesDisplay = ''
      if (rawBatchesList.length > 0) {
        const relevantBatches = rawBatchesList.filter((b) => {
          const bn = b.name.toLowerCase()
          if (primaryCategory === 'tomato') return bn.includes('pomidor') || bn.includes('tomat')
          if (primaryCategory === 'iceberg') return bn.includes('aysberg')
          if (primaryCategory === 'coleslaw') return bn.includes('karam') || bn.includes('sabzi')
          if (primaryCategory === 'onion') return bn.includes('piyoz')
          return true
        })
        const chosen = relevantBatches.length > 0 ? relevantBatches : rawBatchesList
        usedBatchesDisplay = chosen.slice(0, 2).map((b) => `${b.name} (Partiya #${b.batchNumber})`).join(', ')
        if (chosen.length > 2) {
          usedBatchesDisplay += ` +${chosen.length - 2} ta`
        }
      } else {
        usedBatchesDisplay = `Partiya #${exp.date.replace(/-/g, '')}`
      }

      const orderNumber = exp.date.replace(/-/g, '')
      const finishedBatchCode = exp.date.replace(/-/g, '')
      const rawBatchCode = rawBatchesList[0]?.batchNumber || exp.date.replace(/-/g, '')

      return {
        id: exp.id,
        orderNumber,
        date: exp.date,
        createdAt: new Date(`${exp.date}T18:00:00Z`).toISOString(),
        recipe: {
          outputProduct: {
            name: displayName,
            code: String(exp.id),
            unit: 'kg'
          }
        },
        productName: primaryProduct,
        category: primaryCategory,
        categories: dayCategories,
        finishedProductCount: outputItems.length,
        rawMaterialCount: rawMaterialsDetailed.length,
        allOutputs: outputItems,
        allMaterials: materialItems,
        rawMaterialsDetailed,
        rawMaterialBatches: rawBatchesList,
        traceability,
        usedBatchesDisplay,
        plannedOutput: null,
        actualOutput: round1(totalOutputKg),
        rawConsumedKg: round1(totalRawKg),
        yieldPercent,
        brakKg: defectMetrics.brakKg,
        brakPercent: defectMetrics.brakPercent,
        processLossKg: defectMetrics.processLossKg,
        processLossPercent: defectMetrics.processLossPercent,
        explicitDefectKg: defectMetrics.explicitDefectKg,
        explicitDefectByCanonical: explicitDefectInfo?.byCanonical || {},
        hasExplicitDefect: defectMetrics.hasExplicitDefect,
        packagingDefectDona: Math.round(packagingDefectDona),
        finishedBatchCode,
        rawBatchCode,
        lineName,
        supervisorName: '',
        status,
        notes: outputItems.length > 0 ? outputItems.map((o) => `${o.name} (${o.quantityKg} kg)`).join(', ') : null
      }
    }).filter((o): o is NonNullable<typeof o> => Boolean(o))

    // Day+product pairs already present in the daily shop report (ShopExpense outputs)
    const expenseCoveredKeys = new Set<string>()
    for (const expOrder of mappedExpenseOrders) {
      for (const out of expOrder.allOutputs || []) {
        const cid = inventoryMeta((out as any).nameUz || out.name).canonicalId
        if (cid && cid !== 'unknown') {
          expenseCoveredKeys.add(`${expOrder.date}::${cid}`)
        }
      }
    }

    // Formatted DB production orders (if any)
    const existingOrderNumbers = new Set(mappedExpenseOrders.map((m) => m.orderNumber))
    const formattedDbOrders = dbOrders
      .filter((o) => (!o.orderNumber || !existingOrderNumbers.has(o.orderNumber)) && (o.actualOutput || o.plannedOutput || 0) > 0)
      .filter((o) => {
        // Same day + product already counted from the daily shop report -> skip to avoid double counting
        const cid = inventoryMeta(o.recipe?.outputProduct?.name || '').canonicalId
        return !(cid && cid !== 'unknown' && expenseCoveredKeys.has(`${tashkentDate(new Date(o.createdAt))}::${cid}`))
      })
      .map((o) => {
        // Actual output only; a missing actual is not replaced with the plan
        const outKg = o.actualOutput && o.actualOutput > 0 ? o.actualOutput : 0
        // Unknown yield stays null; raw kg is never estimated from an assumed yield
        const yp = typeof o.yieldPercent === 'number' && o.yieldPercent > 0 ? o.yieldPercent : null
        const pName = getCleanUzbekProductName(o.recipe?.outputProduct?.name || 'Tayyor Mahsulot')
        const resolved = resolveAllProductNames({ rawName: o.recipe?.outputProduct?.name || pName, catalogMap })
        const category = getProductCategory(pName)
        const dateStr = tashkentDate(new Date(o.createdAt))
        const rawKgEst = yp != null && outKg > 0 ? Math.round((outKg / (yp / 100)) * 10) / 10 : null
        const explicitDefectInfo = explicitDefectByDate.get(dateStr)
        const defectMetrics = computeRowDefectMetrics({
          rawKg: rawKgEst ?? 0,
          finishedKg: outKg,
          explicitDefectKg: explicitDefectInfo?.totalKg || 0,
          status: o.status,
        })
        return {
          id: o.id,
          orderNumber: o.orderNumber ? o.orderNumber.replace(/^(ORD|PRD)-?/i, '') : String(o.id),
          date: dateStr,
          createdAt: o.createdAt.toISOString(),
          recipe: {
            outputProduct: {
              name: pName,
              code: String(o.id),
              unit: o.recipe?.outputProduct?.unit || 'kg'
            }
          },
          productName: pName,
          category,
          categories: [category],
          finishedProductCount: 1,
          rawMaterialCount: 0,
          allOutputs: [{ name: pName, nameUz: pName, nameRu: resolved.ru || pName, nameEn: resolved.en || pName, quantityKg: outKg, korobki: 0, unit: o.recipe?.outputProduct?.unit || 'kg' }],
          allMaterials: [],
          rawMaterialsDetailed: [],
          rawMaterialBatches: [],
          traceability: [],
          usedBatchesDisplay: o.rawBatchCode ? `Partiya #${o.rawBatchCode.replace(/^RM-?/i, '')}` : `Partiya #${o.id}`,
          plannedOutput: o.plannedOutput,
          actualOutput: o.actualOutput && o.actualOutput > 0 ? o.actualOutput : null,
          rawConsumedKg: rawKgEst,
          yieldPercent: yp,
          brakKg: defectMetrics.brakKg,
          brakPercent: defectMetrics.brakPercent,
          processLossKg: defectMetrics.processLossKg,
          processLossPercent: defectMetrics.processLossPercent,
          explicitDefectKg: defectMetrics.explicitDefectKg,
          explicitDefectByCanonical: explicitDefectInfo?.byCanonical || {},
          hasExplicitDefect: defectMetrics.hasExplicitDefect,
          packagingDefectDona: 0,
          finishedBatchCode: o.finishedBatchCode ? o.finishedBatchCode.replace(/^(FG|BATCH)-?/i, '') : String(o.id),
          rawBatchCode: o.rawBatchCode ? o.rawBatchCode.replace(/^RM-?/i, '') : '',
          lineName: o.lineName || 'Asosiy ishlab chiqarish liniyasi',
          supervisorName: '',
          status: o.status as 'COMPLETED' | 'IN_PROGRESS' | 'PLANNED',
          notes: o.notes
        }
      })

    const [{ orders: liveOrders }, allPlans] = await Promise.all([
      // GET is strictly read-only: compute auto-completion in memory, never persist here
      reconcileAndAutoCompleteLiveOrders({ shopExpenses: expenses, persist: false }),
      loadDailyProductionPlans(),
    ])

    const formattedLiveOrders = liveOrders.map((lo) => {
      const cat = getProductCategory(`${lo.nameUz} ${lo.nameRu} ${lo.nameEn}`)
      // Completed order without a recorded quantity shows unknown (null), never the plan as fact
      const displayQty = lo.status === 'COMPLETED' ? (lo.actualOutput ?? null) : lo.plannedOutput
      const actualOut = lo.status === 'COMPLETED' ? (lo.actualOutput ?? null) : 0
      const rawCons = lo.status === 'COMPLETED' ? (lo.rawConsumedKg ?? lo.rawIssuedKg ?? 0) : (lo.rawIssuedKg ?? 0)
      const coveredByDailyReport = Boolean(
        lo.canonicalId && lo.canonicalId !== 'unknown' && expenseCoveredKeys.has(`${lo.date}::${lo.canonicalId}`)
      )
      const explicitDefectInfo = explicitDefectByDate.get(lo.date)
      const loCanonDefect = lo.canonicalId && explicitDefectInfo?.byCanonical?.[lo.canonicalId]
        ? explicitDefectInfo.byCanonical[lo.canonicalId]
        : 0
      const defectMetrics = computeRowDefectMetrics({
        rawKg: rawCons,
        finishedKg: actualOut ?? 0,
        explicitDefectKg: loCanonDefect,
        status: lo.status,
      })
      return {
        id: lo.id,
        orderNumber: lo.orderNumber,
        date: lo.date,
        createdAt: lo.startedAt,
        isLiveOrder: true,
        canonicalId: lo.canonicalId,
        recipe: {
          outputProduct: {
            name: lo.nameUz,
            code: lo.orderNumber,
            unit: lo.unit || 'kg',
          },
        },
        productName: lo.nameUz,
        category: cat,
        categories: [cat],
        finishedProductCount: 1,
        rawMaterialCount: 0,
        allOutputs: [
          {
            name: lo.nameUz,
            nameUz: lo.nameUz,
            nameRu: lo.nameRu,
            nameEn: lo.nameEn,
            quantityKg: displayQty,
            korobki: 0,
            unit: lo.unit || 'kg',
          },
        ],
        allMaterials: [],
        rawMaterialsDetailed: [],
        rawMaterialBatches: [],
        traceability: [],
        usedBatchesDisplay: lo.orderNumber,
        plannedOutput: lo.plannedOutput,
        actualOutput: actualOut,
        rawConsumedKg: rawCons,
        // Real yield only when both raw input and real output are recorded
        yieldPercent: rawCons > 0 && actualOut != null && actualOut > 0 ? Math.round((actualOut / rawCons) * 1000) / 10 : null,
        // Its output is already counted in the daily shop report for this day/product
        coveredByDailyReport,
        // brak stored when the real output was saved (recipe norm separates natural loss from defect)
        brakKg: lo.brakKg ?? defectMetrics.brakKg,
        brakPercent: lo.brakPercent ?? defectMetrics.brakPercent,
        processLossKg: lo.totalLossKg ?? defectMetrics.processLossKg,
        processLossPercent: defectMetrics.processLossPercent,
        naturalLossKg: lo.naturalLossKg ?? null,
        normOutputKg: lo.normOutputKg ?? null,
        planGapKg: lo.planGapKg ?? null,
        normKnown: Boolean(lo.normKnown),
        rawIssuedKg: lo.rawIssuedKg ?? null,
        recipeId: lo.recipeId ?? null,
        awaitingActual: lo.status === 'IN_PROGRESS' && hasOverdueInProgressLiveOrder([lo]),
        explicitDefectKg: defectMetrics.explicitDefectKg,
        explicitDefectByCanonical: lo.canonicalId && loCanonDefect > 0 ? { [lo.canonicalId]: loCanonDefect } : {},
        hasExplicitDefect: defectMetrics.hasExplicitDefect,
        packagingDefectDona: 0,
        finishedBatchCode: lo.orderNumber,
        rawBatchCode: '',
        lineName: lo.lineName,
        supervisorName: lo.supervisorName,
        workerPinCode: lo.workerPinCode,
        status: lo.status,
        planId: lo.planId,
        startedAt: lo.startedAt,
        estimatedFinishAt: lo.estimatedFinishAt,
        workdayCutoffAt: lo.workdayCutoffAt,
        endedAt: lo.endedAt,
        autoCompleted: lo.autoCompleted,
        completionReason: lo.completionReason,
        notes: lo.notes,
      }
    })

    const allOrders = [...formattedLiveOrders, ...formattedDbOrders, ...mappedExpenseOrders].sort((a, b) => {
      if (a.status === 'IN_PROGRESS' && b.status !== 'IN_PROGRESS') return -1
      if (b.status === 'IN_PROGRESS' && a.status !== 'IN_PROGRESS') return 1
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })

    const cleanFrom = /^\d{4}-\d{2}-\d{2}$/.test(fromParam) ? fromParam : ''
    const cleanTo = /^\d{4}-\d{2}-\d{2}$/.test(toParam) ? toParam : ''
    const isFutureRange = Boolean(cleanFrom && cleanFrom > today) || Boolean(cleanFrom && cleanTo && cleanFrom > cleanTo)
    const effectiveTo = cleanTo && cleanTo > today ? today : cleanTo

    const combinedOrders = isFutureRange
      ? []
      : allOrders.filter((o) => {
          if (cleanFrom && o.date < cleanFrom) return false
          if (effectiveTo && o.date > effectiveTo) return false
          return true
        })

    let totalFinishedGoodsKg = 0
    let totalRawConsumedKg = 0
    let totalConfirmedDefectKg = 0
    let totalPackagingDefectDona = 0
    const byProductMap = new Map<string, { name: string; nameUz: string; nameRu: string; nameEn: string; kg: number }>()

    const catTotals: Record<string, number> = {
      all: 0,
      tomato: 0,
      iceberg: 0,
      coleslaw: 0,
      onion: 0,
      other: 0
    }

    for (const o of combinedOrders) {
      if (o.status === 'IN_PROGRESS') continue
      const isCoveredLive =
        (o as any).isLiveOrder &&
        (o as any).canonicalId &&
        (o as any).canonicalId !== 'unknown' &&
        expenseCoveredKeys.has(`${o.date}::${(o as any).canonicalId}`)
      if (isCoveredLive) continue

      const orderIsKg = isKgUnit((o as any).recipe?.outputProduct?.unit)
      // Only kg outputs are summed into kg totals (dona/korobka are a different unit)
      if (orderIsKg) totalFinishedGoodsKg += Number(o.actualOutput) || 0
      // Raw kg is skipped when output is unknown (would show as 100% loss) or not in kg (not comparable)
      if (orderIsKg && !((o as any).isLiveOrder && o.status === 'COMPLETED' && o.actualOutput == null)) {
        totalRawConsumedKg += Number(o.rawConsumedKg) || 0
      }
      totalConfirmedDefectKg += Number((o as any).explicitDefectKg) || 0
      totalPackagingDefectDona += Number((o as any).packagingDefectDona) || 0
      if (Array.isArray(o.allOutputs)) {
        for (const out of o.allOutputs) {
          if (!isKgUnit((out as any).unit)) continue
          const kg = Number(out.quantityKg) || 0
          if (kg <= 0) continue
          const cat = getProductCategory(out.name)
          if (cat in catTotals) {
            catTotals[cat] += kg
          } else {
            catTotals.other += kg
          }
          const key = (out as any).nameUz || out.name
          const prev = byProductMap.get(key)
          if (prev) {
            prev.kg += kg
          } else {
            byProductMap.set(key, {
              name: out.name,
              nameUz: (out as any).nameUz || out.name,
              nameRu: (out as any).nameRu || out.name,
              nameEn: (out as any).nameEn || out.name,
              kg
            })
          }
        }
      }
    }
    catTotals.all = totalFinishedGoodsKg

    const completedBatchesCount = combinedOrders.filter((o) => o.status === 'COMPLETED').length
    const inProgressBatchesCount = combinedOrders.filter((o) => o.status === 'IN_PROGRESS').length
    const totalLossKg = totalRawConsumedKg > totalFinishedGoodsKg ? round1(totalRawConsumedKg - totalFinishedGoodsKg) : 0
    // No recorded raw input -> percentages are unknown (null), not 0
    const averageLossPercent = totalRawConsumedKg > 0 ? Math.round((totalLossKg / totalRawConsumedKg) * 1000) / 10 : null
    const confirmedDefectPercent = totalRawConsumedKg > 0 ? Math.round((totalConfirmedDefectKg / totalRawConsumedKg) * 1000) / 10 : null

    const summary = {
      totalFinishedGoodsKg: Math.round(totalFinishedGoodsKg * 10) / 10,
      totalFinishedGoodsTonnes: Math.round((totalFinishedGoodsKg / 1000) * 10) / 10,
      totalRawConsumedKg: Math.round(totalRawConsumedKg * 10) / 10,
      totalRawConsumedTonnes: Math.round((totalRawConsumedKg / 1000) * 10) / 10,
      totalLossKg,
      totalLossTonnes: Math.round((totalLossKg / 1000) * 10) / 10,
      averageLossPercent,
      totalConfirmedDefectKg: Math.round(totalConfirmedDefectKg * 10) / 10,
      confirmedDefectPercent,
      totalPackagingDefectDona: Math.round(totalPackagingDefectDona),
      averageYieldPercent: totalRawConsumedKg > 0 ? Math.round((totalFinishedGoodsKg / totalRawConsumedKg) * 1000) / 10 : null,
      totalProductionDays: combinedOrders.length,
      completedBatchesCount,
      inProgressBatchesCount
    }

    const categoriesStats = [
      { id: 'all', nameUz: 'Barchasi', nameRu: 'Все', nameEn: 'All', totalKg: Math.round(totalFinishedGoodsKg * 10) / 10, totalTonnes: Math.round((totalFinishedGoodsKg / 1000) * 10) / 10, percent: totalFinishedGoodsKg > 0 ? 100 : 0 },
      { id: 'tomato', nameUz: 'Pomidor (Tomat)', nameRu: 'Томаты', nameEn: 'Tomatoes', totalKg: Math.round(catTotals.tomato * 10) / 10, totalTonnes: Math.round((catTotals.tomato / 1000) * 10) / 10, percent: totalFinishedGoodsKg > 0 ? Math.round((catTotals.tomato / totalFinishedGoodsKg) * 100) : 0 },
      { id: 'iceberg', nameUz: 'Aysberg', nameRu: 'Айсберг', nameEn: 'Iceberg', totalKg: Math.round(catTotals.iceberg * 10) / 10, totalTonnes: Math.round((catTotals.iceberg / 1000) * 10) / 10, percent: totalFinishedGoodsKg > 0 ? Math.round((catTotals.iceberg / totalFinishedGoodsKg) * 100) : 0 },
      { id: 'coleslaw', nameUz: 'Koul Slou', nameRu: 'Коул Слоу', nameEn: 'Coleslaw', totalKg: Math.round(catTotals.coleslaw * 10) / 10, totalTonnes: Math.round((catTotals.coleslaw / 1000) * 10) / 10, percent: totalFinishedGoodsKg > 0 ? Math.round((catTotals.coleslaw / totalFinishedGoodsKg) * 100) : 0 },
      { id: 'onion', nameUz: 'Piyoz', nameRu: 'Лук', nameEn: 'Onion', totalKg: Math.round(catTotals.onion * 10) / 10, totalTonnes: Math.round((catTotals.onion / 1000) * 10) / 10, percent: totalFinishedGoodsKg > 0 ? Math.round((catTotals.onion / totalFinishedGoodsKg) * 100) : 0 },
      { id: 'other', nameUz: 'Boshqa mahsulotlar', nameRu: 'Прочее', nameEn: 'Other', totalKg: Math.round(catTotals.other * 10) / 10, totalTonnes: Math.round((catTotals.other / 1000) * 10) / 10, percent: totalFinishedGoodsKg > 0 ? Math.round((catTotals.other / totalFinishedGoodsKg) * 100) : 0 }
    ]

    // Sort byProduct portfolio descending
    const sortedPortfolio = Array.from(byProductMap.values())
      .map((item) => ({
        name: item.name,
        nameUz: item.nameUz,
        nameRu: item.nameRu,
        nameEn: item.nameEn,
        totalKg: Math.round(item.kg * 10) / 10,
        totalTonnes: Math.round((item.kg / 1000) * 10) / 10,
        percent: totalFinishedGoodsKg > 0 ? Math.round((item.kg / totalFinishedGoodsKg) * 100) : 0
      }))
      .sort((a, b) => b.totalKg - a.totalKg)

    const scopedLiveOrders = isFutureRange
      ? []
      : liveOrders.filter((lo) => {
          if (cleanFrom && lo.date < cleanFrom) return false
          if (effectiveTo && lo.date > effectiveTo) return false
          return true
        })

    const scopedDailyPlans = allPlans.filter((p) => {
      if (p.status !== 'ACTIVE') return false
      if (cleanFrom && p.planDate < cleanFrom) return false
      if (cleanTo && p.planDate > cleanTo) return false
      return true
    })

    if (format === 'detailed') {
      return {
        body: {
          orders: combinedOrders,
          liveOrders: scopedLiveOrders,
          dailyPlans: scopedDailyPlans,
          inProgressCount: inProgressBatchesCount,
          summary,
          categories: categoriesStats,
          byProduct: sortedPortfolio,
          productsList: sortedPortfolio,
          hasData: combinedOrders.length > 0,
          isFutureRange,
        },
        liveOrders,
      }
    }

    return {
      body: combinedOrders,
      liveOrders,
    }
    }

    let cachedResult = await getCachedComputed(
      cacheKey,
      ['production', 'expenses', 'arrivals', 'products', 'inspections'],
      () => computeProductionPayload(forceFresh),
      { forceFresh, client: prisma }
    )

    if (!forceFresh && cachedResult.hit && hasOverdueInProgressLiveOrder(cachedResult.data.liveOrders || [])) {
      cachedResult = await getCachedComputed(
        cacheKey,
        ['production', 'expenses', 'arrivals', 'products', 'inspections'],
        () => computeProductionPayload(true),
        { forceFresh: true, client: prisma }
      )
    }

    return NextResponse.json(cachedResult.data.body, {
      headers: {
        'X-Production-Cache': cachedResult.hit ? 'HIT' : 'MISS',
        'X-Cache-Dep-Sig': cachedResult.depSig,
      },
    })
  } catch (error) {
    console.error('Error fetching production orders:', error)
    return NextResponse.json({ error: 'Failed to fetch' }, { status: 500 })
  }
}
