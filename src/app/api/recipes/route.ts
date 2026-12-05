import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import { parseRecipeInput, recipeYieldRatio } from '@/lib/productionBrak'

/** Who may write recipes (the technologist and production management). */
const RECIPE_WRITE_ROLES = new Set(['ADMIN', 'TECHNOLOGY', 'PRODUCTION_MANAGER', 'PRODUCTION'])

const include = {
  outputProduct: true,
  ingredients: { include: { inputProduct: true } },
} as const

export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    // ?all=1 also returns replaced (old) versions
    const all = new URL(request.url).searchParams.get('all') === '1'
    const recipes = await prisma.recipe.findMany({
      where: all ? {} : { isApproved: true },
      include,
      orderBy: [{ createdAt: 'desc' }],
    })
    return NextResponse.json(
      recipes.map((r) => {
        const ratio = recipeYieldRatio(r)
        return { ...r, yieldPercent: ratio != null ? Math.round(ratio * 1000) / 10 : null }
      })
    )
  } catch (error) {
    return serverErrorResponse(error, 'Error fetching recipes', 'Retseptlarni yuklashda xatolik')
  }
}

/**
 * Saves a recipe. If the product already has one, this becomes the next version and the old one
 * is kept (for orders made with it) but no longer used.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!RECIPE_WRITE_ROLES.has(String(session.role || '').toUpperCase())) {
      return NextResponse.json({ error: 'Retsept kiritishga ruxsat yo‘q' }, { status: 403 })
    }

    const parsed = parseRecipeInput(await request.json().catch(() => null))
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
    const input = parsed.value

    const ids = [input.outputProductId, ...input.ingredients.map((i) => i.inputProductId)]
    const products = await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, unit: true } })
    if (products.length !== new Set(ids).size) {
      return NextResponse.json({ error: 'Tanlangan mahsulotlardan biri topilmadi' }, { status: 400 })
    }
    const unitOf = new Map(products.map((p) => [p.id, p.unit]))
    const ratio = recipeYieldRatio({
      baseYieldQty: input.baseYieldQty,
      outputProduct: { unit: unitOf.get(input.outputProductId) },
      ingredients: input.ingredients.map((i) => ({ requiredQty: i.requiredQty, inputProduct: { unit: unitOf.get(i.inputProductId) } })),
    })
    if (ratio != null && ratio > 1) {
      return NextResponse.json({ error: "Tayyor mahsulot xomashyodan ko'p chiqishi mumkin emas (chiqish normasi 100% dan oshmaydi)" }, { status: 400 })
    }

    const recipe = await prisma.$transaction(async (tx) => {
      const last = await tx.recipe.findFirst({
        where: { outputProductId: input.outputProductId },
        orderBy: [{ version: 'desc' }],
        select: { version: true },
      })
      await tx.recipe.updateMany({ where: { outputProductId: input.outputProductId, isApproved: true }, data: { isApproved: false } })
      return tx.recipe.create({
        data: {
          outputProductId: input.outputProductId,
          baseYieldQty: input.baseYieldQty,
          version: (last?.version ?? 0) + 1,
          technologistId: session.id,
          isApproved: true,
          ingredients: { create: input.ingredients },
        },
        include,
      })
    })

    const savedRatio = recipeYieldRatio(recipe)
    await prisma.log.create({
      data: {
        userId: session.id,
        action: 'CREATE_RECIPE',
        entity: 'Recipe',
        entityId: recipe.id,
        details: `Retsept saqlandi: ${recipe.outputProduct.name}, versiya ${recipe.version}${savedRatio != null ? `, chiqish normasi ${Math.round(savedRatio * 1000) / 10}%` : ''}`,
      },
    })

    return NextResponse.json({ ...recipe, yieldPercent: savedRatio != null ? Math.round(savedRatio * 1000) / 10 : null }, { status: 201 })
  } catch (error) {
    return serverErrorResponse(error, 'Error creating recipe', 'Retseptni saqlashda xatolik')
  }
}
