// User guide, chapter 4: the director panel and the director's menu pages. Screenshots live in
// public/guide/director (taken as the DIRECTOR user). Pin x/y are percentages of the screenshot (1440x900).

import type { GuidePin, GuideChapter, GuideText } from './guideTypes'

const img = (name: string) => `/guide/director/${name}.jpg`
const t = (uz: string, ru: string, en: string): GuideText => ({ uz, ru, en })
const pin = (n: number, x: number, y: number, uz: string, ru: string, en: string): GuidePin => ({ n, x, y, text: t(uz, ru, en) })

// The four operations windows share the same top part: period filter, totals and product cards.
const OPS_FILTER_STEPS: GuideText[] = [
  t(
    "Yuqoridagi filtrda davrni tanlang: «Barchasi», «Kun bo'yicha» (yil → oy → hafta → kun), «Oraliq muddat» yoki tezkor tugmalar (Bugun, Kecha, 7 kun, 30 kun, Shu oy, Shu yil).",
    'Выберите период в фильтре сверху: «Все», «По дням» (год → месяц → неделя → день), «Диапазон» или быстрые кнопки (Сегодня, Вчера, 7 дней, 30 дней, Этот месяц, Этот год).',
    "Pick the period in the filter at the top: 'All', 'By day' (year → month → week → day), 'Date range' or the quick buttons (Today, Yesterday, 7 days, 30 days, This month, This year).",
  ),
  t(
    "Mahsulotlarni toifa bo'yicha ajrating (Asosiy xomashyo / Ikkilamchi mahsulotlar, kg / dona) yoki nomini qidiring (o'zbek, rus, ingliz nomi bilan topiladi).",
    'Отфильтруйте товары по типу (Основное сырьё / Вторичная продукция, кг / шт) или найдите по названию (ищет по узбекскому, русскому и английскому).',
    'Filter products by type (Main raw material / Secondary products, kg / pcs) or search by name (Uzbek, Russian and English names all work).',
  ),
  t(
    "Mahsulot kartasidagi «Batafsil»ni bosing — shu mahsulotning har bir partiyasi sana, ta'minotchi va mas'ul xodim bilan ochiladi. «← Barcha mahsulotlar» orqaga qaytaradi.",
    'Нажмите «Подробнее» на карточке товара — откроются все его партии с датой, поставщиком и ответственным. «← Все товары» возвращает назад.',
    "Click 'Details' on a product card to open every batch of that product with date, supplier and the responsible person. '← All products' goes back.",
  ),
]

