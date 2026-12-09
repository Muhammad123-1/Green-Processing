// User guide, chapter 4: the director panel and the director's menu pages. Screenshots live in
// public/guide/director (taken as the DIRECTOR user). Pin x/y are percentages of the screenshot (1440x900).

import type { GuidePin, GuideChapter, GuideText } from './guideTypes'

const img = (name: string) => `/guide/director/${name}.jpg`
const t = (uz: string, ru: string, en: string): GuideText => ({ uz, ru, en })
const pin = (n: number, x: number, y: number, uz: string, ru: string, en: string): GuidePin => ({ n, x, y, text: t(uz, ru, en) })

export const DIRECTOR_GUIDE: GuideChapter = {
  id: 'director',
  title: t('Direktor paneli', 'Панель директора', 'Director panel'),
  flowTitle: t('Direktorning kundalik nazorati', 'Ежедневный контроль директора', "The director's daily control"),
  intro: t(
    "Direktor panelida asosiy mahsulotlar turadi: mahsulotni bossangiz, faqat uning qoldig'i, chiqimi, ishlab chiqarilgani va braki chiqadi. Kundalik nazoratni quyidagi tartibda o'tkazish qulay. Bosqichni bossangiz, uning batafsil tavsifiga o'tasiz.",
    'На панели директора — основные продукты: нажмите на продукт, и откроются только его остаток, расход, выпуск и брак. Ежедневный контроль удобно проводить в таком порядке. Нажмите на этап, чтобы перейти к его подробному описанию.',
    "The director panel shows the main products: click one to see only its stock, issue, production and brak. A daily review works best in this order. Click a step to jump to its detailed description.",
  ),
  flow: [
    { topic: 'dir-overview', text: t("Direktor panelida mahsulotni bosing: bugungi boshlang'ich qoldiq, chiqim, ishlab chiqarish, brak va qoldiq", 'На панели директора нажмите на продукт: остаток на начало, расход, выпуск, брак и остаток за сегодня', "On the director panel click a product: today's opening stock, issue, production, brak and closing stock") },
    { topic: 'dir-overview', text: t('Hafta, oy, yil yoki yillar bo\'yicha solishtiring', 'Сравните по неделе, месяцу, году или годам', 'Compare by week, month, year or years') },
    { topic: 'dir-general', text: t("«Umumiy ma'lumotlar»da mahsulotni tanlab, kirim, chiqim va brakni partiyalar bilan ko'ring", 'В «Общих данных» выберите продукт и смотрите приход, расход и брак по партиям', "In Overview pick a product and see its receipts, issues and brak by batch") },
    { topic: 'dir-analytics', text: t("Analitikada reja va haqiqiy natijani solishtiring", 'В Аналитике сравните план и факт', 'Compare plan and actual in Analytics') },
  ],
  topics: [
    // ─────────────────────────── Director panel ───────────────────────────
    {
      id: 'dir-overview',
      href: '/director',
      title: t('Direktor paneli: asosiy mahsulotlar', 'Панель директора: основные продукты', 'Director panel: main products'),
      where: t('Menyu → Direktor paneli (/director)', 'Меню → Панель директора (/director)', 'Menu → Director panel (/director)'),
      intro: t(
        "Panel ochilganda asosiy mahsulotlar (Mahsulotlar sahifasidagi «Asosiy») kartalar bo'lib turadi; «Ikkilamchi» tabida qolgan mahsulotlar. Har tabda kg va dona alohida guruh. Kartani bosing — shu mahsulot oynasi ochiladi va faqat uning ma'lumoti chiqadi: boshlang'ich qoldiq, kirim, sexga chiqim, ishlab chiqarilgan, brak (foizda) va yakuniy qoldiq.",
        'При открытии панели — основные продукты (раздел «Основные» на странице «Продукты») карточками; на вкладке «Вторичные» — остальные. На каждой вкладке кг и штуки отдельными группами. Нажмите на карточку — откроется окно продукта только с его данными: остаток на начало, приход, расход в цех, выпуск, брак (в %) и остаток на конец.',
        "The panel opens on the main products (the 'Main' list on the Products page) as cards; the 'Secondary' tab holds the rest. Each tab groups kg and pieces separately. Click a card to open that product's window with only its figures: opening stock, receipts, issued to the shop, produced, brak (%) and closing stock.",
      ),
      steps: [
        t("Mahsulot kartasini bosing — oyna «Bugun» bilan ochiladi.", 'Нажмите на карточку продукта — окно откроется на «Сегодня».', "Click a product card: the window opens on 'Today'."),
        t("«Hafta» ustiga sichqonchani olib boring: oylar ro'yxati chiqadi; oyni bosing (yoki ustiga olib boring) — yonida shu oyning haftalari chiqadi; haftani tanlang.", 'Наведите на «Неделя»: появится список месяцев; нажмите месяц — рядом появятся его недели; выберите неделю.', "Hover 'Week': the months appear; click (or hover) a month and its weeks open beside it; pick a week."),
        t("«Oy» ustida yilni ‹ › bilan tanlab, 12 oydan birini bosing. «Yil» — tanlangan yilning 12 oyi jadval bo'lib chiqadi. «Yillar» — masalan 2024 dan 2026 gacha, har yil alohida qator va jami.", '«Месяц»: выберите год стрелками ‹ › и один из 12 месяцев. «Год» — 12 месяцев года таблицей. «Годы» — например с 2024 по 2026, строка на каждый год и итог.', "'Month': choose the year with ‹ › and one of the 12 months. 'Year' shows its 12 months as a table. 'Years' shows e.g. 2024 to 2026, one row per year and a total."),
        t("Tugmani o'zini bossangiz, o'tgan safar shu tugmada tanlagan davringiz ochiladi (masalan, noyabrning 4-haftasi).", 'Нажатие на саму кнопку открывает период, выбранный в ней в прошлый раз (например, 4-ю неделю ноября).', 'Clicking the button itself opens the period you chose there last time (e.g. the 4th week of November).'),
      ],
      shots: [],
      tips: [
        t("Qoldiq kunlik hisobotdan olinadi; kunlik hisobotlar boshlanishidan (2026-yil iyul) oldingi davrlarda u birinchi yozilgan qoldiqdan kirim va chiqimlar bo'yicha orqaga hisoblanadi. Brak — sexga berilgan xomashyodan tayyor mahsulotga aylanmagan qismi (foizda). «—» — ma'lumot yo'q, 0 emas.", 'Остаток — из дневного отчёта; для периодов до начала дневных отчётов (июль 2026) он считается назад от первого записанного остатка по приходам и расходам. Брак — часть выданного в цех сырья, не ставшая готовой продукцией (в %). «—» — нет данных, а не 0.', "Stock comes from the daily report; before the daily reports began (July 2026) it is worked back from the first recorded stock through the receipts and issues. Brak is the part of the raw issued to the shop that did not become finished goods (%). '—' means no data, not 0."),
        t("«Ishlab chiqarildi» — shu xomashyodan qilingan tayyor mahsulot. Karam va sabzi birga Koul Slou, lollo rosso, rukola va shpinat birga Miks salat bo'ladi — ularda ishlab chiqarish va brak o'sha umumiy mahsulot bo'yicha ko'rsatiladi; aysbergda kesilgan va listovoy alohida chiqadi.", '«Произведено» — готовая продукция из этого сырья. Капуста и морковь вместе дают Коул Слоу, лолло россо, руккола и шпинат — Микс салат: выпуск и брак показаны по этому общему продукту; у айсберга нарезанный и листовой — отдельно.', "'Produced' is the finished product made of this raw material. Cabbage and carrot make one coleslaw, lollo rosso, rucola and spinach one salad mix: output and brak are that shared product's; iceberg shows cut and leaf separately."),
      ],
    },
    {
      id: 'dir-general',
      href: '/director/overview',
      title: t("Umumiy ma'lumotlar", 'Общие данные', 'Overview'),
      where: t("Menyu → Umumiy ma'lumotlar (/director/overview)", 'Меню → Общие данные (/director/overview)', 'Menu → Overview (/director/overview)'),
      intro: t(
        "Bitta mahsulotning batafsil ma'lumoti. Mahsulot tanlanmaguncha hech narsa chiqmaydi: yuqori o'ng burchakdagi ro'yxatdan mahsulotni tanlang (sahifa oxirgi tanlovni eslab qoladi).",
        'Подробные данные одного продукта. Пока продукт не выбран, ничего не показывается: выберите его в списке справа вверху (страница запоминает последний выбор).',
        'Detailed figures of one product. Nothing is shown until a product is chosen: pick it in the list at the top right (the page remembers the last choice).',
      ),
      steps: [
        t("Muddatni direktor panelidagidek tanlang: Bugun, Hafta (oy → hafta), Oy, Yil yoki Yillar. Tugma ustiga olib borsangiz ro'yxat ochiladi; sahifa oxirgi tanlovni eslab qoladi.", 'Выберите срок как на панели директора: Сегодня, Неделя (месяц → неделя), Месяц, Год или Годы. Наведите на кнопку — откроется список; страница запоминает выбор.', 'Pick the period as on the director panel: Today, Week (month → week), Month, Year or Years. Hover a button to open its list; the page remembers the choice.'),
        t("Kartalarda: boshlang'ich qoldiq, kirim, sexga chiqim, ishlab chiqarilgan, brak va qoldiq.", 'Карточки: остаток на начало, приход, расход в цех, выпуск, брак и остаток.', 'Cards: opening stock, receipts, issued, produced, brak and closing stock.'),
        t("Pastda «Kirim», «Chiqim», «Brak» tablari — shu mahsulotning har bir yozuvi, partiyasi va ta'minotchisi bilan.", 'Ниже вкладки «Приход», «Расход», «Брак» — каждая запись продукта с партией и поставщиком.', "Below, the Receipts, Issues and Brak tabs list every record of the product with its batch and supplier."),
      ],
      shots: [],
      tips: [],
    },
    {
      id: 'dir-analytics',
      href: '/director/plan-forecast-actual',
      title: t('Analitika: reja va narxlar', 'Аналитика: план и цены', 'Analytics: plan and prices'),
      where: t('Menyu → Analitika (/director/plan-forecast-actual)', 'Меню → Аналитика (/director/plan-forecast-actual)', 'Menu → Analytics (/director/plan-forecast-actual)'),
      intro: t(
        "Ikki tab. «Kunlik Reja» — sex rejasi bilan haqiqiy ishlab chiqarishni solishtiradi. «Mahsulot Narxlari Dinamikasi» — xomashyoning tasdiqlangan xarid narxi oyma-oy qanday o'zgarganini ko'rsatadi.",
        'Две вкладки. «Дневной план» сравнивает план цеха с фактическим производством. «Динамика цен» показывает, как менялась утверждённая закупочная цена сырья по месяцам.',
        "Two tabs. 'Daily plan' compares the shop plan with actual production. 'Price dynamics' shows how the approved purchase price of raw material changed month by month.",
      ),
      steps: [
        t("Kunlik Reja: muddatni direktor panelidagidek tanlang (Bugun, Hafta (oy → hafta), Oy, Yil yoki Yillar). Kelgusi yil oxirigacha bo'lgan oy va yillarni ham ko'rish mumkin. O'ng tomondagi ro'yxatdan bitta mahsulotni tanlang — hamma raqamlar faqat shu mahsulotniki.", 'Дневной план: выберите срок как на панели директора (Сегодня, Неделя, Месяц, Год, Годы). Можно смотреть месяцы и годы до конца следующего года. Справа выберите один продукт — все цифры только по нему.', 'Daily plan: pick the period as on the director panel (Today, Week, Month, Year, Years). Months and years up to the end of next year can be viewed too. Pick one product on the right; every figure is for that product only.'),
        t("Kartalarda shu mahsulotning rejasi, taxminiy rejasi, haqiqiy natijasi, bajarilish %, farq, qolgan reja va holati. Pastdagi jadvalda — davr bo'laklari (kun, hafta yoki oy) bo'yicha.", 'На карточках: план продукта, ориент. план, факт, % выполнения, разница, остаток плана и статус. В таблице ниже — по частям периода (дни, недели или месяцы).', 'Cards show the plan, estimated plan, actual, % achieved, difference, remaining plan and status. The table below splits the period into days, weeks or months.'),
        t("Narxlar: mahsulotni va muddatni tanlang. Bugun va hafta — kunlar bo'yicha, oy — haftalar, yil — 12 oy, yillar — oylar bo'yicha.", 'Цены: выберите товар и срок. Сегодня и неделя — по дням, месяц — по неделям, год — 12 месяцев, годы — по месяцам.', 'Prices: choose a product and the period. Today and a week show days, a month its weeks, a year its 12 months, years their months.'),
      ],
      shots: [
        {
          src: img('analytics'),
          caption: t('Kunlik reja — reja va haqiqiy natija', 'Дневной план — план и факт', 'Daily plan — plan vs actual'),
          pins: [
            pin(1, 25.6, 16.1, "Sex rejasi bilan haqiqiy ishlab chiqarishni solishtiradi", "Сравнивает план цеха с фактическим производством", "Compares the shop plan with actual production"),
            pin(2, 36.6, 16.1, "Xomashyo xarid narxi oyma-oy qanday o'zgarganini ko'rsatadi", "Показывает, как менялась закупочная цена сырья по месяцам", "Shows how the raw material purchase price changed by month"),
            pin(3, 34.2, 25.4, "Muddat: bugun, hafta, oy, yil yoki yillar", "Срок: сегодня, неделя, месяц, год или годы", "Period: today, week, month, year or years"),
            pin(5, 93.9, 25.4, "Ma'lumotni bazadan qayta yuklaydi — sex yangi reja yoki natija kiritgan bo'lsa", "Перезагружает данные из базы — если цех внёс новый план или итог", "Reloads the data, e.g. after the shop entered a new plan or result"),
            pin(7, 27.6, 61.8, "Jami reja (sex kiritgan kunlik rejalar yig'indisi)", 'Общий план (сумма дневных планов цеха)', 'Total plan (sum of the shop daily plans)'),
            pin(8, 52.6, 61.8, "Bajarilish %: reja kiritilmagan bo'lsa «—»", '% выполнения: «—», если план не внесён', "% achieved: '—' when no plan was entered"),
            pin(9, 62.5, 86.7, "Grafik: reja, taxminiy reja va haqiqiy natija davr bo'laklari bo'yicha", 'График: план, ориент. план и факт по частям периода', 'Chart: plan, estimated plan and actual by period slice'),
          ],
        },
        {
          src: img('prices'),
          caption: t('Mahsulot narxlari dinamikasi', 'Динамика цен товара', 'Product price dynamics'),
          pins: [
            pin(1, 37.5, 25.4, "Mahsulot (qavsda — qabul aktlari soni)", 'Товар (в скобках — число актов приёмки)', 'Product (number of intake acts in brackets)'),
            pin(2, 75.5, 25.4, "Muddat: bugun, hafta, oy, yil yoki yillar", 'Срок: сегодня, неделя, месяц, год или годы', 'Period: today, week, month, year or years'),
            pin(4, 27.1, 36.7, "Vaznli o'rtacha narx; «Qamrov» — narxi ma'lum aktlar ulushi", 'Средневзвешенная цена; «Охват» — доля актов с ценой', 'Weighted average price; Coverage is the share of acts with a price'),
            pin(5, 84.2, 48.9, "Narxsiz aktlar soni (ular hisobga kirmaydi)", 'Число актов без цены (в расчёт не входят)', 'Acts without a price (left out of the figure)'),
            pin(6, 59.0, 68.9, "Oylar bo'yicha o'rtacha narx", 'Средняя цена по месяцам', 'Average price by month'),
          ],
        },
      ],
      tips: [
        t("Reja sex boshlig'i kiritgan kunlik rejalardan olinadi. «Jami reja 0 kg» bo'lsa, shu davrga reja kiritilmagan — bajarilish foizi hisoblanmaydi.", 'План берётся из дневных планов начальника цеха. Если «Общий план 0 кг», за период план не внесён — % выполнения не считается.', "The plan comes from the daily plans the shop manager enters. If 'Total plan 0 kg', no plan was entered for the period and % achieved is not calculated."),
        t("«Taxminiy reja» — kiritilgan reja emas, hisoblangan mo'ljal: har bir mahsulotning oldingi 4 haftadagi xuddi shu hafta kunidagi o'rtacha ishlab chiqarishi. Kelajakdagi kunlar uchun oxirgi 4 hafta olinadi. «Taxminiyga nisbatan» — haqiqiy natija oxirgi kiritilgan kunlik hisobotgacha bo'lgan taxmin bilan solishtiriladi.", '«Ориентировочный план» — не введённый план, а расчёт: средний выпуск продукта в тот же день недели за 4 предыдущие недели. Для будущих дней берутся последние 4 недели. «К ориент. плану» — факт сравнивается с ориентиром до последнего внесённого дневного отчёта.', "The estimated plan is not an entered plan but a computed target: each product's average output on the same weekday of the previous 4 weeks. Days ahead use the latest 4 weeks. 'vs estimate' compares the actual with the estimate up to the last daily report entered."),
      ],
    },
    {
      id: 'dir-production',
      href: '/production',
      title: t('Ishlab chiqarish', 'Производство', 'Production'),
      where: t('Menyu → Ishlab chiqarish (/production)', 'Меню → Производство (/production)', 'Menu → Production (/production)'),
      intro: t(
        "Sexning har kungi ishi: qancha tayyor mahsulot chiqdi, qancha xomashyo sarflandi va brak foizi. Kunni ochsangiz, mahsulot va partiyalar bo'yicha tafsilot chiqadi.",
        'Ежедневная работа цеха: сколько выпущено готовой продукции, сколько израсходовано сырья и процент брака. Откройте день — будут подробности по товарам и партиям.',
        'The shop floor day by day: finished output, raw material used and waste percent. Open a day for details by product and batch.',
      ),
      steps: [
        t("Davrni tanlang (Barchasi, Kun bo'yicha, Oraliq yoki tezkor tugmalar).", 'Выберите период (Все, По дням, Диапазон или быстрые кнопки).', 'Pick the period (All, By day, Range or quick buttons).'),
        t("Mahsulot kategoriyasini bosing — kartalar va jadval faqat shu mahsulot bo'yicha qoladi.", 'Нажмите категорию товара — карточки и таблица останутся только по ней.', 'Click a product category to narrow the cards and table to it.'),
        t("Jadvalda kunning ko'z (👁) tugmasini bosing — o'sha kunning batafsil hisoboti ochiladi.", 'В таблице нажмите кнопку-глаз (👁) — откроется подробный отчёт за день.', 'In the table click the eye (👁) button to open that day\'s detailed report.'),
      ],
      shots: [
        {
          src: img('production'),
          caption: t('Ishlab chiqarish sahifasi', 'Страница производства', 'Production page'),
          pins: [
            pin(1, 31.9, 30.2, "Kartalar va jadval qaysi davr bo'yicha chiqishini tanlaydi", "Выбирает период для карточек и таблицы", "Chooses the period for the cards and table"),
            pin(2, 84.4, 30.2, "Bir bosishda davr: bugun, kecha, oxirgi 7 yoki 30 kun, shu oy, shu yil", "Период в один клик: сегодня, вчера, 7 или 30 дней, этот месяц, этот год", "Period in one click: today, yesterday, last 7 or 30 days, this month, this year"),
            pin(3, 32.2, 44.4, 'Tayyor mahsulot va sarflangan xomashyo', 'Готовая продукция и израсходованное сырьё', 'Finished goods and raw used'),
            pin(4, 79.9, 45.2, "Brak va yo'qotishlar; qadoq braki alohida", 'Брак и потери; брак упаковки отдельно', 'Waste and losses; packaging waste separately'),
            pin(5, 54.9, 63.6, "Bitta mahsulotni tanlasangiz, kartalar va jadval faqat u bo'yicha qoladi; yonidagi son — davrdagi chiqish (tonna)", "Выберите товар — карточки и таблица останутся только по нему; рядом — выпуск за период (т)", "Pick a product to narrow the cards and table to it; the number is output for the period (t)"),
            pin(6, 46.7, 74.3, 'Mahsulot yoki partiya kodi bo\'yicha qidirish', 'Поиск по товару или коду партии', 'Search by product or batch code'),
            pin(7, 85.6, 74.3, "Jarayonda — liniyada ishlanmoqda; Chiqarilgan — yakunlangan", "В процессе — на линии; Выпущено — завершено", "In progress: on the line; Released: finished"),
            pin(8, 94.0, 90.3, "O'sha kunning to'liq hisoboti: mahsulotlar, qaysi partiyadan olingani (FIFO) va brak", "Полный отчёт за день: продукция, из каких партий взято (FIFO) и брак", "Full report for the day: products, which batches were used (FIFO) and waste"),
          ],
        },
      ],
      tips: [
        t("Sex ishi haqida batafsil yo'riqnoma «Ishlab chiqarish» bobida.", 'Подробная инструкция по работе цеха — в главе «Производство».', "Detailed shop floor instructions are in the 'Production' chapter."),
      ],
    },
    {
      id: 'dir-accounting',
      href: '/accounting',
      title: t('Buxgalteriya', 'Бухгалтерия', 'Accounting'),
      where: t('Menyu → Buxgalteriya (/accounting)', 'Меню → Бухгалтерия (/accounting)', 'Menu → Accounting (/accounting)'),
      intro: t(
        "Kassa va hisoblar, ta'minotchilar oldidagi qarz, daromad-xarajat va invoyslar. Direktor bu yerda qarzlar va to'lovlar holatini nazorat qiladi.",
        'Касса и счета, долг поставщикам, доходы-расходы и инвойсы. Директор здесь контролирует долги и платежи.',
        'Cash and accounts, debt to suppliers, income and expenses, invoices. The director uses it to watch debts and payments.',
      ),
      steps: [
        t("«Ta'minotchilar qarzdorligi» tabida jami qarz, xarid summasi, to'langan va muddati o'tgan qarzni ko'ring.", 'На вкладке «Долги поставщикам» смотрите общий долг, сумму закупок, оплачено и просрочено.', "On 'Supplier debts' see the total debt, purchases, paid and overdue."),
        t("Holat filtri (Barchasi / Qarzdorlar / To'langan) va qidiruv bilan ta'minotchini toping; qatordagi «›» uning tafsilotini ochadi.", 'Фильтром (Все / Должники / Оплачено) и поиском найдите поставщика; «›» в строке открывает подробности.', "Find a supplier with the filter (All / Debtors / Paid) and search; '›' on the row opens its details."),
        t("Hisoblar va Kassa, Daromad va Xarajat, Invoyslar tablarida qolgan moliyaviy ma'lumot.", 'Остальные финансовые данные — во вкладках Счета и касса, Доходы и расходы, Инвойсы.', 'The other financial data is in the Accounts & cash, Income & expense and Invoices tabs.'),
      ],
      shots: [
        {
          src: img('accounting'),
          caption: t('Kassa va hisoblar', 'Касса и счета', 'Cash and accounts'),
          pins: [
            pin(1, 76.1, 20.2, "Buxgalteriya bilan chatni shu sahifadan ochadi", "Открывает чат с бухгалтерией прямо отсюда", "Opens the chat with accounting from this page"),
            pin(2, 88.3, 20.2, "Yangi tranzaksiya: kirim yoki chiqim yozish", 'Новая транзакция: записать приход или расход', 'New transaction: record income or expense'),
            pin(3, 39.6, 40.3, "Bank va kassadagi jami mablag'", 'Итого средств в банке и кассе', 'Total funds in bank and cash'),
            pin(4, 70.6, 40.3, "Ta'minotchilar oldidagi tasdiqlangan qarz", 'Подтверждённый долг поставщикам', 'Confirmed debt to suppliers'),
            pin(5, 48.3, 51.9, "Bo'limlar: qarzdorlik, hisoblar, daromad-xarajat, invoyslar", 'Разделы: долги, счета, доходы-расходы, инвойсы', 'Sections: debts, accounts, income-expense, invoices'),
            pin(6, 53.5, 75.2, "Narxsiz qabul aktlari jamiga kirmagani haqida ogohlantirish", 'Предупреждение: акты без цены не вошли в итог', 'Warning: acts without a price are not in the total'),
            pin(7, 36.5, 82.9, "Barchasi, faqat qarzi borlar yoki to'liq to'langan ta'minotchilar", "Все, только с долгом или полностью оплаченные поставщики", "All, only those with debt, or fully paid suppliers"),
            pin(8, 86.5, 82.9, "Ta'minotchi nomi yoki INN bo'yicha qidirish", 'Поиск по названию или ИНН', 'Search by name or tax ID'),
          ],
        },
      ],
      tips: [
        t("Qarz qabul kunidan 14 kun o'tgach «muddati o'tgan» bo'ladi.", 'Долг становится «просроченным» через 14 дней после приёмки.', 'A debt becomes overdue 14 days after the intake.'),
      ],
    },
    {
      id: 'dir-staff-list',
      href: '/director/staff',
      title: t("Xodimlar ro'yxati", 'Список сотрудников', 'Staff list'),
      where: t("Menyu → Xodimlar ro'yxati (/director/staff)", 'Меню → Список сотрудников (/director/staff)', 'Menu → Staff list (/director/staff)'),
      intro: t(
        "Faol xodimlar: lavozimi, telefoni, oyligi, oylik kuni, ishga kirgan sanasi va ish staji. Sarlavhada faol xodimlar soni va oylik fondi. Sahifani faqat direktor va kadrlar bo'limi ko'radi.",
        'Активные сотрудники: должность, телефон, оклад, день зарплаты, дата приёма и стаж. В заголовке — число активных и фонд оплаты. Страницу видят только директор и отдел кадров.',
        'Active employees: position, phone, salary, pay day, hire date and length of service. The header shows the active count and the payroll. Only the director and HR see this page.',
      ),
      steps: [
        t("Qidiruvga ism, lavozim yoki telefon raqamini yozing.", 'Впишите в поиск имя, должность или телефон.', 'Type a name, position or phone in search.'),
        t("Xodim qo'shish va o'zgartirish Kadrlar (HR) bo'limida qilinadi.", 'Добавление и изменение сотрудников — в отделе кадров (HR).', 'Adding and editing employees is done in HR.'),
      ],
      shots: [
        {
          src: img('staff-list'),
          caption: t("Xodimlar ro'yxati", 'Список сотрудников', 'Staff list'),
          pins: [
            pin(1, 38.9, 18.2, "Faol xodimlar soni va oylik fondi", 'Число активных и фонд оплаты', 'Active count and payroll'),
            pin(2, 35.6, 25.4, "Xodimni ism, lavozim yoki telefon bo'yicha topadi", "Находит сотрудника по имени, должности или телефону", "Finds an employee by name, position or phone"),
            pin(3, 69.4, 31.9, "Oylik maosh (so'mda); jami oylik fondi sarlavhada", "Оклад (в сумах); общий фонд — в заголовке", "Monthly salary (UZS); the total payroll is in the header"),
            pin(4, 93.5, 31.9, "Ishga kirgan sanadan bugungacha qancha ishlagani", "Сколько работает с даты приёма", "How long since the hire date"),
          ],
        },
      ],
      tips: [],
    },
    {
      id: 'dir-reports',
      href: '/reports',
      title: t('Hisobotlar', 'Отчёты', 'Reports'),
      where: t('Menyu → Hisobotlar (/reports)', 'Меню → Отчёты (/reports)', 'Menu → Reports (/reports)'),
      intro: t(
        "Xomashyo qabuli bo'yicha tahliliy hisobot: jami aktlar, qabul qilingan, rad etilgan va shartli qabul, qaysi nazoratchi qancha akt rasmiylashtirgani, rad etilgan partiyalarning sababi va foto-dalillari.",
        'Аналитический отчёт по приёмке сырья: всего актов, принято, отклонено и условно принято, сколько актов оформил каждый контролёр, причины отказов и фото-доказательства.',
        'Analytical report on raw intake: total acts, accepted, rejected and conditionally accepted, how many acts each inspector filed, rejection reasons and photo evidence.',
      ),
      steps: [
        t("Oylik tahlil yoki Yillik tahlil (12 oy)ni, so'ng yil va oyni tanlang.", 'Выберите Месячный или Годовой анализ (12 мес.), затем год и месяц.', 'Choose Monthly or Yearly analysis (12 months), then the year and month.'),
        t("«Excel Reyestr» — barcha aktlar ro'yxatini Excel faylga yuklaydi; «Chop etish» — sahifani chop etadi.", '«Excel реестр» выгружает список актов в Excel; «Печать» печатает страницу.', "'Excel register' downloads the act list to Excel; 'Print' prints the page."),
        t("Pastda har bir nazoratchi bo'yicha qabul va rad statistikasini ko'ring.", 'Ниже — статистика приёмки и отказов по каждому контролёру.', 'Below, see accept/reject statistics per inspector.'),
      ],
      shots: [
        {
          src: img('reports'),
          caption: t('Tahliliy hisobotlar', 'Аналитические отчёты', 'Analytical reports'),
          pins: [
            pin(1, 28.8, 26.7, "Bitta oyni yoki yil bo'yicha 12 oyni ko'rsatadi", "Показывает один месяц или 12 месяцев года", "Shows one month or the 12 months of a year"),
            pin(2, 45.1, 26.7, "Hisobot qaysi yil va oy uchun ekanini tanlaydi", "Выбор года и месяца отчёта", "Picks the year and month of the report"),
            pin(3, 83.0, 15.0, "Sahifani hozirgi ko'rinishida printerga chiqaradi", "Печатает страницу в текущем виде", "Prints the page as it looks now"),
            pin(4, 92.2, 15.0, "Barcha xomashyo qabul aktlarini Excel faylga yuklaydi (tanlangan oydan qat'i nazar — butun tarix)", "Выгружает все акты приёмки сырья в Excel (за всё время, не только выбранный месяц)", "Downloads all raw intake acts to Excel (whole history, not just the chosen month)"),
            pin(5, 29.2, 40.0, 'Jami aktlar va xomashyo hajmi', 'Всего актов и объём сырья', 'Total acts and raw volume'),
            pin(6, 68.8, 40.0, "Rad etilgan aktlar (brak / qaytarish)", 'Отклонённые акты (брак / возврат)', 'Rejected acts (waste / return)'),
            pin(7, 45.5, 57.2, "Qabul qilingan aktlar ulushi: 100% — hech narsa rad etilmagan", "Доля принятых актов: 100% — ничего не отклонено", "Share of accepted acts: 100% means nothing was rejected"),
            pin(8, 35.8, 85.2, "Mas'ul nazoratchilar statistikasi", 'Статистика ответственных контролёров', 'Responsible inspectors statistics'),
          ],
        },
      ],
      tips: [],
    },
    {
      id: 'dir-chat',
      href: '/chat',
      title: t('Xodimlar chati', 'Чат сотрудников', 'Staff chat'),
      where: t('Menyu → Xodimlar Chati (/chat)', 'Меню → Чат сотрудников (/chat)', 'Menu → Staff chat (/chat)'),
      intro: t(
        "Korxona ichki chati: xodim bilan shaxsiy yozishma yoki bo'lim guruhlari. «Umumiy E'lonlar» kanali — rahbariyatning rasmiy e'lon va buyruqlari uchun.",
        'Внутренний чат предприятия: личная переписка с сотрудником или группы отделов. Канал «Общие объявления» — для официальных объявлений и распоряжений руководства.',
        "The company's internal chat: private messages to an employee or department groups. The 'General announcements' channel is for management's official notices and orders.",
      ),
      steps: [
        t("«Xodimlar» tabida odamni, «Guruhlar» tabida bo'lim guruhini tanlang.", 'Во вкладке «Сотрудники» выберите человека, во вкладке «Группы» — группу отдела.', "Pick a person under 'Staff' or a department group under 'Groups'."),
        t("Xabarni yozing, kerak bo'lsa 📎 bilan rasm yoki fayl biriktiring va «Yuborish»ni bosing.", 'Напишите сообщение, при необходимости прикрепите 📎 фото или файл и нажмите «Отправить».', "Type the message, attach a photo or file with 📎 if needed, and click 'Send'."),
        t("Buyruqni hammaga yetkazish uchun «Umumiy E'lonlar»ga yozing.", 'Чтобы довести распоряжение до всех, пишите в «Общие объявления».', "To reach everyone with an order, post in 'General announcements'."),
      ],
      shots: [
        {
          src: img('chat'),
          caption: t('Korxona chati', 'Чат предприятия', 'Company chat'),
          pins: [
            pin(1, 26.4, 19.3, 'Xodimlar: shaxsiy yozishma', 'Сотрудники: личная переписка', 'Staff: private messages'),
            pin(2, 38.5, 19.3, "Guruhlar: bo'lim guruhlari", 'Группы: группы отделов', 'Groups: department groups'),
            pin(3, 32.6, 27.8, "Umumiy e'lonlar kanali", 'Канал общих объявлений', 'General announcements channel'),
            pin(4, 77.9, 13.7, "Hammasini o'qilgan deb belgilash", 'Отметить всё прочитанным', 'Mark all as read'),
            pin(5, 49.9, 93.8, 'Rasm yoki fayl biriktirish', 'Прикрепить фото или файл', 'Attach a photo or file'),
            pin(6, 70.5, 93.8, "Xabarni shu yerga yozing — u tanlangan xodim yoki guruhga ketadi", "Пишите сообщение здесь — оно уйдёт выбранному сотруднику или группе", "Type here; it goes to the selected person or group"),
            pin(7, 93.3, 93.8, "Xabarni yuboradi; u suhbatda darhol ko'rinadi", "Отправляет сообщение; оно сразу видно в переписке", "Sends the message; it appears in the conversation at once"),
          ],
        },
      ],
      tips: [],
    },
    {
      id: 'dir-archive',
      href: '/archive',
      title: t('Umumiy arxiv', 'Общий архив', 'General archive'),
      where: t('Menyu → Umumiy Arxiv (/archive)', 'Меню → Общий архив (/archive)', 'Menu → General archive (/archive)'),
      intro: t(
        "Tizimdagi barcha amallar lentasi — kirim, chiqim, ishlab chiqarish va boshqalar — eng yangisi yuqorida. Har bir yozuvda kim kiritgani ko'rsatiladi.",
        'Лента всех операций системы — приход, расход, производство и другие — новые сверху. В каждой записи указано, кто её внёс.',
        'A feed of every operation in the system (intake, issue, production and more), newest first. Each entry shows who made it.',
      ),
      steps: [
        t("Amal turini tanlang yoki sanani kiriting.", 'Выберите тип операции или введите дату.', 'Pick an operation type or enter a date.'),
        t("Yozuvdagi «Batafsil»ni bosing — amalning to'liq ma'lumoti ochiladi.", 'Нажмите «Подробнее» в записи — откроются все данные операции.', "Click 'Details' on an entry to open the full operation."),
        t("Yozuvlar 20 tadan bosqichma-bosqich yuklanadi — davomini ko'rish uchun pastga tushing.", 'Записи загружаются по 20 — чтобы увидеть продолжение, спуститесь вниз.', 'Entries load 20 at a time; go down to see more.'),
      ],
      shots: [
        {
          src: img('archive'),
          caption: t('Umumiy arxiv lentasi', 'Лента общего архива', 'General archive feed'),
          pins: [
            pin(1, 32.0, 19.7, "Arxivdagi jami amallar soni; ular 20 tadan yuklanadi", "Всего операций в архиве; загружаются по 20", "Total operations in the archive; they load 20 at a time"),
            pin(2, 62.8, 16.8, 'Direktor paneliga qaytish', 'Назад к панели директора', 'Back to the director panel'),
            pin(3, 76.6, 16.8, "Faqat bitta turdagi amallarni qoldiradi (kirim, chiqim, ishlab chiqarish...)", "Оставляет операции одного типа (приход, расход, производство...)", "Keeps one operation type (intake, issue, production...)"),
            pin(4, 63.5, 22.9, "Faqat shu kundagi amallarni ko'rsatadi", "Показывает операции только за этот день", "Shows operations of this day only"),
            pin(5, 29.3, 36.3, "Amal turi: KIRIM — omborga kelgan, CHIQIM — sexga berilgan va h.k.", "Тип операции: ПРИХОД — пришло на склад, РАСХОД — выдано в цех и т.д.", "Operation type: INTAKE arrived at the warehouse, ISSUE given to the shop, etc."),
            pin(6, 31.1, 46.8, "Kim kiritgan («Excel import» — fayldan yuklangan)", "Кто внёс («Excel import» — загружено из файла)", "Who entered it ('Excel import' = loaded from a file)"),
            pin(7, 92.0, 46.8, "Amalning to'liq ma'lumotini ochadi", "Открывает все данные операции", "Opens the full operation data"),
          ],
        },
      ],
      tips: [],
    },
    {
      id: 'dir-settings',
      href: '/settings',
      title: t('Sozlamalar', 'Настройки', 'Settings'),
      where: t('Menyu → Sozlamalar (/settings)', 'Меню → Настройки (/settings)', 'Menu → Settings (/settings)'),
      intro: t(
        "Korxona rekvizitlari (nomi, telefoni, manzili, akt raqamlash formati) — ular rasmiy hujjat va dalolatnomalarda chop etiladi. Bo'limlar sozlamalarida mas'ul xodim, telefon va elektron imzo, «Import auditi»da Excel yuklashlar tarixi.",
        'Реквизиты предприятия (название, телефон, адрес, формат нумерации актов) — печатаются в официальных документах и актах. В настройках отделов — ответственный, телефон и электронная подпись, в «Аудите импорта» — история загрузок Excel.',
        'Company details (name, phone, address, act numbering) printed on official documents and acts. Department settings hold the responsible person, phone and e-signature; Import audit holds the Excel upload history.',
      ),
      steps: [
        t("Korxona rekvizitlarini to'ldiring va «Saqlash»ni bosing.", 'Заполните реквизиты и нажмите «Сохранить».', "Fill in the company details and click 'Save'."),
        t("Bo'lim kartasini (Omborxona, Ta'minot, Sifat nazorati, Komissiya raislari) bosib, shu bo'limning mas'uli va imzosini kiriting.", 'Нажмите карточку отдела (Склад, Снабжение, ОТК, Председатели комиссии) и внесите ответственного и подпись.', 'Click a department card (Warehouse, Supply, Quality control, Commission chairs) and enter its responsible person and signature.'),
        t("«Import auditi va tarixi» tabida qaysi Excel fayl qachon yuklanganini ko'rasiz.", 'Во вкладке «Аудит и история импорта» видно, какой Excel-файл и когда загружен.', "The 'Import audit & history' tab shows which Excel file was loaded and when."),
      ],
      shots: [
        {
          src: img('settings'),
          caption: t('Korxona rekvizitlari va tizim sozlamalari', 'Реквизиты и системные настройки', 'Company details and system settings'),
          pins: [
            pin(1, 84.1, 20.9, "Sahifadagi barcha o'zgarishlarni (korxona nomi, telefon, manzil, akt formati) bazaga yozadi — bosmasangiz o'zgarish yo'qoladi", "Записывает в базу все изменения страницы (название, телефон, адрес, формат актов) — без нажатия изменения пропадут", "Writes every change on the page (name, phone, address, act format) to the database; without it the changes are lost"),
            pin(2, 34.9, 34.9, "Korxona ma'lumotlari va bo'limlar sozlamalari shu tabda", "Данные предприятия и настройки отделов — на этой вкладке", "Company details and department settings are on this tab"),
            pin(3, 49.0, 34.9, "Qaysi Excel fayllar qachon yuklanganini ko'rsatadi", "Показывает, какие Excel-файлы и когда загружались", "Shows which Excel files were loaded and when"),
            pin(4, 36.4, 53.4, "Bo'lim sozlamasi: mas'ul va imzo", 'Настройка отдела: ответственный и подпись', 'Department setting: owner and signature'),
            pin(5, 81.3, 53.4, 'Komissiya raislari (brakeraj jurnali uchun)', 'Председатели комиссии (для журнала бракеража)', 'Commission chairs (for the brakerage journal)'),
            pin(6, 43.9, 77.6, "Hujjatlarda chop etiladigan korxona ma'lumotlari", 'Данные предприятия для документов', 'Company data printed on documents'),
            pin(7, 43.9, 94.4, "Akt raqami qanday tuziladi: prefiks-yil-raqam (masalan, KC-2026-...)", "Как строится номер акта: префикс-год-номер (например, KC-2026-...)", "How an act number is built: prefix-year-number (e.g. KC-2026-...)"),
          ],
        },
      ],
      tips: [],
    },
  ].filter((topic) => topic.id !== 'dir-staff-list'), // staff list hidden from the director for now
}
