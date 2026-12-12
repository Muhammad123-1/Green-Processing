/** Bell notices about goods handed over from the daily plan: production has to confirm, the storekeeper learns of it. */
import { REJECT_LABELS, materialLabel, materialName } from './chainControl'
import { isOpenIssue, type PlanIssue } from './planIssue'

type Reader = { id: number | null; role: string }

const names = (list: PlanIssue[], ru: boolean) =>
  list
    .slice(0, 5)
    .map((i) => `${materialName(i.field, materialLabel(i.field), ru)} ${i.qty} ${ru ? 'кг' : 'kg'}`)
    .join(', ') + (list.length > 5 ? '…' : '')

export function planIssueNotices(me: Reader, log: PlanIssue[]) {
  const base = { type: 'INFO' as const, sourceCategory: 'warehouse' as const, link: '/daily-plan', icon: 'package' }
  if (me.role === 'PRODUCTION') {
    const open = log.filter(isOpenIssue).sort((a, b) => b.at.localeCompare(a.at))
    if (!open.length) return []
    return [
      {
        ...base,
        // a new handover is announced at once, not at the next reminder
        id: `plan-issue-open-${open[0].key}`,
        priority: 'high' as const,
        title: `Sklad mahsulot berdi — tasdiqlang (${open.length})`,
        titleRu: `Склад выдал продукты — подтвердите (${open.length})`,
        message: names(open, false),
        messageRu: names(open, true),
        source: 'Sklad',
        actionLabel: 'Tasdiqlash',
        actionLabelRu: 'Подтвердить',
        createdAt: open[0].at,
        persistent: true,
      },
    ]
  }
  if (me.role !== 'WAREHOUSE' || me.id == null) return []
  // one press of «confirm» = one notice to the person who gave the goods
  const presses = new Map<string, PlanIssue[]>()
  for (const i of log) if (i.confirmedAt && i.byId === me.id) presses.set(i.confirmedAt, [...(presses.get(i.confirmedAt) ?? []), i])
  // oldest first: on screen the newest one stays
  const confirmed = [...presses].sort(([a], [b]) => a.localeCompare(b)).map(([at, list]) => ({
    ...base,
    id: `plan-issue-confirmed-${at}`,
    priority: 'normal' as const,
    title: 'Ishlab chiqarish tasdiqladi',
    titleRu: 'Производство подтвердило',
    message: names(list, false),
    messageRu: names(list, true),
    source: list[0].confirmedBy || 'Ishlab chiqarish',
    actionLabel: "Ko'rish",
    actionLabelRu: 'Открыть',
    createdAt: at,
    announce: true,
  }))
  const why = (i: PlanIssue, ru: boolean) => [REJECT_LABELS[i.rejectCategory ?? '']?.[ru ? 1 : 0], i.rejectNote].filter(Boolean).join(': ')
  const rejected = log
    .filter((i) => i.rejectedAt && i.byId === me.id)
    .map((i) => ({
      ...base,
      id: `plan-issue-rejected-${i.key}`,
      priority: 'high' as const,
      // the material is in the title: two refusals stay two notices on screen
      title: `Rad etildi: ${names([i], false)}`,
      titleRu: `Отклонено: ${names([i], true)}`,
      message: `${why(i, false)}. Miqdor Chiqimdan olib tashlandi`,
      messageRu: `${why(i, true)}. Количество убрано из расхода`,
      source: i.rejectedBy || 'Ishlab chiqarish',
      actionLabel: "Ko'rish",
      actionLabelRu: 'Открыть',
      createdAt: i.rejectedAt!,
      announce: true,
    }))
  return [...confirmed, ...rejected]
}
