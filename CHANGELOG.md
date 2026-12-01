# CHANGELOG.md — Green Processing ERP

## 2026-12-01 — Critical Data Integrity, Digital Documents, Supply & Director Requirements
- **P0 Duplicate Prevention**: `sync-arrivals` dagi `GET` mutatsiyasi `405` ga almashtirildi va RBAC qo‘shildi; `idempotencyGuard.ts` (`SHA-256` payload conflict check + collision-safe raqamlash) `arrivals`, `incoming-acts`, `defects`, `supplyProcurementService` va `documents` ga joriy etildi.
- **Digital Documents & Electronic Nakladnoy**: `/api/documents`, `/api/documents/[id]`, `/api/documents/[id]/pdf` (`pdf-lib` + `qrcode`), `/documents` va `/documents/[id]` joriy etildi; `DRAFT → SUBMITTED → APPROVED → POSTED / REVERSED` immutability va PO dan avtomatik Nakladnoy yaratish qo‘shildi.
- **Data Integrity Monitor**: Mavjud `/admin/reconciliation` va `/api/admin/reconciliation` da 11 toifali read-only monitoring (`dataIntegrityService.ts`) ishga tushirildi.
- **Supply Module (`e8b4cd1`)**: 8 bo‘limli `/supply` ish joyi, Demand/ROP, PR/PO, Receipt linkage, Price/ABC/Supplier KPIs va `suppliers/[id]` parol sizishi + `quality-score` soxta ballari tuzatildi.
- **Director 8 Requirements**: Oy ichidagi haftalar (`1–7`..`29–oxiri`), tortilgan narx analitikasi, UZ/RU/EN mahsulot boshqaruvi, Kunlik Reja vs Haqiqiy, Brak/Chiqindi (`ShopExpense` texnologik chiqindisi bilan) 3-darajali drill-down va Ombor zaxirasi svetofori.
