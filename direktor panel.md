# ERP Inventory — Full Data Integrity Audit & Calculation Logic Fix

## 1. Rol va asosiy vazifa

Sen Senior ERP Architect, Senior Backend Engineer, Data Engineer, Business Analyst va QA Engineer sifatida ishlaysan.

Mavjud ERP tizimidagi ombor hisobotlari, mahsulot qoldiqlari, kirim-chiqim operatsiyalari, narxlar, haftalik sarf, yetish muddati, moliyaviy summalar va sana bo‘yicha filtrlash mexanizmlarini to‘liq audit qil.

Hozirgi tizimda hisob-kitoblar va tanlangan vaqt oralig‘iga tegishli ma’lumotlarni chiqarishda jiddiy xatolar mavjud.

Tizim korxona direktori tomonidan real biznes qarorlarini qabul qilish uchun ishlatiladi. Shu sababli ma’lumotlarning aniqligi, ishonchliligi va yaxlitligi eng yuqori ustuvorlikka ega.

Faqat muammolarni aniqlash yoki tavsiya berish bilan cheklanma. Muammolarning asl sabablarini top, kod darajasida tuzat va testlar orqali tekshir.

## 2. Qat’iy talablar

- Har bir raqam mavjud real ma’lumotlardan olinishi shart.
- Mock data ishlatilmasin.
- Fake data ishlatilmasin.
- Hardcoded biznes qiymatlari ishlatilmasin.
- Demo ma’lumotlari real hisobotlarga aralashmasin.
- Tasodifiy raqamlar generatsiya qilinmasin.
- Ma’lumot mavjud bo‘lmasa, boshqa davr ma’lumotlari chiqarilmasin.
- Noma’lum qiymatlar avtomatik ravishda 0 ga aylantirilmasin.
- Hisoblashdagi xatolar yashirilmasin.
- Mavjud ma’lumotlar bazasidagi real yozuvlar asossiz o‘zgartirilmasin yoki o‘chirilmasin.
- Mavjud to‘g‘ri ishlayotgan funksiyalar buzilmasin.
- Zaruratsiz yangi texnologiyalar yoki tashqi integratsiyalar qo‘shilmasin.
- Mavjud UI dizayni va biznes funksiyalari saqlansin.
- Vazifa doirasidan tashqariga chiqilmasin.

## 3. Mavjud tizim arxitekturasini audit qilish

Dastlab loyiha strukturasi va ma’lumotlar oqimini to‘liq o‘rgan:

Data Source → Database → Backend → API → Calculation Logic → Frontend → Director Dashboard.

Quyidagilarni tekshir:

- Ma’lumotlar qaysi manbadan olinmoqda?
- Qaysi database table yoki collection ishlatilmoqda?
- Har bir mahsulot qanday ID orqali aniqlanmoqda?
- Kirim va chiqim operatsiyalari qayerda saqlanmoqda?
- Boshlang‘ich qoldiq qanday aniqlanmoqda?
- Yakuniy qoldiq qanday hisoblanmoqda?
- Narxlar qayerdan olinmoqda?
- Haftalik sarf qanday hisoblanmoqda?
- Jami summa frontendda yoki backendda hisoblanmoqdami?
- Sana filtrlari barcha so‘rovlarga ta’sir qilyaptimi?
- Cache noto‘g‘ri davr ma’lumotlarini qaytaryaptimi?
- Bir xil operatsiyalar takroran hisoblanmayaptimi?
- Database query, API response va frontend qiymatlari bir-biriga mosmi?

Har bir ustun uchun Data Lineage, ya’ni raqamning asl manbasidan ekranda ko‘rsatilishigacha bo‘lgan yo‘lini aniqlash kerak.

## 4. Date Filtering — sana filtrlarini to‘liq tuzatish

Hozirgi eng jiddiy muammolardan biri: hali kelmagan davr tanlanganda ham tizim mavjud eski ma’lumotlarni chiqarib bermoqda.

Masalan, joriy sana 2026-yil 30-noyabr bo‘lsa, 2027-yil tanlanganda real hisobot ma’lumotlari mavjud bo‘lmasligi kerak.

