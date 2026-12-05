'use client'

import React, { useEffect, useMemo, useState } from 'react'
import JournalPage, { nowTime, type JournalConfig, type JournalTexts } from './JournalPage'
import { useLanguage } from '@/components/providers/LanguageProvider'

type T = (uz: string, ru: string, en: string) => string

export function useJournalTexts(): { t: T; texts: JournalTexts } {
  const { formatDual } = useLanguage()
  const t: T = formatDual
  const texts = useMemo<JournalTexts>(
    () => ({
      today: t('Bugun', 'Сегодня', 'Today'),
      prev: t('Oldingi kun', 'Предыдущий день', 'Previous day'),
      next: t('Keyingi kun', 'Следующий день', 'Next day'),
      days: t('Barcha kunlar', 'Все дни', 'All days'),
      backToDay: t('Kunga qaytish', 'Вернуться к дню', 'Back to the day'),
      save: t('Saqlash', 'Сохранить', 'Save'),
      saving: t('Saqlanmoqda…', 'Сохранение…', 'Saving…'),
      cancel: t('Bekor qilish', 'Отмена', 'Cancel'),
      edit: t('Tahrirlash', 'Изменить', 'Edit'),
      remove: t("O'chirish", 'Удалить', 'Delete'),
      confirmRemove: t("Bu yozuvni o'chirasizmi?", 'Удалить эту запись?', 'Delete this record?'),
      print: t('Chop etish', 'Печать', 'Print'),
      exportCsv: t('Faylga yuklash (CSV)', 'Скачать (CSV)', 'Download (CSV)'),
      exportExcel: t('Excel', 'Excel', 'Excel'),
      required: t("to'ldirilishi shart", 'обязательно', 'required'),
      loading: t('Yuklanmoqda…', 'Загрузка…', 'Loading…'),
      loadError: t("Ma'lumotni yuklab bo'lmadi", 'Не удалось загрузить', 'Could not load'),
      retry: t('Qayta urinish', 'Повторить', 'Retry'),
      saved: t('Saqlandi', 'Сохранено', 'Saved'),
      removed: t("O'chirildi", 'Удалено', 'Deleted'),
      noDays: t("Hali yozuvlar yo'q", 'Записей пока нет', 'No records yet'),
      records: t('ta yozuv', 'записей', 'records'),
      editTitle: t('Yozuvni tahrirlash', 'Изменить запись', 'Edit record'),
      newTitle: t('Yangi yozuv', 'Новая запись', 'New record'),
      legacyFound: (n) =>
        t(
          `Bu kompyuterda bazaga yozilmagan ${n} ta eski yozuv bor. Ular faqat shu brauzerda saqlangan edi.`,
          `На этом компьютере ${n} старых записей, которые не были в базе (только в браузере).`,
          `${n} old records on this computer were never saved to the database (browser only).`
        ),
      legacyUpload: t("Bazaga ko'chirish", 'Перенести в базу', 'Move to database'),
      legacyDone: (ok, failed) =>
        t(
          `${ok} ta yozuv bazaga ko'chirildi${failed ? `, ${failed} tasi to'liq emas — shu kompyuterda qoldi` : ''}`,
          `Перенесено ${ok}${failed ? `, ${failed} неполных осталось на компьютере` : ''}`,
          `${ok} moved${failed ? `, ${failed} incomplete kept on this computer` : ''}`
        ),
      quickPicksEmpty: t("Hammasi tekshirildi", 'Все проверены', 'Everyone is checked'),
      sheet: {
        actions: t('Amal', 'Действие', 'Action'),
        add: t("Qo'shish", 'Добавить', 'Add'),
        adding: t('Saqlanmoqda…', 'Сохранение…', 'Saving…'),
        remove: t("O'chirish", 'Удалить', 'Delete'),
        required: t("to'ldirilishi shart", 'обязательно', 'required'),
        saveError: t('Saqlashda xatolik', 'Ошибка сохранения', 'Save error'),
        newRowHint: t(
          "Katakni bosib yozing — katakdan chiqqanda bazaga saqlanadi. Yangi yozuv uchun yashil qatorni to'ldirib «Qo'shish»ni bosing.",
          'Пишите прямо в ячейку — при выходе из ячейки сохраняется. Для новой записи заполните зелёную строку и нажмите «Добавить».',
          'Type in a cell — it is saved when you leave it. For a new record fill the green row and press Add.'
        ),
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [formatDual]
  )
  return { t, texts }
}

const verdict = (t: T) => [
  { value: 'APPROVED', label: t("Iste'molga ruxsat", 'Разрешено', 'Approved'), tone: 'good' as const },
  { value: 'REJECTED', label: t('Rad etildi', 'Отклонено', 'Rejected'), tone: 'bad' as const },
]

async function loadChairman(): Promise<Record<string, string>> {
  const res = await fetch('/api/settings')
  const data = await res.json()
  const setting = Array.isArray(data) ? data.find((s: any) => s.key === 'brakerage_chairmen') : null
  const list = setting?.value ? JSON.parse(setting.value) : []
  const ch = Array.isArray(list) ? list.find((c: any) => c.isDefault) || list[0] : null
  return ch?.name ? { chairmanSign: ch.name } : {}
}

// ------------------------------------------------------------------ 1. kitchen brakerage

const ORGANOLEPTIC = [
  'Ташқи кўриниши яхши, ўзига хос рангда, мазали, тўлиқ пишган.',
  'Ташқи кўриниши янги, ширали, табиий таъмда.',
  'Қуюқ, хушбўй ҳидли, гўшт ва сабзавотлар меъёрида пишган, тузи нормал.',
  'Бегона ҳид ва таъмсиз.',
]

export function BrakerageJournal() {
  const { t, texts } = useJournalTexts()
  const config = useMemo<JournalConfig>(
    () => ({
      id: 'brakerage',
      title: t('Oshxona brakeraj jurnali', 'Журнал бракеража кухни', 'Kitchen brakerage journal'),
      subtitle: t("Har bir taomni komissiya tatib ko'radi va baholaydi", 'Комиссия пробует и оценивает каждое блюдо', 'The commission tastes and rates every dish'),
      api: '/api/kitchen/brakerage',
      addLabel: t("Taom qo'shish", 'Добавить блюдо', 'Add dish'),
      emptyText: t("Bu kunga hali taom yozilmagan", 'На этот день блюд нет', 'No dishes for this day'),
      excelUrl: (date) => `/api/kitchen/brakerage/export?date=${date}`,
      rowClassName: (i) => (i.status === 'REJECTED' ? 'bg-red-50 dark:bg-red-950/20' : ''),
      loadDefaults: loadChairman,
      fields: [
        { key: 'prepTime', header: 'Тайёрланган вақт', width: '8rem', label: t('Tayyorlangan vaqt', 'Время приготовления', 'Prepared at'), type: 'time', required: true, initial: nowTime },
        { key: 'mealName', header: 'Таом номи', width: '14rem', label: t('Taom nomi', 'Блюдо', 'Dish'), type: 'text', required: true, wide: true },
        { key: 'organoleptic', header: 'Органолептик баҳо (ранги, ҳиди, таъми)', width: '20rem', label: t("Ko'rinishi, hidi, ta'mi", 'Внешний вид, запах, вкус', 'Look, smell, taste'), type: 'textarea', required: true, suggestions: ORGANOLEPTIC },
        { key: 'temperature', header: 'Ҳарорат (°C)', width: '7rem', label: t('Harorat', 'Температура', 'Temperature'), type: 'text', required: true, placeholder: '+80°C' },
        { key: 'status', header: 'Хулоса (истеъмолга рухсат)', width: '11rem', label: t('Xulosa', 'Заключение', 'Verdict'), type: 'choice', required: true, options: verdict(t), wide: true },
        { key: 'notes', header: 'Изоҳ', width: '12rem', label: t('Izoh', 'Примечание', 'Notes'), type: 'textarea' },
        { key: 'chairmanSign', header: 'Комиссия раиси', width: '11rem', label: t('Komissiya raisi', 'Председатель комиссии', 'Chairman'), type: 'text', remember: true },
        { key: 'qcInspectorSign', header: 'Сифат назоратчиси', width: '11rem', label: t('Sifat nazoratchisi', 'Контролёр качества', 'QC inspector'), type: 'text', remember: true },
        { key: 'member1Sign', header: 'Комиссия аъзоси', width: '11rem', label: t("Komissiya a'zosi 1", 'Член комиссии 1', 'Member 1'), type: 'text', remember: true },
        { key: 'member2Sign', header: 'Комиссия аъзоси', width: '11rem', label: t("Komissiya a'zosi 2", 'Член комиссии 2', 'Member 2'), type: 'text', remember: true },
        { key: 'medicalStaffSign', header: 'Тиббий ходим', width: '11rem', label: t('Tibbiy xodim', 'Медработник', 'Medical staff'), type: 'text', remember: true },
      ],
      summary: (i) => ({
        title: i.mealName,
        badge: i.status === 'REJECTED' ? { text: t('Rad etildi', 'Отклонено', 'Rejected'), tone: 'bad' } : { text: t("Ruxsat", 'Разрешено', 'Approved'), tone: 'good' },
        lines: [
          { label: t('Vaqt', 'Время', 'Time'), value: i.prepTime },
          { label: t('Harorat', 'Температура', 'Temperature'), value: i.temperature },
          { label: t("Ko'rinishi, hidi, ta'mi", 'Органолептика', 'Organoleptic'), value: i.organoleptic },
          { label: t('Izoh', 'Примечание', 'Notes'), value: i.notes },
          { label: t('Komissiya', 'Комиссия', 'Commission'), value: [i.chairmanSign, i.qcInspectorSign, i.member1Sign, i.member2Sign, i.medicalStaffSign].filter(Boolean).join(', ') },
        ],
      }),
      printTitle: 'Тайёр таомлар бракераж журнали',
      printColumns: [
        { label: 'Вақт', value: (i) => i.prepTime },
        { label: 'Таом номи', value: (i) => i.mealName },
        { label: 'Органолептик баҳо', value: (i) => i.organoleptic },
        { label: 'Ҳарорат', value: (i) => i.temperature },
        { label: 'Хулоса', value: (i) => (i.status === 'REJECTED' ? 'Рад этилди' : 'Истеъмолга рухсат') + (i.notes ? `. ${i.notes}` : '') },
        { label: 'Комиссия имзолари', value: (i) => [i.chairmanSign, i.qcInspectorSign, i.member1Sign, i.member2Sign, i.medicalStaffSign].filter(Boolean).join(', ') },
      ],
    }),
    [t]
  )
  return <JournalPage config={config} t={texts} />
}

// ------------------------------------------------------------------ 2. daily food samples (48 h)

export function FoodSampleJournal() {
  const { t, texts } = useJournalTexts()
  const config = useMemo<JournalConfig>(
    () => ({
      id: 'food-sample',
      title: t('Sutkalik sinama jurnali', 'Журнал суточных проб', 'Daily food samples'),
      subtitle: t("Har bir taomdan sinama olinib, 48 soat sovutgichda saqlanadi", 'Проба каждого блюда хранится 48 часов в холодильнике', 'A sample of every dish is kept 48 hours in the fridge'),
      api: '/api/kitchen/daily-sample',
      addLabel: t("Sinama qo'shish", 'Добавить пробу', 'Add sample'),
      emptyText: t('Bu kunga hali sinama yozilmagan', 'На этот день проб нет', 'No samples for this day'),
      fields: [
        { key: 'dishName', header: 'Таом номи', width: '14rem', label: t('Taom nomi', 'Блюдо', 'Dish'), type: 'text', required: true, wide: true },
        { key: 'sampleTime', header: 'Синама олинган вақт', width: '8rem', label: t('Sinama olingan vaqt', 'Время отбора', 'Sampled at'), type: 'time', required: true, initial: nowTime },
        { key: 'sampleWeight', header: 'Синама миқдори (г)', width: '8rem', label: t('Sinama miqdori', 'Масса пробы', 'Sample weight'), type: 'text', required: true, suggestions: ['100 гр'] },
        { key: 'fridgeTime', header: 'Совутгичга жойлаштирилган вақт', width: '9rem', label: t("Sovutgichga qo'yilgan vaqt", 'Время в холодильник', 'Into the fridge at'), type: 'time', required: true },
        { key: 'fridgeTemp', header: 'Совутгич ҳарорати (°C)', width: '8rem', label: t('Sovutgich harorati', 'Температура холодильника', 'Fridge temperature'), type: 'text', required: true, placeholder: '+4°C', hint: t("Termometrda ko'ringan qiymatni yozing", 'Запишите показание термометра', 'Write what the thermometer shows') },
        { key: 'containerCondition', header: 'Идиш ҳолати ва маркировкаси', width: '16rem', label: t('Idish holati', 'Состояние посуды', 'Container'), type: 'text', required: true, suggestions: ['Идиш тоза, дезинфекция қилинган, маркировка бор'], wide: true },
        { key: 'expiryTime', header: 'Сақлаш муддати', width: '9rem', label: t('Saqlash muddati', 'Срок хранения', 'Keep for'), type: 'text', required: true, suggestions: ['48 соат'] },
        { key: 'status', header: 'Хулоса', width: '10rem', label: t('Xulosa', 'Заключение', 'Verdict'), type: 'choice', required: true, options: verdict(t) },
        { key: 'responsiblePerson', header: 'Масъул шахс', width: '11rem', label: t("Mas'ul shaxs", 'Ответственный', 'Responsible'), type: 'text', required: true, remember: true },
        { key: 'signature', header: 'Имзо', width: '9rem', label: t('Imzo', 'Подпись', 'Signature'), type: 'text', remember: true },
        { key: 'notes', header: 'Изоҳ', width: '12rem', label: t('Izoh', 'Примечание', 'Notes'), type: 'textarea' },
      ],
      summary: (i) => ({
        title: i.dishName,
        badge: i.status === 'REJECTED' ? { text: t('Rad etildi', 'Отклонено', 'Rejected'), tone: 'bad' } : { text: t('Ruxsat', 'Разрешено', 'Approved'), tone: 'good' },
        lines: [
          { label: t('Sinama vaqti', 'Время отбора', 'Sampled'), value: `${i.sampleTime} · ${i.sampleWeight}` },
          { label: t('Sovutgich', 'Холодильник', 'Fridge'), value: `${i.fridgeTime} · ${i.fridgeTemp}` },
          { label: t('Saqlash muddati', 'Срок', 'Keep for'), value: i.expiryTime },
          { label: t('Idish', 'Посуда', 'Container'), value: i.containerCondition },
          { label: t("Mas'ul", 'Ответственный', 'Responsible'), value: i.responsiblePerson },
          { label: t('Izoh', 'Примечание', 'Notes'), value: i.notes },
        ],
      }),
      printTitle: 'Суткалик синамалар журнали',
      printColumns: [
        { label: 'Таом', value: (i) => i.dishName },
        { label: 'Синама вақти', value: (i) => i.sampleTime },
        { label: 'Миқдори', value: (i) => i.sampleWeight },
        { label: 'Идиш ҳолати', value: (i) => i.containerCondition },
        { label: 'Совутгич (вақт / ҳарорат)', value: (i) => `${i.fridgeTime} / ${i.fridgeTemp}` },
        { label: 'Сақлаш муддати', value: (i) => i.expiryTime },
        { label: 'Масъул / имзо', value: (i) => [i.responsiblePerson, i.signature].filter(Boolean).join(' / ') },
      ],
    }),
    [t]
  )
  return <JournalPage config={config} t={texts} />
}

// ------------------------------------------------------------------ 3. first aid

const DEPARTMENTS = ['Цех', 'Логистика', 'Ошхона', 'Омборхона', 'Маъмурият', 'Техник бўлим']
const POSITIONS = ['Оператор', 'Ҳайдовчи', 'Ошпаз', 'Сараловчи', 'Юкловчи', 'Уста', 'Механик']

export function FirstAidJournal() {
  const { t, texts } = useJournalTexts()
  const config = useMemo<JournalConfig>(
    () => ({
      id: 'first-aid',
      title: t('Birinchi tibbiy yordam jurnali', 'Журнал первой медицинской помощи', 'First aid journal'),
      subtitle: t("Xodimlarning hamshiraga murojaatlari va ko'rsatilgan yordam", 'Обращения сотрудников к медсестре и оказанная помощь', 'Employee visits to the nurse and the aid given'),
      api: '/api/first-aid',
      addLabel: t("Murojaat qo'shish", 'Добавить обращение', 'Add visit'),
      emptyText: t("Bu kunga murojaat yo'q", 'На этот день обращений нет', 'No visits on this day'),
      fields: [
        { key: 'time', header: 'Вақт', width: '7rem', label: t('Vaqt', 'Время', 'Time'), type: 'time', required: true, initial: nowTime },
        { key: 'employeeName', header: 'Ходимнинг Ф.И.Ш.', width: '14rem', label: t('Xodimning F.I.Sh.', 'Ф.И.О. сотрудника', 'Employee'), type: 'text', required: true, wide: true },
        { key: 'department', header: 'Бўлинма', width: '9rem', label: t("Bo'lim", 'Подразделение', 'Department'), type: 'select', options: DEPARTMENTS.map((d) => ({ value: d, label: d })) },
        { key: 'position', header: 'Лавозими', width: '9rem', label: t('Lavozimi', 'Должность', 'Position'), type: 'select', options: POSITIONS.map((d) => ({ value: d, label: d })) },
        { key: 'complaint', header: 'Мурожаат сабаби / шикоят', width: '14rem', label: t('Murojaat sababi', 'Жалоба', 'Complaint'), type: 'textarea', required: true },
        {
          key: 'nurseInspection', header: 'Ҳамшира кўриги натижаси (А/Б, пульс, ҳарорат)', width: '16rem',
          label: t("Hamshira ko'rigi: bosim, puls, harorat", 'Осмотр: давление, пульс, температура', 'Check: pressure, pulse, temperature'),
          type: 'textarea',
          required: true,
          placeholder: 'А/Б 120/80, пульс 76, ҳарорат 36.6',
          hint: t("O'lchangan qiymatlarni yozing", 'Запишите измеренные значения', 'Write the measured values'),
        },
        { key: 'aidProvided', header: 'Кўрсатилган ёрдам', width: '14rem', label: t("Ko'rsatilgan yordam", 'Оказанная помощь', 'Aid given'), type: 'textarea', required: true },
        {
          key: 'referralOrRelease', header: 'Тиббий муассасага юбориш / ишдан озод қилиш / ишга рухсат', width: '14rem',
          label: t('Natija', 'Итог', 'Outcome'),
          type: 'textarea',
          required: true,
          suggestions: ['Ишга рухсат берилди', 'Ишдан озод қилинди', 'Тиббий муассасага юборилди'],
        },
        { key: 'nurseSignature', header: 'Ҳамшира имзоси', width: '10rem', label: t('Hamshira imzosi', 'Подпись медсестры', 'Nurse signature'), type: 'text', remember: true },
        { key: 'employeeSignature', header: 'Ходим имзоси', width: '10rem', label: t('Xodim imzosi', 'Подпись сотрудника', 'Employee signature'), type: 'text' },
      ],
      summary: (i) => ({
        title: i.employeeName,
        lines: [
          { label: t('Vaqt', 'Время', 'Time'), value: i.time },
          { label: t("Bo'lim / lavozim", 'Подразделение / должность', 'Department / position'), value: [i.department, i.position].filter(Boolean).join(' / ') },
          { label: t('Murojaat sababi', 'Жалоба', 'Complaint'), value: i.complaint },
          { label: t("Ko'rik", 'Осмотр', 'Check'), value: i.nurseInspection },
          { label: t('Yordam', 'Помощь', 'Aid'), value: i.aidProvided },
          { label: t('Natija', 'Итог', 'Outcome'), value: i.referralOrRelease },
        ],
      }),
      printTitle: 'Биринчи тиббий ёрдам кўрсатиш журнали',
      printColumns: [
        { label: 'Вақт', value: (i) => i.time },
        { label: 'Ходимнинг Ф.И.Ш.', value: (i) => i.employeeName },
        { label: 'Лавозими / бўлинма', value: (i) => [i.position, i.department].filter(Boolean).join(' / ') },
        { label: 'Шикоят', value: (i) => i.complaint },
        { label: 'Ҳамшира кўриги', value: (i) => i.nurseInspection },
        { label: 'Кўрсатилган ёрдам', value: (i) => i.aidProvided },
        { label: 'Натижа', value: (i) => i.referralOrRelease },
        { label: 'Имзолар', value: (i) => [i.nurseSignature, i.employeeSignature].filter(Boolean).join(' / ') },
      ],
      legacy: {
        key: 'gp_first_aid_official_logs_2026',
        map: (o) =>
          o?.employeeName && o?.date
            ? {
                date: o.date,
                time: o.time,
                employeeName: o.employeeName,
                position: o.position,
                department: o.department,
                complaint: o.complaint,
                nurseInspection: o.nurseInspection,
                aidProvided: o.aidProvided,
                referralOrRelease: o.referralOrRelease,
                nurseSignature: o.nurseSignature,
                employeeSignature: o.employeeSignature,
              }
            : null,
      },
    }),
    [t]
  )
  return <JournalPage config={config} t={texts} />
}

// ------------------------------------------------------------------ 4. drivers' pre-trip check

async function loadDrivers(): Promise<string[]> {
  const res = await fetch('/api/medosmotr?isDriver=true')
  const json = await res.json()
  return Array.isArray(json.items) ? json.items.map((i: any) => String(i.fullName || '').trim()).filter(Boolean) : []
}

const legacyAlcohol = (v: string) => (/аниқланмади|не обнаруж|yo'q|йўқ/i.test(v) ? 'NOT_DETECTED' : /аниқланди|обнаруж/i.test(v) ? 'DETECTED' : '')
const legacyResult = (v: string) => (/рухсат/i.test(v) && !/йўқ|эмас|берилмади|нет/i.test(v) ? 'ALLOWED' : v ? 'NOT_ALLOWED' : '')

export function DriverExamJournal() {
  const { t, texts } = useJournalTexts()
  const [drivers, setDrivers] = useState<string[]>([])
  useEffect(() => {
    loadDrivers().then(setDrivers).catch(() => setDrivers([]))
  }, [])

  const config = useMemo<JournalConfig>(
    () => ({
      id: 'drivers-medical',
      title: t("Haydovchilarning reys oldi tibbiy ko'rigi", 'Предрейсовый медосмотр водителей', "Drivers' pre-trip check"),
      subtitle: t("Har bir haydovchi reysdan oldin tekshiriladi", 'Каждый водитель проверяется перед рейсом', 'Every driver is checked before the trip'),
      api: '/api/drivers-medical',
      addLabel: t("Ko'rik qo'shish", 'Добавить осмотр', 'Add check'),
      emptyText: t("Bu kunga ko'rik yozilmagan", 'На этот день осмотров нет', 'No checks on this day'),
      rowClassName: (i) => (i.result === 'NOT_ALLOWED' ? 'bg-red-50 dark:bg-red-950/20' : ''),
      quickPicks: { field: 'driverName', label: t('Bugun hali tekshirilmagan haydovchilar', 'Ещё не проверены', 'Not checked yet'), load: loadDrivers },
      fields: [
        {
          key: 'driverName', header: 'Ҳайдовчининг фамилияси, исми, отасининг исми', width: '17rem',
          label: t('Haydovchi', 'Водитель', 'Driver'),
          type: 'select',
          required: true,
          wide: true,
          options: drivers.map((d) => ({ value: d, label: d })),
        },
        { key: 'complaints', header: 'Шикоятлари', width: '9rem', label: t('Shikoyatlari', 'Жалобы', 'Complaints'), type: 'text', required: true, suggestions: ['йўқ'], wide: true },
        { key: 'pulse', header: 'Томир уриши', width: '7rem', label: t('Tomir urishi (puls)', 'Пульс', 'Pulse'), type: 'text', required: true, placeholder: '76' },
        { key: 'bodyTemp', header: 'Тана ҳарорати', width: '7rem', label: t('Tana harorati', 'Температура', 'Temperature'), type: 'text', required: true, placeholder: '36.6' },
        { key: 'bloodPressure', header: 'Артериал босим', width: '8rem', label: t('Arterial bosim', 'Давление', 'Blood pressure'), type: 'text', required: true, placeholder: '120/80' },
        {
          key: 'breathAlcohol', header: 'Алкоголь миқдори', width: '10rem',
          label: t('Nafasda alkogol', 'Алкоголь в выдохе', 'Breath alcohol'),
          type: 'choice',
          required: true,
          options: [
            { value: 'NOT_DETECTED', label: t('Aniqlanmadi', 'Не обнаружен', 'Not detected'), tone: 'good' },
            { value: 'DETECTED', label: t('Aniqlandi', 'Обнаружен', 'Detected'), tone: 'bad' },
          ],
        },
        {
          key: 'result', header: 'Тиббий кўрик натижалари', width: '13rem',
          label: t('Xulosa', 'Заключение', 'Result'),
          type: 'choice',
          required: true,
          wide: true,
          options: [
            { value: 'ALLOWED', label: t('Sog\'lom, reysga ruxsat', 'Здоров, допущен к рейсу', 'Fit, cleared for trip'), tone: 'good' },
            { value: 'NOT_ALLOWED', label: t('Reysga ruxsat yo\'q', 'Не допущен', 'Not cleared'), tone: 'bad' },
          ],
        },
        { key: 'resultNote', header: 'Изоҳ', width: '11rem', label: t('Izoh', 'Примечание', 'Note'), type: 'textarea' },
        { key: 'nurseSignature', header: 'Ҳамшира имзоси', width: '10rem', label: t('Hamshira imzosi', 'Подпись медсестры', 'Nurse signature'), type: 'text', remember: true },
        { key: 'driverSignature', header: 'Ҳайдовчи имзоси', width: '10rem', label: t('Haydovchi imzosi', 'Подпись водителя', 'Driver signature'), type: 'text' },
      ],
      summary: (i) => ({
        title: i.driverName,
        badge:
          i.result === 'ALLOWED'
            ? { text: t('Reysga ruxsat', 'Допущен', 'Cleared'), tone: 'good' }
            : { text: t("Ruxsat yo'q", 'Не допущен', 'Not cleared'), tone: 'bad' },
        lines: [
          { label: t('Bosim', 'Давление', 'Pressure'), value: i.bloodPressure },
          { label: t('Puls', 'Пульс', 'Pulse'), value: i.pulse },
          { label: t('Harorat', 'Температура', 'Temperature'), value: i.bodyTemp },
          { label: t('Alkogol', 'Алкоголь', 'Alcohol'), value: i.breathAlcohol === 'DETECTED' ? t('ANIQLANDI', 'ОБНАРУЖЕН', 'DETECTED') : t('Aniqlanmadi', 'Не обнаружен', 'Not detected') },
          { label: t('Shikoyatlari', 'Жалобы', 'Complaints'), value: i.complaints },
          { label: t('Izoh', 'Примечание', 'Note'), value: i.resultNote },
        ],
      }),
      printTitle: 'Ҳайдовчиларни рейс олди тиббий кўрикдан ўтказиш журнали',
      printColumns: [
        { label: 'Ҳайдовчи Ф.И.Ш.', value: (i) => i.driverName },
        { label: 'Шикоятлари', value: (i) => i.complaints },
        { label: 'Томир уриши', value: (i) => i.pulse },
        { label: 'Тана ҳарорати', value: (i) => i.bodyTemp },
        { label: 'Артериал босим', value: (i) => i.bloodPressure },
        { label: 'Алкоголь', value: (i) => (i.breathAlcohol === 'DETECTED' ? 'аниқланди' : 'аниқланмади') },
        { label: 'Натижа', value: (i) => (i.result === 'ALLOWED' ? 'соғлом, рейсга рухсат' : 'рейсга рухсат йўқ') + (i.resultNote ? `. ${i.resultNote}` : '') },
        { label: 'Ҳайдовчи имзоси', value: (i) => i.driverSignature || '' },
        { label: 'Ҳамшира имзоси', value: (i) => i.nurseSignature || '' },
      ],
      legacy: {
        key: 'gp_drivers_medical_logs_2026',
        map: (o) =>
          o?.driverName && o?.date
            ? {
                date: o.date,
                driverName: o.driverName,
                complaints: o.complaints,
                pulse: o.pulse,
                bodyTemp: o.bodyTemp,
                bloodPressure: o.bloodPressure,
                breathAlcohol: legacyAlcohol(String(o.breathAlcohol || '')),
                result: legacyResult(String(o.result || '')),
                resultNote: o.result,
                nurseSignature: o.signature,
                driverSignature: o.driverSignature,
              }
            : null,
      },
    }),
    [t, drivers]
  )
  return <JournalPage config={config} t={texts} />
}
