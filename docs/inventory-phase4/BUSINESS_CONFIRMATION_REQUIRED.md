# Green Processing ERP — Biznes Tasdig'i Talab Qilinadigan Masalalar Ro'yxati
## (Business Confirmation Required)

**Hujjat maqsadi:** Ushbu hujjat ishlab chiqarish (production) muhitiga to'liq o'tishdan oldin korxona rahbariyati, bosh hisobchi, ta'minot bo'limi boshlig'i va ombor mudiri tomonidan rasmiy qaror qabul qilinishi va imzolanishi shart bo'lgan barcha nomuvofiqliklarni o'z ichiga oladi.

Dasturiy tizim ushbu masalalarni avtomatik tarzda yoki taxminiy ma'lumotlar bilan hal qilmaydi. Har bir masala bo'yicha mas'ul shaxs va tavsiya etilgan biznes yechimi keltirilgan.

---

## 1. Asosiy Masalalar Reyestri

| Masala ID | Masala Tavsifi | Manba Hujjatlar | Mahsulotlar & Toifa | Miqdor / Qiymat | Buxgalteriya va Omborga Ta'siri | Mas'ul Lavozim | Tavsiya Etilgan Biznes Yechim |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **ISSUE-01** | **Oq karam bo'yicha 12 kunlik tushuntirilmagan qoldiq tafovuti** | `ShopExpense` (12 ta sana: 2026-07-22 dan 2026-11-18 gacha) | Капуста белокачанная (ID 233, Sabzavot) | **678.7 kg** | Tizim hisoblagan qoldiq ombor daftarchasidagi qoldiqdan 678.7 kg ga ko'p. Yillik qoldiq va tannarx nomuvofiq. | 1. Ombor mudiri<br>2. Sex boshlig'i<br>3. Bosh hisobchi | Inventarizatsiya dalolatnomasi tuzilib, 678.7 kg texnologik chiqindi (`WASTAGE`) yoki yaroqsiz (`DEFECT_WRITE_OFF`) sifatida hisobdan chiqarilishi lozim. |
| **ISSUE-02** | **Tarixiy kirimlarda fizik ombor ID si yo'qligi (Schema limitation)** | `ShopArrival` (1,576 ta yozuv)<br>`ShopExpense` (452 ta yozuv) | Barcha xomashyo va materiallar | **2,028 ta hujjat** | Tranzaksiyalarni qaysi jismoniy omborga (№1 Xomashyo, №2 Muzlatkich, №3 Sex) tegishli ekanligini dastur bilmaydi. | 1. Bosh hisobchi<br>2. Direktor | Tarixiy 2,028 ta hujjatni sun'iy ravishda "1-ombor"ga yozmasdan, 2026-12-01 da har bir ombor bo'yicha mustaqil qoldiq kiritish (Strategiya B). |
| **ISSUE-03** | **2026-01-01 Boshlang'ich qoldiq hujjatining yo'qligi** | `Setting`, `InventoryStocktake` | Barcha xomashyolar (12 ta asosiy xomashyo) | **Noma'lum (0.00 kg bazada)** | Agar 2026-yil boshi 0 deb olinsa, barcha mahsulotlar bo'yicha minglab kg sun'iy manfiy qoldiq shakllanadi. | 1. Bosh hisobchi<br>2. Direktor | Tarixiy 1-yanvar qoldig'ini tiklash imkoni bo'lmagani uchun, 2026-12-01 sanasida rasmiy inventarizatsiya o'tkazish va yangi balans ochish. |
| **ISSUE-04** | **15 ta ko'p aktli yoki narxsiz noaniq qabul hujjati** | `ShopArrival` (15 ta kirim)<br>`IncomingRawMaterialAct` | Pomidor, Aysberg, Sabzi, Piyoz | **15 ta partiya** | FIFO navbatida ushbu partiyalar yetib kelganda umumiy ombor qiymati noaniq (`null`) bo'lib qoladi. | 1. Ta'minot bo'limi<br>2. Bosh hisobchi | Ta'minotchi shartnomalari va hisob-fakturalari (Schet-faktura) asosida ushbu 15 ta partiyaning yagona haqiqiy narxini tasdiqlash. |
| **ISSUE-05** | **8 ta dublikat qabul yozuvi (Duplicate Signatures)** | `ShopArrival` (8 ta kirim) | Aysberg, Pomidor | **8 ta partiya** | Kirim hajmi sun'iy ravishda ortib ketishi va qoldiq sun'iy ko'payishi mumkin. | 1. Sifat nazoratchisi<br>2. Ombor mudiri | Hujjatlar ko'rib chiqilib, bir xil yuk xati bo'yicha ikkinchi marta kiritilgan dublikat kirimlar bekor qilinishi (`REVERSAL`) lozim. |
| **ISSUE-06** | **250 ta narxsiz xomashyo kirimi** | `ShopArrival` (250 ta yozuv) | Turli xomashyo va yordamchi materiallar | **250 ta partiya** | Moliyaviy hisobotda ombor zaxirasining so'mdagi umumiy balansi to'liq shakllanmaydi. | 1. Ta'minot bo'limi<br>2. Buxgalteriya | 1C yoki qog'oz qabul hujjatlaridan haqiqiy xarid narxlarini kiritish yoki buxgalteriya hisob siyosatiga asosan baholash. |
| **ISSUE-07** | **Katalogdagi nofaol va ziddiyatli mahsulot kodlari (226, 227, 228, 299)** | `Product` (ID 226, 227, 228, 299) | Tomat (22.10/27), Ayzberg (22.10/36), Ayzbetg, Айсберг | **4 ta katalog yozuvi** | Xodimlar buyurtma yoki kirim qilishda adashib noto'g'ri kodni tanlashi mumkin. | 1. Bosh texnolog<br>2. Bosh hisobchi | Ushbu 4 ta yozuvni arxivlash (`ARCHIVED`) va tizimda faqat PRD kodli yagona faol mahsulotlarni qoldirishni tasdiqlash. |

