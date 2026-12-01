-- Supply Module Additive Migration Proposal (Isolated - NOT auto-applied to Neon Production)
-- Date: 2026-12-01
-- Non-destructive additive DDL only. Preserves all existing operational tables (Order, PurchaseOrder, Supplier, ShopArrival, IncomingRawMaterialAct).

-- 1. Purchase Requests (PR) & Lines
CREATE TABLE IF NOT EXISTS "PurchaseRequest" (
  "id" SERIAL PRIMARY KEY,
  "prNumber" TEXT NOT NULL UNIQUE,
  "requestedDate" VARCHAR(10) NOT NULL,
  "needDate" VARCHAR(10) NOT NULL,
  "warehouseId" INTEGER REFERENCES "Warehouse"("id") ON DELETE SET NULL,
  "department" TEXT,
  "sourceType" TEXT NOT NULL DEFAULT 'MANUAL', -- PRODUCTION_PLAN | REORDER_POINT | MANUAL
  "sourcePlanRef" TEXT,
  "reason" TEXT NOT NULL,
  "notes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT', -- DRAFT | SUBMITTED | APPROVED | REJECTED | ORDERED | CLOSED | CANCELLED
  "isEmergency" BOOLEAN NOT NULL DEFAULT FALSE,
  "idempotencyKey" TEXT UNIQUE,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdById" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
  "approvedById" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
  "approvedAt" TIMESTAMP(3),
  "rejectedReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "PurchaseRequestLine" (
  "id" SERIAL PRIMARY KEY,
  "purchaseRequestId" INTEGER NOT NULL REFERENCES "PurchaseRequest"("id") ON DELETE CASCADE,
  "lineNo" INTEGER NOT NULL DEFAULT 1,
  "productId" INTEGER NOT NULL REFERENCES "Product"("id") ON DELETE RESTRICT,
  "requestedQuantity" DECIMAL(18,4) NOT NULL,
  "orderedQuantity" DECIMAL(18,4) NOT NULL DEFAULT 0,
  "cancelledQuantity" DECIMAL(18,4) NOT NULL DEFAULT 0,
  "unit" TEXT NOT NULL,
  "preferredSupplierId" INTEGER REFERENCES "Supplier"("id") ON DELETE SET NULL,
  "sourceDemandKey" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchaseRequestLine_pr_line_unique" UNIQUE ("purchaseRequestId", "lineNo")
);

CREATE INDEX IF NOT EXISTS "PurchaseRequestLine_productId_idx" ON "PurchaseRequestLine"("productId");

