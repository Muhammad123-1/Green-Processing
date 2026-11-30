# Green Processing ERP — Xavfsiz Migratsiya Rejasi
## (Safe Migration Plan — Strategy B: Verified Stocktake Cutover)

**Reja versiyasi:** 1.0.0  
**Tavsiya etilgan strategiya:** Strategiya B — Tasdiqlangan Jismoniy Inventarizatsiya asosida yangi balansga o'tish (Verified Stocktake Cutover)  
**Rejalashtirilgan Cutover Vaqti (`cutoverAt`):** `2026-12-01T00:00:00+05:00` (Asia/Tashkent)

---

## 1. Nega Aynan Strategiya B?

Audit tahlili ko'rsatdiki, Strategiya A (2026-01-01 dan boshlab 2,027 ta tarixiy operatsiyani qayta tiklash) quyidagi sabablarga ko'ra imkonsiz va xavfli:
1. 2026-01-01 sanasida bazada rasmiy tasdiqlangan boshlang'ich qoldiq umuman mavjud emas (0 deb hisoblanadi).
2. Tarixiy 1,576 ta kirim va 451 ta chiqimning 100 foizida fizik ombor ID si yo'q (`warehouseId: null`).
3. 250 ta kirim partiyasida xarid narxi belgilanmagan.
4. Oq boshli karam bo'yicha 12 kunlik 678.7 kg tushuntirilmagan tafovut mavjud.

Strategiya A ishga tushirilsa, tizimda minglab kilogramm manfiy qoldiqlar, noaniq ombor qiymatlari va buxgalteriya balansi nomutanosibligi paydo bo'ladi.

**Strategiya B** esa amaldagi barcha tarixiy ma'lumotlarni read-only audit arxivida saqlab qolgan holda, rasmiy inventarizatsiya dalolatnomasi asosida 100% toza, isbotlangan va xatosiz boshlang'ich nuqtadan harakatni boshlaydi.

---

## 2. Bosqichma-bosqich Amaliy Reja

```mermaid
flowchart TD
    A["1-bosqich: Tayyorgarlik (D-7 dan D-1 gacha)<br/>Hujjatlarni yopish, Narxlarni tekshirish"] --> B["2-bosqich: Jismoniy Sanash (D-0 kechasi)<br/>Haqiqiy tarozidan o'tkazish, Komissiya dalolatnomasi"]
    B --> C["3-bosqich: Cutover Posting (2026-12-01 00:00)<br/>OPENING_BALANCE ledger tranzaksiyalari"]
    C --> D["4-bosqich: Shadow Rejim (D+1 dan D+14 gacha)<br/>INVENTORY_LEDGER_MODE=shadow, Parallel hisob"]
    D --> E["5-bosqich: To'liq Go-Live<br/>INVENTORY_LEDGER_MODE=ledger, Yakuniy tasdiq"]
```

---

### 1-bosqich: Tayyorgarlik va Hujjatlarni Muvozanatlash (D-7 dan D-1 gacha: 2026-11-24 – 2026-11-30)

1. **Eski qoralamalarni yakunlash:**
   - Barcha ochiq `ShopArrival` va `ShopExpense` qoralamalari (draft) holati ko'rib chiqiladi va tasdiqlanadi yoki bekor qilinadi.
   - 250 ta narxsiz kirimdan amalda mavjud bo'lganlari bo'yicha ta'minot bo'limi schyot-fakturalarni kiritadi.
2. **Katalog tozalash:**
   - Ziddiyatli test mahsulotlari (ID 226, 227, 228, 299) muzlatiladi (`isActive: false`).
   - Tayyor mahsulotlar (ID 216, 217) xomashyo katalogidan chiqarilgani tasdiqlanadi.
3. **Komissiya tuzish:**
   - Direktor buyrug'i bilan inventarizatsiya komissiyasi tuziladi (Bosh hisobchi, Ombor mudiri, Sex boshlig'i, Ichki audit).

---

### 2-bosqich: Cutover Kuni — Jismoniy Sanash va Rasmiylashtirish (D-0: 2026-11-30 soat 18:00 – 23:59)

1. **Ombor harakatlarini to'xtatish (Freeze):**
   - 2026-11-30 soat 18:00 da omborga xomashyo qabul qilish va sexga xomashyo berish vaqtincha to'xtatiladi.