Quyidagi barcha filtrlarni tekshir:

- Bugun
- Kecha
- Joriy hafta
- O‘tgan hafta
- Joriy oy
- O‘tgan oy
- Joriy yil
- O‘tgan yil
- Istalgan yil
- Istalgan oy
- Custom Date Range

### 4.1. Kelajakdagi sanalar

Agar tanlangan davr to‘liq kelajakda bo‘lsa:

- Eski ma’lumotlarni chiqarma.
- Bugungi qoldiqni chiqarma.
- Oldingi API response ishlatilmasin.
- Default ma’lumotlardan foydalanilmasin.
- Oldingi cache ma’lumotlarini ko‘rsatma.
- Kirim, chiqim va qoldiq raqamlarini o‘ylab topma.
- Grafiklarda real natijalar sifatida raqamlar chiqarilmasin.
- KPI kartalarida mavjud bo‘lmagan qiymatlar ko‘rsatilmasin.

Empty State chiqar:

> Tanlangan davr uchun hali real ma’lumotlar mavjud emas.

Kelajakdagi rejalashtirilgan operatsiyalar mavjud bo‘lsa ham, ular haqiqiy amalga oshirilgan operatsiyalar hisobotiga qo‘shilmasin.

### 4.2. Qisman kelajakdagi davrlar

Masalan, joriy yil hali tugamagan, lekin butun yil tanlangan.

Bunday holatda:

- Faqat bugungi vaqtgacha mavjud real operatsiyalar hisobga olinsin.
- Kelajakdagi kunlar uchun haqiqiy raqamlar generatsiya qilinmasin.
- Hisobot qaysi sanagacha shakllantirilgani ko‘rsatilsin.
- Kelajakdagi kunlar nol sarfli kunlar sifatida o‘rtacha sarf hisobiga qo‘shilmasin.

### 4.3. Sana chegaralari

Har bir database query tanlangan startDate va endDate asosida ishlashi kerak.

- Boshlanish va tugash sanalarini to‘g‘ri hisobla.
- Asia/Tashkent vaqt zonasini hisobga ol.
- Database UTC formatida ishlasa, vaqt konvertatsiyasini tekshir.
- Kun, hafta, oy va yil chegaralarini to‘g‘ri aniqlashni ta’minla.
- Sana chegarasidagi operatsiyalar ikki marta hisoblanmasin.
- Invalid Date va startDate > endDate holatlarini boshqar.

Joriy sana kod ichida hardcode qilinmasin. Tizimning real vaqtidan foydalanilsin.

## 5. Boshlang‘ich qoldiq — Opening Balance

Boshlang‘ich qoldiq tanlangan davr boshlanishidan oldingi haqiqiy ombor qoldig‘i bo‘lishi kerak.

Formula:

```text
Opening Balance =
Initial Verified Balance
+ Previous Inflows
- Previous Outflows
+ Previous Signed Adjustments
```

Misol:

- Bugungi hisobot — bugun boshlanishidagi qoldiq.
- Haftalik hisobot — tanlangan hafta boshlanishidagi qoldiq.
- Oylik hisobot — oyning birinchi kuni boshlanishidagi qoldiq.
- Yillik hisobot — yilning birinchi kuni boshlanishidagi qoldiq.

Bugungi qoldiq barcha davrlar uchun boshlang‘ich qoldiq sifatida ishlatilmasin.

Agar tarixiy qoldiq mavjud bo‘lmasa, ishonchli inventarizatsiya yozuvi yoki tasdiqlangan boshlang‘ich qoldiqdan keyingi operatsiyalar asosida qayta hisoblansin.

Agar buning uchun ham yetarli ma’lumot mavjud bo‘lmasa, qiymat noma’lum deb belgilansin.

## 6. Kirim — Inflow

Kirim faqat tanlangan davr ichidagi tasdiqlangan, ombor qoldig‘ini oshiradigan real operatsiyalar yig‘indisi bo‘lishi kerak.

```text
Inflow = SUM(valid inflow quantities within selected period)
```