export const DIRECTOR_GUIDE: GuideChapter = {
  id: 'director',
  title: t('Direktor paneli', 'Панель директора', 'Director panel'),
  flowTitle: t('Direktorning kundalik nazorati', 'Ежедневный контроль директора', "The director's daily control"),
  intro: t(
    "Direktor paneli barcha bo'limlarning ma'lumotini bitta joyda yig'adi. Kundalik nazoratni quyidagi tartibda o'tkazish qulay. Bosqichni bossangiz, uning batafsil tavsifiga o'tasiz.",
    'Панель директора собирает данные всех отделов в одном месте. Ежедневный контроль удобно проводить в таком порядке. Нажмите на этап, чтобы перейти к его подробному описанию.',
    "The director panel gathers every department's data in one place. A daily review works best in this order. Click a step to jump to its detailed description.",
  ),
  flow: [
    { topic: 'dir-overview', text: t("Panelni oching va davrni tanlang (Bugun, Hafta, Oy...)", 'Откройте панель и выберите период (Сегодня, Неделя, Месяц...)', 'Open the panel and pick the period (Today, Week, Month...)') },
    { topic: 'dir-alerts', text: t("«Shubhali holatlar»ni ko'ring: kam qolgan, tugagan, me'yordan chiqqanlar", 'Просмотрите «Подозрительные случаи»: мало, закончилось, вне нормы', 'Check Suspicious cases: low stock, out of stock, out of norm') },
    { topic: 'dir-prixod', text: t("Kirim va chiqimni tekshiring: nima keldi, sexga nima ketdi", 'Проверьте приход и расход: что пришло, что ушло в цех', 'Check intake and issue: what arrived, what went to the shop floor') },
    { topic: 'dir-brak', text: t("Brak va chiqindini qaysi bosqichda, qaysi partiyada ko'payganini toping", 'Найдите, на каком этапе и в какой партии вырос брак', 'Find at which stage and in which batch the waste grew') },
    { topic: 'dir-ombor', text: t("Ombor qoldig'i va zaxira yetarliligini baholang", 'Оцените остатки склада и достаточность запаса', 'Assess warehouse stock and whether it is enough') },
    { topic: 'dir-staff-activity', text: t("Bo'limlar bugun nima ish qilganini ko'ring", 'Посмотрите, что отделы сделали сегодня', 'See what each department did today') },
    { topic: 'dir-analytics', text: t("Analitikada reja va haqiqiy natijani solishtiring", 'В Аналитике сравните план и факт', 'Compare plan and actual in Analytics') },
    { topic: 'dir-pdf', text: t("Kerak bo'lsa, rasmiy xulosani PDF qilib saqlang", 'При необходимости сохраните официальный отчёт в PDF', 'If needed, save the official summary as PDF') },
  ],
  topics: [
    // ─────────────────────────── Director panel ───────────────────────────
    {
      id: 'dir-overview',
      href: '/director',
      title: t('Panel tuzilishi va davr tanlash', 'Устройство панели и выбор периода', 'Panel layout and period'),
      where: t('Menyu → Direktor paneli (/director)', 'Меню → Панель директора (/director)', 'Menu → Director panel (/director)'),
      intro: t(
        "Panel yuqoridan pastga: sarlavha tugmalari, davr tanlash, shubhali holatlar, operatsiyalar (kirim, chiqim, brak, ombor), asosiy ko'rsatkichlar, grafiklar va boshqa bo'limlarga kirish. Paneldagi barcha raqamlar tanlangan davr bo'yicha hisoblanadi.",
        'Панель сверху вниз: кнопки заголовка, выбор периода, подозрительные случаи, операции (приход, расход, брак, склад), основные показатели, графики и вход в другие отделы. Все цифры панели считаются за выбранный период.',
        'The panel from top to bottom: header buttons, period picker, suspicious cases, operations (intake, issue, waste, warehouse), key indicators, charts and entry to other departments. Every figure is calculated for the selected period.',
      ),
      steps: [
        t("Davrni tanlang: Bugun, Hafta (oy va hafta raqami), Oy (12 oydan biri), Yil, Barchasi yoki Oraliq (o'zingiz sanadan-sanagacha).", 'Выберите период: Сегодня, Неделя (месяц и номер недели), Месяц (один из 12), Год, Все или Диапазон (с даты по дату).', 'Choose the period: Today, Week (month and week number), Month (one of 12), Year, All or Range (your own from–to dates).'),
        t("O'ngdagi yozuv qaysi sanalar hisoblanayotganini ko'rsatadi (masalan «Barcha vaqt (30.08.2025 dan hozirgacha)»).", 'Надпись справа показывает, какие даты учитываются (например «Всё время (с 30.08.2025 по сей день)»).', "The label on the right shows which dates are counted (e.g. 'All time (since 30.08.2025)')."),
        t("Ma'lumot boshqa bo'limlarda yangilangan bo'lsa, yangilash (↻) tugmasini bosing.", 'Если данные обновились в других отделах, нажмите кнопку обновления (↻).', 'If other departments have updated their data, click refresh (↻).'),
        t("Panel tilini sarlavhadagi O'zbek / Русский / English bilan almashtiring — bu faqat direktor paneliga ta'sir qiladi.", 'Язык панели меняется кнопками O‘zbek / Русский / English в заголовке — это влияет только на панель директора.', 'Switch the panel language with O‘zbek / Русский / English in the header; it only affects the director panel.'),
      ],
      shots: [
        {
          src: img('panel-top'),
          caption: t('Direktor paneli — yuqori qismi', 'Панель директора — верхняя часть', 'Director panel — top part'),
          pins: [
            pin(1, 56.6, 14.8, "Panel tilini almashtiradi (o'zbek, rus, ingliz); boshqa sahifalar tiliga ta'sir qilmaydi", "Меняет язык панели (узбекский, русский, английский); на другие страницы не влияет", "Switches the panel language (Uzbek, Russian, English); other pages are not affected"),
            pin(2, 69.7, 14.8, 'Umumiy arxivga o\'tish (barcha amallar lentasi)', 'Переход в общий архив (лента всех операций)', 'Go to the general archive (feed of all operations)'),
            pin(3, 76.9, 14.8, "Mezonlar: shubhali holat chegaralarini sozlash", 'Критерии: настройка порогов подозрительных случаев', 'Criteria: set the suspicious-case thresholds'),
            pin(4, 87.5, 14.8, 'Rasmiy xulosa: chop etiladigan audit hisoboti (PDF)', 'Официальный отчёт: аудит для печати (PDF)', 'Official summary: printable audit report (PDF)'),
            pin(5, 95.6, 14.8, "Ma'lumotlarni qayta yuklash", 'Перезагрузить данные', 'Reload the data'),
            pin(6, 31.9, 26.9, 'Davr: Bugun / Hafta / Oy / Yil / Barchasi / Oraliq', 'Период: Сегодня / Неделя / Месяц / Год / Все / Диапазон', 'Period: Today / Week / Month / Year / All / Range'),
            pin(7, 88.6, 26.9, "Tanlangan davr qaysi sanadan qaysi sanagacha — paneldagi raqamlar shu oraliq bo'yicha", "С какой по какую дату выбранный период — цифры панели считаются за него", "From which date to which the period runs; the panel figures are for this range"),
            pin(8, 28.8, 74.8, "Operatsiyalar: kirim, chiqim, brak, ombor — har biri o'z oynasini ochadi", 'Операции: приход, расход, брак, склад — каждая открывает своё окно', 'Operations: intake, issue, waste, warehouse; each opens its own window'),
            pin(9, 26.4, 92.4, "Asosiy ko'rsatkichlar: xomashyo qabuli, ombor zaxirasi, xodimlar faoliyati", 'Основные показатели: приёмка сырья, запас склада, активность сотрудников', 'Key indicators: raw intake, warehouse stock, staff activity'),
          ],
        },
      ],
      tips: [
        t("Sex hozir ishlayotgan buyurtmalar bo'lsa, panelda «Real vaqtda ishlab chiqarish» bloki chiqadi: har buyurtma bo'yicha reja va bajarilgan miqdor. Ish bo'lmasa, blok ko'rinmaydi.", 'Если в цеху сейчас есть заказы в работе, появится блок «Производство в реальном времени»: план и выполнено по каждому заказу. Без работы блок не показывается.', "When the shop floor has orders in progress, a 'Real-time production' block shows plan and done per order. With no work, the block is hidden."),
        t("«—» belgisi «ma'lumot yetarli emas» degani, nol emas. Tizim noma'lum qiymatni 0 deb ko'rsatmaydi.", 'Знак «—» означает «недостаточно данных», а не ноль. Система не показывает неизвестное значение как 0.', "A '—' means 'not enough data', not zero. The system never shows an unknown value as 0."),
      ],
    },
    {
      id: 'dir-alerts',
      href: '/director',
      title: t('Shubhali holatlar', 'Подозрительные случаи', 'Suspicious cases'),
      where: t('Direktor paneli → «Shubhali holatlar» bloki', 'Панель директора → блок «Подозрительные случаи»', "Director panel → 'Suspicious cases' block"),
      intro: t(
        "Tizim me'yordan chiqqan holatlarni o'zi topadi: ombordagi mahsulot kam qolgani yoki tugagani, chiqish normasi pastligi, brak ko'pligi, kamomad. Panelda eng muhim uchtasi, «Barchasi →» bosilganda to'liq ro'yxat chiqadi.",
        'Система сама находит отклонения от нормы: товар на складе заканчивается или закончился, низкий выход, много брака, недостача. На панели — три главных, по «Все →» — полный список.',
        'The system finds out-of-norm cases itself: stock running low or out, low yield, high waste, shortages. The panel shows the top three; \'All →\' opens the full list.',
      ),
      steps: [
        t("Panelda sariq blokdagi kartalarni ko'ring yoki «Barchasi →»ni bosing.", 'Посмотрите карточки в жёлтом блоке или нажмите «Все →».', "Look at the cards in the yellow block or click 'All →'."),
        t("Ro'yxatni «Kritik» yoki «Kam qolgan / Diqqat» bo'yicha ajrating, qidiruvga mahsulot nomini yozing.", 'Отфильтруйте список по «Критично» или «Мало / Внимание», впишите товар в поиск.', "Filter the list by 'Critical' or 'Low / Attention', or type a product in search."),
        t("Har kartada mas'ul bo'lim va amaldagi qiymat mezon chegarasi bilan birga yoziladi — shu bo'limdan sababini so'rang.", 'На каждой карточке указан ответственный отдел и фактическое значение рядом с порогом — спросите причину у этого отдела.', 'Each card names the responsible department and the actual value next to the threshold; ask that department why.'),
      ],
      shots: [
        {
          src: img('panel-top'),
          caption: t('Paneldagi shubhali holatlar bloki', 'Блок подозрительных случаев на панели', 'Suspicious cases block on the panel'),
          pins: [
            pin(1, 29.9, 35.1, "Me'yordan chiqqan holatlar soni; 0 bo'lsa hammasi joyida", "Число отклонений от нормы; 0 — всё в порядке", "Number of out-of-norm cases; 0 means all is fine"),
            pin(2, 93.7, 35.1, "Barchasi → to'liq ro'yxat", 'Все → полный список', 'All → full list'),
            pin(3, 33.3, 45.6, "Holat kartasi: turi, bo'limi, sanasi, mas'uli, miqdori", 'Карточка: тип, отдел, дата, ответственный, количество', 'Case card: type, department, date, owner, quantity'),
          ],
        },
        {
          src: img('alerts'),
          caption: t("Shubhali holatlar — to'liq ro'yxat", 'Подозрительные случаи — полный список', 'Suspicious cases — full list'),
          pins: [
            pin(1, 77.1, 17.2, 'Barchasi / Kritik / Kam qolgan filtri', 'Фильтр Все / Критично / Мало', 'All / Critical / Low filter'),
            pin(2, 79.4, 8.6, "Ro'yxatdan qidirish", 'Поиск по списку', 'Search the list'),
            pin(3, 18.2, 23.4, "Bo'lim va daraja (Kritik — qizil, Diqqat — sariq)", 'Отдел и уровень (Критично — красный, Внимание — жёлтый)', 'Department and level (Critical red, Attention yellow)'),
            pin(4, 18.4, 33.1, "Mas'ul shaxs yoki bo'lim", 'Ответственное лицо или отдел', 'Responsible person or department'),
            pin(5, 77.8, 33.1, "Hozirgi qiymat va qaysi chegaradan o'tgani — farq qanchalik katta ekanini shundan bilasiz", "Текущее значение и порог, который превышен, — по ним видно, насколько велико отклонение", "Current value and the threshold it crossed; shows how big the gap is"),
          ],
        },
      ],
      tips: [
        t("Ombor uchun chegara — mahsulotning minimal zaxirasi (Omborxona → mahsulot sozlamasi). Boshqa chegaralarni «Mezonlar» tugmasi bilan o'zgartirasiz.", 'Для склада порог — минимальный запас товара (Склад → настройки товара). Остальные пороги меняются кнопкой «Критерии».', "For the warehouse the threshold is the product's minimum stock (Warehouse → product settings). Change the other thresholds with 'Criteria'."),
      ],
    },
    {
      id: 'dir-thresholds',
      href: '/director',
      title: t('Mezonlar (shubhali holat chegaralari)', 'Критерии (пороги подозрительных случаев)', 'Criteria (suspicious-case thresholds)'),
      where: t('Direktor paneli → sarlavhadagi «Mezonlar»', 'Панель директора → «Критерии» в заголовке', "Director panel → 'Criteria' in the header"),
      intro: t(
        "Qaysi og'ish «shubhali» deb hisoblanishini o'zingiz belgilaysiz: ombordan berishdagi kamomad, ishlab chiqarishning minimal chiqish normasi va ruxsat etilgan brak foizi.",
        'Вы сами задаёте, какое отклонение считать «подозрительным»: недостача при выдаче со склада, минимальный выход производства и допустимый процент брака.',
        'You decide which deviation counts as suspicious: the shortage when issuing from the warehouse, the minimum production yield and the allowed waste percent.',
      ),
      steps: [
        t("«Mezonlar»ni bosing.", 'Нажмите «Критерии».', "Click 'Criteria'."),
        t("Uchta foizni kiriting va «Saqlash va qo'llash»ni bosing — panel darhol yangi chegaralar bilan qayta hisoblanadi.", 'Введите три процента и нажмите «Сохранить и применить» — панель сразу пересчитается.', "Enter the three percentages and click 'Save and apply'; the panel recalculates at once."),
      ],
      shots: [
        {
          src: img('thresholds'),
          caption: t('Mezonlar oynasi', 'Окно критериев', 'Criteria window'),
          pins: [
            pin(1, 39.2, 43.1, "Ombordan berishdagi kamomad: shu foizdan oshsa ogohlantiradi", 'Недостача при выдаче: выше этого процента — предупреждение', 'Issue shortage: warns above this percent'),
            pin(2, 39.2, 51.3, 'Minimal chiqish normasi (Yield): shundan tushsa ogohlantiradi', 'Минимальный выход (Yield): ниже — предупреждение', 'Minimum yield: warns below this'),
            pin(3, 39.2, 59.6, "Brak yoki rad etish shu foizdan oshsa, partiya shubhali deb chiqadi", "Если брак или отказ выше этого процента — партия попадает в подозрительные", "If waste or rejection is above this percent, the batch is flagged as suspicious"),
            pin(4, 59.0, 67.7, 'Saqlash va qo\'llash', 'Сохранить и применить', 'Save and apply'),
          ],
        },
      ],
      tips: [
        t("Mezonlar shu kompyuterning brauzerida saqlanadi. Boshqa kompyuter yoki telefondan kirsangiz, ularni qayta kiriting.", 'Критерии сохраняются в браузере этого компьютера. На другом компьютере или телефоне введите их заново.', 'Criteria are stored in this computer\'s browser. On another computer or phone, enter them again.'),
      ],
    },
    {
      id: 'dir-prixod',
      href: '/director',
      title: t('Kirim operatsiyalari (Kirim zanjiri)', 'Операции прихода (Цепочка прихода)', 'Intake operations (Intake chain)'),
      where: t("Direktor paneli → Operatsiyalar → «Kirim operatsiyalari»", 'Панель директора → Операции → «Операции прихода»', "Director panel → Operations → 'Intake operations'"),
      intro: t(
        "Korxonaga kelgan barcha xomashyo va qadoq: jami vazn (kg) va dona, partiyalar soni, ta'minotchilar. Har bir mahsulotni partiyagacha ochib ko'rish mumkin.",
        'Всё поступившее сырьё и упаковка: общий вес (кг) и штуки, число партий, поставщики. Каждый товар можно раскрыть до партии.',
        'All raw material and packaging received: total weight (kg) and pieces, batch count, suppliers. Every product can be opened down to the batch.',
      ),
      steps: OPS_FILTER_STEPS,
      shots: [
        {
          src: img('prixod'),
          caption: t('Kirim zanjiri — umumiy ko\'rinish', 'Цепочка прихода — общий вид', 'Intake chain — overview'),
          pins: [
            pin(1, 24.0, 19.1, "Davr: Barchasi / Kun bo'yicha / Oraliq muddat", 'Период: Все / По дням / Диапазон', 'Period: All / By day / Range'),
            pin(2, 74.7, 19.1, "Bir bosishda davr: bugun, kecha, oxirgi 7 yoki 30 kun, shu oy, shu yil", "Период в один клик: сегодня, вчера, 7 или 30 дней, этот месяц, этот год", "Period in one click: today, yesterday, last 7 or 30 days, this month, this year"),
            pin(3, 78.5, 28.4, "Davr ichida qabul qilingan jami: xomashyo — kg da, qadoq va tara — dona da", "Всего принято за период: сырьё — в кг, упаковка и тара — в штуках", "Total received in the period: raw material in kg, packaging in pieces"),
            pin(4, 79.2, 41.1, "Ta'minotchilar soni va nomlari", 'Число и названия поставщиков', 'Number and names of suppliers'),
            pin(5, 33.3, 51.7, 'Toifa: Asosiy xomashyo / Ikkilamchi, kg / dona', 'Тип: Основное сырьё / Вторичное, кг / шт', 'Type: Main raw / Secondary, kg / pcs'),
            pin(6, 78.7, 51.7, "Mahsulotni nomi bo'yicha topadi (o'zbek, rus yoki ingliz nomi bilan)", "Находит товар по названию (на узбекском, русском или английском)", "Finds a product by name (Uzbek, Russian or English)"),
            pin(7, 26.4, 67.3, 'Batafsil: mahsulotning barcha partiyalari', 'Подробнее: все партии товара', 'Details: all batches of the product'),
          ],
        },
        {
          src: img('prixod-item'),
          caption: t('Bitta mahsulotning kirim partiyalari', 'Партии прихода одного товара', 'Intake batches of one product'),
          pins: [
            pin(1, 17.8, 51.3, "Barcha mahsulotlarga qaytish", 'Назад ко всем товарам', 'Back to all products'),
            pin(2, 79.2, 51.3, "Partiya yoki ta'minotchi bo'yicha qidirish", 'Поиск по партии или поставщику', 'Search by batch or supplier'),
            pin(3, 24.8, 72.2, "Jami qabul, partiyalar soni, ta'minotchilar", 'Итого приём, число партий, поставщики', 'Total received, batch count, suppliers'),
            pin(4, 78.7, 92.8, "Har partiya: sana, ta'minotchi, vazn, qabul qilgan xodim, partiya raqami", 'Каждая партия: дата, поставщик, вес, принявший, номер партии', 'Each batch: date, supplier, weight, receiver, batch number'),
          ],
        },
      ],
      tips: [
        t("Oyna yuqorisidagi qidiruv oynadagi hamma narsadan izlaydi; pastdagi qidiruv faqat mahsulot nomidan.", 'Поиск вверху окна ищет по всему окну; нижний — только по названию товара.', 'The search at the top of the window looks everywhere in it; the lower one only in product names.'),
      ],
    },
    {
      id: 'dir-rasxod',
      href: '/director',
      title: t('Chiqim operatsiyalari (Chiqim zanjiri)', 'Операции расхода (Цепочка расхода)', 'Issue operations (Issue chain)'),
      where: t("Direktor paneli → Operatsiyalar → «Chiqim operatsiyalari»", 'Панель директора → Операции → «Операции расхода»', "Director panel → Operations → 'Issue operations'"),
      intro: t(
        "Ombordan sexga va oshxonaga berilgan xomashyo va qadoq. «Sex» va «Oshxona» alohida ko'rsatiladi.",
        'Сырьё и упаковка, выданные со склада в цех и на кухню. «Цех» и «Кухня» показаны отдельно.',
        "Raw material and packaging issued from the warehouse to the shop floor and the kitchen. 'Shop' and 'Kitchen' are shown separately.",
      ),
      steps: [
        t("«Sex» yoki «Oshxona»ni tanlang.", 'Выберите «Цех» или «Кухня».', "Choose 'Shop' or 'Kitchen'."),
        ...OPS_FILTER_STEPS,
      ],
      shots: [
        {
          src: img('rasxod'),
          caption: t('Chiqim zanjiri', 'Цепочка расхода', 'Issue chain'),
          pins: [
            pin(1, 18.1, 36.4, "Sexga berilganini va xodimlar oshxonasiga berilganini alohida ko'rsatadi", "Показывает отдельно выданное в цех и в столовую сотрудников", "Shows what went to the shop floor and to the staff kitchen separately"),
            pin(2, 73.8, 29.4, "Davr bo'yicha jami vazn («—» — ayrim kunlarning sarfi yozilmagan)", 'Итого вес за период («—» — расход некоторых дней не внесён)', "Total weight for the period ('—': some days have no recorded issue)"),
            pin(3, 79.2, 45.6, "Davr ichida nechta sex xomashyo olgani", "Сколько цехов получили сырьё за период", "How many shops received raw material in the period"),
            pin(4, 45.8, 71.1, 'Batafsil: mahsulot bo\'yicha har bir chiqim', 'Подробнее: каждая выдача по товару', 'Details: every issue of the product'),
          ],
        },
      ],
      tips: [
        t("Yuqoridagi jami «—» bo'lsa-yu, kartada raqam turgan bo'lsa: kartadagi son faqat yozilgan kunlar yig'indisi, to'liq davr uchun aniq jami yo'q.", 'Если вверху «—», а на карточке есть число: карточка — сумма только по внесённым дням, точного итога за весь период нет.', "If the top total is '—' but a card shows a number: the card sums only the recorded days; there is no exact total for the whole period."),
      ],
    },
    {
      id: 'dir-brak',
      href: '/director',
      title: t('Brak va chiqindi', 'Брак и отходы', 'Waste and scrap'),
      where: t("Direktor paneli → Operatsiyalar → «Brak va chiqindi»", 'Панель директора → Операции → «Брак и отходы»', "Director panel → Operations → 'Waste and scrap'"),
      intro: t(
        "Qabulda, ishlab chiqarishda va omborda yozilgan brak hamda texnologik chiqindi dalolatnomalari. Har bosqich uchun foiz qaysi miqdorga nisbatan olinganini ham ko'rsatadi.",
        'Акты брака и технологических отходов при приёмке, в производстве и на складе. Для каждого этапа виден процент и база, от которой он считан.',
        'Waste and technological scrap acts at intake, in production and in the warehouse. Each stage shows the percent and the base it is calculated from.',
      ),
      steps: [
        t("Davrni tanlang va to'rtta kartadan qaysi bosqichda brak ko'pligini aniqlang.", 'Выберите период и по четырём карточкам определите, на каком этапе больше брака.', 'Pick the period and use the four cards to see which stage has the most waste.'),
        t("Grafikda mahsulotlar kesimidagi brak foizini, o'ngda eng yuqori brakli partiyalarni ko'ring.", 'На графике — процент брака по товарам, справа — партии с наибольшим браком.', 'The chart shows waste percent by product; on the right, the batches with the highest waste.'),
        t("Pastdagi jadvalda mahsulot → partiya → dalolatnomagacha ochib boring: kim, qachon, qancha brak yozganini ko'rasiz.", 'В таблице внизу раскройте товар → партия → акт: видно, кто, когда и сколько списал.', 'In the table below open product → batch → act to see who wrote off how much and when.'),
      ],
      shots: [
        {
          src: img('brak'),
          caption: t('Brak va chiqindi zanjiri', 'Цепочка брака и отходов', 'Waste chain'),
          pins: [
            pin(1, 20.8, 39.8, "Qabulda brak deb topilgan xomashyo ulushi (jami qabulga nisbatan)", "Доля сырья, забракованного при приёмке (от всей приёмки)", "Share of raw material rejected at intake (of all intake)"),
            pin(2, 40.3, 39.8, 'Ishlab chiqarishdagi brak % (brak / sarflangan xomashyo)', 'Брак в производстве % (брак / израсходованное сырьё)', 'Production waste % (waste / raw used)'),
            pin(3, 59.7, 39.8, "Tozalash va kesishdagi tabiiy chiqindi ulushi", "Доля естественных отходов при очистке и нарезке", "Share of natural scrap from cleaning and cutting"),
            pin(4, 79.2, 39.8, "Ombordagi brak va dalolatnomalar soni", 'Брак на складе и число актов', 'Warehouse waste and number of acts'),
            pin(5, 30.6, 62.2, 'Mahsulotlar bo\'yicha brak %', 'Брак % по товарам', 'Waste % by product'),
            pin(6, 69.4, 54.0, "Eng yuqori brakli partiyalar (miqdor / asos bilan)", 'Партии с наибольшим браком (кол-во / база)', 'Batches with the highest waste (amount / base)'),
            pin(7, 34.0, 83.7, "Jadvalda faqat kg da yoki faqat dona da hisoblanadigan mahsulotlarni qoldiradi", "Оставляет в таблице только товары в кг или только в штуках", "Keeps only products counted in kg, or only in pieces"),
            pin(8, 77.2, 91.8, 'Dalolatnomalar: partiya va aktgacha ochiladi', 'Акты: раскрываются до партии и акта', 'Acts: open down to batch and act'),
          ],
        },
      ],
      tips: [
        t("Partiya foizi juda baland chiqsa (masalan 87%), qavs ichidagi miqdorga qarang: kichik partiyada 0,7 kg ham katta foiz beradi.", 'Если процент партии очень высокий (например 87%), посмотрите на количество в скобках: в маленькой партии и 0,7 кг даёт большой процент.', 'If a batch percent looks very high (e.g. 87%), check the amount in brackets: in a small batch even 0.7 kg is a large share.'),
      ],
    },
    {
      id: 'dir-ombor',
      href: '/director',
      title: t("Omborxona qoldig'i (Omborxona zanjiri)", 'Остаток склада (Цепочка склада)', 'Warehouse stock (Warehouse chain)'),
      where: t("Direktor paneli → Operatsiyalar → «Omborxona qoldig'i»", 'Панель директора → Операции → «Остаток склада»', "Director panel → Operations → 'Warehouse stock'"),
      intro: t(
        "Ombordagi har bir mahsulot qoldig'i va holati: Yetarli, Kam qolgan yoki Tugagan. Holat mahsulotning minimal zaxirasi bilan solishtirib aniqlanadi.",
        'Остаток и состояние каждого товара на складе: Достаточно, Мало или Закончился. Состояние определяется по минимальному запасу товара.',
        "Stock and status of every product in the warehouse: Sufficient, Low or Out. The status comes from comparing with the product's minimum stock.",
      ),
      steps: [
        t("Holat filtri bilan faqat «Kam» yoki «Tugagan» mahsulotlarni qoldiring.", 'Фильтром состояния оставьте только «Мало» или «Закончился».', "Use the status filter to keep only 'Low' or 'Out'."),
        t("Kartalar yoki jadval ko'rinishini tanlang.", 'Выберите вид: карточки или таблица.', 'Choose cards or table view.'),
        t("«Tahlil»ni bosing — mahsulotning kirim, sarf va qoldiq tarixi ochiladi.", 'Нажмите «Анализ» — откроется история прихода, расхода и остатка товара.', "Click 'Analysis' to open the product's intake, usage and stock history."),
        t("«Yo'qotish me'yorlarini sozlash»da mahsulotlar uchun ruxsat etilgan yo'qotish foizini belgilaysiz.", 'В «Настройке норм потерь» задаётся допустимый процент потерь по товарам.', "In 'Loss norms' you set the allowed loss percent per product."),
      ],
      shots: [
        {
          src: img('ombor'),
          caption: t('Omborxona zanjiri', 'Цепочка склада', 'Warehouse chain'),
          pins: [
            pin(1, 19.2, 35.7, "Yo'qotish me'yorlarini sozlash", 'Настройка норм потерь', 'Loss norms settings'),
            pin(2, 16.7, 49.6, "Xomashyo qoldig'i; «Qisman 12/17» — 17 tadan 12 tasining qoldig'i ma'lum", 'Остаток сырья; «Частично 12/17» — остаток известен у 12 из 17', "Raw stock; 'Partial 12/17' means stock is known for 12 of 17"),
            pin(3, 79.2, 46.8, 'Kam qolgan va tugagan mahsulotlar soni', 'Число товаров «мало» и «закончился»', 'Count of low and out-of-stock products'),
            pin(4, 56.9, 57.2, 'Holat filtri: Yetarli / Kam / Tugagan', 'Фильтр: Достаточно / Мало / Закончился', 'Status filter: Sufficient / Low / Out'),
            pin(5, 30.8, 62.6, "Kartalar yoki jadval ko'rinishi", 'Вид: карточки или таблица', 'Cards or table view'),
            pin(6, 14.7, 77.3, "Minimal zaxiraga nisbatan holat: yashil — yetarli, sariq — kam qolgan, qizil — tugagan", "Состояние к минимальному запасу: зелёный — достаточно, жёлтый — мало, красный — закончился", "Status against minimum stock: green sufficient, yellow low, red out"),
            pin(7, 27.4, 79.0, 'Tahlil: kirim / sarf / qoldiq tarixi', 'Анализ: история прихода / расхода / остатка', 'Analysis: intake / usage / stock history'),
          ],
        },
      ],
      tips: [
        t("Qadoq va taralar uchun «—» va «Noma'lum: 34 ta» — bu mahsulotlarning sarfi yetarli kunlar bo'yicha yozilmagani uchun aniq qoldiq hisoblanmaydi.", 'Для упаковки «—» и «Неизвестно: 34» — их расход внесён не за все дни, поэтому точный остаток не считается.', "For packaging, '—' and 'Unknown: 34' mean their usage is not recorded on enough days, so no exact stock is calculated."),
      ],
    },
    {
      id: 'dir-kpi',
      href: '/director',
      title: t('Xomashyo qabuli va Ombor zaxirasi', 'Приёмка сырья и Запас склада', 'Raw intake and Warehouse stock'),
      where: t("Direktor paneli → «Xomashyo qabuli» / «Ombor zaxirasi» kartalari", 'Панель директора → карточки «Приёмка сырья» / «Запас склада»', "Director panel → 'Raw intake' / 'Warehouse stock' cards"),
      intro: t(
        "«Xomashyo qabuli» — sifat nazorati rasmiylashtirgan qabul aktlari ro'yxati. «Ombor zaxirasi» — har bir mahsulot qoldig'i, kunlik o'rtacha sarfi va zaxira necha kunga yetishi.",
        '«Приёмка сырья» — список актов приёмки, оформленных контролем качества. «Запас склада» — остаток каждого товара, средний дневной расход и на сколько дней хватит запаса.',
        "'Raw intake' is the list of intake acts filed by quality control. 'Warehouse stock' shows each product's stock, average daily usage and how many days it will last.",
      ),
      steps: [
        t("«Xomashyo qabuli»da ustun sarlavhasini (Sana, Partiya) bosib tartiblang; ro'yxat 10 tadan sahifalanadi.", 'В «Приёмке сырья» сортируйте по заголовку (Дата, Партия); список листается по 10.', "In 'Raw intake', click a column header (Date, Batch) to sort; the list pages by 10."),
        t("«Ombor zaxirasi»da Asosiy xomashyo yoki Ikkilamchi mahsulotlarni tanlang.", 'В «Запасе склада» выберите Основное сырьё или Вторичную продукцию.', "In 'Warehouse stock' choose Main raw material or Secondary products."),
        t("«Maks. tavsiya zaxira» = kunlik o'rtacha sarf × maksimal saqlash muddati. Qoldiq undan ko'p bo'lsa, mahsulot buzilishi mumkin.", '«Макс. рекомендуемый запас» = средний дневной расход × макс. срок хранения. Если остаток больше — товар может испортиться.', "'Max recommended stock' = average daily usage × max storage days. Stock above it risks spoilage."),
      ],
      shots: [
        {
          src: img('arrivals'),
          caption: t('Xomashyo qabuli aktlari', 'Акты приёмки сырья', 'Raw intake acts'),
          pins: [
            pin(1, 24.0, 20.7, 'Jami qabul, partiyalar, rad etilgan brak', 'Итого приём, партии, отклонённый брак', 'Total received, batches, rejected'),
            pin(2, 13.9, 34.3, 'Sarlavhani bosib tartiblash', 'Сортировка по заголовку', 'Click header to sort'),
            pin(3, 59.4, 39.3, 'Qabulni tekshirgan xodim', 'Сотрудник, проверивший приёмку', 'Inspector who checked the intake'),
            pin(4, 82.2, 39.4, "Partiya raqami: shu oyda shu mahsulotning nechanchi kirimi", "Номер партии: какой по счёту приход этого товара в месяце", "Batch number: which intake of this product it is in the month"),
            pin(5, 81.7, 27.9, "Ro'yxat 10 tadan ko'rsatiladi; jadval ostidagi tugmalar bilan keyingi sahifaga o'tasiz", "Список показывается по 10; следующие страницы — кнопками под таблицей", "The list shows 10 rows; use the buttons under the table for the next pages"),
          ],
        },
        {
          src: img('warehouse'),
          caption: t('Ombor zaxirasi jadvali', 'Таблица запаса склада', 'Warehouse stock table'),
          pins: [
            pin(1, 17.4, 20.7, "Jami xomashyo qoldig'i", 'Общий остаток сырья', 'Total raw stock'),
            pin(2, 58.0, 21.7, 'Svetofor: yetarli / kam / tugagan / noma\'lum', 'Светофор: достаточно / мало / закончился / неизвестно', 'Traffic light: sufficient / low / out / unknown'),
            pin(3, 31.9, 32.4, "Asosiy xomashyo (sabzavot) va ikkilamchi mahsulotlarni (tara, qadoq, kimyo) alohida ko'rsatadi", "Показывает отдельно основное сырьё (овощи) и вторичную продукцию (тара, упаковка, химия)", "Shows main raw material (vegetables) and secondary products (packaging, chemicals) separately"),
            pin(4, 52.6, 38.1, "Kunlik o'rtacha sarf", 'Средний дневной расход', 'Average daily usage'),
            pin(5, 63.7, 38.1, "Kunlik sarf × saqlash muddati: bundan ko'p olinsa mahsulot ishlatilmay buzilishi mumkin", "Дневной расход × срок хранения: при большем запасе товар может испортиться", "Daily usage × storage days: holding more risks spoilage"),
            pin(6, 74.2, 38.1, "Zaxira necha kunga yetadi («—» — sarf hisobi yetarli emas)", 'На сколько дней хватит («—» — данных о расходе мало)', "How many days it lasts ('—': not enough usage data)"),
            pin(7, 83.8, 48.2, "Zaxira holati: yashil — yetarli, sariq — kam qolgan", "Состояние запаса: зелёный — достаточно, жёлтый — мало", "Stock status: green sufficient, yellow low"),
          ],
        },
      ],
      tips: [
        t("Zaxira qancha kunga yetishining grafik ko'rinishi panelning 3-grafigida (taxminiy qiymat bilan) beriladi.", 'Графический вид запаса в днях — на 3-м графике панели (с оценочным значением).', 'A chart of stock coverage in days is chart 3 on the panel (with an estimated value).'),
      ],
    },
    {
      id: 'dir-staff-activity',
      href: '/director',
      title: t('Xodimlar faoliyati', 'Активность сотрудников', 'Staff activity'),
      where: t("Direktor paneli → «Xodimlar faoliyati» kartasi", 'Панель директора → карточка «Активность сотрудников»', "Director panel → 'Staff activity' card"),
      intro: t(
        "5 ta asosiy bo'lim (Buxgalteriya, Sifat nazoratchisi, Sex nazoratchisi, Administrator, Ishlab chiqarish) tizimda qancha amal bajarganini ko'rsatadi: bugun, shu hafta, shu oy va jami.",
        'Показывает, сколько действий в системе выполнили 5 основных отделов (Бухгалтерия, ОТК, Технолог, Администратор, Производство): сегодня, за неделю, за месяц и всего.',
        'Shows how many actions the 5 core departments (Accounting, Quality control, Shop inspector, Administrator, Production) did in the system: today, this week, this month and in total.',
      ),
      steps: [
        t("Bo'lim kartasidagi «Ko'rish →»ni bosing.", 'Нажмите «Открыть →» на карточке отдела.', "Click 'Inspect →' on a department card."),
        t("Bugun / Shu hafta / Shu oy / Barcha davr tablari bilan amallar ro'yxatini ko'ring. Amalni bossangiz, uning tafsiloti ochiladi.", 'Вкладками Сегодня / Неделя / Месяц / Всё время смотрите список действий. Нажмите действие — откроются подробности.', 'Use Today / This week / This month / All time tabs to see the actions. Click one for its details.'),
        t("«Oxirgi» sanasi uzoq bo'lsa, bo'lim tizimda ishlamayapti — sababini so'rang.", 'Если дата «Последнее» давняя — отдел не работает в системе, выясните причину.', "If the 'Last' date is old, the department is not working in the system; ask why."),
      ],
      shots: [
        {
          src: img('staff'),
          caption: t("5 ta asosiy bo'lim faoliyati", 'Активность 5 основных отделов', 'Activity of the 5 core departments'),
          pins: [
            pin(1, 24.0, 19.1, "Bo'limlar faoliyati qaysi davr bo'yicha sanalishini tanlaydi", "Выбирает, за какой период считается активность отделов", "Chooses the period the department activity is counted for"),
            pin(2, 24.0, 51.1, "Bo'lim tizimda bajargan jami amallar soni", "Сколько всего действий отдел выполнил в системе", "Total actions the department did in the system"),
            pin(3, 24.0, 57.3, "Shu kun, shu hafta va shu oy ichida nechta amal bajargani", "Сколько действий сегодня, за эту неделю и за этот месяц", "Actions today, this week and this month"),
            pin(4, 16.1, 67.9, "Oxirgi marta qachon ishlagani — sana eski bo'lsa, bo'lim tizimga kirmayapti", "Когда работал последний раз — давняя дата значит, что отдел не заходит в систему", "When it last worked; an old date means the department is not using the system"),
            pin(5, 33.1, 67.9, "Ko'rish: bo'lim amallari", 'Открыть: действия отдела', 'Inspect: department actions'),
          ],
        },
        {
          src: img('staff-dept'),
          caption: t("Bitta bo'limning amallari", 'Действия одного отдела', "One department's actions"),
          pins: [
            pin(1, 17.7, 38.2, "Barcha bo'limlarga qaytish", 'Назад ко всем отделам', 'Back to all departments'),
            pin(2, 38.5, 52.3, 'Kunlik / haftalik / oylik / barcha davr', 'День / неделя / месяц / всё время', 'Day / week / month / all time'),
            pin(3, 85.8, 42.4, "Bo'limning butun davrdagi amallari soni", "Число действий отдела за всё время", "The department's actions over all time"),
            pin(4, 50.0, 76.4, "Bugun amal bo'lmasa — tezkor o'tish tugmalari", 'Если сегодня действий нет — кнопки быстрого перехода', 'No actions today: quick-jump buttons'),
          ],
        },
      ],
      tips: [],
    },
    {
      id: 'dir-charts-ops',
      href: '/director',
      title: t('Asosiy operatsion analitika (1–3 grafiklar)', 'Основная операционная аналитика (графики 1–3)', 'Core operations analytics (charts 1–3)'),
      where: t("Direktor paneli → pastga suring → «Asosiy operatsion analitika»", 'Панель директора → прокрутите вниз → «Основная операционная аналитика»', "Director panel → scroll down → 'Core operations analytics'"),
      intro: t(
        "Uchta grafik: 1) xomashyo sarfi va tayyor mahsulot, 2) bosqichlar bo'yicha brak, 3) zaxira necha kunga yetishi. Har grafikning o'z sana oralig'i bor va ustiga bosilsa, tafsilot ochiladi.",
        'Три графика: 1) расход сырья и готовая продукция, 2) брак по этапам, 3) на сколько дней хватит запаса. У каждого свой диапазон дат, по клику открываются подробности.',
        'Three charts: 1) raw used vs finished goods, 2) waste by stage, 3) days of stock coverage. Each has its own date range and opens details on click.',
      ),
      steps: [
        t("Bo'lim yuqorisidagi sana oralig'i uchala grafikka birdan qo'llanadi; grafik ichidagisi faqat o'shanga.", 'Диапазон вверху раздела применяется ко всем трём графикам; диапазон внутри графика — только к нему.', 'The range at the top of the section applies to all three charts; the one inside a chart only to that chart.'),
        t("1-grafikda nuqtani bosing — o'sha kunning kunlik auditi (sarf, chiqish, brak) ochiladi.", 'На графике 1 нажмите точку — откроется дневной аудит (расход, выход, брак).', 'On chart 1 click a point to open that day\'s audit (usage, output, waste).'),
        t("2-grafikda ustunni bosing — shu mahsulot va bosqich bo'yicha rasmiy brak aktlari ro'yxati ochiladi.", 'На графике 2 нажмите столбец — откроется список официальных актов брака по товару и этапу.', 'On chart 2 click a bar to open the official waste acts for that product and stage.'),
        t("3-grafikda mahsulotni bosing — ombor qoldig'i tahlili ochiladi.", 'На графике 3 нажмите товар — откроется анализ остатка.', 'On chart 3 click a product to open its stock analysis.'),
      ],
      shots: [
        {
          src: img('charts-ops'),
          caption: t('Operatsion grafiklar', 'Операционные графики', 'Operations charts'),
          pins: [
            pin(1, 89.2, 10.1, "Bo'lim uchun umumiy sana oralig'i", 'Общий диапазон дат раздела', 'Section date range'),
            pin(2, 29.9, 24.7, "Grafikning o'z sana oralig'i", 'Собственный диапазон графика', "Chart's own date range"),
            pin(3, 38.9, 47.8, "Yashil — sarflangan xomashyo, ko'k — tayyor mahsulot", 'Зелёный — израсходованное сырьё, синий — готовая продукция', 'Green: raw used; blue: finished goods'),
            pin(4, 50.3, 65.4, "Nuqtani bosing → kunlik audit", 'Нажмите точку → дневной аудит', 'Click a point → daily audit'),
            pin(5, 74.0, 30.3, "Ranglar: qizil — qabuldagi, sariq — sexdagi, binafsha — ombordagi brak", "Цвета: красный — брак при приёмке, жёлтый — в цеху, фиолетовый — на складе", "Colours: red intake waste, yellow shop waste, purple warehouse waste"),
            pin(6, 69.1, 46.7, "Ustunni bosing → brak aktlari", 'Нажмите столбец → акты брака', 'Click a bar → waste acts'),
            pin(7, 30.6, 81.9, "Zaxira: yetarli / kam / ortiqcha saqlash", 'Запас: достаточно / мало / избыточное хранение', 'Stock: sufficient / low / overstock'),
            pin(8, 60.4, 88.9, "Mahsulot zaxirasi necha kunga yetadi", 'На сколько дней хватит запаса товара', 'Days the product stock will last'),
          ],
        },
      ],
      tips: [
        t("Ikki egri chiziq orasidagi farq — yo'qotish (tozalash, kesish, brak). Farq birdan kengaysa, o'sha nuqtani bosib sababini ko'ring.", 'Разница между кривыми — потери (очистка, нарезка, брак). Если разрыв резко вырос, нажмите эту точку и посмотрите причину.', 'The gap between the curves is loss (cleaning, cutting, waste). If it widens suddenly, click that point to see why.'),
      ],
    },
    {
      id: 'dir-charts-finance',
      href: '/director',
      title: t("Ta'minot, moliya va ombor tahlili (4–5 grafiklar)", 'Снабжение, финансы и склад (графики 4–5)', 'Supply, finance and warehouse (charts 4–5)'),
      where: t("Direktor paneli → pastga suring → «Ta'minot, moliya va ombor tahlili»", 'Панель директора → прокрутите вниз → «Анализ снабжения, финансов и склада»', "Director panel → scroll down → 'Supply, finance and warehouse analysis'"),
      intro: t(
        "4-grafik: ta'minotchilardan qabul qilingan va rad etilgan xomashyo. 5-grafik: ta'minotchilar oldidagi qarz — muddati kelmagan va muddati o'tgan qismi.",
        'График 4: принятое и отклонённое сырьё по поставщикам. График 5: долг перед поставщиками — не наступивший срок и просроченный.',
        'Chart 4: raw material accepted vs rejected per supplier. Chart 5: debt to suppliers, split into not yet due and overdue.',
      ),
      steps: [
        t("4-grafikda ta'minotchini bosing — uning rad etish aktlari va partiyalari ochiladi.", 'На графике 4 нажмите поставщика — откроются его акты отказа и партии.', 'On chart 4 click a supplier to open its rejection acts and batches.'),
        t("5-grafikda ta'minotchini bosing — to'lovlar va hisob-fakturalar ochiladi.", 'На графике 5 нажмите поставщика — откроются платежи и счета-фактуры.', 'On chart 5 click a supplier to open payments and invoices.'),
        t("Qarz grafigi «Bugungi holat» bo'yicha: davr tanlovi unga ta'sir qilmaydi.", 'График долга — «на сегодня»: выбор периода на него не влияет.', "The debt chart is 'as of today': the period choice does not affect it."),
      ],
      shots: [
        {
          src: img('charts-finance'),
          caption: t("Ta'minotchilar sifati va qarzlar", 'Качество поставщиков и долги', 'Supplier quality and debts'),
          pins: [
            pin(1, 88.2, 25.9, "3-grafik: xomashyoni bosing → ombor qoldig'i tahlili", 'График 3: нажмите сырьё → анализ остатка', 'Chart 3: click raw material → stock analysis'),
            pin(2, 29.9, 49.8, "Sana oralig'i", 'Диапазон дат', 'Date range'),
            pin(3, 42.5, 49.8, "Grafikdagi ta'minotchilar soni", 'Число поставщиков на графике', 'Suppliers on the chart'),
            pin(4, 27.8, 71.1, 'Yashil — qabul qilingan, qizil — rad etilgan', 'Зелёный — принято, красный — отклонено', 'Green: accepted; red: rejected'),
            pin(5, 46.3, 90.6, "Ta'minotchini bosing → rad aktlari va partiyalar", 'Нажмите поставщика → акты отказа и партии', 'Click a supplier → rejection acts and batches'),
            pin(6, 72.5, 49.6, 'Jami qarz (bugungi holat)', 'Общий долг (на сегодня)', 'Total debt (as of today)'),
            pin(7, 73.6, 55.0, "Ko'k — muddati kelmagan, sariq — muddati o'tgan", 'Синий — срок не наступил, жёлтый — просрочено', 'Blue: not due; yellow: overdue'),
            pin(8, 86.7, 90.6, "Ta'minotchini bosing → to'lovlar va hisob-fakturalar", 'Нажмите поставщика → платежи и счета', 'Click a supplier → payments and invoices'),
          ],
        },
      ],
      tips: [
        t("Qarz qabul aktidagi tasdiqlangan narx bo'yicha hisoblanadi. Narxsiz aktlar jamiga qo'shilmaydi — ularni Buxgalteriya sahifasidagi ogohlantirishda ko'rasiz.", 'Долг считается по утверждённой цене в акте приёмки. Акты без цены в итог не входят — они видны в предупреждении на странице Бухгалтерии.', 'Debt uses the approved price in the intake act. Acts without a price are left out; the Accounting page warns about them.'),
      ],
    },
    {
      id: 'dir-quick',
      href: '/director',
      title: t("Boshqa bo'limlarga to'g'ridan-to'g'ri kirish", 'Прямой вход в другие отделы', 'Direct entry to other departments'),
      where: t("Direktor paneli → eng pastda «Boshqa bo'limlar»", 'Панель директора → внизу «Другие отделы»', "Director panel → at the bottom, 'Other departments'"),
      intro: t(
        "Direktor istalgan bo'lim sahifasini qayta login va parol kiritmasdan ochadi: ombor, sifat nazorati, sex, ta'minot, kadrlar, oshxona, degustatsiya va tizim sozlamalari.",
        'Директор открывает страницу любого отдела без повторного ввода логина и пароля: склад, ОТК, цех, снабжение, кадры, кухня, дегустация и системные настройки.',
        'The director opens any department page without logging in again: warehouse, quality control, shop floor, supply, HR, kitchen, degustation and system settings.',
      ),
      steps: [
        t("Kerakli bo'lim kartasini bosing — o'sha bo'lim sahifasi ochiladi.", 'Нажмите карточку нужного отдела — откроется его страница.', 'Click the department card to open its page.'),
        t("Qaytish uchun chap menyudagi «Direktor paneli»ni bosing.", 'Чтобы вернуться, нажмите «Панель директора» в левом меню.', "To come back, click 'Director panel' in the left menu."),
      ],
      shots: [
        {
          src: img('quick'),
          caption: t("Boshqa bo'limlar", 'Другие отделы', 'Other departments'),
          pins: [
            pin(1, 92.2, 55.1, "Bu kartalar orqali bo'limga login va parol so'ralmasdan kirasiz", "Через эти карточки вход в отдел без логина и пароля", "These cards open a department without asking for login"),
            pin(2, 33.3, 66.0, "Omborxona: xomashyo kirimi, chiqimi, qoldiq va buyurtmalar", "Склад: приход, расход, остатки и заказы", "Warehouse: intake, issue, stock and orders"),
            pin(3, 59.0, 66.0, "Sifat nazorati: qabul aktlari, tekshiruvlar va laboratoriya", "ОТК: акты приёмки, проверки и лаборатория", "Quality control: intake acts, checks and lab"),
            pin(4, 84.2, 66.0, "Sex nazoratchisi: liniya, sanitariya va texnologiya nazorati", "Контролёр цеха: линии, санитария и технология", "Shop inspector: lines, sanitation and process control"),
            pin(5, 33.3, 75.6, "Ta'minot: xaridlar, buyurtmalar va ta'minotchilar", "Снабжение: закупки, заказы и поставщики", "Supply: purchases, orders and suppliers"),
            pin(6, 59.0, 75.6, "Sex hisoboti: kunlik kirim-chiqim va jurnallar", "Отчёт цеха: дневной приход-расход и журналы", "Shop report: daily in/out and journals"),
            pin(7, 84.2, 75.6, "Kadrlar: xodimlar, davomat va tibbiy ko'rik", "Кадры: сотрудники, посещаемость и медосмотр", "HR: staff, attendance and medical checks"),
            pin(8, 33.3, 85.1, "Oshxona: xodimlar oshxonasi va taomnoma", "Кухня: столовая сотрудников и меню", "Kitchen: staff canteen and menu"),
            pin(9, 59.0, 85.1, "Degustatsiya: brakeraj va SanPiN jurnallari", "Дегустация: бракераж и журналы СанПиН", "Degustation: brakerage and SanPiN journals"),
            pin(10, 84.2, 85.1, "Tizim: foydalanuvchi akkauntlari, audit va zaxira nusxa", "Система: учётные записи, аудит и резервная копия", "System: user accounts, audit and backup"),
          ],
        },
      ],
      tips: [],
    },
    {
      id: 'dir-pdf',
      href: '/director',
      title: t('Rasmiy xulosa (PDF)', 'Официальный отчёт (PDF)', 'Official summary (PDF)'),
      where: t("Direktor paneli → sarlavhadagi «Rasmiy Xulosa (PDF)»", 'Панель директора → «Официальный отчёт (PDF)» в заголовке', "Director panel → 'Official Summary (PDF)' in the header"),
      intro: t(
        "Tanlangan davr bo'yicha bosh direktor uchun bir varaqli audit hisoboti: xomashyo qabuli, ishlab chiqarish, yo'qotishlar, xodimlar va oshxona, HACCP nazorat nuqtalari hamda tizimning avtomatik xulosasi.",
        'Одностраничный аудит-отчёт для генерального директора за выбранный период: приёмка сырья, производство, потери, сотрудники и кухня, точки HACCP и автоматический вывод системы.',
        "A one-page audit report for the CEO for the selected period: raw intake, production, losses, staff and kitchen, HACCP control points and the system's automatic conclusion.",
      ),
      steps: [
        t("Avval panelda kerakli davrni tanlang.", 'Сначала выберите нужный период на панели.', 'First pick the period on the panel.'),
        t("«Rasmiy Xulosa (PDF)»ni bosing va hisobotni ko'rib chiqing.", 'Нажмите «Официальный отчёт (PDF)» и просмотрите отчёт.', "Click 'Official Summary (PDF)' and review the report."),
        t("«Chop etish / PDF saqlash»ni bosing; printer oynasida «PDF sifatida saqlash»ni tanlasangiz, fayl bo'ladi.", 'Нажмите «Печать / Сохранить PDF»; в окне печати выберите «Сохранить как PDF», чтобы получить файл.', "Click 'Print / Save PDF'; choose 'Save as PDF' in the print dialog to get a file."),
      ],
      shots: [
        {
          src: img('pdf'),
          caption: t('Bosh direktor uchun operatsion xulosa', 'Операционный отчёт для генерального директора', 'Operations summary for the CEO'),
          pins: [
            pin(1, 86.5, 4.6, "Chop etish oynasini ochadi: printerga yuboring yoki «PDF sifatida saqlash»ni tanlang", "Открывает окно печати: отправьте на принтер или выберите «Сохранить как PDF»", "Opens the print dialog: send to a printer or choose 'Save as PDF'"),
            pin(2, 69.2, 6.2, "Hujjat raqami va tuzilgan vaqti — chop etilgan nusxani shu bilan ajratasiz", "Номер и время составления — по ним различаются распечатки", "Document number and time; tells printed copies apart"),
            pin(3, 36.8, 25.1, "1. Xomashyo qabuli: jami, muvofiq, rad etilgan", '1. Приёмка: всего, принято, отклонено', '1. Intake: total, accepted, rejected'),
            pin(4, 62.5, 25.1, "2. Ishlab chiqarish: chiqish normasi, texnologik chiqindi", '2. Производство: выход, тех. отходы', '2. Production: yield, technological scrap'),
            pin(5, 36.8, 43.4, "3. Yo'qotish va chiqindi", '3. Потери и отходы', '3. Losses and scrap'),
            pin(6, 62.5, 43.4, "4. Xodimlar, oshxona va mijozlar bahosi", '4. Сотрудники, кухня и оценка клиентов', '4. Staff, kitchen and customer rating'),
            pin(7, 40.3, 64.1, "HACCP nazorat nuqtalari (o'lchov ulanmagan bo'lsa — shunday yoziladi)", 'Точки HACCP (если измерения не подключены — так и пишется)', 'HACCP control points (says so when no measurement is connected)'),
            pin(8, 39.6, 77.8, "Tizim raqamlardan o'zi yozgan qisqa xulosa va tavsiyalar", "Краткий вывод и рекомендации, которые система пишет по цифрам", "A short conclusion and advice the system writes from the figures"),
          ],
        },
      ],
      tips: [],
    },
    // ─────────────────────────── Director menu pages ───────────────────────────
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
        t("Kunlik Reja: Bugun / Hafta / Oy / Yil / Sana-oraliqni tanlang yoki pastdagi kalendardan kun, hafta yoki oyni bosing.", 'Дневной план: выберите Сегодня / Неделя / Месяц / Год / Дата-диапазон или нажмите день, неделю или месяц в календаре ниже.', 'Daily plan: pick Today / Week / Month / Year / Date-range, or click a day, week or month in the calendar below.'),
        t("Kartalarda jami reja, haqiqiy natija, bajarilish %, farq, qolgan reja va bajarilmagan mahsulotlar soni. Pastdagi jadvalda — har bir mahsulot.", 'На карточках: общий план, факт, % выполнения, разница, остаток плана и число невыполненных позиций. В таблице ниже — по каждому товару.', 'Cards show total plan, actual, % achieved, difference, remaining plan and items behind. The table below lists each product.'),
        t("Narxlar: mahsulotni tanlang va Oylik (haftalar) / Yillik (12 oy) / Yillar oralig'i ko'rinishini belgilang.", 'Цены: выберите товар и вид Месячный (недели) / Годовой (12 мес.) / Диапазон лет.', 'Prices: choose a product and the view Monthly (weeks) / Yearly (12 months) / Year range.'),
      ],
      shots: [
        {
          src: img('analytics'),
          caption: t('Kunlik reja — reja va haqiqiy natija', 'Дневной план — план и факт', 'Daily plan — plan vs actual'),
          pins: [
            pin(1, 25.6, 16.1, "Sex rejasi bilan haqiqiy ishlab chiqarishni solishtiradi", "Сравнивает план цеха с фактическим производством", "Compares the shop plan with actual production"),
            pin(2, 36.6, 16.1, "Xomashyo xarid narxi oyma-oy qanday o'zgarganini ko'rsatadi", "Показывает, как менялась закупочная цена сырья по месяцам", "Shows how the raw material purchase price changed by month"),
            pin(3, 34.2, 25.4, "Bugun, hafta, oy, yil yoki o'zingiz tanlagan sana oralig'i", "Сегодня, неделя, месяц, год или свой диапазон дат", "Today, week, month, year or your own date range"),
            pin(4, 85.8, 25.4, "Hafta, oy va yil rejimida qaysi yil va oy ko'rilishini tanlaydi", "Выбор года и месяца для режимов неделя, месяц и год", "Picks the year and month for week, month and year modes"),
            pin(5, 93.9, 25.4, "Ma'lumotni bazadan qayta yuklaydi — sex yangi reja yoki natija kiritgan bo'lsa", "Перезагружает данные из базы — если цех внёс новый план или итог", "Reloads the data, e.g. after the shop entered a new plan or result"),
            pin(6, 50.0, 45.4, "Kalendar: kun, hafta yoki oyni bosing", 'Календарь: нажмите день, неделю или месяц', 'Calendar: click a day, week or month'),
            pin(7, 27.6, 61.8, "Jami reja (sex kiritgan kunlik rejalar yig'indisi)", 'Общий план (сумма дневных планов цеха)', 'Total plan (sum of the shop daily plans)'),
            pin(8, 52.6, 61.8, "Bajarilish %: reja kiritilmagan bo'lsa «—»", '% выполнения: «—», если план не внесён', "% achieved: '—' when no plan was entered"),
            pin(9, 62.5, 86.7, "Grafik: reja va haqiqiy natija davr bo'laklari bo'yicha", 'График: план и факт по частям периода', 'Chart: plan and actual by period slice'),
          ],
        },
        {
          src: img('prices'),
          caption: t('Mahsulot narxlari dinamikasi', 'Динамика цен товара', 'Product price dynamics'),
          pins: [
            pin(1, 37.5, 25.4, "Mahsulot (qavsda — qabul aktlari soni)", 'Товар (в скобках — число актов приёмки)', 'Product (number of intake acts in brackets)'),
            pin(2, 75.5, 25.4, "Oylik / Yillik / Yillar oralig'i", 'Месячный / Годовой / Диапазон лет', 'Monthly / Yearly / Year range'),
            pin(3, 89.7, 25.4, "Qaysi yilning narxlari ko'rsatilishi", "За какой год показывать цены", "Which year of prices to show"),
            pin(4, 27.1, 36.7, "Vaznli o'rtacha narx; «Qamrov» — narxi ma'lum aktlar ulushi", 'Средневзвешенная цена; «Охват» — доля актов с ценой', 'Weighted average price; Coverage is the share of acts with a price'),
            pin(5, 84.2, 48.9, "Narxsiz aktlar soni (ular hisobga kirmaydi)", 'Число актов без цены (в расчёт не входят)', 'Acts without a price (left out of the figure)'),
            pin(6, 59.0, 68.9, "Oylar bo'yicha o'rtacha narx", 'Средняя цена по месяцам', 'Average price by month'),
          ],
        },
      ],
      tips: [
        t("Reja sex boshlig'i kiritgan kunlik rejalardan olinadi. «Jami reja 0 kg» bo'lsa, shu davrga reja kiritilmagan — bajarilish foizi hisoblanmaydi.", 'План берётся из дневных планов начальника цеха. Если «Общий план 0 кг», за период план не внесён — % выполнения не считается.', "The plan comes from the daily plans the shop manager enters. If 'Total plan 0 kg', no plan was entered for the period and % achieved is not calculated."),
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
