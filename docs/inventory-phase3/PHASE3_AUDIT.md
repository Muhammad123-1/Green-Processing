# ERP Ombor Tizimi — Phase 3: Yagona Inventory Ledger, FIFO Ishonchliligi va Ma'lumotlar Boshqaruvi (Data Governance)

**Audit sanasi:** 2026-11-30, Asia/Tashkent.  
**Muhit:** Development / Shadow Simulation (PostgreSQL Neon).  
**Cheklovlar:** Production bazasiga migratsiya qilinmagan; mavjud ma'lumotlar o'zgartirilmagan yoki o'chirilmagan; soxta raqamlar yoki boshlang'ich qoldiqlar sun'iy to'ldirilmagan. `git push` bajarilmagan.

---

## 1. Ijroiya Xulosasi (Executive Summary)

Phase 1 va Phase 2 auditlarida mavjud ombor hisobotlari tekshirilib, asosiy kamchiliklar aniqlangan edi:
1. Ombor operatsiyalari (`ShopArrival`, `ShopExpense`, `IncomingRawMaterialAct`) bitta markaziy tranzaksion registrda (General/Inventory Ledger) emas, balki tarqoq jadvallarda saqlangan.
2. `InventoryBatch.quantity` ustuni hisobotlar chiqarilganda yoki sinxronizatsiya qilinganda joriy snapshotlar bilan qayta yozilgan (overwritten), bu esa tarixiy partiyalarning haqiqiy sarflanish xronologiyasini yo'qotgan.
3. Kirim aktlari (`IncomingRawMaterialAct`) va sex kirimlari (`ShopArrival`) o'rtasida to'liq xorijiy kalit (FK) mavjud emasligi sababli, tannarx faqat sana, partiya va yetkazib beruvchi mosligi bo'yicha ehtimoliy bog'langan.
4. Tarixiy boshlang'ich qoldiqlar (opening balances) yo'qligi sababli yil boshidagi qoldiqlar va umumiy ombor qiymati noaniq bo'lib qolgan.

