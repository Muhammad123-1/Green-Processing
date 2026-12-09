'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  createSessionToken,
  verifySessionToken,
} from '@/lib/sessionToken'

const COOKIE_NAME = SESSION_COOKIE_NAME

export async function login(prevState: any, formData: FormData) {
  let username = formData.get('username') as string
  const password = formData.get('password') as string

  if (!username || !password) {
    return { error: 'Username va parolni kiriting' }
  }
  
  username = username.trim()

  // In a real app, you'd use bcrypt for passwords. 
  // We check plain text or simply match for now in this offline app.
  let user = await prisma.user.findUnique({
    where: { username }
  })

  // Auto-provision default role users if they don't exist yet
  const defaultRolesMap: Record<string, { name: string; role: string }> = {
    director: { name: 'Direktor', role: 'DIRECTOR' },
    admin: { name: 'Tizim Administratori', role: 'ADMIN' },
    quality: { name: 'Bosh Sifat Nazorati', role: 'QUALITY_CONTROL' },
    inspector: { name: 'Sex Nazoratchisi', role: 'INSPECTOR' },
    production: { name: 'Ishlab Chiqarish', role: 'PRODUCTION' },
    tech: { name: 'Texnolog', role: 'TECHNOLOGY' },
    warehouse: { name: 'Ombor (Sklad)', role: 'WAREHOUSE' },
    supply: { name: "Ta'minot", role: 'SUPPLY' },
    accounting: { name: 'Buxgalteriya', role: 'ACCOUNTING' },
    hr: { name: 'Kadrlar (HR)', role: 'HR' },
    kitchen: { name: 'Oshxona (Bosh Oshpaz)', role: 'KITCHEN' },
    security: { name: 'Xavfsizlik Xizmati', role: 'SECURITY' },
    degustatsiya: { name: 'Degustatsiya', role: 'DEGUSTATION' },
  }

  const lowerUsername = username.toLowerCase()
  if (!user && defaultRolesMap[lowerUsername] && password === '123') {
    try {
      user = await prisma.user.create({
        data: {
          name: defaultRolesMap[lowerUsername].name,
          username: lowerUsername,
          password: '123',
          role: defaultRolesMap[lowerUsername].role,
          isActive: true,
        }
      })
    } catch (createErr) {
      console.warn('Auto-provision user failed, checking if created concurrently:', createErr)
      user = await prisma.user.findUnique({ where: { username: lowerUsername } })
    }
  }

  if (!user || user.password !== password) {
    return { error: "Username yoki parol noto'g'ri" }
  }

  if (!user.isActive) {
    return { error: "Ushbu akkaunt faol emas" }
  }

  // Signed (HMAC-SHA256) session cookie: the role can no longer be forged on the client
  let token: string
  try {
    token = await createSessionToken({
      id: user.id,
      role: user.role,
      name: user.name,
      supplierId: user.supplierId,
    })
  } catch (err) {
    console.error('Session token could not be created (is SESSION_SECRET / NEXTAUTH_SECRET set?):', err)
    return { error: 'Server sozlamasi xato: sessiya kaliti topilmadi' }
  }
  const cookieStore = await cookies()
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: SESSION_MAX_AGE_SECONDS,
    path: '/',
  })

  // Redirect based on role
  let redirectUrl = '/dashboard'
  switch (user.role) {
    case 'DIRECTOR': redirectUrl = '/director'; break;
    case 'QUALITY_CONTROL': redirectUrl = '/dashboard'; break;
    case 'INSPECTOR': redirectUrl = '/inspector'; break;
    case 'TECHNOLOGY': redirectUrl = '/technology'; break;
    case 'PRODUCTION': redirectUrl = '/production'; break;
    case 'KITCHEN': redirectUrl = '/kitchen'; break;
    case 'DEGUSTATION': redirectUrl = '/degustatsiya'; break;
    case 'LOGISTICS': redirectUrl = '/drivers-medical'; break;
    case 'WAREHOUSE_MANAGER': redirectUrl = '/receiving'; break;
    case 'WAREHOUSE': redirectUrl = '/warehouse'; break;
    case 'ACCOUNTING': redirectUrl = '/accounting'; break;
    case 'SUPPLY': redirectUrl = '/supply'; break;
    case 'HR': redirectUrl = '/hr'; break;
    case 'SECURITY': redirectUrl = '/security'; break;
    case 'ADMIN': redirectUrl = '/dashboard'; break;
    case 'SUPPLIER': redirectUrl = '/supplier-portal'; break;
  }

  redirect(redirectUrl)
}

export async function logout() {
  const cookieStore = await cookies()
  cookieStore.delete(COOKIE_NAME)
  redirect('/login')
}

export async function getSession() {
  const cookieStore = await cookies()
  const sessionCookie = cookieStore.get(COOKIE_NAME)
  if (!sessionCookie?.value) return null

  // Unsigned/tampered/expired cookies (including legacy plain-base64 ones) are rejected
  return verifySessionToken(sessionCookie.value)
}
