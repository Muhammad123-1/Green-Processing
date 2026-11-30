/**
 * ERP Inventory — Phase 3: Unified Inventory Ledger Domain Types
 * 
 * Strict specifications for all movement types, transaction lifecycles,
 * FIFO allocations, reconciliation issues, and audit trails.
 */

export type MovementType =
  | 'OPENING_BALANCE'
  | 'PURCHASE_RECEIPT'
  | 'PRODUCTION_ISSUE'
  | 'KITCHEN_ISSUE'
  | 'CUSTOMER_RETURN'
  | 'SUPPLIER_RETURN'
  | 'WAREHOUSE_TRANSFER_IN'
  | 'WAREHOUSE_TRANSFER_OUT'
  | 'DEFECT_WRITE_OFF'
  | 'WASTAGE'
  | 'INVENTORY_ADJUSTMENT'
  | 'REVERSAL'

export type TransactionStatus =
  | 'DRAFT'
  | 'VALIDATED'
  | 'POSTED'
  | 'REVERSED'

export type ReconciliationStatus =
  | 'OPEN'
  | 'UNDER_REVIEW'
  | 'VERIFIED'
  | 'RESOLVED'

export type MappingStatus =
  | 'VERIFIED'
  | 'AMBIGUOUS'
  | 'MISSING'
  | 'CONFLICT'
  | 'REQUIRES_APPROVAL'
  | 'EXCLUDED'

export type PrimaryBackfillStatus =
  | 'READY'
  | 'REQUIRES_REVIEW'
  | 'BLOCKED'
  | 'EXCLUDED'

export type BackfillIssueFlag =
  | 'MISSING_COST'
  | 'MISSING_PRODUCT'
  | 'MISSING_WAREHOUSE'
  | 'AMBIGUOUS_PRODUCT'
  | 'AMBIGUOUS_COST'
  | 'DUPLICATE_CANDIDATE'
  | 'BALANCE_MISMATCH'
  | 'UNAPPROVED'

export type LedgerMigrationReadiness =
  | 'READY_FOR_QUANTITY_LEDGER'
  | 'READY_FOR_FINANCIAL_VALUATION'
  | 'BLOCKED_FOR_LEDGER'
  | 'REQUIRES_BUSINESS_APPROVAL'

export type ProductType =
  | 'RAW_MATERIAL'
  | 'FINISHED_GOOD'
  | 'SEMI_FINISHED'
  | 'PACKAGING'
  | 'CHEMICAL'
  | 'HYGIENE'
  | 'EQUIPMENT'

export type BackfillClassification =
  | 'READY'
  | 'DUPLICATE_CANDIDATE'
  | 'MISSING_PRODUCT'
  | 'MISSING_WAREHOUSE'
  | 'MISSING_BATCH'
  | 'MISSING_COST'
  | 'AMBIGUOUS_MATCH'
  | 'UNAPPROVED'
  | 'BALANCE_MISMATCH'
  | 'UNSUPPORTED'

export interface MovementTypeDefinition {
  type: MovementType
  nameUz: string
  nameRu: string
  nameEn: string
  direction: 1 | -1 | 0
  affectsBalance: boolean
  isReceipt: boolean
  isIssue: boolean
  requiresCost: boolean
  sourceDocTypes: string[]
  reversalAllowed: boolean
  description: string
}

