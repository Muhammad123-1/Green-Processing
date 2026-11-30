/**
 * ERP Inventory — Phase 3: Deterministic FIFO Ledger Engine
 * 
 * Replaces destructive batch overwriting (fifoSync.ts) with pure, verifiable,
 * append-only FIFO allocations based on immutable ledger movements.
 */

import {
  LedgerEntry,
  FifoReceiptLot,
  FifoAllocation
} from './types'

export interface FifoValuationResult {
  productId: number
  canonicalProductId: string
  totalRemainingQuantity: number
  totalInventoryValue: number | null
  weightedAverageUnitCost: number | null
  hasUnverifiedCosts: boolean
  remainingLotsCount: number
  activeLots: FifoReceiptLot[]
  allocations: FifoAllocation[]
  diagnostics: string[]
}

function round2(num: number): number {
  return Math.round(num * 100) / 100
}

function round4(num: number): number {
  return Math.round(num * 10000) / 10000
}

/**
 * Runs a deterministic FIFO allocation over a chronological stream of ledger entries
 */
export function calculateFifoForProduct(
  entries: LedgerEntry[],
  canonicalProductId: string
): FifoValuationResult {
  // Sort deterministically: effectiveDate ASC, sequenceNumber ASC, createdAt ASC, id ASC
  const sortedEntries = [...entries].sort((a, b) => {
    if (a.effectiveDate !== b.effectiveDate) {
      return a.effectiveDate.localeCompare(b.effectiveDate)
    }
    if (a.sequenceNumber !== b.sequenceNumber) {
      return a.sequenceNumber - b.sequenceNumber
    }
    if (a.createdAt !== b.createdAt) {
      return a.createdAt.localeCompare(b.createdAt)
    }
    return a.id.localeCompare(b.id)
  })

  const receiptLots: FifoReceiptLot[] = []
  const allocations: FifoAllocation[] = []
  const diagnostics: string[] = []

  let allocationIdCounter = 1

  for (const entry of sortedEntries) {
    if (entry.status !== 'POSTED') {
      continue // Only POSTED entries participate in verified inventory & FIFO
    }

    // RECEIPT or OPENING BALANCE
    if (entry.movementType === 'PURCHASE_RECEIPT' || entry.movementType === 'OPENING_BALANCE' || entry.movementType === 'WAREHOUSE_TRANSFER_IN' || entry.movementType === 'CUSTOMER_RETURN') {
      const lot: FifoReceiptLot = {
        receiptEntryId: entry.id,
        effectiveDate: entry.effectiveDate,
        sequenceNumber: entry.sequenceNumber,
        productId: entry.productId,
        canonicalProductId: entry.canonicalProductId,
        batchId: entry.batchId,
        batchNumber: entry.batchNumber,
        initialQuantity: round2(entry.quantity),
        remainingQuantity: round2(entry.quantity),
        verifiedUnitCost: entry.unitCost,
        totalAllocatedValue: 0,
        supplierName: null,
        sourceDocId: entry.sourceDocId
      }
      receiptLots.push(lot)
    }

    // ISSUE (Production, Kitchen, Return to Supplier, Defect, Transfer Out)
    else if (entry.movementType === 'PRODUCTION_ISSUE' || entry.movementType === 'KITCHEN_ISSUE' || entry.movementType === 'SUPPLIER_RETURN' || entry.movementType === 'DEFECT_WRITE_OFF' || entry.movementType === 'WASTAGE' || entry.movementType === 'WAREHOUSE_TRANSFER_OUT') {
      let neededQuantity = round2(Math.abs(entry.quantity))

      // Iterate through unexhausted receipt lots in strict FIFO order
      for (const lot of receiptLots) {
        if (neededQuantity <= 0.0001) break
        if (lot.remainingQuantity <= 0.0001) continue

        const allocatedQty = round2(Math.min(lot.remainingQuantity, neededQuantity))
        lot.remainingQuantity = round2(lot.remainingQuantity - allocatedQty)
        neededQuantity = round2(neededQuantity - allocatedQty)

        const allocatedVal = lot.verifiedUnitCost !== null
          ? round2(allocatedQty * lot.verifiedUnitCost)
          : null

        if (allocatedVal !== null) {
          lot.totalAllocatedValue = round2(lot.totalAllocatedValue + allocatedVal)
        }

        allocations.push({
          id: `FIFO-ALLOC-${allocationIdCounter++}`,
          issueEntryId: entry.id,
          receiptEntryId: lot.receiptEntryId,
          productId: entry.productId,
          canonicalProductId: entry.canonicalProductId,
          batchId: lot.batchId,
          batchNumber: lot.batchNumber,
          allocatedQuantity: allocatedQty,
          verifiedUnitCost: lot.verifiedUnitCost,
          allocatedValue: allocatedVal,
          allocationDate: entry.effectiveDate,
          createdAt: entry.createdAt
        })
      }

      // If an issue exceeded available stock, document negative inventory condition
      if (neededQuantity > 0.0001) {
        diagnostics.push(
          `Sana ${entry.effectiveDate}: Chiqim miqdori (${entry.quantity} ${entry.unit}) mavjud FIFO partiyalaridan ${neededQuantity} ga ortiq bo'ldi. Manfiy qoldiq hosil bo'ldi.`
        )
      }
    }
  }

  // Active lots with remaining positive quantity
  const activeLots = receiptLots.filter(l => l.remainingQuantity > 0.0001)
  const totalRemainingQuantity = round2(activeLots.reduce((sum, l) => sum + l.remainingQuantity, 0))

  let hasUnverifiedCosts = false
  let totalInventoryValue: number | null = 0

  for (const lot of activeLots) {
    if (lot.verifiedUnitCost === null) {
      hasUnverifiedCosts = true
      totalInventoryValue = null
      diagnostics.push(
        `Partiya ${lot.batchNumber || lot.receiptEntryId} (${lot.effectiveDate}) da tasdiqlangan tannarx yo'q. Ombor umumiy qiymati noaniq deb belgilandi.`
      )
      break
    } else {
      totalInventoryValue = round2((totalInventoryValue || 0) + (lot.remainingQuantity * lot.verifiedUnitCost))
    }
  }

  const weightedAverageUnitCost = (totalInventoryValue !== null && totalRemainingQuantity > 0)
    ? round4(totalInventoryValue / totalRemainingQuantity)
    : null

  return {
    productId: entries[0]?.productId || 0,
    canonicalProductId,
    totalRemainingQuantity,
    totalInventoryValue,
    weightedAverageUnitCost,
    hasUnverifiedCosts,
    remainingLotsCount: activeLots.length,
    activeLots,
    allocations,
    diagnostics
  }
}
