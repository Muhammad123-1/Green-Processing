import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { normalizeTranslationInput, resolveAllProductNames } from '@/lib/productI18n'
import { loadProductTranslationCatalog, saveProductTranslationEntry } from '@/lib/productTranslationsStore'
import { getSession } from '@/app/actions/auth'
import { softDeleteProduct } from '@/lib/productTier'

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { id } = await params
    const numId = parseInt(id, 10)
    const [product, catalogMap] = await Promise.all([
      prisma.product.findUnique({ where: { id: numId } }),
      loadProductTranslationCatalog(),
    ])
    if (!product) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const names = resolveAllProductNames({ productId: product.id, rawName: product.name, catalogMap })
    return NextResponse.json({ ...product, nameUz: names.uz, nameRu: names.ru, nameEn: names.en })
  } catch {
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}

/** A product's parameters are set once, when it is added: afterwards only the administrator changes or deletes it. */
async function refuseNonAdmin() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (String(session.role || '').toUpperCase() !== 'ADMIN') {
    return NextResponse.json({ error: "Mahsulotni faqat administrator o'zgartiradi yoki o'chiradi" }, { status: 403 })
  }
  return null
}

export async function PUT(request: NextRequest, { params }: Params) {
  try {
    const refused = await refuseNonAdmin()
    if (refused) return refused
    const { id } = await params
    const numId = parseInt(id, 10)
    const body = await request.json()

    const [existingProduct, allProducts, catalogMap] = await Promise.all([
      prisma.product.findUnique({ where: { id: numId } }),
      prisma.product.findMany({ where: { isActive: true }, select: { id: true, name: true, type: true } }),
      loadProductTranslationCatalog(),
    ])
    if (!existingProduct) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const currentNames = resolveAllProductNames({
      productId: existingProduct.id,
      rawName: existingProduct.name,
      catalogMap,
    })

    const hasTranslationPayload =
      body.nameUz !== undefined || body.nameRu !== undefined || body.nameEn !== undefined

    let nextName = body.name || existingProduct.name
    let savedTranslations = {
      nameUz: currentNames.uz,
      nameRu: currentNames.ru,
      nameEn: currentNames.en,
    }

    if (hasTranslationPayload) {
      const enrichedExisting = allProducts.map((p) => ({
        ...p,
        nameUz: catalogMap[p.id]?.nameUz,
        nameRu: catalogMap[p.id]?.nameRu || p.name,
        nameEn: catalogMap[p.id]?.nameEn,
      }))
      const validation = normalizeTranslationInput(
        {
          nameUz: body.nameUz ?? currentNames.uz,
          nameRu: body.nameRu ?? body.name ?? currentNames.ru,
          nameEn: body.nameEn ?? currentNames.en,
        },
        enrichedExisting,
        { excludeProductId: numId, productType: body.type || existingProduct.type }
      )
      if (!validation.valid || !validation.normalized) {
        return NextResponse.json({ error: validation.error || 'Tarjimalar xato' }, { status: 400 })
      }
      savedTranslations = validation.normalized
      nextName = validation.normalized.nameRu
    }

    const product = await prisma.product.update({
      where: { id: numId },
      data: {
        name: nextName,
        code: body.code || null,
        category: body.category || null,
        unit: body.unit || 'kg',
        imageUrl: body.imageUrl !== undefined ? body.imageUrl : undefined,
        defaultTemperature: body.defaultTemperature || null,
        minTemperature: body.minTemperature ? parseFloat(body.minTemperature) : null,
        maxTemperature: body.maxTemperature ? parseFloat(body.maxTemperature) : null,
        defaultPackaging: body.defaultPackaging || null,
        defaultConclusion: body.defaultConclusion || null,
        storageCondition: body.storageCondition || null,
        shelfLife: body.shelfLife || null,
        gost: body.gost || null,
        description: body.description || null,
        ...(body.type && { type: body.type }),
      },
    })

    if (hasTranslationPayload) {
      await saveProductTranslationEntry({
        productId: product.id,
        nameUz: savedTranslations.nameUz,
        nameRu: savedTranslations.nameRu,
        nameEn: savedTranslations.nameEn,
        updatedAt: new Date().toISOString(),
      })
    }

    return NextResponse.json({ ...product, ...savedTranslations })
  } catch {
    return NextResponse.json({ error: 'Failed to update' }, { status: 500 })
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const refused = await refuseNonAdmin()
    if (refused) return refused
    const session = (await getSession())!
    const { id } = await params
    const productId = Number(id)
    if (!Number.isInteger(productId) || productId <= 0) {
      return NextResponse.json({ error: 'Noto\'g\'ri ID' }, { status: 400 })
    }
    const exists = await prisma.product.findUnique({ where: { id: productId }, select: { id: true } })
    if (!exists) return NextResponse.json({ error: 'Mahsulot topilmadi' }, { status: 404 })
    await softDeleteProduct(productId, session.name || String(session.id), typeof session.id === 'number' ? session.id : null)
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Failed to delete' }, { status: 500 })
  }
}
