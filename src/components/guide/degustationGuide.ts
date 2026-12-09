// User guide, chapter 3: degustation and SanPiN journals. Screenshots live in public/guide/degustation
// (taken as the DEGUSTATION user). Pin x/y are percentages of the screenshot (1440x900).

import type { GuideChapter } from './guideTypes'

const img = (name: string) => `/guide/degustation/${name}.jpg`

export const DEGUSTATION_GUIDE: GuideChapter = {
  id: 'degustation',
  title: { uz: 'Degustatsiya', ru: 'Дегустация', en: 'Degustation' },
  flowTitle: { uz: 'Degustatsiya xodimining ish kuni', ru: 'Рабочий день сотрудника дегустации', en: "The degustation officer's working day" },
  intro: {
    uz: "SanPiN jurnallari bir kunda quyidagi tartibda to'ldiriladi. Bosqichni bossangiz, uning batafsil tavsifiga o'tasiz.",
    ru: 'Журналы СанПиН за день заполняются в таком порядке. Нажмите на этап, чтобы перейти к его подробному описанию.',
    en: 'The SanPiN journals are filled in this order through the day. Click a step to jump to its detailed description.',
  },
  flow: [
    { topic: 'dg-drivers', text: { uz: "Ertalab har bir haydovchini reysdan oldin tekshirib, «Haydovchilar ko'rigi»ga yozing", ru: 'Утром перед рейсом осмотрите каждого водителя и внесите в «Медосмотр водителей»', en: "In the morning, check every driver before the trip and record it under Drivers' check" } },
    { topic: 'dg-brakeraj', text: { uz: "Har bir tayyor taomni komissiya tatib ko'radi — «Brakeraj jurnali»ga yozing", ru: 'Каждое готовое блюдо пробует комиссия — внесите в «Журнал бракеража»', en: 'The commission tastes every finished dish; record it in the Brakerage journal' } },
    { topic: 'dg-sample', text: { uz: "Har bir taomdan sinama olib sovutgichga qo'ying va «Sutkalik sinama»ga yozing", ru: 'Отберите пробу каждого блюда, поставьте в холодильник и внесите в «Суточная проба»', en: 'Take a sample of every dish, put it in the fridge and record it under Daily samples' } },
    { topic: 'dg-firstaid', text: { uz: "Kun davomida hamshiraga murojaat qilgan xodimni «Birinchi yordam»ga yozing", ru: 'В течение дня вносите обратившихся к медсестре в «Первая помощь»', en: 'During the day, record staff who came to the nurse under First aid' } },
    { topic: 'dg-medos', text: { uz: "«Medosmotr»da muddati yaqinlashgan va o'tgan xodimlarni kuzating", ru: 'В «Медосмотре» следите за сотрудниками со сроком на исходе и просроченным', en: 'In Medical exams, watch staff whose exam is due or overdue' } },
    { topic: 'dg-brakeraj', text: { uz: "Kun oxirida jurnallarni chop eting yoki Excelga yuklab oling", ru: 'В конце дня распечатайте журналы или выгрузите в Excel', en: 'At the end of the day, print the journals or download them to Excel' } },
    { topic: 'dg-settings', text: { uz: "Bir marta: komissiya raislarini sozlamalarda kiriting — jurnalga o'zi qo'yiladi", ru: 'Один раз: внесите председателей комиссии в настройках — они подставляются в журнал', en: 'Once: enter the commission chairmen in settings; they are filled into the journal' } },
  ],
  topics: [
    {
      id: 'dg-brakeraj',
      href: '/degustatsiya',
      title: { uz: 'Oshxona brakeraj jurnali', ru: 'Журнал бракеража кухни', en: 'Kitchen brakerage journal' },
      where: { uz: "Menyu → Oshxona jurnali (Brakeraj) → «Brakeraj jurnali» tabi (/degustatsiya)", ru: 'Меню → Журнал кухни (Бракераж) → вкладка «Журнал бракеража» (/degustatsiya)', en: 'Menu → Kitchen journal (Brakerage) → Brakerage tab (/degustatsiya)' },
      intro: {
        uz: "Oshxonada tayyorlangan har bir taomni komissiya tatib ko'radi: ko'rinishi, hidi, ta'mi va harorati baholanadi, so'ng iste'molga ruxsat beriladi yoki rad etiladi. Jurnal Excel kabi jadval: katakni bosib yozasiz, katakdan chiqqanda (yoki Enter bosilganda) o'zi bazaga saqlanadi — alohida «Saqlash» tugmasi yo'q.",
        ru: 'Каждое приготовленное на кухне блюдо пробует комиссия: оцениваются вид, запах, вкус и температура, затем блюдо допускается или отклоняется. Журнал — таблица как в Excel: пишете прямо в ячейку, при выходе из ячейки (или Enter) запись сама сохраняется в базу — отдельной кнопки «Сохранить» нет.',
        en: 'The commission tastes every dish cooked in the kitchen: look, smell, taste and temperature are rated, then the dish is approved or rejected. The journal is a sheet like Excel: type in a cell and it is saved to the database when you leave the cell (or press Enter); there is no separate Save button.',
      },
      steps: [
        { uz: "«+ Taom qo'shish»ni bosing — kursor pastdagi yashil qatorga o'tadi. Tayyorlangan vaqt hozirgi vaqt bilan to'lib turadi.", ru: 'Нажмите «+ Добавить блюдо» — курсор перейдёт в зелёную строку внизу. Время приготовления заполнено текущим временем.', en: "Click '+ Add dish'; the cursor moves to the green row at the bottom. The preparation time is pre-filled with the current time." },
        { uz: "Taom nomi, ko'rinishi-hidi-ta'mi, harorat (masalan +80°C) va xulosani yozing. Qizil yulduzchali (*) ustunlar majburiy.", ru: 'Впишите блюдо, внешний вид-запах-вкус, температуру (например +80°C) и заключение. Столбцы с красной звёздочкой (*) обязательны.', en: 'Enter the dish, look-smell-taste, temperature (e.g. +80°C) and the verdict. Columns with a red asterisk (*) are required.' },
        { uz: "Jadvalni o'ngga surib, komissiya a'zolari va tibbiy xodimni yozing, so'ng yashil qatordagi «Qo'shish»ni bosing. Majburiy katak bo'sh bo'lsa, qaysi biri ekanini yozib chiqaradi.", ru: 'Прокрутите таблицу вправо, впишите членов комиссии и медработника и нажмите «Добавить» в зелёной строке. Если обязательная ячейка пуста, будет указано какая.', en: "Scroll the sheet right, enter the commission members and the medical staff, then click 'Add' in the green row. If a required cell is empty, it says which one." },
        { uz: "Yozilgan qatorni tuzatish uchun katakni bosib qayta yozing. Noto'g'ri qatorni o'ngdagi «O'chirish» bilan o'chirasiz (tasdiq so'raladi).", ru: 'Чтобы исправить запись, щёлкните ячейку и перепишите. Ошибочную строку удалите кнопкой «Удалить» справа (с подтверждением).', en: "To fix a record, click the cell and retype it. Remove a wrong row with 'Delete' on the right (asks to confirm)." },
      ],
      shots: [
        {
          src: img('brakeraj'),
          caption: { uz: 'Brakeraj jurnali — kunlik jadval', ru: 'Журнал бракеража — таблица за день', en: 'Brakerage journal — the day sheet' },
          pins: [
            { n: 1, x: 24.1, y: 11.9, text: { uz: "Tayyor taomlarni komissiya baholaydigan jurnal", ru: "Журнал, где комиссия оценивает готовые блюда", en: "Journal where the commission rates finished dishes" } },
            { n: 2, x: 33.6, y: 11.9, text: { uz: "Har taomdan olingan 48 soatlik sinama jurnali", ru: "Журнал 48-часовых проб каждого блюда", en: "Journal of the 48-hour sample from every dish" } },
            { n: 3, x: 33.8, y: 26.4, text: { uz: "Sana: «Oldingi kun» / «Keyingi kun» bilan kunma-kun yurasiz, «Bugun» — bugungi kunga qaytaradi", ru: 'Дата: «Предыдущий» / «Следующий день» листают по дням, «Сегодня» возвращает к текущему дню', en: "Date: 'Previous' / 'Next day' step by day; 'Today' returns to today" } },
            { n: 4, x: 58.9, y: 26.4, text: { uz: "Barcha kunlar: yozuv bor kunlar ro'yxati", ru: 'Все дни: список дней с записями', en: 'All days: list of days that have records' } },
            { n: 5, x: 24.3, y: 32.7, text: { uz: "Yangi taom: yashil qatorga o'tkazadi", ru: 'Новое блюдо: переводит в зелёную строку', en: 'New dish: jumps to the green row' } },
            { n: 6, x: 33.3, y: 32.7, text: { uz: "Chop etish: rasmiy jurnal varag'i (A4, yotiq) imzo qatorlari bilan", ru: 'Печать: официальный лист журнала (A4, альбомный) со строками подписей', en: 'Print: the official journal sheet (A4 landscape) with signature lines' } },
            { n: 7, x: 43.4, y: 32.7, text: { uz: "Shu kunning yozuvlarini CSV faylga yuklash", ru: 'Скачать записи этого дня в CSV', en: "Download this day's records as CSV" } },
            { n: 8, x: 63.4, y: 32.7, text: { uz: "Excel: davrni tanlang (shu kun / shu oy / hammasi) — barcha SanPiN jurnallari bitta faylda", ru: 'Excel: выберите период (день / месяц / все) — все журналы СанПиН в одном файле', en: 'Excel: pick the period (day / month / all); all SanPiN journals in one file' } },
            { n: 9, x: 57.4, y: 46, text: { uz: "Katakni bosib yozing — chiqqanda o'zi saqlanadi", ru: 'Пишите в ячейку — при выходе сохраняется сама', en: 'Type in the cell; it saves when you leave it' } },
            { n: 10, x: 82.4, y: 45.4, text: { uz: "Xulosa: «Iste'molga ruxsat» yoki «Rad etildi» (rad etilgan qator qizil bo'ladi)", ru: 'Заключение: «Разрешено» или «Отклонено» (отклонённая строка красная)', en: "Verdict: 'Approved' or 'Rejected' (a rejected row turns red)" } },
            { n: 11, x: 38.5, y: 72.3, text: { uz: "Yashil qator — yangi yozuv shu yerda to'ldiriladi", ru: 'Зелёная строка — здесь заполняется новая запись', en: 'Green row: a new record is filled in here' } },
          ],
        },
        {
          src: img('brakeraj-right'),
          caption: { uz: "Jadvalning o'ng qismi — komissiya va amallar", ru: 'Правая часть таблицы — комиссия и действия', en: 'Right side of the sheet — commission and actions' },
          pins: [
            { n: 1, x: 36.6, y: 40.1, text: { uz: "Komissiya raisi: sozlamalardagi asosiy rais o'zi yoziladi", ru: 'Председатель комиссии: основной председатель из настроек подставляется сам', en: 'Commission chairman: the main chairman from settings is filled in' } },
            { n: 2, x: 85.5, y: 40.1, text: { uz: "Sifat nazoratchisi, a'zolar, tibbiy xodim: shu kompyuterda oxirgi yozilgani eslab qolinadi", ru: 'Контролёр качества, члены, медработник: запоминается последнее введённое на этом компьютере', en: 'QC inspector, members, medical staff: the last value typed on this computer is remembered' } },
            { n: 3, x: 94.9, y: 47.8, text: { uz: "O'chirish (tasdiq so'raladi)", ru: 'Удалить (с подтверждением)', en: 'Delete (asks to confirm)' } },
            { n: 4, x: 94.9, y: 72.3, text: { uz: "Qo'shish: yashil qatordagi yangi yozuvni saqlaydi", ru: 'Добавить: сохраняет новую запись из зелёной строки', en: 'Add: saves the new record from the green row' } },
          ],
        },
        {
          src: img('days'),
          caption: { uz: '«Barcha kunlar» — yozuv bor kunlar', ru: '«Все дни» — дни с записями', en: 'All days — days with records' },
          pins: [
            { n: 1, x: 23, y: 33.6, text: { uz: "Kunni bosing — o'sha kunning jadvali ochiladi; o'ngda yozuvlar soni", ru: 'Нажмите на день — откроется его таблица; справа число записей', en: "Click a day to open its sheet; the number of records is on the right" } },
            { n: 2, x: 53.4, y: 26.4, text: { uz: "Kunga qaytish: ro'yxatni yopadi", ru: 'Вернуться к дню: закрывает список', en: 'Back to the day: closes the list' } },
          ],
        },
      ],
      tips: [
        { uz: "Komissiya imzolarini har safar yozish shart emas: shu kompyuterda oxirgi yozilgan ismlar keyingi yozuvga o'zi tushadi.", ru: 'Подписи комиссии не нужно вводить каждый раз: последние имена на этом компьютере подставляются сами.', en: "You don't retype the commission each time: the last names typed on this computer are filled in." },
        { uz: "«Chop etish» va CSV faqat tanlangan kunda yozuv bo'lsa ishlaydi.", ru: '«Печать» и CSV работают, только если в выбранном дне есть записи.', en: 'Print and CSV work only when the selected day has records.' },
      ],
    },
    {
      id: 'dg-sample',
      href: '/degustatsiya',
      title: { uz: 'Sutkalik sinama jurnali', ru: 'Журнал суточных проб', en: 'Daily food samples' },
      where: { uz: "Oshxona jurnali (Brakeraj) → «Sutkalik sinama» tabi", ru: 'Журнал кухни (Бракераж) → вкладка «Суточная проба»', en: 'Kitchen journal (Brakerage) → Daily samples tab' },
      intro: {
        uz: "Har bir taomdan sinama olinib, belgilab sovutgichda 48 soat saqlanadi. Jadval brakeraj jurnali bilan bir xil ishlaydi: yashil qatorni to'ldirib «Qo'shish»ni bosasiz, tuzatish — katakni bosib qayta yozish.",
        ru: 'От каждого блюда отбирается проба, маркируется и хранится в холодильнике 48 часов. Таблица работает так же, как журнал бракеража: заполните зелёную строку и нажмите «Добавить», исправление — щёлкнуть ячейку и переписать.',
        en: 'A sample of every dish is taken, labelled and kept in the fridge for 48 hours. The sheet works like the brakerage journal: fill the green row and click Add; to fix, click the cell and retype.',
      },
      steps: [
        { uz: "«+ Sinama qo'shish»ni bosing, taom nomini yozing. Sinama olingan vaqt hozirgi vaqt bilan to'lib turadi.", ru: 'Нажмите «+ Добавить пробу», впишите блюдо. Время отбора заполнено текущим временем.', en: "Click '+ Add sample' and enter the dish. The sampling time is pre-filled with the current time." },
        { uz: "Miqdor, sovutgichga qo'yilgan vaqt, sovutgich harorati, idish holati va saqlash muddatini yozing — maydonda tayyor variantlar chiqadi.", ru: 'Впишите массу, время в холодильник, температуру холодильника, состояние посуды и срок хранения — в поле появляются готовые варианты.', en: 'Enter the weight, time into the fridge, fridge temperature, container state and keep-for period; the field offers ready options.' },
        { uz: "O'ngga surib xulosa, mas'ul shaxs va imzoni yozing, «Qo'shish»ni bosing.", ru: 'Прокрутите вправо, впишите заключение, ответственного и подпись и нажмите «Добавить».', en: "Scroll right, enter the verdict, the responsible person and signature, then click Add." },
      ],
      shots: [
        {
          src: img('sample'),
          caption: { uz: 'Sutkalik sinama jurnali', ru: 'Журнал суточных проб', en: 'Daily samples journal' },
          pins: [
            { n: 1, x: 29.6, y: 48.9, text: { uz: "Sinama olingan taom", ru: "Блюдо, из которого взята проба", en: "The dish the sample was taken from" } },
            { n: 2, x: 41.8, y: 48.9, text: { uz: 'Sinama olingan vaqt', ru: 'Время отбора пробы', en: 'Sampling time' } },
            { n: 3, x: 50.7, y: 48.9, text: { uz: 'Sinama miqdori (gramm)', ru: 'Масса пробы (г)', en: 'Sample weight (g)' } },
            { n: 4, x: 60.1, y: 48.9, text: { uz: "Sovutgichga qo'yilgan vaqt", ru: 'Время помещения в холодильник', en: 'Time into the fridge' } },
            { n: 5, x: 69.6, y: 48.9, text: { uz: 'Sovutgich harorati (°C)', ru: 'Температура холодильника (°C)', en: 'Fridge temperature (°C)' } },
            { n: 6, x: 82.9, y: 48.9, text: { uz: 'Idish holati va markirovkasi', ru: 'Состояние посуды и маркировка', en: 'Container state and labelling' } },
            { n: 7, x: 96.8, y: 41.1, text: { uz: "Saqlash muddati (48 soat); o'ngroqda xulosa, mas'ul shaxs, imzo, izoh", ru: 'Срок хранения (48 часов); правее — заключение, ответственный, подпись, примечание', en: 'Keep for (48 hours); further right: verdict, responsible, signature, notes' } },
          ],
        },
      ],
      tips: [],
    },
    {
      id: 'dg-firstaid',
      href: '/first-aid',
      title: { uz: 'Birinchi tibbiy yordam jurnali', ru: 'Журнал первой медицинской помощи', en: 'First aid journal' },
      where: { uz: 'Menyu → Birinchi yordam jurnali (/first-aid)', ru: 'Меню → Журнал первой помощи (/first-aid)', en: 'Menu → First aid journal (/first-aid)' },
      intro: {
        uz: "Hamshiraga murojaat qilgan har bir xodim yoziladi: nima bilan kelgani, ko'rik natijasi (bosim, puls, harorat), ko'rsatilgan yordam va natija — ishga ruxsat, ishdan ozod qilish yoki tibbiy muassasaga yuborish.",
        ru: 'Записывается каждый сотрудник, обратившийся к медсестре: жалоба, результат осмотра (давление, пульс, температура), оказанная помощь и итог — допуск к работе, освобождение или направление в медучреждение.',
        en: 'Every employee who came to the nurse is recorded: the complaint, the check (pressure, pulse, temperature), the aid given and the outcome: back to work, released from work or sent to a clinic.',
      },
      steps: [
        { uz: "«+ Murojaat qo'shish»ni bosing. Vaqt hozirgi vaqt bilan to'lib turadi.", ru: 'Нажмите «+ Добавить обращение». Время заполнено текущим.', en: "Click '+ Add visit'. The time is pre-filled with now." },
        { uz: "Xodimning F.I.Sh.ini yozing, bo'linma va lavozimni ro'yxatdan tanlang.", ru: 'Впишите ФИО сотрудника, выберите подразделение и должность из списка.', en: 'Enter the employee name, pick the department and position from the list.' },
        { uz: "Murojaat sababini va hamshira ko'rigini yozing (masalan: А/Б 120/80, пульс 76, ҳарорат 36.6).", ru: 'Впишите жалобу и результат осмотра (например: А/Д 120/80, пульс 76, температура 36.6).', en: 'Enter the complaint and the check (e.g. BP 120/80, pulse 76, temperature 36.6).' },
        { uz: "O'ngga surib ko'rsatilgan yordam va natijani yozing (tayyor variantlar: ishga ruxsat / ishdan ozod / muassasaga yuborildi), imzolarni qo'yib «Qo'shish»ni bosing.", ru: 'Прокрутите вправо, впишите оказанную помощь и итог (готовые варианты: допущен / освобождён / направлен), подписи и нажмите «Добавить».', en: 'Scroll right, enter the aid and the outcome (ready options: back to work / released / sent to clinic), the signatures, then click Add.' },
      ],
      shots: [
        {
          src: img('firstaid'),
          caption: { uz: 'Birinchi yordam jurnali — yangi murojaat', ru: 'Журнал первой помощи — новое обращение', en: 'First aid journal — new visit' },
          pins: [
            { n: 1, x: 25.1, y: 25.8, text: { uz: "Yangi murojaat: yashil qatorga o'tkazadi", ru: 'Новое обращение: переводит в зелёную строку', en: 'New visit: jumps to the green row' } },
            { n: 2, x: 25.9, y: 40.9, text: { uz: 'Murojaat vaqti', ru: 'Время обращения', en: 'Time of the visit' } },
            { n: 3, x: 37.8, y: 40.9, text: { uz: 'Xodimning F.I.Sh.', ru: 'ФИО сотрудника', en: 'Employee name' } },
            { n: 4, x: 50.6, y: 40.9, text: { uz: "Bo'linma va lavozim — ro'yxatdan tanlanadi", ru: 'Подразделение и должность — выбираются из списка', en: 'Department and position, picked from a list' } },
            { n: 5, x: 73.4, y: 40.9, text: { uz: 'Murojaat sababi / shikoyat', ru: 'Причина обращения / жалоба', en: 'Reason / complaint' } },
            { n: 6, x: 90.0, y: 40.9, text: { uz: "Hamshira ko'rigi: bosim, puls, harorat; o'ngroqda yordam, natija va imzolar", ru: 'Осмотр медсестры: давление, пульс, температура; правее — помощь, итог и подписи', en: "Nurse's check: pressure, pulse, temperature; further right: aid, outcome, signatures" } },
          ],
        },
      ],
      tips: [
        { uz: "Hamshira imzosi shu kompyuterda eslab qolinadi — keyingi murojaatga o'zi tushadi.", ru: 'Подпись медсестры запоминается на этом компьютере и подставляется в следующее обращение.', en: "The nurse's signature is remembered on this computer and filled into the next visit." },
      ],
    },
    {
      id: 'dg-drivers',
      href: '/drivers-medical',
      title: { uz: "Haydovchilarning reys oldi ko'rigi", ru: 'Предрейсовый медосмотр водителей', en: "Drivers' pre-trip check" },
      where: { uz: "Menyu → Haydovchilar ko'rigi (/drivers-medical)", ru: 'Меню → Медосмотр водителей (/drivers-medical)', en: "Menu → Drivers' check (/drivers-medical)" },
      intro: {
        uz: "Har bir haydovchi reysdan oldin tekshiriladi: shikoyati, puls, harorat, bosim va nafasdagi alkogol. Haydovchilar ro'yxati «Medosmotr»dan olinadi — lavozimi «водитель» yoki «Ҳайдовчи» bo'lgan xodimlar. Jadval tagida bugun hali tekshirilmagan haydovchilar ko'rinib turadi.",
        ru: 'Каждый водитель проверяется перед рейсом: жалобы, пульс, температура, давление и алкоголь в выдохе. Список водителей берётся из «Медосмотра» — сотрудники с должностью «водитель» или «Ҳайдовчи». Под таблицей видны водители, ещё не проверенные сегодня.',
        en: "Every driver is checked before the trip: complaints, pulse, temperature, blood pressure and breath alcohol. The drivers list comes from Medical exams (staff whose position is 'водитель' or 'Ҳайдовчи'). Under the sheet you see the drivers not yet checked today.",
      },
      steps: [
        { uz: "Pastdagi «Bugun hali tekshirilmagan haydovchilar» ro'yxatidan haydovchi ismini bosing — u yashil qatorga tushadi. Yoki yashil qatordagi ro'yxatdan tanlang.", ru: 'Нажмите имя в списке «Ещё не проверены» внизу — оно попадёт в зелёную строку. Или выберите из списка в зелёной строке.', en: "Click a name in 'Not checked yet' below; it goes into the green row. Or pick from the list in the green row." },
        { uz: "Shikoyatlar (yo'q bo'lsa «йўқ»), puls, harorat va bosimni yozing.", ru: 'Впишите жалобы (если нет — «йўқ»), пульс, температуру и давление.', en: "Enter complaints ('йўқ' if none), pulse, temperature and blood pressure." },
        { uz: "Alkogol: «Aniqlanmadi» yoki «Aniqlandi»; xulosa: «Sog'lom, reysga ruxsat» yoki «Reysga ruxsat yo'q». Ruxsat berilmagan qator qizil bo'ladi.", ru: 'Алкоголь: «Не обнаружен» или «Обнаружен»; заключение: «Здоров, допущен» или «Не допущен». Строка недопущенного — красная.', en: "Alcohol: 'Not detected' or 'Detected'; result: 'Fit, cleared' or 'Not cleared'. A not-cleared row turns red." },
        { uz: "O'ngga surib izoh va imzolarni yozing, «Qo'shish»ni bosing. Tekshirilgan haydovchi pastdagi ro'yxatdan o'zi chiqib ketadi.", ru: 'Прокрутите вправо, впишите примечание и подписи и нажмите «Добавить». Проверенный водитель сам уходит из списка внизу.', en: 'Scroll right, enter the note and signatures and click Add. The checked driver drops off the list below.' },
      ],
      shots: [
        {
          src: img('drivers'),
          caption: { uz: "Haydovchilar ko'rigi va tekshirilmaganlar ro'yxati", ru: 'Медосмотр водителей и список непроверенных', en: "Drivers' check and the not-checked list" },
          pins: [
            { n: 1, x: 31.2, y: 38.8, text: { uz: "Haydovchi — Medosmotrdagi haydovchilar ro'yxatidan", ru: 'Водитель — из списка водителей в Медосмотре', en: 'Driver, from the drivers list in Medical exams' } },
            { n: 2, x: 45.7, y: 38.8, text: { uz: "Haydovchi aytgan shikoyat (bo'lmasa «yo'q» deb yozing)", ru: "Жалобы водителя (если нет — пишите «нет»)", en: "The driver's complaints (write 'none' if none)" } },
            { n: 3, x: 62.4, y: 38.8, text: { uz: 'Puls, tana harorati, arterial bosim', ru: 'Пульс, температура тела, давление', en: 'Pulse, body temperature, blood pressure' } },
            { n: 4, x: 80.7, y: 38.8, text: { uz: 'Nafasdagi alkogol: aniqlanmadi / aniqlandi', ru: 'Алкоголь в выдохе: не обнаружен / обнаружен', en: 'Breath alcohol: not detected / detected' } },
            { n: 5, x: 93.5, y: 38.8, text: { uz: "Xulosa: reysga ruxsat bor / yo'q", ru: 'Заключение: допущен / не допущен', en: 'Result: cleared / not cleared' } },
            { n: 6, x: 45, y: 49.4, text: { uz: "Bugun hali tekshirilmagan haydovchilar soni (bosib ochiladi)", ru: 'Сколько водителей ещё не проверено сегодня (раскрывается нажатием)', en: 'How many drivers are not checked yet today (click to open)' } },
            { n: 7, x: 30.5, y: 54.5, text: { uz: "Ismni bosing — yashil qatorga tushadi", ru: 'Нажмите имя — попадёт в зелёную строку', en: 'Click a name to put it in the green row' } },
          ],
        },
      ],
      tips: [
        { uz: "Yangi haydovchi ro'yxatda bo'lmasa: «Medosmotr»da uni lavozimi «водитель» deb qo'shing — u shu ro'yxatga o'zi tushadi.", ru: 'Если нового водителя нет в списке: добавьте его в «Медосмотре» с должностью «водитель» — он появится здесь сам.', en: "If a new driver is missing, add them in Medical exams with the position 'водитель'; they then appear here automatically." },
      ],
    },
    {
      id: 'dg-medos',
      href: '/medosmotr',
      title: { uz: "Medosmotr — xodimlarning davriy tibbiy ko'rigi", ru: 'Медосмотр — периодический осмотр сотрудников', en: 'Medical exams — periodic staff check-ups' },
      where: { uz: "Menyu → Medosmotr (/medosmotr)", ru: 'Меню → Медосмотр (/medosmotr)', en: 'Menu → Medosmotr (/medosmotr)' },
      intro: {
        uz: "Har bir xodim 6 oyda bir marta tibbiy ko'rikdan o'tadi. Oxirgi ko'rik sanasidan keyingi ko'rik sanasi va holat o'zi hisoblanadi: 5 oy o'tganda qator och qizil bo'ladi («Muddati yaqin»), 6 oy o'tganda to'q qizil («Muddati o'tgan») bo'lib ro'yxat boshiga chiqadi. Sahifa ochilganda «E'tibor kerak» — muddati o'tgan, muddati yaqin va sanasiz xodimlar ko'rinadi.",
        ru: 'Каждый сотрудник проходит осмотр раз в 6 месяцев. По дате последнего осмотра сами считаются дата следующего и статус: через 5 месяцев строка становится светло-красной («Срок близко»), через 6 — ярко-красной («Просрочен») и поднимается в начало списка. При открытии показываются «Требуют внимания» — просроченные, со сроком на исходе и без даты.',
        en: "Every employee has a check-up every 6 months. From the last exam date the next date and status are calculated: after 5 months the row turns light red ('Due soon'), after 6 months bright red ('Overdue') and moves to the top of the list. The page opens on 'Needs attention': overdue, due soon and undated staff.",
      },
      steps: [
        { uz: "Yuqoridagi rangli kartani bosing — ro'yxat shu holat bo'yicha filtrlanadi; «Hammasi» — barcha xodimlar.", ru: 'Нажмите цветную карточку вверху — список отфильтруется по статусу; «Все» — все сотрудники.', en: "Click a coloured card at the top to filter by status; 'All' shows everyone." },
        { uz: "Xodim boshqa kuni ko'rikdan o'tgan bo'lsa, «Охирги кўрик санаси» katagidagi kalendar belgisini bosib, kerakli kunni tanlang (o'tgan yoki kelgusi kun bo'lishi mumkin) — sana darhol saqlanadi. Keyingi ko'rik, qolgan vaqt va qator rangi aynan shu sanadan qayta hisoblanadi. Sanani qo'lda ham yozish mumkin: to'liq yozilgach saqlanadi.", ru: 'Если сотрудник прошёл осмотр в другой день, нажмите значок календаря в ячейке «Охирги кўрик санаси» и выберите нужный день (прошедший или будущий) — дата сохраняется сразу. Следующий осмотр, оставшееся время и цвет строки пересчитываются именно от этой даты. Дату можно и ввести вручную: она сохранится, когда будет введена полностью.', en: "If the employee was examined on another day, click the calendar icon in the 'Охирги кўрик санаси' cell and pick the day you need (past or future): it is saved at once, and the next exam, time left and row colour are recalculated from that date. You can also type the date; it is saved once it is complete." },
        { uz: "Yangi xodim: «+ Xodim qo'shish» → yashil qatorda F.I.O., bo'linma, lavozim va oxirgi ko'rik sanasini yozing. Lavozimi «водитель» yoki «Ҳайдовчи» bo'lsa, u haydovchilar ko'rigi ro'yxatiga o'zi tushadi.", ru: 'Новый сотрудник: «+ Добавить сотрудника» → в зелёной строке ФИО, подразделение, должность и дата последнего осмотра. Если должность «водитель» или «Ҳайдовчи», он сам попадёт в список предрейсового осмотра.', en: "New employee: '+ Add employee' → in the green row enter name, department, position and last exam date. If the position is 'водитель' or 'Ҳайдовчи', they join the drivers' check list automatically." },
        { uz: "Ro'yxatni chop etish: «Chop etish» → ochilgan oynada holatni (muddati o'tgan, muddati yaqin, yashil, sanasiz) va bo'linmani tanlang, chop etiladigan xodimlarni belgilang (hammasi kerak bo'lsa — «Hammasini belgilash»), so'ng «Chop etish (N ta)»ni bosing. Faqat belgilanganlar chop etiladi; Ctrl+P ham shu oynani ochadi.", ru: 'Печать списка: «Печать» → в окне выберите статус (просрочен, срок близко, зелёные, без даты) и подразделение, отметьте, кого печатать (всех — «Отметить всех»), и нажмите «Печать (N)». Печатаются только отмеченные; Ctrl+P открывает это же окно.', en: "Printing: click Print, choose statuses (overdue, due soon, green, no date) and department in the window, tick whom to print (or 'Tick all'), then click Print (N). Only ticked people are printed; Ctrl+P opens the same window." },
        { uz: "Ishdan ketgan xodimni o'ngdagi «O'chirish» bilan ro'yxatdan olib tashlang.", ru: 'Уволившегося сотрудника уберите кнопкой «Удалить» справа.', en: "Remove an employee who left with 'Delete' on the right." },
      ],
      shots: [
        {
          src: img('medos'),
          caption: { uz: "Medosmotr — holat kartalari va ro'yxat", ru: 'Медосмотр — карточки статусов и список', en: 'Medical exams — status cards and list' },
          pins: [
            { n: 1, x: 27.1, y: 18.8, text: { uz: "Faqat chora ko'rish kerak bo'lganlarni ko'rsatadi: muddati o'tgan, muddati yaqin va sanasiz xodimlar", ru: 'Показывает только тех, по кому нужно действовать: просроченные, со сроком на исходе и без даты', en: 'Shows only those who need action: overdue, due soon and undated staff' } },
            { n: 2, x: 43, y: 18.8, text: { uz: "To'q qizil — 6 oydan ko'p o'tgan xodimlar; bosilsa faqat ular qoladi", ru: 'Ярко-красный — прошло больше 6 месяцев; нажмите, чтобы оставить только их', en: 'Bright red: more than 6 months passed; click to list only them' } },
            { n: 3, x: 58.9, y: 18.8, text: { uz: "Och qizil — 5 oy o'tgan, ko'rikka yozish vaqti; bosilsa faqat ular qoladi", ru: 'Светло-красный — прошло 5 месяцев, пора записывать на осмотр; нажмите, чтобы оставить только их', en: 'Light red: 5 months passed, time to book the exam; click to list only them' } },
            { n: 4, x: 90.7, y: 18.8, text: { uz: "Filtrni bekor qilib barcha xodimlarni ko'rsatadi", ru: 'Сбрасывает фильтр и показывает всех сотрудников', en: 'Clears the filter and shows every employee' } },
            { n: 5, x: 37.1, y: 27, text: { uz: "Ro'yxatni xodim ismi bo'yicha qisqartiradi", ru: 'Сужает список по имени сотрудника', en: "Narrows the list by the employee's name" } },
            { n: 6, x: 60.9, y: 27, text: { uz: "Faqat tanlangan bo'linma xodimlarini qoldiradi: sex, oshxona, logistika, AUP", ru: 'Оставляет сотрудников выбранного подразделения: цех, кухня, логистика, АУП', en: 'Keeps only the chosen department: shop, kitchen, logistics, admin' } },
            { n: 7, x: 72.1, y: 27, text: { uz: "Yangi xodim uchun bo'sh yashil qatorga olib boradi; yonidagi «Chop etish» kimni chop etishni tanlash oynasini ochadi, «Excel» — jurnallarni yuklab oladi", ru: 'Переводит к пустой зелёной строке в конце — туда вписывается новый сотрудник; рядом печать и Excel', en: 'Jumps to the empty green row at the end where a new employee is entered; next to it Print and Excel' } },
            { n: 8, x: 74, y: 40.1, text: { uz: "Kalendar belgisini bosib ko'rik kunini tanlang — darhol saqlanadi va rang qayta hisoblanadi", ru: 'Нажмите значок календаря и выберите день осмотра — сохраняется сразу, цвет пересчитывается', en: 'Click the calendar icon and pick the exam day: it is saved at once and the colour is recalculated' } },
            { n: 9, x: 80.4, y: 41.6, text: { uz: "Keyingi ko'rikkacha qolgan vaqt (oy va kun), belgilangan sanadan o'zi hisoblanadi; muddat o'tgan bo'lsa qancha o'tib ketgani qizil bilan yoziladi", ru: 'Сколько осталось до следующего осмотра (мес. и дни), считается от заданной даты; если срок прошёл — красным, на сколько просрочено', en: 'Time left until the next exam (months and days), counted from the set date; once overdue, how long overdue in red' } },
          ],
        },
        {
          src: img('medos-right'),
          caption: { uz: "«Muddati yaqin» kartasi bosilgan, ro'yxatning o'ng qismi — holat va amallar", ru: 'Нажата карточка «Срок близко», правая часть списка — статус и действия', en: "'Due soon' card selected, right side of the list: status and actions" },
          pins: [
            { n: 1, x: 29.3, y: 34.6, text: { uz: "Keyingi ko'rik sanasi (oxirgi ko'rik + 6 oy)", ru: 'Дата следующего осмотра (последний + 6 месяцев)', en: 'Next exam date (last exam + 6 months)' } },
            { n: 2, x: 40.4, y: 41.6, text: { uz: "Holati: «Muddati yaqin» — och qizil, «Muddati o'tgan» — to'q qizil; qator rangi ham shunga mos", ru: 'Статус: «Срок близко» — светло-красный, «Просрочен» — ярко-красный; цвет строки такой же', en: "Status: 'Due soon' light red, 'Overdue' bright red; the row has the same colour" } },
            { n: 3, x: 62.1, y: 34.6, text: { uz: "Bosim (А/Д), xulosa (tayyor variantlar bor) va imzolar", ru: 'Давление (А/Д), заключение (есть готовые варианты) и подписи', en: 'Pressure, conclusion (ready options) and signatures' } },
            { n: 4, x: 94.9, y: 41.6, text: { uz: "O'chirish: xodimni ro'yxatdan olib tashlaydi", ru: 'Удалить: убирает сотрудника из списка', en: 'Delete: removes the employee from the list' } },
          ],
        },
      ],
      tips: [
        { uz: "Hamshira imzosi bir marta yozilsa, shu kompyuterda keyingi qatorlarga o'zi tushadi.", ru: 'Подпись медсестры, введённая один раз, подставляется в следующие строки на этом компьютере.', en: "Once typed, the nurse's signature is filled into the next rows on this computer." },
      ],
    },
    {
      id: 'dg-settings',
      href: '/settings?tab=chairmen',
      title: { uz: 'Raislar va imzolar sozlamalari', ru: 'Настройки председателей и подписей', en: 'Chairmen and signatures settings' },
      where: { uz: "Menyu pastida → Raislar & Imzolar sozlamalari", ru: 'Внизу меню → Настройки председателей', en: 'Bottom of the menu → Chairmen settings' },
      intro: {
        uz: "Brakeraj komissiyasi raislari ro'yxati. «Asosiy rais» deb belgilangan rais brakeraj jurnalidagi «Komissiya raisi» ustuniga yangi yozuvda o'zi yoziladi. O'zgarishlar faqat «Saqlash» bosilgandan keyin kuchga kiradi.",
        ru: 'Список председателей бракеражной комиссии. Председатель с отметкой «Основной» сам подставляется в столбец «Председатель комиссии» новой записи журнала. Изменения вступают в силу только после «Сохранить».',
        en: "The brakerage commission chairmen. The one marked 'Main chairman' is filled into the 'Commission chairman' column of a new journal record. Changes apply only after you click Save.",
      },
      steps: [
        { uz: "«Янги Раис Қўшиш» bilan rais qo'shing, F.I.Sh. va lavozimini yozing.", ru: 'Добавьте председателя кнопкой «Новый председатель», впишите ФИО и должность.', en: "Add a chairman with 'New chairman' and enter the name and position." },
        { uz: "Kerakli raisni «Асосий қилиш» bilan asosiy qiling — boshqasidan bu belgi o'zi olinadi.", ru: 'Сделайте нужного основным кнопкой «Сделать основным» — у другого отметка снимется сама.', en: "Make one the main chairman with 'Make main'; the mark moves from the other one." },
        { uz: "Faksimile imzo rasmini (PNG/JPG) yuklang, so'ng «Sozlamalarni Saqlash»ni bosing.", ru: 'Загрузите изображение подписи (PNG/JPG), затем нажмите «Сохранить настройки».', en: "Upload the signature image (PNG/JPG), then click 'Save settings'." },
      ],
      shots: [
        {
          src: img('settings'),
          caption: { uz: 'Brakeraj komissiyasi raislari', ru: 'Председатели бракеражной комиссии', en: 'Brakerage commission chairmen' },
          pins: [
            { n: 1, x: 82.8, y: 37.0, text: { uz: "Yangi rais qo'shish", ru: 'Добавить председателя', en: 'Add chairman' } },
            { n: 2, x: 43.5, y: 47.3, text: { uz: "Asosiy rais — jurnalga o'zi yoziladi", ru: 'Основной председатель — подставляется в журнал', en: 'Main chairman, filled into the journal' } },
            { n: 3, x: 44.7, y: 55.7, text: { uz: "Raisning F.I.Sh. (majburiy)", ru: 'ФИО председателя (обязательно)', en: "Chairman's name (required)" } },
            { n: 4, x: 73.1, y: 55.7, text: { uz: 'Lavozimi', ru: 'Должность', en: 'Position' } },
            { n: 5, x: 79.0, y: 68.1, text: { uz: "Imzo rasmini almashtirish; yonida o'chirish", ru: 'Заменить изображение подписи; рядом — удалить', en: 'Replace the signature image; delete next to it' } },
            { n: 6, x: 82.4, y: 84.7, text: { uz: "Raislar ro'yxatini saqlaydi — asosiy rais brakeraj jurnaliga va chop etilgan varaqqa o'zi qo'yiladi", ru: "Сохраняет список председателей — основной сам ставится в журнал бракеража и на распечатку", en: "Saves the chairs list; the main chair is filled into the brakerage journal and printout" } },
          ],
        },
      ],
      tips: [
        { uz: "Ro'yxatda kamida bitta rais qolishi kerak — oxirgisini o'chirib bo'lmaydi.", ru: 'В списке должен остаться хотя бы один председатель — последнего удалить нельзя.', en: 'At least one chairman must stay; the last one cannot be deleted.' },
      ],
    },
    {
      id: 'dg-chat',
      href: '/chat?group=kitchen_supply',
      title: { uz: 'Oshxona chati', ru: 'Чат кухни', en: 'Kitchen chat' },
      where: { uz: 'Menyu → Aloqa → Oshxona Chati', ru: 'Меню → Связь → Чат кухни', en: 'Menu → Communication → Kitchen chat' },
      intro: {
        uz: "Oshxona va Ta'minot guruhi — kunlik oziq-ovqat va menyu ta'minoti bo'yicha yozishma. «Umumiy E'lonlar»da rahbariyatning rasmiy e'lonlari keladi; «Xodimlar» tabida alohida xodimga shaxsiy yozish mumkin.",
        ru: 'Группа «Кухня и снабжение» — переписка по ежедневному снабжению продуктами и меню. В «Общих объявлениях» — официальные объявления руководства; на вкладке «Сотрудники» можно написать сотруднику лично.',
        en: "The Kitchen & Supply group is for daily food and menu supply. General announcements carries official notices from management; on the Staff tab you can message a person directly.",
      },
      steps: [
        { uz: "Guruhni tanlang, pastdagi maydonga xabarni yozib «Yuborish»ni bosing.", ru: 'Выберите группу, напишите сообщение в поле внизу и нажмите «Отправить».', en: "Pick the group, type the message in the box at the bottom and click Send." },
        { uz: "Rasm yuborish uchun qisqich belgisini bosing.", ru: 'Чтобы отправить фото, нажмите скрепку.', en: 'Click the paper clip to send a photo.' },
      ],
      shots: [
        {
          src: img('chat'),
          caption: { uz: 'Oshxona & Ta\'minot guruhi', ru: 'Группа «Кухня и снабжение»', en: 'Kitchen & Supply group' },
          pins: [
            { n: 1, x: 26.7, y: 19.3, text: { uz: 'Xodimlar: shaxsiy yozishma', ru: 'Сотрудники: личная переписка', en: 'Staff: direct messages' } },
            { n: 2, x: 38.8, y: 19.3, text: { uz: "Bo'lim guruhlari ro'yxatiga o'tadi", ru: "Переход к списку групп отделов", en: "Switches to the department groups" } },
            { n: 3, x: 28.8, y: 34.4, text: { uz: "Oshxona & Ta'minot guruhi", ru: 'Группа «Кухня и снабжение»', en: 'Kitchen & Supply group' } },
            { n: 4, x: 77.9, y: 13.6, text: { uz: "Barcha xabarlarni o'qildi qilish", ru: 'Отметить все как прочитанные', en: 'Mark all as read' } },
            { n: 5, x: 50.0, y: 93.7, text: { uz: "Xabarga rasm qo'shadi", ru: "Прикрепляет фото к сообщению", en: "Adds a photo to the message" } },
            { n: 6, x: 70.5, y: 93.7, text: { uz: "Xabarni shu yerga yozing — u tanlangan xodim yoki guruhga ketadi", ru: "Пишите сообщение здесь — оно уйдёт выбранному сотруднику или группе", en: "Type here; it goes to the selected person or group" } },
            { n: 7, x: 93.3, y: 93.9, text: { uz: "Xabarni yuboradi; u suhbatda darhol ko'rinadi", ru: "Отправляет сообщение; оно сразу видно в переписке", en: "Sends the message; it appears in the conversation at once" } },
          ],
        },
      ],
      tips: [],
    },
  ],
}
