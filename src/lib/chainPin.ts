/** Personal PIN for confirming on a shared tablet: only a salted scrypt hash is stored. */
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { prisma } from './prisma'

const scrypt = promisify(scryptCb) as (pin: string, salt: string, len: number) => Promise<Buffer>
export const PIN_MAX_FAILS = 5
export const PIN_LOCK_MINUTES = 15
export const isPin = (v: unknown): v is string => typeof v === 'string' && /^\d{4,6}$/.test(v)

export class PinError extends Error {
  constructor(message: string, public status = 403, public code = 'PIN_WRONG') {
    super(message)
  }
}

export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16).toString('hex')
  return `${salt}:${(await scrypt(pin, salt, 32)).toString('hex')}`
}
export async function pinMatches(pin: string, stored: string | null | undefined): Promise<boolean> {
  const [salt, hash] = String(stored ?? '').split(':')
  if (!salt || !hash) return false
  const given = await scrypt(pin, salt, 32)
  const known = Buffer.from(hash, 'hex')
  return given.length === known.length && timingSafeEqual(given, known)
}

/** The person behind a PIN, or an error; five wrong tries lock it for a quarter of an hour. */
export async function verifyPin(userId: number, pin: string, now = new Date()): Promise<{ id: number; name: string; role: string }> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, role: true, isActive: true, pinHash: true, pinLockedUntil: true } })
  if (!u || !u.isActive) throw new PinError('Xodim topilmadi', 404)
  if (!u.pinHash) throw new PinError("Bu xodim hali PIN o'rnatmagan (Sozlamalar → Mening PIN kodim)", 409, 'PIN_NOT_SET')
  if (u.pinLockedUntil && u.pinLockedUntil > now) throw new PinError(`PIN ${PIN_LOCK_MINUTES} daqiqaga bloklangan: keyinroq urinib ko'ring`, 423, 'PIN_LOCKED')
  // the try is counted before the check, so parallel guesses cannot slip past the limit
  const { pinFailedCount } = await prisma.user.update({ where: { id: u.id }, data: { pinFailedCount: { increment: 1 } }, select: { pinFailedCount: true } })
  if (pinFailedCount <= PIN_MAX_FAILS && isPin(pin) && (await pinMatches(pin, u.pinHash))) {
    await prisma.user.update({ where: { id: u.id }, data: { pinFailedCount: 0, pinLockedUntil: null } })
    return { id: u.id, name: u.name, role: String(u.role).toUpperCase() }
  }
  if (pinFailedCount >= PIN_MAX_FAILS) {
    await prisma.user.update({ where: { id: u.id }, data: { pinFailedCount: 0, pinLockedUntil: new Date(now.getTime() + PIN_LOCK_MINUTES * 60_000) } })
    throw new PinError(`PIN ${PIN_MAX_FAILS} marta xato kiritildi: ${PIN_LOCK_MINUTES} daqiqaga bloklandi`, 423, 'PIN_LOCKED')
  }
  throw new PinError(`PIN noto'g'ri (yana ${PIN_MAX_FAILS - pinFailedCount} urinish)`)
}
