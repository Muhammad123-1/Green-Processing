# Direktor paneli: ombor hisobotlari auditi

Audit sanasi: 2026-11-30, Asia/Tashkent. Ushbu sana audit dalilining sanasi; dasturda joriy sana hardcode qilinmagan.

## Natija

Direktorning ombor jadvali, direktor APIlari, zaxira KPIlari, dinamika va Excel eksporti umumiy, bazani o‘zgartirmaydigan hisoblash moduliga o‘tkazildi. Eski davrga, JSON jadvaliga, joriy qoldiqqa va oldindan yozilgan narxlarga avtomatik qaytish olib tashlandi. Noma’lum qiymat `null`, haqiqiy nol `0`; UI va Excel ularni ajratadi.

Bu o‘zgarish tarixiy ma’lumotlarni tasdiqlamaydi. Bazadagi izohlanmagan tafovutlar saqlangan va diagnostikada ochiq beriladi. Ishonchli hisoblash uchun yetishmayotgan yozuvlar yaratilmagan; mavjud yozuvlarni o‘zgartirish, o‘chirish, seed yoki migratsiya bajarilmagan.

## Manbalar va oqim

Amaldagi stack: Next.js/React → Prisma → PostgreSQL. README’dagi SQLite tavsifi amaldagi `prisma/schema.prisma` bilan mos emas.

| Ko‘rsatkich | Manba va qoida |
| --- | --- |
| Mahsulot | `ShopArrival.nomenclature`, `ShopExpense` JSON kalitlari → mavjud mahsulot taksonomiyasi va xomashyo aliaslari → `canonicalId`; yagona katalog mosligi bo‘lsa `Product.id` |
| Boshlang‘ich qoldiq | Qo‘lda tasdiqlangan kunlik hisobot yoki yuqori darajadagi `balances.start/end`; undan tanlangan davr boshigacha real harakatlar qayta hisoblanadi |
| Kirim | `ShopArrival`, haqiqiy qabul holati `Принято`/ACCEPTED/APPROVED; akt kirimga ikkinchi marta qo‘shilmaydi |
| Ishlab chiqarishga chiqim | Tasdiqlangan qo‘lda tahrirlangan `balances.report.balances.expense`, keyin `balances.expense`, keyin `materials`; manbalar bir-biriga qo‘shilmaydi |
| Oshxonaga | `balances.kitchen` mahsulot kesimidagi miqdorlar; `materials.КУХНЯ` jami bilan qayta qo‘shilmaydi |
| Yakuniy qoldiq | Tasdiqlangan boshlang‘ich qoldiq + kirim − ishlab chiqarish − oshxona. Yozilgan qoldiq bilan tafovut alohida; sun’iy adjustment yaratilmaydi |
| Tayyor mahsulot | Tasdiqlangan `balances.report.outputs`, aks holda `ShopExpense.outputs`; kg noma’lum bo‘lsa quti sonidan kg yaratilmaydi |
| Partiya tannarxi | Bir xil mahsulot, sana, partiya va ta’minotchiga yagona bog‘langan, rad etilmagan tasdiqlangan `IncomingRawMaterialAct.pricePerKg` |
| Ombor qiymati | FIFO navbatidagi qolgan miqdor × o‘sha partiyaning tannarxi; boshlang‘ich partiya tannarxi noma’lum bo‘lsa qiymat ham noma’lum |
| Ko‘rsatiladigan narx | Qolgan FIFO ombor qiymati / qolgan miqdor; joriy narx tarixga qo‘llanmaydi |
| Haftalik sarf | Tanlangan davr oxirigacha 28 kalendar kun ichida mahsulot sarfi aniq yozilgan kunlardagi ishlab chiqarish + oshxona sarfi / kuzatilgan kunlar × 7 |
| Qoplash muddati | Yakuniy qoldiq / haftalik sarf; kun = hafta × 7. Sarf 0 va noma’lum sarf alohida holatlar |
| JAMI | Aynan ko‘rsatiladigan mahsulotlarning ikki xonaga yaxlitlangan qiymatlari yig‘indisi; biror qiymat noma’lum bo‘lsa jami ham noma’lum |
| Dinamika | Yuqoridagi ayni harakatlar va tayyor mahsulot yozuvlarini hafta/oy bo‘yicha guruhlash; chiqim summasi FIFO harakat tannarxidan |