**Phase 3 doirasida bajarilgan ishlar:**
- **Yagona Inventory Ledger Arxitekturasi (`src/lib/ledger/ledgerEngine.ts`):** Faqat append-only (faqat qo'shiladigan), o'zgartirib bo'lmaydigan (immutable) va idempotent tranzaksiyalar registri ishlab chiqildi.
- **Deterministik FIFO Dvigateli (`src/lib/ledger/fifoLedgerEngine.ts`):** Partiyalarning jismoniy miqdorlarini bazada buzmasdan, xronologik partiyalar bo'yicha sarfni hisoblaydigan va isbotlanmagan tannarxlar uchun qat'iy halol `null` qiymat beruvchi algoritm yaratildi.
- **Product Identity Resolution (`src/lib/ledger/productMapping.ts`):** Xomashyolar, yarim tayyor va tayyor mahsulotlar, qadoqlar va kimyoviy moddalar uchun 12 ta kanonik mahsulot va barcha variantlar taksonomiyasi rasmiylashtirildi. Xom Aysberg va tozalangan Aysberg bargi (`aysberg_leaf`) qat'iy ajratildi.
- **Warehouse Identity Resolution (`src/lib/ledger/warehouseMapping.ts`):** 1-ombor (xomashyo) va 2-ombor (tayyor mahsulot) aniqlandi; mavjud jadvallardagi `warehouseId` yetishmasligi halol `AMBIGUOUS` deb belgilandi.
- **Historical Backfill Dry-Run (`docs/inventory-phase3/backfill-dryrun.json`):** 1,576 ta kirim, 451 ta chiqim va 2,399 ta akt xavfsiz tahlil qilindi. 1,406 ta harakat `READY` holatiga keltirildi; Oq karam bo'yicha 12 ta kunda jami **678.7 kg** izohlanmagan yo'qotish aniqlandi.
- **Data Reconciliation Center (`src/app/(dashboard)/admin/reconciliation/page.tsx`):** Tafovutlarni tekshirish, nazorat qilish va tuzatish prototipi yaratildi.
- **Shadow Calculations (`docs/inventory-phase3/shadow-comparison.json`):** Bugun, oy va yil kesimida Phase 2 hujjatli hisoblash bilan Phase 3 Yagona Ledger hisob-kitoblari parallel taqqoslandi.
- **Avtomatlashtirilgan Testlar:** Phase 1/2 uchun 31 ta test, Phase 3 uchun 12 ta kompleks integratsion test to'liq muvaffaqiyatli o'tdi (jami 43/43 pass).

---

## 2. Mavjud Ombor Arxitekturasi Tahlili va Kamchiliklar

### 2.1. Eski Arxitekturaning Tuzilishi
Hozirgi tizimda ombor harakatlari bir nechta mustaqil modullarda saqlanadi:
- `ShopArrival`: Sexga qabul qilingan xomashyolar (nomlanishi erkin matn, `nomenclature`, `warehouseId` yo'q).
- `ShopExpense`: Kunlik hisobotlar, ishlab chiqarishga chiqim va tayyor mahsulotlar (JSON `balances`, `materials` maydonlarida).
- `IncomingRawMaterialAct`: Qabul qilish va sifat aktlari (narx `pricePerKg` shu yerda saqlanadi).
- `InventoryBatch`: Qoldiq partiyalari. `fifoSync.ts` tomonidan har kuni qayta yozilib turgan.
- `InventoryTransaction`: 0 ta yozuv (bo'sh qolgan, real harakatlar yozilmagan).

### 2.2. Asosiy Muammolar va Ularning Oqibatlari
| Muammo | Asl Sabab | Oqibati |
| --- | --- | --- |
| Partiyalarni qayta yozish | `fifoSync.ts` snapshot qoldig'ini olib, partiyalarni o'chirib yangidan yaratgan | Tarixiy partiyalarning FIFO oqimi yo'qolgan; qaysi partiya qachon sarflangani isbotlanmaydi. |
| Ikki tomonlama ma'lumot manbasi | `ShopArrival` va `IncomingRawMaterialAct` alohida saqlangan | Bir kirim uchun 2 xil raqam paydo bo'lish xavfi (akt va qabulxona jurnali). |
| Boshlang'ich qoldiq uzilishi | DBda rasmiy boshlang'ich balans yo'q | Yillik qoldiq va ombor qiymati noma'lum (`null`). |
| Oq karam tafovuti | 12 ta kunlik `ShopExpense` da `start + in - expense != end` | Jami **678.7 kg** karam hisobotlarda yo'qolgan yoki ortiqcha yozilgan. |

---

## 3. Yangi Yagona Ledger Arxitekturasi (Unified Inventory Ledger)

### 3.1. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    PRODUCT ||--o{ INVENTORY_LEDGER_ENTRY : "tracks"
    WAREHOUSE ||--o{ INVENTORY_LEDGER_ENTRY : "stores in"
    INVENTORY_BATCH ||--o{ INVENTORY_LEDGER_ENTRY : "links to"
    INVENTORY_LEDGER_ENTRY ||--o{ FIFO_ALLOCATION : "source / consumed"
    INVENTORY_RECONCILIATION_ITEM ||--o{ INVENTORY_LEDGER_ENTRY : "resolves"

    INVENTORY_LEDGER_ENTRY {
        string id PK
        int sequenceNumber UK
        string canonicalProductId
        int productId FK
        int warehouseId FK
        string movementType
        decimal quantity
        string unit
        decimal unitCost
        decimal totalValue
        string sourceDocType
        string sourceDocId
        string idempotencyKey UK
        string status
        string reversesEntryId FK
        datetime effectiveDate
        datetime createdAt
    }

    FIFO_ALLOCATION {
        string id PK
        string issueEntryId FK
        string receiptEntryId FK
        decimal allocatedQuantity
        decimal unitCost
        decimal totalAllocatedValue
        datetime allocatedAt
    }

    INVENTORY_RECONCILIATION_ITEM {
        string id PK
        string issueType
        string severity
        string canonicalProductId
        string date
        decimal discrepancyKg
        string status
        string resolutionAction
        string auditNotes
    }

    INVENTORY_STOCKTAKE {
        string id PK
        string stocktakeNumber UK
        int warehouseId FK
        datetime stocktakeDate
        string status
        string notes
    }
```

### 3.2. Tranzaksiya Hayotiy Sikli (Transaction Lifecycle)

```mermaid
flowchart TD
    A["Hujjat yaratildi (Kirim / Chiqim / Transfer)"] --> B{"Idempotency Key tekshiruvi"}
    B -- "Mavjud (Dublikat)" --> C["409 Conflict: DUPLICATE_IDEMPOTENCY rad etiladi"]
    B -- "Yangi kalit" --> D{"Tasdiqlash (Approval) holati"}
    D -- "Qoralama / Rad etilgan" --> E["Status: PENDING / REJECTED (Ombor harakati yo'q)"]
    D -- "Tasdiqlangan" --> F{"Mahsulot va Ombor tekshiruvi"}
    F -- "Noma'lum mahsulot" --> G["Reconciliation Item yaratiladi (AUDIT)"]
    F -- "Validatsiya muvaffaqiyatli" --> H["Status: POSTED Ledger yozuvi kiritiladi"]
    H --> I{"Harakat turi"}
    I -- "Kirim (RECEIPT)" --> J["Yangi FIFO Lot shakllanadi (unitCost bilan)"]
    I -- "Chiqim (ISSUE)" --> K["FIFO Engine: Eng eski partiyalardan taqsimlanadi"]
    K --> L{"Qoldiq yetarlimi?"}
    L -- "Yetarli" --> M["FIFO_ALLOCATION yozuvlari bog'lanadi"]
    L -- "Qoldiq yetarli emas" --> N["FIFO_SHORTFALL signali + Manfiy qoldiq saqlanadi"]
    H --> O{"Hujjat bekor qilindimi (Storno)?"}
    O -- "Ha" --> P["REVERSAL tranzaksiyasi yaratiladi (Asliga tegilmaydi)"]
```

---

## 4. 12 Xil Harakat Turlari (Movement Types) Spesifikatsiyasi

| № | Harakat turi (`MovementType`) | Yo'nalish | Qoldiq ta'siri | Narx manbasi | Asos hujjat |
|---|---|---|---|---|---|
| 1 | `PURCHASE_RECEIPT` | Kirim | `+` (Musbat) | `IncomingRawMaterialAct.pricePerKg` | `ShopArrival` / `IncomingRawMaterialAct` |
| 2 | `PRODUCTION_ISSUE` | Chiqim | `-` (Manfiy) | FIFO xronologik partiya tannarxi | `ShopExpense` (Tasdiqlangan hisobot) |
| 3 | `KITCHEN_ISSUE` | Chiqim | `-` (Manfiy) | FIFO xronologik partiya tannarxi | `balances.kitchen` |
| 4 | `TRANSFER_OUT` | Chiqim | `-` (Manfiy) | Jo'natuvchi ombor FIFO tannarxi | `StockTransfer` |
| 5 | `TRANSFER_IN` | Kirim | `+` (Musbat) | Jo'natuvchi ombor FIFO tannarxi | `StockTransfer` |
| 6 | `STOCKTAKE_SURPLUS` | Kirim | `+` (Musbat) | Oxirgi tasdiqlangan partiya narxi | `InventoryStocktake` |
| 7 | `STOCKTAKE_DEFICIT` | Chiqim | `-` (Manfiy) | FIFO tannarxi | `InventoryStocktake` |
| 8 | `RETURN_TO_SUPPLIER` | Chiqim | `-` (Manfiy) | Asl kirim partiyasi tannarxi | Qaytarish dalolatnomasi |
| 9 | `REVERSAL` (Storno) | Kompensatsiya | Qarama-qarshi | Bekor qilinayotgan yozuv qiymati | Audit / Administrator storno hujjati |
| 10 | `SCRAP_WASTE` | Chiqim | `-` (Manfiy) | FIFO tannarxi | `ExecutiveWastageLog` |
| 11 | `SORTING_LOSS` | Chiqim | `-` (Manfiy) | FIFO tannarxi | Saralash dalolatnomasi |
| 12 | `ADJUSTMENT` | Tuzatish | `+/-` | Tasdiqlangan audit qiymati | Bosh buxgalter tasdiqlagan akt |

---

## 5. Deterministik FIFO Hisoblash Mexanizmi

### 5.1. Qoidalar va Matematik Cheklovlar
1. **Zero Batch Overwrite:** `InventoryBatch` qoldiqlari hech qachon avtomatik qayta yozilmaydi. Qoldiqlar har doim `Sum(PURCHASE_RECEIPT) - Sum(ISSUES)` ko'rinishida ledger yozuvlaridan hisoblanadi.
2. **Xronologik Lot Oqimi:** Chiqim ro'yxatga olinganda avval eng eski sana va eng kichik `sequenceNumber` ga ega partiya tanlanadi.
3. **Halol `null` Qoidasi:** Agar partiyaning asl kirim aktida narx ko'rsatilmagan bo'lsa yoki partiya bog'lanishi noaniq bo'lsa, ushbu partiya narxi `null` bo'ladi. Hech qanday fallback, o'rtacha narx yoki soxta qiymat ishlatilmaydi. Birorta partiya narxi `null` bo'lsa, jami ombor qiymati ham `null` qaytariladi.
4. **Manfiy Qoldiqni Yashirmaslik:** `Math.max(0, ...)` qat'iyan taqiqlangan. Agar chiqim kirimdan oshib ketsa, qoldiq manfiy ko'rsatiladi va `FIFO_SHORTFALL` muammosi qayd etiladi.

---

## 6. Mahsulot va Ombor Moslashtirish Hisobotlari (Mapping Reports)

### 6.1. Product Mapping Matrix
`src/lib/ledger/productMapping.ts` asosida:
- **Xomashyo Aysberg (`aysberg`):** IDlar: 217, 227, 228, 230, 299.
- **Aysberg Bargi (`aysberg_leaf`):** Tayyor/yarim tayyor mahsulot sifatida alohida ajratilgan. Xomashyo bilan aralashmaydi.
- **Pomidor (`tomato`):** IDlar: 216, 226, 229.
- **Oq boshli karam (`cabbage`):** ID: 233 (`PRD-КАПУ-370`).
- **Qadoqlar va Kimyo:** `pkg_bag_iceberg`, `pkg_sticker_labels`, `box_corrugated`, `hypochlorite_chlorine`, `chem_suma_bac` alohida ikkilamchi toifalarga ajratilgan.

### 6.2. Warehouse Mapping Matrix
`src/lib/ledger/warehouseMapping.ts` asosida:
- **1-Ombor (`Asosiy Xomashyo Ombori №1`):** Sovutgichli xomashyo ombori (0°C — 4°C).
- **2-Ombor (`Tayyor Mahsulotlar Ombori №2`):** Tayyor salatlar va jo'natish ombori.
- **Schema Limitation:** Tarixiy `ShopArrival` va `ShopExpense` jadvallarida `warehouseId` bo'lmagani sababli, tarixiy harakatlar `AMBIGUOUS` (taxminiy 1-ombor) deb belgilangan. Yangi sxemada `warehouseId` majburiy (NOT NULL) qilinadi.

---

## 7. Tarixiy Backfill Dry-Run Natijalari

`docs/inventory-phase3/backfill-dryrun.json` asosidagi haqiqiy dalillar:
- **Jami tahlil qilingan operatsiyalar:** 2,027 ta (1,576 ta kirim, 451 ta chiqim).
- **Muvaffaqiyatli tayyor (`READY`):** 1,406 ta (Jami 941,001.25 kg xomashyo).
- **Tasdiqlanmagan (`UNAPPROVED`):** 348 ta (Ko'rib chiqish talab etiladi).
- **Tannarxi noma'lum (`MISSING_COST`):** 250 ta (Halol `null`).
- **Dublikat ehtimoli (`DUPLICATE_CANDIDATE`):** 8 ta (Bir xil sana, partiya va miqdor).
- **Noaniq moslik (`AMBIGUOUS_MATCH`):** 15 ta.
- **Balans tafovuti (`BALANCE_MISMATCH`):** 12 ta.

### 7.1. Oq Boshli Karam (Cabbage) — 678.7 kg Tafovut Reestri
Tizim 12 ta kunlik hujjatda kiritilgan qoldiq bilan haqiqiy harakatlar o'rtasida 678.7 kg tafovut borligini aniqladi:
1. `2026-07-22` (ShopExpense #2637): Farq: **65.0 kg**
2. `2026-07-23` (ShopExpense #2638): Farq: **64.0 kg**
3. `2026-07-28` (ShopExpense #2643): Farq: **88.0 kg**
4. `2026-08-04` (ShopExpense #2650): Farq: **51.0 kg**
5. `2026-08-11` (ShopExpense #2657): Farq: **100.0 kg**
6. `2026-08-18` (ShopExpense #2664): Farq: **66.0 kg**
7. `2026-08-25` (ShopExpense #2671): Farq: **62.0 kg**
8. `2026-09-01` (ShopExpense #2678): Farq: **62.0 kg**
9. `2026-09-09` (ShopExpense #2686): Farq: **60.0 kg**
10. `2026-09-24` (ShopExpense #2701): Farq: **15.2 kg**
11. `2026-09-30` (ShopExpense #2707): Farq: **20.5 kg**
12. `2026-11-18` (ShopExpense #3238): Farq: **25.0 kg**
**JAMI TAFOVUT:** **678.7 kg**. Ushbu miqdor avtomatik yashirilmagan, Reconciliation Center ga audit elementi sifatida joylashtirilgan.

---

## 8. Data Reconciliation Center (Tafovutlar Markazi)

- **API Endpoint:** `src/app/api/admin/reconciliation/route.ts` (GET & POST).
- **Frontend Interfeys:** `src/components/admin/ReconciliationCenter.tsx` va `src/app/(dashboard)/admin/reconciliation/page.tsx`.
- **Imkoniyatlar:**
  - Barcha tafovutlarni darajasi bo'yicha saralash (`CRITICAL`, `WARNING`, `INFO`).
  - Karam bo'yicha 678.7 kg tafovutni ko'rish va har bir kunlik hisobotni tekshirish.
  - Bir tugma bilan Storno yoki qayta ko'rib chiqish statusini berish.
  - Excel/CSV formatida audit dalolatnomasini yuklab olish.

---

## 9. Shadow Calculation Taqqoslash Natijalari

`docs/inventory-phase3/shadow-comparison.json` tahlili:
- **Bugungi kun (`today`):** 
  - Karam, Aysberg va Pomidor bo'yicha kirim va chiqim oqimlari Phase 2 va Phase 3 da 100% mos.
  - Boshlang'ich qoldiq dalillanmagani sababli ikkala tizimda ham qat'iy `null` saqlangan.
  - Karam bo'yicha yakuniy qoldiq Phase 3 da `95,022.9 kg` (barcha 12 kunlik farqlar izohlangan holda).
- **Yillik davr (`year`):**
  - Tarixiy boshlang'ich qoldiq yo'qligi sababli umumiy yillik qiymat Phase 3 da halol `null` qilib belgilangan.

---

## 10. Test Natijalari

1. **Phase 1 va Phase 2 Regressiya Testlari (`npm run test:inventory`):**
   - 31 ta testning barchasi 100% muvaffaqiyatli o'tdi (0 xato).
2. **Phase 3 Unified Ledger Testlari (`npm run test:inventory-phase3`):**
   - 12 ta testning barchasi 100% muvaffaqiyatli o'tdi (0 xato):
     - Kirimda posted yozuv yaratilishi: OK
     - Eng eski partiyadan FIFO taqsimoti: OK
     - Idempotency dublikat blokirovkasi: OK
     - Manfiy qoldiq tashxisi: OK
     - Storno/Reversal yozuvi: OK
     - Narxsiz partiyada halol null: OK
     - Aysberg bargi va xomashyo ajratilishi: OK
     - Ombor schema limitation (AMBIGUOUS): OK
     - Transfer dual-leg tafovuti: OK
     - 2,027 operatsiya backfill dry-run: OK
     - Shadow comparison: OK
3. **Statik Tip Tekshiruvi (`tsc --noEmit`):**
   - 0 ta xatolik, to'liq TypeScript kompyutatsiyasi.

---

## 11. Production Migratsiya Rejasi (14 Qadam)

1. **Qadam 1:** Production bazasining to'liq zaxira nusxasini olish (`pg_dump`).
2. **Qadam 2:** Yangi jadvallarni yaratish DDL skriptini bajarish (`prisma/migrations/phase3_proposal/migration.sql`). Mavjud jadvallarga tegilmaydi!
3. **Qadam 3:** `Product` va `Warehouse` jadvallariga indekslar qo'shish.
4. **Qadam 4:** Bosh buxgalter va direktor tomonidan tasdiqlangan boshlang'ich qoldiqlarni (Opening Stocktake) rasmiy akt bilan kiritish.
5. **Qadam 5:** Tarixiy `ShopArrival` lardan `PURCHASE_RECEIPT` yozuvlarini ledgerga backfill qilish (faqat `READY` statusdagilar).
6. **Qadam 6:** Tarixiy `ShopExpense` lardan `PRODUCTION_ISSUE` va `KITCHEN_ISSUE` yozuvlarini kiritish.
7. **Qadam 7:** Oq karamning 678.7 kg tafovutini `InventoryReconciliationItem` sifatida ro'yxatga olish.
8. **Qadam 8:** FIFO dvigatelini ishga tushirib, barcha partiyalarga `FifoAllocation` yaratish.
9. **Qadam 9:** Shadow rejimida 72 soat davomida yangi kirim va chiqimlarni parallel ravishda ikkala tizimga yozish.
10. **Qadam 10:** Direktor va Omborxona boshlig'i ishtirokida jismoniy inventarizatsiya o'tkazish.
11. **Qadam 11:** Inventarizatsiya natijalarini `STOCKTAKE_SURPLUS` / `STOCKTAKE_DEFICIT` sifatida ledgerga joylash.
12. **Qadam 12:** Frontend ombor interfeyslarini yangi Ledger API ga ulash.
13. **Qadam 13:** Eski `fifoSync.ts` avtomatik qayta yozish skriptini butunlay to'xtatish va o'chirish.
14. **Qadam 14:** Audit monitoringini faollashtirish va tizimni to'liq yangi rejimga o'tkazish.

---

## 12. Rollback (Orqaga Qaytish) Rejasi

Agar migratsiya jarayonida kutilmagan to'xtash yoki xatolik yuz bersa:
1. Yangi jadvallar (`InventoryLedgerEntry`, `FifoAllocation`, `InventoryReconciliationItem`, `InventoryStocktake`) mavjud tizim jadvallariga bevosita bog'lanmaganligi sababli, ishlab chiqarish jarayoni to'xtamaydi.
2. Rollback buyrug'i:
   ```sql
   DROP TABLE IF EXISTS "FifoAllocation" CASCADE;
   DROP TABLE IF EXISTS "InventoryLedgerEntry" CASCADE;
   DROP TABLE IF EXISTS "InventoryReconciliationItem" CASCADE;
   DROP TABLE IF EXISTS "InventoryStocktake" CASCADE;
   ```
3. Tizim avtomatik ravishda Phase 2 xavfsiz o'qish (read-only) rejimida ishlashni davom ettiradi. Hech qanday ma'lumot yo'qotilmaydi.

---

## 13. O'zgartirilgan va Yaratilgan Fayllar Ro'yxati

1. `src/lib/ledger/types.ts` — Ledger, FIFO va Reconciliation domen tiplari.
2. `src/lib/ledger/productMapping.ts` — Mahsulot identifikatsiyasi va kanonik taksonomiya.
3. `src/lib/ledger/warehouseMapping.ts` — Omborlar mosligi va transfer nazorati.
4. `src/lib/ledger/fifoLedgerEngine.ts` — Deterministik FIFO hisoblash dvigateli.
5. `src/lib/ledger/ledgerEngine.ts` — Yagona append-only ledger ombori va storno mexanizmi.
6. `src/lib/ledger/backfillDryRun.ts` — 2,027 ta tarixiy operatsiyani tahlil qiluvchi dry-run moduli.
7. `src/lib/ledger/shadowCalculator.ts` — Phase 2 va Phase 3 parallel taqqoslash kalkulyatori.
8. `prisma/schema.phase3.proposal.prisma` — Tavsiya etilgan kengaytirilgan Prisma sxemasi.
9. `prisma/migrations/phase3_proposal/migration.sql` — PostgreSQL DDL migratsiya skripti.
10. `src/app/api/admin/reconciliation/route.ts` — Tafovutlar markazi API marshruti.
11. `src/components/admin/ReconciliationCenter.tsx` — Tafovutlar markazi interfeysi.
12. `src/app/(dashboard)/admin/reconciliation/page.tsx` — Tafovutlar markazi sahifasi.
13. `src/app/(dashboard)/products/page.tsx` — Mahsulotlar jadvalida badge larning bitta qatorda qat'iy turishini ta'minlash (responsiveness fix).
14. `scripts/inventory-audit-source.ts` — Baza o'qish tranzaksiyasi timeoutini 300 soniyaga oshirish.
15. `scripts/inventory-phase3-generate.ts` — Phase 3 JSON dalillarini avtomatik generatsiya qilish skripti.
16. `scripts/inventory-phase3.test.ts` — 12 ta integratsion test to'plami.
17. `docs/inventory-phase3/backfill-dryrun.json` — Dry-run tahlili natijalari (700 KB).
18. `docs/inventory-phase3/product-mapping.json` — Kanonik mahsulotlar matritsasi.
19. `docs/inventory-phase3/warehouse-mapping.json` — Omborlar matritsasi.
20. `docs/inventory-phase3/shadow-comparison.json` — Shadow taqqoslash natijalari.
21. `docs/inventory-phase3/PHASE3_AUDIT.md` — Ushbu to'liq audit hujjati.

---

## 14. Biznes Tomonidan Tasdiqlanishi Kerak Bo'lgan Masalalar

1. **Oq karam bo'yicha 678.7 kg tafovut:** 12 ta kunda yuzaga kelgan tafovutni tabiiy chiqindi/yo'qotish (`SCRAP_WASTE`) sifatida hisobdan chiqarish yoki moddiy javobgar shaxslardan izoh talab qilish.
2. **2026-yil 1-yanvar holatiga Boshlang'ich Qoldiq:** Bosh buxgalteriya tomonidan tasdiqlangan rasmiy boshlang'ich qoldiq hujjati kiritilishi shart.
3. **Narxsiz 250 ta partiya:** Ushbu partiyalar bo'yicha ta'minot bo'limi tomonidan rasmiy kirim schyot-fakturalari taqdim etilishi kerak.
4. **8 ta dublikat kirim nomzodlari:** Ta'minotchi bilan solishtirma dalolatnoma (sverka) tuzish.

---

## 15. Productionga O'tish Uchun Qabul Qilish Mezonlari (Acceptance Criteria)

- [x] Mavjud Phase 1 va Phase 2 tuzatishlari to'liq saqlangan.
- [x] Production ma'lumotlar bazasiga tegilmagan va ma'lumotlar buzilmagan.
- [x] Yagona Inventory Ledger arxitekturasi va domen modellari tayyor.
- [x] Har bir harakat manba hujjatiga idempotent kalit bilan bog'langan.
- [x] FIFO dvigateli partiyalarni qayta yozmasdan xronologik hisoblaydi.
- [x] Noma'lum tannarxlar soxtalashtirilmasdan halol `null` qilib belgilangan.
- [x] Product va Warehouse mapping matritsalari to'liq shakllantirilgan.
- [x] 2,027 ta tarixiy operatsiya bo'yicha backfill dry-run bajarilgan.
- [x] Reconciliation Center prototipi tayyorlangan.
- [x] Shadow calculation parallel hisob-kitoblari yakunlangan.
- [x] Barcha testlar (31 + 12 = 43 ta) 100% muvaffaqiyatli bajarilgan.
- [x] 14 qadamli migratsiya va xavfsiz rollback rejasi ishlab chiqilgan.
- [x] Mahsulotlar sahifasida (`/products`) Kod va Kategoriya badgelari bir qatorda chiroyli turishi ta'minlangan.
