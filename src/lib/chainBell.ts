/**
 * The confirmation chain's notices in the app's bell (/api/notifications): the chain has no other channel.
 * Derived from the open tasks on every read; who sees what and when is decided by bellFor (chainControl.ts).
 */
import { prisma } from './prisma'
import { loadChainSettings, type ChainActor } from './chainControlService'
import { bellFor, canViewControl, chainFieldOf, explanationSettled, isBigDiff, materialUz } from './chainControl'

/** the person's own task: what to do and the button */
const OWN: Record<string, [string, string, string, string]> = {
  ACCEPT: ['Torting va qabul qiling', 'Взвесьте и примите', 'Qabul qilish', 'Принять'],
  CONFIRM_ISSUE: ['Bergan miqdoringizni yozib tasdiqlang', 'Укажите, сколько выдали, и подтвердите', 'Tasdiqlash', 'Подтвердить'],
  EXPLAIN_ISSUER: ['Farq sababini tushuntiring', 'Объясните причину расхождения', 'Izoh yozish', 'Объяснить'],
  QC_REVIEW: ['Sifat bo‘yicha xulosa yozing', 'Дайте заключение по качеству', 'Xulosa yozish', 'Заключение'],
  RESOLVE: ["Ikki tomon izohini ko'rib, qaror qiling", 'Рассмотрите объяснения сторон и решите', 'Hal qilish', 'Решить'],
}
/** somebody else's late task. No quantities: the reader may be on the side that weighs blind */
const LATE: Record<string, [string, string]> = {
  ACCEPT: ['hali qabul qilmadi', 'ещё не принял(а)'],
  CONFIRM_ISSUE: ['hali tasdiqlamadi', 'ещё не подтвердил(а)'],
  EXPLAIN_ISSUER: ['farqqa hali izoh yozmadi', 'ещё не объяснил(а) расхождение'],
  QC_REVIEW: ['hali xulosa yozmadi', 'ещё не дал(а) заключение'],
  RESOLVE: ['farqni hali hal qilmadi', 'ещё не решил(а) расхождение'],
}
const SIDES: Record<string, [string, string]> = {
  PRODUCTION: ['Sex', 'Цех'],
  KITCHEN: ['Oshxona', 'Кухня'],
  WAREHOUSE: ['Sklad', 'Склад'],
  QUALITY_CONTROL: ['Sifat nazorati', 'Контроль качества'],
  DIRECTOR: ['Direktor', 'Директор'],
}

interface BellNotice {
  id: string
  type: 'DEFECT_ALERT'
  priority: 'high' | 'normal'
  title: string
  titleRu: string
  message: string
  messageRu: string
  source: string
  sourceCategory: 'director' | 'qc' | 'warehouse'
  link: string
  actionLabel: string
  actionLabelRu: string
  createdAt: string
  icon: string
  /** stays and is repeated until the task is done */
  persistent?: boolean
  /** shown once on arrival, can be dismissed */
  announce?: boolean
}

export async function loadChainBell(me: ChainActor): Promise<BellNotice[]> {
  const now = new Date()
  const s = await loadChainSettings()
  const tasks = await prisma.confirmationTask.findMany({
    where: {
      status: 'OPEN',
      OR: [...(me.id ? [{ assigneeUserId: me.id }] : []), { assigneeUserId: null, assigneeRole: me.role }, ...(s.enabled ? [{ dueAt: { lte: now } }] : [])],
    },
    orderBy: { dueAt: 'asc' },
    take: 200,
  })
  if (!tasks.length) return []
  const idsOf = (type: string) => tasks.filter((t) => t.entityType === type).map((t) => t.entityId)
  const [transfers, cases] = await Promise.all([
    prisma.stockTransfer.findMany({ where: { id: { in: idsOf('STOCK_TRANSFER') } }, select: { id: true, issuedById: true } }),
    prisma.discrepancyCase.findMany({ where: { id: { in: idsOf('DISCREPANCY_CASE') } } }),
  ])

  return tasks.flatMap((t): BellNotice[] => {
    const c = t.entityType === 'DISCREPANCY_CASE' ? cases.find((x) => x.id === t.entityId) : undefined
    const issuerId = c ? c.issuerUserId : transfers.find((x) => x.id === t.entityId)?.issuedById ?? null
    const bell = bellFor(me, { ...t, issuerId }, s, now)
    if (!bell) return []
    const base = {
      type: 'DEFECT_ALERT' as const,
      priority: 'high' as 'high' | 'normal',
      source: 'Tasdiqlash zanjiri',
      sourceCategory: (t.step === 'RESOLVE' ? 'director' : t.step === 'QC_REVIEW' ? 'qc' : 'warehouse') as 'director' | 'qc' | 'warehouse',
      createdAt: t.createdAt.toISOString(),
      icon: 'ShieldAlert',
    }
    const open = { actionLabel: 'Ochish', actionLabelRu: 'Открыть' }

    // the director cannot decide before the issuer explains: until then only a big difference is announced
    if (bell.own && t.step === 'RESOLVE' && c && !explanationSettled(c, now)) {
      if (!isBigDiff(c.diffQty, Math.max(c.issuedQty, c.receivedQty), s)) return []
      const material = materialUz(chainFieldOf(c.materialName), c.materialName)
      return [
        {
          ...base,
          ...open,
          id: `chain-diff-${c.id}`,
          title: `${c.number}: ${material} bo'yicha katta farq`,
          titleRu: `${c.number}: большое расхождение, ${material}`,
          message: `Berildi ${c.issuedQty}, olindi ${c.receivedQty} ${c.unit}. ${c.issuerName} → ${c.receiverName}. Sklad izohi kutilmoqda`,
          messageRu: `Выдано ${c.issuedQty}, получено ${c.receivedQty} ${c.unit}. ${c.issuerName} → ${c.receiverName}. Ждём объяснения склада`,
          link: t.link,
          announce: true,
        },
      ]
    }
    const id = `chain-task-${t.id}-${bell.level}`
    if (bell.own) {
      const [message, messageRu, actionLabel, actionLabelRu] = OWN[t.step] ?? ['', '', open.actionLabel, open.actionLabelRu]
      const late = t.dueAt < now
      return [
        {
          ...base,
          id,
          priority: late || c ? ('high' as const) : ('normal' as const),
          title: t.title,
          titleRu: t.title,
          message: late ? `Muddati o'tdi! ${message}` : message,
          messageRu: late ? `Срок истёк! ${messageRu}` : messageRu,
          link: t.link,
          actionLabel,
          actionLabelRu,
          persistent: true,
        },
      ]
    }
    const [side, sideRu] = SIDES[t.assigneeRole] ?? [t.assigneeRole, t.assigneeRole]
    const [late, lateRu] = LATE[t.step] ?? ['', '']
    const min = Math.round((now.getTime() - t.createdAt.getTime()) / 60_000)
    return [
      {
        ...base,
        ...open,
        id,
        title: `Kechikmoqda: ${t.title}`,
        titleRu: `Опоздание: ${t.title}`,
        message: `${side} ${late} (${min} daqiqa)`,
        messageRu: `${sideRu} ${lateRu} (${min} мин)`,
        link: canViewControl(me.role) ? '/director/control' : me.role === 'WAREHOUSE' ? '/outbound' : t.link,
        announce: true,
      },
    ]
  })
}
