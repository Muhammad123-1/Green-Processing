import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { materialUz } from '@/lib/chainControl'
import { tashkentDate } from '@/lib/reportPeriod'
import { loadMyTasks, smsLimitReached } from '@/lib/chainView'
import { canUserAccessGroup } from '@/lib/chatPermissions'
import { missingTexts, slotOfRole, type QualityActKind } from '@/lib/qualityActs'

export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    const userRole = session?.role || 'OPERATOR'
    const userName = session?.name || 'Foydalanuvchi'
    const isDirectorOrAdmin = userRole === 'DIRECTOR' || userRole === 'ADMIN'

    const notifications: Array<{
      id: string
      type: 'CRITICAL_REPORT' | 'CHAT_MESSAGE' | 'LOW_STOCK' | 'DEFECT_ALERT' | 'INFO'
      priority: 'high' | 'medium' | 'normal'
      title: string
      titleRu: string
      message: string
      messageRu: string
      source: string
      sourceCategory: 'chat' | 'director' | 'warehouse' | 'qc'
      link: string
      actionLabel: string
      actionLabelRu: string
      createdAt: string
      icon: string
      /** an act waiting for this person's signature: not dismissable, reminded of until signed */
      persistent?: boolean
    }> = []

    // ---------------------------------------------------------------------------
    // SUPPLIER ISOLATION: Faqatgina yangi buyurtma kelganda bildirishnoma (SMS) keladi!
    // Boshqa hech qanday bildirishnoma (sex, ombor, brak, umumiy chat) ko'rinmaydi.
    // ---------------------------------------------------------------------------
    if (userRole === 'SUPPLIER') {
      const user = await prisma.user.findUnique({
        where: { id: session?.id },
        include: { supplier: true }
      })

      const targetSupplierId = user?.supplierId || session?.supplierId
      const targetSupplierName = user?.supplier?.name

      if (targetSupplierId || targetSupplierName) {
        // Find pending orders for this supplier
        const pendingOrders = await prisma.order.findMany({
          where: {
            AND: [
              {
                OR: [
                  ...(targetSupplierId ? [{ supplierId: targetSupplierId }] : []),
                  ...(targetSupplierName ? [{ supplierName: { contains: targetSupplierName, mode: 'insensitive' as const } }] : [])
                ]
              },
              { status: 'PENDING' }
            ]
          },
          include: { product: true },
          orderBy: { createdAt: 'desc' },
          take: 10
        })

        for (const ord of pendingOrders) {
          notifications.push({
            id: `supplier-order-${ord.id}`,
            type: 'INFO',
            priority: 'high',
            title: `Yangi Buyurtma #${ord.id}: ${ord.product?.name}`,
            titleRu: `Новый заказ #${ord.id}: ${ord.product?.name}`,
            message: `Green Processing zavodidan yangi buyurtma keldi: ${ord.quantity.toLocaleString()} ${ord.unit || 'kg'}. Kutilayotgan sana: ${new Date(ord.expectedDate).toLocaleDateString()} (${ord.timeRange || '09:00 - 13:00'}).`,
            messageRu: `Поступил заказ от завода: ${ord.quantity.toLocaleString()} ${ord.unit || 'кг'}. Ожидаемая дата: ${new Date(ord.expectedDate).toLocaleDateString()} (${ord.timeRange || '09:00 - 13:00'}).`,
            source: "Green Processing Xarid",
            sourceCategory: 'warehouse',
            link: '/supplier-portal',
            actionLabel: "Buyurtmani ko'rish",
            actionLabelRu: "Открыть заказ",
            createdAt: ord.createdAt.toISOString(),
            icon: 'package'
          })
        }
      }

      return NextResponse.json({ notifications })
    }

    const now = new Date()
    // Tashkent time UTC+5
    const tzOffsetMs = 5 * 60 * 60 * 1000
    const localTime = new Date(now.getTime() + tzOffsetMs)
    const todayStr = localTime.toISOString().split('T')[0]

    // ---------------------------------------------------------------------------
    // OSHXONA & DEGUSTATSIYA CHEKLOVI:
    // Oshxona (KITCHEN) va Degustatsiya (DEGUSTATION) xodimlariga kunlik zavod
    // kirim-chiqim hisoboti (CRITICAL_REPORT) hamda sexdagi brak/nuqson (DEFECT_ALERT)
    // ogohlantirishlari KERAK EMAS. Ular faqatgina chatda xabar kelgandagina
    // ogohlantirish oladi va tizimga kiradi.
    // ---------------------------------------------------------------------------
    const isKitchenOrDegustation = userRole === 'KITCHEN' || userRole === 'DEGUSTATION'

    // ---------------------------------------------------------------------------
    // 1. DIREKTOR NAZORATI: Bugungi Sex Ishlab Chiqarish Hisoboti kiritildimi?
    // ---------------------------------------------------------------------------
    let todayExpense: any = null
    if (!isKitchenOrDegustation) {
      const [expRes] = await Promise.all([
        prisma.shopExpense.findFirst({
          where: { date: todayStr }
        })
      ])
      todayExpense = expRes

      // Agar bugungi hisobot hali kiritilmagan bo'lsa:
      if (!todayExpense) {
        notifications.push({
          id: `missing-shop-report-${todayStr}`,
          type: 'CRITICAL_REPORT',
          priority: 'high',
          title: "Bugungi kunlik ish hisoboti kiritilmadi!",
          titleRu: "Отчет по приходу и расходу за сегодня еще не введен!",
          message: `Kirim va Chiqim (Отчет по приходу и расходу) bo'yicha bugungi kun (${todayStr}) hisoboti hali kiritilmagan. Mas'ul xodimlarga eslatma yuboring yoki hisobotni to'ldiring.`,
          messageRu: `Отчет по приходу и расходу за сегодня (${todayStr}) еще не заполнен. Проверьте статус или отправьте напоминание мастеру смены.`,
          source: isDirectorOrAdmin ? "Direktor Nazorati" : "Kunlik Majburiy Hisobot",
          sourceCategory: 'director',
          link: '/shop-report',
          actionLabel: "Hisobotga o'tish",
          actionLabelRu: "Перейти к отчету",
          createdAt: now.toISOString(),
          icon: 'AlertTriangle'
        })
      }
    }

    // ---------------------------------------------------------------------------
    // 2. CHAT XABARLARI: Direktor yoki xodimlar chatidan kelgan xabarlar
    // ---------------------------------------------------------------------------
    const recentMessages = await prisma.chatMessage.findMany({
      take: 8,
      orderBy: { createdAt: 'desc' }
    })

    const channelNames: Record<string, { uz: string; ru: string; category: string }> = {
      general: { uz: 'Umumiy Zavod Chati', ru: 'Общий чат завода', category: 'Xodimlar' },
      qa_warehouse: { uz: 'Sifat Nazorati & Ombor', ru: 'Контроль качества и склад', category: 'Sklad & QC' },
      kitchen_supply: { uz: "Oshxona & Ta'minot", ru: 'Кухня и снабжение', category: 'Ta\'minot' },
      tech_prod: { uz: 'Texnolog & Ishlab Chiqarish', ru: 'Технолог и производство', category: 'Sex' },
      management: { uz: 'Rahbariyat & Direktor Chati', ru: 'Чат руководства и директора', category: 'Direktor' }
    }

    const currentUserId = session?.id || 0

    for (const msg of recentMessages) {
      // Skip own messages
      if (msg.sender === userName || msg.sender === userRole || msg.sender === String(currentUserId)) {
        continue
      }

      // Skip already read messages
      if (
        msg.readBy.includes(userName) ||
        msg.readBy.includes(userRole) ||
        msg.readBy.includes(String(currentUserId))
      ) {
        continue
      }

      // Out-of-stock alerts (production shortage, warehouse requisition) are for Supply, not the director
      if (String(userRole).toUpperCase() === 'DIRECTOR' && /XOMASHYO YETARLI EMAS|Mahsulot qolmadi/i.test(msg.text || '')) {
        continue
      }

      // Strict group & DM access control per role/department
      if (!canUserAccessGroup(msg.groupId, { id: currentUserId, role: userRole, supplierId: session?.supplierId })) {
        continue
      }

      const ch = channelNames[msg.groupId] || { uz: 'Zavod Chati', ru: 'Чат завода', category: 'Chat' }
      const isDirectorMsg = msg.groupId === 'management' || msg.sender.toLowerCase().includes('direktor')

      const previewText = msg.text
        ? msg.text.length > 75
          ? msg.text.slice(0, 75) + '...'
          : msg.text
        : 'Rasm biriktirilgan'

      notifications.push({
        id: `chat-msg-${msg.id}`,
        type: 'CHAT_MESSAGE',
        priority: isDirectorMsg ? 'high' : 'normal',
        title: `${ch.uz}: ${msg.sender}`,
        titleRu: `${ch.ru}: ${msg.sender}`,
        message: previewText,
        messageRu: previewText,
        source: isDirectorMsg ? "Direktor & Rahbariyat" : ch.uz,
        sourceCategory: 'chat',
        link: `/chat?group=${msg.groupId}`,
        actionLabel: "Chatni ochish",
        actionLabelRu: "Открыть чат",
        createdAt: msg.createdAt.toISOString(),
        icon: isDirectorMsg ? 'Briefcase' : 'MessageSquare'
      })
    }

    // ---------------------------------------------------------------------------
    // 3. DEFECT & BRAK OGOHLANTIRISHLARI (Oshxona va Degustatsiya uchun kerak emas)
    // ---------------------------------------------------------------------------
    if (!isKitchenOrDegustation) {
      const recentDefect = await prisma.defectLog.findFirst({
        where: { status: 'RECORDED' },
        orderBy: { createdAt: 'desc' },
        include: { product: true }
      })

      if (recentDefect) {
        notifications.push({
          id: `defect-log-${recentDefect.id}`,
          type: 'DEFECT_ALERT',
          priority: 'medium',
          title: `Brak / Nuqson qayd etildi: ${recentDefect.product?.name || 'Mahsulot'}`,
          titleRu: `Зафиксирован брак: ${recentDefect.product?.name || 'Продукция'}`,
          message: `${recentDefect.defectType}: ${recentDefect.quantity} ${recentDefect.unit} mahsulotda nuqson aniqlandi. Qaror: ${recentDefect.actionTaken}`,
          messageRu: `${recentDefect.defectType}: ${recentDefect.quantity} ${recentDefect.unit} с дефектом. Решение: ${recentDefect.actionTaken}`,
          source: "Sifat Nazorati (QC)",
          sourceCategory: 'qc',
          link: '/inspections',
          actionLabel: "Aktni ko'rish",
          actionLabelRu: "Посмотреть акт",
          createdAt: recentDefect.createdAt.toISOString(),
          icon: 'ShieldAlert'
        })
      }
    }

    // ---------------------------------------------------------------------------
    // 4. QABUL VA ELEKTRON NAKLADNOY: Zavskladga yuk topshirig'i, Ta'minotga farq, rahbariyatga nakladnoy
    // ---------------------------------------------------------------------------
    {
      const role = String(userRole).toUpperCase()
      if (role === 'WAREHOUSE_MANAGER' || role === 'ADMIN') {
        const tasks = await prisma.order.findMany({
          where: { status: { in: ['PENDING', 'IN_TRANSIT', 'SHIPPED', 'DELAYED'] }, receipt: null },
          include: { product: { select: { name: true } } },
          orderBy: { expectedDate: 'asc' },
          take: 5,
        })
        for (const o of tasks) {
          notifications.push({
            id: `receive-task-${o.id}`,
            type: 'INFO',
            priority: new Date(o.expectedDate).getTime() <= Date.now() ? 'high' : 'medium',
            title: `Qabul topshirig'i: ${o.product?.name || 'Mahsulot'} — ${o.quantity} ${o.unit || 'kg'}`,
            titleRu: `Задание на приёмку: ${o.product?.name || 'Товар'} — ${o.quantity} ${o.unit || 'кг'}`,
            message: `Ta'minotchi: ${o.supplierName || '—'}. Kutilgan sana: ${new Date(o.expectedDate).toISOString().slice(0, 10)} ${o.timeRange || ''}. Haqiqiy miqdorni tortib kiriting.`,
            messageRu: `Поставщик: ${o.supplierName || '—'}. Ожидается: ${new Date(o.expectedDate).toISOString().slice(0, 10)} ${o.timeRange || ''}. Взвесьте и внесите фактическое количество.`,
            source: "Ta'minot bo'limi",
            sourceCategory: 'warehouse',
            link: '/receiving',
            actionLabel: 'Qabul qilish',
            actionLabelRu: 'Принять',
            createdAt: o.createdAt.toISOString(),
            icon: 'package',
          })
        }
      }
      if (role === 'SUPPLY' || role === 'DIRECTOR' || role === 'ADMIN') {
        const open = await prisma.goodsReceipt.findMany({ where: { status: 'DISCREPANCY' }, orderBy: { receivedAt: 'desc' }, take: 5 })
        for (const r of open) {
          const texts = Array.isArray(r.discrepancies) ? (r.discrepancies as any[]).map((d) => d?.text).filter(Boolean).join('; ') : ''
          notifications.push({
            id: `receipt-diff-${r.id}`,
            type: 'CRITICAL_REPORT',
            priority: 'high',
            title: `Qabulda farq: ${r.productName}`,
            titleRu: `Расхождение при приёмке: ${r.productName}`,
            message: texts || 'Farqni hal qiling',
            messageRu: texts || 'Требуется решение по расхождению',
            source: 'Zavsklad',
            sourceCategory: 'warehouse',
            link: '/receiving',
            actionLabel: 'Hal qilish',
            actionLabelRu: 'Решить',
            createdAt: r.receivedAt.toISOString(),
            icon: 'AlertTriangle',
          })
        }
      }
      if (role === 'DIRECTOR' || role === 'ACCOUNTING' || role === 'ACCOUNTANT' || role === 'ADMIN') {
        const since = new Date(Date.now() - 24 * 3600 * 1000)
        const fresh = await prisma.goodsReceipt.findMany({ where: { status: 'CONFIRMED', confirmedAt: { gte: since } }, orderBy: { confirmedAt: 'desc' }, take: 5 })
        for (const r of fresh) {
          notifications.push({
            id: `receipt-new-${r.id}`,
            type: 'INFO',
            priority: 'normal',
            title: `Yangi nakladnoy ${r.number}: ${r.productName}`,
            titleRu: `Новая накладная ${r.number}: ${r.productName}`,
            message: `Kirim: ${r.acceptedQty} ${r.unit}${r.totalAmount != null ? `, summa ${Math.round(r.totalAmount).toLocaleString()} so'm` : ''}. Ta'minotchi: ${r.supplierName || '—'}`,
            messageRu: `Приход: ${r.acceptedQty} ${r.unit}${r.totalAmount != null ? `, сумма ${Math.round(r.totalAmount).toLocaleString()} сум` : ''}. Поставщик: ${r.supplierName || '—'}`,
            source: 'Elektron nakladnoy',
            sourceCategory: 'director',
            link: '/receiving',
            actionLabel: "Ko'rish",
            actionLabelRu: 'Открыть',
            createdAt: (r.confirmedAt || r.updatedAt).toISOString(),
            icon: 'FileText',
          })
        }
      }
    }

    // ---------------------------------------------------------------------------
    // 5. Daily production plan: shortages sent to Supply; production reminders
    // ---------------------------------------------------------------------------
    {
      const role = String(userRole).toUpperCase()
      const today = new Date(Date.now() + 5 * 3600 * 1000).toISOString().slice(0, 10)
      // "omborda yetarli emas" goes to Supply only (not the director)
      if (role === 'SUPPLY') {
        const drafts = await prisma.purchaseDraft.findMany({ where: { status: 'OPEN' }, orderBy: { needDate: 'asc' }, take: 20 })
        if (drafts.length) {
          const first = drafts[0]
          notifications.push({
            id: `plan-drafts-${drafts.map((d) => `${d.id}:${d.updatedAt.getTime()}`).join(',')}`,
            type: 'CRITICAL_REPORT',
            priority: 'high',
            title: `Rejadan ${drafts.length} ta xarid zayavkasi`,
            titleRu: `${drafts.length} заявок на закупку по плану`,
            message: `${drafts.map((d) => `${d.productName} ${Math.round(d.quantity * 10) / 10} ${d.unit}`).join('; ')}. Eng yaqini ${first.needDate} gacha kerak: ta'minotchi, narx va vaqtni kiriting.`,
            messageRu: `${drafts.map((d) => `${d.productName} ${Math.round(d.quantity * 10) / 10} ${d.unit}`).join('; ')}. Укажите поставщика, цену и время.`,
            source: 'Kunlik reja',
            sourceCategory: 'warehouse',
            link: '/orders',
            actionLabel: 'Buyurtma berish',
            actionLabelRu: 'Заказать',
            createdAt: drafts.reduce((m, d) => (d.updatedAt > m ? d.updatedAt : m), drafts[0].updatedAt).toISOString(),
            icon: 'package',
          })
        }
        const since = new Date(Date.now() - 36 * 3600 * 1000)
        const days = await prisma.productionPlanDay.findMany({ where: { supplyNotifiedAt: { gte: since } }, orderBy: { supplyNotifiedAt: 'desc' }, take: 3 })
        for (const d of days) {
          const rows = Array.isArray(d.supplyShortages) ? (d.supplyShortages as any[]) : []
          const text = rows.map((r) => `${r.material}: kerak ${r.needKg} kg, omborda ${r.stockKg ?? '—'} kg`).join('; ')
          notifications.push({
            id: `plan-shortage-${d.id}-${d.supplyNotifiedAt!.getTime()}`,
            type: 'CRITICAL_REPORT',
            priority: 'high',
            title: `Ishlab chiqarishda xomashyo yetarli emas (${d.planDate})`,
            titleRu: `На производстве не хватает сырья (${d.planDate})`,
            message: text || 'Yetishmovchilik ro‘yxati',
            messageRu: text || 'Список нехватки',
            source: 'Ishlab chiqarish',
            sourceCategory: 'warehouse',
            link: '/daily-plan',
            actionLabel: "Ko'rish",
            actionLabelRu: 'Открыть',
            createdAt: d.supplyNotifiedAt!.toISOString(),
            icon: 'AlertTriangle',
          })
        }
      }
      if (role === 'PRODUCTION' || role === 'ADMIN') {
        const day = await prisma.productionPlanDay.findUnique({ where: { planDate: today } })
        const hour = new Date(Date.now() + 5 * 3600 * 1000).getUTCHours()
        if (!day) {
          notifications.push({
            id: `plan-missing-${today}`, type: 'INFO', priority: 'medium',
            title: 'Bugungi reja yuklanmagan', titleRu: 'План на сегодня не загружен',
            message: 'KFC zayavka faylini import qiling', messageRu: 'Импортируйте файл заявки KFC',
            source: 'Kunlik reja', sourceCategory: 'warehouse', link: '/daily-plan',
            actionLabel: 'Import', actionLabelRu: 'Импорт', createdAt: new Date().toISOString(), icon: 'package',
          })
        } else if (day.status === 'OPEN' && hour >= 16) {
          notifications.push({
            id: `plan-close-${today}`, type: 'INFO', priority: 'high',
            title: 'Kun oxiri: rejani yoping', titleRu: 'Конец дня: закройте план',
            message: 'Haqiqiy chiqqan mahsulot va sarflangan xomashyoni kiriting', messageRu: 'Внесите фактический выпуск и расход сырья',
            source: 'Kunlik reja', sourceCategory: 'warehouse', link: '/daily-plan',
            actionLabel: 'Yopish', actionLabelRu: 'Закрыть', createdAt: new Date().toISOString(), icon: 'package',
          })
        }
      }
    }

    // ---------------------------------------------------------------------------
    // RAD ETISH / SHARTLI QABUL AKTLARI: sifat nazorati, sklad va ishlab chiqarishga (imzo), so'ng
    // direktorga (tasdiq) — imzolanmaguncha o'chirib bo'lmaydi va qayta-qayta eslatiladi
    // ---------------------------------------------------------------------------
    const mySlot = slotOfRole(userRole)
    if (mySlot) {
      const isDirector = mySlot === 'director'
      const openActs = await prisma.qualityDecisionAct.findMany({
        // the departments sign DRAFT / SIGNING acts; the director approves the SIGNED ones
        where: { status: { in: isDirector ? ['SIGNED'] : ['DRAFT', 'SIGNING'] } },
        select: { id: true, kind: true, findings: true, decision: true, returnText: true, disposalText: true, signatures: true, updatedAt: true },
      })
      const ready = openActs.filter((a) => missingTexts(a.kind as QualityActKind, a).length === 0)
      const toSign = ready.filter((a) => !((a.signatures as Record<string, unknown>) || {})[mySlot])
      if (toSign.length) {
        const latest = toSign.reduce((m, a) => (a.updatedAt > m ? a.updatedAt : m), toSign[0].updatedAt)
        notifications.push({
          id: `quality-acts-sign-${mySlot}-${toSign.map((a) => a.id).join('-')}`,
          type: 'DEFECT_ALERT',
          priority: 'high',
          title: isDirector ? `${toSign.length} ta akt tasdig'ingizni kutmoqda` : `${toSign.length} ta akt imzoingizni kutmoqda`,
          titleRu: isDirector ? `${toSign.length} акт(ов) ждут вашего утверждения` : `${toSign.length} акт(ов) ждут вашей подписи`,
          message: isDirector
            ? "Sifat nazorati, sklad va ishlab chiqarish imzoladi — imzoingizni qo'yib tasdiqlang"
            : "Rad etish / shartli qabul aktiga imzoingizni qo'yib tasdiqlang",
          messageRu: isDirector
            ? 'Контроль качества, склад и производство подписали — поставьте подпись и утвердите'
            : 'Поставьте подпись на акт забраковки / условной приёмки и подтвердите',
          source: 'Aktlar',
          sourceCategory: 'qc',
          link: '/quality-acts',
          actionLabel: 'Imzolash',
          actionLabelRu: 'Подписать',
          createdAt: latest.toISOString(),
          icon: 'ShieldAlert',
          persistent: true,
        })
      }
      const noText = openActs.length - ready.length
      if (mySlot === 'quality' && noText > 0) {
        notifications.push({
          id: `quality-acts-text-${openActs.filter((a) => !ready.includes(a)).map((a) => a.id).join('-')}`,
          type: 'DEFECT_ALERT',
          priority: 'high',
          title: `${noText} ta aktning matni to'ldirilmagan`,
          titleRu: `В ${noText} акт(ах) не заполнен текст`,
          message: "Sabab va qarorni yozing — shundan keyin imzolanadi",
          messageRu: 'Впишите причины и решение — после этого акт подписывается',
          source: 'Aktlar',
          sourceCategory: 'qc',
          link: '/quality-acts',
          actionLabel: "To'ldirish",
          actionLabelRu: 'Заполнить',
          createdAt: new Date().toISOString(),
          icon: 'ShieldAlert',
          persistent: true,
        })
      }
    }

    // ---------------------------------------------------------------------------
    // Confirmation chain: what this person still has to confirm, explain or decide
    // ---------------------------------------------------------------------------
    if (session) {
      const me = { id: Number(session.id) || null, role: String(session.role).toUpperCase(), name: session.name }
      const ACTIONS: Record<string, [string, string, string, string]> = {
        ACCEPT: ["Torting va qabul qiling", 'Взвесьте и примите', 'Qabul qilish', 'Принять'],
        CONFIRM_ISSUE: ['Bergan miqdoringizni yozib tasdiqlang', 'Укажите, сколько выдали, и подтвердите', 'Tasdiqlash', 'Подтвердить'],
        EXPLAIN_ISSUER: ['Farq sababini tushuntiring', 'Объясните причину расхождения', 'Izoh yozish', 'Объяснить'],
        QC_REVIEW: ['Sifat bo‘yicha xulosa yozing', 'Дайте заключение по качеству', 'Xulosa yozish', 'Заключение'],
        RESOLVE: ["Ikki tomon izohini ko'rib, qaror qiling", 'Рассмотрите объяснения сторон и решите', 'Hal qilish', 'Решить'],
      }
      for (const t of await loadMyTasks(me)) {
        const [message, messageRu, actionLabel, actionLabelRu] = ACTIONS[t.step] ?? ['', '', 'Ochish', 'Открыть']
        notifications.push({
          id: `chain-task-${t.id}`,
          type: 'DEFECT_ALERT',
          priority: t.overdue || t.entityType === 'DISCREPANCY_CASE' ? 'high' : 'normal',
          title: t.title,
          titleRu: t.title,
          message: t.overdue ? `Muddati o'tdi! ${message}` : message,
          messageRu: t.overdue ? `Срок истёк! ${messageRu}` : messageRu,
          source: 'Tasdiqlash zanjiri',
          sourceCategory: t.step === 'RESOLVE' ? 'director' : t.step === 'QC_REVIEW' ? 'qc' : 'warehouse',
          link: t.link,
          actionLabel,
          actionLabelRu,
          createdAt: t.createdAt.toISOString(),
          icon: 'ShieldAlert',
          persistent: true,
        })
      }
      if (['PRODUCTION', 'KITCHEN'].includes(me.role)) {
        const cancelled = await prisma.stockTransfer.findMany({
          where: { status: 'CANCELLED', cancelledAt: { gte: new Date(Date.now() - 12 * 3_600_000) }, receiverRole: me.role },
          include: { product: { select: { name: true } } },
          take: 20,
        })
        for (const t of cancelled) {
          const name = materialUz(t.expenseField, t.product.name)
          notifications.push({
            id: `chain-cancelled-${t.id}`,
            type: 'INFO',
            priority: 'normal',
            title: `${name}: hujjat bekor qilindi (${t.transferNumber})`,
            titleRu: `${name}: документ отменён (${t.transferNumber})`,
            message: `Bekor qildi: ${t.cancelledByName}. Sabab: ${t.cancelReason}`,
            messageRu: `Отменил(а): ${t.cancelledByName}. Причина: ${t.cancelReason}`,
            source: 'Tasdiqlash zanjiri',
            sourceCategory: 'warehouse',
            link: me.role === 'KITCHEN' ? '/kitchen' : '/production',
            actionLabel: 'Ochish',
            actionLabelRu: 'Открыть',
            createdAt: t.cancelledAt!.toISOString(),
            icon: 'ShieldAlert',
          })
        }
      }
      if (me.role === 'DIRECTOR' && (await smsLimitReached())) {
        notifications.push({
          id: `chain-sms-limit-${tashkentDate()}`,
          type: 'DEFECT_ALERT',
          priority: 'high',
          title: 'Kunlik SMS chegarasiga yetildi',
          titleRu: 'Достигнут дневной лимит SMS',
          message: "Bugun qolgan SMS'lar yuborilmaydi. Chegara: Sozlamalar → Nazorat va SMS",
          messageRu: 'Остальные SMS сегодня не отправятся. Лимит: Настройки → Контроль и SMS',
          source: 'Tasdiqlash zanjiri',
          sourceCategory: 'director',
          link: '/director/control',
          actionLabel: 'Ochish',
          actionLabelRu: 'Открыть',
          createdAt: new Date().toISOString(),
          icon: 'ShieldAlert',
        })
      }
    }

    // Sort: High priority first, then by date descending
    const sorted = notifications.sort((a, b) => {
      if (a.priority === 'high' && b.priority !== 'high') return -1
      if (b.priority === 'high' && a.priority !== 'high') return 1
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })

    return NextResponse.json({
      notifications: sorted,
      meta: {
        total: sorted.length,
        hasMissingReport: !todayExpense,
        todayStr
      }
    })
  } catch (error: any) {
    console.error('Failed to generate notifications:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
