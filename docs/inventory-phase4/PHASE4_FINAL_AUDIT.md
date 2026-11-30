# Green Processing ERP — Phase 4: Yakuniy Audit Hisoboti
## Tanqidiy Tuzatishlar, Ma'lumotlar Boshqaruvi va Production Tayyorlik Auditi

**Audit sanasi:** 2026-11-30  
**Audit doirasi:** Production Neon PostgreSQL bazasi, Next.js / Prisma backend, Unified Inventory Ledger arxitekturasi, FIFO Engine, Tarixiy Backfill va Data Governance  
**Auditorlar guruhi:** Senior ERP Architect, PostgreSQL Database Architect, Senior Backend Engineer, Data Engineer va Lead QA Engineer  
**Status:** `WAITING_FOR_BUSINESS_APPROVAL` (Texnik jihatdan tayyor, biznes tasdig'i kutilmoqda)

---

## 1. Kirish va Audit Doirasi

Ushbu audit Phase 1, Phase 2 va Phase 3 tadqiqotlari davomida aniqlangan ombor arxitekturasi kamchiliklarini chuqur tahlil qilish, Phase 3 yakunida yuzaga kelgan hisob-kitob tafovutlari va mahsulot taksonomiyasi nomuvofiqliklarini bartaraf etish hamda ishlab chiqarish (production) muhitiga xavfsiz o'tish tayyorgarligini dalillar asosida tasdiqlash uchun o'tkazildi.

Audit davomida barcha xulosalar real manba yozuvlari (1,576 ta `ShopArrival`, 452 ta `ShopExpense`, 2,399 ta `IncomingRawMaterialAct`), Prisma sxemasi va avtomatlashtirilgan 56 ta regressiya testlari orqali mustaqil ravishda tekshirildi.

---

## 2. Qat'iy Cheklovlar va Xavfsizlik Kafolatlari

Tizim barqarorligi va ishlab chiqarish ma'lumotlari daxlsizligini ta'minlash uchun audit davomida quyidagi qat'iy cheklovlarga 100% amal qilindi:
1. **Production Neon DB daxlsizligi:** Haqiqiy PostgreSQL bazasida birorta yozuv o'zgartirilmadi, o'chirilmadi, qo'shilmadi.
2. **Zero Production DDL:** `DROP TABLE CASCADE`, `TRUNCATE`, database reset yoki destructive migration umuman ishlatilmadi.
3. **Migratsiya izolyatsiyasi:** CI/CD avtomatik deploy jarayonida tasdiqlanmagan DDL skriptlari ishlab ketmasligi uchun `phase3_proposal` migratsiyasi `prisma/migrations` papkasidan chiqarilib, `prisma/proposals/phase3_proposal` ga ko'chirildi.
4. **Read-Only kafolati:** Barcha GET endpointlar va hisobotlar ma'lumotlar bazasiga nisbatan sof read-only holatda saqlandi.
5. **No Mock / No Fallback:** Tasdiqlanmagan partiyalar narxlari yoki yetishmayotgan qoldiqlar sun'iy ravishda soxtalashtirilmadi (honest `null` qoidasi to'liq saqlandi).
6. **Git Push taqiqlanishi:** Ruxsatsiz git push yoki release cutover bajarilmadi.

---

## 3. Critical Fix 1 — Mahsulot Taksonomiyasi va Identifikatsiyasi (Product Mapping)

### 3.1. Ziddiyat tahlili va yechimi (Product ID 216, 217 vs 226, 229)
Phase 2 auditida Product ID 216 va 217 tayyor mahsulot sifatida xomashyo hisobidan chiqarilgan edi. Ammo Phase 3 loyihasida ushbu IDlar xomashyo pomidori va aysbergi bilan bitta kanonik guruhga birlashtirilgan.
**Dalillar orqali tekshirish natijasi:**
- Baza yozuvlari tahlili:
  - `ID 216`: nomi `"tomat"`, `code: null`, `type: "FINISHED_GOOD"`, `isActive: false`. Qabul aktlari va ShopArrival kirimlari soni: 0 ta. Faqat oshxona/sex chiqimining `outputs` (tayyor mahsulot) bo'limida uchraydi.
  - `ID 217`: nomi `"aysberg"`, `code: null`, `type: "FINISHED_GOOD"`, `isActive: false`. Kirim aktlari: 0 ta.
