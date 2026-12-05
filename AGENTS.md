# AGENTS.md — Green Processing ERP (Qurilish bosqichi)

> **Holat: DEVELOPMENT.** Loyiha hali production'ga chiqmagan, faol qurilish ishlari olib borilmoqda.
> Production cheklovlari hozircha **amal qilmaydi**. Loyiha egasi "production'ga chiqdi" deganda
> ushbu fayl [docs/AGENTS.production.md](docs/AGENTS.production.md) dagi qat'iy qoidalar bilan almashtiriladi.

## 1. Stack
- Next.js + React + TypeScript + Prisma + PostgreSQL (Neon).
- Kod va izohlar: o'zgaruvchi/funksiya nomlari inglizcha, UI matnlari o'zbek/rus tilida (mavjud uslubga mos).

## 2. Agent nimalarni erkin qila oladi
- Prisma schema'ni o'zgartirish, `prisma migrate dev`, `prisma db push`, `seed` ishlatish.
- Bazadagi ma'lumotlarni yozish, tuzatish, o'chirish (dublikatlar, test/xato yozuvlar, noto'g'ri importlar).
- Mahsulot, ta'minotchi va boshqa dublikat yozuvlarni birlashtirish yoki o'chirish.
- Yangi kutubxona, modul, sahifa, API qo'shish; mavjud kodni refaktor qilish yoki qayta yozish.
- Ledger prototipi va boshqa eksperimental funksiyalarni yoqish/sinash.
- Bevosita joriy branchda ishlash, commit va push qilish (foydalanuvchi so'raganda).
- Kichik qarorlarni o'zi qabul qilib, ishni to'xtatmasdan davom ettirish; faqat haqiqatan biznes qarori kerak bo'lganda so'rash.

## 3. Tavsiya etiladigan amaliyot (majburiy emas, sifat uchun)
- O'zgartirishdan oldin tegishli kod va schema'ni o'qib chiqish.
- Bazadan katta hajmda o'chirishdan oldin `data/backups/` ga JSON zaxira olish (ma'lumotlar real Excel importlaridan kelgan).
- Xatoni tuzatganda asl sababni (root cause) topish, faqat oqibatini emas.
- Hisob-kitoblarda noma'lum qiymatni (`null`) soxta `0`/`100%` bilan almashtirmaslik — bu keyinchalik noto'g'ri hisobotlarga olib keladi.
- O'zgarishdan keyin `npm run test:all` va `npx tsc --noEmit` ishlatib tekshirish.
- Bajarilgan ish haqida qisqa va aniq hisobot berish: nima o'zgardi, nima tekshirildi, nima qoldi.

## 4. Production'ga o'tish
Foydalanuvchi "production'ga chiqdi" deganda:
1. `docs/AGENTS.production.md` mazmuni `AGENTS.md` ga ko'chiriladi (kerak bo'lsa yangilanadi).
2. Shundan keyin barcha production cheklovlari (DB'ga ruxsatsiz yozish taqiqi, mustaqil reviewer, staging verifikatsiya va h.k.) majburiy bo'ladi.
