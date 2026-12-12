# PROMPT — «Tasdiqlash zanjiri»: korxonada inson omilini olib tashlash

**Loyiha:** Green Processing ERP (`Green_Processing/`)
**Asos:** kod tahlili, 2026-12-11, branch `fix/supply-audit`, oxirgi commit `4498b2f`
**Kimga:** shu loyihada ishlaydigan AI dasturchi agent (Claude Code, Cursor, Codex va h.k.)

> Avval `AGENTS.md` ni o'qing — undagi qoidalar shu hujjatdan ustun. Loyiha DEVELOPMENT bosqichida.
> Kod identifikatorlari inglizcha; UI matnlari o'zbekcha (lotin) va ruscha, mavjud `LanguageProvider` uslubida.

---

## 0. Vazifa bir qarashda

Korxonaga kirgan mahsulot har safar qo'ldan-qo'lga o'tganda **ikkala tomon tasdig'i** bilan o'tishi kerak:
bergan tomon «berdim» deydi, olgan tomon **o'zi tortib** «qabul qildim» deydi. Tasdiqlanmagan har bir
topshiriqning muddati (SLA) bor: muddat o'tsa tizim **SMS** yuboradi va masalani yuqoriga (rahbar → direktor)
ko'taradi. Miqdorlar farq qilsa, tizim o'zi **«farq ishi»** ochadi: ikkala tomon izoh yozadi, direktor hal
qiladi. Hech bir yozuv jimgina tahrirlanmaydi yoki o'chirilmaydi.

Egasining misoli:
> «Sklad 70 kg tomatni chiqimga yozsa, bu ishlab chiqarishning kunlik rejasiga *"70 kg tomat — qabul qiling"*
> bo'lib tushishi kerak. Ishlab chiqarish tasdiqlamasa — SMS. Sex 60 kg deb qabul qilsa — *"men 70 kg berdim,
> nega sizda 60 kg?"* degan savolni tizim o'zi qo'yishi kerak. Har kim bir-birining ishini tasdiqlab
> ishlamasa, nazorat bo'lmaydi.»

