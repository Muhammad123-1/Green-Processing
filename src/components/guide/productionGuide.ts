// User guide, chapter 1: production. Screenshots live in public/guide/production (taken as the PRODUCTION user).
// Pin x/y are percentages of the screenshot (1440x900), so they stay on the button at any width.

import type { GuideChapter } from './guideTypes'

const img = (name: string) => `/guide/production/${name}.jpg`

export const PRODUCTION_GUIDE: GuideChapter = {
  id: 'production',
  title: { uz: 'Ishlab chiqarish', ru: 'Производство', en: 'Production' },
  flowTitle: { uz: 'Ish kuni tartibi', ru: 'Порядок рабочего дня', en: 'The working day, step by step' },
  intro: {
    uz: "Ishlab chiqarish bo'limi bir kunda quyidagi tartibda ishlaydi. Bosqichni bossangiz, uning batafsil tavsifiga o'tasiz.",
    ru: 'Производственный отдел за день работает в таком порядке. Нажмите на этап, чтобы перейти к его подробному описанию.',
    en: 'The production team works through the day in this order. Click a step to jump to its detailed description.',
  },
  flow: [
    { topic: 'daily-plan', text: { uz: "Mijoz zayavkasini (Excel) import qilib, kunlik rejani oching", ru: 'Импортируйте заявку клиента (Excel) и откройте дневной план', en: "Import the customer's order (Excel) to open the daily plan" } },
    { topic: 'daily-plan', text: { uz: "«Reja oynasi»da skladdan qancha xomashyo olinishini va ombor yetishini tekshiring", ru: 'В «Окне плана» проверьте, сколько сырья взять со склада и хватает ли остатка', en: 'In the plan window, check how much raw material to take and whether stock is enough' } },
    { topic: 'daily-plan', text: { uz: "Yetishmasa — «Ta'minotga yuborish» tugmasi bilan xabar bering", ru: 'Если не хватает — сообщите кнопкой «Отправить в снабжение»', en: "If something is short, notify Supply with the 'Send to Supply' button" } },
    { topic: 'production', text: { uz: "«Ishlab chiqarishni boshlash» bilan liniyaga topshiriq oching", ru: 'Откройте задание на линию кнопкой «Начать производство»', en: "Open a line task with 'Start production'" } },
    { topic: 'journals', text: { uz: "Jarayon davomida sex jurnallari va kunlik check-listni to'ldiring", ru: 'В течение смены заполняйте цеховые журналы и ежедневный чек-лист', en: 'During the shift, fill in the shop journals and the daily checklist' } },
    { topic: 'waste', text: { uz: "Brak va texnologik chiqindini dalolatnoma bilan kiriting", ru: 'Оформите брак и технологические отходы актом', en: 'Record defects and process waste with an act' } },
    { topic: 'production', text: { uz: "Topshiriqni haqiqiy chiqim bilan yakunlang", ru: 'Завершите задание с фактическим выпуском', en: 'Complete the task with the actual output' } },
    { topic: 'daily-plan', text: { uz: "Kun oxirida «Kunni yopish» — haqiqiy chiqim va skladdan olinganini kiriting", ru: 'В конце дня «Закрыть день» — внесите фактический выпуск и взятое со склада', en: "At the end of the day, 'Close day': enter actual output and raw taken" } },
    { topic: 'monitoring', text: { uz: "Natijalarni Monitoring sahifasida kun, hafta, oy bo'yicha ko'ring", ru: 'Смотрите итоги на странице Мониторинг по дням, неделям и месяцам', en: 'Review results on the Monitoring page by day, week or month' } },
  ],
  topics: [
    {
      id: 'daily-plan',
      href: '/daily-plan',
      title: { uz: 'Kunlik reja', ru: 'Дневной план', en: 'Daily plan' },
      where: { uz: 'Menyu → Ishlab chiqarish → Kunlik reja', ru: 'Меню → Производство → Дневной план', en: 'Menu → Production → Daily plan' },
      intro: {
        uz: "Kunlik reja mijoz zayavkasidan tuziladi: har bir mahsulot bo'yicha qancha tayyor mahsulot chiqishi kerak, buning uchun skladdan qancha xomashyo olish kerak va qancha otxod chiqadi. Tizim xomashyo miqdorini oxirgi ishlab chiqarish kunidagi haqiqiy chiqish foizidan hisoblaydi. Bir necha kun oldindan reja ochish mumkin.",
        ru: 'Дневной план строится по заявке клиента: сколько готовой продукции нужно выпустить по каждому товару, сколько сырья для этого взять со склада и сколько будет отходов. Количество сырья система считает по фактическому выходу последнего производственного дня. План можно открыть на несколько дней вперёд.',
        en: "The daily plan is built from the customer's order: how much finished product each item needs, how much raw material to take from stock for it, and how much waste to expect. The raw amount is calculated from the actual yield of the last production day. Plans can be opened several days ahead.",
      },
      steps: [
        { uz: "«Zayavkani import qilish» tugmasini bosing va zayavka Excel faylini (.xlsx) tanlang.", ru: 'Нажмите «Импорт заявки» и выберите Excel-файл заявки (.xlsx).', en: "Click 'Import order' and choose the order's Excel file (.xlsx)." },
        { uz: "Ochilgan oynada mahsulotlar va miqdorlarni tekshirib, tasdiqlang — reja jo'natish sanasiga ochiladi.", ru: 'В открывшемся окне проверьте товары и количества и подтвердите — план откроется на дату отгрузки.', en: 'Check the products and quantities in the window that opens and confirm; the plan opens for the shipping date.' },
        { uz: "Zavodning «Заявка на овощи» faylida har kun alohida varaqda: eng yangi varaq o'zi tanlanadi, kerak bo'lsa ro'yxatdan boshqasini tanlang. Oynada «qaysi restoranga qancha» jadvali va har mahsulotning foizi chiqadi: foiz shu mahsulot oxirgi ishlab chiqarilgan kundan (odatda kecha) olinadi, skladdan olish = reja ÷ foiz, otxod = skladdan olish − reja. Kunni yopganingizda ertangi foiz shu kunning natijasidan yangilanadi. Toshkent varag'idagi Urganch kulrang turadi — u regionlar bilan chiqadi va jamiga kirmaydi; Tojikiston buyurtmasi rejaga qo'shiladi. Shu kunga reja bo'lsa, «Rejaga qo'shish» (masalan, Regionlar + Toshkent) yoki «Almashtirish»ni tanlang.", ru: 'В файле «Заявка на овощи» каждый день на отдельном листе: самый новый выбирается сам, при необходимости выберите другой из списка. В окне видна таблица «какому ресторану сколько» и процент каждого продукта: он берётся с последнего дня производства (обычно вчера), со склада = план ÷ процент, отход = со склада − план. При закрытии дня процент на завтра обновляется по его итогу. Ургенч на листе Ташкента серый: он едет с регионами и не входит в итог; заказ Таджикистана добавляется в план. Если на этот день план уже есть, выберите «Добавить к плану» (например, Регионы + Ташкент) или «Заменить».', en: "In the factory's request workbook each day is its own sheet: the newest is picked, choose another from the list if needed. The window shows who gets how much and each product's %: it comes from the last day the product was made (usually yesterday); raw to take = plan ÷ %, waste = raw − plan. Closing the day updates tomorrow's % from its result. Urgench on the Tashkent sheet is greyed: it goes with the regions and is not in the total; the Tajikistan order is added to the plan. If the day already has a plan, choose 'Add to plan' (e.g. regions + Tashkent) or 'Replace'." },
        { uz: "«Reja oynasi»ni ochib, skladdan olinadigan xomashyo va ombor qoldig'ini ko'ring.", ru: 'Откройте «Окно плана» и проверьте сырьё к выдаче со склада и остатки склада.', en: 'Open the plan window to see the raw material to take and the stock on hand.' },
        { uz: "Xomashyo yetishmasa, «Ta'minotga yuborish»ni bosing.", ru: 'Если сырья не хватает, нажмите «Отправить в снабжение».', en: "If raw material is short, click 'Send to Supply'." },
        { uz: "Kun oxirida «Kunni yopish» orqali haqiqiy natijani kiriting.", ru: 'В конце дня внесите фактический результат через «Закрыть день».', en: "At the end of the day, enter the actual result with 'Close day'." },
      ],
      shots: [
        {
          src: img('daily-plan'),
          caption: { uz: 'Kunlik reja — asosiy oyna', ru: 'Дневной план — главное окно', en: 'Daily plan — main view' },
          pins: [
            { n: 1, x: 73, y: 19.6, text: { uz: 'Sana: boshqa kunning rejasini ochadi', ru: 'Дата: открывает план другого дня', en: "Date: opens another day's plan" } },
            { n: 2, x: 87.3, y: 19.6, text: { uz: "Zayavka Excel faylini (.xlsx) yuklab, undan yangi reja ochadi", ru: 'Загружает Excel-файл заявки (.xlsx) и открывает по нему новый план', en: 'Uploads the order Excel file (.xlsx) and opens a new plan from it' } },
            { n: 3, x: 33.6, y: 26.7, text: { uz: "Oldindan ochilgan rejalar: sanani bossangiz, o'sha kunning rejasi ochiladi", ru: 'Планы, открытые заранее: нажмите дату, чтобы открыть план этого дня', en: "Plans opened in advance: click a date to open that day's plan" } },
            { n: 4, x: 30.1, y: 40.9, text: { uz: "Rejadagi jami tayyor mahsulot, mahsulotlar soni va mijoz; bosilsa «Reja oynasi» ochiladi", ru: 'Всего готовой продукции по плану, число товаров и клиент; по нажатию открывается «Окно плана»', en: 'Total finished product planned, number of items and customer; click it to open the plan window' } },
            { n: 5, x: 49.3, y: 40, text: { uz: "Ochiq — kun hali yopilmagan (ostida jo'natish sanasi); Yopilgan — kim va qachon yopgani", ru: 'Открыт — день ещё не закрыт (ниже дата отгрузки); Закрыт — кто и когда закрыл', en: 'Open: the day is not closed yet (shipping date below); Closed: who closed it and when' } },
            { n: 6, x: 68.5, y: 40.9, text: { uz: "Omborda yetmaydigan xomashyo soni; bosilsa Ta'minotga yuborilgan so'rovlar va ularning holati ko'rinadi", ru: 'Число позиций сырья, которых не хватает; по нажатию — запросы, отправленные в снабжение, и их статус', en: 'Count of short raw materials; click it to see the requests sent to Supply and their status' } },
            { n: 7, x: 87.5, y: 40, text: { uz: "Ishlab chiqarishdagi brak: kun yopilganda kiritilgan raqamlardan hisoblanadi, ungacha «—»", ru: 'Брак на производстве: считается по данным закрытия дня, до этого «—»', en: 'Production scrap: calculated from the day-close figures, shown as — until then' } },
            { n: 8, x: 80.5, y: 54.2, text: { uz: "Zayavka tafsiloti va ombor qoldig'ini katta oynada ochadi", ru: 'Открывает детали заявки и остатки склада в большом окне', en: 'Opens the order details and stock on hand in a large window' } },
            { n: 9, x: 90.4, y: 54.2, text: { uz: "Haqiqiy chiqqan mahsulot va skladdan olingan xomashyoni kiritish oynasini ochadi", ru: 'Открывает окно ввода фактического выпуска и взятого со склада сырья', en: 'Opens the window to enter actual output and raw material taken' } },
            { n: 10, x: 56.5, y: 66.6, text: { uz: "%: oxirgi ishlab chiqarish kunidagi haqiqiy chiqish (qaysi kunligi ostida yozilgan)", ru: '%: фактический выход последнего производственного дня (дата указана ниже)', en: '%: actual yield of the last production day (its date is shown below)' } },
            { n: 11, x: 69.5, y: 67.4, text: { uz: "Skladdan olish = reja ÷ chiqish %; Otxod = skladdan olish − reja", ru: 'Взять со склада = план ÷ выход %; Отход = взять со склада − план', en: 'Take from stock = plan ÷ yield %; Waste = take from stock − plan' } },
          ],
        },
        {
          src: img('daily-plan-window'),
          caption: { uz: "«Reja oynasi»: zayavka va ombor qoldig'i", ru: '«Окно плана»: заявка и остатки склада', en: 'Plan window: the order and the stock on hand' },
          pins: [
            { n: 1, x: 50, y: 15, text: { uz: "Zayavka manbasi: mijoz, jo'natish sanasi va fayl nomi", ru: 'Источник заявки: клиент, дата отгрузки и имя файла', en: 'Order source: customer, shipping date and file name' } },
            { n: 2, x: 50, y: 72.8, text: { uz: "Omborda yetmaydigan xomashyolar ro'yxati", ru: 'Список сырья, которого не хватает на складе', en: 'Raw materials the warehouse is short of' } },
            { n: 3, x: 61.8, y: 80.3, text: { uz: "Necha kunga yetadi: barcha ochiq rejalarni hisobga olib", ru: 'На сколько дней хватит — с учётом всех открытых планов', en: 'Days of cover, counting all open plans' } },
            { n: 4, x: 72, y: 80.3, text: { uz: "Buyurtma kerak: yo'ldagi yukni ham hisobga olib, yana qancha xarid qilish lozim", ru: 'Нужно заказать: сколько ещё закупить с учётом груза в пути', en: 'Order needed: how much more to buy, counting deliveries on the way' } },
          ],
        },
        {
          src: img('daily-plan-lower'),
          caption: { uz: "Ombor qoldig'i va oy bo'yicha reja/haqiqiy", ru: 'Остатки склада и план/факт за месяц', en: 'Stock on hand and plan vs actual for the month' },
          pins: [
            { n: 1, x: 88.6, y: 31.6, text: { uz: "Yetishmovchilikni Ta'minotga yuboradi: u Ta'minotning «Buyurtmalar» sahifasida xarid qoralamasi bo'lib chiqadi", ru: 'Отправляет нехватку в снабжение: она появится черновиком закупки на странице «Заказы» снабжения', en: "Sends the shortage to Supply: it appears as a purchase draft on Supply's Orders page" } },
            { n: 2, x: 46.8, y: 39.4, text: { uz: "Yo'lda: Ta'minot buyurtma qilgan, lekin ombor hali qabul qilmagan xomashyo", ru: 'В пути: сырьё, заказанное снабжением, но ещё не принятое складом', en: 'On the way: raw material Supply has ordered but the warehouse has not received yet' } },
            { n: 3, x: 76.4, y: 44.6, text: { uz: "Qizil — necha kunga yetishi va qaysi kundan boshlab yetmasligi", ru: 'Красный — на сколько дней хватит и с какого дня не хватает', en: 'Red: how many days it covers and the day it runs out' } },
            { n: 4, x: 78.4, y: 56.3, text: { uz: "Yashil — barcha ochiq rejalarga yetadi", ru: 'Зелёный — хватает на все открытые планы', en: 'Green: enough for every open plan' } },
            { n: 5, x: 33, y: 84.9, text: { uz: "Oy bo'yicha reja va haqiqiy natija, holati bilan; qatorni bossangiz, o'sha kun ochiladi", ru: 'План и факт за месяц со статусом; нажмите строку, чтобы открыть этот день', en: 'Plan and actual for the month with status; click a row to open that day' } },
          ],
        },
        {
          src: img('daily-close'),
          caption: { uz: '«Kunni yopish» oynasi', ru: 'Окно «Закрыть день»', en: 'The Close day window' },
          pins: [
            { n: 1, x: 65.5, y: 22.9, text: { uz: "Reja, skladdan olish va kutilgan chiqish % — solishtirish uchun", ru: 'План, взятие со склада и ожидаемый выход % — для сравнения', en: 'Plan, raw to take and expected yield %, for comparison' } },
            { n: 2, x: 37.7, y: 29, text: { uz: 'Haqiqatda chiqqan tayyor mahsulot, kg', ru: 'Фактически выпущенная готовая продукция, кг', en: 'Finished product actually made, kg' } },
            { n: 3, x: 62.3, y: 29, text: { uz: 'Skladdan haqiqatda olingan xomashyo, kg', ru: 'Сырьё, фактически взятое со склада, кг', en: 'Raw material actually taken from stock, kg' } },
            { n: 4, x: 50, y: 93.5, text: { uz: "Umumiy izoh; rejadan farq bo'lsa sababi so'raladi", ru: 'Общий комментарий; при отклонении от плана запрашивается причина', en: 'General note; a reason is asked for when the result differs from the plan' } },
          ],
        },
      ],
      tips: [
        { uz: "Kun yopilgach, «Ko'p olindi» ustunida skladdan rejadan qancha ortiq olingani foizda ko'rinadi. Xato bo'lsa, rejani qayta ochish mumkin.", ru: 'После закрытия дня в столбце «Взято больше» видно, на сколько процентов взяли со склада сверх плана. При ошибке план можно открыть повторно.', en: "After the day is closed, the 'Over-taken' column shows how much more than planned was taken, in %. If something is wrong, the plan can be reopened." },
        { uz: "Ko'katlar uchun chiqish foizi hisoblanmaydi — ular uchun skladdan olish reja bilan teng.", ru: 'Для зелени выход не рассчитывается — для неё взятие со склада равно плану.', en: 'Greens have no yield; for them the amount taken equals the plan.' },
      ],
    },
    {
      id: 'production',
      href: '/production',
      title: { uz: 'Ishlab chiqarish jarayoni', ru: 'Процесс производства', en: 'Production orders' },
      where: { uz: 'Menyu → Ishlab chiqarish → «Ishlab chiqarish jarayoni» tabi', ru: 'Меню → Производство → вкладка «Выпуск продукции»', en: "Menu → Production → 'Production orders' tab" },
      intro: {
        uz: "Bu yerda liniyaga berilgan har bir topshiriq (buyurtma) va uning natijasi turadi: qancha tayyor mahsulot chiqdi, qancha xomashyo sarflandi va brak foizi. Xomashyo FIFO tartibida — avval kelgan partiyadan — hisobdan chiqariladi.",
        ru: 'Здесь хранится каждое задание на линию и его результат: сколько выпущено готовой продукции, сколько израсходовано сырья и процент брака. Сырьё списывается по FIFO — сначала из партии, пришедшей раньше.',
        en: 'Every task given to a line and its result live here: finished output, raw material used and the defect rate. Raw material is written off FIFO, from the earliest batch first.',
      },
      steps: [
        { uz: "«Ishlab chiqarishni boshlash»ni bosing.", ru: 'Нажмите «Начать производство».', en: "Click 'Start production'." },
        { uz: "Tayyor mahsulot, reja miqdori, liniyaga berilgan xomashyo, liniya va ishchi PIN kodini kiriting.", ru: 'Укажите готовый продукт, плановое количество, выданное на линию сырьё, линию и PIN работника.', en: 'Enter the finished product, planned quantity, raw material given to the line, the line and the worker PIN.' },
        { uz: "«Boshlash & Saqlash» — topshiriq «Jarayonda» holatida ochiladi va direktor paneliga darhol tushadi.", ru: '«Начать и сохранить» — задание откроется в статусе «В процессе» и сразу появится в панели директора.', en: "'Start & save': the task opens as In progress and shows up on the director panel at once." },
        { uz: "Ish tugagach, jadvaldagi ko'z belgisini bosing, haqiqiy chiqimni kiriting va yakunlang.", ru: 'По окончании нажмите значок глаза в таблице, введите фактический выпуск и завершите.', en: 'When done, click the eye icon in the table, enter the actual output and complete the task.' },
      ],
      shots: [
        {
          src: img('production'),
          caption: { uz: 'Ishlab chiqarish — asosiy oyna', ru: 'Производство — главное окно', en: 'Production — main view' },
          pins: [
            { n: 1, x: 70.9, y: 17, text: { uz: 'Yangi Retsept (BOM): mahsulot uchun xomashyo sarfi', ru: 'Новый рецепт (BOM): расход сырья на продукт', en: 'New recipe (BOM): raw material per product' } },
            { n: 2, x: 87.3, y: 17, text: { uz: 'Ishlab chiqarishni boshlash: liniyaga yangi topshiriq', ru: 'Начать производство: новое задание на линию', en: 'Start production: a new line task' } },
            { n: 3, x: 26, y: 29.3, text: { uz: "Tablar: jarayon, kunlik reja (plan) va brak/chiqindi", ru: 'Вкладки: выпуск, дневной план и брак/отходы', en: 'Tabs: orders, daily plan and defects/waste' } },
            { n: 4, x: 31.1, y: 38, text: { uz: "Davr: barchasi, bitta kun yoki oraliq muddat", ru: 'Период: всё, один день или диапазон', en: 'Period: all, a single day or a range' } },
            { n: 5, x: 86.1, y: 38, text: { uz: 'Tezkor davr: bugun, kecha, 7 kun, 30 kun, shu oy, shu yil', ru: 'Быстрый период: сегодня, вчера, 7 дней, 30 дней, месяц, год', en: 'Quick ranges: today, yesterday, 7 days, 30 days, this month, this year' } },
            { n: 6, x: 85.4, y: 53, text: { uz: "Brak va yo'qotishlar: tanlangan davr uchun % va tonna", ru: 'Брак и потери: % и тонны за выбранный период', en: 'Defects and losses: % and tonnes for the period' } },
            { n: 7, x: 36.8, y: 71.3, text: { uz: "Mahsulot kategoriyasi bo'yicha filtr", ru: 'Фильтр по категории продукта', en: 'Filter by product category' } },
            { n: 8, x: 47.2, y: 82, text: { uz: "Mahsulot yoki partiya bo'yicha qidirish", ru: 'Поиск по продукту или партии', en: 'Search by product or batch' } },
            { n: 9, x: 85.4, y: 82, text: { uz: "Holat filtri: barchasi, jarayonda, chiqarilgan", ru: 'Фильтр статуса: все, в процессе, выпущено', en: 'Status filter: all, in progress, completed' } },
            { n: 10, x: 94.6, y: 97.6, text: { uz: "Batafsil: kun tafsiloti va FIFO partiyalar", ru: 'Подробно: детали дня и партии FIFO', en: 'Details: the day and its FIFO batches' } },
          ],
        },
        {
          src: img('produce-modal'),
          caption: { uz: "«Ishlab chiqarishni boshlash» oynasi", ru: 'Окно «Начать производство»', en: 'The Start production window' },
          pins: [
            { n: 1, x: 50, y: 24.2, text: { uz: "Qaysi tayyor mahsulot ishlab chiqariladi (majburiy)", ru: "Какой готовый продукт производится (обязательно)", en: "Which finished product is made (required)" } },
            { n: 2, x: 41.7, y: 33.7, text: { uz: 'Rejalashtirilgan miqdor, kg (majburiy)', ru: 'Плановое количество, кг (обязательно)', en: 'Planned quantity, kg (required)' } },
            { n: 3, x: 50, y: 43.3, text: { uz: "Liniyaga berilgan xomashyo, kg. Retsept bo'lmasa, farq umumiy yo'qotish deb hisoblanadi", ru: 'Сырьё, выданное на линию, кг. Без рецепта разница считается общими потерями', en: 'Raw material given to the line, kg. Without a recipe the gap counts as general loss' } },
            { n: 4, x: 41.7, y: 56.1, text: { uz: "Liniya va sex mas'ul xodimi", ru: 'Линия и ответственный цеха', en: 'Line and shop supervisor' } },
            { n: 5, x: 50, y: 64.4, text: { uz: 'Ishchi PIN kodi yoki ID karta raqami (majburiy)', ru: 'PIN работника или номер ID-карты (обязательно)', en: 'Worker PIN or ID card number (required)' } },
            { n: 6, x: 62.5, y: 75, text: { uz: "Reagentlar (xlor, tuz) va jarayon harorati — «Qo'shish» bilan", ru: 'Реагенты (хлор, соль) и температура процесса — кнопкой «Добавить»', en: "Reagents (chlorine, salt) and process temperature, via 'Add'" } },
            { n: 7, x: 59.9, y: 90.1, text: { uz: "Topshiriqni ochadi: u «Jarayonda» holatida jadvalga va direktor paneliga darhol tushadi", ru: "Открывает задание: оно сразу появляется в таблице и на панели директора со статусом «В процессе»", en: "Opens the task: it appears at once in the table and on the director panel as 'In progress'" } },
          ],
        },
        {
          src: img('production-detail'),
          caption: { uz: "Kun tafsiloti (ko'z belgisi)", ru: 'Детали дня (значок глаза)', en: 'Day details (eye icon)' },
          pins: [
            { n: 1, x: 50, y: 22.8, text: { uz: "Umumiy chiqish, sarflangan xomashyo, chiqish normasi va brak", ru: 'Общий выпуск, израсходованное сырьё, норма выхода и брак', en: 'Total output, raw used, yield and defects' } },
            { n: 2, x: 40, y: 30.7, text: { uz: "Shu kuni chiqqan tayyor mahsulotlar", ru: 'Готовая продукция, выпущенная в этот день', en: 'Finished products made that day' } },
            { n: 3, x: 50, y: 61, text: { uz: "Qaysi partiyadan qancha xomashyo olingani (FIFO) va ta'minotchi", ru: 'Сколько сырья взято из какой партии (FIFO) и поставщик', en: 'How much raw came from which batch (FIFO) and the supplier' } },
          ],
        },
      ],
      tips: [
        { uz: "Reja miqdori haqiqiy natija sifatida saqlanmaydi: topshiriqni yakunlashda haqiqiy chiqimni albatta kiriting.", ru: 'Плановое количество не сохраняется как факт: при завершении задания обязательно введите фактический выпуск.', en: 'The planned quantity is never saved as actual: always enter the real output when completing a task.' },
      ],
    },
    {
      id: 'bom',
      href: '/production',
      title: { uz: 'Retsept (BOM)', ru: 'Рецепт (BOM)', en: 'Recipe (BOM)' },
      where: { uz: "Ishlab chiqarish → «Yangi Retsept (BOM)» tugmasi", ru: 'Производство → кнопка «Новый рецепт (BOM)»', en: "Production → 'New recipe (BOM)' button" },
      intro: {
        uz: "Retsept tayyor mahsulotning bir birligi uchun qaysi xomashyodan qancha sarflanishini belgilaydi. Retsept bo'lsa, tizim brakni tabiiy chiqindidan ajratib hisoblaydi; bo'lmasa, butun farq umumiy yo'qotish sifatida ko'rsatiladi.",
        ru: 'Рецепт задаёт, сколько какого сырья расходуется на единицу готового продукта. При наличии рецепта система отделяет брак от естественных отходов; без него вся разница показывается как общие потери.',
        en: 'A recipe states how much of each raw material one unit of finished product uses. With a recipe the system separates defects from natural waste; without one the whole gap shows as general loss.',
      },
      steps: [
        { uz: 'Tayyor mahsulotni tanlang va norma chiqishini kiriting.', ru: 'Выберите готовый продукт и введите норму выхода.', en: 'Choose the finished product and enter its standard output.' },
        { uz: "«Xomashyo qo'shish» bilan har bir xomashyo va uning miqdorini qo'shing.", ru: 'Кнопкой «Добавить сырьё» добавьте каждое сырьё и его количество.', en: "Add each raw material and its quantity with 'Add raw material'." },
        { uz: '«Saqlash»ni bosing.', ru: 'Нажмите «Сохранить».', en: "Click 'Save'." },
      ],
      shots: [
        {
          src: img('bom-modal'),
          caption: { uz: 'Yangi retsept yaratish', ru: 'Создание нового рецепта', en: 'Creating a new recipe' },
          pins: [
            { n: 1, x: 38.8, y: 48.4, text: { uz: "Retsept qaysi tayyor mahsulot uchun", ru: "Для какого готового продукта рецепт", en: "Which finished product the recipe is for" } },
            { n: 2, x: 61.2, y: 48.4, text: { uz: 'Norma chiqishi (retsept qancha mahsulotga)', ru: 'Норма выхода (на сколько продукта рецепт)', en: 'Standard output (how much product the recipe makes)' } },
            { n: 3, x: 65.2, y: 58.4, text: { uz: "Xomashyo qo'shish", ru: 'Добавить сырьё', en: 'Add raw material' } },
            { n: 4, x: 67.2, y: 69.3, text: { uz: "Retseptni saqlaydi — keyingi ishlab chiqarishda brak shu norma bo'yicha tabiiy chiqindidan ajratib hisoblanadi", ru: "Сохраняет рецепт — дальше брак отделяется от естественных отходов по этой норме", en: "Saves the recipe; production waste is then separated from natural scrap by this norm" } },
          ],
        },
      ],
      tips: [],
    },
    {
      id: 'plans',
      href: '/production',
      title: { uz: 'Tayyor mahsulot rejasi', ru: 'План выпуска готовой продукции', en: 'Finished-output plan' },
      where: { uz: "Ishlab chiqarish → «Kunlik Reja (Plan)» tabi", ru: 'Производство → вкладка «Дневной план»', en: "Production → 'Daily Production Plan' tab" },
      intro: {
        uz: "Bu tabda zayavkasiz, qo'lda tayyor mahsulot chiqish rejasini kiritasiz. Faqat tayyor mahsulot rejasi kiritiladi — xomashyo sarfi reja sifatida yozilmaydi. Kiritilgan rejalar oy bo'yicha pastdagi ro'yxatda turadi.",
        ru: 'На этой вкладке план выпуска готовой продукции вводится вручную, без заявки. Вводится только план готовой продукции — расход сырья планом не записывается. Введённые планы видны в списке за месяц ниже.',
        en: 'This tab is for entering a finished-output plan by hand, without an order. Only finished output is planned; raw consumption is not recorded as a plan. Saved plans are listed by month below.',
      },
      steps: [],
      shots: [
        {
          src: img('plans'),
          caption: { uz: 'Rejani qo\'lda kiritish', ru: 'Ручной ввод плана', en: 'Entering a plan by hand' },
          pins: [
            { n: 1, x: 28.1, y: 47.6, text: { uz: "Reja qaysi kun uchun", ru: "На какой день план", en: "Which day the plan is for" } },
            { n: 2, x: 51.2, y: 47.6, text: { uz: "Qaysi tayyor mahsulot rejalashtiriladi", ru: "Какой готовый продукт планируется", en: "Which finished product is planned" } },
            { n: 3, x: 71.7, y: 47.6, text: { uz: "Reja miqdori va o'lchov birligi; izohga smena yoki liniyani yozish mumkin", ru: 'Плановое количество и единица; в комментарии можно указать смену или линию', en: 'Planned quantity and unit; the note can name the shift or line' } },
            { n: 4, x: 91.8, y: 53.4, text: { uz: "Rejani saqlaydi: u pastdagi ro'yxatga va direktorning Analitika → Kunlik Reja sahifasiga tushadi", ru: "Сохраняет план: он попадает в список ниже и в Аналитику директора → Дневной план", en: "Saves the plan: it goes to the list below and to the director's Analytics → Daily plan" } },
            { n: 5, x: 33.3, y: 63, text: { uz: "Tanlangan oydagi rejalar ro'yxati", ru: 'Список планов за выбранный месяц', en: 'Plans for the selected month' } },
          ],
        },
      ],
      tips: [],
    },
    {
      id: 'waste',
      href: '/production',
      title: { uz: 'Brak va texnologik chiqindi', ru: 'Брак и технологические отходы', en: 'Defects and process waste' },
      where: { uz: "Ishlab chiqarish → «Brak va Texnologik Chiqindi» tabi", ru: 'Производство → вкладка «Брак и отходы»', en: "Production → 'Defects & Tech Waste' tab" },
      intro: {
        uz: "Olingan xomashyo bilan tayyor mahsulot orasidagi farq shu yerda dalolatnoma bilan rasmiylashtiriladi: qanchasi tasdiqlangan brak, qanchasi texnologik chiqindi (tozalash, kesish) va qanchasi qayta ishlatiladi. Izohlanmagan qoldiq avtomatik brak deb yozilmaydi — u «Tasdiqlanmagan farq» bo'lib qoladi.",
        ru: 'Разница между взятым сырьём и готовой продукцией оформляется здесь актом: сколько подтверждённого брака, сколько технологических отходов (очистка, нарезка) и сколько пойдёт в повторное использование. Необъяснённый остаток не записывается в брак автоматически — он остаётся «Неподтверждённой разницей».',
        en: "The gap between raw taken and finished output is recorded here as an act: how much is confirmed defect, how much process waste (peeling, cutting) and how much can be reused. An unexplained remainder is not written off as a defect automatically; it stays as 'Unconfirmed difference'.",
      },
      steps: [
        { uz: 'Sana, xomashyo mahsuloti va partiya raqamini tanlang.', ru: 'Выберите дату, сырьё и номер партии.', en: 'Choose the date, raw material and batch number.' },
        { uz: "Ishlab chiqarishga olingan va tayyor chiqqan miqdorni kiriting.", ru: 'Введите количество, взятое в производство, и выпущенное.', en: 'Enter the amount taken into production and the amount produced.' },
        { uz: "Farqni brak, texnologik chiqindi va qayta foydalaniladigan qismga ajrating, sababini yozing.", ru: 'Разделите разницу на брак, технологические отходы и повторно используемое, укажите причину.', en: 'Split the gap into defect, process waste and reusable parts, and give the reason.' },
        { uz: '«Dalolatnomani saqlash»ni bosing.', ru: 'Нажмите «Сохранить акт».', en: "Click 'Save act'." },
      ],
      shots: [
        {
          src: img('waste'),
          caption: { uz: 'Brak dalolatnomasi', ru: 'Акт брака', en: 'Defect act' },
          pins: [
            { n: 1, x: 49.3, y: 47.6, text: { uz: 'Xomashyo mahsuloti va partiya raqami', ru: 'Сырьё и номер партии', en: 'Raw material and batch number' } },
            { n: 2, x: 30, y: 55, text: { uz: "Shu partiyadan liniyaga berilgan xomashyo, kg", ru: "Сколько сырья этой партии отдано на линию, кг", en: "Raw material from this batch given to the line, kg" } },
            { n: 3, x: 49.3, y: 55, text: { uz: "Undan chiqqan tayyor mahsulot, kg", ru: "Сколько готовой продукции из него вышло, кг", en: "Finished goods made from it, kg" } },
            { n: 4, x: 68.5, y: 55, text: { uz: "Yaroqsiz deb tasdiqlangan qism, kg", ru: "Часть, подтверждённая как брак, кг", en: "Part confirmed as waste, kg" } },
            { n: 5, x: 87.6, y: 55, text: { uz: "Tozalash va kesishdagi tabiiy chiqindi, kg", ru: "Естественные отходы при очистке и нарезке, кг", en: "Natural scrap from cleaning and cutting, kg" } },
            { n: 6, x: 58.9, y: 70.7, text: { uz: "Avtomatik hisob: jami farq, chiqish %, brak %, chiqindi % va tasdiqlanmagan farq", ru: 'Автоматический расчёт: общая разница, выход %, брак %, отходы % и неподтверждённая разница', en: 'Automatic totals: overall gap, yield %, defect %, waste % and unconfirmed difference' } },
            { n: 7, x: 90.1, y: 77.9, text: { uz: "Aktni saqlaydi — u direktor panelidagi brak tahlilida akt raqami bilan chiqadi", ru: "Сохраняет акт — он появляется в анализе брака на панели директора с номером", en: "Saves the act; it shows in the director panel's waste analysis with its number" } },
          ],
        },
      ],
      tips: [
        { uz: "Saqlangan dalolatnoma direktor panelidagi brak tahlilida akt raqami bilan ko'rinadi.", ru: 'Сохранённый акт виден в анализе брака на панели директора с номером акта.', en: "A saved act shows in the director panel's defect analysis under its act number." },
      ],
    },
    {
      id: 'journals',
      href: '/production/journals',
      title: { uz: 'Sex nazorati jurnallari', ru: 'Журналы контроля цеха', en: 'Shop control journals' },
      where: { uz: 'Menyu → Ishlab chiqarish → Sex Nazorati Jurnallari', ru: 'Меню → Производство → Журналы контроля цеха', en: 'Menu → Production → Shop control journals' },
      intro: {
        uz: "FSSC 22000 bo'yicha sex jurnallari: qadoqlash va og'irlik, dezinfeksiya eritmasi va yuvish (KKT-1), saralash/kalibrovka/kesim, degustatsiya, sex va mahsulot harorati, xomashyo birlamchi qabuli. Har bir jurnal alohida tabda turadi, tab yonidagi raqam — yozuvlar soni.",
        ru: 'Цеховые журналы по FSSC 22000: упаковка и вес, дезраствор и промывка (ККТ-1), сортировка/калибровка/срез, дегустация, температура цеха и продукции, первичная приёмка сырья. Каждый журнал на своей вкладке, число рядом — количество записей.',
        en: 'FSSC 22000 shop journals: packing and weight, disinfectant and washing (CCP-1), sorting/calibration/cutting, tasting, shop and product temperature, and raw intake. Each journal has its own tab; the number beside it is the record count.',
      },
      steps: [
        { uz: 'Kerakli jurnal tabini tanlang.', ru: 'Выберите вкладку нужного журнала.', en: "Pick the journal's tab." },
        { uz: "«Qo'shish»ni bosing va formani to'ldiring (tezkor tanlash tugmalari mahsulot nomini o'zi yozadi).", ru: 'Нажмите «Добавить» и заполните форму (кнопки быстрого выбора сами подставят название продукта).', en: "Click 'Add' and fill in the form (quick-pick buttons fill in the product name)." },
        { uz: '«Saqlash»ni bosing. Yozuvni keyin qalam belgisi bilan tahrirlash mumkin.', ru: 'Нажмите «Сохранить». Позже запись можно изменить значком карандаша.', en: "Click 'Save'. You can edit the record later with the pencil icon." },
      ],
      shots: [
        {
          src: img('journals'),
          caption: { uz: "Jurnallar ro'yxati", ru: 'Список журналов', en: 'Journal list' },
          pins: [
            { n: 1, x: 83.3, y: 14.6, text: { uz: "Xodimlar uchun qo'llanma: jurnal qoidalari", ru: 'Руководство для сотрудников: правила журнала', en: 'Staff guide: journal rules' } },
            { n: 2, x: 94.2, y: 14.6, text: { uz: 'Excel: jurnalni yuklab olish', ru: 'Excel: выгрузить журнал', en: 'Excel: download the journal' } },
            { n: 3, x: 43, y: 24.7, text: { uz: "Jurnal tablari va yozuvlar soni", ru: 'Вкладки журналов и число записей', en: 'Journal tabs and record counts' } },
            { n: 4, x: 25.7, y: 32.8, text: { uz: "Sana bo'yicha filtr", ru: 'Фильтр по дате', en: 'Filter by date' } },
            { n: 5, x: 61, y: 32.8, text: { uz: "Jurnal yozuvlari ichidan qidiradi", ru: "Поиск по записям журнала", en: "Searches the journal records" } },
            { n: 6, x: 94.2, y: 32.8, text: { uz: "Qo'shish: yangi yozuv", ru: 'Добавить: новая запись', en: 'Add: a new record' } },
            { n: 7, x: 72.8, y: 48.2, text: { uz: 'Tekshiruvlar: germetiklik, metall detektor, etiketka', ru: 'Проверки: герметичность, металлодетектор, этикетка', en: 'Checks: seal, metal detector, label' } },
            { n: 8, x: 96.3, y: 48.1, text: { uz: "Yozuvni ochib tuzatish (qalam belgisi)", ru: "Открыть запись и исправить (значок карандаша)", en: "Open the record to correct it (pencil icon)" } },
          ],
        },
        {
          src: img('journals-add'),
          caption: { uz: "Yangi yozuv: qadoqlash va og'irlik nazorati", ru: 'Новая запись: контроль упаковки и веса', en: 'New record: packing and weight control' },
          pins: [
            { n: 1, x: 48.6, y: 34, text: { uz: "Tezkor tanlash: mahsulot nomini bir bosishda yozadi", ru: 'Быстрый выбор: название продукта в один клик', en: 'Quick pick: the product name in one click' } },
            { n: 2, x: 58.2, y: 51.9, text: { uz: "Nominal va haqiqiy vazn (g); og'ish avtomatik hisoblanadi", ru: 'Номинальный и фактический вес (г); отклонение считается автоматически', en: 'Nominal and actual weight (g); the deviation is calculated' } },
            { n: 3, x: 50, y: 58.4, text: { uz: 'Germetiklik, metall detektor, etiketka belgilari', ru: 'Отметки: герметичность, металлодетектор, этикетка', en: 'Seal, metal detector and label ticks' } },
            { n: 4, x: 50, y: 84.1, text: { uz: "Ma'lumotda xato bo'lsa, saqlash bloklanadi — avval xatoni to'g'irlang", ru: 'При ошибке в данных сохранение блокируется — сначала исправьте ошибку', en: 'Saving is blocked while the data has an error; fix it first' } },
            { n: 5, x: 63, y: 89.8, text: { uz: "Yozuvni jurnalga qo'shadi — u ro'yxatda va Excel yuklamada chiqadi", ru: "Добавляет запись в журнал — она появится в списке и в выгрузке Excel", en: "Adds the record to the journal; it appears in the list and the Excel download" } },
          ],
        },
      ],
      tips: [],
    },
    {
      id: 'checklist',
      href: '/production/daily-checklist',
      title: { uz: 'Yagona kunlik check-list', ru: 'Единый ежедневный чек-лист', en: 'Daily checklist' },
      where: { uz: 'Menyu → Ishlab chiqarish → Yagona Kunlik Check-list', ru: 'Меню → Производство → Единый ежедневный чек-лист', en: 'Menu → Production → Daily checklist' },
      intro: {
        uz: "Sifat nazoratchisining smena bo'yicha check-listi (FSSC 22000 v6 / ISO 22000). Uch bo'limdan iborat: qadoqlash standartlari, texnologik nazorat va CCP, smena yakuni va imzolar. Har bir qator holati «Mos (OK)» yoki muammo sifatida belgilanadi.",
        ru: 'Сменный чек-лист контролёра качества (FSSC 22000 v6 / ISO 22000). Три раздела: стандарты упаковки, технологический контроль и ККТ, итоги смены и подписи. Каждая строка отмечается «Соответствует (OK)» или как проблема.',
        en: "The quality inspector's per-shift checklist (FSSC 22000 v6 / ISO 22000). Three sections: packing standards, process control and CCP, end of shift and signatures. Each row is marked OK or as a problem.",
      },
      steps: [
        { uz: "Sana, smena, nazoratchi, liniya, smena boshlig'i va partiya raqamini kiriting.", ru: 'Укажите дату, смену, контролёра, линию, мастера смены и номер партии.', en: 'Enter the date, shift, inspector, line, shift master and batch number.' },
        { uz: "Bo'limlar bo'yicha har bir qatorning holatini belgilang; jami brak va tayyor mahsulotni yozing.", ru: 'Отметьте статус каждой строки по разделам; укажите общий брак и готовую продукцию.', en: 'Mark each row in every section; enter total defects and finished output.' },
        { uz: "«Saqlash (Arxivga)»ni bosing — check-list arxivga tushadi.", ru: 'Нажмите «Сохранить (в архив)» — чек-лист попадёт в архив.', en: "Click 'Save (to archive)': the checklist goes into the archive." },
      ],
      shots: [
        {
          src: img('checklist'),
          caption: { uz: 'Kunlik check-list', ru: 'Ежедневный чек-лист', en: 'Daily checklist' },
          pins: [
            { n: 1, x: 62.2, y: 14.4, text: { uz: "Qo'llanma: check-list qoidalari", ru: 'Руководство: правила чек-листа', en: 'Guide: checklist rules' } },
            { n: 2, x: 76.7, y: 14.4, text: { uz: "Check-list jurnali va arxiv (saqlanganlar soni)", ru: 'Журнал чек-листов и архив (число сохранённых)', en: 'Checklist journal and archive (saved count)' } },
            { n: 3, x: 64, y: 19.8, text: { uz: "Check-listni yakunlab arxivga yozadi; jurnaldagi saqlanganlar soni bittaga oshadi", ru: "Завершает чек-лист и пишет в архив; счётчик сохранённых растёт на один", en: "Finishes the checklist and files it in the archive; the saved count goes up by one" } },
            { n: 4, x: 50, y: 36.7, text: { uz: "Smena ma'lumotlari: sana, smena, nazoratchi, liniya, partiya, brak, tayyor mahsulot", ru: 'Данные смены: дата, смена, контролёр, линия, партия, брак, готовая продукция', en: 'Shift details: date, shift, inspector, line, batch, defects, finished output' } },
            { n: 5, x: 51.4, y: 52.6, text: { uz: "Bo'limlar: barchasi, qadoqlash, texnologik nazorat & CCP, smena yakuni", ru: 'Разделы: все, упаковка, техконтроль и ККТ, итоги смены', en: 'Sections: all, packing, process control & CCP, end of shift' } },
            { n: 6, x: 93.8, y: 70.3, text: { uz: 'Qator holati: bosib o\'zgartiriladi', ru: 'Статус строки: меняется нажатием', en: 'Row status: click to change' } },
          ],
        },
      ],
      tips: [],
    },
    {
      id: 'quality-acts',
      href: '/quality-acts',
      title: { uz: 'Rad etish va shartli qabul aktlari: imzo', ru: 'Акты забраковки и условной приёмки: подпись', en: 'Rejection and conditional acts: signing' },
      where: { uz: 'Menyu → Aktlar (/quality-acts)', ru: 'Меню → Акты (/quality-acts)', en: 'Menu → Acts (/quality-acts)' },
      intro: {
        uz: "Sifat nazorati partiyani rad etsa yoki shartli qabul qilsa, akt tuziladi. Uni sifat nazorati, sklad va ishlab chiqarish imzolaydi, so'ng direktor tasdiqlaydi; tasdiqlangan aktni hech kim o'zgartira olmaydi. Imzo qo'yilmaguncha bildirishnoma o'chmaydi va qayta-qayta eslatadi.",
        ru: 'Когда контроль качества бракует партию или принимает её условно, составляется акт. Его подписывают контроль качества, склад и производство, затем утверждает директор; утверждённый акт никто не изменит. Пока подписи нет, уведомление не убирается и напоминает снова.',
        en: "When quality control rejects a batch or accepts it conditionally, an act is made. Quality control, the warehouse and production sign it; then the director approves it, and nobody can change it after that. Until you sign, the notification cannot be dismissed and keeps reminding you.",
      },
      steps: [
        { uz: "Bir marta: Sozlamalar → «Mening imzoyim» → oq qog'ozdagi imzongiz suratini yuklang (fon o'zi olib tashlanadi).", ru: 'Один раз: Настройки → «Моя подпись» → загрузите фото подписи на белой бумаге (фон убирается сам).', en: "Once: Settings → 'My signature' → upload a photo of your signature on white paper (the background is removed)." },
        { uz: "Aktlar sahifasida imzongiz yuqorida turadi: uni jadvaldagi o'z ustuningizdagi katakka torting (telefonda katakni bosing).", ru: 'На странице актов ваша подпись вверху: перетащите её в ячейку своего столбца (на телефоне нажмите на ячейку).', en: 'On the acts page your signature is at the top: drag it onto the cell in your column (on a phone, tap the cell).' },
        { uz: "«Tasdiqlash»ni bosing — imzo faqat shunda saqlanadi. Bir nechta aktga qo'ygan bo'lsangiz, «Hammasini tasdiqlash».", ru: 'Нажмите «Подтвердить» — подпись сохраняется только тогда. Если поставили на несколько актов — «Подтвердить все».', en: "Press 'Confirm'; only then is the signature saved. Several acts: 'Confirm all'." },
      ],
      shots: [],
      tips: [
        { uz: "Qatordagi kamera tugmasi partiya yoki akt rasmini oladi (telefonda kamera ochiladi) — rasmni hamma ko'radi.", ru: 'Кнопка камеры в строке снимает партию или акт (на телефоне открывается камера) — фото видят все.', en: "The camera button in a row photographs the batch or the act (opens the camera on a phone); everybody sees the photos." },
        { uz: "Qatorni bossangiz akt to'liq shaklda ochiladi (chop etish ham shu yerda). Uchala imzodan keyin matn o'zgarmaydi, direktor tasdig'idan keyin hech narsa o'zgarmaydi.", ru: 'Нажмите на строку — акт откроется по полной форме (там же печать). После трёх подписей текст не меняется, после утверждения директором — ничего.', en: 'Click a row to open the full act (print is there too). After three signatures the text is fixed; after the director approves, nothing changes.' },
      ],
    },
    {
      id: 'monitoring',
      href: '/monitoring',
      title: { uz: 'Ishlab chiqarish monitoringi', ru: 'Мониторинг производства', en: 'Production monitoring' },
      where: { uz: "Menyu → Ishlab chiqarish → Ishlab chiqarish (diagramma belgisi)", ru: 'Меню → Производство → Производство (значок диаграммы)', en: 'Menu → Production → Production (chart icon)' },
      intro: {
        uz: "Sexdan chiqqan tayyor mahsulot va xomashyo kirimi kun, hafta, oy yoki yil bo'yicha. Jadvalda har bir mahsulotning og'irligi va umumiy ulushi ko'rinadi; natijani Excelga yuklab olish mumkin.",
        ru: 'Выпуск готовой продукции из цеха и приход сырья по дням, неделям, месяцам или годам. В таблице видны вес и доля каждого продукта; результат можно выгрузить в Excel.',
        en: 'Finished output from the shop and raw intake by day, week, month or year. The table shows each product’s weight and share; results can be exported to Excel.',
      },
      steps: [],
      shots: [
        {
          src: img('monitoring'),
          caption: { uz: 'Monitoring', ru: 'Мониторинг', en: 'Monitoring' },
          pins: [
            { n: 1, x: 92, y: 15.6, text: { uz: "Jadvalni tanlangan davr bo'yicha Excel faylga yuklaydi", ru: "Выгружает таблицу за выбранный период в Excel", en: "Downloads the table for the chosen period to Excel" } },
            { n: 2, x: 33.3, y: 28.2, text: { uz: 'Davr: kunlik, haftalik, oylik, yillik', ru: 'Период: день, неделя, месяц, год', en: 'Period: daily, weekly, monthly, yearly' } },
            { n: 3, x: 75, y: 28.3, text: { uz: 'Sana yoki davrni tanlash', ru: 'Выбор даты или периода', en: 'Pick the date or period' } },
            { n: 4, x: 89.4, y: 28.2, text: { uz: "Jadvalda bitta mahsulotni topadi", ru: "Находит товар в таблице", en: "Finds one product in the table" } },
            { n: 5, x: 43, y: 42, text: { uz: "Tayyor mahsulot, xomashyo kirimi va faol ish kunlari", ru: 'Готовая продукция, приход сырья и рабочие дни', en: 'Finished output, raw intake and active working days' } },
            { n: 6, x: 40, y: 55.4, text: { uz: "Mahsulotlar bo'yicha chiqish va ulush %", ru: 'Выпуск по продуктам и доля %', en: 'Output and share % by product' } },
          ],
        },
      ],
      tips: [],
    },
  ],
}
