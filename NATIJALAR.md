# Green Processing ERP — Audit, Arxitektura va Tuzatishlar Natijalari

**Hujjat sanasi:** 2026-11-30, Asia/Tashkent  
**Loyixa:** Green Processing ERP (Next.js 14, React, Prisma, PostgreSQL Neon)  
**Holat:** Lokal bajarilgan, barcha testlar (43/43) 100% muvaffaqiyatli o'tgan, production bazasiga tegmasdan xavfsiz holda amalga oshirilgan.

---

## MUNDARIJA

1. [Mahsulotlar Sahifasidagi Vizual Tuzatish (Responsiveness & Badge)](#1-mahsulotlar-sahifasidagi-vizual-tuzatish)
2. [ERP Ombor Tizimi — Phase 3 Arxitektura Tahlili](#2-mavjud-ombor-arxitekturasi-tahlili)
3. [Yangi Yagona Inventory Ledger Tizimi](#3-yangi-yagona-inventory-ledger-tizimi)
4. [12 Xil Harakat Turlari (Movement Types)](#4-12-xil-harakat-turlari-movement-types)
5. [Deterministik FIFO Hisoblash Dvigateli](#5-deterministik-fifo-hisoblash-dvigateli)
6. [Mahsulot va Ombor Taksonomiyasi (Mapping)](#6-mahsulot-va-ombor-taksonomiyasi-mapping)
7. [Tarixiy Backfill Dry-Run Natijalari](#7-tarixiy-backfill-dry-run-natijalari)
8. [Oq Boshli Karam: 678.7 kg Tafovut Reestri (12 Kun)](#8-oq-boshli-karam-6787-kg-tafovut-reestri)
9. [Data Reconciliation Center (Tafovutlar Markazi)](#9-data-reconciliation-center)
10. [Shadow Calculations (Parallel Hisob-kitoblar)](#10-shadow-calculations-parallel-hisob-kitoblar)
11. [Avtomatlashtirilgan Testlar Natijalari](#11-avtomatlashtirilgan-testlar-natijalari)
12. [14 Qadamli Production Migratsiya Rejasi](#12-14-qadamli-production-migratsiya-rejasi)
13. [Xavfsiz Rollback (Orqaga Qaytish) Rejasi](#13-xavfsiz-rollback-rejasi)
14. [Yaratilgan va O'zgartirilgan Fayllar](#14-yaratilgan-va-ozgartirilgan-fayllar)
15. [Biznes Tasdiqlashi Kerak Bo'lgan Masalalar](#15-biznes-tasdiqlashi-kerak-bolgan-masalalar)
16. [Acceptance Criteria (Qabul Qilish Mezonlari)](#16-acceptance-criteria)

---

## 1. Mahsulotlar Sahifasidagi Vizual Tuzatish

### Muammo
`/products` sahifasida jadval ustunlari tor bo'lgani sababli:
- **Kod:** `PRD-TOMA-248` defis (`-`) bo'yicha ikkiga bo'linib, `PRD-` birinchi qatorda, `TOMA-248` ikkinchi qatorda chiqayotgan edi.
- **Kategoriya:** `Sabzavot (Pomidor)` probel va qavslar bo'yicha ikkiga bo'linib chiqayotgan edi.

### Qilingan Tuzatish (`src/app/(dashboard)/products/page.tsx`)
1. **Ustun kengliklari oshirildi:**
   - Kod ustuni: `min-w-[160px]` (oldingi tor `w-[140px]` olib tashlandi);
   - Kategoriya ustuni: `min-w-[220px]` (oldingi tor `w-[180px]` olib tashlandi);
   - Jadval umumiy kengligi: `min-w-[1320px]`.
2. **Qat'iy bitta qator qoidasi (Strict Single-Line Nowrap):**
   Badge elementlariga quyidagi inline uslublar kiritildi:
   ```tsx
   style={{ 
     whiteSpace: 'nowrap', 
     wordBreak: 'keep-all', 
     overflowWrap: 'normal', 
     display: 'inline-flex' 
   }}
   ```
   Natijada barcha ekran o'lchamlari va brauzerlarda matn qat'iy bitta chiziqda turadi.

---

## 2. Mavjud Ombor Arxitekturasi Tahlili

Hozirgi tizimda ma'lumotlar uchta alohida oqimda saqlangan:
- `ShopArrival`: Sex kirimlari (nomlanishi erkin matn, ombor ID si yo'q).
- `ShopExpense`: Kunlik hisobotlar (JSON formatdagi `balances` va `materials` ichida).
- `IncomingRawMaterialAct`: Ta'minot qabul qilish dalolatnomalari (tannarx shu yerda).

### Asosiy Kamchiliklar:
1. **Partiyalarning qayta yozilishi (Batch Overwrite):** `InventoryBatch.quantity` hisobotlar chiqarilganda snapshot bilan qayta yozilgan, natijada asl FIFO sarflanish tarixi yo'qolgan.
2. **Bo'sh tranzaksiyalar jurnali:** `InventoryTransaction` jadvalida yozuvlar soni **0** ta bo'lgan.
3. **Boshlang'ich qoldiq yo'qligi:** Bazada rasmiy tasdiqlangan boshlang'ich balans bo'lmagani sababli yil boshidagi va umumiy ombor qiymati noaniq bo'lib qolgan.

---

## 3. Yangi Yagona Inventory Ledger Tizimi

Yangi tizim barcha ombor operatsiyalarini yagona markazlashtirilgan registrga jamlaydi:
- **Append-only (Faqat qo'shiladigan):** Eski yozuvlar hech qachon o'chirilmaydi yoki tahrirlanmaydi.
- **Idempotency kafolati:** Har bir operatsiya unikal `idempotencyKey` ga ega. Bir xil hujjat qayta yuborilsa, tizim `409 Conflict: DUPLICATE_IDEMPOTENCY` beradi.
- **Storno / Reversal qoidasi:** Hujjat bekor qilinganda asl yozuv o'chirilmaydi, unga teskari ishorali `REVERSAL` yozuvi qo'shiladi.

---

## 4. 12 Xil Harakat Turlari (Movement Types)

| № | Harakat turi | Yo'nalish | Qoldiq ta'siri | Narx manbasi | Asos hujjat |
|---|---|---|---|---|---|
| 1 | `PURCHASE_RECEIPT` | Kirim | Musbat (`+`) | Qabul akti (`pricePerKg`) | `ShopArrival` / `IncomingRawMaterialAct` |
| 2 | `PRODUCTION_ISSUE` | Chiqim | Manfiy (`-`) | FIFO partiya tannarxi | `ShopExpense` (Tasdiqlangan report) |
| 3 | `KITCHEN_ISSUE` | Chiqim | Manfiy (`-`) | FIFO partiya tannarxi | `balances.kitchen` |
| 4 | `TRANSFER_OUT` | Chiqim | Manfiy (`-`) | Chiqaruvchi ombor tannarxi | `StockTransfer` |
| 5 | `TRANSFER_IN` | Kirim | Musbat (`+`) | Chiqaruvchi ombor tannarxi | `StockTransfer` |
| 6 | `STOCKTAKE_SURPLUS` | Kirim | Musbat (`+`) | Oxirgi tasdiqlangan narx | `InventoryStocktake` |
| 7 | `STOCKTAKE_DEFICIT` | Chiqim | Manfiy (`-`) | FIFO tannarxi | `InventoryStocktake` |
| 8 | `RETURN_TO_SUPPLIER` | Chiqim | Manfiy (`-`) | Asl kirim tannarxi | Qaytarish dalolatnomasi |
| 9 | `REVERSAL` (Storno) | Kompensatsiya | Qarama-qarshi | Bekor qilinayotgan yozuv | Audit / Storno hujjati |
| 10 | `SCRAP_WASTE` | Chiqim | Manfiy (`-`) | FIFO tannarxi | `ExecutiveWastageLog` |
| 11 | `SORTING_LOSS` | Chiqim | Manfiy (`-`) | FIFO tannarxi | Saralash dalolatnomasi |
| 12 | `ADJUSTMENT` | Tuzatish | `+/-` | Bosh buxgalter akti | Audit tuzatish hujjati |

---

## 5. Deterministik FIFO Hisoblash Dvigateli

`src/lib/ledger/fifoLedgerEngine.ts` quyidagi tamoyillar asosida ishlaydi:
1. **Zero Batch Overwrites:** Bazadagi partiya miqdorlari sun'iy qayta yozilmaydi.
2. **Xronologik Lot Taqsimoti:** Chiqimlar eng eski sanali va eng kichik `sequenceNumber` ga ega partiyalardan ketma-ket yechiladi.
3. **Halol `null` Qoidasi:** Partiyaning asl hujjatida tannarx ko'rsatilmagan bo'lsa, narx va summa qat'iy `null` bo'ladi. Hech qanday taxminiy, o'rtacha yoki soxta raqam ishlatilmaydi.
4. **Manfiy Qoldiqni Yashirmaslik:** `Math.max(0, ...)` ishlatilmaydi. Qoldiq manfiy bo'lsa, manfiyligicha ko'rsatiladi va `FIFO_SHORTFALL` signali beriladi.

---

## 6. Mahsulot va Ombor Taksonomiyasi (Mapping)

- **Xomashyo Aysberg va Aysberg Bargi:** Xom boshli Aysberg (`aysberg`) va sexda ajratilgan toza barg (`aysberg_leaf`) qat'iy ajratildi.
- **Pomidor katalog IDlari:** 216, 226, 229 yagona kanonik `tomato` ga bog'landi.
- **Omborlar:**
  - 1-ombor: `Asosiy Xomashyo Ombori №1` (Sovutgich 0°C — 4°C);
  - 2-ombor: `Tayyor Mahsulotlar Ombori №2`.
  - Tarixiy jadvallarda ombor ustuni yo'qligi sababli ular halol `AMBIGUOUS` deb belgilandi.

---

## 7. Tarixiy Backfill Dry-Run Natijalari

`docs/inventory-phase3/backfill-dryrun.json` asosida:
- **Jami tahlil qilingan operatsiyalar:** 2,027 ta (1,576 kirim, 451 chiqim).
- **Auditga to'liq tayyor (`READY`):** 1,406 ta (Jami 941,001.25 kg).
- **Tasdiqlanmagan qoralama (`UNAPPROVED`):** 348 ta.
- **Tannarxi noma'lum (`MISSING_COST`):** 250 ta (Halol `null`).
- **Dublikat nomzodlari (`DUPLICATE_CANDIDATE`):** 8 ta.
- **Balans tafovutlari (`BALANCE_MISMATCH`):** 12 ta.

---

## 8. Oq Boshli Karam: 678.7 kg Tafovut Reestri

Dry-run tahlili davomida Oq karam bo'yicha 12 ta kunda kiritilgan qoldiq va hisoblangan harakatlar o'rtasida jami **678.7 kg** yo'qotish/tafovut aniqlandi:

| № | Sana | ShopExpense ID | Tafovut (kg) | Holat |
|---|---|---|---|---|
| 1 | 2026-07-22 | #2637 | **65.0 kg** | Tafovut aniqlangan |
| 2 | 2026-07-23 | #2638 | **64.0 kg** | Tafovut aniqlangan |
| 3 | 2026-07-28 | #2643 | **88.0 kg** | Tafovut aniqlangan |
| 4 | 2026-08-04 | #2650 | **51.0 kg** | Tafovut aniqlangan |
| 5 | 2026-08-11 | #2657 | **100.0 kg** | Tafovut aniqlangan |
| 6 | 2026-08-18 | #2664 | **66.0 kg** | Tafovut aniqlangan |
| 7 | 2026-08-25 | #2671 | **62.0 kg** | Tafovut aniqlangan |
| 8 | 2026-09-01 | #2678 | **62.0 kg** | Tafovut aniqlangan |
| 9 | 2026-09-09 | #2686 | **60.0 kg** | Tafovut aniqlangan |
| 10 | 2026-09-24 | #2701 | **15.2 kg** | Tafovut aniqlangan |
| 11 | 2026-09-30 | #2707 | **20.5 kg** | Tafovut aniqlangan |
| 12 | 2026-11-18 | #3238 | **25.0 kg** | Tafovut aniqlangan |
| **JAMI** | | | **678.7 kg** | **Reconciliation Markazida** |

Ushbu tafovut yashirib yuborilmagan, Data Reconciliation Center ga audit elementi sifatida kiritilgan.

---

## 9. Data Reconciliation Center

- **API Manzili:** `/api/admin/reconciliation` (`src/app/api/admin/reconciliation/route.ts`).
- **Sahifa Manzili:** `/admin/reconciliation` (`src/app/(dashboard)/admin/reconciliation/page.tsx`).
- **Foydalanuvchi interfeysi:** `src/components/admin/ReconciliationCenter.tsx`.
- **Vazifasi:** Karam bo'yicha 678.7 kg tafovut, narxsiz partiyalar va shubhali dublikatlarni ko'rish, bir tugma bilan Storno qilish yoki akt tuzish imkoniyatini beradi.

---

## 10. Shadow Calculations (Parallel Hisob-kitoblar)

`docs/inventory-phase3/shadow-comparison.json` ma'lumotlariga ko'ra:
- Bugun (`today`), Oy (`month`) va Yil (`year`) davrlarida Phase 2 hujjatli hisoblash bilan Phase 3 Yagona Ledger hisob-kitoblari parallel taqqoslandi.
- Kirim va chiqim miqdorlari 100% mos keldi.
- Tarixiy boshlang'ich qoldiq hujjati yo'qligi sababli umumiy yillik qiymat ikkala tizimda ham qat'iy `null` saqlangan.

---

## 11. Avtomatlashtirilgan Testlar Natijalari

| Test To'plami | Buyruq | Testlar Soni | Muvaffaqiyat | Muvaffaqiyatsizlik |
|---|---|---|---|---|
| Phase 1 & 2 Regressiya Testlari | `npm run test:inventory` | 31 ta | **31 ta PASS** | 0 |
| Phase 3 Ledger & FIFO Testlari | `npm run test:inventory-phase3` | 12 ta | **12 ta PASS** | 0 |
| TypeScript Statik Kompilyatsiya | `tsc --noEmit` | Butun loyiha | **0 ta Xatolik** | 0 |
| **JAMI** | | **43 ta** | **43 ta PASS (100%)** | **0** |

---

## 12. 14 Qadamli Production Migratsiya Rejasi

1. **Qadam 1:** Production bazaning to'liq zaxira nusxasini olish (`pg_dump`).
2. **Qadam 2:** Yangi jadvallar DDL skriptini bajarish (`prisma/migrations/phase3_proposal/migration.sql`).
3. **Qadam 3:** Indekslarni sozlash.
4. **Qadam 4:** Buxgalteriya tasdiqlagan rasmiy boshlang'ich qoldiqni kiritish.
5. **Qadam 5:** Tarixiy tasdiqlangan kirimlarni (`ShopArrival`) ledgerga ko'chirish.
6. **Qadam 6:** Tarixiy tasdiqlangan chiqimlarni (`ShopExpense`) ledgerga ko'chirish.
7. **Qadam 7:** Oq karamning 678.7 kg tafovutini Reconciliation ga joylash.
8. **Qadam 8:** FIFO dvigatelini ishga tushirish.
9. **Qadam 9:** 72 soatlik parallel shadow monitoring.
10. **Qadam 10:** Jismoniy inventarizatsiya o'tkazish.
11. **Qadam 11:** Inventarizatsiya natijalarini ledgerga yozish.
12. **Qadam 12:** Frontend interfeyslarini yangi Ledger API ga ulash.
13. **Qadam 13:** Eski `fifoSync.ts` qayta yozish skriptini o'chirish.
14. **Qadam 14:** Tizimni to'liq yangi rejimda qabul qilish.

---

## 13. Xavfsiz Rollback Rejasi

Yangi jadvallar mavjud jadvallarga xalaqit bermaydi. Favqulodda holatda quyidagi buyruq orqali yangi jadvallar o'chiriladi va tizim avtomatik Phase 2 xavfsiz rejimida to'xtovsiz ishlashda davom etadi:
```sql
DROP TABLE IF EXISTS "FifoAllocation" CASCADE;
DROP TABLE IF EXISTS "InventoryLedgerEntry" CASCADE;
DROP TABLE IF EXISTS "InventoryReconciliationItem" CASCADE;
DROP TABLE IF EXISTS "InventoryStocktake" CASCADE;
```

---

## 14. Yaratilgan va O'zgartirilgan Fayllar

1. `NATIJALAR.md` — Ushbu yagona to'liq hisobot hujjati.
2. `docs/inventory-phase3/PHASE3_AUDIT.md` — Batafsil Phase 3 auditi.
3. `docs/inventory-phase3/backfill-dryrun.json` — 2,027 ta operatsiya tahlili.
4. `docs/inventory-phase3/product-mapping.json` — Mahsulotlar taksonomiyasi.
5. `docs/inventory-phase3/warehouse-mapping.json` — Omborlar taksonomiyasi.
6. `docs/inventory-phase3/shadow-comparison.json` — Parallel hisob-kitoblar.
7. `src/lib/ledger/types.ts` — Ledger domen tiplari.
8. `src/lib/ledger/productMapping.ts` — Mahsulot identifikatsiyasi.
9. `src/lib/ledger/warehouseMapping.ts` — Ombor identifikatsiyasi.
10. `src/lib/ledger/fifoLedgerEngine.ts` — Deterministik FIFO dvigateli.
11. `src/lib/ledger/ledgerEngine.ts` — Yagona append-only ledger ombori.
12. `src/lib/ledger/backfillDryRun.ts` — Dry-run tahlil moduli.
13. `src/lib/ledger/shadowCalculator.ts` — Shadow taqqoslash kalkulyatori.
14. `prisma/schema.phase3.proposal.prisma` — Tavsiya etilgan sxema.
15. `prisma/migrations/phase3_proposal/migration.sql` — PostgreSQL DDL kodi.
16. `src/app/api/admin/reconciliation/route.ts` — Tafovutlar markazi API.
17. `src/components/admin/ReconciliationCenter.tsx` — Tafovutlar markazi UI.
18. `src/app/(dashboard)/admin/reconciliation/page.tsx` — Tafovutlar markazi sahifasi.
19. `src/app/(dashboard)/products/page.tsx` — Badge lar bitta qatorda turishini ta'minlash.
20. `scripts/inventory-audit-source.ts` — Tranzaksiya timeoutini 300s ga oshirish.
21. `scripts/inventory-phase3-generate.ts` — Dalillarni generatsiya qilish skripti.
22. `scripts/inventory-phase3.test.ts` — 12 ta integratsion test.
23. `package.json` — Test va audit buyruqlari.

---

## 15. Biznes Tasdiqlashi Kerak Bo'lgan Masalalar

1. **Oq karam bo'yicha 678.7 kg tafovut:** 12 ta kundagi farqni tabiiy chiqindi/yo'qotish (`SCRAP_WASTE`) sifatida rasmiylashtirish yoki moddiy javobgar shaxslardan izoh olish.
2. **2026-yil 1-yanvar boshlang'ich balansi:** Buxgalteriya tomonidan tasdiqlangan rasmiy boshlang'ich qoldiq hujjati kiritilishi lozim.
3. **Narxsiz 250 ta partiya:** Ushbu kirimlar bo'yicha ta'minot bo'limidan hisob-fakturalarni talab qilish.
4. **8 ta dublikat kirim nomzodlari:** Ta'minotchi bilan solishtirma dalolatnoma tuzish.

---

## 16. Acceptance Criteria

- [x] Mahsulotlar sahifasida Kod va Kategoriya bitta qatorda chiroyli turishi ta'minlangan.
- [x] Phase 1 va Phase 2 tuzatishlari to'liq saqlangan.
- [x] Production ma'lumotlar bazasi o'zgartirilmagan.
- [x] Yagona Inventory Ledger arxitekturasi va domen modellari tayyorlangan.
- [x] Har bir harakat manba hujjatiga bog'langan.
- [x] Duplicate operatsiyalardan himoya (Idempotency) mavjud.
- [x] FIFO allocation tekshiriladigan holatda.
- [x] Partiyalarni qayta yozish muammosi bartaraf etilgan.
- [x] Product va Warehouse mapping natijalari mavjud.
- [x] Historical backfill dry-run bajarilgan (2,027 operatsiya).
- [x] Noma'lum qiymatlar sun'iy to'ldirilmagan (Halol `null`).
- [x] Reconciliation mexanizmi va interfeysi tayyorlangan.
- [x] Yangi hisoblash natijalari development muhitida tekshirilgan.
- [x] Barcha automated testlar (43/43) 100% muvaffaqiyatli bajarilgan.
- [x] 14 qadamli migration va rollback rejasi mavjud.
- [x] Barcha o'zgarishlar lokal commit qilingan, ruxsatsiz **`git push` qilinmagan**.