Kunlik reportning `expense` miqdori oshxonani o‘z ichiga oladigan jami chiqim deb talqin qilinadi: mavjud `autoBuildDayReport` shu semantikada ishlaydi. Jadvalda uning oshxona qismi ajratiladi. `materials` manbasida ishlab chiqarish va mahsulotga ajratilgan oshxona alohida hisoblanadi. Mahsulotga ajratilmagan eski `КУХНЯ` jami mahsulotga taxminan taqsimlanmaydi; ishonchlilik muammosi qayd etiladi.

## Asl sabablar va tuzatishlar

| Xato | Eski sabab | Tuzatilgan xatti-harakat |
| --- | --- | --- |
| Kelajak yilida eski raqamlar | `stock-balance/route.ts` tanlangan sana topilmasa oxirgi DB kuni, so‘ng `2026-11-25` JSON jadvaliga qaytgan; frontend ham shunday qaytgan | To‘liq kelajak davri bo‘sh; hech qanday boshqa davrga qaytish yo‘q |
| “Bugun” aslida boshqa kun | So‘rov `latestActiveDate` bilan almashtirilgan | Bugun Asia/Tashkent kalendaridagi bugun; operatsiyasiz o‘tgan kun faqat tasdiqlangan tarixiy qoldiqni ko‘tarishi mumkin |
| Qisman kelajak davri | So‘rov oxiri kelajak bilan cheklanmagan, o‘rtacha sarf kelajak kunlaridan ta’sirlangan | Haqiqiy vaqtgacha cheklanadi; `asOf`, so‘ralgan va amaldagi davr qaytariladi |
| Tarixiy qoldiq mos emas | Birinchi/oxirgi topilgan yozuvlar, avtomatik report qoldiqlari va JSON qiymatlari aralashtirilgan | Tasdiqlangan tayanchdan qayta hisoblash; avtomatik va tasdiqlanmagan snapshotlar tayanch emas |
| Chiqim manbasi farqli | APIlar `materials`, matritsa yoki reportni turli shartlarda tanlagan | Ombor harakatlari uchun bitta ustuvorlik; tayyor mahsulot ham umumiy manbadan |
| Manfiy qoldiq yashirilgan | `Math.max(0, ...)` | Manfiy natija va uning diagnostikasi saqlanadi |
| Haftalik sarf farqli | 28 kunlik yig‘indi / 4, bir kunlik sarf × 7, faol kunlar × 6 kabi turli qoidalar | 28 kunlik ayni lookback va aniq kuzatilgan kunlar; yo‘q kunlar nol emas |
| Nol qoldiq muddati “—” | Faqat `endStock > 0` bo‘lganda hisoblangan | Qoldiq 0, sarf musbat → 0 kun/hafta |
| Narx va summa ishonchsiz | `fallbackPrice`, JSON’dagi narxlar, 14 000 quti, 900 kg xlor kabi fallbacklar | Faqat hujjat bilan bog‘langan tarixiy tannarx; yetishmasa `null` |
| JAMI 12 qatorga mos emas | DB jadvalidagi 12 sabzavotga ko‘rinmaydigan quti va xlor qiymati qo‘shilgan; JSON jadvallarida subtotal qatorlari ham bor | Oddiy mahsulot qatorlari, ko‘rinadigan sarf materiallari va mos jami; subtotal ikki marta sanalmaydi |
| 40 902 090 so‘mlik farq | Eski `2026-11-24/25` JSON’da quti 37 305 000 + xlor 3 597 090 = 40 902 090 | Ushbu qiymatlar yangi hisobotni “moslashtirish” uchun ishlatilmagan |
| So‘rovlar poygasi | Eski so‘rov javobi yangi sana ostidagi state’ni yozgan; xatoda avvalgi jadval qolgan | AbortController, so‘rov versiyasi va parametr kaliti; loading/error/empty eski natijani ko‘rsatmaydi |
| Excel ekrandan farqli | Eksport DB o‘rniga JSON va qat’iy sanali fallbackni o‘qigan | UI bilan ayni hisoblash, filtr va `null` semantikasi |
| Tarixiy FIFO navbati | Bugungi `InventoryBatch.quantity` tarixiy davrga ko‘rsatilgan | Tarixiy ekranda bugungi jonli navbat chiqarilmaydi; FIFO qiymati tarixiy harakatlardan qayta quriladi |
| PDF xulosasi dalilsiz | Tayyor matn har doim me’yorlar bajarilgani haqida xulosa chiqargan | Faqat haqiqiy KPI va ma’lumot yetishmasligi ko‘rsatiladi |

