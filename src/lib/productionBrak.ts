/**
 * Production shift: brak (defect) calculation and recipe validation.
 *
 * Workflow of one production order:
 *   1. start  — planned output + raw material issued to the line (recipe suggests the amount);
 *   2. finish — the real output (and the raw actually used, if it differs) is entered;
 *   3. brak is calculated from those two measured numbers and stored on the order.
 *
 * Terms (kg):
 *   totalLoss   = raw used − real output                 (everything that did not become product)
 *   normOutput  = raw used × recipe yield                 (what the recipe says should come out)
 *   naturalLoss = raw used − normOutput                   (peel, cores, washing: expected by the recipe)
 *   brak        = normOutput − real output (if > 0)       (loss above the norm = real defect)
 * Without a recipe the natural part cannot be separated, so brak = totalLoss and `normKnown` is false.
 * Any unknown input gives null, never a made-up 0.
 */

import { isKgUnit } from './units'

const round1 = (n: number) => Math.round(n * 10) / 10

export interface RecipeLike {
  baseYieldQty: number
  ingredients: Array<{ requiredQty: number; inputProduct?: { unit?: string | null } | null }>
  outputProduct?: { unit?: string | null } | null
}

/**
 * kg of finished product per 1 kg of raw material, from the recipe.
 * null when the recipe mixes units (pcs, litres) and so has no kg yield.
 */
export function recipeYieldRatio(recipe: RecipeLike | null | undefined): number | null {
  if (!recipe || !(recipe.baseYieldQty > 0) || !recipe.ingredients?.length) return null
  if (recipe.outputProduct && !isKgUnit(recipe.outputProduct.unit || 'kg')) return null
  let rawKg = 0
  for (const ing of recipe.ingredients) {
    if (!(ing.requiredQty > 0)) return null
    if (ing.inputProduct && !isKgUnit(ing.inputProduct.unit || 'kg')) return null
    rawKg += ing.requiredQty
  }
  return rawKg > 0 ? recipe.baseYieldQty / rawKg : null
}

/** Raw material the recipe needs for a planned output (kg), or null without a usable recipe. */
export function recipeRawForOutput(recipe: RecipeLike | null | undefined, plannedOutputKg: number): number | null {
  const ratio = recipeYieldRatio(recipe)
  return ratio && plannedOutputKg > 0 ? round1(plannedOutputKg / ratio) : null
}

export interface BrakResult {
  totalLossKg: number | null
  normOutputKg: number | null
  naturalLossKg: number | null
  brakKg: number | null
  /** brak as a share of raw used */
  brakPercent: number | null
  /** real yield: output / raw */
  yieldPercent: number | null
  /** real output − plan (negative = under plan) */
  planGapKg: number | null
  normKnown: boolean
}

export function computeOrderBrak(params: {
  unit: string | null | undefined
  rawUsedKg: number | null | undefined
  actualOutputKg: number | null | undefined
  plannedOutputKg?: number | null
  recipeYield?: number | null
}): BrakResult {
  const actual = params.actualOutputKg != null && params.actualOutputKg > 0 ? params.actualOutputKg : null
  const planGapKg = actual != null && params.plannedOutputKg != null && params.plannedOutputKg > 0 ? round1(actual - params.plannedOutputKg) : null
  const empty: BrakResult = {
    totalLossKg: null,
    normOutputKg: null,
    naturalLossKg: null,
    brakKg: null,
    brakPercent: null,
    yieldPercent: null,
    planGapKg,
    normKnown: false,
  }
  // pieces / litres cannot be compared with kg of raw material
  if (!isKgUnit(params.unit || 'kg')) return empty
  const raw = params.rawUsedKg != null && params.rawUsedKg > 0 ? params.rawUsedKg : null
  if (raw == null || actual == null) return empty

  const totalLossKg = round1(Math.max(0, raw - actual))
  const yieldPercent = round1((actual / raw) * 100)
  const ratio = params.recipeYield != null && params.recipeYield > 0 && params.recipeYield <= 1 ? params.recipeYield : null
  if (ratio == null) {
    return {
      ...empty,
      totalLossKg,
      brakKg: totalLossKg,
      brakPercent: round1((totalLossKg / raw) * 100),
      yieldPercent,
    }
  }
  const normOutputKg = round1(raw * ratio)
  const naturalLossKg = round1(raw - normOutputKg)
  const brakKg = round1(Math.max(0, normOutputKg - actual))
  return {
    totalLossKg,
    normOutputKg,
    naturalLossKg,
    brakKg,
    brakPercent: round1((brakKg / raw) * 100),
    yieldPercent,
    planGapKg,
    normKnown: true,
  }
}

/** PRD-YYYYMMDD-NNN, NNN continuing from the largest number of that day. */
export function nextDailyOrderNumber(existing: Array<{ orderNumber?: string | null }>, dateYmd: string): string {
  const prefix = `PRD-${dateYmd.replace(/-/g, '')}-`
  let max = 0
  for (const o of existing) {
    const n = o.orderNumber?.startsWith(prefix) ? Number(o.orderNumber.slice(prefix.length)) : NaN
    if (Number.isInteger(n) && n > max) max = n
  }
  return `${prefix}${String(max + 1).padStart(3, '0')}`
}

// ------------------------------------------------------------------ recipes

export interface RecipeInput {
  outputProductId: number
  baseYieldQty: number
  ingredients: Array<{ inputProductId: number; requiredQty: number }>
}

export function parseRecipeInput(body: any): { ok: true; value: RecipeInput } | { ok: false; error: string } {
  const outputProductId = Number(body?.outputProductId)
  if (!Number.isInteger(outputProductId) || outputProductId <= 0) return { ok: false, error: 'Tayyor mahsulotni tanlang' }
  const baseYieldQty = Number(body?.baseYieldQty)
  if (!Number.isFinite(baseYieldQty) || baseYieldQty <= 0) return { ok: false, error: "Chiqish miqdori 0 dan katta bo'lishi kerak" }
  const list = Array.isArray(body?.ingredients) ? body.ingredients : []
  if (!list.length) return { ok: false, error: "Kamida bitta xomashyo qo'shing" }
  const seen = new Set<number>()
  const ingredients: RecipeInput['ingredients'] = []
  for (const [i, ing] of list.entries()) {
    const inputProductId = Number(ing?.inputProductId)
    const requiredQty = Number(ing?.requiredQty)
    if (!Number.isInteger(inputProductId) || inputProductId <= 0) return { ok: false, error: `${i + 1}-qator: xomashyoni tanlang` }
    if (!Number.isFinite(requiredQty) || requiredQty <= 0) return { ok: false, error: `${i + 1}-qator: miqdor 0 dan katta bo'lishi kerak` }
    if (inputProductId === outputProductId) return { ok: false, error: `${i + 1}-qator: tayyor mahsulot o'zining xomashyosi bo'la olmaydi` }
    if (seen.has(inputProductId)) return { ok: false, error: `${i + 1}-qator: bu xomashyo ikki marta yozilgan` }
    seen.add(inputProductId)
    ingredients.push({ inputProductId, requiredQty })
  }
  return { ok: true, value: { outputProductId, baseYieldQty, ingredients } }
}
