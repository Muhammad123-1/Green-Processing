import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { canManagePlanningNorms, canViewSupply } from '@/lib/supplyAuth'
import {
  loadSupplyDemandPlan,
  loadSupplyPlanningNorms,
  saveSupplyPlanningNorm,
} from '@/lib/supplyDemandService'
import { resolveProductMeta } from '@/lib/productTaxonomy'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!canViewSupply(session.role)) {
      return NextResponse.json({ error: 'Ruxsat yo‘q (RBAC)' }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const needDate = searchParams.get('needDate') || undefined
    const [plan, norms] = await Promise.all([
      loadSupplyDemandPlan({ needDate }),
      loadSupplyPlanningNorms(),
    ])

    return NextResponse.json({
      ...plan,
      normsByProductId: norms,
    })
  } catch (error: any) {
    console.error('Supply demand GET error:', error)
    return NextResponse.json({ error: error?.message || 'Ehtiyoj rejasini olishda xatolik' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!canManagePlanningNorms(session.role)) {
      return NextResponse.json({ error: 'Me’yorlarni tasdiqlash uchun ruxsat yo‘q (RBAC)' }, { status: 403 })
    }

    const body = await req.json()
    const productId = Number(body.productId)
    if (!Number.isInteger(productId) || productId <= 0) {
      return NextResponse.json({ error: 'Mahsulot ID noto‘g‘ri' }, { status: 400 })
    }
    const product = await prisma.product.findUnique({ where: { id: productId }, select: { id: true, name: true } })
    if (!product) {
      return NextResponse.json({ error: 'Mahsulot topilmadi' }, { status: 404 })
    }

    const parseOptNum = (v: unknown) => {
      if (v === null || v === undefined || v === '') return null
      const n = Number(v)
      return Number.isFinite(n) && n >= 0 ? n : null
    }
    const yieldVal = parseOptNum(body.approvedYieldFraction)
    if (yieldVal !== null && (yieldVal <= 0 || yieldVal > 1)) {
      return NextResponse.json({ error: 'Chiqish koeffitsiyenti (yield) 0 dan katta va 1 gacha bo‘lishi kerak (masalan 0.85)' }, { status: 400 })
    }

    const saved = await saveSupplyPlanningNorm(
      {
        productId: product.id,
        canonicalId: resolveProductMeta(product.name).canonicalId,
        approvedYieldFraction: yieldVal,
        bomIncludesLoss: Boolean(body.bomIncludesLoss),
        approvedSafetyStock: parseOptNum(body.approvedSafetyStock),
        approvedLeadTimeDays: parseOptNum(body.approvedLeadTimeDays),
        approvedMaxStorageDays: parseOptNum(body.approvedMaxStorageDays),
        shelfLifeDays: parseOptNum(body.shelfLifeDays),
        approvedBaselinePrice: parseOptNum(body.approvedBaselinePrice),
        currency: String(body.currency || 'UZS').toUpperCase(),
        approvedBy: session.name,
        approvedAt: new Date().toISOString(),
        notes: body.notes ? String(body.notes).trim() : null,
        version: 1,
      },
      { id: session.id, name: session.name }
    )

    return NextResponse.json({ norm: saved })
  } catch (error: any) {
    console.error('Supply demand PUT error:', error)
    return NextResponse.json({ error: error?.message || 'Me’yor saqlashda xatolik' }, { status: 500 })
  }
}