Sana oralig‘i kalendar sanalari uchun inklyuziv, UTC timestamp so‘rovlari uchun `[boshlanish, keyingi kun)` ko‘rinishida ishlaydi. Bugun oxiri hozirgi vaqtgacha kesiladi. Noto‘g‘ri sana, teskari oraliq va to‘ldirilmagan custom so‘rov HTTP 400 qaytaradi. Haftalar dushanba–yakshanba; qattiq yozilgan noyabr haftasi istisnosi olib tashlangan.

## Real bazadagi dalillar

To‘liq takrorlanuvchi dalil: [inventory-audit-results.json](inventory-audit-results.json). `npm run audit:inventory` faqat o‘qiydi va shu audit faylini yangilaydi.

- 1 576 ta `ShopArrival`, 451 ta `ShopExpense`.
- Kirimlar: 2025-08-30 — 2026-11-24; kunlik hisobotlar: 2025-08-30 — 2026-11-29.
- 293 avtomatik va 158 qo‘lda kiritilgan report. Qo‘lda kiritilganlikning o‘zi tasdiqlangan holat degani emas; tasdiqlanmagan holatlar alohida chiqariladi.
- 2 382 aktda narx mavjud. Narx mavjudligi uning ayni kirim partiyasiga yagona bog‘langanini anglatmaydi.
- 145 inventar partiyasidan faqat 12 tasida `cost` bor; `InventoryTransaction` yozuvlari soni **0**. Shuning uchun bugungi batch qoldiqlaridan ishonchli tarixiy ombor harakatlarini chiqarib bo‘lmaydi.
- Eski `fifoSync.ts` partiya miqdorlarini snapshotdan qayta yozadigan proyeksiya sifatida ishlaydi. Yangi report uni chaqirmaydi.
- Ombor harakati jurnalida 1 ta yozuv bor; `ShopArrival`/`ShopExpense` bilan mahsulot/ombor FK orqali to‘liq bog‘lanmagan.
- Aniq narx bog‘lanmagan kirimlar, yo‘q boshlang‘ich qoldiqlar, bir kanonik mahsulotga bir nechta katalog ID, ajratilmagan oshxona sarfi va qoldiq uzilishlari JSON diagnostikasida sanalgan.

Yillik misollar (tekshirilgan baza holati; bu raqamlar kodda qo‘llanmaydi):

| Mahsulot | Haqiqiy 2026 kirimi | Tanlangan manbadan chiqim | Yillik boshlang‘ich | Yakuniy ishonchli qoldiq |
| --- | ---: | ---: | --- | --- |
| Aysberg | 295 478,8 | 297 744,1 | Noma’lum | Noma’lum |
| Tomat | 357 019,1 | 360 929,5 | Noma’lum | Noma’lum |
| Oq boshli karam | 65 733,6 | 69 831,6 | Noma’lum | Noma’lum |

Eski rejadagi yillik chiqimlar bu manba tanlovi bilan mos emas. Yangi tizim yanvar uchun iyuldagi birinchi qo‘lda yozilgan qoldiqni boshlang‘ich deb olmaydi. Qayta hisoblangan va yozilgan yopilish orasidagi farqlar saqlanadi: jumladan karamda 678,7 kg, tomatda −0,1 kg, aysbergda −0,05 kg; ularning sanasi va manba yozuvlari JSON’da bor. Kichik farqlar ham yashirilmagan; hisoblash toleransi 0,0001 birlik.

“Expected” qiymat hisoblash dalili bo‘lib, tasdiqlangan haqiqiy qoldiq o‘rnida ko‘rsatilmaydi. Qoldiqlar qarama-qarshi bo‘lsa yoki mahsulotga ajratilmagan harakatlar bo‘lsa, yakuniy qiymat noma’lum. Manfiy natija alohida xato sifatida ko‘rsatiladi.

## Tekshirish va o‘zgartirilgan fayllar

