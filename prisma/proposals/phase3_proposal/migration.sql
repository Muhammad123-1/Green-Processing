-- =============================================================================
-- Migration Proposal: Unified Inventory Ledger, FIFO Allocations, Reconciliation
-- Date: 2026-11-30 (Phase 3 Architecture)
-- Note: FOR BUSINESS ACCEPTANCE & STAGING VERIFICATION. DO NOT RUN IN PROD DIRECTLY.
-- =============================================================================

-- 1. Create InventoryLedgerEntry Table
CREATE TABLE IF NOT EXISTS "InventoryLedgerEntry" (
    "id" TEXT NOT NULL,
    "sequenceNumber" BIGSERIAL NOT NULL,
    "productId" INTEGER NOT NULL,
    "canonicalProductId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "warehouseId" INTEGER NOT NULL,
    "zoneId" INTEGER,
    "batchId" INTEGER,
    "batchNumber" TEXT,
    "movementType" TEXT NOT NULL,
    "quantity" DECIMAL(14,4) NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'kg',
    "unitCost" DECIMAL(14,4),
    "totalValue" DECIMAL(14,2),
    "sourceDocType" TEXT NOT NULL,
    "sourceDocId" TEXT NOT NULL,
    "actNumber" TEXT,
    "effectiveDate" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'POSTED',
    "createdBy" TEXT NOT NULL,
    "approvedBy" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "reversalEntryId" TEXT,
    "reversesEntryId" TEXT,
    "notes" TEXT,
    "auditTrail" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "InventoryLedgerEntry_pkey" PRIMARY KEY ("id")
);

-- Unique constraints
CREATE UNIQUE INDEX IF NOT EXISTS "InventoryLedgerEntry_idempotencyKey_key" ON "InventoryLedgerEntry"("idempotencyKey");
CREATE UNIQUE INDEX IF NOT EXISTS "InventoryLedgerEntry_reversalEntryId_key" ON "InventoryLedgerEntry"("reversalEntryId");

-- High performance lookup indices
CREATE INDEX IF NOT EXISTS "InventoryLedgerEntry_prod_wh_date_idx" ON "InventoryLedgerEntry"("productId", "warehouseId", "effectiveDate");
CREATE INDEX IF NOT EXISTS "InventoryLedgerEntry_source_doc_idx" ON "InventoryLedgerEntry"("sourceDocType", "sourceDocId");
CREATE INDEX IF NOT EXISTS "InventoryLedgerEntry_effectiveDate_idx" ON "InventoryLedgerEntry"("effectiveDate");

-- 2. Create FifoAllocation Table
CREATE TABLE IF NOT EXISTS "FifoAllocation" (
    "id" TEXT NOT NULL,
    "issueEntryId" TEXT NOT NULL,
    "receiptEntryId" TEXT NOT NULL,
    "productId" INTEGER NOT NULL,
    "canonicalProductId" TEXT NOT NULL,
    "batchId" INTEGER,
    "batchNumber" TEXT,
    "allocatedQuantity" DECIMAL(14,4) NOT NULL,
    "verifiedUnitCost" DECIMAL(14,4),
    "allocatedValue" DECIMAL(14,2),
    "allocationDate" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FifoAllocation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "FifoAllocation_issueEntryId_idx" ON "FifoAllocation"("issueEntryId");
CREATE INDEX IF NOT EXISTS "FifoAllocation_receiptEntryId_idx" ON "FifoAllocation"("receiptEntryId");
CREATE INDEX IF NOT EXISTS "FifoAllocation_prod_date_idx" ON "FifoAllocation"("productId", "allocationDate");

-- 3. Create InventoryReconciliationItem Table
CREATE TABLE IF NOT EXISTS "InventoryReconciliationItem" (
    "id" TEXT NOT NULL,
    "issueType" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'WARNING',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "sourceDocType" TEXT NOT NULL,
    "sourceDocId" TEXT NOT NULL,
    "actNumber" TEXT,
    "date" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "canonicalProductId" TEXT NOT NULL,
    "recordedValue" TEXT,
    "expectedValue" TEXT,
    "discrepancy" DECIMAL(14,4),
    "evidence" TEXT NOT NULL,
    "responsiblePerson" TEXT,
    "resolutionNotes" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolvedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryReconciliationItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "InventoryReconciliationItem_status_idx" ON "InventoryReconciliationItem"("status");
CREATE INDEX IF NOT EXISTS "InventoryReconciliationItem_canonical_idx" ON "InventoryReconciliationItem"("canonicalProductId");

-- 4. Create InventoryStocktake Table
CREATE TABLE IF NOT EXISTS "InventoryStocktake" (
    "id" SERIAL NOT NULL,
    "stocktakeNumber" TEXT NOT NULL,
    "stocktakeDate" TEXT NOT NULL,
    "warehouseId" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'APPROVED',
    "responsiblePerson" TEXT NOT NULL,
    "approvedBy" TEXT,
    "notes" TEXT,
    "items" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryStocktake_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "InventoryStocktake_stocktakeNumber_key" ON "InventoryStocktake"("stocktakeNumber");

-- Foreign key constraints
ALTER TABLE "InventoryLedgerEntry" ADD CONSTRAINT "InventoryLedgerEntry_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InventoryLedgerEntry" ADD CONSTRAINT "InventoryLedgerEntry_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FifoAllocation" ADD CONSTRAINT "FifoAllocation_issueEntryId_fkey" FOREIGN KEY ("issueEntryId") REFERENCES "InventoryLedgerEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FifoAllocation" ADD CONSTRAINT "FifoAllocation_receiptEntryId_fkey" FOREIGN KEY ("receiptEntryId") REFERENCES "InventoryLedgerEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InventoryStocktake" ADD CONSTRAINT "InventoryStocktake_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
