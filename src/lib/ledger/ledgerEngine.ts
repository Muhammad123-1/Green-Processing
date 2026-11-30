/**
 * ERP Inventory — Phase 3: Unified Inventory Ledger Core Engine
 * 
 * Implements append-only, idempotent, auditable, and immutable ledger operations.
 */

import {
  LedgerEntry,
  MovementType,
  TransactionStatus,
  MOVEMENT_DEFINITIONS
} from './types'

export interface CreateLedgerEntryInput {
  productId: number
  canonicalProductId: string
  productName: string
  warehouseId: number
  warehouseName: string
  batchId?: number | null
  batchNumber?: string | null
  movementType: MovementType
  quantity: number
  unit: string
  unitCost?: number | null
  sourceDocType: string
  sourceDocId: string
  sourceLineId?: string | null
  actNumber?: string | null
  effectiveDate: string
  userId: string
  userName: string
  idempotencyKey: string
  notes?: string | null
}

export interface PostingResult {
  success: boolean
  entry?: LedgerEntry
  error?: string
  errorCode?: 'DUPLICATE_IDEMPOTENCY' | 'INVALID_QUANTITY' | 'UNAPPROVED_STATUS' | 'CONCURRENCY_CONFLICT'
}

export class UnifiedLedgerStore {
  private entries: Map<string, LedgerEntry> = new Map()
  private idempotencyIndex: Map<string, string> = new Map()
  private sourceDocIndex: Map<string, string> = new Map()
  private sequenceCounter = 1

  /**
   * Generates a compound source doc key to prevent accidental duplicate postings.
   * Discriminates by sourceLineId or movementType to avoid blocking legitimate multi-line movements.
   */
  private getSourceDocKey(
    sourceDocType: string,
    sourceDocId: string,
    canonicalProductId: string,
    sourceLineId?: string | null,
    movementType?: MovementType
  ): string {
    const lineDiscriminator = sourceLineId || movementType || 'GENERAL'
    return `${sourceDocType}:${sourceDocId}:${lineDiscriminator}:${canonicalProductId}`
  }

  /**
   * Checks if an entry from the specified source document and canonical product already exists
   */
  public hasSourceEntry(
    sourceDocType: string,
    sourceDocId: string,
    canonicalProductId: string,
    sourceLineId?: string | null,
    movementType?: MovementType
  ): boolean {
    const key = this.getSourceDocKey(sourceDocType, sourceDocId, canonicalProductId, sourceLineId, movementType)
    return this.sourceDocIndex.has(key)
  }

  /**
   * Posts an immutable entry to the ledger with idempotency checks
   */
  public postEntry(input: CreateLedgerEntryInput): PostingResult {
    // 1. Idempotency check: prevent duplicate submissions
    if (this.idempotencyIndex.has(input.idempotencyKey)) {
      const existingId = this.idempotencyIndex.get(input.idempotencyKey)!
      const existingEntry = this.entries.get(existingId)!
      return {
        success: false,
        entry: existingEntry,
        error: `Bu harakat avval kiritilgan (Idempotency Key: ${input.idempotencyKey})`,
        errorCode: 'DUPLICATE_IDEMPOTENCY'
      }
    }

    // 2. Compound source document uniqueness check (excluding REVERSAL)
    const sourceKey = this.getSourceDocKey(
      input.sourceDocType,
      input.sourceDocId,
      input.canonicalProductId,
      input.sourceLineId,
      input.movementType
    )
    if (input.movementType !== 'REVERSAL' && this.sourceDocIndex.has(sourceKey)) {
      const existingId = this.sourceDocIndex.get(sourceKey)!
      const existingEntry = this.entries.get(existingId)!
      return {
        success: false,
        entry: existingEntry,
        error: `Ushbu manba hujjati qatori allaqachon posted qilingan (${sourceKey})`,
        errorCode: 'CONCURRENCY_CONFLICT'
      }
    }

    // 2. Validate quantity
    if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
      return {
        success: false,
        error: `Miqdor musbat son bo'lishi shart: ${input.quantity}`,
        errorCode: 'INVALID_QUANTITY'
      }
    }

    const def = MOVEMENT_DEFINITIONS[input.movementType]
    const signedQuantity = def.direction === -1 ? -Math.abs(input.quantity) : Math.abs(input.quantity)
    const totalValue = input.unitCost !== null && input.unitCost !== undefined
      ? Number((input.quantity * input.unitCost).toFixed(2))
      : null

    const entryId = `LEDGER-${input.effectiveDate.replace(/[^0-9]/g, '')}-${String(this.sequenceCounter).padStart(6, '0')}`
    const nowIso = new Date().toISOString()

