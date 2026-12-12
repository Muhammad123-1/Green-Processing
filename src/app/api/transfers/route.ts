/**
 * Warehouse → shop / kitchen documents (rules: lib/chainControl.ts).
 *   GET  ?date=&status=&targetLocation=   what the role may see; a receiver weighing blind gets no quantity
 *   POST { expenseField, qty, receiverRole, planGroupId?, note?, workDate?, backdateReason? }   chain material
 *   POST { productId, issuedQuantity, targetLocation, ... }                                      anything else
 */
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { extractIdempotencyKey, withIdempotencyGuard } from '@/lib/idempotencyGuard'
import { tashkentDate } from '@/lib/reportPeriod'
import { chainActiveOn, chainFieldOf } from '@/lib/chainControl'
import { ChainError, issueTransfer, loadChainSettings, nextTransferNumber, openAcceptTask, type ChainActor } from '@/lib/chainControlService'
import { canSeeTransfers, chainErrorResponse, finishLater, publicTransfer, qtyInput, refuseOnBehalf, requireSession, textInput, transferScope } from '@/lib/chainApi'

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Sana noto'g'ri")

export async function GET(request: NextRequest) {
  try {
    const { actor } = await requireSession()
    if (!canSeeTransfers(actor.role)) throw new ChainError("Ruxsat yo'q", 403)
    const { searchParams } = new URL(request.url)
    const targetLocation = searchParams.get('targetLocation')
    const status = searchParams.get('status')
    const date = searchParams.get('date')

    const where: any = {}
    if (targetLocation && targetLocation !== 'all') {
      where.targetLocation = targetLocation === 'SEX' || targetLocation === 'ZAGOTOVKA' ? { in: ['SEX', 'ZAGOTOVKA'] } : targetLocation
    }
    if (status) where.status = { in: status.split(',') }
    if (date) where.workDate = ymd.parse(date)

    const [settings, transfers] = await Promise.all([
      loadChainSettings(),
      prisma.stockTransfer.findMany({ where: { AND: [where, transferScope(actor.role)] }, include: { product: true, batch: true }, orderBy: { createdAt: 'desc' } }),
    ])
    return NextResponse.json(transfers.map((t) => publicTransfer(t, actor.role, settings)))
  } catch (error) {
    return chainErrorResponse(error, 'Transfers GET')
  }
}

const issueBody = z.object({
  expenseField: z.string(),
  qty: qtyInput,
  receiverRole: z.enum(['PRODUCTION', 'KITCHEN'], { errorMap: () => ({ message: 'Kimga berilishini tanlang' }) }),
  planGroupId: z.string().nullish(),
  note: textInput.nullish(),
  workDate: ymd.nullish(),
  backdateReason: textInput.nullish(),
})

export async function POST(request: NextRequest) {
  try {
    const { actor } = await requireSession()
    const body = await request.json().catch(() => ({}))
    refuseOnBehalf(body)
    const result = await withIdempotencyGuard({
      scope: `transfer-issue:${actor.id}`,
      key: extractIdempotencyKey(request, body),
      payload: body,
      execute: async () => {
        if (body.expenseField) {
          const r = await issueTransfer(issueBody.parse(body), actor)
          finishLater(r)
          return { statusCode: 201, body: r.value as unknown }
        }
        return { statusCode: 201, body: (await issueFromBatches(body, actor)) as unknown }
      },
    })
    return NextResponse.json(result.body, { status: result.statusCode })
  } catch (error) {
    return chainErrorResponse(error, 'Transfers POST')
  }
}