Tekshir:

- Mahsulot ID bo‘yicha hisoblash.
- Ombor bo‘yicha filtrlash.
- Operatsiya sanasi.
- Hujjat holati.
- Akt raqami.
- Qaytarilgan mahsulotlar.
- Omborlararo transferlar.
- Duplicate operatsiyalar.
- Bekor qilingan hujjatlar.

Draft yoki bekor qilingan hujjatlar real kirimga qo‘shilmasin.

## 7. Chiqim — Outflow

Chiqim faqat tanlangan davr ichida haqiqatan ombor qoldig‘ini kamaytirgan operatsiyalardan shakllansin.

Quyidagi operatsiyalar mavjud bo‘lsa, ularning biznes ma’nosini tekshir:

- Ishlab chiqarishga berilgan mahsulotlar.
- Oshxonaga berilgan mahsulotlar.
- Sotilgan mahsulotlar.
- Hisobdan chiqarilgan mahsulotlar.
- Yaroqsiz mahsulotlar.
- Yo‘qotishlar.
- Yetkazib beruvchiga qaytarilgan mahsulotlar.
- Omborlararo transferlar.

Bir operatsiya ikki xil kategoriya orqali ikki marta hisoblanmasin.

Oshxonaga berilgan mahsulot alohida ustunda ko‘rsatilsa, uning umumiy chiqim tarkibiga kirishi yoki kirmasligi aniq belgilansin.

## 8. Yakuniy qoldiq — Closing Balance

Yakuniy qoldiq tanlangan davr tugashidagi haqiqiy ombor qoldig‘i bo‘lishi kerak.

Agar kategoriyalar bir-biridan mustaqil bo‘lsa:

```text
Closing Balance =
Opening Balance
+ Inflow
- Outflow
- Kitchen Consumption
+ Signed Inventory Adjustments
```

Agar Kitchen Consumption umumiy Outflow tarkibida mavjud bo‘lsa, uni qayta ayirma.

### Hozir aniqlangan yillik hisobot xatolari

Salat Aysberg:

```text
Opening: 28,710.5 kg
Inflow: 295,478.8 kg
Outflow: 259,216.9 kg

Expected before other adjustments: 64,972.4 kg
Displayed: 2,890.1 kg

Unexplained difference: 62,082.3 kg
```

Tomat:

```text
Opening: 53,409 kg
Inflow: 357,019.1 kg
Outflow: 328,647.1 kg

Expected before other adjustments: 81,781 kg
Displayed: 2,380.6 kg

Unexplained difference: 79,400.4 kg
```

Oq boshli karam:

```text
Opening: 12,680.2 kg
Inflow: 65,733.6 kg
Outflow: 65,855.3 kg

Expected before other adjustments: 12,558.5 kg
Displayed: 2,682.7 kg

Unexplained difference: 9,875.8 kg
```

Ushbu katta tafovutlarning asl sabablarini aniqlash kerak.

Tekshir:

- Bugungi qoldiq tarixiy hisobotlarga qo‘yilyaptimi?
- Yillik kirim va chiqim to‘liq hisoblanganmi?
- Boshlang‘ich qoldiq noto‘g‘ri manbadan olinyaptimi?
- Hisobdan chiqarishlar yetishmayaptimi?
- Inventarizatsiya tuzatishlari hisoblanmayaptimi?
- Ayrim omborlar yoki mahsulot partiyalari tushib qolganmi?
- Turli davrlarga tegishli ma’lumotlar aralashib ketganmi?

Yakuniy qoldiqni faqat formula mos kelishi uchun sun’iy o‘zgartirma. Har bir tafovut real operatsiyalar orqali tushuntirilishi kerak.

## 9. Haftalik sarf — Weekly Consumption

Haftalik sarf mahsulotning haqiqiy iste’moli asosida hisoblanishi kerak.

Mavjud tizimda bir xil mahsulot uchun turli davrlarda har xil haftalik sarf chiqmoqda.

Masalan:

| Davr | Aysberg | Tomat |
|---|---:|---:|
| Bugun | 6,604.6 kg | 6,616.3 kg |
| Hafta | 7,690.4 kg | 7,919.6 kg |
| Oy | 6,604.6 kg | 6,616.3 kg |
| Yil | 7,813 kg | 8,248 kg |

Bu qiymatlar turli hisoblash davrlari sababli farq qilishi mumkin, ammo ularning formulasi aniq va izchil bo‘lishi shart.

Tizimda quyidagi ikki tushunchani aralashtirma:

- Selected Period Consumption — tanlangan davrdagi haqiqiy sarf.
- Average Weekly Consumption — haftalik o‘rtacha sarf.

Haftalik o‘rtacha sarf uchun tanlangan metodologiyani hujjatlashtir.

Agar davr bo‘yicha normallashtirilgan o‘rtacha ishlatilsa:

```text
Average Weekly Consumption =
Total Actual Consumption / Valid Observed Days × 7
```

Agar rolling average ishlatilsa:

```text
Average Weekly Consumption =
Actual Consumption During Lookback Period
/ Lookback Days × 7
```

Lookback period mavjud biznes talablariga mos bo‘lsin va foydalanuvchiga tushunarli ko‘rsatilsin.

Agar bunday qoida hali mavjud bo‘lmasa, metodologiyani yashirincha tanlama. Tavsiya etilgan metodologiyani va uning natijalarga ta’sirini audit hisobotida tushuntir.

Qo‘shimcha talablar:

- 1 kunlik sarfni asossiz ravishda haftalik sarf deb ko‘rsatma.
- Tasdiqlanmagan operatsiyalarni hisoblama.
- Yetishmayotgan tarixiy ma’lumotlarni nol sarf deb qabul qilma.
- Omborlararo transferlarni haqiqiy iste’mol sifatida hisoblama.
- Tarixiy hisobotlar uchun hisoblash bazasi o‘sha davr tugashidan keyingi ma’lumotlarni qamrab olmasin.
- Yillik hisobotni avtomatik ravishda 52 ga bo‘lishdan oldin haqiqiy kuzatuv muddatini tekshir.

## 10. Yetish muddati — Stock Coverage

Bu ko‘rsatkich mavjud mahsulot zaxirasi o‘rtacha sarf asosida qancha vaqtga yetishini bildiradi.

Formula:

```text
Coverage Weeks =
Closing Balance / Average Weekly Consumption

Coverage Days =
Coverage Weeks × 7
```

Maxsus holatlar:

| Qoldiq | Haftalik sarf | Natija |
|---|---|---|
| 100 kg | 50 kg | 2 hafta |
| 100 kg | 200 kg | 0.5 hafta |
| 0 kg | 50 kg | 0 kun |
| 100 kg | 0 kg | Sarf mavjud emas |
| 0 kg | 0 kg | Hisoblab bo‘lmaydi |
| Noma’lum | 50 kg | Ma’lumot yetarli emas |

Masalan, bugungi hisobotda Limon qoldig‘i 0 kg, haftalik sarfi 3.6 kg.

Bunday vaziyatda yetish muddati 0 kun bo‘lishi kerak.

Frontendda:

- NaN chiqarilmasin.
- Infinity chiqarilmasin.
- Null va 0 bir xil ma’noda ishlatilmasin.
- Manfiy qoldiq yashirilmasin, alohida xatolik sifatida ko‘rsatilsin.
- Yetish muddati mahsulotning yaroqlilik muddati bilan aralashtirilmasin.

## 11. FIFO — mahsulot narxi va ombor qiymati

Mavjud ERP tizimida FIFO hisoblash tamoyiliga rioya qil.

Turli partiyalar turli narxlarda kirim qilinishi mumkin. Mahsulotning umumiy ombor qiymati qolgan partiyalarning haqiqiy tannarxidan shakllanishi kerak.

```text
Inventory Value =
SUM(Remaining Batch Quantity × Actual Batch Unit Cost)
```

Mahsulotning jadvalda ko‘rsatiladigan birlik narxi zarur bo‘lsa:

```text
Displayed Unit Cost =
Inventory Value / Total Remaining Quantity
```