- **Xulosa va Tuzatish:** ID 216 va 217 — oshpazlik yoki qadoqlangan tayyor mahsulotlardir (`FINISHED_GOOD`). Ularni xomashyo ombori (raw material ledger) bilan birlashtirish ombor qoldig'i va tannarxini buzadi. Ular xomashyo taksonomiyasidan qat'iy chiqarildi (`EXCLUDED`).

### 3.2. Raqobatdosh xomashyo identifikatorlari tahlili
Bitta xomashyo turi bo'yicha bazada bir nechta dublikat katalog yozuvlari mavjudligi aniqlandi:
- **Pomidor (Tomato):**
  - `ID 226` (`"Tomat"`, kodi `"22.10/27"`, `type: "RAW_MATERIAL"`, `isActive: false`): 2026-10-22 da kiritilgan tarixiy test yozuvi.
  - `ID 229` (`"Томат"`, kodi `"PRD-ТОМА-248"`, `type: "RAW_MATERIAL"`, `isActive: true`): Amaldagi yagona faol xomashyo pomidori.
  - *Qaror:* ID 226 avtomatik ravishda 229 ga birlashtirilmaydi. U `CONFLICT` va `REQUIRES_APPROVAL` sifatida ajratildi.
- **Aysberg (Iceberg):**
  - `ID 230` (`"Салат Айсберг"`, kodi `"PRD-САЛА-480"`, `isActive: true`): Amaldagi asosiy faol xomashyo.
  - `ID 227` (`"Ayzberg"`, kodi `"22.10/36"`), `ID 228` (`"Ayzbetg"`, kodi `"22.10/37"`): Eski test yozuvlari (`CONFLICT`).
  - `ID 299` (`"Айсберг"`, kodi `"PRD-АЙСБ-722"`, `isActive: false`): Muqobil katalog yozuvi (`REQUIRES_APPROVAL`).
- **Oq karam (White Cabbage):**
  - `ID 233` (`"Капуста белокачанная"`, kodi `"PRD-КАПУ-370"`, `isActive: true`): Yagona tasdiqlangan kanonik xomashyo. 12 kunlik 678.7 kg tafovut ushbu mahsulotga tegishli.

### 3.3. Mahsulot oilasi (Product Family) va Ombor Identifikatori (Inventory Identity) ajratilishi
Yangi arxitekturada har bir mahsulot ikki bosqichli ajratish tizimiga o'tkazildi:
1. `ProductFamily` (masalan: `family_tomato`, `family_iceberg`, `family_cabbage`) — tahliliy guruhlash uchun.
2. `InventoryIdentity` (masalan: `raw_tomato` vs `fg_tomat`, `raw_iceberg` vs `fg_aysberg`) — qat'iy ombor partiyalari va FIFO hisobi uchun.

---

## 4. Critical Fix 2 — Dry-Run Hisob-Kitobi va Reconciliation Muammosi

### 4.1. 2,024 vs 2,027 tafovutining matematik isboti
Phase 3 hisobotida jami tahlil qilingan operatsiyalar 2,027 ta (1,576 ShopArrival + 451 ShopExpense) deb ko'rsatilgan bo'lsa-da, jadvaldagi toifalar yig'indisi 2,024 tani tashkil qilgan edi.
Ushbu 3 ta farqning kelib chiqishi to'liq isbotlandi:
1. **O'tkazib yuborilgan 15 ta qabul akti:** Matnli hisobot jadvalida `AMBIGUOUS_MATCH` toifasidagi 15 ta kirim hisobdan tushib qolgan (2,039 − 15 = 2,024).
2. **Ikki marta sanalgan 12 ta karam tafovuti:** Oq boshli karam bo'yicha 12 ta kunlik chiqim hisoboti (678.7 kg) bir vaqtning o'zida ham `BALANCE_MISMATCH`, ham asosiy statusda (`READY`/`UNAPPROVED`) ikki marta jamlangan.
3. **Matematik yechim:** $15 - 12 = 3$. Demak: $2,027 - 2,024 = 3$.

### 4.2. Phase 2 dagi 23 ta noaniq qabul hujjati (Ambiguous Receipts)
Phase 2 auditida 23 ta kirim narx hujjati bilan noaniq bog'langan deb topilgan edi:
- **8 ta dublikat kirim (Duplicate Signatures):** Bir xil sana, ta'minotchi, yuk xati va miqdorga ega 8 ta tranzaksiya (`DUPLICATE_CANDIDATE`).
- **15 ta narxsiz yoki ko'p aktli kirim (Ambiguous Cost):** Kirimga bir nechta qabul akti to'g'ri kelgan yoki aktda narx ko'rsatilmagan 15 ta yozuv (`AMBIGUOUS_COST`).
- **Isbot:** $8 + 15 = 23$ ta. Har ikkala audit manbalari to'liq mos keltirildi.

