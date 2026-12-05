import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auditProductTranslations, normalizeTranslationInput, resolveAllProductNames } from '@/lib/productI18n'
import { loadProductTranslationCatalog, saveProductTranslationEntry } from '@/lib/productTranslationsStore'
import { getProductTier, loadDeletedProductIds } from '@/lib/productTier'
import { loadInventoryReport } from '@/lib/inventoryReportService'
import { resolveReportPeriod } from '@/lib/reportPeriod'
import { inventoryMeta } from '@/lib/inventoryReport'
import { consumptionFromDailyReports, productStockFromInventoryItem } from '@/lib/productStock'

function inferProductDetails(name: string) {
  const s = name.toLowerCase()

  if (
    s.includes('пакет') ||
    s.includes('каробка') ||
    s.includes('короб') ||
    s.includes('karobka') ||
    s.includes('этикетк') ||
    s.includes('стрич') ||
    s.includes('яшик') ||
    s.includes('падон')
  ) {
    return {
      category: 'Qadoqlash & Idishlar',
      unit: 'dona',
      minTemp: 15,
      maxTemp: 25,
      type: 'RAW_MATERIAL',
      gost: "O'zDSt 2024"
    }
  }

  if (
    s.includes('хлор') ||
    s.includes('гипохлорит') ||
    s.includes('кислота') ||
    s.includes('бензоат') ||
    s.includes('сорбат') ||
    s.includes('suma') ||
    s.includes('divosan') ||
    s.includes('alco') ||
    s.includes('solides')
  ) {
    return {
      category: 'Kimyo & Dezinfeksiya',
      unit: s.includes('вода') ? 'litr' : 'kg',
      minTemp: 10,
      maxTemp: 22,
      type: 'RAW_MATERIAL',
      gost: 'SanQvaN 0366-19'
    }
  }

  if (
    s.includes('перчатк') ||
    s.includes('шапка') ||
    s.includes('бахила') ||
    s.includes('маска') ||
    s.includes('халат') ||
    s.includes('бумага') ||
    s.includes('салфетк') ||
    s.includes('полотенц') ||
    s.includes('рукавадник')
  ) {
    return {
      category: "Gigiyena & Xo'jalik",
      unit: 'dona',
      minTemp: 15,
      maxTemp: 25,
      type: 'RAW_MATERIAL',
      gost: 'SanQvaN Standart'
    }
  }

  if (s.includes('томат') || s.includes('помидор')) {
    return {
      category: 'Sabzavot (Pomidor)',
      unit: 'kg',
      minTemp: 8,
      maxTemp: 12,
      type: 'RAW_MATERIAL',
      gost: 'GOST 34298-2017'
    }
  }

  if (s.includes('айсберг') || s.includes('айзберг') || s.includes('aysberg') || s.includes('ayzberg') || s.includes('салат')) {
    return {
      category: 'Sabzavot (Aysberg)',
      unit: 'kg',
      minTemp: 1.5,
      maxTemp: 4,
      type: 'RAW_MATERIAL',
      gost: 'GOST 32882-2014'
    }
  }

  if (s.includes('лук') || s.includes('пиёз')) {
    return {
      category: 'Sabzavot (Piyoz)',
      unit: 'kg',
      minTemp: 0,
      maxTemp: 3,
      type: 'RAW_MATERIAL',
      gost: 'GOST 34306-2017'
    }
  }

  if (s.includes('капуст') || s.includes('карам')) {
    return {
      category: 'Sabzavot (Karam)',
      unit: 'kg',
      minTemp: 0,
      maxTemp: 2,
      type: 'RAW_MATERIAL',
      gost: 'GOST 34323-2017'
    }
  }

  if (s.includes('морков') || s.includes('сабзи')) {
    return {
      category: 'Sabzavot (Sabzi)',
      unit: 'kg',
      minTemp: 0,
      maxTemp: 2,
      type: 'RAW_MATERIAL',
      gost: 'GOST 32284-2013'
    }
  }

  if (s.includes('лимон') || s.includes('мева')) {
    return {
      category: 'Meva (Limon)',
      unit: 'kg',
      minTemp: 6,
      maxTemp: 10,
      type: 'RAW_MATERIAL',
      gost: 'GOST 4429-82'
    }
  }

  if (s.includes('огурц') || s.includes('бодринг')) {
    return {
      category: 'Sabzavot (Bodring)',
      unit: 'kg',
      minTemp: 10,
      maxTemp: 14,
      type: 'RAW_MATERIAL',
      gost: 'GOST 33952-2016'
    }
  }

  return {
    category: "Xomashyo & Oziq-ovqat",
    unit: s.includes('вода') ? 'litr' : 'kg',
    minTemp: 2,
    maxTemp: 8,
    type: 'RAW_MATERIAL',
    gost: 'Standart TU'
  }
}

/**
 * Normalizes raw material names to prevent discrepancies between aliases,
 * typos (e.g. "Айзберг" vs "Айсберг", "aysberg", "ayzberg", "Салат Айсберг").
 */
