import { NextRequest, NextResponse } from 'next/server'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import { getSession } from '@/app/actions/auth'
import { canViewSupply } from '@/lib/supplyAuth'
import { prisma } from '@/lib/prisma'
import { inventoryMeta } from '@/lib/inventoryReport'
import { resolveAllProductNames } from '@/lib/productI18n'
import { loadProductTranslationCatalog } from '@/lib/productTranslationsStore'
import {
  calculateProductPriceAnalytics,
  extractDeduplicatedPurchaseReceipts,
  generateDemoPurchaseReceipts,
  PriceAnalyticsMode,
} from '@/lib/priceAnalyticsService'
import { tashkentDate } from '@/lib/reportPeriod'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    // Purchase prices from real receipts: shown on the Director and the Supply pages
    if (!session || !canViewSupply(session.role)) {
      return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const todayStr = tashkentDate()
    const currentYear = Number(todayStr.slice(0, 4))
    const currentMonth = Number(todayStr.slice(5, 7))

    const modeParam = (searchParams.get('mode') || 'month') as PriceAnalyticsMode
    const mode: PriceAnalyticsMode = ['month', 'year', 'multiYear', 'range'].includes(modeParam) ? modeParam : 'month'
    const dayParam = (name: string) => {
      const v = searchParams.get(name) || ''
      return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null
    }
    const rangeFrom = dayParam('from')
    const rangeTo = dayParam('to')
    if (mode === 'range' && (!rangeFrom || !rangeTo || rangeFrom > rangeTo)) {
      return NextResponse.json({ error: "from/to sana (YYYY-MM-DD) bo'lishi kerak" }, { status: 400 })
    }
    // Non-numeric params used to produce NaN buckets ("NaN-…") with HTTP 200
    const intParam = (name: string, fallback: number) => {
      const raw = searchParams.get(name)
      if (raw == null || raw === '') return fallback
      const n = Number(raw)
      return Number.isInteger(n) ? n : null
    }
    const yearRaw = intParam('year', currentYear)
    const monthRaw = intParam('month', currentMonth)
    const startYearRaw = intParam('startYear', currentYear - 1)
    const endYearRaw = intParam('endYear', currentYear)
    if (yearRaw === null || monthRaw === null || startYearRaw === null || endYearRaw === null) {
      return NextResponse.json({ error: "year/month/startYear/endYear butun son bo'lishi kerak" }, { status: 400 })
    }
    const year = Math.max(2020, Math.min(2035, yearRaw))
    const month = Math.max(1, Math.min(12, monthRaw))
    const startYear = Math.max(2020, Math.min(2035, startYearRaw))
    const endYear = Math.max(2020, Math.min(2035, endYearRaw))
    const requestedProductId = searchParams.get('productId') ? Number(searchParams.get('productId')) : null
    const requestedCanonicalId = searchParams.get('canonicalId') || null
    // demo=1: sample receipts that show how the page works (labelled on the page; never stored, never real)
    const demo = searchParams.get('demo') === '1' && ['DIRECTOR', 'ADMIN'].includes(session.role)

    const [arrivals, acts, products, translationCatalog] = await Promise.all([
      prisma.shopArrival.findMany({ orderBy: [{ date: 'asc' }, { id: 'asc' }] }),
      prisma.incomingRawMaterialAct.findMany({ orderBy: [{ actDate: 'asc' }, { id: 'asc' }] }),
      prisma.product.findMany({
        where: { isActive: true, type: { not: 'FINISHED_GOOD' } },
        select: { id: true, name: true, unit: true, type: true },
        orderBy: { name: 'asc' },
      }),
      loadProductTranslationCatalog(),
    ])

    const allReceipts = extractDeduplicatedPurchaseReceipts({
      arrivals,
      acts,
      productsCatalog: products,
      todayStr,
    })

    // Build dynamic product selector list from real catalog/receipts
    const availableProductsMap = new Map<
      string,
      { productId: number | null; canonicalId: string; nameUz: string; nameRu: string; nameEn: string; unit: string; receiptCount: number }
    >()

    for (const r of allReceipts) {
      const key = r.productId != null ? `id:${r.productId}` : `canon:${r.canonicalId}`
      const existing = availableProductsMap.get(key)
      if (existing) {
        existing.receiptCount += 1
      } else {
        const names = resolveAllProductNames({
          productId: r.productId,
          rawName: r.productName,
          catalogMap: translationCatalog,
        })
        availableProductsMap.set(key, {
          productId: r.productId,
          canonicalId: r.canonicalId,
          nameUz: names.uz,
          nameRu: names.ru,
          nameEn: names.en,
          unit: r.unit,
          receiptCount: 1,
        })
      }
    }

    const availableProducts = [...availableProductsMap.values()].sort((a, b) => b.receiptCount - a.receiptCount)
    const selectedProduct =
      availableProducts.find(
        (p) =>
          (requestedProductId != null && p.productId === requestedProductId) ||
          (requestedCanonicalId && p.canonicalId === requestedCanonicalId)
      ) || availableProducts[0] || null

    const firstDate = allReceipts.reduce<string | null>((d, r) => (d === null || r.date < d ? r.date : d), null)
    const firstYear = firstDate ? Number(firstDate.slice(0, 4)) : currentYear
    const demoReceipts =
      demo && selectedProduct
        ? generateDemoPurchaseReceipts({
            canonicalId: selectedProduct.canonicalId,
            productId: selectedProduct.productId,
            productName: selectedProduct.nameRu,
            unit: selectedProduct.unit,
            from: `${Math.min(firstYear, currentYear - 1)}-01-01`,
            to: todayStr,
          })
        : null

    const analytics = calculateProductPriceAnalytics({
      receipts: demoReceipts ?? allReceipts,
      canonicalId: selectedProduct?.canonicalId || requestedCanonicalId || inventoryMeta('Томат').canonicalId,
      productId: selectedProduct?.productId ?? requestedProductId ?? null,
      mode,
      year,
      month,
      startYear,
      endYear,
      from: rangeFrom ?? undefined,
      to: rangeTo ?? undefined,
      todayStr,
    })

    return NextResponse.json(
      {
        success: true,
        today: todayStr,
        firstYear: demo ? Math.min(firstYear, currentYear - 1) : firstYear,
        demo,
        selectedProduct,
        availableProducts,
        analytics,
        generatedAt: new Date().toISOString(),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error: any) {
    return serverErrorResponse(error, 'GET /api/director/price-analytics failed')
  }
}