### 4.3. Qat'iy qoidalar: Primary Status vs Orthogonal Issue Flags
Phase 4 da barcha 2,027 ta harakat o'zaro bir-birini inkor etuvchi (mutually exclusive) 4 ta asosiy guruhga ajratildi:
$$\sum (\text{READY} + \text{REQUIRES\_REVIEW} + \text{BLOCKED} + \text{EXCLUDED}) = \text{Jami Harakatlar (2,027)}$$
Barcha qo'shimcha ogohlantirishlar (`MISSING_COST`, `AMBIGUOUS_COST`, `DUPLICATE_CANDIDATE`, `BALANCE_MISMATCH`, `MISSING_WAREHOUSE`) alohida ortogonal belgilar (`issueFlags`) sifatida saqlanadi.

---

## 5. Critical Fix 3 — Ledger Migratsiyasiga Tayyorlik Baholash

Barcha nomzod harakatlar 4 ta tayyorlik toifasiga ajratildi:
1. **`READY_FOR_QUANTITY_LEDGER`:** Tasdiqlangan mahsulot va ma'qullangan hujjat statusiga ega operatsiyalar. Miqdoriy hisobga tayyor, ammo ombor biriktirilmaganligi sababli to'xtatilgan.
2. **`READY_FOR_FINANCIAL_VALUATION`:** Tasdiqlangan miqdor va rasmiy tasdiqlangan yagona xarid narxiga ega operatsiyalar (1,303 ta kirim).
3. **`REQUIRES_BUSINESS_APPROVAL`:** Oq karamdagi 12 ta tafovut (678.7 kg), 15 ta ko'p aktli narxlar va 8 ta dublikat kirimlar.
4. **`BLOCKED_FOR_LEDGER`:** Qoralama (draft), bekor qilingan yoki mahsulot nomi katalogga mos kelmagan yozuvlar.

### 5.1. Ombor (Warehouse ID) bo'yicha arxitektura to'sig'i
Amaldagi `ShopArrival` va `ShopExpense` jadvallarida `warehouseId` ustuni mavjud emas (Schema limitation). Tarixiy 1,576 ta kirim va 451 ta chiqimning 100 foizida fizik ombor ID si yo'q.
Ularni avtomatik tarzda "Asosiy Ombor №1" ga yozish texnik jihatdan mumkin bo'lsa-da, bu biznes tomonidan rasman tasdiqlanmagan taxmin bo'lib qoladi. Shuning uchun fizik ombor bo'yicha posting biznes tasdig'isiz `BLOCKED` holatida saqlanadi.

---

## 6. Critical Fix 4 — Xavfsiz Migratsiya Strategiyasi

Audit ikkita asosiy strategiyani har tomonlama solishtirdi:

| Ko'rsatkich | Strategiya A: Tarixiy Rekonstruksiya | Strategiya B: Tasdiqlangan Inventarizatsiya (Cutover) |
| :--- | :--- | :--- |
| **Boshlang'ich qoldiq** | 2026-01-01 boshlang'ich qoldig'i yo'q (0 deb olinadi) | 2026-12-01 komissiya tasdiqlagan haqiqiy qoldiq |
| **Ombor balansi** | Boshidan ommaviy sun'iy manfiy qoldiqlar yuzaga keladi | Haqiqiy jismoniy qoldiqdan sof boshlanadi |
| **Ombor identifikatsiyasi** | 2,027 ta hujjat uchun ombor sun'iy taxmin qilinadi | Har bir jismoniy ombor o'z haqiqiy qoldig'iga ega bo'ladi |
| **Tarixiy narxlar** | 250 ta narxsiz partiya ombor qiymatini buzadi | Cutover sanasidagi tasdiqlangan narxlar kiritiladi |
| **Buxgalteriya xavfi** | Juda yuqori (soxta balans xavfi) | Minimal (auditorlik me'yorlariga 100% mos) |
| **Tavsiya** | **RAD ETILADI** | **QAT'IY TAVSIYA ETILADI** |

---

## 7. Critical Fix 5 — Buzmasdan Bekor Qilish (Non-Destructive Rollback) va Migratsiya Xavfsizligi

1. **Migratsiya papkasi tozalandi:** `prisma/migrations/phase3_proposal` papkasi `prisma/proposals/phase3_proposal` ga ko'chirildi. Bu CI/CD muhitida `prisma migrate deploy` buyrug'i tasdiqlanmagan DDL skriptlarini productionda ishga tushirib yuborish xavfini 0 ga tushirdi.
2. **Destructive DDL man etildi:** Hech qanday `DROP TABLE CASCADE` yoki `TRUNCATE` ishlatilmaydi.
3. **Feature Flag boshqaruvi:** Tizim `INVENTORY_LEDGER_MODE` muhit o'zgaruvchisi orqali boshqariladi:
   - `'legacy'`: Amaldagi hisoblash mexanizmi (default).
   - `'shadow'`: Fon rejimida tekshiruv va parallel hisoblash.
   - `'ledger'`: Yangi Unified Ledger orqali to'liq ishlash.
4. **Bir lahzalik orqaga qaytish (Rollback):** Agar yangi tizimda muammo yuzaga kelsa, `INVENTORY_LEDGER_MODE=legacy` o'rnatilishi bilan tizim avvalgi holatga qaytadi. Barcha ledger jurnallari kelgusi tahlillar uchun to'liq saqlanib qoladi.

---

## 8. Critical Fix 6 — FIFO Tannarx Butunligi va Haqiqiy Storno (Reversal)

1. **Inventarizatsiya ortiqchasi (Stocktake Surplus):** Qoldiq tekshiruvida ortiqcha chiqqan xomashyo partiyasining tannarxi avtomatik ravishda oxirgi xarid narxiga tenglashtirilmaydi. Rasmiy baholash hujjati bo'lmasa, tannarx qat'iy `null` deb saqlanadi.
2. **Haqiqiy Storno (True Reversal):** Chiqim operatsiyasi bekor qilinganda (`REVERSAL`), avval taqsimlangan FIFO partiyalari aynan o'sha sarflangan partiyalarga asl tannarxi va miqdori bilan to'liq qaytariladi.
3. **Kirim bekor qilinganda:** Maqsadli partiyaning qolgan miqdori kamaytiriladi va tegishli audit logi qayd etiladi.

---

## 9. Legacy `fifoSync.ts` Xavfini Zararsizlantirish

Amaldagi `src/lib/fifoSync.ts` moduli kunlik hisobot yozilganda barcha partiyalarni nolga tushirib, oxirgi qoldiq asosida qayta yaratish (destructive overwrite) xususiyatiga ega edi.
- `syncInventoryBatchesFromDailyBalances` funksiyasi boshiga himoya qo'yildi:
```ts
if (process.env.INVENTORY_LEDGER_MODE === 'ledger') {
  console.log('[fifoSync] INVENTORY_LEDGER_MODE is "ledger". Destructive batch overwrite skipped.')
  return { success: true, mode: 'ledger', skipped: true }
}
```
Bu Unified Ledger faollashganda eski kod yangi partiyalarni tasodifan buzib yuborishining oldini oladi.

---

## 10. Regressiya Testlari Natijasi

Audit davomida 3 ta mustaqil test to'plami bajarildi:
1. `npm run test:inventory`: 31 ta test — **100% PASS**
2. `npm run test:inventory-phase3`: 12 ta test — **100% PASS**
3. `scripts/inventory-phase4.test.ts`: 13 ta yangi test — **100% PASS**
**Jami: 56 ta testdan 56 tasi muvaffaqiyatli o'tdi (0 fail).**

---

## 11. Yakuniy Hukm

> **AUDIT HUKMI: `WAITING_FOR_BUSINESS_APPROVAL`**  
> Dasturiy ta'minot arxitekturasi, FIFO dvigateli, migratsiya xavfsizligi, storno mexanizmi va ma'lumotlar bazasi sxemasi texnik jihatdan ishlab chiqarishga to'liq tayyor. Ammo 12 kunlik oq karam tafovuti (678.7 kg), 23 ta noaniq qabul hujjati va omborlar bo'yicha rasmiy biriktiruv mavjud emasligi sababli, ishlab chiqarish muhitiga o'tish (cutover) korxona rahbariyati va bosh hisobchi tasdig'idan so'ng amalga oshirilishi shart.