Bu qolgan FIFO partiyalarining vaznli o‘rtacha birlik qiymati bo‘ladi, FIFO o‘rniga boshqa hisoblash metodologiyasi emas.

Quyidagilarni tekshir:

- Partiyalar bo‘yicha kirim sanasi.
- Har bir partiyaning haqiqiy narxi.
- Qolgan miqdor.
- Chiqimlarda FIFO tartibi.
- Akt raqami.
- Tarixiy narxlar.
- Valyuta va birlik konvertatsiyasi, agar mavjud bo‘lsa.

Bugungi narxni tarixiy hisobotlarga avtomatik qo‘llama.

Agar tarixiy FIFO hisoblash uchun partiya ma’lumotlari yetishmasa, ularni sun’iy yaratma. Muammoni audit hisobotida ko‘rsat.

## 12. Summa va JAMI hisob-kitobini tuzatish

Hozirgi hisobotlarda jadvaldagi mahsulotlar summasi bilan JAMI qiymati mos kelmayapti.

Aniqlangan tafovutlar:

| Davr | Hozirgi JAMI | 12 ta qator yig‘indisi | Farq |
|---|---:|---:|---:|
| Bugun | 213,661,673.61 | 137,361,673.61 | 76,300,000 |
| Hafta | 218,096,057.73 | 137,780,467.73 | 80,315,590 |
| Oy | 173,517,723.13 | 132,615,633.13 | 40,902,090 |
| Yil | 175,443,723.13 | 134,541,633.13 | 40,902,090 |

Bu qiymatlar hozirgi jadvaldagi 12 ta mahsulot summalarini qo‘shish orqali tekshirilgan.

Quyidagilarni audit qil:

- JAMI boshqa mahsulotlarni ham hisoblayaptimi?
- Yashirin yoki filtrlangan mahsulotlar qo‘shilyaptimi?
- Oldingi davr summalari cache orqali chiqyaptimi?
- Duplicate mahsulotlar mavjudmi?
- Bir mahsulot bir necha marta hisoblanmoqdami?
- Frontend va backend turli datasetlardan foydalanmoqdami?
- Pagination sababli faqat ayrim mahsulotlar ko‘rinmoqdami?
- Turli omborlar qiymatlari aralashib ketganmi?

Bir xil filter scope uchun:

```text
Grand Total = SUM(Product Inventory Values)
```

Agar jadvalda pagination mavjud bo‘lsa, sahifa summasi va barcha filtrlangan mahsulotlar summasi alohida ko‘rsatilishi mumkin.

JAMI qiymatini faqat yuqoridagi misollarga moslashtirish uchun hardcode qilma.

Barcha hisob-kitoblar dinamik ravishda real ma’lumotlardan shakllansin.

## 13. Period Consistency — davrlar o‘rtasidagi muvofiqlik

Kunlik, haftalik, oylik va yillik hisobotlar bir xil ma’lumotlar manbasi hamda bir xil biznes qoidalaridan foydalanishi kerak.

Tekshir:

```text
Weekly Inflow = SUM(Daily Inflows)

Monthly Inflow = SUM(Daily Inflows)

Yearly Inflow = SUM(Monthly Inflows)
```

Xuddi shu qoidalar chiqimlar uchun ham ishlasin.

Davr chegaralari bir xil bo‘lgan holatlarda:

```text
Previous Period Closing Balance =
Next Period Opening Balance
```

Bir xil sana va vaqt bilan tugaydigan kunlik, oylik va yillik hisobotlarda bir xil mahsulot va ombor uchun yakuniy qoldiq bir xil bo‘lishi kerak.

Narxlash metodologiyasi ham bir xil bo‘lsa, yakuniy ombor qiymati ham mos kelishi kerak.

Muhim:

- Kirim va chiqim vaqt oralig‘i bo‘yicha yig‘iladi.
- Yakuniy qoldiq muayyan vaqt nuqtasidagi qiymat hisoblanadi.
- Kunlik qoldiqlarni qo‘shib oylik qoldiq hosil qilma.
- Oylik qoldiqlarni qo‘shib yillik qoldiq hosil qilma.

