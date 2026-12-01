# DATA_CONTRACTS.md — Green Processing ERP

## 1. Asosiy jadvallar va Single Source of Truth
- **Mahsulot katalogi**: `Product` (noyob `id`, `name`, `unit`, `type`), qo‘shimcha `UZ/RU/EN` katalog `Setting['PRODUCT_TRANSLATIONS_CATALOG']`.
- **Kirim (fizik qabul)**: `ShopArrival` (ombor kirimi) ↔ `IncomingRawMaterialAct` (`matchReceiptCost` orqali 1:1 bog‘lanadi; ikkalasi alohida kirim sifatida qo‘shilmaydi).
- **Xarid zanjiri**: `Setting['SUPPLY_PURCHASE_REQUESTS_V1']` (PR) → `PurchaseOrder` + `PurchaseOrderItem` + `Setting['SUPPLY_PO_META_V1']` (PO & `PurchaseOrderReceiptLink`) → `DigitalDocument` (`INCOMING_WAYBILL`).
- **Ishlab chiqarish**: `Setting['PRODUCTION_DAILY_PLANS_V1']` (Kunlik reja) + `Recipe`/`RecipeIngredient` (Tasdiqlangan BOM) + `ShopExpense` (`matrix` / `outputs` / `balances`).
- **Brak va chiqindi**: `ExecutiveWastageLog`, `DefectLog`, `Inspection`, `IncomingRawMaterialAct`, `ShopExpense` (`PERCENT_ROWS` texnologik chiqindisi; `defectAnalyticsService.ts` da duplikatsiyasiz birlashtiriladi).
- **Audit va Idempotency**: `AuditLog` (`tableName`, `operation`, `oldValues`, `newValues`, `changedByUserId`), `Setting['ERP_IDEMPOTENCY_KEYS_V1']`.

## 2. Xatoliklarni qaytarish shartnomasi
- `401 Unauthorized` — sessiya yo‘q (`getSession() === null`).
- `403 Forbidden` — server RBAC ruxsati yetarli emas (`supplyAuth.ts`).
- `405 Method Not Allowed` — mutatsiya endpointiga `GET` yuborilganda yoki `POSTED` hujjatga `DELETE` qilinganda.
- `409 Conflict` — `VERSION_CONFLICT`, `IDEMPOTENCY_PAYLOAD_CONFLICT`, `IMMUTABLE_DOCUMENT`, `ALREADY_REVERSED`, `PR_LINE_OVER_ORDERED`.