/** Bags, chemicals and other goods outside the chain: taken from the warehouse batches in FIFO order. */
async function issueFromBatches(body: any, actor: ChainActor) {
  if (!['WAREHOUSE', 'WAREHOUSE_MANAGER', 'ADMIN'].includes(actor.role)) throw new ChainError('Mahsulotni faqat sklad beradi', 403)
  const {
    productId,
    batchId,
    targetLocation,
    issuedQuantity,
    issuedUnit,
    notes,
    isFifoException,
    exceptionReason,
    authorizedByQcId,
    authorizedByQcName,
    exceptionEvidenceUrl,
  } = body

  if (!productId || !targetLocation || !issuedQuantity || parseFloat(issuedQuantity) <= 0) {
    throw new ChainError('Barcha majburiy maydonlarni to\'ldiring')
  }

  const qty = parseFloat(issuedQuantity)
  const pId = parseInt(productId)
  const bId = batchId ? parseInt(batchId) : null
  const qcExceptionRequested = Boolean(isFifoException)

  let normTargetLocation = String(targetLocation || 'SEX').toUpperCase().trim()
  if (normTargetLocation === 'ZAGOTOVKA' || normTargetLocation === 'PRODUCTION') {
    normTargetLocation = 'SEX'
  } else if (normTargetLocation !== 'OSHXONA') {
    normTargetLocation = 'SEX'
  }

  // the chain's materials are issued by the other form, whatever the batches say
  const nowTimestamp = new Date()
  const workDate = tashkentDate(nowTimestamp)
  const settings = await loadChainSettings()
  const product = await prisma.product.findUnique({ where: { id: pId }, select: { name: true } })
  const chainField = chainFieldOf(product?.name)
  if (chainField && settings.chainFields.includes(chainField) && chainActiveOn(settings, workDate)) {
    throw new ChainError("Bu material «Sexga berish» formasi orqali beriladi (Chiqimlar sahifasi)", 409)
  }

  // 1. Fetch available approved batches ordered strictly by FEFO / FIFO
  const availableBatches = await prisma.inventoryBatch.findMany({
    where: { productId: pId, qcStatus: 'APPROVED', quantity: { gt: 0 } },
    orderBy: [
      { expirationDate: 'asc' },
      { receivedAt: 'asc' },
      { id: 'asc' }
    ]
  })

  if (!availableBatches.length) {
    throw new ChainError("Ushbu mahsulot bo'yicha omborda tasdiqlangan qoldiq mavjud emas!")
  }

  const totalAvailable = availableBatches.reduce((sum, b) => sum + b.quantity, 0)
  if (qty > totalAvailable) {
    throw new ChainError(`Omborda yetarli qoldiq yo'q! Jami mavjud: ${totalAvailable.toFixed(2)} ${issuedUnit || 'kg'}, siz so'ragan: ${qty} ${issuedUnit || 'kg'}`)
  }

  // 2. Strict FIFO/FEFO batch enforcement with QC-Authorized Controlled Exception (Requirement 1):
  const activeBatch = availableBatches[0]
  let targetBatch = activeBatch
  let isExceptionRecorded = false

  if (bId && bId !== activeBatch.id) {
    const requestedBatch = availableBatches.find((b) => b.id === bId)
    if (!requestedBatch) {
      throw new ChainError("Tanlangan partiya topilmadi yoki qoldig'i tugagan!")
    }

    if (!qcExceptionRequested) {
      throw new ChainError(`FIFO/FEFO qoidasiga ko'ra oldingi Partiya #${activeBatch.batchNumber} (qoldiq: ${activeBatch.quantity} ${issuedUnit || 'kg'}) tugatilmasdan, keyingi partiyadan chiqim berish mumkin emas! Faqat Sifat nazorati (QC) tasdiqlagan istisno bilan ruxsat etiladi.`)
    }

    // Validate QC authorization fields
    if (!exceptionReason || !String(exceptionReason).trim() || (!authorizedByQcName && !authorizedByQcId)) {
      throw new ChainError("Ombor xodimi mustaqil ravishda FIFO/FEFO tartibini o'zgartira olmaydi! Istisno sababi va ruxsat bergan Sifat nazoratchisi (QC) ko'rsatilishi shart.")
    }

    if (qty > requestedBatch.quantity) {
      throw new ChainError(`Tanlangan muqobil Partiya #${requestedBatch.batchNumber} da yetarli qoldiq yo'q (Mavjud: ${requestedBatch.quantity} ${issuedUnit || 'kg'})`)
    }

    targetBatch = requestedBatch
    isExceptionRecorded = true
  }

  const receiverRole = normTargetLocation === 'OSHXONA' ? 'KITCHEN' : 'PRODUCTION'

  // 3. Transaction to deduct from Warehouse batches and create transfer + audit log
  return prisma.$transaction(async (tx) => {
    const transferNum = await nextTransferNumber(tx, workDate.slice(0, 4))
    let remainingToDeduct = qty
    const deductions: { 
      batchId: number; 
      batchNumber: string; 
      amount: number;
      initialQty: number;
      remainingInBatch: number;
      isClosed: boolean;
    }[] = []

    // If QC exception selected a specific alternative batch, deduct from that batch first
    const orderedBatches = isExceptionRecorded
      ? [targetBatch, ...availableBatches.filter((b) => b.id !== targetBatch.id)]
      : availableBatches

    for (const b of orderedBatches) {
      if (remainingToDeduct <= 0) break
      const deduct = Math.min(b.quantity, remainingToDeduct)
      const remInBatch = Number(Math.max(0, b.quantity - deduct).toFixed(2))
      const isClosed = remInBatch <= 0.001

      await tx.inventoryBatch.update({
        where: { id: b.id },
        data: { quantity: { decrement: deduct } }
      })
      await tx.inventoryTransaction.create({
        data: {
          batchId: b.id,
          transactionType: 'TRANSFER',
          quantity: deduct,
          userId: actor.id,
          referenceDocId: transferNum,
        }
      })
      deductions.push({ 
        batchId: b.id, 
        batchNumber: b.batchNumber, 
        amount: Number(deduct.toFixed(2)),
        initialQty: b.quantity,
        remainingInBatch: remInBatch,
        isClosed
      })
      remainingToDeduct -= deduct
    }

    // Format clean, human-readable FIFO breakdown
    const fefoBreakdown = isExceptionRecorded
      ? `QC ISTISNOSI: Asl partiya #${activeBatch.batchNumber} o'rniga #${targetBatch.batchNumber} berildi (Tasdiqladi: ${authorizedByQcName || 'QC'}, Sabab: ${exceptionReason})`
      : deductions.length > 1
        ? `FIFO taqsimoti: ` + deductions.map(d => 
            d.isClosed 
              ? `Partiya #${d.batchNumber} dan ${d.amount} ${issuedUnit || 'kg'} [YOPILDI, qoldiq: 0]` 
              : `Partiya #${d.batchNumber} dan ${d.amount} ${issuedUnit || 'kg'} [Qoldiq: ${d.remainingInBatch} ${issuedUnit || 'kg'}]`
          ).join(' | ')
        : `Partiya #${deductions[0]?.batchNumber || targetBatch.batchNumber} dan ${deductions[0]?.amount || qty} ${issuedUnit || 'kg'}` + (deductions[0]?.isClosed ? ' [YOPILDI]' : ` [Qoldiq: ${deductions[0]?.remainingInBatch} ${issuedUnit || 'kg'}]`)

    const metaTag = `FIFO_META:${JSON.stringify(deductions)}`
    const finalNotes = [notes, fefoBreakdown, metaTag].filter(Boolean).join('\n')

    const createdTransfer = await tx.stockTransfer.create({
      data: {
        transferNumber: transferNum,
        productId: pId,
        batchId: targetBatch.id,
        sourceLocation: 'SKLAD',
        targetLocation: normTargetLocation,
        issuedQuantity: qty,
        issuedUnit: issuedUnit || 'kg',
        issuedById: actor.id,
        issuedByName: actor.name,
        issuedAt: nowTimestamp,
        status: 'IN_TRANSIT',
        workDate,
        receiverRole,
        effectiveQty: qty,
        dueAt: new Date(nowTimestamp.getTime() + settings.acceptSlaMinutes * 60_000),
        isFifoException: isExceptionRecorded,
        originalFifoBatchId: isExceptionRecorded ? activeBatch.id : null,
        originalFifoBatchNumber: isExceptionRecorded ? activeBatch.batchNumber : null,
        exceptionReason: isExceptionRecorded ? String(exceptionReason).trim() : null,
        authorizedByQcId: isExceptionRecorded && authorizedByQcId ? Number(authorizedByQcId) : null,
        authorizedByQcName: isExceptionRecorded ? String(authorizedByQcName || 'Sifat nazoratchisi').trim() : null,
        exceptionTimestamp: isExceptionRecorded ? nowTimestamp : null,
        exceptionEvidenceUrl: isExceptionRecorded && exceptionEvidenceUrl ? String(exceptionEvidenceUrl).trim() : null,
        notes: finalNotes
      },
      include: {
        product: true,
        batch: true
      }
    })

    await tx.log.create({
      data: {
        userId: actor.id,
        action: isExceptionRecorded ? 'FIFO_EXCEPTION_TRANSFER' : 'STOCK_TRANSFER_ISSUED',
        entity: 'StockTransfer',
        entityId: createdTransfer.id,
        details: `${transferNum}: ${qty} ${issuedUnit || 'kg'} -> ${normTargetLocation} (${fefoBreakdown})`,
      }
    })

    await openAcceptTask(tx, settings, nowTimestamp, createdTransfer, actor)
    return createdTransfer
  }, { timeout: 30000, maxWait: 10000 })
}