export const MOVEMENT_DEFINITIONS: Record<MovementType, MovementTypeDefinition> = {
  OPENING_BALANCE: {
    type: 'OPENING_BALANCE',
    nameUz: 'Boshlang\'ich qoldiq',
    nameRu: 'Начальный остаток',
    nameEn: 'Opening Balance',
    direction: 1,
    affectsBalance: true,
    isReceipt: true,
    isIssue: false,
    requiresCost: false,
    sourceDocTypes: ['InventoryStocktake', 'OpeningBalanceSetting'],
    reversalAllowed: false,
    description: 'Tasdiqlangan jismoniy inventarizatsiya yoki rasmiy hisobot orqali kiritilgan boshlang\'ich qoldiq'
  },
  PURCHASE_RECEIPT: {
    type: 'PURCHASE_RECEIPT',
    nameUz: 'Ta\'minotchidan kirim',
    nameRu: 'Приход от поставщика',
    nameEn: 'Purchase Receipt',
    direction: 1,
    affectsBalance: true,
    isReceipt: true,
    isIssue: false,
    requiresCost: true,
    sourceDocTypes: ['ShopArrival', 'IncomingRawMaterialAct', 'PurchaseOrder'],
    reversalAllowed: true,
    description: 'Ta\'minotchidan kelib tushgan va sifat nazoratchisi tomonidan qabul qilingan xomashyo kirimi'
  },
  PRODUCTION_ISSUE: {
    type: 'PRODUCTION_ISSUE',
    nameUz: 'Ishlab chiqarishga chiqim',
    nameRu: 'Расход на производство',
    nameEn: 'Production Issue',
    direction: -1,
    affectsBalance: true,
    isReceipt: false,
    isIssue: true,
    requiresCost: false,
    sourceDocTypes: ['ShopExpense', 'ProductionBatchInput', 'StockTransfer'],
    reversalAllowed: true,
    description: 'Sexga qayta ishlash va mahsulot tayyorlash uchun chiqarilgan xomashyo'
  },
  KITCHEN_ISSUE: {
    type: 'KITCHEN_ISSUE',
    nameUz: 'Oshxonaga chiqim',
    nameRu: 'Расход на кухню персонала',
    nameEn: 'Kitchen Issue',
    direction: -1,
    affectsBalance: true,
    isReceipt: false,
    isIssue: true,
    requiresCost: false,
    sourceDocTypes: ['ShopExpense', 'KitchenTaskLog', 'StockTransfer'],
    reversalAllowed: true,
    description: 'Xodimlar oshxonasi va tushlik ehtiyojlari uchun sarflangan mahsulot'
  },
  CUSTOMER_RETURN: {
    type: 'CUSTOMER_RETURN',
    nameUz: 'Mijozdan qaytgan mahsulot',
    nameRu: 'Возврат от клиента',
    nameEn: 'Customer Return',
    direction: 1,
    affectsBalance: true,
    isReceipt: true,
    isIssue: false,
    requiresCost: true,
    sourceDocTypes: ['SalesReturn', 'ShippingLog'],
    reversalAllowed: true,
    description: 'Mijoz yoki tarqatish omboridan qaytarilgan partiya'
  },
  SUPPLIER_RETURN: {
    type: 'SUPPLIER_RETURN',
    nameUz: 'Ta\'minotchiga qaytarish',
    nameRu: 'Возврат поставщику',
    nameEn: 'Supplier Return',
    direction: -1,
    affectsBalance: true,
    isReceipt: false,
    isIssue: true,
    requiresCost: true,
    sourceDocTypes: ['IncomingRawMaterialAct', 'DefectLog'],
    reversalAllowed: true,
    description: 'Sifatsiz yoki shartnomaga nomuvofiq bo\'lganligi uchun ta\'minotchiga qaytarilgan yuk'
  },
  WAREHOUSE_TRANSFER_IN: {
    type: 'WAREHOUSE_TRANSFER_IN',
    nameUz: 'Omborlararo kirim transferi',
    nameRu: 'Межскладской трансфер (приход)',
    nameEn: 'Warehouse Transfer In',
    direction: 1,
    affectsBalance: true,
    isReceipt: true,
    isIssue: false,
    requiresCost: true,
    sourceDocTypes: ['StockTransfer'],
    reversalAllowed: true,
    description: 'Boshqa ichki ombordan qabul qilingan transfer harakati'
  },
  WAREHOUSE_TRANSFER_OUT: {
    type: 'WAREHOUSE_TRANSFER_OUT',
    nameUz: 'Omborlararo chiqim transferi',
    nameRu: 'Межскладской трансфер (расход)',
    nameEn: 'Warehouse Transfer Out',
    direction: -1,
    affectsBalance: true,
    isReceipt: false,
    isIssue: true,
    requiresCost: false,
    sourceDocTypes: ['StockTransfer'],
    reversalAllowed: true,
    description: 'Boshqa ichki omborga jo\'natilgan transfer harakati'
  },
  DEFECT_WRITE_OFF: {
    type: 'DEFECT_WRITE_OFF',
    nameUz: 'Yaroqsiz (brak) hisobdan chiqarish',
    nameRu: 'Списание брака',
    nameEn: 'Defect Write-Off',
    direction: -1,
    affectsBalance: true,
    isReceipt: false,
    isIssue: true,
    requiresCost: false,
    sourceDocTypes: ['DefectLog', 'Inspection'],
    reversalAllowed: true,
    description: 'Saqlash jarayonida aynigan yoki yaroqsiz holga kelgan mahsulot hisobdan chiqarilishi'
  },
  WASTAGE: {
    type: 'WASTAGE',
    nameUz: 'Texnologik chiqindi va isrof',
    nameRu: 'Технологические отходы / потери',
    nameEn: 'Wastage',
    direction: -1,
    affectsBalance: true,
    isReceipt: false,
    isIssue: true,
    requiresCost: false,
    sourceDocTypes: ['ExecutiveWastageLog', 'ShopExpense'],
    reversalAllowed: true,
    description: 'Qayta ishlash, tozalash va saralash me\'yoridagi texnologik chiqindilar'
  },
  INVENTORY_ADJUSTMENT: {
    type: 'INVENTORY_ADJUSTMENT',
    nameUz: 'Inventarizatsiya tafovuti tuzatmasi',
    nameRu: 'Корректировка инвентаризации',
    nameEn: 'Inventory Adjustment',
    direction: 0,
    affectsBalance: true,
    isReceipt: false,
    isIssue: false,
    requiresCost: false,
    sourceDocTypes: ['InventoryStocktake'],
    reversalAllowed: true,
    description: 'Faqat rasmiy imzolangan inventarizatsiya hujjati bilan tasdiqlangan qoldiq farqi'
  },
  REVERSAL: {
    type: 'REVERSAL',
    nameUz: 'Tranzaksiyani bekor qilish (Storno)',
    nameRu: 'Сторно / Отмена проводки',
    nameEn: 'Reversal (Storno)',
    direction: 0,
    affectsBalance: true,
    isReceipt: false,
    isIssue: false,
    requiresCost: false,
    sourceDocTypes: ['InventoryLedgerEntry'],
    reversalAllowed: false,
    description: 'Xato kiritilgan yoki bekor qilingan avvalgi posted tranzaksiyaning qat\'iy teskari yozuvi'
  }
}