**Shu topshiriqda bajariladi — 1-bosqich (4-bo'lim):** Sklad → Sex va Sklad → Oshxona topshirish nazorati;
farq ishlari; in-app + SMS eskalatsiya; direktor «Nazorat markazi»; mavjud teshiklarni yopish.
**Faqat reja yoziladi — 2–3-bosqichlar (8-bo'lim):** egasi alohida buyurgandan keyin bajariladi.

---

## 1. Zanjir: kim kimga nima topshiradi

```
 Ta'minot (SUPPLY) ── buyurtma (Order)
        │
        ▼
 Ta'minotchi ──yuk──▶ Zavsklad (WAREHOUSE_MANAGER)              H1  GoodsReceipt — bor, yaxshi ishlaydi
                            │
                            ▼
                     Sifat nazorati (QUALITY_CONTROL)            H2  kiruvchi nazorat / karantin   (3-bosqich)
                            │
                            ▼
                     Sklad (WAREHOUSE) ──chiqim──▶ Sex (PRODUCTION)   H3   ★ 1-BOSQICH
                            │           └─────────▶ Oshxona (KITCHEN)  H3k  ★ 1-BOSQICH
                            ▲                          │
                            └────── qaytarish ─────────┤                 H4  (2-bosqich)
                     GP ombori ◀──── tayyor mahsulot ──┤                 H5  (2-bosqich)
                     QC / Inspektor ◀──── brak ────────┘                 H6  (2-bosqich)
                     Kun yopilishi: sexdagi material balansi             H7  (2-bosqich)

 Direktor (DIRECTOR): barcha ochiq tasdiqlar, farqlar, kechikishlar va SMS jurnalini ko'radi; farqlarni hal qiladi.
```

---

## 2. O'zgarmas tamoyillar (har bir qarorni shular bilan tekshiring)

1. **Ikki imzo.** Har bir topshirish — alohida hujjat. Bergan: kim, qancha, qachon. Olgan: kim, *o'zi tortgan*
   miqdor, qachon. Olgan tasdiqlamaguncha mahsulot «qabul kutilmoqda» holatida turadi.
2. **O'zini o'zi tasdiqlash va birovning nomidan tasdiqlash yo'q.** Bergan odam qabul qila olmaydi. Sklad oshpaz
   nomidan, direktor yoki admin sex nomidan «qabul qildim» bosa olmaydi. Direktor tasdiqlamaydi, faqat
   **farqni hal qiladi**.
3. **Bitta fakt — bitta yozuv.** «Sexga 70 kg tomat berildi» faqat bir marta yoziladi: uni jismonan qilgan odam,
   o'sha paytda yozadi. Kunlik Расход, ish stolidagi «xomashyo olindi» va boshqa jurnallar shu hujjatdan
   **hisoblanadi**, qo'lda qayta yozilmaydi.
4. **Tasdiqlangandan keyin jim tahrir yo'q.** Qabul qilingan hujjatning miqdori o'zgarmaydi. Xato bo'lsa, farq
   ishi orqali tuzatiladi va kim, qachon, nima uchun tuzatgani tarixda qoladi. Hech bir yozuv jismonan
   o'chirilmaydi — faqat sababi bilan bekor qilinadi.
5. **Farq hech qachon avtomatik oqlanmaydi.** Ruxsat etilgan chegaradan (tolerance) katta farq avtomatik farq
   ishini ochadi, keyin izoh va direktor qarori keladi. «Tabiiy yo'qotish» kabi sababni tizim o'zi yozmaydi.
6. **Vaqt — serverniki.** Hujjat sanasi va vaqti mijozdan olinmaydi. Orqaga sana qo'yishga faqat direktor yoki
   admin sabab yozib, `isBackdated` belgisi bilan ruxsat oladi.
7. **Har bir kutishning muddati va eskalatsiyasi bor.** Muddat o'tsa: in-app → Telegram/SMS → rahbar →
   direktor. Har bir yuborilgan xabar jurnalga yoziladi.
8. **Noma'lum qiymat 0 emas** (AGENTS.md qoidasi). Tasdiqlanmagan miqdor `null` bo'ladi, hisobotlarda
   «kutilmoqda» deb ko'rsatiladi.
9. **Hakam — server.** RBAC, Zod validatsiya, `$transaction`, optimistic lock (`version`) va idempotentlik —
   hammasi serverda.

---

## 3. Hozirgi holat — kod tahlili

> Quyidagilar 2026-12-11 dagi kod bo'yicha topildi. Ishni boshlashdan oldin **har birini kodda qayta
> tekshiring**: kod o'zgargan bo'lishi mumkin. Farqni hisobotda yozing.

### 3.1 Stack va infratuzilma
- Next.js 16 (App Router), React 19, TypeScript, Prisma 5.22, PostgreSQL (Neon). Ilova Vercel'da
  (`green-processing.vercel.app`) ishlaydi; Electron (`desktop/`) va Android WebView (`android-app/`) shu
  URL'ni ochadi.
- Sessiya: `src/app/actions/auth.ts` → `getSession()` qaytaradi: `{ id, role, name, supplierId }` (HMAC
  imzolangan cookie). Middleware API route'larni himoya qilmaydi: har bir route `getSession()` ni chaqirib,
  rolni o'zi tekshiradi.
- Rollar: `DIRECTOR, ADMIN, QUALITY_CONTROL, INSPECTOR, PRODUCTION, TECHNOLOGY, WAREHOUSE, WAREHOUSE_MANAGER,
  SUPPLY, ACCOUNTING, HR, KITCHEN, SECURITY, DEGUSTATION, LOGISTICS, SUPPLIER`.
  Egasining atamalari: direktor = `DIRECTOR`; sifat nazoratchisi = `QUALITY_CONTROL` (+ `INSPECTOR`);
  ta'minotchi (ta'minot bo'limi) = `SUPPLY`; ishlab chiqarish = `PRODUCTION`; sklad = `WAREHOUSE` (omborchi,
  sexga beradi) va `WAREHOUSE_MANAGER` (zavsklad, yukni qabul qiladi).
- **Namuna sifatida oling:** `src/lib/goodsReceipt.ts` va `src/lib/goodsReceiptService.ts`. U yerda sof
  qoidalar (test qilingan) va DB ishi alohida, 1% tolerance (`RECEIPT_TOLERANCE_SHARE`), `DISCREPANCY →
  CONFIRMED` oqimi va ketma-ket raqam (`nakladnoyNumber` + `nextNakladnoyNumber(tx, year)`) bor. Yangi modul
  ham shu uslubda yozilsin.
- Testlar: `node:test` + `tsx` (`scripts/*.test.ts`, `npm run test:all`). Tekshiruv buyruqlari:
  `npx tsc --noEmit`, `npm run test:all`, `npm run build` (yoki `npm run quality-gate`).
- Bildirishnomalar: `src/app/api/notifications/route.ts` hech narsani saqlamaydi, har so'rovda hisoblaydi.
  Imzo kutayotgan sifat aktlari uchun `persistent: true` namunasi bor. UI:
  `src/components/layout/NotificationCenter.tsx`.
- Telegram: `src/lib/telegram/bot-service.ts` (`sendEmployeeNotification`, `sendTopicNotification`;
  `TelegramSession` jadvali telegramId ↔ erpUserId bog'laydi).
- Cron: `vercel.json` dagi hamma cron kuniga 1 marta ishlaydi. Himoya — `Authorization: Bearer ${CRON_SECRET}`
  (namuna: `src/app/api/shop-report/auto-archive/route.ts`).
- Yordamchilar: `tashkentDate()` (`src/lib/reportPeriod.ts`), `serverErrorResponse` (`src/lib/apiErrorResponse.ts`),
  `withIdempotencyGuard` (`src/lib/idempotencyGuard.ts`), `toUzLatin` (`src/lib/cyrillicToUz.ts`),
  `resolveProductMeta(name).canonicalId` (`src/lib/productTaxonomy.ts`), `src/lib/units.ts`.
- Mijoz keshi: `src/lib/clientCache.ts` va `src/lib/erpCache.ts` (`resolveCacheDomainsForPrismaWrite`).
  Route ro'yxati `scripts/generate-client-cache-routes.ts` orqali yaratiladi (`npm run cache:routes`).

### 3.2 Zanjirning hozirgi bo'g'inlari

| Bo'g'in | Hozir qayerda yoziladi | Kim tasdiqlaydi | Holat |
|---|---|---|---|
| H1 Ta'minotchi → Zavsklad | `Order` → `GoodsReceipt` (`/receiving`) | Zavsklad tortadi; farqni SUPPLY yoki DIRECTOR hal qiladi | ✅ ikki tomonlama; ❌ muddat va SMS yo'q |
| H2 Zavsklad → QC | `IncomingRawMaterialAct`, `QualityDecisionAct` | QC (majburiy emas) | ⚠️ `decisionRating @default(4)` — tekshirilmagan partiya «Yaxshi» bo'lib ko'rinadi; QC qarorisiz ham chiqim qilinadi |
| H3 Sklad → Sex (asosiy oqim) | `ShopExpense.materials` — kunlik **jami** raqam; sklad qo'lda kiritadi (`RashodContent.tsx` → `PUT /api/shop-report/expenses`) | ❌ hech kim | sex tasdiqlamaydi |
| H3, sexning o'z yozuvi | `ProductionDeskEntry`, `kind='RAW'` (`ProductionDesk.tsx` → `POST /api/production/desk`) | ❌ | sex o'zi qo'lda yozadi; sklad chiqimiga bog'lanmagan |
| H3, `StockTransfer` | `POST /api/transfers`, `POST /api/transfers/[id]/handshake` | ⚠️ | kod bor, lekin sex UI ulanmagan: `src/components/production/ProductionContent.tsx` hech qayerda import qilinmagan |
| H3k Sklad → Oshxona | `StockTransfer` (`RashodContent.tsx` ~609–632-qatorlar: `autoAccept: true`, `receiverName: 'Bosh oshpaz'`) | ❌ sklad oshpaz nomidan «qabul qiladi» | |
| H5 Sex → GP | `ShopExpense.outputs` (`PUT /api/shop-report/gp`, sklad yozadi) va desk `OUTPUT` (sex yozadi) | ❌ | ikki manba, solishtirilmaydi |
| H4 Sex → Sklad (qaytarish) | `RawMaterialMovementLog.returnedFromProductionKg` | ❌ | qo'lda |
| H7 Kun yopilishi | `closePlanDay` (`src/lib/dailyPlanService.ts`), `rawUsedQty` qo'lda kiritiladi | ❌ | qabul qilingan miqdor bilan solishtirilmaydi |

### 3.3 Topilgan teshiklar (1-bosqichda yopiladi)
1. **`src/app/api/transfers/[id]/handshake/route.ts`**
   - Rol tekshirilmaydi: **har qanday** foydalanuvchi, jumladan chiqim bergan omborchining o'zi ham tasdiqlay oladi.
   - Status tekshirilmaydi: `ACCEPTED` hujjatni qayta «tasdiqlab», miqdorni o'zgartirish mumkin.
   - Farq bo'lib, sabab yozilmasa, tizim o'zi `'Tortishdagi tabiiy yo'qotish'` deb yozib qo'yadi, ya'ni farqni o'zi oqlaydi.
   - Tranzaksiya va `version` yo'q: ikki kishi bir vaqtda bossa, poyga holati yuz beradi.
2. **`src/app/api/transfers/route.ts` (POST)**
   - `autoAccept` va `receiverName`: bergan odam olgan odam nomidan qabul qiladi.
   - `issuedDate` mijozdan keladi, ya'ni orqaga sana qo'yish mumkin.
   - `transferNumber` = `TR-YYYY-` + `Date.now()` ning oxirgi 6 raqami: to'qnashish xavfi bor, raqamlar ketma-ket emas.
   - `inventoryBatch` dan to'g'ridan-to'g'ri ayiradi (3.4-bandga qarang).
3. **`src/app/api/transfers/[id]/route.ts`**
   - `PUT`: qabul qilinganidan keyin ham 24 soat ichida `issuedQuantity` o'zgartiriladi; `discrepancy` qayta
     hisoblanmaydi; FIFO bo'yicha bir nechta partiyadan yechilgan bo'lsa ham faqat bitta `batchId` tuzatiladi.
   - `DELETE`: hujjat **jismonan o'chiriladi**.
4. **`ProductionDeskEntry` RAW** — sexning «skladdan oldim» yozuvi sklad chiqimiga bog'lanmagan; sex xohlagan raqamni yozadi.
5. **`IncomingRawMaterialAct.decisionRating @default(4)`** — QC tekshirmasa ham partiya «Yaxshi» bo'lib turadi (3-bosqichda tuzatiladi).
6. **Telefon:** `User` modelida telefon yo'q. Telefon `Employee.phone` da (`Employee.userId @unique` orqali
   bog'lanadi) va **faqat HR va Direktorga** ko'rinadi (`src/lib/staffAccess.ts` → `canViewStaffPay`).
7. **Shaxs:** `auth.ts` umumiy akkauntlarni (`warehouse`, `production`, … parol `123`) avtomatik yaratadi;
   parollar ochiq matnda solishtiriladi. Sexdagi planshetda hamma bitta `production` akkauntidan ishlasa,
   «kim qabul qildi» degan savol ma'nosini yo'qotadi. Yechim — 4.12-bo'lim (PIN). Parol xavfsizligi bu
   topshiriqqa kirmaydi, lekin hisobotda eslatib o'ting.
8. **Maxfiy kalit:** `src/lib/telegram/bot-service.ts` da Telegram bot tokeni kodning o'ziga fallback sifatida
   yozilgan va u git tarixida bor (4.9-bo'limga qarang).

### 3.4 Muhim: ombor qoldig'ining haqiqiy manbai
`src/lib/fifoSync.ts` → `syncInventoryBatchesFromDailyBalances()` partiyalar (`InventoryBatch`) qoldig'ini
**ShopArrival (kirim) va ShopExpense (Расход) kunlik balansidan qayta hisoblaydi** va ortiqcha partiyalarni nolga
tushiradi (faqat `INVENTORY_LEDGER_MODE=ledger` bo'lsa bu qadam o'tkazib yuboriladi). Bundan kelib chiqadi:
- `StockTransfer` ning `inventoryBatch` dan to'g'ridan-to'g'ri ayirgani keyingi sync'da yo'qolib ketadi.
- Hozir sklad qoldig'ining haqiqiy manbai — `ShopExpense.materials`.
- **Yangi tizim ikkinchi, raqobatchi qoldiq manbasini yaratmasin.** To'g'ri yo'l: chiqim hujjatlaridan shu
  kunning `ShopExpense.materials` dagi zanjir maydonlari avtomatik hisoblanadi, keyin mavjud
  `syncInventoryBatchesFromDailyBalances()` va `autoSyncShopReportForDates()` chaqiriladi (xuddi
  `PUT /api/shop-report/expenses` dagidek). Qoldiq ikki marta ayrilmasligini test bilan isbotlang.
  Ledger rejimi (`src/lib/ledger/*`) bilan mosligini ham tekshiring.

### 3.5 Bitta fakt — bir necha joyda
«Sexga N kg X berildi» hozir bir-biridan mustaqil holda kamida shu joylarda yozilishi mumkin (tekshiring):
`ShopExpense.materials`, `ProductionDeskEntry(RAW)`, `StockTransfer.issuedQuantity`,
`RawMaterialMovementLog.issuedKg`, `IncomingRawMaterialAct.shopIssuedKg/shopIssuedDate`. Ular hech qachon
solishtirilmaydi — inson omili aynan shu yerda. 1-bosqichda birinchi uchtasi bitta hujjatga bog'lanadi,
qolganlari 2-bosqichda.

---

## 4. 1-BOSQICH — hozir bajariladi

### Atamalar
- **Chiqim hujjati (transfer)** — `StockTransfer` (kengaytiriladi): skladdan sex yoki oshxonaga bir martalik berish.
- **Zanjir materiallari** — tizim orqali beriladigan materiallar ro'yxati (sozlamada saqlanadi). Boshlanishiga
  12 ta asosiy xomashyo: `fifoSync.ts` dagi `SYRYE_12_DEFS`, `shopReport.ts` dagi `EXPENSE_FIELDS` ga mosligi
  bilan. Qadoq, kimyo va gigiyena hozircha eskicha qoladi, keyin qo'shiladi.
- **Tasdiqlash vazifasi** (`ConfirmationTask`) — «kimdir nimanidir falon vaqtgacha tasdiqlashi kerak».
  Eskalatsiya shu yerdan boshqariladi. Keyingi bosqichlarda GoodsReceipt, QC va GP ham shu mexanizmga ulanadi.
- **Farq ishi** (`DiscrepancyCase`) — chegaradan katta farq uchun avtomatik ochiladigan ish.
- **Tolerance** — ruxsat etilgan farq. Default: `max(1%, 0.2 kg)`; dona uchun farqqa yo'l qo'yilmaydi. Material
  bo'yicha sozlamada o'zgartiriladi.

### 4.1 Ma'lumotlar modeli (Prisma)
> Mavjud maydonlarni o'chirmang va nomini o'zgartirmang. Schema loyihada qanday qo'llanishini tekshiring:
> `prisma/migrations` da bitta migratsiya bor, `package.json` da esa `db:push` turibdi — amaldagi usulga
> rioya qiling. Katta ma'lumot o'zgarishidan oldin `data/backups/` ga JSON zaxira oling.
> Quyidagi modellar — taklif. Kodga moslab o'zgartirishingiz mumkin, lekin 2-bo'limdagi tamoyillar o'zgarmaydi.

**a) `StockTransfer` kengaytiriladi** (u allaqachon «berildi ↔ qabul qilindi ↔ farq» ni ifodalaydi):
```prisma
  // --- Tasdiqlash zanjiri ---
  initiatedBy       String    @default("ISSUER") // ISSUER: sklad berdi | RECEIVER: sex «hujjatsiz oldim» dedi
  workDate          String?   // YYYY-MM-DD (Toshkent); server hisoblaydi
  canonicalId       String?   // material: resolveProductMeta(name).canonicalId
  expenseField      String?   // EXPENSE_FIELDS[].field; Расход shu orqali hisoblanadi
  planGroupId       String?   // reja guruhi (tomato, koul …); berishda yoki qabulda tanlanadi
  receiverRole      String?   // PRODUCTION | KITCHEN
  dueAt             DateTime?
  effectiveQty      Float?    // Расход'ga kiradigan miqdor; default = issuedQuantity; faqat farq ishi qarori o'zgartiradi
  receivedPhotoUrl  String?   // tarozi surati (ixtiyoriy)
  confirmMethod     String?   // SESSION | PIN
  isBackdated       Boolean   @default(false)
  cancelledAt       DateTime?
  cancelledById     Int?
  cancelledByName   String?
  cancelReason      String?
  version           Int       @default(1)
  // + @@index([workDate]), @@index([status, dueAt])
```
`status` qiymatlari: mavjudlari saqlanadi, ikkitasi qo'shiladi:
`IN_TRANSIT` (qabul kutilmoqda) · **`CLAIMED`** (sex «oldim» dedi, sklad tasdiqlashi kerak) · `ACCEPTED` ·
`DISCREPANCY` (farq bilan qabul qilindi, farq ishi ochilgan) · `REJECTED` · **`CANCELLED`**.
`CLAIMED` holatida skladning miqdori hali ma'lum emas. Buni qanday ifodalashni (`issuedQuantity` ni nullable
qilish yoki alohida `claimedQty` maydoni) mavjud kodga qarab o'zingiz tanlang. Shartlar: miqdor Расход'ga faqat
sklad tasdiqlagandan keyin kiradi, noma'lum miqdor 0 deb ko'rsatilmaydi.

**b) Yangi modellar:**
```prisma
/// Kimdir nimanidir muddatgacha tasdiqlashi kerak. Eskalatsiya shu yerdan boshqariladi.
model ConfirmationTask {
  id              Int       @id @default(autoincrement())
  entityType      String    // STOCK_TRANSFER | DISCREPANCY_CASE  (keyin: GOODS_RECEIPT, INCOMING_QC, GP_HANDOVER, WASTE, DAY_CLOSE)
  entityId        Int
  step            String    // ACCEPT | CONFIRM_ISSUE | EXPLAIN_ISSUER | QC_REVIEW | RESOLVE
  assigneeRole    String
  assigneeUserId  Int?      // aniq odam bo'lsa
  title           String    // "Tomat 70 kg — skladdan (TR-2026-000123)": bildirishnoma va SMS uchun
  link            String    // UI havolasi
  status          String    @default("OPEN") // OPEN | DONE | CANCELLED
  dueAt           DateTime
  escalationLevel Int       @default(0)
  nextActionAt    DateTime  // cron shu vaqtdan keyin qaraydi
  createdAt       DateTime  @default(now())
  doneAt          DateTime?
  doneById        Int?
  doneByName      String?

  @@unique([entityType, entityId, step])
  @@index([status, nextActionAt])
  @@index([assigneeRole, status])
}

/// Farq ishi. Avtomatik ochiladi, hech qachon avtomatik yopilmaydi.
model DiscrepancyCase {
  id                Int       @id @default(autoincrement())
  number            String    @unique // FR-2026-000001 (ketma-ket, nakladnoyNumber kabi)
  kind              String    // TRANSFER_QTY | TRANSFER_REJECTED | CLAIM_DISPUTED  (keyin: DAY_BALANCE, RECEIPT …)
  entityType        String    // STOCK_TRANSFER
  entityId          Int
  workDate          String
  canonicalId       String?
  materialName      String
  unit              String
  issuedQty         Float     // sklad «berdim» (70)
  receivedQty       Float     // sex «oldim» (60); rad etilsa 0
  diffQty           Float     // issuedQty - receivedQty (10)
  issuerUserId      Int?
  issuerName        String
  receiverUserId    Int?
  receiverName      String
  receiverReason    String?   // qabul qilishda yozilgan sabab
  issuerExplanation String?
  qcNote            String?   // sifat sababli rad etilganda QC xulosasi
  status            String    @default("OPEN") // OPEN | EXPLAINED | RESOLVED
  resolution        String?   // ISSUER_ERROR | RECEIVER_ERROR | LOSS | RETURNED
  warehouseQty      Float?    // qaror bo'yicha: skladdan haqiqatda chiqqan miqdor
  shopQty           Float?    // qaror bo'yicha: sex haqiqatda olgan miqdor
  lossQty           Float?    // warehouseQty - shopQty
  lossType          String?   // NATURAL | RESPONSIBLE | UNKNOWN
  responsibleUserId Int?
  resolutionNote    String?
  resolvedById      Int?
  resolvedByName    String?
  resolvedAt        DateTime?
  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt

  @@index([status])
  @@index([workDate])
  @@index([entityType, entityId])
}

/// Faqat qo'shiladigan (append-only) voqealar jurnali. Hech qachon tahrirlanmaydi.
model ChainEvent {
  id         Int      @id @default(autoincrement())
  entityType String
  entityId   Int
  event      String   // ISSUED | CLAIMED | ACCEPTED | ACCEPTED_WITH_DIFF | REJECTED | CANCELLED | ISSUE_CONFIRMED |
                      // REMINDED | ESCALATED | CASE_OPENED | CASE_EXPLAINED | QC_REVIEWED | CASE_RESOLVED
  qty        Float?
  data       Json     @default("{}") // oldingi va yangi qiymat, sabab, dispatch id …
  actorId    Int?
  actorName  String
  actorRole  String
  at         DateTime @default(now())

  @@index([entityType, entityId])
  @@index([at])
}

/// SMS va Telegram xabarlari: outbox va yetkazish holati
model NotificationDispatch {
  id                Int       @id @default(autoincrement())
  dedupeKey         String    @unique // "task:123:L2:user:45:SMS" — cron qayta ishlasa ham ikkinchi marta yuborilmaydi
  channel           String    // SMS | TELEGRAM
  taskId            Int?
  caseId            Int?
  recipientUserId   Int?
  recipientName     String
  phone             String?   // faqat serverda ishlatiladi; API javobida niqoblanadi
  templateKey       String
  text              String
  status            String    @default("QUEUED") // QUEUED | SENT | DELIVERED | FAILED | SKIPPED
  provider          String?   // eskiz | console | dry-run
  providerMessageId String?
  error             String?
  attempts          Int       @default(0)
  createdAt         DateTime  @default(now())
  sentAt            DateTime?
  deliveredAt       DateTime?

  @@index([status, createdAt])
  @@index([taskId])
}
```
**c) `ProductionDeskEntry` ga** `stockTransferId Int?` (+ `@@index`) va `source String @default("MANUAL")`
(`MANUAL | TRANSFER`) qo'shiladi. Qoida: bitta transferga faqat **bitta faol** (o'chirilmagan) RAW yozuvi
to'g'ri keladi; buni servis kafolatlaydi.
**d) `User` ga:** `pinHash String?`, `pinFailedCount Int @default(0)`, `pinLockedUntil DateTime?`.
**e) Sozlamalar:** `Setting` jadvalida `key = 'CHAIN_CONTROL_V1'` (JSON); default qiymatlar 5-bo'limda.
**f) Kesh:** yangi modellarni `src/lib/erpCache.ts` → `resolveCacheDomainsForPrismaWrite` ga qo'shing.

