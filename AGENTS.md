# AGENTS.md — Green Processing ERP Engineering Rules

Har bir AI agent va dasturchi ushbu loyihada quyidagi majburiy qoidalarga rioya qilishi shart:

## 1. Qat’iy texnik cheklovlar
- Stack: Next.js + React + TypeScript + Prisma + PostgreSQL Neon. Tashqi integratsiyalar (1C va h.k.) qo‘shilmaydi.
- Production Neon PostgreSQL bazasiga ruxsatsiz DDL migratsiya, `db push`, `seed`, `reset` yoki test ma’lumot yozish taqiqlanadi.
- Barcha `GET` API endpointlar **qat’iy READ-ONLY** bo‘lishi shart (mutatsiya taqiqlanadi).
- Tarixiy yozuvlar avtomatik o‘chirilmaydi; mahsulot/ta’minotchi nomlari biznes tasdig‘isiz avtomatik birlashtirilmaydi.
- Noma’lum qiymatlar (`null`) hech qachon soxta `0`, `100%`, `85% yield` yoki `30 kun saqlash` bilan almashtirilmaydi.
- FIFO ombor baholash (`fifoSync` / FIFO batches) saqlanadi; vaznli o‘rtacha xarid narxi FIFO o‘rnini bosmaydi.
- Yangi Ledger prototipi ruxsatsiz faollashtirilmaydi.

## 2. Majburiy Developer Workflow (10 bosqich)
1. Mavjud kod va DB schemasini o‘rganish (`Existing code analysis`).
2. Aniq implementatsiya rejasi (`Implementation plan`).
3. Qabul mezonlari (`Acceptance criteria`).
4. Feature branch (`Feature branch`).
5. Minimal zarur o‘zgarishlar (`Minimal scoped diff`).
6. Avtomatlashtirilgan testlar (`npx tsx --test ...`).
7. Git diff ko‘rib chiqish (`Git diff review`).
8. **Mustaqil Reviewer tasdig‘i** (bitta AI agentning o‘z ishiga bergan `PASS` bahosi yetarli emas).
9. Izolyatsiyalangan staging / test PostgreSQL verifikatsiyasi.
10. Production deploy va DDL migratsiya uchun alohida inson tasdig‘i.

## 3. Mustaqil Reviewer nazorat ro‘yxati
Reviewer bevosita quyidagilarni tekshirishi shart (developer hisobotidagi raqamlarga ko‘r-ko‘rona ishonmasdan, mustaqil hisob bilan solishtirib):
- `git diff` hajmi va vazifa doirasiga mosligi
- Schema va migration xavfsizligi (destructive DDL yo‘qligi)
- API shartnomasi, Zod/input validatsiya va server RBAC
- Idempotency, poyga holatlari (`version` / atomik `$transaction`) va dublikat himoyasi
- Hisoblash funksiyalari (`Prisma.Decimal`, nol maxrajda `null`, birliklar alohidaligi)
- Test assertions haqiqiy biznes qiymatlarini tekshirayotgani (faqat HTTP 200 emas)