function canonicalRawMaterialName(name: string): string {
  const s = (name || '').trim().toLowerCase()
  if (!s) return ''

  // Packaging & consumables must remain packaging
  if (
    s.includes('пакет') ||
    s.includes('каробк') ||
    s.includes('короб') ||
    s.includes('karobka') ||
    s.includes('этикетк') ||
    s.includes('стрич') ||
    s.includes('яшик') ||
    s.includes('падон')
  ) {
    return s
  }

  // Iceberg leaf
  if (s.includes('листов') || s.includes('bargli')) {
    return 'айсберг (листовой)'
  }

  // Iceberg lettuce variants: "Салат Айсберг", "Айсберг", "Салат Айзберг", "Айзберг", "aysberg", "ayzberg", etc.
  if (
    s.includes('айсберг') ||
    s.includes('айзберг') ||
    s.includes('aysberg') ||
    s.includes('ayzberg')
  ) {
    return 'салат айсберг'
  }

  return s
}

export async function GET(request: NextRequest) {
  try {
    const includeAudit = new URL(request.url).searchParams.get('includeAudit') === '1'
    // Opt-in: also return secondary (non-main) products, which the inventory sync keeps inactive.
    // Default response stays "active only" because many screens consume it.
    const includeSecondary = new URL(request.url).searchParams.get('includeSecondary') === '1'
    // Opt-in: current stock per product, computed like the daily report (start + приход − расход).
    const includeStock = new URL(request.url).searchParams.get('includeStock') === '1'
    const period = resolveReportPeriod({}, new Date())
    // Stock sources load in parallel with the catalogue queries below.
    const stockSourcesPromise = includeStock
      ? Promise.all([
          loadInventoryReport(period),
          prisma.shopExpense.findMany({ where: { date: { lte: period.to } }, select: { date: true, materials: true } }),
        ])
      : Promise.resolve(null)
    // 1. Fetch real arrivals from Prixod & saved trilingual catalog in parallel (STRICTLY READ-ONLY)
    const [arrivals, existingProducts, catalogMap, deletedIds] = await Promise.all([
      prisma.shopArrival.findMany({
        select: {
          nomenclature: true,
          quantity: true,
          date: true,
          batch: true,
        },
      }),
      prisma.product.findMany({
        where: includeSecondary ? {} : { isActive: true },
        orderBy: { name: 'asc' },
      }),
      loadProductTranslationCatalog(),
      includeSecondary ? loadDeletedProductIds() : Promise.resolve(new Set<number>()),
    ])
    const stockSources = await stockSourcesPromise
    const inventoryByCanonical = new Map((stockSources?.[0]?.items || []).map((i: any) => [i.canonicalId, i]))
    const consumption = stockSources
      ? consumptionFromDailyReports(stockSources[1], (name) => inventoryMeta(name).canonicalId)
      : new Map<string, { quantity: number; coverage: number }>()

    const prixodMap: Record<
      string,
      {
        canonicalName: string
        totalKg: number
        deliveriesCount: number
        lastArrivalDate: string
      }
    > = {}

    for (const a of arrivals) {
      const raw = (a.nomenclature || '').trim()
      if (!raw || raw === '-' || raw.toLowerCase().includes('object') || raw.length < 2) continue

      const norm = canonicalRawMaterialName(raw)
      if (!prixodMap[norm]) {
        const canonicalName = norm === 'салат айсберг' ? 'Салат Айсберг' : raw
        prixodMap[norm] = {
          canonicalName,
          totalKg: 0,
          deliveriesCount: 0,
          lastArrivalDate: '',
        }
      }

      const stat = prixodMap[norm]
      const qty = Number(a.quantity) || 0
      stat.totalKg += qty
      stat.deliveriesCount += 1
      if (a.date && (!stat.lastArrivalDate || a.date > stat.lastArrivalDate)) {
        stat.lastArrivalDate = a.date
      }
    }

    // 2. Enrich products with Prixod statistics & unified trilingual names (never mutates DB on GET)
    const enriched = existingProducts
      // Secondary list = everything except the 14 main products, minus products a user explicitly deleted
      .filter((p) => p.isActive || (getProductTier(p.id) === 'SECONDARY' && !deletedIds.has(p.id)))
      .map((p) => {
        const norm = canonicalRawMaterialName(p.name)
        const stat = prixodMap[norm] || prixodMap[p.name.trim().toLowerCase()]
        const totalKg = stat ? Math.round(stat.totalKg * 10) / 10 : 0
        const totalTonnes = Math.round((totalKg / 1000) * 100) / 100
        const deliveriesCount = stat ? stat.deliveriesCount : 0
        const lastArrivalDate = stat?.lastArrivalDate || '-'
        const canonicalId = inventoryMeta(p.name).canonicalId
        // Finished goods are not raw-material stock; they share a taxonomy id with the vegetable.
        const stock = !includeStock
          ? undefined
          : p.type === 'FINISHED_GOOD'
          ? { quantity: null, source: 'NO_DATA' as const, asOf: null, estimate: null }
          : productStockFromInventoryItem(inventoryByCanonical.get(canonicalId) as any, period.to, consumption.get(canonicalId) ?? { quantity: 0, coverage: 0 })
        const names = resolveAllProductNames({
          productId: p.id,
          rawName: p.name,
          catalogMap,
        })

        return {
          id: p.id,
          name: p.name,
          nameUz: names.uz,
          nameRu: names.ru,
          nameEn: names.en,
          hasExplicitTranslation: names.hasExplicitCatalog,
          code: p.code,
          category: p.category,
          unit: p.unit,
          imageUrl: p.imageUrl,
          minTemperature: p.minTemperature,
          maxTemperature: p.maxTemperature,
          defaultPackaging: p.defaultPackaging,
          defaultConclusion: p.defaultConclusion,
          gost: p.gost,
          type: p.type || 'RAW_MATERIAL',
          isActive: p.isActive,
          tier: getProductTier(p.id),
          totalArrivalKg: totalKg,
          totalArrivalTonnes: totalTonnes,
          deliveriesCount,
          lastArrivalDate,
          canonicalId,
          ...(stock ? { stockQuantity: stock.quantity, stockSource: stock.source, stockAsOf: stock.asOf, stockEstimate: stock.estimate } : {}),
        }
      })
      .sort((a, b) => b.totalArrivalKg - a.totalArrivalKg)

    if (includeAudit) {
      return NextResponse.json({
        products: enriched,
        translationAudit: auditProductTranslations(existingProducts, catalogMap),
      })
    }

    return NextResponse.json(enriched)
  } catch (error) {
    console.error('Failed to fetch products:', error)
    return NextResponse.json({ error: 'Failed to fetch products' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const [existingProducts, catalogMap] = await Promise.all([
      prisma.product.findMany({ where: { isActive: true }, select: { id: true, name: true, type: true } }),
      loadProductTranslationCatalog(),
    ])
    const enrichedExisting = existingProducts.map((p) => ({
      ...p,
      nameUz: catalogMap[p.id]?.nameUz,
      nameRu: catalogMap[p.id]?.nameRu || p.name,
      nameEn: catalogMap[p.id]?.nameEn,
    }))

    const validation = normalizeTranslationInput(
      {
        nameUz: body.nameUz,
        nameRu: body.nameRu ?? body.name,
        nameEn: body.nameEn,
      },
      enrichedExisting,
      { productType: body.type || 'RAW_MATERIAL' }
    )
    if (!validation.valid || !validation.normalized) {
      return NextResponse.json({ error: validation.error || "Uch tildagi mahsulot nomi to'ldirilishi shart" }, { status: 400 })
    }

    const { nameUz, nameRu, nameEn } = validation.normalized

    const product = await prisma.product.create({
      data: {
        name: nameRu,
        code: body.code ? body.code.trim() : null,
        category: body.category ? body.category.trim() : null,
        unit: body.unit || 'kg',
        imageUrl: body.imageUrl || null,
        defaultTemperature: body.defaultTemperature || null,
        minTemperature: body.minTemperature ? parseFloat(body.minTemperature) : null,
        maxTemperature: body.maxTemperature ? parseFloat(body.maxTemperature) : null,
        defaultPackaging: body.defaultPackaging || null,
        defaultConclusion: body.defaultConclusion || 'Muvofiq',
        storageCondition: body.storageCondition || null,
        shelfLife: body.shelfLife || null,
        gost: body.gost || null,
        description: body.description || null,
        type: body.type || 'RAW_MATERIAL',
        isActive: true,
      },
    })

    await saveProductTranslationEntry({
      productId: product.id,
      nameUz,
      nameRu,
      nameEn,
      updatedAt: new Date().toISOString(),
    })

    // If initial stock is entered from the product modal, create warehouse batch
    if (body.initialStock && parseFloat(body.initialStock) > 0) {
      const warehouse = await prisma.warehouse.findFirst()
      const warehouseId = warehouse?.id || 1
      const numStock = parseFloat(body.initialStock)

      let batchNum = body.initialBatchNumber?.trim()
      if (!batchNum) {
        const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '')
        const rand = Math.floor(1000 + Math.random() * 9000)
        batchNum = `B-${datePart}-${rand}`
      }

      await prisma.inventoryBatch.create({
        data: {
          productId: product.id,
          batchNumber: batchNum,
          warehouseId,
          quantity: numStock,
          qcStatus: 'APPROVED',
          arrivalPhotoUrl: body.imageUrl || null,
          expirationDate: body.initialExpirationDate ? new Date(body.initialExpirationDate) : null,
          transactions: {
            create: {
              transactionType: 'IN',
              quantity: numStock,
              referenceDocId: "Mahsulot yaratishda boshlang'ich qoldiq",
            },
          },
        },
      })
    }

    return NextResponse.json({ ...product, nameUz, nameRu, nameEn }, { status: 201 })
  } catch (error) {
    console.error('Error creating product:', error)
    return NextResponse.json({ error: 'Failed to create product' }, { status: 500 })
  }
}
