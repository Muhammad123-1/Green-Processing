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
    { topic: 'dir-overview', text: t("Oynada Kirim, Chiqim, Ishlab chiqarildi yoki Brakni bosing — har bir yozuv ta'minotchi va partiyasi bilan chiqadi", 'В окне нажмите Приход, Расход, Произведено или Брак — откроется каждая запись с поставщиком и партией', 'In the window click Received, Issued, Produced or Brak to see every record with its supplier and batch') },
    { topic: 'dir-analytics', text: t("Analitikada mahsulotning xarid narxi oyma-oy qanday o'zgarganini ko'ring", 'В Аналитике смотрите, как менялась закупочная цена продукта', "In Analytics see how a product's purchase price changed") },
    { topic: 'dir-charts', text: t("Grafiklarda muddat va mahsulotni tanlab, uning raqamlarini grafikda ko'ring", 'В Графиках выберите срок и продукт и смотрите его цифры на графиках', 'In Charts pick a period and a product and see its figures as charts') },
  ],
  topics: [
    // ─────────────────────────── Director panel ───────────────────────────
    {
      id: 'dir-overview',
      href: '/director',
      title: t('Direktor paneli: asosiy mahsulotlar', 'Панель директора: основные продукты', 'Director panel: main products'),
      where: t('Menyu → Direktor paneli (/director)', 'Меню → Панель директора (/director)', 'Menu → Director panel (/director)'),
      intro: t(
        "Panel ochilganda asosiy mahsulotlar (Mahsulotlar sahifasidagi «Asosiy») kartalar bo'lib turadi; «Ikkilamchi» tabida qolgan mahsulotlar. Har tabda kg va dona alohida guruh. Kartani bosing — shu mahsulot oynasi ochiladi va faqat uning ma'lumoti chiqadi: boshlang'ich qoldiq, kirim, sexga chiqim, ishlab chiqarilgan, brak (foizda) va yakuniy qoldiq. Kirim, chiqim, ishlab chiqarish va brakning har bir yozuvi ham shu oynada.",
        'При открытии панели — основные продукты (раздел «Основные» на странице «Продукты») карточками; на вкладке «Вторичные» — остальные. На каждой вкладке кг и штуки отдельными группами. Нажмите на карточку — откроется окно продукта только с его данными: остаток на начало, приход, расход в цех, выпуск, брак (в %) и остаток на конец. Каждая запись прихода, расхода, производства и брака — в этом же окне.',
        "The panel opens on the main products (the 'Main' list on the Products page) as cards; the 'Secondary' tab holds the rest. Each tab groups kg and pieces separately. Click a card to open that product's window with only its figures: opening stock, receipts, issued to the shop, produced, brak (%) and closing stock. Every receipt, issue, production day and brak record is in the same window.",
      ),
      steps: [
        t("Mahsulot kartasini bosing — oyna «Bugun» bilan ochiladi.", 'Нажмите на карточку продукта — окно откроется на «Сегодня».', "Click a product card: the window opens on 'Today'."),
        t("«Hafta» ustiga sichqonchani olib boring: oylar ro'yxati chiqadi; oyni bosing (yoki ustiga olib boring) — yonida shu oyning haftalari chiqadi; haftani tanlang.", 'Наведите на «Неделя»: появится список месяцев; нажмите месяц — рядом появятся его недели; выберите неделю.', "Hover 'Week': the months appear; click (or hover) a month and its weeks open beside it; pick a week."),
        t("«Oy» ustida yilni ‹ › bilan tanlab, 12 oydan birini bosing. «Yil» — tanlangan yilning 12 oyi jadval bo'lib chiqadi. «Yillar» — masalan 2024 dan 2026 gacha, har yil alohida qator va jami.", '«Месяц»: выберите год стрелками ‹ › и один из 12 месяцев. «Год» — 12 месяцев года таблицей. «Годы» — например с 2024 по 2026, строка на каждый год и итог.', "'Month': choose the year with ‹ › and one of the 12 months. 'Year' shows its 12 months as a table. 'Years' shows e.g. 2024 to 2026, one row per year and a total."),
        t("Tugmani o'zini bossangiz, o'tgan safar shu tugmada tanlagan davringiz ochiladi (masalan, noyabrning 4-haftasi).", 'Нажатие на саму кнопку открывает период, выбранный в ней в прошлый раз (например, 4-ю неделю ноября).', 'Clicking the button itself opens the period you chose there last time (e.g. the 4th week of November).'),
        t("«Kirim», «Chiqim», «Ishlab chiqarildi» yoki «Brak» kartasini bosing (yoki pastdagi «Batafsil» tugmalaridan birini) — oyna kengayib, tanlangan davrning yozuvlari chiqadi. Kirim: sana, ta'minotchi, miqdor, qabul qiluvchi va partiya raqami (qatorni bossangiz — to'liq akt). Chiqim: sexga har bir berilishi va qaysi partiyadan olingani; «Oshxonaga berildi» kartasini bossangiz — oshxonaga berilganlari alohida (qaytish — «Sexga berildi»). Brak: partiyalar bo'yicha; karam, sabzi yoki miks salat xomashyosida brak umumiy tayyor mahsulotniki (Koul Slou, Miks salat), aysbergda kesilgan va listovoy — tepadagi tugmalar bilan almashtiriladi.", 'Нажмите карточку «Приход», «Расход», «Произведено» или «Брак» (или кнопку «Подробно» ниже) — окно расширится и покажет записи за период. Приход: дата, поставщик, количество, принявший и номер партии (нажмите строку — полный акт). Расход: каждая выдача в цех и из какой партии; карточка «На кухню» показывает выдачи на кухню отдельно (обратно — «В цех»). Брак: по партиям; у капусты, моркови и сырья микс салата брак — общего готового продукта (Коул Слоу, Микс салат), у айсберга — нарезанный и листовой: переключаются кнопками сверху.', "Click the Received, Issued, Produced or Brak card (or a Details button below): the window widens and lists the period's records. Receipts: date, supplier, quantity, receiver and batch number (click a row for the full act). Issues: every issue to the workshop and the batch it came from; the 'To the kitchen' card lists the kitchen's issues separately ('To the workshop' switches back). Brak: by batch; for cabbage, carrot and the salad-mix greens it is the shared finished product's (coleslaw, salad mix), for iceberg cut and leaf: switch with the buttons at the top."),
        t("«Ishlab chiqarish» kunma-kun: sexga qancha berildi, u qaysi partiyalardan olingani (FIFO hisob-kitobi: avval kelgan partiya avval ishlatiladi), qaysi tayyor mahsulot qancha chiqdi va brak. Bir kunda bir nechta partiya ishlatilgan bo'lsa, eng oxirgisi ko'rinadi (yonida +soni); uni bossangiz, kichik menyuda hammasi chiqadi: partiya raqami, kimdan kelgani, qachon kelgani va necha kg olingani. Pastdagi jami yuqoridagi kartalar bilan bir xil.", '«Производство» по дням: сколько выдано в цех, из каких партий (расчёт FIFO: раньше пришедшая партия расходуется первой), сколько какой готовой продукции вышло и брак. Если за день использовано несколько партий, видна последняя (рядом +число); нажмите — в маленьком меню все: номер партии, от кого, когда пришла и сколько кг взято. Итог внизу совпадает с карточками.', "Production day by day: issued to the shop, the batches it came from (a FIFO calculation: the oldest delivery is used first), the finished output and brak. When a day used several batches the newest is shown (with +count); click it for a small menu with all of them: batch number, supplier, arrival day and kg taken. The total at the bottom matches the cards above."),
      ],
      shots: [],
      tips: [
        t("Qoldiq kunlik hisobotdan olinadi; kunlik hisobotlar boshlanishidan (2026-yil iyul) oldingi davrlarda u birinchi yozilgan qoldiqdan kirim va chiqimlar bo'yicha orqaga hisoblanadi. Brak — sexga berilgan xomashyodan tayyor mahsulotga aylanmagan qismi (foizda). «—» — ma'lumot yo'q, 0 emas.", 'Остаток — из дневного отчёта; для периодов до начала дневных отчётов (июль 2026) он считается назад от первого записанного остатка по приходам и расходам. Брак — часть выданного в цех сырья, не ставшая готовой продукцией (в %). «—» — нет данных, а не 0.', "Stock comes from the daily report; before the daily reports began (July 2026) it is worked back from the first recorded stock through the receipts and issues. Brak is the part of the raw issued to the shop that did not become finished goods (%). '—' means no data, not 0."),
        t("«Ishlab chiqarildi» — shu xomashyodan qilingan tayyor mahsulot. Karam va sabzi birga Koul Slou, lollo rosso, rukola va shpinat birga Miks salat bo'ladi — ularda ishlab chiqarish va brak o'sha umumiy mahsulot bo'yicha ko'rsatiladi; aysbergning kesilgani va listovoyi «Ishlab chiqarish» ro'yxatida kunma-kun alohida.", '«Произведено» — готовая продукция из этого сырья. Капуста и морковь вместе дают Коул Слоу, лолло россо, руккола и шпинат — Микс салат: выпуск и брак показаны по этому общему продукту; нарезанный и листовой айсберг — по дням отдельно в списке «Производство».', "'Produced' is the finished product made of this raw material. Cabbage and carrot make one coleslaw, lollo rosso, rucola and spinach one salad mix: output and brak are that shared product's; cut and leaf iceberg are listed apart, day by day, under Production."),
      ],
    },
    {
      id: 'dir-analytics',
      href: '/director/plan-forecast-actual',
      title: t('Analitika: narxlar dinamikasi', 'Аналитика: динамика цен', 'Analytics: price dynamics'),
      where: t('Menyu → Analitika (/director/plan-forecast-actual)', 'Меню → Аналитика (/director/plan-forecast-actual)', 'Menu → Analytics (/director/plan-forecast-actual)'),
      intro: t(
        "Xomashyoning xarid narxi qanday o'zgarganini ko'rsatadi. Bitta mahsulot, oylik (haftalar bo'yicha) yoki yillik (oylar bo'yicha) hisobot.",
        'Показывает, как менялась закупочная цена сырья. Один продукт, месячный (по неделям) или годовой (по месяцам) отчёт.',
        'Shows how the purchase price of a raw material changed. One product, as a monthly (by week) or yearly (by month) report.',
      ),
      steps: [
        t("Mahsulotni tanlang (qavsda — qabul aktlari soni).", 'Выберите продукт (в скобках — число актов приёмки).', 'Choose a product (number of intake acts in brackets).'),
        t("«Oy» ustiga olib boring va oyni tanlang — o'sha oyning haftalari chiqadi. «Yil» — o'sha yilning 12 oyi.", 'Наведите на «Месяц» и выберите месяц — покажутся его недели. «Год» — 12 месяцев года.', "Hover Month and pick a month to see its weeks. Year shows the year's 12 months."),
        t("«Namuna» — sahifa qanday ishlashini ko'rsatish uchun to'qib chiqarilgan raqamlar (sariq ogohlantirish bilan). «Haqiqiy» — haqiqiy xarid narxlari.", '«Пример» — придуманные цифры, чтобы показать работу страницы (с жёлтым предупреждением). «Реальные» — настоящие закупочные цены.', "Sample: made-up figures that show how the page works (with a yellow warning). Real: the actual purchase prices."),
      ],
      shots: [
        {
          src: img('prices'),
          caption: t('Mahsulot narxlari dinamikasi', 'Динамика цен товара', 'Product price dynamics'),
          pins: [
            pin(1, 37.5, 25.4, "Mahsulot (qavsda — qabul aktlari soni)", 'Товар (в скобках — число актов приёмки)', 'Product (number of intake acts in brackets)'),
            pin(2, 75.5, 25.4, "Muddat: oylik yoki yillik hisobot", 'Срок: месячный или годовой отчёт', 'Period: monthly or yearly report'),
            pin(4, 27.1, 36.7, "Vaznli o'rtacha narx; «Qamrov» — narxi ma'lum aktlar ulushi", 'Средневзвешенная цена; «Охват» — доля актов с ценой', 'Weighted average price; Coverage is the share of acts with a price'),
            pin(5, 84.2, 48.9, "Narxsiz aktlar soni (ular hisobga kirmaydi)", 'Число актов без цены (в расчёт не входят)', 'Acts without a price (left out of the figure)'),
            pin(6, 59.0, 68.9, "Oylar bo'yicha o'rtacha narx", 'Средняя цена по месяцам', 'Average price by month'),
          ],
        },
      ],
      tips: [
        t("Namuna ma'lumotlar bazaga yozilmaydi va hech qayerda haqiqiy hisobotga qo'shilmaydi.", 'Примерные данные не пишутся в базу и не попадают в реальные отчёты.', 'Sample data is never stored and never enters a real report.'),
      ],
    },
    {
      id: 'dir-charts',
      href: '/director/charts',
      title: t('Grafiklar', 'Графики', 'Charts'),
      where: t('Menyu → Grafiklar (/director/charts)', 'Меню → Графики (/director/charts)', 'Menu → Charts (/director/charts)'),
      intro: t(
        "Bitta mahsulotning kirim, chiqim, ishlab chiqarish, brak va qoldig'i grafikda. Raqamlar direktor panelidagi mahsulot oynasi bilan bir xil hisoblanadi.",
        'Приход, расход, выпуск, брак и остаток одного продукта на графиках. Цифры считаются так же, как в окне продукта на панели директора.',
        "One product's receipts, issues, output, brak and stock as charts, computed the same way as the product window on the director panel.",
      ),
      steps: [
        t("Muddatni tanlang: Hafta (kunlar bo'yicha), Oy (haftalar bo'yicha), Yil (oylar bo'yicha) yoki Yillar.", 'Выберите срок: Неделя (по дням), Месяц (по неделям), Год (по месяцам) или Годы.', 'Pick the period: Week (by day), Month (by week), Year (by month) or Years.'),
        t("O'ngdagi ro'yxatdan mahsulotni tanlang (asosiy va ikkilamchi alohida).", 'Справа выберите продукт (основные и вторичные отдельно).', 'Choose the product on the right (main and secondary listed apart).'),
        t("Grafik ustiga sichqonchani olib borsangiz aniq qiymat chiqadi; pastdagi jadvalda xuddi shu raqamlar.", 'Наведите на график — покажется точное значение; в таблице ниже те же цифры.', 'Hover a chart for the exact value; the table below has the same figures.'),
      ],
      shots: [],
      tips: [
        t("Ma'lumot bo'lmagan bo'lak grafikda bo'sh qoladi (0 deb ko'rsatilmaydi).", 'Часть без данных остаётся на графике пустой (не показывается как 0).', 'A slice with no data stays empty on the chart (it is not shown as 0).'),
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
        t("Muddatni direktor panelidagidek tanlang: Bugun · Hafta · Oy · Yil · Yillar. Yil va Yillarda grafik oyma-oy ko'rsatiladi.", 'Выберите период как в панели директора: Сегодня · Неделя · Месяц · Год · Годы. Для Года и Лет график идёт по месяцам.', "Pick the period as on the director's panel: Today · Week · Month · Year · Years. Year and Years show a month-by-month chart."),
        t("Mahsulotni tanlang — hisobot faqat shu mahsulot aktlari bo'yicha qayta hisoblanadi; «Barcha mahsulotlar» — hammasi.", 'Выберите продукт — отчёт пересчитается только по его актам; «Все продукты» — по всем.', "Pick a product and the report counts only its acts; 'All products' counts them all."),
        t("«Excel Reyestr» — barcha aktlar ro'yxatini Excel faylga yuklaydi; «Chop etish» — sahifani chop etadi.", '«Excel реестр» выгружает список актов в Excel; «Печать» печатает страницу.', "'Excel register' downloads the act list to Excel; 'Print' prints the page."),
        t("Rad etilgan va shartli qabul qilingan partiyalar (qog'oz aktlar ham) kartochkalarda, oylik grafikda va «Rad etilgan partiyalar» ro'yxatida rasmi bilan chiqadi.", 'Забракованные и условно принятые партии (и бумажные акты) — в карточках, на месячном графике и в списке отклонённых партий с фото.', 'Rejected and conditionally accepted batches (paper acts too) show in the cards, the monthly chart and the rejected list, with photos.'),
      ],
      shots: [
        {
          src: img('reports'),
          caption: t('Tahliliy hisobotlar', 'Аналитические отчёты', 'Analytical reports'),
          pins: [
            pin(1, 28.8, 26.7, "Muddat: Bugun · Hafta · Oy · Yil · Yillar", "Период: Сегодня · Неделя · Месяц · Год · Годы", "Period: Today · Week · Month · Year · Years"),
            pin(2, 45.1, 26.7, "Mahsulot: hisobot faqat shu mahsulot bo'yicha", "Продукт: отчёт только по нему", "Product: the report for that product only"),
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
      id: 'dir-quality-acts',
      href: '/reports',
      title: t('Shartli qabul va rad etish aktlari', 'Акты условной приёмки и забраковки', 'Conditional acceptance & rejection acts'),
      where: t('Menyu → Hisobotlar (/reports) → «Shartli qabul va rad etish aktlari»', 'Меню → Отчёты (/reports) → «Акты условной приёмки и забраковки»', "Menu → Reports (/reports) → 'Conditional acceptance and rejection acts'"),
      intro: t(
        "Sifat nazorati kirim aktida «3 - Shartli» yoki «2 - Rad etilgan» tanlasa, tizim korxona shaklidagi aktni o'zi tuzadi: raqam (УП-/ЗБ-), sana, mahsulot, partiya, ta'minotchi, miqdor, narx va summa kirim aktidan olinadi. Sifat nazorati sabablarni va komissiya qarorini yozadi.",
        'Когда контроль качества ставит в акте входного контроля «3 — Условно» или «2 — Брак», система сама составляет акт по форме предприятия: номер (УП-/ЗБ-), дата, продукция, партия, поставщик, количество, цена и сумма берутся из акта. Контроль качества пишет причины и решение комиссии.',
        "When quality control rates an incoming act '3 - Conditional' or '2 - Rejected', the system drafts the company's form: number (УП-/ЗБ-), date, product, batch, supplier, quantity, price and sum come from the act. Quality control writes the reasons and the commission's decision.",
      ),
      steps: [
        t("Aktni sifat nazorati, sklad va ishlab chiqarish imzolaydi: har biri Sozlamalarda o'z imzosini yuklaydi, «Aktlar» sahifasida uni aktga tortib qo'yadi va «Tasdiqlash»ni bosadi. Imzolanmaguncha ularga bildirishnoma keladi.", 'Акт подписывают контроль качества, склад и производство: каждый загружает свою подпись в Настройках, перетаскивает её на акт на странице «Акты» и нажимает «Подтвердить». Пока не подписано, им приходят уведомления.', "Quality control, the warehouse and production sign the act: each uploads their signature in Settings, drags it onto the act on the 'Acts' page and presses 'Confirm'. Until signed, they get notifications."),
        t("Uchala imzo qo'yilgach akt hisobot va statistikaga tushadi va sizga keladi: Menyu → «Aktlar» → «Direktor» ustuniga imzoingizni torting va «Tasdiqlash»ni bosing (imzoni avval Sozlamalarda yuklang). Tasdiqlangan aktni hech kim o'zgartira olmaydi.", 'После трёх подписей акт попадает в отчёты и статистику и приходит к вам: Меню → «Акты» → перетащите подпись в столбец «Директор» и нажмите «Подтвердить» (подпись сначала загрузите в Настройках). Утверждённый акт никто не может изменить.', "After the three signatures the act reaches the reports and comes to you: Menu → 'Acts' → drag your signature into the 'Director' column and press 'Confirm' (upload it in Settings first). Nobody can change an approved act."),
        t("Partiya va akt rasmlari: har bir akt qatoridagi kamera tugmasi (telefonda kamera ochiladi). Rasmlarni hamma ko'radi, hisobotda ham chiqadi.", 'Фото партии и акта: кнопка камеры в строке акта (на телефоне открывается камера). Фото видят все, они есть и в отчётах.', "Photos of the batch and act: the camera button in the act's row (opens the camera on a phone). Everybody sees them; they are in the reports too."),
        t("Hisobotlarda tanlangan davr va mahsulotning aktlari pastdagi jadvalda turadi; rad / shartli partiya qatoridagi «📄 УП-…» tugmasi o'sha partiyaning aktini ochadi. «Chop etish» — aktni qog'oz shaklida chiqaradi.", 'В отчётах акты выбранного периода и продукта — в таблице внизу; кнопка «📄 УП-…» в строке отклонённой / условной партии открывает её акт. «Печать» выводит акт по бумажной форме.', "In the reports, the period's and product's acts are in the table at the bottom; the '📄 УП-…' button on a rejected / conditional batch opens its act. 'Print' gives the paper form."),
      ],
      shots: [],
      tips: [
        t("Qog'oz aktlar (2025–2026: 32 ta rad etish, 4 ta shartli qabul) rasmlari bilan shu bo'limda, oyma-oy va mahsulotma-mahsulot turadi: rasmni bosing — kattalashadi, «asl» — asl fayl. Matni qo'lyozmadan ko'chirilgan, aniq matn rasmda. Yangi aktlar endi tizimda (kg da) tuziladi va shu ro'yxatga o'zi tushadi.", 'Бумажные акты (2025–2026: 32 забраковки, 4 условные приёмки) с фото — в этом же разделе, по месяцам и продуктам: нажмите фото — увеличится, «оригинал» — исходный файл. Текст переписан с рукописи, точный текст — на фото. Новые акты составляются в системе (в кг) и попадают сюда сами.', "Paper acts (2025–2026: 32 rejections, 4 conditional acceptances) with photos are in the same section, by month and product: click a photo to enlarge, 'original' opens the file. The text is transcribed; the photo is the record. New acts are made in the system (in kg) and appear here by themselves."),
        t("Akt matni o'zgartirilsa, qo'yilgan imzolar bekor bo'ladi va komissiya qayta imzolaydi. Partiya keyin 4/5 bilan qabul qilinsa, akt bekor qilinadi (tarixda qoladi).", 'Если текст акта изменили, подписи снимаются и комиссия подписывает заново. Если партию потом приняли (4/5), акт отменяется (остаётся в истории).', 'Editing the text clears the signatures. If the batch is later accepted (4/5), the act is cancelled but kept in history.'),
      ],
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
