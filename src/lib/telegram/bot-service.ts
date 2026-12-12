import { Telegraf } from 'telegraf'
import { prisma } from '@/lib/prisma'
import { TOPIC_RULES, EMPLOYEE_DEDICATED_TOPICS, findTopicRule, TopicRule } from './topics-config'

// the token lives only in the environment; without it every send fails and is logged
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || ''
const GROUP_ID = process.env.TELEGRAM_GROUP_ID || '-1003860991313'

export const bot = new Telegraf(BOT_TOKEN)

// Authenticated users cache (telegramUserId -> user info)
export interface AuthUser {
  telegramId: number
  telegramUsername?: string
  erpUserId: number
  username: string
  name: string
  role: string
  loggedInAt: Date
}

// In-memory session store (telegramId -> user)
export const authUsersMap = new Map<number, AuthUser>()

/**
 * PostgreSQL bazasidagi Telegram sessiyalarini initsializatsiya qilish
 */
export async function initTelegramSessions() {
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "TelegramSession" (
        "telegramId" BIGINT PRIMARY KEY,
        "telegramUsername" TEXT,
        "erpUserId" INT NOT NULL,
        "username" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "role" TEXT NOT NULL,
        "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `)

    const sessions: any = await prisma.$queryRawUnsafe(`SELECT * FROM "TelegramSession"`).catch(() => [])
    for (const s of sessions) {
      authUsersMap.set(Number(s.telegramId), {
        telegramId: Number(s.telegramId),
        telegramUsername: s.telegramUsername || undefined,
        erpUserId: Number(s.erpUserId),
        username: s.username,
        name: s.name,
        role: s.role,
        loggedInAt: new Date(s.updatedAt || Date.now())
      })
    }
    console.log(`📦 Baza orqali ${sessions.length} ta Telegram xodim sessiyasi tiklandi`)
  } catch (err) {
    console.warn('TelegramSession init xatosi:', err)
  }
}

/**
 * Foydalanuvchi sessiyasini olish (Cache yoki PostgreSQL bazasidan)
 */
export async function getAuthenticatedUser(telegramId: number): Promise<AuthUser | null> {
  const cached = authUsersMap.get(telegramId)
  if (cached) return cached

  try {
    const dbSession: any = await prisma.$queryRawUnsafe(
      `SELECT * FROM "TelegramSession" WHERE "telegramId" = $1 LIMIT 1`,
      telegramId
    ).catch(() => [])

    if (dbSession && dbSession.length > 0) {
      const s = dbSession[0]
      const user: AuthUser = {
        telegramId: Number(s.telegramId),
        telegramUsername: s.telegramUsername || undefined,
        erpUserId: Number(s.erpUserId),
        username: s.username,
        name: s.name,
        role: s.role,
        loggedInAt: new Date(s.updatedAt || Date.now())
      }
      authUsersMap.set(telegramId, user)
      return user
    }
  } catch (err) {
    console.warn('Session check DB error:', err)
  }

  return null
}

// Xatoliklarni ushlash (crash bo'lmasligi uchun)
bot.catch((err: any, ctx) => {
  console.error(`❌ Bot xatolik yuz berdi (${ctx?.updateType}):`, err?.message || err)
})

// Barcha xabarlarni terminalda ko'rsatish (monitoring)
bot.use(async (ctx, next) => {
  if (ctx.message && 'text' in ctx.message) {
    const thread = ctx.message.message_thread_id ? ` (topic=${ctx.message.message_thread_id})` : ''
    console.log(`📩 [${ctx.chat?.type}${thread}] @${ctx.from?.username || ctx.from?.first_name || 'anon'} (${ctx.from?.id}): ${ctx.message.text}`)
  }
  return next()
})

// Default roles auto-provision for offline/demo logins
const DEFAULT_ROLES_MAP: Record<string, { name: string; role: string }> = {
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
}

/**
 * 1. SHAXSIY CHAT BUYRUQLARI (/start, /login, /status, /logout, /topics)
 */
bot.start(async (ctx) => {
  if (ctx.chat.type !== 'private') return

  const user = await getAuthenticatedUser(ctx.from.id)
  if (user) {
    return ctx.reply(
      `👋 Assalomu alaykum, *${user.name}*!\n\n` +
      `Siz tizimga kirmisiz.\n` +
      `Sizning rolingiz: \`${user.role}\`\n\n` +
      `Guruhdagi o'zingizga ruxsat etilgan mavzularda bemalol xabar yozishingiz va yangiliklarni qabul qilishingiz mumkin.\n\n` +
      `Mavzular ro'yxatini ko'rish uchun: /topics`,
      { parse_mode: 'Markdown' }
    )
  }

  return ctx.reply(
    `👋 Assalomu alaykum, *Green Processing* korxona botiga xush kelibsiz!\n\n` +
    `Korxona guruhidagi maxsus topiklarda ishlash va o'zingizga tegishli xabarnomalarni olish uchun ERP login-parolingiz bilan kiring:\n\n` +
    `👉 Format: \`/login [login] [parol]\`\n\n` +
    `_Masalan:_ \`/login warehouse 123\` yoki \`/login director 123\`\n\n` +
    `Mavzular ro'yxatini ko'rish: /topics`,
    { parse_mode: 'Markdown' }
  )
})

