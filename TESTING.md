# TESTING.md — Automated Testing Policy

## 1. Test to‘plamlari
- `scripts/integrity-and-documents.test.ts` — P0–P3 dublikat himoyasi, idempotency, hujjat lifecycle (`DRAFT → POSTED → REVERSED`), RBAC, GET read-only va 16 majburiy regression holatlari.
- `scripts/supply-module.test.ts` — Demand planning, Safety Stock/ROP, PO qabul, OTD/OTIF, ABC va Supply RBAC.
- `scripts/director-requirements.test.ts` — Kalendar haftalar, narx analitikasi, ko‘p tillilik, Reja vs Haqiqiy, Brak/chiqindi, Ombor svetofori.
- `scripts/inventory-report.test.ts` — Asosiy FIFO, saqlanish qonuni, 28 kunlik sarf va `AbortController` himoyasi.
- `scripts/inventory-phase3.test.ts` & `scripts/inventory-phase4.test.ts` — Ledger, backfil dry-run va integratsiya himoyasi.

## 2. Qoidalar
- Production Neon PostgreSQL bazasiga test yozuvlari yozilmaydi.
- Testlar faqat HTTP 200 emas, aniq miqdor, summa, foiz, birlik va status invariantlarini tekshirishi shart.
- Bajarilmagan testlar hech qachon `PASS` deb belgilanmaydi (`NOT_RUN` yoki `BLOCKED`).
