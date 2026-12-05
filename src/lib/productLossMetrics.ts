/**
 * Loss / yield figures of one product, computed from the same numbers the director sees in its row
 * (consumption and finished output from the inventory report, defects and logged waste from the
 * wastage journal). An unknown input gives an unknown result: a product whose finished output was
 * not recorded has no yield and no loss percentage, instead of "100% loss" or a yield above 100%.
 */
export interface ProductLossInput {
  consumedKg: number | null
  outputKg: number | null
  availableRawKg: number | null
  /** Natural technological waste written down in wastage acts (kg). */
  loggedTechWasteKg: number
  /** All recorded real defects of the product (kg). */
  actualDefectKg: number
  /** Real defects found during processing (kg); part of actualDefectKg. */
  processingDefectKg: number
  standardLossPercent: number | null
  criticalThreshold: number | null
}

export type LossStatus = 'NORMAL' | 'WARNING' | 'CRITICAL' | 'NO_DATA'

export interface ProductLossMetrics {
  techWasteKg: number | null
  productionYieldPercent: number | null
  stockRelativeOutputPercent: number | null
  actualLossPercent: number | null
  actualDefectPercent: number | null
  variancePercent: number | null
  lossStatus: LossStatus
  /** Output recorded above consumption: the output or the consumption figure is wrong. */
  outputExceedsConsumption: boolean
}

const pct = (part: number, base: number) => Number(((part / base) * 100).toFixed(2))

export function computeProductLossMetrics(input: ProductLossInput): ProductLossMetrics {
  const { consumedKg, outputKg, availableRawKg, loggedTechWasteKg, actualDefectKg, processingDefectKg } = input
  const consumptionKnown = consumedKg !== null && consumedKg > 0
  const outputExceedsConsumption = consumptionKnown && outputKg !== null && outputKg > consumedKg + 0.05

  // Waste is either written down, or derived as consumed − output − processing defects; it can be
  // derived only when both sides are known and consistent.
  let techWasteKg: number | null
  if (loggedTechWasteKg > 0) techWasteKg = Number(loggedTechWasteKg.toFixed(1))
  else if (consumptionKnown && outputKg !== null && !outputExceedsConsumption)
    techWasteKg = Number(Math.max(0, consumedKg - outputKg - processingDefectKg).toFixed(1))
  else techWasteKg = null

  const productionYieldPercent = consumptionKnown && outputKg !== null && !outputExceedsConsumption ? pct(outputKg, consumedKg) : null
  const stockRelativeOutputPercent =
    availableRawKg !== null && availableRawKg > 0 && outputKg !== null && outputKg <= availableRawKg ? pct(outputKg, availableRawKg) : null
  const actualDefectPercent = consumptionKnown ? pct(actualDefectKg, consumedKg) : null
  const actualLossPercent = consumptionKnown && techWasteKg !== null ? pct(actualDefectKg + techWasteKg, consumedKg) : null

  let variancePercent: number | null = null
  let lossStatus: LossStatus = 'NO_DATA'
  if (actualLossPercent !== null && input.standardLossPercent !== null && input.criticalThreshold !== null) {
    variancePercent = Number((actualLossPercent - input.standardLossPercent).toFixed(2))
    lossStatus = variancePercent > input.criticalThreshold ? 'CRITICAL' : variancePercent > 0 ? 'WARNING' : 'NORMAL'
  }

  return {
    techWasteKg,
    productionYieldPercent,
    stockRelativeOutputPercent,
    actualLossPercent,
    actualDefectPercent,
    variancePercent,
    lossStatus,
    outputExceedsConsumption,
  }
}