### 4.2 Holatlar mashinasi

**Chiqim hujjati (`StockTransfer`)**

| # | Holatdan | Harakat | Kim | Shart | Natija | Yon ta'sirlar |
|---|---|---|---|---|---|---|
| T1 | — | `issue` | `WAREHOUSE` | material zanjirda; qty > 0; vaqtni server qo'yadi | `IN_TRANSIT` | `ACCEPT` vazifasi (`receiverRole`, `dueAt = now + acceptSlaMinutes`); `effectiveQty = issuedQuantity`; Расход qayta hisoblanadi; `ChainEvent ISSUED`; qabul qiluvchilarga in-app xabar |
| T2 | `IN_TRANSIT` | `accept(receivedQty)`, farq ≤ tolerance | SEX uchun `PRODUCTION`, OSHXONA uchun `KITCHEN`; **bergan odam emas** | `version` mos keladi | `ACCEPTED` | vazifa `DONE`; sexda desk RAW yozuvi (`source=TRANSFER`); `ChainEvent ACCEPTED` |
| T3 | `IN_TRANSIT` | `accept(receivedQty)`, farq > tolerance | o'sha | sabab majburiy (≥ 10 harf) | `DISCREPANCY` | vazifa `DONE`; desk RAW = `receivedQty`; `DiscrepancyCase (TRANSFER_QTY)`; `EXPLAIN_ISSUER` va `RESOLVE` vazifalari; omborchi va direktorga darhol in-app; farq `instantDirectorSms` dan katta bo'lsa direktorga darhol SMS |
| T4 | `IN_TRANSIT` | `reject(category, reason)` | o'sha | category: `NOT_RECEIVED`, `WRONG_ITEM`, `QUALITY` yoki `OTHER`; sabab majburiy | `REJECTED` | `DiscrepancyCase (TRANSFER_REJECTED, receivedQty = 0)`; `QUALITY` bo'lsa `QC_REVIEW` vazifasi (`QUALITY_CONTROL`); `EXPLAIN_ISSUER`, `RESOLVE` |
| T5 | `IN_TRANSIT` | `cancel(reason)` | bergan odam `cancelWindowMinutes` ichida; DIRECTOR yoki ADMIN istalgan paytda | sabab majburiy | `CANCELLED` | vazifa `CANCELLED`; `effectiveQty = 0`, Расход qayta hisoblanadi; qabul qiluvchiga in-app xabar |
| T6 | — | `claim(receivedQty)` («skladdan hujjatsiz oldim») | `PRODUCTION` / `KITCHEN` | material zanjirda; sabab majburiy | `CLAIMED` | `CONFIRM_ISSUE` vazifasi (`WAREHOUSE`); desk RAW hozircha yozilmaydi; Расход'ga kirmaydi |
| T7 | `CLAIMED` | `confirmIssue(issuedQty)` | `WAREHOUSE`; **da'vo qilgan odam emas** | — | farq ≤ tolerance bo'lsa `ACCEPTED`, aks holda `DISCREPANCY` | T2/T3 dagi kabi; `effectiveQty = issuedQty`; Расход qayta hisoblanadi; desk RAW yoziladi |
| T8 | `CLAIMED` | `disputeClaim(reason)` («men bermaganman») | `WAREHOUSE` | sabab majburiy | `DISCREPANCY` | `DiscrepancyCase (CLAIM_DISPUTED, issuedQty = 0)`; direktor hal qiladi |
| — | yakuniy holatlar | har qanday tahrir yoki o'chirish | hech kim | — | **409 / 405** | tuzatish faqat farq ishi qarori orqali |