- `src/lib/reportPeriod.ts`: sana, Asia/Tashkent, hozirgi vaqt va validatsiya.
- `src/lib/inventoryReport.ts`: hisoblash, FIFO, Decimal, qoplash muddati, manbalar va reconciliation.
- `src/lib/inventoryReportService.ts`: PostgreSQL repeatable-read snapshot va mavjud UI adapterlari.
- `src/lib/inventoryDynamics.ts`: shu datasetdan davriy dinamika.
- `src/lib/latestReportRequest.ts`: kechikkan javoblarni rad etish.
- `src/app/api/director/{route,stock-balance/route,executive/route,dynamics/route,export/route}.ts`: umumiy natijalar va tarixiy scope.
- `src/app/(dashboard)/director/{page,dynamics/page}.tsx`: sana tanlovi, so‘rovlar va bo‘sh/xato holatlari.
- `src/components/director/DailyStockBalanceTab.tsx`: real jadval, qidiruv, shu qatorlarga mos jami, manbalarni ochish va Excel.
- `ProductBalanceTable`, `ProductLossDrawer`, `ExecutiveKpiGrid`, `ExecutiveSummaryReportModal`: nullable ko‘rsatkichlar va audit dalili.
- `scripts/inventory-report.test.ts`, `scripts/inventory-api.test.ts`, `scripts/inspect-inventory-audit.ts`, `package.json`: takrorlanadigan tekshiruvlar.

Hisoblash testlari: `npm run test:inventory` — sana chegaralari, oldingi davrlar, kelajak, qoldiq uzluksizligi, oshxona, duplicate ID, draft/bekor qilingan hujjatlar, FIFO narxi va tartibi, nol/unknown/manfiy qiymatlar, jami, davrlar mosligi va kechikkan so‘rovlar.

HTTP integratsiya: lokal serverni `npx next dev --webpack -p 3107` bilan ishga tushirib, `npm run test:inventory-api`. Test mavjud rahbariyat foydalanuvchisining amaldagi lokal session formatidan foydalanadi; foydalanuvchi yoki hujjat yaratmaydi. Direktor sahifalari, validatsiya, barcha APIlarda kelajak davri, APIlar o‘rtasidagi moslik va Excel kataklarining real API natijasiga tengligi tekshiriladi. Bu brauzerdagi bosishlar avtomatizatsiyasi emas; UI race holati alohida boshqaruv testi bilan tekshiriladi.

## Ochiq ma’lumot cheklovlari

Yakuniy tekshiruv: 28 ta hisoblash/state testi va 6 ta HTTP integratsion test o‘tdi (jami 34). `npm run build` Prisma client generatsiyasi, TypeScript tekshiruvi va 90 ta statik sahifa generatsiyasi bilan muvaffaqiyatli tugadi. `git diff --check` xato topmadi. Mavjud Next.js middleware nomlash deprecation ogohlantirishi buildni to‘xtatmadi.

1. To‘liq tarixiy FIFO uchun tasdiqlangan boshlang‘ich partiyalar, ularning tannarxi, kirim tartibi va chiqim bog‘lanishlari yetishmaydi. Bir kunda turli narxli partiyalar va noma’lum kelish tartibi bo‘lsa qiymat chiqarilmaydi.
2. `ShopArrival` va `ShopExpense`da warehouseId/productId FK yo‘q. Jadval shop ledger scope’ini ko‘rsatadi. Omborlararo transfer, sotuv, ombordagi brak va qaytarishni shu ledger bilan bir xil harakat deb taxminan qo‘shish mumkin emas; to‘liq korxona reconciliation’i uchun hujjatlar orasidagi aniq bog‘lanish kerak.
3. Jarayon chiqindisi va storage brak jurnali alohida operatsion dalildir. Uning shop sarfiga allaqachon kirgan-kirmaganini tasdiqlovchi havola yo‘qligida yana ayirib, tenglashtiruvchi adjustment yaratilmaydi.
4. Tarixiy narx yoki snapshot yetishmasligi kod bilan to‘ldirilmaydi. Shu sabab barcha mahsulotlarga to‘liq moliyaviy summa chiqishi kutilmaydi.
5. Mavjud import yozuvlarida yagona “demo/production” provenance belgisi yo‘q. Koddagi JSON/demo fallbacklar direktorning haqiqiy hisobot oqimidan chiqarildi; bazadagi har bir import yozuvining kelib chiqishini avtomatik tasdiqlash yoki ularni taxmin bilan o‘chirish amalga oshirilmadi.
6. 28 kunlik kuzatilgan-kunlar o‘rtachasi mavjud rolling yondashuvning oshkora, izchil shakli. Bu yetishmayotgan kunlarni nol deb oladigan kalendar-kunlik prognoz emas; UI davr va kuzatilgan kunlar sonini ko‘rsatadi.