## 14. Cache va frontend state management

Sana o‘zgarganda eski ma’lumotlar qolib ketish muammosini tekshir.

Quyidagilarga e’tibor ber:

- Query keys.
- API request parameters.
- Cache keys.
- State management.
- Memoization.
- Stale data.
- Race conditions.
- Request cancellation.
- Loading states.
- Error states.
- Empty states.

Cache key hisobotga ta’sir qiladigan barcha parametrlarni o‘z ichiga olishi kerak.

Masalan:

```text
reportType
startDate
endDate
warehouseId
productId
categoryId
```

Faqat mavjud va amalda ishlatiladigan filtrlarni qo‘llash kerak.

2026-yil ma’lumotlari yuklanayotgan paytda foydalanuvchi 2027-yilni tanlasa, kechikib kelgan eski API response yangi davr ma’lumotlarini almashtirib yubormasin.

Yangi davr tanlanganda oldingi davr raqamlarini yangi sana ostida ko‘rsatma.

## 15. Single Source of Truth

Bir xil ko‘rsatkich uchun tizimning turli joylarida turli hisoblash formulalari bo‘lmasin.

Hisoblash mantiqini mavjud arxitekturaga mos ravishda markazlashtir.

Quyidagi modullar bir xil tasdiqlangan hisoblash qoidalaridan foydalansin:

- Ombor jadvali.
- Dashboard KPI kartalari.
- Mahsulot tafsilotlari.
- Grafiklar.
- Analytics.
- Excel export.
- PDF export.
- Kunlik hisobot.
- Haftalik hisobot.
- Oylik hisobot.
- Yillik hisobot.

Frontend imkon qadar backenddan kelgan tasdiqlangan natijalarni ko‘rsatsin.

Frontendda mustaqil, boshqacha biznes formulalari paydo bo‘lishining oldini ol.

## 16. Data Validation va Reconciliation

Ma’lumotlar yaxlitligini avtomatik tekshiradigan validatsiyalar yarat.

Har bir mahsulot uchun:

```text
Balance Difference =
Expected Closing Balance - Recorded Closing Balance
```

Agar farq ruxsat etilgan aniqlik chegarasidan katta bo‘lsa, tizim buni aniqlashi kerak.

Quyidagi holatlarni tekshir:

- Duplicate transaction.
- Missing transaction.
- Missing opening balance.
- Negative inventory.
- Invalid quantity.
- Invalid price.
- Missing product ID.
- Invalid warehouse ID.
- Invalid transaction date.
- Missing batch.
- Incorrect total.
- Unexpected future actual transaction.
- Unit conversion mismatch.

Tafovut aniqlanganda hisob-kitobni sun’iy ravishda moslashtirma.

Diagnostic log yoki audit natijasida quyidagilarni ko‘rsat:

- Mahsulot.
- Davr.
- Ombor.
- Kutilgan qiymat.
- Amaldagi qiymat.
- Tafovut.
- Tegishli operatsiyalar.
- Muammoning aniqlangan sababi.

Moliyaviy hisob-kitoblarda floating-point precision muammolarini tekshir.

Pul hisoblash uchun mavjud stackka mos Decimal yoki aniq moliyaviy arifmetikadan foydalan.

Yaxlitlash qoidalarini barcha hisobotlarda bir xil qil.

## 17. Har bir raqamni tekshirish imkoniyati

Direktor yoki administrator jadvaldagi raqamning qayerdan kelganini aniqlay olishi kerak.

Mavjud drill-down funksiyasi bo‘lsa, uni to‘g‘ri ma’lumotlarga bog‘la. Zarur bo‘lsa, minimal tafsilot ko‘rish imkoniyatini qo‘sh.

Masalan, Aysberg mahsulotining oylik kirimi 26,319.9 kg bo‘lsa, tegishli operatsiyalarni tekshirish mumkin bo‘lsin:

- Sana.
- Akt raqami.
- Miqdor.
- Birlik.
- Narx.
- Partiya.
- Ombor.
- Operatsiya turi.
- Hujjat holati.