export interface LedgerEntry {
  id: string
  sequenceNumber: number
  productId: number
  canonicalProductId: string
  productName: string
  warehouseId: number
  warehouseName: string
  batchId: number | null
  batchNumber: string | null
  movementType: MovementType
  quantity: number
  unit: string
  unitCost: number | null
  totalValue: number | null
  sourceDocType: string
  sourceDocId: string
  sourceLineId?: string | null
  actNumber: string | null
  effectiveDate: string
  createdAt: string
  status: TransactionStatus
  createdBy: string
  approvedBy: string | null
  idempotencyKey: string
  reversalEntryId: string | null
  reversesEntryId: string | null
  notes: string | null
  auditTrail: AuditTrailEvent[]
}

export interface AuditTrailEvent {
  timestamp: string
  action: 'CREATED' | 'VALIDATED' | 'POSTED' | 'REVERSED' | 'REVIEWED'
  userId: string
  userName: string
  details?: string
  metadata?: Record<string, unknown>
}

export interface FifoReceiptLot {
  receiptEntryId: string
  effectiveDate: string
  sequenceNumber: number
  productId: number
  canonicalProductId: string
  batchId: number | null
  batchNumber: string | null
  initialQuantity: number
  remainingQuantity: number
  verifiedUnitCost: number | null
  totalAllocatedValue: number
  supplierName: string | null
  sourceDocId: string
}

export interface FifoAllocation {
  id: string
  issueEntryId: string
  receiptEntryId: string
  productId: number
  canonicalProductId: string
  batchId: number | null
  batchNumber: string | null
  allocatedQuantity: number
  verifiedUnitCost: number | null
  allocatedValue: number | null
  allocationDate: string
  createdAt: string
}

export interface ReconciliationIssue {
  id: string
  issueType:
    | 'UNEXPLAINED_GAP'
    | 'DUPLICATE_CANDIDATE'
    | 'MISSING_COST'
    | 'AMBIGUOUS_PRODUCT'
    | 'MISSING_WAREHOUSE'
    | 'MISSING_OPENING'
    | 'UNAPPROVED_REPORT'
  severity: 'CRITICAL' | 'WARNING' | 'INFO'
  status: ReconciliationStatus
  sourceDocType: string
  sourceDocId: string
  sourceLineId?: string | null
  actNumber: string | null
  date: string
  productName: string
  canonicalProductId: string
  recordedValue: string | number | null
  expectedValue: string | number | null
  discrepancy: number | null
  evidence: string
  responsiblePerson: string | null
  resolutionNotes: string | null
  resolvedAt: string | null
  resolvedBy: string | null
}

export interface ProductMappingDefinition {
  name: string
  canonicalId: string
  inventoryIdentity: string
  productFamily: string
  productType: ProductType
  standardUz: string
  standardRu: string
  category: string
  unit: string
  isRawMaterial: boolean
  businessPurpose: string
  primaryDbProductId: number | null
  associatedDbProductIds: number[]
  sourceDocuments: string[]
  mappingStatus: MappingStatus
  evidence: string
  notes?: string
}

export interface WarehouseMappingDefinition {
  id: number
  name: string
  type: 'RAW_COLD' | 'FINISHED_AMBIENT' | 'CENTRAL_TRANSIT'
  mappingStatus: MappingStatus
  assignedProducts: string[]
  evidence: string
  notes: string
}

export interface HistoricalBackfillRecord {
  sourceModel: 'ShopArrival' | 'ShopExpense' | 'IncomingRawMaterialAct'
  sourceId: number
  sourceLineId: string
  date: string
  productRawName: string
  canonicalId: string
  inventoryIdentity?: string
  productFamily?: string
  quantity: number
  unit: string
  primaryStatus: PrimaryBackfillStatus
  issueFlags: BackfillIssueFlag[]
  readiness: LedgerMigrationReadiness
  classification: BackfillClassification
  proposedMovementType: MovementType | null
  proposedWarehouseId: number | null
  warehouseStatus?: MappingStatus
  proposedCost: number | null
  costStatus?: 'VERIFIED' | 'AMBIGUOUS' | 'MISSING'
  reason: string
  discrepancyKg?: number
}
