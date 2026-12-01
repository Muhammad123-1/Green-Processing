# QUALITY_GATE.md — Release Quality Gate

Har qanday release (staging yoki production) quyidagi majburiy tekshiruvlar **100% PASS** bo‘lmaguncha bloklanadi:

| # | Tekshiruv | Holat / Buyruq |
|---|---|---|
| 1 | TypeScript static typecheck | `npx tsc --noEmit` (exit 0) |
| 2 | ESLint / Lint | `npm run lint` |
| 3 | Unit & Business Regression Suites (6 to‘plam) | `npm run test:all` (zero fail, zero skip) |
| 4 | Production Build | `npm run build` (exit 0, barcha routelar kompilatsiya) |
| 5 | Migration Safety Check | `prisma/migrations` da destructive DDL (`DROP TABLE CASCADE`, `TRUNCATE`) yo‘qligi; takliflar `prisma/proposals/` da |
| 6 | Read-Only Integrity & Duplicate Audit | `npx tsx scripts/audit-duplicates-and-integrity.ts` |
| 7 | Isolated Test PostgreSQL Write/Concurrency E2E | `TEST_DATABASE_URL` bo‘lsa ishlaydi; bo‘lmasa **BLOCKED** deb e’lon qilinadi (productionga test yozish taqiqlanadi) |
| 8 | Independent Reviewer Sign-off | Developer dan mustaqil tekshiruv |
