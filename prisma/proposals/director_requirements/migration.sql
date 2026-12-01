-- Green Processing ERP — Director Business Requirements Additive Migration Proposal
-- Target: PostgreSQL (Non-destructive, Additive Only)
-- DO NOT run automatically on production without approval.

-- Task 3: Multilingual product fields on Product table (preserving single Product ID)
ALTER TABLE "Product"
  ADD COLUMN IF NOT EXISTS "nameUz" TEXT,
  ADD COLUMN IF NOT EXISTS "nameRu" TEXT,
  ADD COLUMN IF NOT EXISTS "nameEn" TEXT;

-- Task 4: Daily Production Plans & Audit History
CREATE TABLE IF NOT EXISTS "ProductionPlan" (
  "id"              SERIAL PRIMARY KEY,
  "planDate"        TEXT NOT NULL,
  "productId"       INTEGER NOT NULL REFERENCES "Product"("id") ON DELETE RESTRICT,
  "plannedQuantity" DOUBLE PRECISION NOT NULL,
  "unit"            TEXT NOT NULL DEFAULT 'kg',
  "status"          TEXT NOT NULL DEFAULT 'ACTIVE',
  "notes"           TEXT,
  "createdBy"       TEXT,
  "createdById"     INTEGER,
  "updatedBy"       TEXT,
  "updatedById"     INTEGER,
  "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "ProductionPlan_planDate_productId_active_key"
  ON "ProductionPlan"("planDate", "productId")
  WHERE "status" = 'ACTIVE';

CREATE INDEX IF NOT EXISTS "ProductionPlan_planDate_idx"
  ON "ProductionPlan"("planDate");