**Farq ishi (`DiscrepancyCase`)**
- `explain` — bergan tomon izoh yozadi (≥ 10 harf). Qabul qiluvchining sababi qabul paytida yozilgan bo'ladi.
  Izoh yozilgach holat `EXPLAINED` ga o'tadi.
- `qcReview` — faqat `QUALITY` sababli rad etilganda: QC xulosasi (`qcNote`).
- `resolve` — **DIRECTOR**. Bergan tomonning izohi kelgan yoki `EXPLAIN` muddati o'tgan bo'lishi shart (ikkinchi
  holatda «izoh berilmadi» deb yoziladi). Direktor ishning tomoni (bergan yoki olgan) bo'lsa, hal qila olmaydi.
  Izoh (≥ 10 harf) majburiy.

| Qaror | Ma'nosi | warehouseQty | shopQty | Natija |
|---|---|---|---|---|
| `ISSUER_ERROR` | sklad noto'g'ri yozgan (aslida 60 bergan) | receivedQty | receivedQty | `effectiveQty → 60`; Расход qayta hisoblanadi (sklad qoldig'iga 10 qaytadi) |
| `RECEIVER_ERROR` | sex noto'g'ri tortgan (aslida 70 olgan) | issuedQty | issuedQty | desk RAW tuzatiladi: eski yozuv sababi bilan «o'chiriladi» (`deletedAt` + `deleteReason`), yangisi yoziladi |
| `LOSS` | oraliqda yo'qolgan (to'kilgan, o'g'irlangan yoki tabiiy) | issuedQty | receivedQty | `lossQty = 10`; `lossType`: `NATURAL`, `RESPONSIBLE` (+ `responsibleUserId`) yoki `UNKNOWN` |
| `RETURNED` | faqat rad etilganda: mahsulot skladga qaytgan; buni sklad o'z izohida tasdiqlagan bo'lishi shart | 0 | 0 | `effectiveQty = 0`; Расход qayta hisoblanadi |