Tafsilotlar yig‘indisi asosiy jadvaldagi qiymatga mos kelishi shart.

Haftalik sarf va yetish muddati uchun hisoblash formulasi, foydalanilgan davr va haqiqiy ma’lumotlar ko‘rsatilishi kerak.

## 18. Frontend holatlarini to‘g‘ri boshqarish

Quyidagi holatlarni bir-biridan ajrat:

**Loading:** Ma’lumot yuklanmoqda.

**Success:** Haqiqiy ma’lumotlar mavjud.

**Empty:** Tanlangan davrda operatsiyalar yoki hisobot ma’lumotlari mavjud emas.

**Zero:** Haqiqiy hisob-kitob natijasi 0.

**Unknown:** Hisoblash uchun ma’lumot yetarli emas.

**Error:** Ma’lumotni olish yoki hisoblashda xatolik yuz berdi.

Operatsiya bo‘lmagan tarixiy kun uchun oldingi davrdan o‘tgan haqiqiy qoldiq mavjud bo‘lishi mumkin. Bunday holatda kirim va chiqim 0, qoldiq esa real qiymat bo‘ladi.

Kelajakdagi davr uchun esa haqiqiy yakuniy qoldiq mavjud deb ko‘rsatilmasin.

Xatolik yuz berganda eski ma’lumotlarni muvaffaqiyatli yangi natija sifatida ko‘rsatma.

## 19. Majburiy testlar

Unit test, integration test va zarur end-to-end testlarni yoz.

Quyidagi holatlarni alohida tekshir:

| Test | Kutiladigan natija |
|---|---|
| Bugungi sana | Faqat bugungi vaqtgacha real operatsiyalar |
| O‘tgan hafta | Faqat tanlangan haftaga tegishli operatsiyalar |
| O‘tgan oy | Haqiqiy tarixiy hisob-kitob |
| O‘tgan yil | Haqiqiy tarixiy hisob-kitob |
| To‘liq kelajakdagi yil | Empty State |
| Qisman kelajakdagi davr | Faqat mavjud real ma’lumotlar |
| Kelajakdagi oy | Empty State |
| Operatsiyasiz tarixiy kun | Tasdiqlangan o‘tuvchi qoldiq |
| Kirim mavjud | Qoldiq to‘g‘ri oshadi |
| Chiqim mavjud | Qoldiq to‘g‘ri kamayadi |
| Oshxonaga chiqim | Ikki marta hisoblanmaydi |
| Duplicate transaction | Takroran hisoblanmaydi |
| Bekor qilingan hujjat | Hisobga olinmaydi |
| FIFO partiyalar | To‘g‘ri ombor qiymati |
| Qoldiq 0 | Yetish muddati to‘g‘ri hisoblanadi |
| Sarf 0 | Infinity yoki NaN chiqmaydi |
| JAMI | Tegishli mahsulotlar summasiga teng |
| Sana tez o‘zgartirilishi | Eski response yangi natijaga aralashmaydi |
| API xatosi | Fake yoki default raqamlar chiqmaydi |
| Tarixiy ma’lumot yetishmasligi | Unknown holati |
| Vaqt zonasi chegarasi | Operatsiyalar to‘g‘ri kunga tushadi |

Test uchun yaratilgan sun’iy fixture ma’lumotlari faqat izolyatsiyalangan test muhitida ishlatilishi mumkin. Ular production ma’lumotlariga aralashmasin.

## 20. Ishni bajarish tartibi

### Phase 1 — Audit

- Loyihaning mavjud arxitekturasini o‘rgan.
- Ma’lumotlar manbalarini aniqlash.
- Database querylarni tekshirish.
- API endpointlarni tekshirish.
- Har bir ustunning hisoblash formulasini aniqlash.
- Hardcoded va fallback qiymatlarni qidirish.
- Sana va cache muammolarini aniqlash.
- Root Cause Analysis bajarish.

### Phase 2 — Backend Fix

