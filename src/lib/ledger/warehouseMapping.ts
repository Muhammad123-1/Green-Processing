/**
 * ERP Inventory — Phase 3: Warehouse Identity Resolution Engine
 * 
 * Accurately models physical storage locations, identifies schema linkage gaps,
 * and manages inter-warehouse transfer dual-leg integrity.
 */

import { WarehouseMappingDefinition, MappingStatus } from './types'

export const KNOWN_WAREHOUSES: Record<number, WarehouseMappingDefinition> = {
  1: {
    id: 1,
    name: 'Asosiy Xomashyo Ombori №1',
    type: 'RAW_COLD',
    mappingStatus: 'VERIFIED',
    assignedProducts: ['aysberg', 'tomato', 'cabbage', 'onion', 'carrot', 'cucumber', 'lemon', 'celery', 'rukkola', 'lolloRosso', 'spinach', 'mint', 'saladMix'],
    evidence: 'Asosiy xomashyo sovutkichli ombori (+1.5°C — +8°C). A-1 va A-2 zonalari mavjud.',
    notes: 'Barcha yangi xomashyo kirimlari dastlab ushbu omborga qabul qilinadi.'
  },
  2: {
    id: 2,
    name: 'IQF Shok-Muzlatkich Kameralari (-18°C)',
    type: 'FINISHED_AMBIENT',
    mappingStatus: 'VERIFIED',
    assignedProducts: ['frozen_goods', 'finished_packages'],
    evidence: 'Muzlatilgan va tayyor mahsulotlar kamerasi. B-1 zonasi mavjud.',
    notes: 'Sexda qayta ishlangan va shok muzlatilgan tayyor mahsulotlar saqlanadi.'
  }
}

export interface WarehouseResolutionResult {
  warehouseId: number | null
  status: MappingStatus
  reason: string
  zoneId: number | null
}

/**
 * Resolves warehouse for historical and transactional movements
 */
export function resolveWarehouseForMovement(params: {
  sourceModel: string
  sourceId: number
  canonicalProductId: string | null
  explicitWarehouseId?: number | null
  temperature?: number | null
}): WarehouseResolutionResult {
  // If explicitly specified and matches known DB warehouse
  if (params.explicitWarehouseId && KNOWN_WAREHOUSES[params.explicitWarehouseId]) {
    return {
      warehouseId: params.explicitWarehouseId,
      status: 'VERIFIED',
      reason: `Hujjatda to\'g\'ridan-to\'g\'ri warehouseId=${params.explicitWarehouseId} ko\'rsatilgan`,
      zoneId: null
    }
  }

  // Schema limitation check: ShopArrival and ShopExpense have NO foreign key to Warehouse
  if (params.sourceModel === 'ShopArrival' || params.sourceModel === 'ShopExpense' || params.sourceModel === 'IncomingRawMaterialAct') {
    if (!params.canonicalProductId) {
      return {
        warehouseId: null,
        status: 'MISSING',
        reason: 'Mahsulot aniqlanmaganligi sababli omborni aniqlab bo\'lmaydi',
        zoneId: null
      }
    }

    // Historical raw materials were physically received into Central Raw Warehouse 1
    // but schema lacked the FK. We categorize this as AMBIGUOUS (historically unlinked)
    // rather than guessing with 100% certainty.
    return {
      warehouseId: 1,
      status: 'AMBIGUOUS',
      reason: 'Schema limitation: Hujjatda warehouseId ustuni yo\'q. Mahsulot xomashyo bo\'lgani uchun Xomashyo Ombori №1 ga taxminiy yo\'naltiriladi.',
      zoneId: params.canonicalProductId === 'tomato' || params.canonicalProductId === 'cabbage' ? 2 : 1
    }
  }

  return {
    warehouseId: null,
    status: 'MISSING',
    reason: 'Ombor ma\'lumoti noma\'lum',
    zoneId: null
  }
}

/**
 * Validates dual-leg inter-warehouse transfer transactions
 */
export function validateTransferPair(
  outboundLeg: { warehouseId: number; quantity: number },
  inboundLeg: { warehouseId: number; quantity: number }
): { valid: boolean; discrepancy: number; reason?: string } {
  if (outboundLeg.warehouseId === inboundLeg.warehouseId) {
    return {
      valid: false,
      discrepancy: 0,
      reason: 'Chiqim va kirim ombori bir xil bo\'lishi mumkin emas'
    }
  }

  const discrepancy = Number((inboundLeg.quantity - outboundLeg.quantity).toFixed(2))
  if (Math.abs(discrepancy) > 0.001) {
    return {
      valid: false,
      discrepancy,
      reason: `Transferda miqdor tafovuti aniqlandi: jo'natilgan ${outboundLeg.quantity}, qabul qilingan ${inboundLeg.quantity}`
    }
  }

  return { valid: true, discrepancy: 0 }
}
