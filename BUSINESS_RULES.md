# BUSINESS_RULES.md — Green Processing ERP

1. **Vaqt zonasi**: Barcha operatsion kun, oy va yil chegaralari `Asia/Tashkent` (`UTC+5`) bo‘yicha hisoblanadi (`src/lib/reportPeriod.ts`).
2. **Oy ichidagi hisobot haftalari**: Haftalar oy chegarasidan chiqmaydi: `1–7`, `8–14`, `15–21`, `22–28`, `29–oy oxiri` (`src/lib/calendarWeeks.ts`).
3. **Birliklar izolyatsiyasi**: `kg`, `dona`, `litr`, `quti` alohida jamlanadi (`totals.byUnit`, `warehouseStockMetrics.ts`). Aralashtirish taqiqlanadi.
4. **Valyutalar izolyatsiyasi**: `UZS`, `USD`, `EUR`, `RUB` alohida jamlanadi; tasdiqlangan kurs siyosatisiz konvertatsiya qilinmaydi.
5. **Qabul va Zaxira**: Omborga faqat QC tasdiqlagan `acceptedQuantity` kiradi. Rad etilgan (`rejectedQuantity`) yoki karantindagi miqdor foydalanish mumkin zaxiraga qo‘shilmaydi.
6. **Xomashyo vs Tayyor mahsulot**: Xomashyo (`RAW_MATERIAL` / `PRIMARY` / `SECONDARY`) hech qachon tayyor mahsulot (`FINISHED_GOOD`) bilan aralashtirilmaydi.
7. **Ko‘p tillilik (`UZ / RU / EN`)**: Product ID va hisob-kitoblar tanlangan interfeys tiliga bog‘liq emas (`productI18n.ts`).
8. **Immutability**: `POSTED` hujjatlar va tasdiqlangan qabul/kirimlar oddiy `UPDATE`/`DELETE` bilan o‘zgartirilmaydi; tuzatish faqat `REVERSE` + yangi hujjat orqali audit izi bilan bajariladi.
9. **Kelajak davrlar**: Kelajakdagi kun/oy/yil uchun haqiqiy natijalar generatsiya qilinmaydi (`EMPTY_FUTURE` / `null`).
