# DUPLICATE_ROOT_CAUSE.md — Green Processing ERP

Tekshiruv sanasi: `2026-12-01` (`Asia/Tashkent`)  
Manba: `READ-ONLY` Neon PostgreSQL skanerlashi ([duplicate-evidence.json](docs/integrity/duplicate-evidence.json), [data-integrity-results.json](docs/integrity/data-integrity-results.json)) va repository kod auditi.

## 1. Kod darajasidagi asl sabablar va P0 tuzatishlar

| # | Aniqlangan sabab | Qaysi modul / API | Ta’sir | P0 Tuzatish |
|---|---|---|---|---|
| 1 | `GET /api/incoming-acts/sync-arrivals` so‘rovi `POST` ni chaqirib bazaga yangi `IncomingRawMaterialAct` yozgan | QC / Kirim aktlari (`sync-arrivals/route.ts`) | Har sahifa/brauzer prefetch yoki qayta yuklashda dublikat sinxronizatsiya va GET orqali mutatsiya | `GET` → `405 Method Not Allowed`; `POST` da `ADMIN`/`DIRECTOR`/`QUALITY_CONTROL` RBAC qo‘shildi |
| 2 | `PUT /api/shop-report/arrivals` va `POST /api/incoming-acts` da idempotency kaliti va payload hash tekshiruvi yo‘q | Ombor kirimlari / Aktlar | Tugmani ikki marta bosish, timeout yoki API retry bir xil kirimni qayta yaratgan | [idempotencyGuard.ts](src/lib/idempotencyGuard.ts) (`SHA-256` payload hash; bir xil kalit + boshqa payload → `409`) |
| 3 | `POST /api/defects` da auth/RBAC yo‘q va `defectCount + 1` poygasi (race condition) | Brak va chiqindilar (`defects/route.ts`) | Parallel so‘rovlarda bir xil `BRK-...` raqami to‘qnashuvi va ruxsatsiz yozish | `getSession()` + RBAC + `withIdempotencyGuard` + `generateCollisionSafeDocNumber` |
| 4 | Bir xil fizik kirim ham `ShopArrival`, ham `IncomingRawMaterialAct`, ham `InventoryBatch` da turishi sabab ikki marta qo‘shish xavfi | Ombor / Narx analitikasi / Direktor | Agar `matchReceiptCost` siz qo‘shilsa kirim/summa 2x ko‘payadi | Single Source of Truth: `extractDeduplicatedPurchaseReceipts` va `buildDefectAnalytics` duplikat aktlarni bir marta sanaydi |
| 5 | `PR/PO/ReceiptLink` da takroriy storno (double reversal) va PR/PO parallel tasdiqlash xavfi | Supply (`supplyProcurementService.ts`) | Ikki marta storno qilish yoki parallel tasdiqlash qoldiqni buzadi | `version` optimistik blokirovkasi, `ALREADY_REVERSED`, va idempotent `sourceTable + sourceId` bog‘lanishi |

## 2. Jonli Neon PostgreSQL dalillari (`READ-ONLY`)

- **Tasdiqlangan dublikat (`CONFIRMED_DUPLICATE`: `1` ta)**:
  - `DUP-ARR-041` (`ShopArrival`): record IDs `7056`, `7585` (`date: 2025-09-19`, `batchNumber: "1"`, `quantity: 100`). Ta’siri: `+100 kg` takroriy kirim xavfi. **Izoh**: real tarixiy yozuvlar ruxsatsiz o‘chirilmagan.
- **Shubhali nomzodlar (`SUSPICIOUS_CANDIDATE`: `44` ta)**:
  - `Product` katalogidagi raqobatdosh faol IDlar (avtomatik merge qilinmagan): masalan `DUP-PROD-prod_cucumber` (`288, 508, 510`), `DUP-PROD-prod_salt` (`454, 457, 521, 524`), `DUP-PROD-chem_potassium_sorbate` (`455, 459, 529, 531`).
  - `Supplier` Kirill/Lotin juftliklari (masalan `Qibray baraka` va `Кибрай барака`) hamda partiya raqami ko‘rsatilmagan bir kunlik `ShopArrival` qatorlari.
- **Boshqa yaxlitlik tafovutlari ([data-integrity-results.json](docs/integrity/data-integrity-results.json))**:
  - `InventoryBatch`: `145` ta yozuvda `warehouseId = NULL` (schema cheklovi).
  - `ShopArrival`: `303` ta kirimda narx hujjati aniqlanmagan (`UNPRICED_RECEIPTS`).
  - `Negative stock = 0`, `Missing Product ID = 0`, `Missing Batch ID = 0`.