bot.command('login', async (ctx) => {
  const isPrivate = ctx.chat.type === 'private'
  const text = ctx.message.text || ''
  const parts = text.trim().split(/\s+/)

  if (parts.length < 3) {
    return ctx.reply(
      '⚠️ Noto\'g\'ri format. Iltimos quyidagicha yozing:\n\n' +
      '`/login [login] [parol]`\n\n' +
      'Masalan: `/login director 123` yoki `/login warehouse 123`',
      { parse_mode: 'Markdown' }
    )
  }

  // Agar guruhda yozilgan bo'lsa, xavfsizlik uchun parolli xabarni o'chirib tashlaymiz
  if (!isPrivate) {
    ctx.deleteMessage().catch(() => {})
  }

  const username = parts[1].trim()
  const password = parts[2].trim()
  const lowerUser = username.toLowerCase()

  try {
    let dbUser = await prisma.user.findFirst({
      where: {
        username: { equals: lowerUser, mode: 'insensitive' }
      }
    })

    // If not found, check auto-provision defaults
    if (!dbUser && DEFAULT_ROLES_MAP[lowerUser] && password === '123') {
      dbUser = await prisma.user.create({
        data: {
          name: DEFAULT_ROLES_MAP[lowerUser].name,
          username: lowerUser,
          password: '123',
          role: DEFAULT_ROLES_MAP[lowerUser].role,
          isActive: true
        }
      })
    }

    if (!dbUser || dbUser.password !== password || !dbUser.isActive) {
      return ctx.reply('❌ Login yoki parol noto\'g\'ri! Iltimos qaytadan tekshirib ko\'ring.')
    }

    // Save session in memory
    const authData: AuthUser = {
      telegramId: ctx.from.id,
      telegramUsername: ctx.from.username,
      erpUserId: dbUser.id,
      username: dbUser.username,
      name: dbUser.name,
      role: dbUser.role,
      loggedInAt: new Date()
    }
    authUsersMap.set(ctx.from.id, authData)

    // Save session permanently into PostgreSQL DB
    await prisma.$executeRawUnsafe(`
      INSERT INTO "TelegramSession" ("telegramId", "telegramUsername", "erpUserId", "username", "name", "role", "updatedAt")
      VALUES ($1, $2, $3, $4, $5, $6, NOW())
      ON CONFLICT ("telegramId") DO UPDATE SET
        "telegramUsername" = EXCLUDED."telegramUsername",
        "erpUserId" = EXCLUDED."erpUserId",
        "username" = EXCLUDED."username",
        "name" = EXCLUDED."name",
        "role" = EXCLUDED."role",
        "updatedAt" = NOW();
    `, ctx.from.id, ctx.from.username || null, dbUser.id, dbUser.username, dbUser.name, dbUser.role).catch((err) => {
      console.warn('TelegramSession DB saqlash xatosi:', err)
    })

    console.log(`✅ [Login Success] ${dbUser.name} (@${dbUser.username}) TelegramID=${ctx.from.id}`)

    // Agar guruhda login qilingan bo'lsa
    if (!isPrivate) {
      return ctx.reply(
        `✅ [${dbUser.name}](tg://user?id=${ctx.from.id}), tizimga muvaffaqiyatli kirdingiz!\n\n` +
        `Lavozimingiz: *${dbUser.role}*\n` +
        `_Xavfsizlik uchun parolingiz o'chirildi._ Endi ushbu guruh va ruxsat berilgan topiklarda bemalol xabar qoldirishingiz mumkin.`,
        { parse_mode: 'Markdown' }
      )
    }

    // Allowed topics list for this user (shaxsiy chatda)
    const allTopics = [...Object.values(TOPIC_RULES), ...Object.values(EMPLOYEE_DEDICATED_TOPICS)]
    const allowedTopics = allTopics
      .filter((t) => {
        if (!t.requireLogin) return true
        if (t.dedicatedUser && (t.dedicatedUser.toLowerCase() === dbUser!.username.toLowerCase() || ['DIRECTOR', 'ADMIN'].includes(dbUser!.role))) return true
        if (t.allowedRoles.includes('ALL') || t.allowedRoles.includes(dbUser!.role)) return true
        return false
      })
      .map((t) => `• ${t.name}`)
      .join('\n')

    return ctx.reply(
      `✅ *Xush kelibsiz, ${dbUser.name}!*\n\n` +
      `Siz tizimga muvaffaqiyatli kirdingiz.\n` +
      `Sizning lavozimingiz: *${dbUser.role}*\n\n` +
      `*Siz ruxsat olgan bo'limlar:*\n${allowedTopics}\n\n` +
      `Endi korxona guruhidagi tegishli topiklarda bemalol xabar qoldira olasiz.`,
      { parse_mode: 'Markdown' }
    )
  } catch (error: any) {
    console.error('Bot login error:', error)
    return ctx.reply('⚠️ Tizimda xatolik yuz berdi. Iltimos keyinroq urinib ko\'ring.')
  }
})

