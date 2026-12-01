# RELEASE_CHECKLIST.md — Production Release Gate

## Pre-Release Verification
- [x] `npx tsc --noEmit` — Exit 0
- [x] `npm run test:all` (barcha 6 unit/regression test to‘plami) — 0 fail
- [x] `npm run build` — Exit 0
- [x] `READ-ONLY` Neon DB tekshiruvlari (`verify-director-requirements-live.ts`, `verify-supply-live.ts`, `audit-duplicates-and-integrity.ts`)
- [x] `prisma/migrations` da tasdiqlanmagan DDL yo‘q (takliflar `prisma/proposals/` ichida izolyatsiyalangan)
- [ ] **Izolyatsiyalangan test PostgreSQL bazasida DDL migratsiya + concurrency E2E** (`BLOCKED`: `TEST_DATABASE_URL` sozlanmagan)
- [ ] **Biznes me’yorlari tasdig‘i** (`APPROVED_YIELD_AND_LEAD_TIME`, `DAILY_PRODUCTION_PLANS`, ABC chegaralari, OTD/OTIF qoidalari)
- [ ] **Mustaqil Reviewer & Direktor Deploy Tasdig‘i**

## Non-Destructive Rollback Plan
1. Muammo aniqlansa ilovani avvalgi barqaror commitga (`fe56b26` yoki `e8b4cd1`) qaytarish (kod rollback).
2. `Setting` (`ERP_DIGITAL_DOCUMENTS_V1`, `ERP_IDEMPOTENCY_KEYS_V1`, `SUPPLY_*`, `PRODUCTION_DAILY_PLANS_V1`) va `AuditLog` yozuvlari o‘chirilmaydi (`DROP TABLE` / `TRUNCATE` yo‘q).
3. Eslatma: Agar yangi PO/DigitalDocument postinglari bajarilgan bo‘lsa, rollbackdan oldin yangi yozuvlarni to‘xtatish va reconciliation tekshiruvini o‘tkazish shart.