Har bir qaror `ChainEvent CASE_RESOLVED` ga oldingi va yangi qiymatlar bilan yoziladi; ishning hamma vazifalari `DONE` bo'ladi.
Ixtiyoriy: `LOSS` ni mavjud `ExecutiveWastageLog` (direktorning yo'qotishlar auditi) bilan bog'lash mumkinmi — tekshiring.

### 4.3 Sof qoidalar moduli — `src/lib/chainControl.ts`
DB'siz, brauzerda ham, serverda ham ishlaydi, to'liq testlanadi (`goodsReceipt.ts` uslubida). Taxminiy ro'yxat:
```ts
export const CHAIN_SETTING_KEY = 'CHAIN_CONTROL_V1'
parseChainSettings(json)                    // noto'g'ri JSON bo'lsa → default qiymatlar
chainFieldOf(fieldOrName)                   // material → EXPENSE_FIELDS dagi maydon | null
isWithinTolerance(issued, received, unit, s) / diffOf(issued, received)
receiverRoleOf(targetLocation)              // SEX → PRODUCTION, OSHXONA → KITCHEN
canIssue / canAccept / canReject / canCancel / canClaim / canConfirmIssue / canExplain / canQcReview / canResolve / canViewControl
nextTransferState(current, action, ctx)     // 4.2-jadval: { status, effects } yoki { error, httpStatus }
resolutionEffects(case, resolution, input)  // { warehouseQty, shopQty, lossQty, effectiveQty, deskFix }
planEscalation(task, s, now)                // { level, recipients, channels, nextActionAt } | null
isQuietHour(now, s)
dedupeKey(...parts)
normalizeUzPhone(raw)                       // → '998XXXXXXXXX' | null
maskPhone(phone)                            // '998 90 *** ** 67'
renderSms(templateKey, vars)                // { text, segments, isGsm7 }
deriveChainExpense(transfers, date, s)      // ShopExpense.materials uchun { 'ТОМАТЫ': 70, … }
transferNumber(year, seq) / caseNumber(year, seq)
```

### 4.4 Servis — `src/lib/chainControlService.ts`
- Funksiyalar: `issueTransfer`, `acceptTransfer`, `rejectTransfer`, `cancelTransfer`, `claimTransfer`,
  `confirmIssue`, `disputeClaim`, `explainCase`, `qcReviewCase`, `resolveCase`, `recomputeChainExpense(date, tx)`,
  `runDueEscalations(now)`, `deliverDispatch(id)`.
- Har bir mutatsiya bitta `prisma.$transaction` ichida bajariladi. Optimistic lock:
  `updateMany({ where: { id, status, version }, data: { …, version: { increment: 1 } } })`; `count !== 1`
  bo'lsa 409 qaytadi. Shu tranzaksiya ichida `ChainEvent` yoziladi va vazifalar ochiladi yoki yopiladi.
- Raqamlar ketma-ket va to'qnashuvsiz bo'lsin: `TR-2026-000123`, `FR-2026-000001` (`nextNakladnoyNumber` kabi).
- Расход o'zgaradigan harakatlar (issue, cancel, confirmIssue, resolve): commit'dan keyin
  `syncInventoryBatchesFromDailyBalances()`, `autoSyncShopReportForDates([date])`,
  `invalidateSupplyDashboardCache()` va kesh epoch'ini oshirish. **Javob qaytarishdan oldin `await` qiling**
  yoki `after()` dan foydalaning. Vercel'da «fire-and-forget» qilmang — `fifoSync.ts` dagi izohda aytilganidek,
  javobdan keyin ishlayotgan kod uzilib qoladi.
- `ACCEPT` va `CONFIRM_ISSUE` vazifalari faqat `chainStartAt` dan keyin yaratilgan hujjatlar uchun ochiladi.
  Eski `IN_TRANSIT` yozuvlar uchun SMS yuborilmaydi (4.15).

### 4.5 API
Hamma yozish endpoint'larida: `getSession()`, `chainControl.ts` orqali RBAC, Zod validatsiya,
`serverErrorResponse`. `issue` va `claim` uchun `Idempotency-Key` (`withIdempotencyGuard`) ishlatiladi.
**GET endpoint'lar faqat o'qiydi** (`/api/cron/*` bundan mustasno).
```
POST /api/transfers                        issue (WAREHOUSE): { expenseField|productId, qty, unit?, receiverRole|targetLocation, planGroupId?, note? }
GET  /api/transfers?date=&status=&scope=   rolga qarab filtr: sklad — sklad hujjatlari (tasdiqlanishi kerak bo'lgan CLAIMED lar ham); sex — SEX; oshxona — OSHXONA; direktor/admin — hammasi
POST /api/transfers/[id]/accept            { receivedQty, reason?, planGroupId?, photoUrl?, actorUserId?, pin?, version }
POST /api/transfers/[id]/reject            { category, reason, actorUserId?, pin?, version }
POST /api/transfers/[id]/cancel            { reason, version }
POST /api/transfers/claim                  { expenseField, receivedQty, reason, planGroupId?, actorUserId?, pin? }
POST /api/transfers/[id]/confirm-issue     { issuedQty, version }
POST /api/transfers/[id]/dispute           { reason, version }
POST /api/transfers/[id]/handshake         eski yo'l: accept'ga yo'naltiriladi (qoidalar bir xil)
PUT  /api/transfers/[id]                   409: tahrir yo'q (bekor qilib, yangi hujjat yarating)
DELETE /api/transfers/[id]                 405: o'chirish yo'q (cancel ishlating)

GET  /api/chain/tasks?scope=mine           bildirishnomalar va panellar uchun
GET  /api/chain/cases?status=&from=&to=    tomonlar — o'z ishlarini; DIRECTOR, ADMIN, QC — hammasini
POST /api/chain/cases/[id]/explain         { text }
POST /api/chain/cases/[id]/qc-review       { note } (QUALITY_CONTROL)
POST /api/chain/cases/[id]/resolve         { resolution, lossType?, responsibleUserId?, note } (DIRECTOR)
GET  /api/chain/control?from=&to=          direktor paneli ma'lumotlari
GET|PUT /api/chain/settings                DIRECTOR / ADMIN
POST /api/chain/sms-test                   DIRECTOR / ADMIN: o'z raqamiga test SMS
POST /api/me/pin                           o'z PIN'ini o'rnatish yoki almashtirish
GET|POST /api/cron/chain-escalations       Bearer CRON_SECRET
POST /api/sms/eskiz-callback?secret=       yetkazish hisoboti (ixtiyoriy)
```

### 4.6 Kunlik Расход (`ShopExpense`) bilan integratsiya
1. `recomputeChainExpense(date, tx)`: har bir zanjir maydoni uchun shu `workDate` dagi, `CANCELLED` bo'lmagan va
   `effectiveQty != null` bo'lgan transferlarning `effectiveQty` yig'indisi olinadi. Natija
   `ShopExpense.materials` ga `EXPENSE_FIELDS[].aliases[0]` kaliti bilan yoziladi (`applyExpenseRow` mantig'i:
   0 bo'lsa kalit o'chiriladi). Zanjirga kirmagan maydonlarga tegilmaydi. `balances.expenseMeta` ga
   `updatedBy: 'Tizim (chiqim hujjatlari)'` yoziladi.
2. Oshxona: oshxonaga beriladigan chiqim hozir qanday saqlanishini tekshiring (`EXPENSE_FIELDS` dagi `КУХНЯ`
   maydoni, `/api/shop-report/kitchen-expenses`, `KITCHEN_EXPENSE_FIELDS`) va shu tamoyil bilan ulang.
3. `chainStartDate` dan boshlab `PUT /api/shop-report/expenses` zanjir maydonlarini qo'lda o'zgartirishni rad
   etadi (409, aniq xabar bilan: «Bu material endi chiqim hujjatlaridan hisoblanadi»). `/api/shop-report/import`
   bu maydonlarni o'tkazib yuboradi va ogohlantirish chiqaradi.
4. `RashodContent.tsx`: zanjir ustunlari shu sanalar uchun faqat o'qiladi. Katakda yig'indi va hujjatlar soni
   ko'rinadi, bosilsa hujjatlar ro'yxati ochiladi.
5. Zanjir rejimida transfer `InventoryBatch` ni to'g'ridan-to'g'ri **kamaytirmasin**: qoldiq faqat Расход →
   fifoSync orqali o'zgaradi. Ikki marta ayirish yo'qligini test bilan ko'rsating.

### 4.7 Sex ish stoli va kunlik reja
1. Umumiy komponent `IncomingTransfersPanel`: «Skladdan keldi — qabul qiling (N)». U uchta joyda turadi:
   `/production` (`FactoryProductionContent` → `ProductionDesk.tsx`, eng tepada), `/daily-plan`
   (`DailyPlanBoard.tsx`) va `/kitchen`.
   - Karta: material, kim bergan, vaqt, muddatgacha qolgan vaqt yoki kechikish. Tugmalar: **[Tortdim — qabul
     qilish]** va **[Rad etish]**.
   - **Ko'r-ko'rona tortish** (`blindReceiving`, default yoqilgan): qabul qiluvchi berilgan miqdorni ko'rmaydi
     va o'zi tortgan raqamni kiritadi. Saqlangandan keyin tizim solishtirib natijani ko'rsatadi. Maqsad — odam
     tortmasdan «70» ni ko'chirib yozib qo'ymasligi.
   - Farq chegaradan katta bo'lsa, sabab maydoni majburiy bo'ladi. Ixtiyoriy: tarozi surati (mavjud
     `CameraCapture` + `/api/upload` → R2).
   - Material o'sha kun rejasidagi bir nechta guruhga kerak bo'lsa (`rawNeedsFor`), qabul qiluvchi guruhni
     tanlaydi; bitta guruhga kerak bo'lsa, guruh avtomatik qo'yiladi.
   - «Skladdan hujjatsiz oldim» tugmasi `claim` (T6) ni ochadi.
2. Desk RAW: guruhning hamma materiallari zanjirda bo'lsa (masalan, `koul` uchun karam va sabzi), qo'lda RAW
   tugmasi o'chadi va «Skladdan qabul qilganda avtomatik yoziladi» degan yozuv chiqadi. `POST /api/production/desk`
   bunday guruh uchun `kind=RAW` ni rad etadi (ichki `source=TRANSFER` bundan mustasno).
3. Avtomatik RAW yozuvi: `date = transfer.workDate` (o'sha reja kuni `CLOSED` bo'lsa, qabul kuni olinadi va
   belgi qo'yiladi), `groupId = planGroupId`, `createdBy` = tasdiqlagan odam, `source = 'TRANSFER'`, `stockTransferId`.
4. `DailyPlanBoard`: har bir qatorda «Skladdan qabul qilindi: X kg (N hujjat) · kutilmoqda: Y kg · reja
   bo'yicha kerak: `plannedRawQty`» ko'rinadi.
5. `closePlanDay`: shu sanada `IN_TRANSIT` yoki `CLAIMED` holatidagi transfer bo'lsa, kun **yopilmaydi** va
   sababi aytiladi. `rawUsedQty` maydoni desk yig'indisidan oldindan to'ldiriladi (endi bu yig'indi to'g'ri).
   To'liq material balansi 2-bosqichda (H7) qo'shiladi.

### 4.8 Oshxona
- `RashodContent.tsx` dagi oshxona formasidan `autoAccept` va `receiverName` olib tashlanadi. Server ham ularni
  qabul qilmaydi: kelsa 400 qaytaradi.
- Oshxonani `KITCHEN` roli `IncomingTransfersPanel` orqali tasdiqlaydi. `/api/kitchen/dashboard` dagi
  `pendingHandshakes` dan foydalanish mumkin. Eskalatsiya ham shu.

### 4.9 Bildirishnoma va eskalatsiya
- **In-app:** `/api/notifications` ga joriy foydalanuvchining ochiq vazifalari qo'shiladi
  (`assigneeUserId = me`, yoki `assigneeUserId` bo'sh va `assigneeRole = mening rolim`). Ular `persistent: true`
  bo'ladi, muddati o'tgan bo'lsa `priority: 'high'`. Farq ishlarini tomonlar va direktor ko'radi. Route'dagi
  mavjud obyekt shakliga rioya qiling.
- **Eskalatsiya zinapoyasi** (sozlamada; `ACCEPT` uchun default):
  - L0 (darhol): in-app.
  - L1 (+30 daq = `dueAt`): Telegram + SMS → qabul qiluvchi rolning mas'ullari (`responsible[role]`).
  - L2 (+60 daq): SMS → shu rolning rahbari (`leads[role]`) va bergan omborchi.
  - L3 (+120 daq): SMS → direktor(lar).
  - L3 dan keyin SMS yuborilmaydi; vazifa direktor panelida qizil bo'lib turaveradi.
- **Qabul qiluvchilarni aniqlash:** `ASSIGNEE` → `assigneeUserId`, bo'lmasa `responsible[role]`. Ro'yxat bo'sh
  bo'lsa: shu roldagi telefoni bor faol foydalanuvchilar (ko'pi bilan 3 ta) va sozlamalar sahifasida
  ogohlantirish. `ROLE_LEAD` → `leads[role]`; `ISSUER` → hujjatni bergan odam; `DIRECTOR` → `directorUserIds`,
  bo'lmasa faol `DIRECTOR` lar.
- **Tungi soatlar** (`quietHours`): faqat `allowLevels` dagi darajalar yuboriladi, qolganlari tungi oyna
  tugaguncha suriladi.
- **Katta farq:** `|diff| ≥ instantDirectorSms` bo'lsa, direktorga darhol `DIFF_ALERT` SMS'i ketadi.
- **Telegram:** foydalanuvchining `TelegramSession` i bo'lsa, `sendEmployeeNotification` orqali ham yuboriladi
  (bepul; imzosini kodda tekshiring). Shu fayl bilan ishlaganda kodga yozilgan token fallback'ini olib tashlang:
  `TELEGRAM_BOT_TOKEN` `.env` da bor. Token git tarixida qolgani uchun egasi uni BotFather'da almashtirishi
  kerakligini hisobotda yozing.

### 4.10 SMS moduli — `src/lib/sms/`
- `SmsProvider` interfeysi: `send(phone, text) → { ok, id?, status?, error? }`.
  Provayderlar: `eskiz`, `console` (dev: faqat log) va `dry-run` (`smsMode = 'DRY_RUN'`: matn jurnalga
  `SKIPPED` bo'lib yoziladi, yuborilmaydi).
- **Eskiz.uz** (yangi kutubxona kerak emas, `fetch` yetadi; joriy hujjatlarini tekshiring):
  - Token: `POST https://notify.eskiz.uz/api/auth/login` (`email`, `password`) → `data.token`. Serverless'da
    xotira saqlanib qolmaydi, shuning uchun token `Setting` da (`ESKIZ_TOKEN_V1`, muddati bilan) saqlanadi;
    401 kelsa bir marta qayta login qilinadi.
  - Yuborish: `POST https://notify.eskiz.uz/api/message/sms/send` — `mobile_phone` (`998XXXXXXXXX`),
    `message`, `from` (default `4546`), ixtiyoriy `callback_url`. Javob: `{ id, status: 'waiting', … }`.
  - Test rejimida Eskiz faqat o'zining test matnlarini qabul qiladi (masalan, «Bu Eskiz dan test»). Haqiqiy
    matnlar Eskiz kabinetida shablon sifatida moderatsiyadan o'tishi kerak bo'lishi mumkin — joriy qoidani
    tekshiring. Shablonlar o'zgarmas bo'lsin, faqat `{...}` joylari o'zgaradi (12-bo'lim).
- **Dispatcher:** avval `NotificationDispatch` yaratiladi (`dedupeKey` unique; yozuv allaqachon bo'lsa — o'tkazib
  yuboriladi), keyin yuboriladi va holat yangilanadi. `FAILED` va `attempts < 3` bo'lsa, cron qayta urinadi.
  `maxSmsPerDay` ga yetilsa, keyingi xabarlar `SKIPPED` bo'ladi va direktorga in-app ogohlantirish ketadi.
- **Matn:** faqat GSM-7. `toUzLatin` bilan lotinga o'giriladi; `‘ ʻ ’` belgilari oddiy `'` ga almashtiriladi
  (aks holda UCS-2 bo'lib, bitta SMS 160 emas, 70 belgiga tushadi). Shablon ≤ 160 belgi.
- Kalitlar faqat env'da turadi (12-bo'lim). Testlarda va dev'da haqiqiy SMS yuborilmaydi.

### 4.11 Rejalashtiruvchi (cron)
- `src/app/api/cron/chain-escalations/route.ts`: `GET` (Vercel cron uchun) va `POST` (tashqi scheduler uchun),
  himoyasi `Authorization: Bearer ${CRON_SECRET}` (auto-archive'dagi tekshiruvni qayta ishlating).
  `maxDuration` qo'ying.
- Tartib: (1) `status = OPEN AND nextActionAt <= now` vazifalarni oling (limit 200); (2) `planEscalation()`;
  (3) vazifani «egallang»: `updateMany({ where: { id, status: 'OPEN', escalationLevel: joriy }, data: { escalationLevel: keyingi, nextActionAt } })`,
  `count = 0` bo'lsa boshqa ishga tushirish olgan, o'tkazib yuboring; (4) dispatch'larni yarating va yuboring;
  (5) `FAILED` larni qayta urining; (6) qisqa JSON hisobot qaytaring.
- **Vercel cheklovi:** Hobby tarifida cron kuniga ko'pi bilan 1 marta ishlaydi. Tez-tez ishlaydigan ifoda
  deploy paytida xato beradi va vaqt soat ichida suriladi. Pro'da har daqiqada ishlaydi. Shuning uchun:
  - **Pro tasdiqlanmaguncha** `vercel.json` ga `*/5 * * * *` **qo'shmang**, aks holda deploy yiqiladi.
  - Hobby bo'lsa: tashqi scheduler (masalan, cron-job.org) har 5 daqiqada `POST` qiladi, `Authorization`
    sarlavhasi bilan. Muqobili — Vercel Schedules (beta; Hobby'da kamida 15 daqiqa). Yo'riqnomani hisobotga yozing.

### 4.12 Shaxs (PIN) va telefonlar
- **PIN:** `/settings` → «Mening PIN kodim» (`MySignatureCard` uslubida): 4–6 raqam, `crypto.scrypt` + salt
  bilan xeshlanadi, ochiq holda saqlanmaydi. 5 marta xato kiritilsa, 15 daqiqaga bloklanadi. PIN o'zgarishi
  `ChainEvent` ga yoziladi.
- `requirePin = true` bo'lsa (umumiy planshet rejimi): qabul qiluvchi ro'yxatdan o'z ismini tanlaydi va PIN
  kiritadi. Server tekshiradi va **tasdiqlagan odam sifatida sessiya egasini emas, shu odamni** yozadi.
  «Bergan ≠ olgan» qoidasi ham shu shaxs bo'yicha tekshiriladi.
- **Telefonlar:** `Employee.phone` (`Employee.userId` orqali) faqat serverda o'qiladi. HR va direktordan
  boshqasiga API javobida ko'rsatilmaydi (`maskPhone`). Sozlamalar sahifasida «Zanjir rollaridagi, lekin
  telefoni yoki Employee bog'lanishi yo'q foydalanuvchilar» ro'yxati chiqsin — HR ularni to'ldiradi. Kerak
  bo'lsa, `User` ga alohida maydon qo'shish o'rniga mavjud `Employee` bog'lanishidan foydalaning.

### 4.13 UI
1. **Sklad** (`/outbound`, `RashodContent.tsx`, `WAREHOUSE`): «Sexga berish» formasi — material (zanjir
   ro'yxatidan), miqdor, kimga (Sex yoki Oshxona), ixtiyoriy reja guruhi; katta tugmalar, planshetga mos.
   Ostida bugungi hujjatlar holati bilan: ⏳ kutilmoqda (taymer bilan), ✅ qabul qilindi, ⚠️ farq, ❌ rad etildi,
   🚫 bekor qilindi. Bekor qilish tugmasi faqat ruxsat oynasida chiqadi. «Sex da'vosini tasdiqlash» bloki (`CLAIMED`).
2. **Sex va oshxona:** `IncomingTransfersPanel` (4.7).
3. **Direktor — «Nazorat markazi»** (`/director/control`; Sidebar'da `DIRECTOR`, `ADMIN`; `QUALITY_CONTROL`
   faqat o'qiydi). Bo'limlar:
   - Kutilayotgan tasdiqlar: kimdan kimga, qancha vaqtdan beri, eskalatsiya darajasi, oxirgi SMS.
   - Farq ishlari: ochiqlari tepada; «Hal qilish» oynasi.
   - Kun kesimida: material — berildi, qabul qilindi, farq, kutilmoqda.
   - Odamlar kesimida (30 kun): o'rtacha qabul vaqti, muddati o'tganlar soni, farq ishlari soni va jami kg.
   - SMS jurnali.
   `/director` bosh sahifasiga kichik vidjet: «Ochiq farqlar: N · Kechikkan tasdiqlar: M».
4. **Sozlamalar** (`/settings` → «Nazorat va SMS», `DIRECTOR`/`ADMIN`): 5-bo'limdagi qiymatlar, `responsible`,
   `leads`, direktorlar, SMS rejimi (`DRY_RUN` yoki `LIVE`), «O'zimga test SMS», telefonsiz foydalanuvchilar ro'yxati.
5. **NotificationCenter:** ochiq vazifalar doimiy (persistent) bo'lib turadi; bosilsa hujjatga olib boradi.
6. Barcha yangi matnlar o'zbekcha va ruscha (mavjud til uslubida).

### 4.14 Kesh va mavjud kod bilan moslik
- `scripts/generate-client-cache-routes.ts` dagi `ALWAYS_EXCLUDED` ga `/^\/api\/chain\//` va `/^\/api\/transfers/`
  ni qo'shing (bu ro'yxatlar vaqtga bog'liq va doim yangi bo'lishi kerak), keyin `npm run cache:routes` ni ishga tushiring.
- Mavjud `StockTransfer` yozuvlarini to'ldiring: `workDate` (`issuedAt` dan, Toshkent vaqti), `receiverRole`
  (`targetLocation` dan), `effectiveQty`. Oldindan zaxira oling.
- `ProductionContent.tsx` hozir ishlatilmaydi. Uning bo'laklaridan foydalanish mumkin, lekin faylni
  ruxsatsiz o'chirmang — hisobotda yozing.

### 4.15 Joriy etish (rollout)
- `enabled = false` default: egasi yoqmaguncha eski xulq saqlanadi.
- `chainStartDate`: shu sanadan boshlab zanjir materiallarining Расход'i faqat hujjatlardan hisoblanadi.
  Default — joriy etilgan kunning ertasi, toki bitta kunning ichida eski va yangi usul aralashmasin.
- `chainStartAt` dan oldingi `IN_TRANSIT` yozuvlar uchun vazifa ham, SMS ham yaratilmaydi: ular direktor
  panelida «eski, tasdiqlanmagan» bo'lib ko'rinadi. Deploy qilingan zahoti SMS yomg'iri bo'lmasin.
- `smsMode = 'DRY_RUN'` default: birinchi kunlarda muddatlar sozlanadi, keyin egasi `LIVE` ga o'tkazadi.
- Bu ish jarayoni o'zgarishi: omborchi kun oxirida bitta jami raqam yozish o'rniga **har bir berishni o'sha
  paytda** hujjat qiladi. Buni hisobotda egasiga alohida yozing (xodimlarga tushuntirish kerak).

---

## 5. Sozlamalar (`CHAIN_CONTROL_V1`) — default qiymatlar
```json
{
  "enabled": false,
  "chainStartDate": null,
  "chainStartAt": null,
  "chainFields": ["iceberg","tomatoes","onion","cabbage","carrot","lemon","cucumber","lolloRosso","rukkola","spinach","mint","celery"],
  "tolerance": { "share": 0.01, "minAbsByUnit": { "kg": 0.2, "кг": 0.2, "л": 0.1, "шт": 0, "dona": 0 }, "perField": {} },
  "acceptSlaMinutes": 30,
  "cancelWindowMinutes": 15,
  "blindReceiving": true,
  "requirePin": false,
  "ladder": {
    "ACCEPT":         [{ "afterMin": 30,  "to": ["ASSIGNEE"],            "channels": ["TELEGRAM", "SMS"] },
                       { "afterMin": 60,  "to": ["ROLE_LEAD", "ISSUER"], "channels": ["SMS"] },
                       { "afterMin": 120, "to": ["DIRECTOR"],            "channels": ["SMS"] }],
    "CONFIRM_ISSUE":  [{ "afterMin": 30,  "to": ["ASSIGNEE"],            "channels": ["TELEGRAM", "SMS"] },
                       { "afterMin": 60,  "to": ["ROLE_LEAD"],           "channels": ["SMS"] },
                       { "afterMin": 120, "to": ["DIRECTOR"],            "channels": ["SMS"] }],
    "EXPLAIN_ISSUER": [{ "afterMin": 240, "to": ["ASSIGNEE"],            "channels": ["SMS"] },
                       { "afterMin": 480, "to": ["ROLE_LEAD"],           "channels": ["SMS"] }],
    "QC_REVIEW":      [{ "afterMin": 60,  "to": ["ASSIGNEE"],            "channels": ["SMS"] },
                       { "afterMin": 180, "to": ["DIRECTOR"],            "channels": ["SMS"] }],
    "RESOLVE":        [{ "afterMin": 1440, "to": ["DIRECTOR"],           "channels": ["SMS"] }]
  },
  "instantDirectorSms": { "minKg": 5, "minShare": 0.05 },
  "responsible": { "PRODUCTION": [], "KITCHEN": [], "WAREHOUSE": [], "QUALITY_CONTROL": [] },
  "leads": { "PRODUCTION": [], "KITCHEN": [], "WAREHOUSE": [] },
  "directorUserIds": [],
  "quietHours": { "from": "22:00", "to": "06:00", "allowLevels": [1] },
  "smsMode": "DRY_RUN",
  "maxSmsPerDay": 150
}
```
Birliklar aralash (`kg` va `кг`, `шт`): `src/lib/units.ts` bilan normallashtiring.

---

## 6. Testlar
`scripts/chain-control.test.ts` (`node:test`) yarating va `package.json` → `test:all` ga qo'shing. Kamida
quyidagilar tekshirilsin:
1. **Tolerance:** 70 → 69,4 farq emas (1% = 0,7); 70 → 69 farq; 5 → 4,85 farq emas (minimum 0,2 kg); dona — faqat aniq teng.
2. **RBAC:** `WAREHOUSE` bera oladi, `PRODUCTION` bera olmaydi; bergan odam (hatto ADMIN bo'lsa ham) o'zi qabul
   qila olmaydi; `DIRECTOR` va `ADMIN` qabul qila olmaydi; `KITCHEN` SEX hujjatini, `PRODUCTION` OSHXONA
   hujjatini qabul qila olmaydi; ishning tomoni bo'lgan direktor uni hal qila olmaydi.
3. **Holatlar:** `ACCEPTED` ni qayta qabul qilish → 409; ruxsat oynasidan keyin bergan odam bekor qila olmaydi
   (403), direktor bekor qila oladi; yakuniy holatda tahrir → 409; farqda sababsiz qabul rad etiladi; rad
   etishda sabab majburiy; `CLAIMED` ni da'vo qilgan odamning o'zi tasdiqlay olmaydi.
4. **Qarorlar:** `ISSUER_ERROR` → `effectiveQty = received`; `RECEIVER_ERROR` → desk tuzatiladi; `LOSS` →
   `lossQty` to'g'ri; `RETURNED` faqat rad etilgan hujjat uchun va skladning izohi bilan.
5. **Eskalatsiya:** 29-daqiqada hech narsa; 30 → L1; 60 → L2; 120 → L3; keyin `null`; tungi soatlarda L2 va L3
   suriladi; `DONE` vazifaga hech narsa yuborilmaydi; `dedupeKey` (vazifa, daraja, odam, kanal) bo'yicha unikal.
6. **Telefon:** `'+998 90 123-45-67'` → `'998901234567'`; `'901234567'` → `'998901234567'`; `'12345'` → `null`; niqoblash.
7. **SMS:** hamma shablonlar GSM-7 (`‘ ʻ` belgilari yo'q), odatdagi qiymatlar bilan ≤ 160 belgi, kirilcha nomlar lotinga o'giriladi.
8. **Расход:** maydonlar bo'yicha yig'indi; `CANCELLED` kirmaydi; `effectiveQty` ishlatiladi; zanjirga kirmagan
   maydonlar o'zgarmaydi; `CLAIMED` sklad tasdiqlamaguncha kirmaydi.
9. **Regressiya:** `npm run test:all` dagi mavjud testlar (goods-receipt, daily-plan, production-desk,
   inventory-*, shop-report-auto va boshqalar) yashil qoladi.

Qo'lda e2e stsenariy (dev, `SMS_PROVIDER=console`): sklad 70 kg tomat beradi → sex 60 kiritadi → farq ishi
ochiladi → direktor `ISSUER_ERROR` qaror qiladi → shu kunning Расход'i 60 bo'ladi. Natijani hisobotga yozing.

---

## 7. Qabul mezonlari
1. Sklad 70 kg tomat beradi → sex ish stolida va `/daily-plan` sahifasida «qabul qiling» kartasi paydo bo'ladi.
2. Shu hujjatni omborchining o'zi, direktor yoki admin qabul qila olmaydi (403).
3. Sex 70 kiritadi → `ACCEPTED`; desk'dagi «xomashyo olindi» avtomatik 70 bo'ladi; zanjir materiali uchun qo'lda
   RAW yozib bo'lmaydi.
4. Sex 60 kiritadi → sababsiz saqlanmaydi; sabab bilan saqlansa → `DISCREPANCY` va `FR-…` ochiladi; omborchi
   va direktor buni darhol in-app ko'radi; farq ≥ 5 kg bo'lgani uchun direktorga darhol SMS ketadi
   (`DRY_RUN` rejimida jurnalga yoziladi).
5. 30 daqiqa ichida qabul qilinmasa → sex mas'uliga **bitta** SMS ketadi (cron 5 marta ishlasa ham); 60 → rahbar
   va omborchiga; 120 → direktorga. Har biri `NotificationDispatch` da qayd etiladi.
6. Qabul qilingan hujjatni `PUT` yoki `DELETE` qilib bo'lmaydi (409/405); bekor qilish faqat `IN_TRANSIT` da va
   sabab bilan mumkin.
7. Shu kunning `ShopExpense.materials['ТОМАТЫ']` hujjatlar `effectiveQty` sining yig'indisiga teng;
   `RashodContent` da bu katak faqat o'qiladi; qo'lda `PUT` → 409.
8. Direktor `FR-…` ni `ISSUER_ERROR` deb hal qilsa → Расход 60 ga tushadi, FIFO sync ishlaydi, `ChainEvent` da
   oldingi va yangi qiymat yozilgan.
9. Shu sanada kutilayotgan (`IN_TRANSIT` yoki `CLAIMED`) hujjat bo'lsa, rejani yopib bo'lmaydi.
10. Sex «hujjatsiz 20 kg oldim» desa, sklad tasdiqlamaguncha bu miqdor Расход'ga kirmaydi; sklad 20 desa → `ACCEPTED`.
11. Telefon raqamlar faqat HR va direktorga ochiq; SMS jurnalida boshqalarga niqoblangan holda ko'rinadi.
12. `npx tsc --noEmit`, `npm run test:all` va `npm run build` muvaffaqiyatli o'tadi.

---

## 8. 2–3-bosqichlar (hozir faqat reja; egasi alohida buyurganda bajariladi)
**2-bosqich — sex ichidagi nazorat**
- **H4 Qaytarish:** `StockTransfer` (`kind = RETURN`, sex → sklad); sklad tasdiqlaydi; Расход'dan ayiriladi.
  `RawMaterialMovementLog.returnedFromProductionKg` shu hujjatlardan hisoblanadi.
- **H5 Tayyor mahsulot:** sex «N kg aysberg tayyor» deydi → GP omborchisi qabul qiladi. `ShopExpense.outputs`
  shu hujjatlardan hisoblanadi; desk `OUTPUT` bilan bitta manbaga aylanadi.
- **H6 Brak / chiqindi:** sex brak yozadi → QC yoki inspektor rasm bilan tasdiqlaydi.
- **H7 Kun balansi:** har bir material uchun sexdagi kun boshi qoldig'i + qabul qilingan − qaytarilgan −
  ishlatilgan (chiqish foizi bo'yicha) − tasdiqlangan brak = kun oxiridagi qoldiq (sexda sanab kiritiladi).
  Farq chegaradan katta bo'lsa — `DAY_BALANCE` farq ishi ochiladi. `closePlanDay` dagi `rawUsedQty` qabul
  qilingan miqdor bilan solishtiriladi.
- `IncomingRawMaterialAct.shopIssuedKg` hujjatlardan hisoblanadigan yoki faqat o'qiladigan qilinadi.

**3-bosqich — kirish zanjiri va tahlil**
- **H1:** `GoodsReceipt` uchun SLA. Kutilgan vaqtdan N soat o'tib ham qabul qilinmagan buyurtma bo'yicha
  Zavsklad va Ta'minotga eslatma; `DISCREPANCY` N soat ichida hal qilinmasa — direktorga SMS.
- **H2:** QC darvozasi. Yangi kirim QC qarori chiqquncha karantinda turadi va sexga berilmaydi (sozlama bilan).
  Yangi aktlarda `decisionRating` default'i `null` («kutilmoqda») bo'ladi. QC uchun SLA va SMS.
- Farq ishlari ta'minotchi reytingiga ulanadi (`/api/suppliers/quality-score`).
- KPI: har bir xodimning intizom ko'rsatkichlari va oylik hisobot.
- Keyingi g'oyalar: qabul paytida partiya QR kodini skanerlash (`/api/batches/qr`, `BatchQRScanner.tsx`);
  raqamli tarozidan og'irlikni avtomatik o'qish — inson omilini to'liq olib tashlash uchun.

---

## 9. Ish tartibi va yakuniy hisobot
1. `AGENTS.md` ni o'qing. 3-bo'limdagi tahlilni kodda tekshiring; farqlarni yozib boring.
2. Qisqa reja tuzing (qaysi fayllar o'zgaradi), keyin to'xtamasdan bajaring. AGENTS.md ga ko'ra kichik qarorlarni
   o'zingiz qabul qilasiz; faqat haqiqiy biznes qarori kerak bo'lganda so'raysiz — ularning ham ko'pchiligi
   default bilan 11-bo'limda berilgan.
3. Yangi branch oching (masalan, `feat/chain-control`). Commit va push faqat egasi so'rasa.
4. Tartib: schema → `chainControl.ts` + testlar → servis → API → Расход integratsiyasi → UI → bildirishnoma, SMS
   va cron → eski teshiklarni yopish → kesh.
5. `npx tsc --noEmit`, `npm run test:all`, `npm run build`. Dev'da qo'lda e2e (6-bo'lim).
6. **Hisobot** (o'zbekcha, qisqa):
   (a) nima o'zgardi — fayllar ro'yxati;
   (b) qanday tekshirildi — test natijalari va e2e;
   (c) qaysi default'lar bilan ishlandi;
   (d) **egasi qilishi kerak bo'lgan ishlar:** Eskiz akkaunti va shablonlar tasdig'i, env o'zgaruvchilari,
       xodimlar telefonlari va Employee bog'lanishi, `responsible`/`leads` ro'yxatlari, scheduler (Vercel
       tarifiga qarab), Telegram tokenini almashtirish, omborchilar uchun yangi ish tartibi;
   (e) 2-bosqichga tayyorlik va topilgan qo'shimcha muammolar.

---

## 10. Qilinmasin
1. Ikkinchi qoldiq manbasini yaratmang; zanjir materiallari uchun `InventoryBatch` ni transfer orqali to'g'ridan-to'g'ri o'zgartirmang.
2. Hech kim boshqa odam nomidan tasdiqlamasin (`autoAccept`, `receiverName`, admin yoki direktorning «qabul qildim» tugmasi).
3. Farq sababini tizim o'zi yozmasin.
4. Yozuvlarni jismonan o'chirmang; qabul qilingan miqdorni tahrirlamang.
5. Maxfiy kalitlarni kodga yozmang. Haqiqiy SMS'ni testlarda va dev'da yubormang.
6. Pro tasdiqlanmaguncha `vercel.json` ga kuniga bir martadan ko'p ishlaydigan cron qo'shmang.
7. Telefon raqamni HR va direktordan boshqa rolga API'da ko'rsatmang.
8. GET endpoint'larda yozish bo'lmasin (`/api/cron/*` bundan mustasno).
9. `null` ni `0` bilan almashtirmang.
10. Mavjud hisobotlarni buzmang: direktor tahlili, sex hisoboti, FIFO, ta'minot dashboard. O'zgargan joylarni regressiya testi bilan tekshiring.
11. Ishlatilmayotgan `ProductionContent.tsx` ni ruxsatsiz o'chirmang.
12. 2–3-bosqichni shu safar boshlamang.

---

## 11. Egasiga savollar (javob bo'lmaguncha default bilan ishlanadi)

| # | Savol | Default |
|---|---|---|
| 1 | Ruxsat etilgan farq qancha? | 1%, kamida 0,2 kg; dona — aniq |
| 2 | Qabul qilish muddati qancha? | 30 daqiqa |
| 3 | Kimga qachon SMS ketadi? | 30 daq → sex mas'uli; 60 → sex rahbari va omborchi; 120 → direktor |
| 4 | Katta farqda direktorga darhol SMS ketsinmi? | ha, ≥ 5 kg yoki ≥ 5% bo'lsa |
| 5 | Tungi soatlar? Zavod kechasi ishlaydimi? | 22:00–06:00: faqat navbatchiga; rahbar va direktor SMS'lari 06:00 ga suriladi |
| 6 | Ko'r-ko'rona tortish (qabul qiluvchi berilgan miqdorni ko'rmaydi)? | yoqilgan |
| 7 | Sexda har kimning shaxsiy akkaunti bormi yoki umumiy planshet ishlatiladimi (PIN)? | PIN o'chirilgan, lekin o'rnatish tayyor |
| 8 | Vercel tarifi qaysi: Pro yoki Hobby? | noma'lum → tashqi scheduler yo'riqnomasi |
| 9 | Eskiz akkaunti, jo'natuvchi nomi (`4546` yoki o'zingizniki), shablonlar tasdig'i? | `SMS_PROVIDER=console`, `smsMode=DRY_RUN` |
| 10 | Расход qaysi miqdorni oladi? | sklad bergan miqdor; farq ishi qarori bilan tuzatiladi |
| 11 | Zanjir qaysi sanadan boshlanadi? | joriy etilgan kunning ertasi |
| 12 | Qaysi materiallar zanjirga kiradi? | 12 ta asosiy xomashyo; qadoq, kimyo, gigiyena — keyin |

---

## 12. Ilova

### SMS shablonlari (GSM-7, ≤ 160 belgi; Eskiz'da tasdiqlatiladi)
```
ACCEPT_REMINDER  GreenERP: {no} {material} {qty} {unit} skladdan berildi, {min} daqiqadan beri qabul qilinmadi. Tortib tasdiqlang.
ACCEPT_ESCALATE  GreenERP: {no} {material} {qty} {unit} {min} daq. qabul qilinmadi. Berdi: {issuer}. Qabul: {receiverRole}.
CONFIRM_ISSUE    GreenERP: Sex {material} {qty} {unit} oldim dedi ({no}). Sklad tasdiqlashi kerak.
DIFF_ALERT       GreenERP: FARQ {caseNo}: {material} berildi {issued}, olindi {received} {unit} (farq {diff}). {issuer} -> {receiver}.
EXPLAIN_REMINDER GreenERP: {caseNo}: {material} bo'yicha {diff} {unit} farqqa izohingiz kutilmoqda.
QC_REVIEW        GreenERP: {no} {material} sifat sababli rad etildi. QC xulosasi kerak.
RESOLVE_REMINDER GreenERP: {caseNo}: {material} {diff} {unit} farq {hours} soatdan beri hal qilinmagan.
```

### Yangi env o'zgaruvchilari
```
SMS_PROVIDER=console        # console | eskiz
ESKIZ_EMAIL=
ESKIZ_PASSWORD=
ESKIZ_FROM=4546
SMS_CALLBACK_SECRET=        # ixtiyoriy: yetkazish hisobotlari uchun
# mavjudlari: CRON_SECRET, NEXTAUTH_URL (havolalar uchun), TELEGRAM_BOT_TOKEN
```