-- 2. Extend PurchaseOrder & PurchaseOrderItem (additive only)
ALTER TABLE "PurchaseOrder"
  ADD COLUMN IF NOT EXISTS "purchaseRequestId" INTEGER REFERENCES "PurchaseRequest"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "warehouseId" INTEGER REFERENCES "Warehouse"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "paymentTerms" TEXT,
  ADD COLUMN IF NOT EXISTS "isEmergency" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS "approvedById" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "promisedDateHistory" JSONB,
  ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "PurchaseOrderItem"
  ADD COLUMN IF NOT EXISTS "purchaseRequestLineId" INTEGER REFERENCES "PurchaseRequestLine"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "unit" TEXT NOT NULL DEFAULT 'kg',
  ADD COLUMN IF NOT EXISTS "acceptedQuantity" DECIMAL(18,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "rejectedQuantity" DECIMAL(18,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "cancelledQuantity" DECIMAL(18,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "notes" TEXT;

-- 3. Idempotent Receipt Linkage (PO Line <-> ShopArrival / IncomingRawMaterialAct)
CREATE TABLE IF NOT EXISTS "PurchaseOrderReceiptLink" (
  "id" SERIAL PRIMARY KEY,
  "purchaseOrderId" INTEGER NOT NULL REFERENCES "PurchaseOrder"("id") ON DELETE RESTRICT,
  "purchaseOrderItemId" INTEGER NOT NULL REFERENCES "PurchaseOrderItem"("id") ON DELETE RESTRICT,
  "sourceTable" TEXT NOT NULL, -- SHOP_ARRIVAL | INCOMING_ACT | INSPECTION
  "sourceId" INTEGER NOT NULL,
  "actNumber" TEXT,
  "batchNumber" TEXT,
  "deliveredQuantity" DECIMAL(18,4) NOT NULL DEFAULT 0,
  "acceptedQuantity" DECIMAL(18,4) NOT NULL DEFAULT 0,
  "rejectedQuantity" DECIMAL(18,4) NOT NULL DEFAULT 0,
  "actualUnitPrice" DECIMAL(18,4),
  "currency" TEXT NOT NULL DEFAULT 'UZS',
  "receiptDate" VARCHAR(10) NOT NULL,
  "qcStatus" TEXT NOT NULL DEFAULT 'VERIFIED',
  "idempotencyKey" TEXT UNIQUE,
  "createdById" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
  "isReversed" BOOLEAN NOT NULL DEFAULT FALSE,
  "reversedAt" TIMESTAMP(3),
  "reversalReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchaseOrderReceiptLink_source_unique" UNIQUE ("purchaseOrderItemId", "sourceTable", "sourceId")
);

-- 4. Supplier <-> Product Catalog & Quote History
CREATE TABLE IF NOT EXISTS "SupplierProduct" (
  "id" SERIAL PRIMARY KEY,
  "supplierId" INTEGER NOT NULL REFERENCES "Supplier"("id") ON DELETE CASCADE,
  "productId" INTEGER NOT NULL REFERENCES "Product"("id") ON DELETE CASCADE,
  "quotePrice" DECIMAL(18,4),
  "currency" TEXT NOT NULL DEFAULT 'UZS',
  "unit" TEXT NOT NULL DEFAULT 'kg',
  "approvedLeadTimeDays" INTEGER,
  "contractNumber" TEXT,
  "contractValidTo" VARCHAR(10),
  "paymentTerms" TEXT,
  "isPreferred" BOOLEAN NOT NULL DEFAULT FALSE,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "updatedById" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupplierProduct_sup_prod_unique" UNIQUE ("supplierId", "productId")
);

-- 5. Approved Supply Planning Norms (Yield, Safety Stock, Lead Time, Max Storage Days)
CREATE TABLE IF NOT EXISTS "SupplyPlanningSetting" (
  "id" SERIAL PRIMARY KEY,
  "productId" INTEGER NOT NULL UNIQUE REFERENCES "Product"("id") ON DELETE CASCADE,
  "approvedYieldFraction" DECIMAL(8,4), -- e.g. 0.8500 for 85%; NULL if not approved by technologist
  "bomIncludesLoss" BOOLEAN NOT NULL DEFAULT FALSE,
  "approvedSafetyStock" DECIMAL(18,4),
  "approvedLeadTimeDays" INTEGER,
  "approvedMaxStorageDays" INTEGER,
  "shelfLifeDays" INTEGER,
  "approvedBaselinePrice" DECIMAL(18,4),
  "currency" TEXT NOT NULL DEFAULT 'UZS',
  "approvedBy" TEXT,
  "approvedAt" TIMESTAMP(3),
  "notes" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 6. Supply Budget
CREATE TABLE IF NOT EXISTS "SupplyBudget" (
  "id" SERIAL PRIMARY KEY,
  "periodKey" VARCHAR(10) NOT NULL, -- YYYY or YYYY-MM
  "currency" TEXT NOT NULL DEFAULT 'UZS',
  "scope" TEXT NOT NULL DEFAULT 'ALL',
  "approvedAmount" DECIMAL(18,2) NOT NULL,
  "approvedBy" TEXT,
  "notes" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupplyBudget_period_cur_scope_unique" UNIQUE ("periodKey", "currency", "scope")
);
