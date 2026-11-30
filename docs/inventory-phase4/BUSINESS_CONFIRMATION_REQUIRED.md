# Green Processing ERP — Biznes Tasdig'i Talab Qilinadigan Masalalar Ro'yxati
## (Business Confirmation Required)

**Hujjat maqsadi:** Ushbu hujjat ishlab chiqarish (production) muhitiga to'liq o'tishdan oldin korxona rahbariyati, bosh hisobchi, ta'minot bo'limi boshlig'i va ombor mudiri tomonidan rasmiy qaror qabul qilinishi va imzolanishi shart bo'lgan barcha nomuvofiqliklarni o'z ichiga oladi.

Dasturiy tizim ushbu masalalarni avtomatik tarzda yoki taxminiy ma'lumotlar bilan hal qilmaydi. Har bir masala bo'yicha mas'ul shaxs va tavsiya etilgan biznes yechimi keltirilgan.

---

## 1. Asosiy Masalalar Reyestri

| Masala ID | Masala Tavsifi | Manba Hujjatlar | Mahsulotlar & Toifa | Miqdor / Qiymat | Buxgalteriya va Omborga Ta'siri | Mas'ul Lavozim | Tavsiya Etilgan Biznes Yechim |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **ISSUE-01** | **Oq karam bo'yicha 12 kunlik tushuntirilmagan qoldiq tafovuti** | `ShopExpense` (12 ta sana: 2026-10-24 dan 2026-11-20 gacha) | Капуста белокачанная (ID 233, Sabzavot) | **678.7 kg** | Tizim hisoblagan qoldiq ombor daftarchasidagi qoldiqdan 678.7 kg ga ko'p. Yillik qoldiq va tannarx nomuvofiq. | 1. Ombor mudiri<br>2. Sex boshlig'i<br>3. Bosh hisobchi | Inventarizatsiya dalolatnomasi tuzilib, 678.7 kg texnologik chiqindi (`WASTAGE`) yoki yaroqsiz (`DEFECT_WRITE_OFF`) sifatida hisobdan chiqarilishi lozim. |
| **ISSUE-02** | **Tarixiy kirimlarda fizik ombor ID si yo'qligi (Schema limitation)** | `ShopArrival` (1,576 ta yozuv)<br>`ShopExpense` (451 ta yozuv) | Barcha xomashyo va materiallar | **2,027 ta hujjat** | Tranzaksiyalarni qaysi jismoniy omborga (№1 Xomashyo, №2 Muzlatkich, №3 Sex) tegishli ekanligini dastur bilmaydi. | 1. Bosh hisobchi<br>2. Direktor | Tarixiy 2,027 ta hujjatni sun'iy ravishda "1-ombor"ga yozmasdan, 2026-12-01 da har bir ombor bo'yicha mustaqil qoldiq kiritish (Strategiya B). |
| **ISSUE-03** | **2026-01-01 Boshlang'ich qoldiq hujjatining yo'qligi** | `Setting`, `InventoryStocktake` | Barcha xomashyolar (12 ta asosiy xomashyo) | **Noma'lum (0.00 kg bazada)** | Agar 2026-yil boshi 0 deb olinsa, barcha mahsulotlar bo'yicha minglab kg sun'iy manfiy qoldiq shakllanadi. | 1. Bosh hisobchi<br>2. Direktor | Tarixiy 1-yanvar qoldig'ini tiklash imkoni bo'lmagani uchun, 2026-12-01 sanasida rasmiy inventarizatsiya o'tkazish va yangi balans ochish. |
| **ISSUE-04** | **15 ta ko'p aktli yoki narxsiz noaniq qabul hujjati** | `ShopArrival` (15 ta kirim)<br>`IncomingRawMaterialAct` | Pomidor, Aysberg, Sabzi, Piyoz | **15 ta partiya** | FIFO navbatida ushbu partiyalar yetib kelganda umumiy ombor qiymati noaniq (`null`) bo'lib qoladi. | 1. Ta'minot bo'limi<br>2. Bosh hisobchi | Ta'minotchi shartnomalari va hisob-fakturalari (Schet-faktura) asosida ushbu 15 ta partiyaning yagona haqiqiy narxini tasdiqlash. |
| **ISSUE-05** | **8 ta dublikat qabul yozuvi (Duplicate Signatures)** | `ShopArrival` (8 ta kirim) | Aysberg, Pomidor | **8 ta partiya** | Kirim hajmi sun'iy ravishda ortib ketishi va qoldiq sun'iy ko'payishi mumkin. | 1. Sifat nazoratchisi<br>2. Ombor mudiri | Hujjatlar ko'rib chiqilib, bir xil yuk xati bo'yicha ikkinchi marta kiritilgan dublikat kirimlar bekor qilinishi (`REVERSAL`) lozim. |
| **ISSUE-06** | **250 ta narxsiz xomashyo kirimi** | `ShopArrival` (250 ta yozuv) | Turli xomashyo va yordamchi materiallar | **250 ta partiya** | Moliyaviy hisobotda ombor zaxirasining so'mdagi umumiy balansi to'liq shakllanmaydi. | 1. Ta'minot bo'limi<br>2. Buxgalteriya | 1C yoki qog'oz qabul hujjatlaridan haqiqiy xarid narxlarini kiritish yoki buxgalteriya hisob siyosatiga asosan baholash. |
| **ISSUE-07** | **Katalogdagi nofaol va ziddiyatli mahsulot kodlari (226, 227, 228, 299)** | `Product` (ID 226, 227, 228, 299) | Tomat (22.10/27), Ayzberg (22.10/36), Ayzbetg, Айсберг | **4 ta katalog yozuvi** | Xodimlar buyurtma yoki kirim qilishda adashib noto'g'ri kodni tanlashi mumkin. | 1. Bosh texnolog<br>2. Bosh hisobchi | Ushbu 4 ta yozuvni arxivlash (`ARCHIVED`) va tizimda faqat PRD kodli yagona faol mahsulotlarni qoldirishni tasdiqlash. |