bot.command('status', async (ctx) => {
  const user = await getAuthenticatedUser(ctx.from.id)
  if (!user) {
    return ctx.reply('Siz hali tizimga kirmagansiz. Kirish uchun: `/login [login] [parol]`', {
      parse_mode: 'Markdown'
    })
  }

  return ctx.reply(
    `👤 *Foydalanuvchi ma'lumotlari:*\n` +
    `• Ism: *${user.name}*\n` +
    `• Rol: \`${user.role}\`\n` +
    `• Tizimdagi login: \`${user.username}\`\n` +
    `• Kirgan vaqti: ${user.loggedInAt.toLocaleTimeString('uz-UZ')}`,
    { parse_mode: 'Markdown' }
  )
})

bot.command('logout', async (ctx) => {
  authUsersMap.delete(ctx.from.id)
  await prisma.$executeRawUnsafe(`DELETE FROM "TelegramSession" WHERE "telegramId" = $1;`, ctx.from.id).catch(() => {})
  return ctx.reply('🚪 Tizimdan muvaffaqiyatli chiqdingiz.')
})

bot.command('topics', async (ctx) => {
  const allTopics = Object.values(TOPIC_RULES)
  let text = `📋 *KORXONA TOPIKLARI VA XAVFSIZLIK QOIDALARI:*\n\n`

  allTopics.forEach((t) => {
    const lock = t.requireLogin ? '🔒 Himoyalangan' : '🔓 Ochiq'
    const threadStr = t.threadId ? `ID: ${t.threadId}` : 'Asosiy chat'
    text += `*${t.name}* (${threadStr})\n  └ ${lock} | Rollar: \`${t.allowedRoles.join(', ')}\`\n\n`
  })

  return ctx.reply(text, { parse_mode: 'Markdown' })
})

/**
 * 2. TOPIK ID RAQAMINI BILISH BUYRUQLARI (/id yoki /topic)
 */
bot.command(['id', 'topic'], async (ctx) => {
  const threadId = ctx.message.message_thread_id || null
  const chatId = ctx.chat.id
  const chatTitle = 'title' in ctx.chat ? ctx.chat.title : 'Shaxsiy chat'

  const matched = findTopicRule(threadId)
  const matchedInfo = matched ? `\n• Tanilgan bo'lim: *${matched.name}*` : ''

  return ctx.reply(
    `📌 *Ushbu joy ma'lumotlari:*\n\n` +
    `• Guruh nomi: *${chatTitle}*\n` +
    `• Guruh ID (chatId): \`${chatId}\`\n` +
    `• Topik ID (threadId): \`${threadId ? threadId : 'Asosiy chat (Topik emas)'}\`${matchedInfo}\n\n` +
    `_Ushbu raqam topics-config.ts fayliga biriktirilgan._`,
    { parse_mode: 'Markdown' }
  )
})

/**
 * 3. GURUHDA HIMOYALANGAN TOPIKLARNI NAZORAT QILISH (MIDDLEWARE)
 */
