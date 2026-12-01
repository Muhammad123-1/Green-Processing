-- Additive Database Integrity & Digital Document Migration Proposal
-- Strictly isolated outside prisma/migrations (DO NOT apply automatically to Neon Production without review & isolated PostgreSQL test pass)

CREATE TABLE IF NOT EXISTS "IdempotencyRecord" (
  "id" SERIAL PRIMARY KEY,
  "scope" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "payloadHash" TEXT NOT NULL,
  "statusCode" INTEGER NOT NULL DEFAULT 201,
  "responseJson" JSONB NOT NULL,
  "createdByUserId" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "IdempotencyRecord_scope_key_unique" UNIQUE ("scope", "idempotencyKey")
);

CREATE TABLE IF NOT EXISTS "DigitalDocument" (
  "id" SERIAL PRIMARY KEY,
  "docNumber" TEXT NOT NULL UNIQUE,
  "docType" TEXT NOT NULL, -- PURCHASE_REQUEST | PURCHASE_ORDER | INCOMING_WAYBILL | RECEIVING_ACT | OUTGOING_WAYBILL | WAREHOUSE_TRANSFER | PRODUCTION_REPORT | DEFECT_ACT | WASTE_ACT | STOCKTAKE_ACT | RETURN_DOCUMENT
  "status" TEXT NOT NULL DEFAULT 'DRAFT', -- DRAFT | SUBMITTED | APPROVED | POSTED | REJECTED | CANCELLED | REVERSED
  "effectiveDate" VARCHAR(10) NOT NULL,
  "warehouseId" INTEGER REFERENCES "Warehouse"("id") ON DELETE SET NULL,
  "supplierId" INTEGER REFERENCES "Supplier"("id") ON DELETE SET NULL,
  "sourceTable" TEXT,
  "sourceId" INTEGER,
  "parentDocumentId" INTEGER REFERENCES "DigitalDocument"("id") ON DELETE SET NULL,
  "currency" TEXT NOT NULL DEFAULT 'UZS',
  "totalAmount" DECIMAL(18,2),
  "reason" TEXT,
  "notes" TEXT,
  "idempotencyKey" TEXT UNIQUE,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdById" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
  "approvedById" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
  "approvedAt" TIMESTAMP(3),
  "postedAt" TIMESTAMP(3),
  "reversedAt" TIMESTAMP(3),
  "reversalReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "DigitalDocumentLine" (
  "id" SERIAL PRIMARY KEY,
  "documentId" INTEGER NOT NULL REFERENCES "DigitalDocument"("id") ON DELETE CASCADE,
  "lineNo" INTEGER NOT NULL,
  "productId" INTEGER NOT NULL REFERENCES "Product"("id") ON DELETE RESTRICT,
  "batchNumber" TEXT,
  "warehouseId" INTEGER REFERENCES "Warehouse"("id") ON DELETE SET NULL,
  "plannedQuantity" DECIMAL(18,4),
  "actualQuantity" DECIMAL(18,4) NOT NULL,
  "rejectedQuantity" DECIMAL(18,4) NOT NULL DEFAULT 0,
  "unit" TEXT NOT NULL,
  "unitPrice" DECIMAL(18,4),
  "lineAmount" DECIMAL(18,2),
  "sourceLineId" TEXT,
  "movementType" TEXT NOT NULL, -- IN | OUT | TRANSFER_OUT | TRANSFER_IN | DEFECT | WASTE | ADJUSTMENT
  "notes" TEXT,
  CONSTRAINT "DigitalDocumentLine_doc_line_unique" UNIQUE ("documentId", "lineNo")
);

CREATE INDEX IF NOT EXISTS "DigitalDocument_type_date_idx" ON "DigitalDocument"("docType", "effectiveDate");
CREATE INDEX IF NOT EXISTS "DigitalDocumentLine_product_idx" ON "DigitalDocumentLine"("productId");

-- Safe uniqueness on future source-line posting when sourceLineId is provided
CREATE UNIQUE INDEX IF NOT EXISTS "DigitalDocumentLine_source_movement_unique"
  ON "DigitalDocumentLine"("sourceLineId", "movementType")
  WHERE "sourceLineId" IS NOT NULL;