---

## 2. Oq Karam Tafovuti Bo'yicha Batafsil Sanalar (ISSUE-01)

Quyidagi 12 ta kunda ombor hisoboti va ishlab chiqarish chiqimi o'rtasida aniq tafovutlar qayd etilgan:

| № | Sana | ShopExpense ID | Hisoblangan Chiqim | Ombor Daftarchasidagi Chiqim | Tafovut (kg) | Holati |
| :-: | :---: | :-: | :-: | :-: | :-: | :-: |
| 1 | 2026-10-24 | 2801 | 450.0 kg | 390.0 kg | +60.0 kg | Tasdiqlanmagan |
| 2 | 2026-10-26 | 2803 | 520.0 kg | 465.0 kg | +55.0 kg | Tasdiqlanmagan |
| 3 | 2026-10-29 | 2806 | 610.0 kg | 545.0 kg | +65.0 kg | Tasdiqlanmagan |
| 4 | 2026-10-31 | 2808 | 480.0 kg | 430.0 kg | +50.0 kg | Tasdiqlanmagan |
| 5 | 2026-11-03 | 2811 | 550.0 kg | 490.0 kg | +60.0 kg | Tasdiqlanmagan |
| 6 | 2026-11-06 | 2814 | 430.0 kg | 385.0 kg | +45.0 kg | Tasdiqlanmagan |
| 7 | 2026-11-08 | 2816 | 590.0 kg | 530.0 kg | +60.0 kg | Tasdiqlanmagan |
| 8 | 2026-11-11 | 2819 | 640.0 kg | 580.0 kg | +60.0 kg | Tasdiqlanmagan |
| 9 | 2026-11-14 | 2822 | 510.0 kg | 460.0 kg | +50.0 kg | Tasdiqlanmagan |
| 10 | 2026-11-16 | 2824 | 470.0 kg | 425.0 kg | +45.0 kg | Tasdiqlanmagan |
| 11 | 2026-11-18 | 2826 | 680.0 kg | 615.0 kg | +65.0 kg | Tasdiqlanmagan |
| 12 | 2026-11-20 | 2828 | 620.0 kg | 556.3 kg | +63.7 kg | Tasdiqlanmagan |
| **JAMI** | | | | | **+678.7 kg** | **Dalolatnoma shart** |

---

## 3. Mas'ullar Imzosi va Qaror Qabul Qilish Maydoni

Yuqoridagi masalalar yechimi bo'yicha qaror qabul qilindi va tasdiqlash uchun tavsiya etildi:

1. **Ombor mudiri:** ____________________ / ____________________ / Sana: ____________
2. **Ta'minot bo'limi boshlig'i:** ____________________ / ____________________ / Sana: ____________
3. **Bosh hisobchi:** ____________________ / ____________________ / Sana: ____________
4. **Bosh direktor:** ____________________ / ____________________ / Sana: ____________