bot.on('message', async (ctx, next) => {
  // Shaxsiy chatlarni tekshirish shart emas
  if (ctx.chat.type === 'private') return next()

  const currentThreadId = ctx.message.message_thread_id || null

  // Ushbu xabar qaysi topikda yozilganini aniqlaymiz
  const activeRule = findTopicRule(currentThreadId)

  // Agar bu topik sozlamalarda bo'lmasa yoki login talab qilinmasa -> ruxsat
  if (!activeRule || !activeRule.requireLogin) {
    return next()
  }

  // Agar ushbu topikga LOGIN TALAB QILINSA:
  const senderId = ctx.from.id
  const user = await getAuthenticatedUser(senderId)

  // 1-Tekshiruv: Xodim botda login qilganmi?
  if (!user) {
    // Xabarni o'chirib tashlaymiz
    await ctx.deleteMessage().catch(() => {})

    const botUsername = ctx.botInfo.username
    const warning = await ctx.reply(
      `⚠️ Hurmatli [${ctx.from.first_name}](tg://user?id=${senderId}), ` +
      `«*${activeRule.name}*» bo'limi himoyalangan!\n\n` +
      `Bu yerda yozish uchun avval botimizga shaxsiy xabar yozib tizimga kiring:\n` +
      `👉 @${botUsername}`,
      { parse_mode: 'Markdown' }
    )

    // Guruh toza turishi uchun ogohlantirishni 8 soniyada o'chirish
    setTimeout(() => {
      ctx.telegram.deleteMessage(ctx.chat.id, warning.message_id).catch(() => {})
    }, 8000)

    return
  }

  // 2-Tekshiruv: Agar bu xodimning shaxsiy individual topigi bo'lsa
  if (activeRule.dedicatedUser) {
    const isOwner = user.username === activeRule.dedicatedUser
    const isBoss = ['DIRECTOR', 'ADMIN'].includes(user.role)
    if (!isOwner && !isBoss) {
      await ctx.deleteMessage().catch(() => {})
      const warning = await ctx.reply(
        `⛔ [${user.name}](tg://user?id=${senderId}), «*${activeRule.name}*» bo'limi faqat o'z egasi va rahbarlar uchun mo'ljallangan.`,
        { parse_mode: 'Markdown' }
      )
      setTimeout(() => {
        ctx.telegram.deleteMessage(ctx.chat.id, warning.message_id).catch(() => {})
      }, 8000)
      return
    }
  }

  // 3-Tekshiruv: Foydalanuvchi roli ushbu bo'limga to'g'ri keladimi?
  const hasAccess =
    activeRule.allowedRoles.includes('ALL') ||
    activeRule.allowedRoles.includes(user.role)

  if (!hasAccess) {
    await ctx.deleteMessage().catch(() => {})

    const warning = await ctx.reply(
      `⛔ [${user.name}](tg://user?id=${senderId}), sizning lavozimingiz (\`${user.role}\`) ` +
      `«*${activeRule.name}*» bo'limida xabar qoldirish huquqiga ega emas.`,
      { parse_mode: 'Markdown' }
    )

    setTimeout(() => {
      ctx.telegram.deleteMessage(ctx.chat.id, warning.message_id).catch(() => {})
    }, 8000)

    return
  }

  // Agar barcha tekshiruvlardan o'tsa -> xabar qoladi!
  return next()
})

/**
 * 4. ERP TIZIMIDAN TOPIKGA XABAR YUBORISH FUNKSIYASI
 */
export async function sendTopicNotification(
  topicKey: keyof typeof TOPIC_RULES | string,
  message: string,
  targetGroupId?: string
) {
  const groupId = targetGroupId || GROUP_ID
  if (!groupId) {
    console.warn('TELEGRAM_GROUP_ID sozlanmagan, xabar yuborilmadi.')
    return { success: false, error: 'Group ID not configured' }
  }

  const rule = TOPIC_RULES[topicKey as string]
  const threadId = rule ? rule.threadId : null

  try {
    const sent = await bot.telegram.sendMessage(groupId, message, {
      message_thread_id: threadId || undefined,
      parse_mode: 'HTML'
    })
    return { success: true, messageId: sent.message_id }
  } catch (error: any) {
    console.error(`Telegram xabar yuborishda xatolik (${topicKey}):`, error)
    return { success: false, error: error.message }
  }
}

/**
 * 5. XODIMGA SHAXSAN XABAR YUBORISH (Dedicated Topic YOKI Direct Telegram)
 */
export async function sendEmployeeNotification(
  username: string,
  message: string
) {
  let topicSent = false
  let directSent = false

  // 1) Check if employee has a dedicated topic in the group
  const dedicatedTopic = Object.values({ ...TOPIC_RULES, ...EMPLOYEE_DEDICATED_TOPICS }).find(
    (t) => t.dedicatedUser === username
  )

  if (dedicatedTopic && dedicatedTopic.threadId) {
    try {
      await bot.telegram.sendMessage(GROUP_ID, message, {
        message_thread_id: dedicatedTopic.threadId,
        parse_mode: 'HTML'
      })
      topicSent = true
    } catch (e) {
      console.warn(`Dedicated topic xabarida xatolik (${username}):`, e)
    }
  }

  // 2) Check if employee is logged in to the bot personally
  const authUser = Array.from(authUsersMap.values()).find(
    (u) => u.username.toLowerCase() === username.toLowerCase()
  )

  if (authUser) {
    try {
      await bot.telegram.sendMessage(authUser.telegramId, message, {
        parse_mode: 'HTML'
      })
      directSent = true
    } catch (e) {
      console.warn(`Direct Telegram xabarida xatolik (${username}):`, e)
    }
  }

  return { success: topicSent || directSent, topicSent, directSent }
}
