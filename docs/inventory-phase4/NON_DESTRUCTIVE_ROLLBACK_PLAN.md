# Green Processing ERP — Ma'lumotlarni Yo'qotmasdan Orqaga Qaytish Rejasi
## (Non-Destructive Rollback Plan)

**Hujjat maqsadi:** Ushbu reja yangi Unified Inventory Ledger tizimiga o'tish (cutover) jarayonida yoki undan keyingi bosqichda kutilmagan favqulodda vaziyat (avariya, tizim xatosi, kutilmagan balans tafovuti) yuzaga kelganda, ishlab chiqarish muhitini birorta ham ma'lumotni yo'qotmasdan va bazaga zarar yetkazmasdan avvalgi barqaror holatga qaytarish tartibini belgilaydi.

---

## 1. Asosiy Qoidalar va Xavfsizlik Tamoyillari

1. **`DROP TABLE` va `TRUNCATE` Qat'iyan Man Etiladi:**
   - Orqaga qaytish paytida birorta ham jadval o'chirilmaydi (`DROP TABLE` yo'q).
   - Birorta ham yozuv tozalab tashlanmaydi (`TRUNCATE` yo'q).
   - Kiritilgan barcha ledger harakatlari, foydalanuvchi loglari va audit yozuvlari kelgusida tekshirish va audit o'tkazish uchun to'liq saqlab qolinadi.

2. **Bir Lahzalik Mantiqiy Qaytish (Feature Flag Rollback):**
   - Tizimni orqaga qaytarish ma'lumotlar bazasi darajasida emas, balki dastur konfiguratsiyasi darajasida amalga oshiriladi.
   - Bu jarayon serverni qayta ishga tushirish yoki muhit o'zgaruvchisini o'zgartirish orqali **1 daqiqadan kamroq vaqt ichida** amalga oshadi.

3. **Zero Downtime (To'xtovsiz Ishlash):**
   - Korxona ombori, qabul qilish va ishlab chiqarish jarayonlari bir daqiqaga ham to'xtamaydi.

---

## 2. Feature Flag Arxitekturasi: `INVENTORY_LEDGER_MODE`

Tizim quyidagi 3 xil ish rejimiga ega:

| Rejim | Qiymati | Tizim Xatti-Harakati | UI va Hisobotlar |
| :--- | :---: | :--- | :--- |
| **Legacy** *(Default)* | `legacy` | Barcha operatsiyalar mavjud an'anaviy ShopArrival va ShopExpense mexanizmlari orqali hisoblanadi. Yangi ledger faollashmaydi. | Direktor paneli va ombor hisobotlari amaldagi barqaror algoritm bilan ishlaydi. |
| **Shadow** | `shadow` | Tizim operatsiyalarni ikkala usulda ham parallel hisoblaydi. Orqa fonda tafovutlar loglanadi. | UI amaldagi algoritmda qoladi, orqa fonda audit jurnallari to'planadi. |
| **Unified Ledger** | `ledger` | Barcha qoldiqlar, kirim-chiqimlar va FIFO qiymatlari faqat o'zgarmas Unified Ledger orqali yuritiladi. | Direktor paneli va eksport yangi ledgerga tayanadi. |

---

## 3. Favqulodda Vaziyatda Orqaga Qaytish Algoritmi (Rollback Procedure)

Agar `INVENTORY_LEDGER_MODE=ledger` rejimida ishlash davomida kritik xatolik yoki kutilmagan nomuvofiqlik aniqlansa:

```mermaid
flowchart TD
    A["Kritik Xato Aniqlanishi<br/>(Kutilmagan tafovut yoki uzilish)"] --> B["1-qadam: Qaror Qabul Qilish<br/>Lead Engineer va Bosh hisobchi kelishuvi"]
    B --> C["2-qadam: Muhit O'zgaruvchisini O'zgartirish<br/>INVENTORY_LEDGER_MODE=legacy"]
    C --> D["3-qadam: Serverni Qayta Yuklash (Restart)<br/>10-30 soniya ichida qayta ishga tushadi"]
    D --> E["4-qadam: Barqarorlikni Tekshirish<br/>Direktor paneli va hisobotlar amaldagi rejimda ishlaydi"]
    E --> F["5-qadam: Sabablarni O'rganish (Post-Mortem)<br/>Saqlangan ledger yozuvlari tahlil qilinadi"]
```

### Amaliy buyruqlar:
1. Production server muhitida (`.env` yoki hosting boshqaruv panelida) o'zgaruvchini yangilash:
```bash
INVENTORY_LEDGER_MODE=legacy
```
2. Ilovani qayta yuklash:
```bash
# Docker / PM2 / Vercel muhitiga qarab:
pm2 restart green-processing-erp
# yoki Vercel/Next.js muhitida redeploy / env reload
```
3. Natijada:
   - Direktor paneli darhol barqaror legacy hisoblash algoritmiga qaytadi.
   - `fifoSync.ts` eski tartibdagi sinxronizatsiyani davom ettiradi.
   - Yangi yozilgan `InventoryLedgerEntry` yozuvlari daxlsiz saqlanadi va xato sababini aniqlash (root-cause analysis) uchun tahlilchilar ixtiyorida qoladi.

---

## 4. Orqaga Qaytish Mezonlari (Trigger Conditions)

Quyidagi holatlardan birortasi kuzatilsa, darhol orqaga qaytish (rollback) amalga oshiriladi:
1. Yangi ledgerda manfiy qoldiq paydo bo'lishi (jismoniy omborda mahsulot bo'la turib tizimda < 0 bo'lib qolishi).
2. FIFO tannarxi tasdiqlangan partiyalar bo'yicha noto'g'ri taqsimlanishi (matematik nomutanosiblik).
3. Yangi API endpointlar javob berish vaqtining 5 soniyadan oshib ketishi yoki 500 xatolar berishi.
4. Bosh hisobchi yoki korxona rahbariyati tomonidan cutover natijalarining qabul qilinmasligi.

---

## 5. Xulosa va Kafolat

Ushbu reja orqali Green Processing korxonasi har qanday sharoitda o'z operatsion faoliyatini uzluksiz davom ettirishi va hech qanday ma'lumot yo'qotmasligi 100% kafolatlanadi.