2. **Haqiqiy jismoniy sanash (Physical Stocktake):**
   - Har bir ombor (№1 Xomashyo ombori, №2 Sovutkich ombori, №3 Yordamchi materiallar ombori) bo'yicha qoldiqlar tarozidan o'tkaziladi.
   - Har bir mahsulot bo'yicha: haqiqiy kilogramm, partiya raqami, yaroqlilik muddati va qabul qilingan o'rtacha tannarxi dalolatnomaga yoziladi.
3. **Dalolatnoma imzolanishi:**
   - Inventarizatsiya komissiyasi a'zolari dalolatnomani to'liq imzolaydi.

---

### 3-bosqich: Yangi Balansni Kiritish (D-0: 2026-12-01 soat 00:00:00)

1. **`OPENING_BALANCE` harakatlarini posting qilish:**
   - Har bir tasdiqlangan mahsulot va fizik ombor bo'yicha `OPENING_BALANCE` turidagi o'zgarmas ledger yozuvi shakllantiriladi:
     - `movementType: 'OPENING_BALANCE'`
     - `warehouseId`: Haqiqiy fizik ombor (1, 2 yoki 3)
     - `quantity`: Dalolatnomadagi aniq kilogramm
     - `unitCost`: Komissiya tasdiqlagan haqiqiy tannarx
     - `sourceDocType: 'InventoryStocktake'`
     - `sourceDocId`: Dalolatnoma raqami (masalan: `INV-2026-12-01`)
     - `effectiveDate: '2026-12-01'`
2. **Kirim va chiqim jurnallariga `warehouseId` ulanishi:**
   - Dasturda yangi kirim va chiqim shakllarida `warehouseId` tanlash majburiy maydon (`required`) qilib belgilanadi.

---

### 4-bosqich: Shadow Rejim va Parallel Nazorat (D+1 dan D+14 gacha: 2026-12-01 – 2026-12-14)

1. **Muhit o'zgaruvchisi:**
   - Serverda `INVENTORY_LEDGER_MODE=shadow` yoqiladi.
2. **Parallel taqqoslash:**
   - Tizim operatsiyalarni ham eski usulda, ham yangi Unified Ledger orqali hisoblaydi.
   - Direktor paneli fonida `shadowCalculator.ts` har kuni soat 23:59 da ikkala hisob o'rtasida farq bor-yo'qligini tekshiradi.
3. **Farqlar bo'lmasa:**
   - Agar 14 kun davomida birorta ham kutilmagan tafovut kuzatilmasa, tizim to'liq tayyor deb e'lon qilinadi.

---

### 5-bosqich: To'liq Ishga Tushirish (Go-Live: 2026-12-15)

1. **Ledger rejimiga o'tish:**
   - Serverda `INVENTORY_LEDGER_MODE=ledger` o'rnatiladi.
   - `fifoSync.ts` avtomatik partiya o'chirishlari to'xtatiladi.
   - Barcha direktor hisobotlari va Excel eksporti faqat Unified Ledger ma'lumotlariga tayanadi.
2. **Eski ma'lumotlar saqlanishi:**
   - 2026-yil 1-dekabrgacha bo'lgan barcha tarixiy operatsiyalar daxlsiz saqlanadi va "Tarixiy Arxiv (2026-yil 1-dekabrgacha)" yorlig'i ostida ko'rish uchun ochiq qoladi.

---

## 3. Mas'ullar va Nazorat Grafigi

| Bosqich | Mas'ul Xodim | Vazifa | Muddati |
| :--- | :--- | :--- | :--- |
| **Tayyorgarlik** | Bosh hisobchi, Ta'minot boshlig'i | Ochiq hujjatlarni yopish, narxlarni muvofiqlashtirish | 2026-11-28 gacha |
| **Inventarizatsiya** | Inventarizatsiya komissiyasi | Omborlarni jismoniy tarozidan o'tkazish | 2026-11-30 18:00–23:00 |
| **Qoldiq kiritish** | IT Administrator, Bosh hisobchi | Boshlang'ich qoldiqlarni tizimga kiritish | 2026-12-01 00:00–02:00 |
| **Shadow Nazorat** | Lead Backend Engineer, Bosh hisobchi | Shadow comparison tahlili va loglar tekshiruvi | 2026-12-01 – 2026-12-14 |
| **To'liq Go-Live** | Bosh direktor | Unified Ledger rejimini tasdiqlash | 2026-12-15 09:00 |