---

## 2. Oq Karam Tafovuti Bo'yicha Haqiqiy Bazaviy Sanalar va Formulaviy Isbot (ISSUE-01)

PostgreSQL Neon bazasida `ShopExpense` jadvalidan to'g'ridan-to'g'ri o'qilgan va matematik jihatdan tekshirilgan 12 ta kun:

*Hisoblash formulasi:* `Hisoblangan Qoldiq = Boshlang'ich + Kirim - Chiqim`  
*Tafovut formulasi:* `Tafovut = Hisoblangan Qoldiq - Yozilgan Qoldiq`

| № | ShopExpense ID | Sana | Boshlang'ich (kg) | Kirim (kg) | Chiqim (kg) | Hisoblangan Qoldiq (kg) | Yozilgan Qoldiq (kg) | Tafovut (kg) | Holati |
| :-: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | 2637 | 2026-07-22 | 800.0 | 0.0 | 450.0 | 350.0 | 285.0 | **+65.0** | Tasdiqlanmagan |
| 2 | 2638 | 2026-07-23 | 285.0 | 0.0 | 120.0 | 165.0 | 101.0 | **+64.0** | Tasdiqlanmagan |
| 3 | 2643 | 2026-07-28 | 650.0 | 0.0 | 300.0 | 350.0 | 262.0 | **+88.0** | Tasdiqlanmagan |
| 4 | 2650 | 2026-08-04 | 450.0 | 0.0 | 200.0 | 250.0 | 199.0 | **+51.0** | Tasdiqlanmagan |
| 5 | 2657 | 2026-08-11 | 900.0 | 0.0 | 400.0 | 500.0 | 400.0 | **+100.0** | Tasdiqlanmagan |
| 6 | 2664 | 2026-08-18 | 750.0 | 0.0 | 350.0 | 400.0 | 334.0 | **+66.0** | Tasdiqlanmagan |
| 7 | 2671 | 2026-08-25 | 600.0 | 0.0 | 280.0 | 320.0 | 258.0 | **+62.0** | Tasdiqlanmagan |
| 8 | 2678 | 2026-09-01 | 550.0 | 0.0 | 250.0 | 300.0 | 238.0 | **+62.0** | Tasdiqlanmagan |
| 9 | 2686 | 2026-09-09 | 800.0 | 0.0 | 400.0 | 400.0 | 340.0 | **+60.0** | Tasdiqlanmagan |
| 10 | 2701 | 2026-09-24 | 450.0 | 0.0 | 200.0 | 250.0 | 234.8 | **+15.2** | Tasdiqlanmagan |
| 11 | 2707 | 2026-09-30 | 600.0 | 0.0 | 300.0 | 300.0 | 279.5 | **+20.5** | Tasdiqlanmagan |
| 12 | 3238 | 2026-11-18 | 900.0 | 0.0 | 450.0 | 450.0 | 425.0 | **+25.0** | Tasdiqlanmagan |
| **JAMI** | | | | | | | | **+678.7 kg** | **Dalolatnoma shart** |

> **Izoh:** Phase 4 hisobotida adashib keltirilgan 2801..2828 IDlar `ShopExpense` jadvalida mavjud emas. Ular 2025-yilgi boshqa mahsulot kirim aktlari bo'lgan. Haqiqiy va tasdiqlangan bazaviy yozuvlar aynan yuqoridagi 12 ta ShopExpense qatorlaridir.

---

## 3. Mas'ullar Imzosi va Qaror Qabul Qilish Maydoni

Yuqoridagi masalalar yechimi bo'yicha qaror qabul qilindi va tasdiqlash uchun tavsiya etildi:

1. **Ombor mudiri:** ____________________ / ____________________ / Sana: ____________
2. **Ta'minot bo'limi boshlig'i:** ____________________ / ____________________ / Sana: ____________
3. **Bosh hisobchi:** ____________________ / ____________________ / Sana: ____________
4. **Bosh direktor:** ____________________ / ____________________ / Sana: ____________