    const entry: LedgerEntry = {
      id: entryId,
      sequenceNumber: this.sequenceCounter++,
      productId: input.productId,
      canonicalProductId: input.canonicalProductId,
      productName: input.productName,
      warehouseId: input.warehouseId,
      warehouseName: input.warehouseName,
      batchId: input.batchId ?? null,
      batchNumber: input.batchNumber ?? null,
      movementType: input.movementType,
      quantity: signedQuantity,
      unit: input.unit,
      unitCost: input.unitCost ?? null,
      totalValue,
      sourceDocType: input.sourceDocType,
      sourceDocId: input.sourceDocId,
      sourceLineId: input.sourceLineId ?? null,
      actNumber: input.actNumber ?? null,
      effectiveDate: input.effectiveDate,
      createdAt: nowIso,
      status: 'POSTED',
      createdBy: input.userName,
      approvedBy: input.userName,
      idempotencyKey: input.idempotencyKey,
      reversalEntryId: null,
      reversesEntryId: null,
      notes: input.notes ?? null,
      auditTrail: [
        {
          timestamp: nowIso,
          action: 'POSTED',
          userId: input.userId,
          userName: input.userName,
          details: `Ledger yozuvi yaratildi va tasdiqlandi: ${input.movementType} (${signedQuantity} ${input.unit})`
        }
      ]
    }

    this.entries.set(entryId, entry)
    this.idempotencyIndex.set(input.idempotencyKey, entryId)
    this.sourceDocIndex.set(sourceKey, entryId)

    return {
      success: true,
      entry
    }
  }

  /**
   * Reverses a previously posted entry (Storno) without mutating history
   */
  public reverseEntry(params: {
    targetEntryId: string
    reason: string
    userId: string
    userName: string
    effectiveDate: string
  }): PostingResult {
    const target = this.entries.get(params.targetEntryId)
    if (!target) {
      return {
        success: false,
        error: `Tranzaksiya topilmadi: ${params.targetEntryId}`
      }
    }

    if (target.status !== 'POSTED') {
      return {
        success: false,
        error: `Faqat POSTED holatidagi tranzaksiyani bekor qilish mumkin. Amaldagi holat: ${target.status}`
      }
    }

    if (target.reversalEntryId) {
      return {
        success: false,
        error: `Ushbu tranzaksiya allaqachon bekor qilingan (Reversal ID: ${target.reversalEntryId})`
      }
    }

    const nowIso = new Date().toISOString()
    const reversalId = `LEDGER-REV-${params.effectiveDate.replace(/[^0-9]/g, '')}-${String(this.sequenceCounter).padStart(6, '0')}`
    const reversedQuantity = -target.quantity

    const reversalEntry: LedgerEntry = {
      id: reversalId,
      sequenceNumber: this.sequenceCounter++,
      productId: target.productId,
      canonicalProductId: target.canonicalProductId,
      productName: target.productName,
      warehouseId: target.warehouseId,
      warehouseName: target.warehouseName,
      batchId: target.batchId,
      batchNumber: target.batchNumber,
      movementType: 'REVERSAL',
      quantity: reversedQuantity,
      unit: target.unit,
      unitCost: target.unitCost,
      totalValue: target.totalValue !== null ? -target.totalValue : null,
      sourceDocType: 'InventoryLedgerEntry',
      sourceDocId: target.id,
      sourceLineId: target.sourceLineId ?? null,
      actNumber: target.actNumber,
      effectiveDate: params.effectiveDate,
      createdAt: nowIso,
      status: 'POSTED',
      createdBy: params.userName,
      approvedBy: params.userName,
      idempotencyKey: `REVERSAL_FOR_${target.id}`,
      reversalEntryId: null,
      reversesEntryId: target.id,
      notes: `Storno: ${target.id} tranzaksiyasi bekor qilindi. Sabab: ${params.reason}`,
      auditTrail: [
        {
          timestamp: nowIso,
          action: 'POSTED',
          userId: params.userId,
          userName: params.userName,
          details: `Storno tranzaksiyasi yaratildi (${reversedQuantity} ${target.unit}). Sabab: ${params.reason}`
        }
      ]
    }

    // Mark original as reversed and link
    target.status = 'REVERSED'
    target.reversalEntryId = reversalId
    target.auditTrail.push({
      timestamp: nowIso,
      action: 'REVERSED',
      userId: params.userId,
      userName: params.userName,
      details: `Ushbu yozuv ${reversalId} orqali storno qilindi. Sabab: ${params.reason}`
    })

    this.entries.set(reversalId, reversalEntry)
    this.idempotencyIndex.set(reversalEntry.idempotencyKey, reversalId)

    return {
      success: true,
      entry: reversalEntry
    }
  }

  public getEntry(id: string): LedgerEntry | undefined {
    return this.entries.get(id)
  }

  public getAllEntries(): LedgerEntry[] {
    return Array.from(this.entries.values())
  }

  public getEntriesForProduct(canonicalProductId: string): LedgerEntry[] {
    return this.getAllEntries().filter(e => e.canonicalProductId === canonicalProductId)
  }
}