- Sana filtrlarini tuzatish.
- Database querylarni tuzatish.
- Boshlang‘ich va yakuniy qoldiqlarni tuzatish.
- Kirim va chiqim hisoblashni tekshirish.
- Haftalik sarfni tuzatish.
- FIFO qiymatlashni tekshirish.
- JAMI hisoblashni tuzatish.

### Phase 3 — Frontend Fix

- Sana filtrlarini API bilan to‘g‘ri bog‘lash.
- Oldingi davr ma’lumotlarining qolib ketishini bartaraf etish.
- Loading, Empty, Error, Unknown va Zero holatlarini ajratish.
- Jadval va grafiklarning mosligini ta’minlash.
- KPI kartalarini haqiqiy natijalarga bog‘lash.

### Phase 4 — Validation

- Mavjud real ma’lumotlar bilan tekshirish.
- Kunlik, haftalik, oylik va yillik hisobotlarni solishtirish.
- Kelajakdagi davrlarni tekshirish.
- Tafovutlar sabablarini aniqlash.
- Automated testlarni ishga tushirish.

### Phase 5 — Final Audit Report

Yakuniy audit hisobotida quyidagilarni taqdim et:

1. Aniqlangan barcha xatolar.
2. Har bir xatoning asl sababi.
3. Xatolik mavjud bo‘lgan fayllar.
4. O‘zgartirilgan fayllar.
5. Eski va yangi hisoblash formulalari.
6. Har bir ustunning haqiqiy ma’lumotlar manbasi.
7. Oldingi va tuzatilgan natijalar.
8. Test natijalari.
9. Hali yechilmagan ma’lumotlar tafovutlari.
10. Yetishmayotgan tarixiy ma’lumotlar.
11. Qolgan xavflar va cheklovlar.

## 21. Acceptance Criteria

Vazifa quyidagi shartlar bajarilgandagina yakunlangan hisoblanadi:

- [ ] Barcha biznes raqamlari real ma’lumotlardan olinadi.
- [ ] Sana filtrlari backend va frontendda to‘g‘ri ishlaydi.
- [ ] Kelajakdagi davrlarda eski raqamlar chiqmaydi.
- [ ] Boshlang‘ich qoldiq tanlangan davrga mos.
- [ ] Yakuniy qoldiq haqiqiy operatsiyalar bilan asoslanadi.
- [ ] Kirim va chiqim ikki marta hisoblanmaydi.
- [ ] Oshxonaga berilgan mahsulotlar to‘g‘ri hisoblanadi.
- [ ] Haftalik sarf aniq metodologiya asosida hisoblanadi.
- [ ] Yetish muddati to‘g‘ri ishlaydi.
- [ ] FIFO hisoblash qoidasi saqlanadi.
- [ ] JAMI tegishli mahsulotlar summasiga mos keladi.
- [ ] Tarixiy narxlar to‘g‘ri ishlatiladi.
- [ ] Dashboard va jadvallardagi raqamlar bir-biriga mos.
- [ ] Cache boshqa davr ma’lumotlarini qaytarmaydi.
- [ ] Har bir raqamning manbasini tekshirish mumkin.
- [ ] Production tizimida mock va fake data mavjud emas.
- [ ] Mavjud funksiyalar buzilmagan.
- [ ] Automated testlar muvaffaqiyatli ishlaydi.
- [ ] Aniqlanmagan tafovutlar yashirilmagan.

## Yakuniy ko‘rsatma

Bu oddiy UI tuzatish vazifasi emas. Bu ERP tizimining Data Integrity, Business Logic, Financial Accuracy va Reporting Reliability bo‘yicha kompleks auditi.

Raqamlarni bir-biriga moslashtirish uchun sun’iy qiymatlar yaratma. Avval ularning haqiqiy manbasini aniqlab, keyin hisoblash mantig‘ini tuzat.

Tizim bilmagan qiymatni bilgandek ko‘rsatmasligi kerak.

Noto‘g‘ri raqam chiqarishdan ko‘ra, ma’lumot yetarli emasligini ko‘rsatish afzal.

Mavjud tizimni o‘rganishdan boshla, muammolarni kod darajasida tuzat va natijalarni real ma’lumotlar bilan isbotla.