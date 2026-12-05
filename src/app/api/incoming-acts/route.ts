import { NextRequest, NextResponse } from 'next/server'
import { canViewSupply } from '@/lib/supplyAuth'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { getRatingText } from '@/lib/incoming-acts/excel'
import { extractIdempotencyKey, generateCollisionSafeDocNumber, withIdempotencyGuard } from '@/lib/idempotencyGuard'

export async function GET(req: NextRequest) {
  try {
    // the API is outside the page middleware: check the session here
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canViewSupply(session.role)) return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })
    const { searchParams } = new URL(req.url)
    const search = searchParams.get('search')?.trim() || ''
    const product = searchParams.get('product')?.trim() || ''
    const ratingStr = searchParams.get('rating')?.trim() || ''
    const dateFrom = searchParams.get('dateFrom')?.trim() || ''
    const dateTo = searchParams.get('dateTo')?.trim() || ''
    const sort = searchParams.get('sort')?.trim() || 'asc'

    const where: any = {}

    if (search) {
      where.OR = [
        { batchNumber: { contains: search, mode: 'insensitive' } },
        { supplierName: { contains: search, mode: 'insensitive' } },
        { inspectorName: { contains: search, mode: 'insensitive' } },
        { productName: { contains: search, mode: 'insensitive' } },
        { actNumber: { contains: search, mode: 'insensitive' } },
        { rejectionActNumber: { contains: search, mode: 'insensitive' } }
      ]
    }

    if (product && product !== 'all') {
      const pLower = product.toLowerCase()
      if (pLower.includes('айсберг') || pLower.includes('айзберг') || pLower.includes('aysberg') || pLower.includes('ayzberg')) {
        where.OR = [
          { productName: { contains: 'йсберг', mode: 'insensitive' } },
          { productName: { contains: 'йзберг', mode: 'insensitive' } },
          { productName: { contains: 'ysberg', mode: 'insensitive' } }
        ]
      } else {
        where.productName = { equals: product, mode: 'insensitive' }
      }
    }

    if (ratingStr && ratingStr !== 'all') {
      const rating = parseInt(ratingStr, 10)
      if (!isNaN(rating)) {
        where.decisionRating = rating
      }
    }

    if (dateFrom && dateTo) {
      where.actDate = { gte: dateFrom, lte: dateTo }
    } else if (dateFrom) {
      where.actDate = { gte: dateFrom }
    } else if (dateTo) {
      where.actDate = { lte: dateTo }
    }

    const acts = await prisma.incomingRawMaterialAct.findMany({
      where,
      orderBy: sort === 'desc' ? [{ actDate: 'desc' }, { id: 'desc' }] : [{ id: 'asc' }]
    })

    // Compute stats
    let totalKg = 0
    let countRating5 = 0
    let countRating4 = 0
    let countRating3 = 0
    let countRating2 = 0
    const productsSet = new Set<string>()

    const allActs = await prisma.incomingRawMaterialAct.findMany({
      select: { productName: true, decisionRating: true, warehouseKg: true }
    })

    allActs.forEach(a => {
      if (a.productName) productsSet.add(a.productName)
      if (a.warehouseKg) totalKg += a.warehouseKg
      if (a.decisionRating === 5) countRating5++
      else if (a.decisionRating === 4) countRating4++
      else if (a.decisionRating === 3) countRating3++
      else if (a.decisionRating === 2) countRating2++
    })

    return NextResponse.json({
      success: true,
      acts,
      stats: {
        totalActs: allActs.length,
        filteredCount: acts.length,
        totalKg,
        rating5: countRating5,
        rating4: countRating4,
        rating3: countRating3,
        rating2: countRating2,
        products: Array.from(productsSet)
      }
    })
  } catch (error: any) {
    console.error('Error fetching incoming acts:', error)
    return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const idempotencyKey = extractIdempotencyKey(req, body)
    const {
      actNumber,
      actDate,
      productName,
      supplierName,
      temperature,
      transportCondition,
      hasDocumentation,
      structure,
      leafColor,
      tasteSmell,
      internalOxidation,
      insectTraces,
      rotDiseases,
      stemCut,
      density,
      diameterWeight,
      outerLeavesRemoved,
      noMechanicalDamage,
      batchNumber,
      decisionRating,
      decisionText,
      warehouseKg,
      shopIssuedKg,
      shopIssuedDate,
      rejectionActNumber,
      inspectorName,
      pricePerKg,
      notes
    } = body

    if (!actDate || !productName || !supplierName) {
      return NextResponse.json(
        { error: 'Sana, mahsulot va ta\'minotchi maydonlari majburiy!' },
        { status: 400 }
      )
    }

    const guarded = await withIdempotencyGuard({
      scope: 'INCOMING_ACT_CREATE',
      key: idempotencyKey,
      payload: body,
      execute: async () => {
        const rating = Number(decisionRating) || 4
        const resolvedDecisionText = decisionText || getRatingText(rating, 'uz')

        let cleanTemp: string | null = temperature ? String(temperature).trim() : null
        if (cleanTemp) {
          const norm = cleanTemp.replace(',', '.')
          const m = norm.match(/^(-?\d+(?:\.\d+)?)/)
          if (m) {
            const num = parseFloat(m[1])
            if (!isNaN(num)) {
              cleanTemp = String(Math.round(num * 10) / 10)
            }
          }
        }

        const safeActNo = actNumber
          ? String(actNumber).trim()
          : generateCollisionSafeDocNumber('ACT', String(actDate))

        const newAct = await prisma.incomingRawMaterialAct.create({
          data: {
            actNumber: safeActNo,
            actDate: String(actDate),
            productName: String(productName).trim(),
            supplierName: String(supplierName).trim(),
            temperature: cleanTemp,
            transportCondition: transportCondition !== undefined ? Number(transportCondition) : 1,
            hasDocumentation: hasDocumentation !== undefined ? Number(hasDocumentation) : 1,
            structure: structure !== undefined ? Number(structure) : 1,
            leafColor: leafColor !== undefined ? Number(leafColor) : 1,
            tasteSmell: tasteSmell !== undefined ? Number(tasteSmell) : 1,
            internalOxidation: internalOxidation !== undefined ? Number(internalOxidation) : 0,
            insectTraces: insectTraces !== undefined ? Number(insectTraces) : 0,
            rotDiseases: rotDiseases !== undefined ? Number(rotDiseases) : 0,
            stemCut: stemCut !== undefined ? Number(stemCut) : 1,
            density: density !== undefined ? Number(density) : 1,
            diameterWeight: diameterWeight ? String(diameterWeight) : null,
            outerLeavesRemoved: outerLeavesRemoved !== undefined ? Number(outerLeavesRemoved) : 1,
            noMechanicalDamage: noMechanicalDamage !== undefined ? Number(noMechanicalDamage) : 1,
            batchNumber: batchNumber ? String(batchNumber).trim() : null,
            decisionRating: rating,
            decisionText: resolvedDecisionText,
            warehouseKg: warehouseKg !== null && warehouseKg !== undefined && warehouseKg !== '' ? Number(warehouseKg) : null,
            shopIssuedKg: shopIssuedKg ? String(shopIssuedKg) : null,
            shopIssuedDate: shopIssuedDate ? String(shopIssuedDate) : null,
            rejectionActNumber: rejectionActNumber ? String(rejectionActNumber) : null,
            inspectorName: inspectorName ? String(inspectorName).trim() : (session as any).name || 'Nazoratchi',
            pricePerKg: pricePerKg !== null && pricePerKg !== undefined && pricePerKg !== '' ? Number(pricePerKg) : null,
            notes: notes ? String(notes).trim() : null,
            rawValues: body.rawValues || {}
          }
        })

        return { statusCode: 201, body: { success: true, act: newAct } }
      },
    })

    return NextResponse.json(guarded.body, { status: guarded.statusCode })
  } catch (error: any) {
    console.error('Error creating incoming act:', error)
    const msg = error?.message || 'Error creating incoming act'
    return NextResponse.json({ success: false, error: msg }, { status: msg.startsWith('IDEMPOTENCY_PAYLOAD_CONFLICT') ? 409 : 500 })
  }
}
