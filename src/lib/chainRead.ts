/**
 * The read side of the confirmation chain: settings, the day's documents, what each role may see. Pages that
 * only show chain figures import this file and not chainControlService, which also sends messages.
 */
import type { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { CHAIN_SETTING_KEY, parseChainSettings, receiverRoleOf, round3, type ChainSettings } from './chainControl'

export class ChainError extends Error {
  constructor(message: string, public status = 400, public code?: string) {
    super(message)
  }
}

export async function loadChainSettings(db: Prisma.TransactionClient | typeof prisma = prisma): Promise<ChainSettings> {
  const row = await db.setting.findUnique({ where: { key: CHAIN_SETTING_KEY }, select: { value: true } })
  return parseChainSettings(row?.value)
}

// ------------------------------------------------------------------------------------------------- for the plan
/** Documents of the day nobody has finished yet: the day cannot be closed with them. */
export async function pendingOfDay(date: string) {
  return prisma.stockTransfer.findMany({
    where: { workDate: date, expenseField: { not: null }, status: { in: ['IN_TRANSIT', 'CLAIMED'] } },
    select: { transferNumber: true, status: true, expenseField: true, receiverRole: true },
  })
}

export interface GroupIntake {
  acceptedKg: number
  documents: number
  pendingDocuments: number
  /** null for the receiving side while weighing is blind */
  pendingKg: number | null
}
/** Per plan group: what the shop has accepted from the warehouse and what still waits. */
export async function intakeByGroup(date: string, showPendingKg: boolean): Promise<Record<string, GroupIntake>> {
  const docs = await prisma.stockTransfer.findMany({
    where: { workDate: date, receiverRole: 'PRODUCTION', planGroupId: { not: null }, status: { in: ['IN_TRANSIT', 'CLAIMED', 'ACCEPTED', 'DISCREPANCY'] } },
    select: { planGroupId: true, status: true, issuedQuantity: true, receivedQuantity: true },
  })
  const out: Record<string, GroupIntake> = {}
  for (const d of docs) {
    const g = (out[d.planGroupId!] ||= { acceptedKg: 0, documents: 0, pendingDocuments: 0, pendingKg: showPendingKg ? 0 : null })
    if (d.status === 'IN_TRANSIT' || d.status === 'CLAIMED') {
      g.pendingDocuments++
      if (g.pendingKg != null) g.pendingKg = round3(g.pendingKg + (d.issuedQuantity ?? d.receivedQuantity ?? 0))
    } else {
      g.documents++
      g.acceptedKg = round3(g.acceptedKg + (d.receivedQuantity ?? 0))
    }
  }
  return out
}

const HIDDEN_FROM = ['SUPPLIER', 'SECURITY']
export const canSeeTransfers = (role: string) => !HIDDEN_FROM.includes(role)
/** the shop and the kitchen see only what comes to them */
export const transferScope = (role: string) =>
  role === 'KITCHEN' ? { targetLocation: 'OSHXONA' } : role === 'PRODUCTION' ? { targetLocation: { in: ['SEX', 'ZAGOTOVKA'] } } : {}

/** Blind weighing: until the receiver confirms, they are told only that something has come, not how much. */
export function publicTransfer<T extends { status: string; targetLocation: string; issuedQuantity: number | null; notes: string | null; expenseField: string | null }>(t: T, role: string, s: ChainSettings) {
  const blind = s.blindReceiving && t.status === 'IN_TRANSIT' && role === receiverRoleOf(t.targetLocation)
  if (!blind) return { ...t, blind: false }
  // the old documents' notes list the batches with their quantities
  return { ...t, blind: true, issuedQuantity: null, effectiveQty: null, notes: t.expenseField ? t.notes : null }
}
