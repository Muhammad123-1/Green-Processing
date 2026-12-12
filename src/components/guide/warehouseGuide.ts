// User guide, chapter 2: warehouse. Screenshots live in public/guide/warehouse (taken as the WAREHOUSE user).
// Pin x/y are percentages of the screenshot (1440x900).

import type { GuideChapter } from './guideTypes'

const img = (name: string) => `/guide/warehouse/${name}.jpg`

export const WAREHOUSE_GUIDE: GuideChapter = {
  id: 'warehouse',
  title: { uz: 'Omborxona', ru: 'Склад', en: 'Warehouse' },
  flowTitle: { uz: 'Omborchining ish kuni', ru: 'Рабочий день кладовщика', en: "The storekeeper's working day" },
  intro: {
    uz: "Omborchi bir kunda quyidagi tartibda ishlaydi. Bosqichni bossangiz, uning batafsil tavsifiga o'tasiz.",
    ru: 'Кладовщик за день работает в таком порядке. Нажмите на этап, чтобы перейти к его подробному описанию.',
    en: 'The storekeeper works through the day in this order. Click a step to jump to its detailed description.',
  },
  flow: [
    { topic: 'wh-home', text: { uz: "Ertalab «Omborxona» sahifasida qoldiq va kritik xomashyolarni ko'ring", ru: 'Утром на странице «Склад» проверьте остатки и критичное сырьё', en: 'In the morning, check stock and critical items on the Warehouse page' } },
    { topic: 'wh-receiving', text: { uz: "Ta'minot buyurtmasi bilan kelgan yukni «Qabul va nakladnoy»da qabul qiling", ru: 'Груз по заказу снабжения примите в «Приёмка и накладные»', en: 'Receive deliveries ordered by Supply under Receiving & invoices' } },
    { topic: 'wh-inbound', text: { uz: "Boshqa kelgan xomashyoni «Xomashyo kirimi»ga qator qilib yozing", ru: 'Остальное поступившее сырьё внесите строкой в «Приход сырья»', en: 'Record any other incoming raw material as a row in Raw intake' } },
    { topic: 'wh-products', text: { uz: "Katalogda yo'q yangi xomashyo kelsa — avval mahsulot qo'shing", ru: 'Если пришло новое сырьё, которого нет в каталоге, — сначала добавьте товар', en: 'If a new item arrives that is not in the catalog, add the product first' } },
    { topic: 'wh-plan', text: { uz: "Kunlik reja bo'yicha sexga mahsulot bering va «Berildi»ni bosing", ru: "Выдайте в цех продукты по плану и нажмите «Выдано»", en: "Give the planned products to the shop and press Given" } },
    { topic: 'wh-outbound', text: { uz: "Rejadan tashqari berilgan xomashyoni «Xomashyo chiqimi»ga yozing", ru: 'Выданное сверх плана сырьё вносите в «Расход сырья»', en: 'Record raw material given outside the plan in Raw issue' } },
    { topic: 'wh-outbound', text: { uz: "Xodimlar oshxonasiga berilganini oshxona tabiga yozing", ru: 'Выданное в столовую сотрудников вносите на вкладку столовой', en: "Record what goes to the staff kitchen on the kitchen tab" } },
    { topic: 'wh-gp', text: { uz: "Sexdan chiqqan tayyor mahsulotni «Tayyor mahsulot (GP)»ga yozing", ru: 'Выпущенную цехом готовую продукцию вносите в «Готовая продукция (ГП)»', en: 'Record finished goods from the shop under Finished goods (GP)' } },
    { topic: 'wh-orders', text: { uz: "Kamaygan xomashyoga Ta'minotga buyurtma (talabnoma) yuboring", ru: 'На заканчивающееся сырьё отправьте заявку в снабжение', en: 'Send Supply a request for items running low' } },
    { topic: 'wh-settings', text: { uz: "Bir marta: Ombor sozlamalarida F.I.Sh va imzoni kiriting — jurnallarga o'zi qo'yiladi", ru: 'Один раз: укажите ФИО и подпись в настройках склада — они подставляются в журналы', en: 'Once: set your name and signature in Warehouse settings; they are stamped on the journals' } },
  ],
  topics: [
    {
      id: 'wh-home',
      href: '/warehouse',
      title: { uz: "Omborxona: qoldiqlar", ru: "Склад: остатки", en: "Warehouse: stock" },
      where: { uz: "Menyu → Omborxona → Omborxona", ru: "Меню → Склад → Склад", en: "Menu → Warehouse → Warehouse" },
      intro: { uz: "Ombordagi har bir mahsulotning hozirgi qoldig'i, minimal me'yori va holati: Yetarli, Kamaygan yoki Kritik.", ru: "Текущий остаток каждого продукта, минимальная норма и статус: В норме, Мало или Критично.", en: "Current stock of every product, its minimum level and status: Sufficient, Low or Critical." },
      steps: [
        { uz: "Mahsulotni nomi bo'yicha qidiring.", ru: "Найдите продукт по названию.", en: "Find a product by name." },
        { uz: "Minimal me'yorni qalamcha belgisini bosib belgilang.", ru: "Минимальную норму задайте, нажав на карандаш.", en: "Set the minimum level with the pencil." },
        { uz: "Kamaygan mahsulotda «Buyurtma»ni bosing: miqdor va sanani yozib, Ta'minotga yuboring.", ru: "У заканчивающегося продукта нажмите «Заказать»: укажите количество и дату и отправьте в снабжение.", en: "For a low product press Order: enter the amount and date and send it to Supply." },
      ],
      shots: [],
      tips: [],
    },
    {
      id: 'wh-products',
      href: '/products',
      title: { uz: "Mahsulotlar", ru: "Продукты", en: "Products" },
      where: { uz: "Menyu → Omborxona → Mahsulotlar", ru: "Меню → Склад → Товары", en: "Menu → Warehouse → Products" },
      intro: { uz: "Mahsulot nomi, birligi va harorat me'yori. Bu ma'lumotlar faqat qo'shayotganda kiritiladi: keyin faqat administrator o'zgartiradi yoki o'chiradi.", ru: "Название продукта, единица и норма температуры. Данные вводятся только при добавлении: потом изменить или удалить может только администратор.", en: "Product name, unit and temperature norm. They are entered only when adding; afterwards only the administrator can change or delete them." },
      steps: [
        { uz: "«Mahsulot qo'shish»ni bosing. Avval qidirib, bu mahsulot yo'qligini tekshiring.", ru: "Нажмите «Добавить продукт». Сначала проверьте поиском, что его ещё нет.", en: "Press Add a product. First search to make sure it is not there yet." },
        { uz: "Nomini uch tilda, birligi va haroratini yozing.", ru: "Введите название на трёх языках, единицу и температуру.", en: "Enter the name in three languages, the unit and the temperature." },
        { uz: "Tekshirib saqlang.", ru: "Проверьте и сохраните.", en: "Check and save." },
      ],
      shots: [
        {
          src: img('inbound-newproduct'),
          caption: { uz: "Tezkor usul: kirim jadvalidan «Yangi mahsulot»", ru: 'Быстрый способ: «Новый товар» из таблицы прихода', en: "Quick way: 'New product' from the intake table" },
          pins: [
            { n: 1, x: 50, y: 47.8, text: { uz: "Yangi mahsulot nomi — ro'yxatda yo'qligini avval qidirib tekshiring", ru: "Название нового товара — сначала проверьте поиском, что его нет", en: "Name of the new product; first check with search that it is not there" } },
            { n: 2, x: 42.8, y: 55.4, text: { uz: "O'lchov birligi", ru: 'Единица измерения', en: 'Unit' } },
            { n: 3, x: 57.1, y: 55.4, text: { uz: 'Kategoriya: xomashyo, qadoqlash va h.k.', ru: 'Категория: сырьё, упаковка и т.д.', en: 'Category: raw, packing, etc.' } },
            { n: 4, x: 57.6, y: 62.2, text: { uz: "Saqlash va partiya berish: mahsulot katalogga tushadi va kirim qatoriga o'zi qo'yiladi", ru: 'Сохранить и присвоить партию: товар попадает в каталог и сам подставляется в строку прихода', en: 'Save & assign batch: the product joins the catalog and fills the intake row' } },
          ],
        },
      ],
      tips: [],
    },
    {
      id: 'wh-inbound',
      href: '/inbound',
      title: { uz: 'Xomashyo kirimi', ru: 'Приход сырья', en: 'Raw material intake' },
      where: { uz: 'Menyu → Omborxona → Xomashyo Kirimi', ru: 'Меню → Склад → Приход сырья', en: 'Menu → Warehouse → Raw intake' },
      intro: {
        uz: "Kelgan har bir yuk — jadvalda bitta qator: sana, nomenklatura, miqdor (kg), yetkazib beruvchi va partiya. Partiya raqami avtomatik beriladi: shu oyda shu mahsulotning keyingi tartib raqami (#1, #2, #3…). Mas'ul imzosi «Ombor sozlamalari»dan o'zi qo'yiladi.",
        ru: 'Каждый поступивший груз — одна строка таблицы: дата, номенклатура, количество (кг), поставщик и партия. Номер партии присваивается автоматически: следующий порядковый номер этого товара в текущем месяце (#1, #2, #3…). Подпись ответственного подставляется из «Настроек склада».',
        en: 'Each delivery is one row: date, item, quantity (kg), supplier and batch. The batch number is assigned automatically: the next sequence number for that item this month (#1, #2, #3…). The responsible signature comes from Warehouse settings.',
      },
      steps: [
        { uz: "Bugungi kun uchun bo'sh qator doim tepada turadi («BUGUN»). Boshqa sana uchun avval sanani tanlab, «+ Qo'shish»ni bosing.", ru: 'Пустая строка на сегодня всегда вверху («СЕГОДНЯ»). Для другой даты сначала выберите дату и нажмите «+ Добавить».', en: "An empty row for today is always at the top (TODAY). For another date, pick it first and click '+ Add'." },
        { uz: "Nomenklatura katagini bosing va ro'yxatdan mahsulotni tanlang — partiya raqami o'zi chiqadi.", ru: 'Нажмите ячейку номенклатуры и выберите товар из списка — номер партии подставится сам.', en: 'Click the item cell and pick the product; the batch number fills in by itself.' },
        { uz: "Miqdorni kg da va yetkazib beruvchini yozing.", ru: 'Введите количество в кг и поставщика.', en: 'Enter the quantity in kg and the supplier.' },
        { uz: "To'ldirilgan qator 2–3 soniyada o'zi saqlanadi («Avtomatik saqlandi»). Xohlasangiz «Saqlash»ni bosing.", ru: 'Заполненная строка сохраняется сама через 2–3 секунды («Автосохранено»). Можно нажать и «Сохранить».', en: "A filled row saves itself after 2–3 seconds ('Auto-saved'). You can also click 'Save'." },
      ],
      shots: [
        {
          src: img('inbound'),
          caption: { uz: 'Xomashyo kirimi jadvali', ru: 'Таблица прихода сырья', en: 'Raw intake table' },
          pins: [
            { n: 1, x: 46.5, y: 16.2, text: { uz: "Jadvalda qaysi oyning kunlari ko'rsatilishini tanlaydi", ru: "Выбирает, дни какого месяца показывать", en: "Chooses which month's days the sheet shows" } },
            { n: 2, x: 55.4, y: 16.2, text: { uz: "Kunlar bo'yicha oldinga/orqaga; «Bugun» — bugungi kunga qaytish", ru: 'Вперёд/назад по дням; «Сегодня» — вернуться к сегодня', en: "Step through days; 'Today' jumps back" } },
            { n: 3, x: 64.7, y: 16.2, text: { uz: "Kalendar orqali istalgan kunga o'tish", ru: "Переход к любому дню через календарь", en: "Jump to any day with the calendar" } },
            { n: 4, x: 77.2, y: 16.2, text: { uz: "Mahsulot, ta'minotchi yoki partiya bo'yicha qidirish", ru: 'Поиск по товару, поставщику или партии', en: 'Search by item, supplier or batch' } },
            { n: 5, x: 88.8, y: 16.2, text: { uz: "+ Qo'shish: tanlangan sana uchun yangi qator", ru: '+ Добавить: новая строка на выбранную дату', en: '+ Add: a new row for the selected date' } },
            { n: 6, x: 47, y: 20.6, text: { uz: "Yangi mahsulot: katalogda yo'q xomashyoni tezkor qo'shish", ru: 'Новый товар: быстро добавить сырьё, которого нет в каталоге', en: 'New product: quickly add an item missing from the catalog' } },
            { n: 7, x: 55.6, y: 20.6, text: { uz: "Saqlash: o'zgargan qatorlarni saqlash", ru: 'Сохранить: сохранить изменённые строки', en: 'Save: store changed rows' } },
            { n: 8, x: 63.4, y: 20.6, text: { uz: 'Excel Export: jadvalni yuklab olish', ru: 'Выгрузка таблицы в Excel', en: 'Excel export: download the table' } },
            { n: 9, x: 24.7, y: 34, text: { uz: "Sana; «BUGUN» belgisi — bugungi qator", ru: 'Дата; метка «СЕГОДНЯ» — строка сегодняшнего дня', en: "Date; the TODAY tag marks today's row" } },
            { n: 10, x: 38.9, y: 34, text: { uz: 'Nomenklatura: bosib ro\'yxatdan tanlang', ru: 'Номенклатура: нажмите и выберите из списка', en: 'Item: click and pick from the list' } },
            { n: 11, x: 52.9, y: 34, text: { uz: "Tarozida tortilgan haqiqiy miqdor, kg", ru: "Фактический вес на весах, кг", en: "Actual weight on the scales, kg" } },
            { n: 12, x: 66.2, y: 34, text: { uz: "Yukni olib kelgan ta'minotchi — qarz va sifat hisoboti shunga bog'lanadi", ru: "Поставщик груза — к нему привязываются долг и отчёт о качестве", en: "The supplier of the load; debt and quality reports are tied to it" } },
            { n: 13, x: 79.5, y: 34, text: { uz: "Partiya: avtomatik, kerak bo'lsa qo'lda tuzatiladi", ru: 'Партия: автоматически, при необходимости правится вручную', en: 'Batch: automatic, can be corrected by hand' } },
            { n: 14, x: 90.3, y: 34, text: { uz: "Mas'ul imzosi (sozlamalardan)", ru: 'Подпись ответственного (из настроек)', en: 'Responsible signature (from settings)' } },
            { n: 15, x: 96.5, y: 34, text: { uz: "✕ — saqlanmagan yangi qatorni bekor qilish; qulf — saqlangan yozuv", ru: '✕ — отменить несохранённую строку; замок — сохранённая запись', en: '✕ cancels an unsaved row; the lock marks a saved record' } },
          ],
        },
        {
          src: img('inbound-pick'),
          caption: { uz: "Nomenklaturani tanlash ro'yxati", ru: 'Список выбора номенклатуры', en: 'Item picker' },
          pins: [
            { n: 1, x: 42.5, y: 39.7, text: { uz: "Yangi mahsulot qo'shish — ro'yxatda yo'q bo'lsa", ru: 'Добавить новый товар — если его нет в списке', en: 'Add a new product, if it is not listed' } },
            { n: 2, x: 42.5, y: 53.3, text: { uz: "Mavjud mahsulotlar: ko'p kirim qilinganlari tepada, o'ngdagi raqam — nechta kirim", ru: 'Имеющиеся товары: частые сверху, число справа — сколько было приходов', en: 'Existing products: most used first; the number is how many intakes' } },
            { n: 3, x: 79.5, y: 34, text: { uz: "Tanlangach partiya raqami o'zi yoziladi", ru: 'После выбора номер партии подставится сам', en: 'After picking, the batch number fills in' } },
          ],
        },
      ],
      tips: [
        { uz: "Ish vaqtida (08:00–17:00) o'zgarishlar o'zi saqlanadi. Saqlangan yozuvni tuzatsangiz yoki 17:00 dan keyin saqlasangiz, sabab so'raladi (masalan, «nakladnoydagi og'irlik xatosi») — u o'zgarishlar tarixida qoladi.", ru: 'В рабочее время (08:00–17:00) изменения сохраняются сами. Если правите сохранённую запись или сохраняете после 17:00, система спросит причину (например, «ошибка веса в накладной») — она остаётся в истории изменений.', en: "During working hours (08:00–17:00) changes save themselves. Correcting a saved record, or saving after 17:00, asks for a reason (e.g. 'weight typo on the invoice'), which stays in the change history." },
        { uz: "Saqlangan yozuvni o'chirish faqat administratorga ruxsat etilgan.", ru: 'Удалять сохранённые записи может только администратор.', en: 'Only an administrator can delete a saved record.' },
      ],
    },
    {
      id: 'wh-receiving',
      href: '/receiving',
      title: { uz: 'Qabul va elektron nakladnoy', ru: 'Приёмка и электронная накладная', en: 'Receiving and e-invoices' },
      where: { uz: 'Menyu → Omborxona → Qabul va nakladnoy', ru: 'Меню → Склад → Приёмка и накладные', en: 'Menu → Warehouse → Receiving & invoices' },
      intro: {
        uz: "Ta'minot buyurtma bergan yuk shu yerda qabul qilinadi. Tartib: Ta'minot narx bilan buyurtma kiritadi → omborchi haqiqiy kelgan miqdorni yozadi → farq bo'lsa Ta'minot hal qiladi → elektron nakladnoy avtomatik yaratiladi → ombor qoldig'i va qiymati yangilanadi.",
        ru: 'Здесь принимается груз, заказанный снабжением. Порядок: снабжение вносит заказ с ценой → кладовщик вносит фактически пришедшее количество → при расхождении решает снабжение → электронная накладная создаётся автоматически → обновляются остаток и стоимость склада.',
        en: 'Deliveries ordered by Supply are received here. Supply enters the order with a price → the storekeeper enters what actually arrived → Supply settles any difference → the e-invoice is created automatically → stock and its value update.',
      },
      steps: [
        { uz: "«Qabul topshiriqlari» tabida yuk qatorini toping va «Qabul qilish»ni bosing.", ru: 'На вкладке «Задания на приёмку» найдите груз и нажмите «Принять».', en: "On the Receiving tasks tab, find the delivery and click 'Receive'." },
        { uz: "Haqiqiy tortilgan miqdorni, ta'minotchi nakladnoysidagi miqdorni va yaroqsiz (qaytarilgan) qismini kiriting.", ru: 'Введите фактический вес, количество по накладной поставщика и забракованную (возвращённую) часть.', en: "Enter the weighed quantity, the supplier's invoice quantity and any rejected (returned) part." },
        { uz: "«Qabul qilish»ni bosing. Hammasi mos bo'lsa — nakladnoy darhol yaratiladi va kirim tushadi; farq bo'lsa — «Farqlar» tabiga o'tadi.", ru: 'Нажмите «Принять». Если всё совпадает — накладная создаётся сразу и приход проводится; при расхождении — запись уходит на вкладку «Расхождения».', en: "Click 'Receive'. If everything matches, the invoice is created and stock is received at once; otherwise it goes to the Differences tab." },
      ],
      shots: [
        {
          src: img('receiving'),
          caption: { uz: 'Qabul topshiriqlari', ru: 'Задания на приёмку', en: 'Receiving tasks' },
          pins: [
            { n: 1, x: 27.6, y: 32.2, text: { uz: "Ombor hali qabul qilmagan yuklar soni; muddati o'tganlari ostida qizil bilan yoziladi", ru: 'Число грузов, ещё не принятых складом; просроченные отмечаются ниже красным', en: 'Number of loads the warehouse has not received yet; overdue ones are noted below in red' } },
            { n: 2, x: 28.8, y: 47.9, text: { uz: "Kutilayotgan yuklar ro'yxati — omborchi shu yerdan qabul qiladi", ru: 'Список ожидаемых грузов — кладовщик принимает их отсюда', en: 'List of expected loads; the storekeeper receives them from here' } },
            { n: 3, x: 39.6, y: 47.9, text: { uz: "Miqdori buyurtmaga mos kelmagan qabullar; ularni Ta'minot hal qiladi", ru: 'Приёмки, не совпавшие с заказом; их решает снабжение', en: 'Receipts that did not match the order; Supply settles them' } },
            { n: 4, x: 51.3, y: 47.9, text: { uz: "Kirim qilingan yuklarning elektron nakladnoylari; ochib chop etish mumkin", ru: 'Электронные накладные принятых грузов; их можно открыть и распечатать', en: 'E-invoices of received loads; they can be opened and printed' } },
            { n: 5, x: 84.1, y: 47.9, text: { uz: "Ochiq tabdagi qatorlarni mahsulot, ta'minotchi yoki nakladnoy raqami bo'yicha filtrlaydi", ru: 'Фильтрует строки открытой вкладки по товару, поставщику или номеру накладной', en: 'Filters the open tab by product, supplier or invoice number' } },
            { n: 6, x: 75.9, y: 60.2, text: { uz: "Buyurtma holati; kutilgan sana o'tib ketgan bo'lsa, yonida qizil «Muddati o'tgan» chiqadi", ru: 'Статус заказа; если ожидаемая дата прошла, рядом появляется красное «Просрочен»', en: "Order status; if the expected date has passed, a red 'Overdue' badge appears" } },
            { n: 7, x: 92.1, y: 60.2, text: { uz: "Shu yuk uchun qabul oynasini ochadi", ru: 'Открывает окно приёмки этого груза', en: 'Opens the receiving window for this load' } },
          ],
        },
        {
          src: img('receiving-accept'),
          caption: { uz: '«Qabul qilish» oynasi', ru: 'Окно «Принять»', en: 'The Receive window' },
          pins: [
            { n: 1, x: 50, y: 32.2, text: { uz: "Ta'minotchi, buyurtma miqdori va kutilgan sana", ru: 'Поставщик, заказанное количество и ожидаемая дата', en: 'Supplier, ordered quantity and expected date' } },
            { n: 2, x: 41.6, y: 42.1, text: { uz: 'Haqiqiy miqdor, kg (majburiy)', ru: 'Фактическое количество, кг (обязательно)', en: 'Actual quantity, kg (required)' } },
            { n: 3, x: 58.3, y: 42.1, text: { uz: "Ta'minotchi qog'oz nakladnoyidagi miqdor", ru: 'Количество по бумажной накладной поставщика', en: "Quantity on the supplier's paper invoice" } },
            { n: 4, x: 41.6, y: 52.4, text: { uz: 'Yaroqsiz / qaytarilgan miqdor', ru: 'Забраковано / возвращено', en: 'Rejected / returned quantity' } },
            { n: 5, x: 58.3, y: 52.4, text: { uz: "Partiya — bo'sh qolsa avtomatik beriladi", ru: 'Партия — если пусто, присваивается автоматически', en: 'Batch — assigned automatically if left empty' } },
            { n: 6, x: 50, y: 64.2, text: { uz: "Qabul haqida izoh (masalan, ho'l yoki ezilgan yuk)", ru: "Комментарий к приёмке (например, мокрый или помятый груз)", en: "A note on the intake (e.g. wet or crushed load)" } },
            { n: 7, x: 62.4, y: 77.2, text: { uz: "Qabul qilish (haqiqiy miqdor yozilmaguncha faol emas)", ru: 'Принять (неактивна, пока не введено фактическое количество)', en: 'Receive (disabled until the actual quantity is entered)' } },
          ],
        },
      ],
      tips: [],
    },
    {
      id: 'wh-plan',
      href: '/daily-plan',
      title: { uz: "Kunlik reja: sexga berish", ru: "Ежедневный план: выдача в цех", en: "Daily plan: giving to the shop" },
      where: { uz: "Menyu → Ishlab chiqarish → Kunlik reja", ru: "Меню → Производство → Ежедневный план", en: "Menu → Production → Daily plan" },
      intro: { uz: "Bugungi reja uchun sexga qaysi mahsulotdan qancha berish kerakligi. Bir kunda bir necha marta bersangiz, har safar yozilgan miqdor avvalgisining ustiga qo'shiladi va Chiqimga o'zi yoziladi.", ru: "Какой продукт и сколько нужно выдать в цех по сегодняшнему плану. Если выдаёте несколько раз за день, каждое количество прибавляется к предыдущему и само попадает в «Расход».", en: "Which product and how much to give to the shop for today's plan. Every amount you give during the day is added to the previous one and goes to Outbound by itself." },
      steps: [
        { uz: "Mahsulot qatoriga hozir berilayotgan miqdorni yozing.", ru: "В строке продукта введите количество, которое выдаёте сейчас.", en: "Enter the amount you are giving now in the product's row." },
        { uz: "«Berildi»ni bosing — «Bugun berildi» ustuni shu miqdorga oshadi.", ru: "Нажмите «Выдано» — столбец «Выдано сегодня» увеличится на это количество.", en: "Press Given: the Given today column grows by that amount." },
        { uz: "Ishlab chiqarish tasdiqlaguncha yonida qizil «Tasdiqlanmagan» turadi. Tasdiqlangach yashil «Tasdiqlandi» bo'ladi va sizga xabar keladi.", ru: "Пока производство не подтвердит, рядом красный статус «Не подтверждено». После подтверждения он станет зелёным «Подтверждено», и вам придёт уведомление.", en: "It stays red (Not confirmed) until production confirms. Then it turns green (Confirmed) and you get a notice." },
        { uz: "Sex rad etsa, «Rad etildi» va sababi ko'rinadi, miqdor Chiqimdan o'zi olinadi. To'g'ri miqdorni qaytadan yozib, «Berildi»ni bosing.", ru: "Если цех отклонит, появится «Отклонено» с причиной, а количество само уберётся из расхода. Введите верное количество и снова нажмите «Выдано».", en: "If the shop refuses, you see Refused with the reason and the amount leaves Outbound by itself. Enter the right amount and press Given again." },
        { uz: "Pastdagi «Bugun sexga berildi» ro'yxatida har bir berish vaqti bilan turadi. Xato yozilgan bo'lsa, Chiqim sahifasida tuzating.", ru: "В списке «Сегодня выдано в цех» видна каждая выдача со временем. Ошибку исправьте на странице «Расход».", en: "The list below shows every handover with its time. Correct a mistake on the Outbound page." },
      ],
      shots: [],
      tips: [],
    },
    {
      id: 'wh-outbound',
      href: '/outbound',
      title: { uz: 'Xomashyo chiqimi (sex va oshxona)', ru: 'Расход сырья (цех и столовая)', en: 'Raw material issue (shop and kitchen)' },
      where: { uz: 'Menyu → Omborxona → Xomashyo Chiqimi', ru: 'Меню → Склад → Расход сырья', en: 'Menu → Warehouse → Raw issue' },
      intro: {
        uz: "Chiqim kunlik jadval ko'rinishida yuritiladi: har bir qator — bir kun, har bir ustun — bitta xomashyo yoki material (aysberg, tomat, paket, quti, xlor…). Katakka shu kuni berilgan miqdorni yozasiz. Ikki tab bor: ishlab chiqarish sexiga va xodimlar oshxonasiga chiqim. Sexga chiqim xomashyoni omborda FIFO tartibida hisobdan chiqaradi.",
        ru: 'Расход ведётся дневной таблицей: каждая строка — день, каждый столбец — сырьё или материал (айсберг, томат, пакет, коробка, хлор…). В ячейку вносится количество, выданное в этот день. Две вкладки: расход в производственный цех и в столовую сотрудников. Расход в цех списывает сырьё со склада по FIFO.',
        en: 'Issue is kept as a daily grid: each row is a day, each column a raw material or supply (iceberg, tomato, bags, boxes, chlorine…). Type the amount issued that day into the cell. There are two tabs: issue to the production shop and to the staff kitchen. Shop issue writes stock off FIFO.',
      },
      steps: [
        { uz: "Kerakli tabni tanlang: «Ishlab chiqarish sexi chiqimi» yoki «Xodimlar oshxonasi chiqimi».", ru: 'Выберите вкладку: «Расход в цех» или «Расход в столовую».', en: 'Pick the tab: shop issue or staff kitchen issue.' },
        { uz: "Bugungi qator («BUGUN») tayyor turadi. Boshqa sana uchun sanani tanlab, «+ Yangi Kun» (oshxonada «+ Qo'shish») ni bosing.", ru: 'Строка на сегодня («СЕГОДНЯ») уже есть. Для другой даты выберите дату и нажмите «+ Новый день» (в столовой — «+ Добавить»).', en: "Today's row (TODAY) is ready. For another date, pick it and click '+ New day' ('+ Add' on the kitchen tab)." },
        { uz: "Har bir material ustuniga berilgan miqdorni yozing (kg yoki dona — ustun sarlavhasida ko'rsatilgan).", ru: 'Внесите выданное количество в столбец каждого материала (кг или шт — указано в заголовке).', en: 'Enter the amount under each material (kg or pieces, as the header says).' },
        { uz: "Qo'lqop, niqob, shapka, xalat, baxila, yenglik, qog'oz sochiq, salfetka va dezinfeksiya vositalari (Suma Bac, Solides, Alcoplus) — jadval ustidagi «Qo'lqop va gigiyena» tugmasini bosing: o'sha kunlar, o'sha «Saqlash». Bular yozilmasa, ularning qoldig'ini hisoblab bo'lmaydi. Shu yerdagi «Sanoq (inventarizatsiya)» tugmasi bilan kun oxirida omborda nechta borligini sanab yozing: qoldiq shu sondan hisoblanadi.", ru: 'Перчатки, маски, шапочки, халаты, бахилы, нарукавники, бумажные полотенца, салфетки и дезсредства (Suma Bac, Solides, Alcoplus) — кнопка «Перчатки и гигиена» над таблицей: те же дни, то же «Сохранить». Без этих записей их остаток посчитать нельзя. Кнопка «Пересчёт (инвентаризация)» там же: сколько есть на складе в конце дня; остаток считается от этого числа.', en: "Gloves, masks, caps, coats, shoe covers, sleeves, paper towels, napkins and disinfectants (Suma Bac, Solides, Alcoplus): the 'Gloves & hygiene' button above the grid, same days, same Save. Without them their stock cannot be counted. The 'Stock count' button there records what is in the warehouse at the end of a day; the stock is carried from it." },
        { uz: "«Saqlash»ni bosing. Bu jadvalda avtomatik saqlash yo'q — faqat kun almashganda saqlanmagan qatorlar o'zi saqlanadi.", ru: 'Нажмите «Сохранить». В этой таблице нет автосохранения — несохранённые строки сохраняются сами только при смене дня.', en: "Click 'Save'. This grid has no auto-save; unsaved rows are saved automatically only when the day changes." },
      ],
      shots: [
        {
          src: img('outbound'),
          caption: { uz: 'Sexga chiqim jadvali', ru: 'Таблица расхода в цех', en: 'Shop issue grid' },
          pins: [
            { n: 1, x: 31, y: 14.4, text: { uz: 'Ishlab chiqarish sexi chiqimi (yozuvlar soni)', ru: 'Расход в цех (число записей)', en: 'Shop issue (record count)' } },
            { n: 2, x: 53.1, y: 14.4, text: { uz: 'Xodimlar oshxonasi chiqimi', ru: 'Расход в столовую сотрудников', en: 'Staff kitchen issue' } },
            { n: 3, x: 55.1, y: 22.8, text: { uz: "Jadvalda qaysi oyning kunlari ko'rsatilishini tanlaydi", ru: "Выбирает, дни какого месяца показывать", en: "Chooses which month's days the sheet shows" } },
            { n: 4, x: 64, y: 22.8, text: { uz: "Kunlar bo'yicha o'tish", ru: 'Переход по дням', en: 'Step through days' } },
            { n: 5, x: 73.3, y: 22.8, text: { uz: "Kalendar orqali istalgan kunga o'tish", ru: "Переход к любому дню через календарь", en: "Jump to any day with the calendar" } },
            { n: 6, x: 82.4, y: 22.8, text: { uz: '+ Yangi Kun: tanlangan sana uchun qator', ru: '+ Новый день: строка на выбранную дату', en: '+ New day: a row for the selected date' } },
            { n: 7, x: 90.1, y: 22.8, text: { uz: "Kiritilgan chiqimlarni saqlaydi — bu jadvalda avtomatik saqlash yo'q, bosishni unutmang", ru: "Сохраняет внесённый расход — автосохранения здесь нет, не забудьте нажать", en: "Saves the entered issues; this sheet has no autosave, so do not forget it" } },
            { n: 8, x: 54.9, y: 27.1, text: { uz: "Jadvalni Excel faylga yuklaydi", ru: "Выгружает таблицу в Excel", en: "Downloads the sheet to Excel" } },
            { n: 9, x: 50.5, y: 35.6, text: { uz: "Ustunlar — materiallar; ostida o'lchov birligi (kg / dona)", ru: 'Столбцы — материалы; под названием единица (кг / шт)', en: 'Columns are materials; the unit (kg / pcs) is under the name' } },
            { n: 10, x: 34.5, y: 41.3, text: { uz: "Katakka shu kuni berilgan miqdorni yozing", ru: 'В ячейку — количество, выданное в этот день', en: 'Type the amount issued that day into the cell' } },
          ],
        },
        {
          src: img('outbound-kitchen'),
          caption: { uz: 'Xodimlar oshxonasiga chiqim', ru: 'Расход в столовую сотрудников', en: 'Staff kitchen issue' },
          pins: [
            { n: 1, x: 53.1, y: 14.4, text: { uz: "Xodimlar oshxonasiga berilgan mahsulotlar jadvaliga o'tadi", ru: "Переход к таблице выдачи в столовую сотрудников", en: "Switches to the sheet of items given to the staff kitchen" } },
            { n: 2, x: 86.3, y: 23.4, text: { uz: "+ Qo'shish: yangi kun qatori", ru: '+ Добавить: строка нового дня', en: '+ Add: a new day row' } },
            { n: 3, x: 93.8, y: 23.4, text: { uz: "Oshxonaga chiqimni saqlaydi — avtomatik saqlash yo'q, bosishni unutmang", ru: "Сохраняет выдачу в столовую — автосохранения нет, не забудьте нажать", en: "Saves the kitchen issues; there is no autosave" } },
            { n: 4, x: 21.2, y: 97.7, text: { uz: "JAMI: ko'rinayotgan davr bo'yicha har bir mahsulot jami", ru: 'ИТОГО: сумма по каждому продукту за видимый период', en: 'TOTAL: per-item total for the visible period' } },
          ],
        },
      ],
      tips: [
        { uz: "Kirimdagi kabi: saqlangan kunni tuzatsangiz yoki 17:00 dan keyin saqlasangiz, o'zgartirish sababi so'raladi.", ru: 'Как и в приходе: при правке сохранённого дня или сохранении после 17:00 запрашивается причина изменения.', en: 'As with intake: correcting a saved day or saving after 17:00 asks for a reason.' },
      ],
    },
    {
      id: 'wh-gp',
      href: '/finished-goods',
      title: { uz: 'Tayyor mahsulot (GP)', ru: 'Готовая продукция (ГП)', en: 'Finished goods (GP)' },
      where: { uz: 'Menyu → Omborxona → Tayyor mahsulot (GP)', ru: 'Меню → Склад → Готовая продукция (ГП)', en: 'Menu → Warehouse → Finished goods (GP)' },
      intro: {
        uz: "Sexdan omborga topshirilgan tayyor mahsulotning kunlik jurnali. Jadval chiqim bilan bir xil: qator — kun, ustun — tayyor mahsulot (aysberg, tomat, koul slou, mix salat…). O'ngdagi «JAMI» ustuni kun bo'yicha jami kg ni o'zi hisoblaydi.",
        ru: 'Ежедневный журнал готовой продукции, сданной цехом на склад. Таблица как в расходе: строка — день, столбец — готовый продукт (айсберг, томат, коул слоу, микс салат…). Столбец «ИТОГО» справа сам считает килограммы за день.',
        en: 'The daily log of finished goods handed from the shop to the warehouse. The grid works like issue: row = day, column = finished product (iceberg, tomato, coleslaw, mixed salad…). The TOTAL column on the right adds up the day’s kg.',
      },
      steps: [
        { uz: "Bugungi qatorga har bir tayyor mahsulot bo'yicha kg ni yozing (boshqa kun uchun — «+ Yangi Kun»).", ru: 'В строку сегодняшнего дня внесите кг по каждому готовому продукту (для другого дня — «+ Новый день»).', en: "Enter kg for each finished product in today's row (another day: '+ New day')." },
        { uz: "«Saqlash»ni bosing.", ru: 'Нажмите «Сохранить».', en: "Click 'Save'." },
      ],
      shots: [
        {
          src: img('gp'),
          caption: { uz: 'Tayyor mahsulot jurnali', ru: 'Журнал готовой продукции', en: 'Finished goods log' },
          pins: [
            { n: 1, x: 82.7, y: 16.2, text: { uz: "Tanlangan sana uchun yangi qator qo'shadi (bugungi qator o'zi turadi)", ru: "Добавляет строку на выбранную дату (сегодняшняя строка уже есть)", en: "Adds a row for the chosen date (today's row is already there)" } },
            { n: 2, x: 90.4, y: 16.2, text: { uz: "Kiritilgan tayyor mahsulot miqdorlarini saqlaydi — omborga topshirilgan GP hisobi shundan olinadi", ru: "Сохраняет количества готовой продукции — из них считается сданная на склад ГП", en: "Saves the finished goods amounts; the GP handed to the warehouse is counted from them" } },
            { n: 3, x: 55.3, y: 20.6, text: { uz: "Jurnalni Excel faylga yuklaydi", ru: "Выгружает журнал в Excel", en: "Downloads the journal to Excel" } },
            { n: 4, x: 51.7, y: 30, text: { uz: 'Ustunlar — tayyor mahsulotlar (kg)', ru: 'Столбцы — готовые продукты (кг)', en: 'Columns are finished products (kg)' } },
            { n: 5, x: 93.2, y: 30.1, text: { uz: "JAMI (kg): kun bo'yicha avtomatik", ru: 'ИТОГО (кг): автоматически за день', en: 'TOTAL (kg): calculated per day' } },
            { n: 6, x: 34, y: 35.8, text: { uz: "Bugungi qator: shu kunda topshirilgan mahsulot shu yerga yoziladi", ru: "Строка сегодняшнего дня: сюда пишется сданное сегодня", en: "Today's row: enter what was handed over today" } },
          ],
        },
      ],
      tips: [
        { uz: "Kunlik rejadagi chiqish foizi shu jadval va sexga chiqim raqamlaridan hisoblanadi — aniq kiriting, aks holda keyingi reja noto'g'ri chiqadi.", ru: 'Процент выхода в дневном плане считается из этой таблицы и расхода в цех — вносите точно, иначе следующий план будет неверным.', en: "The daily plan's yield % is calculated from this log and the shop issue, so enter them accurately or the next plan will be off." },
      ],
    },
    {
      id: 'wh-orders',
      href: '/orders',
      title: { uz: "Buyurtmalar (Ta'minotga talabnoma)", ru: "Заказы (заявки в снабжение)", en: "Orders (requests to Supply)" },
      where: { uz: "Menyu → Savdo va Ta'minot → Buyurtmalar", ru: "Меню → Снабжение → Заказы", en: "Menu → Supply → Orders" },
      intro: { uz: "Omborchi kamaygan mahsulotni topib, Ta'minotga talabnoma yuboradi. Zavskladda ikkinchi bo'lim ham bor: «Buyurtmalarni qabul qilish» — kelgan yuk buyurtma bilan solishtirib qabul qilinadi.", ru: "Кладовщик находит заканчивающийся продукт и отправляет заявку в снабжение. У завсклада есть вторая вкладка «Приёмка заказов»: поступивший груз сверяется с заказом и принимается.", en: "The storekeeper finds a low product and sends a request to Supply. The warehouse manager also has Receive orders, where a delivery is checked against the order and accepted." },
      steps: [
        { uz: "Kamaygan mahsulotni toping.", ru: "Найдите заканчивающийся продукт.", en: "Find the low product." },
        { uz: "«Buyurtma Berish»ni bosib, miqdor va sanani tekshiring.", ru: "Нажмите «Заказать» и проверьте количество и дату.", en: "Press Order and check the amount and date." },
        { uz: "Yuboring — Ta'minot ta'minotchi va narxni o'zi belgilaydi.", ru: "Отправьте — поставщика и цену определит снабжение.", en: "Send it: Supply chooses the supplier and price." },
      ],
      shots: [],
      tips: [],
    },
    {
      id: 'wh-quality-acts',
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
      id: 'wh-settings',
      href: '/settings?tab=warehouse',
      title: { uz: "Ombor sozlamalari va imzo", ru: 'Настройки склада и подпись', en: 'Warehouse settings and signature' },
      where: { uz: 'Menyu pastida → Ombor Sozlamalari', ru: 'Внизу меню → Настройки склада', en: 'Bottom of the menu → Warehouse settings' },
      intro: {
        uz: "Mas'ul omborchining F.I.Sh, telefoni, lavozimi va elektron imzosi (faksimile). Imzo kirim, chiqim va sexga berilgan xomashyo dalolatnomalariga avtomatik qo'yiladi — shuning uchun uni bir marta to'g'ri kiritish kifoya.",
        ru: 'ФИО, телефон, должность и электронная подпись (факсимиле) ответственного кладовщика. Подпись автоматически ставится в журналах прихода, расхода и актах выдачи сырья в цех — достаточно один раз указать её правильно.',
        en: "The responsible storekeeper's name, phone, position and e-signature (facsimile). The signature is stamped automatically on intake, issue and shop-issue records, so setting it once correctly is enough.",
      },
      steps: [],
      shots: [
        {
          src: img('settings'),
          caption: { uz: 'Ombor sozlamalari', ru: 'Настройки склада', en: 'Warehouse settings' },
          pins: [
            { n: 1, x: 43.9, y: 47.6, text: { uz: "Mas'ul omborchi F.I.Sh (majburiy)", ru: 'ФИО ответственного кладовщика (обязательно)', en: 'Responsible storekeeper name (required)' } },
            { n: 2, x: 73.8, y: 47.6, text: { uz: 'Ombor telefoni (majburiy)', ru: 'Телефон склада (обязательно)', en: 'Warehouse phone (required)' } },
            { n: 3, x: 58.9, y: 56, text: { uz: 'Lavozimi', ru: 'Должность', en: 'Position' } },
            { n: 4, x: 80.4, y: 70.2, text: { uz: "Imzo rasmini almashtirish yoki o'chirish", ru: 'Заменить или удалить изображение подписи', en: 'Replace or remove the signature image' } },
            { n: 5, x: 82.4, y: 85.3, text: { uz: "F.I.Sh., telefon va imzoni saqlaydi — ular kirim-chiqim dalolatnomalariga o'zi qo'yiladi", ru: "Сохраняет ФИО, телефон и подпись — они сами ставятся в акты прихода и расхода", en: "Saves name, phone and signature; they are put on intake and issue acts automatically" } },
          ],
        },
      ],
      tips: [],
    },
  ],
}
