import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { inventoryMeta } from '@/lib/inventoryReport'
import { getSession } from '@/app/actions/auth'
import { TAXONOMY_RULES } from '@/lib/productTaxonomy'
import { isFinalQualityAct } from '@/lib/qualityActs'

/** a product's names by its canonical id (the acts carry the id) */
function namesOf(canonicalId: string, fallback: string) {
  const r = TAXONOMY_RULES.find((x) => x.canonicalId === canonicalId)
  return r ? { uz: r.uz, ru: r.ru, en: r.en } : { uz: fallback, ru: fallback, en: fallback }
}

/**
 * The kind of defect a rejection is about, read from its text: the acts are written in Uzbek (Latin and
 * Cyrillic) and Russian, so each kind lists its words in all three. The first kind that matches wins.
 */
const REJECTION_CATEGORIES: [string, RegExp][] = [
  ['Harorat rejimi buzilishi', /harorat|erigan|sovutgich|muzlatish|температур|ҳарорат/],
  ["Mog'orlash va chirish", /mog['`‘ʻ]?or|моғор|могор|chiri|чири|плесен|плесн|гнил/],
  ['Zararkunandalar shikasti', /hasharot|hashorat|ҳашарот|хашарот|qurt|zararkunanda|parazit|вредител|насеком|гусениц|konasi/],
  ['Nekroz va kasallik', /nekroz|некроз|kuygan|куйган|заболеван|kasallik/],
  ['Kristallanish (shaffof barg)', /ki?ri?stal|кристал|shaffof|шаффоф/],
  ['Yumshoqlik va pishmaganlik', /yumsho[qg]|юмшоқ|юмшок|мягк|pishmagan|пишмаган|переспел|плотност/],
  ['Eskirgan mahsulot', /eski|эски|jigarrang|жигаранг|залежал/],
  ['Standart kalibr va shakl nomuvofiqligi', /kalibr|калибр|o['`‘ʻ]?lcham|ўлчам|mayda|diametr|форма качан|маленьк|рыхл|удлин/],
  ['Ifloslanish va shira', /(^|[\s,.])(kir|кир)([\s,.]|$)|shira|шира|дори қолдиқ|dori qoldiq/],
  ['Qadoq, etiketka va material nuqsoni', /etiket|этикет|kley|клей|qadoq|упаков|korobkasiz|yupqa|teshil/],
  ["Hujjatlar / Sertifikat yo'qligi", /sertifikat|hujjat|karantin|документ/],
]

function detectRejectionCategory(conclusion: string = '', notes: string = ''): string {
  const text = `${conclusion} ${notes}`.toLowerCase()
  return REJECTION_CATEGORIES.find(([, rx]) => rx.test(text))?.[0] || 'Boshqa sifat kamchiliklari'
}

function parseActDate(dateStr: string | null | undefined): Date | null {
  if (!dateStr) return null
  const clean = dateStr.trim().replace(/,/g, '.').replace(/\//g, '.')
  if (/^\d{4}-\d{2}-\d{2}/.test(clean)) {
    return new Date(clean)
  }
  const parts = clean.split('.')
  if (parts.length === 3) {
    const day = parseInt(parts[0], 10)
    const month = parseInt(parts[1], 10)
    const year = parseInt(parts[2], 10)
    if (!isNaN(day) && !isNaN(month) && !isNaN(year)) {
      return new Date(year, month - 1, day)
    }
  }
  return null
}

function detectUnit(name: string): string {
  const lower = name.toLowerCase()
  if (
    lower.includes('пакет') ||
    lower.includes('каробка') ||
    lower.includes('короб') ||
    lower.includes('яшик') ||
    lower.includes('этикетка') ||
    lower.includes('dona') ||
    lower.includes('штук')
  ) {
    return 'dona'
  }
  return 'kg'
}

function parseArrivalStatus(decision?: string | null): 'ACCEPTED' | 'REJECTED' | 'CONDITIONAL' {
  if (!decision) return 'ACCEPTED'
  const dec = decision.toLowerCase()
  if (dec.includes('брак') || dec.includes('rad') || dec.includes('отклон') || dec.includes('yomon')) {
    return 'REJECTED'
  }
  if (dec.includes('условн') || dec.includes('shartli') || dec.includes('qoniqarli')) {
    return 'CONDITIONAL'
  }
  return 'ACCEPTED'
}

function parseActStatus(act: any): 'ACCEPTED' | 'REJECTED' | 'CONDITIONAL' {
  const dec = (act.decisionText || '').toLowerCase()
  if (
    act.rejectionActNumber ||
    (act.decisionRating && act.decisionRating <= 2) ||
    dec.includes('rad') ||
    dec.includes('брак') ||
    dec.includes('yomon')
  ) {
    return 'REJECTED'
  }
  if (
    act.decisionRating === 3 ||
    dec.includes('shartli') ||
    dec.includes('qoniqarli')
  ) {
    return 'CONDITIONAL'
  }
  return 'ACCEPTED'
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const type = searchParams.get('type') || 'monthly'
    const year = parseInt(searchParams.get('year') || String(new Date().getFullYear()), 10)
    const month = parseInt(searchParams.get('month') || String(new Date().getMonth() + 1), 10)

    // Load both live shop arrivals and historical incoming raw material acts
    const [shopArrivals, rawActs, systemActs] = await Promise.all([
      prisma.shopArrival.findMany({
        orderBy: { date: 'desc' },
      }),
      prisma.incomingRawMaterialAct.findMany({
        orderBy: { actDate: 'desc' },
      }),
      // the conditional-acceptance / rejection acts made in the system
      prisma.qualityDecisionAct.findMany({ where: { status: { not: 'CANCELLED' } }, orderBy: [{ actDate: 'desc' }, { id: 'desc' }] }),
    ])
    // an act counts once quality control, the warehouse and production have all signed it
    const signedSystemActs = systemActs.filter((q) => isFinalQualityAct(q.status))
    /** incoming acts whose rejection / conditional act is still being signed: not in the figures yet */
    const unsignedIncoming = new Set(systemActs.filter((q) => !isFinalQualityAct(q.status) && q.incomingActId).map((q) => q.incomingActId!))

    // Map live ShopArrival records (primary real-time supply dataset)
    const arrivalActs = shopArrivals
      .map((a) => {
        const d = parseActDate(a.date)
        if (!d || isNaN(d.getTime())) return null
        const status = parseArrivalStatus(a.finalDecision)
        const qty = Number(a.quantity) || 0
        const temp =
          typeof a.temperature === 'number'
            ? a.temperature
            : typeof a.temperature === 'string'
            ? parseFloat(a.temperature) || null
            : null
        const unit = detectUnit(a.nomenclature || '')
        const actNum = a.ttnNumber
          ? `TTN-${a.ttnNumber}`
          : a.batch
          ? (a.batch.startsWith('#') ? a.batch : `#${a.batch}`)
          : `KIRIM-${a.id}`
        const inspector =
          a.qcSign?.trim() ||
          a.warehouseSign?.trim() ||
          a.technologistSign?.trim() ||
          'Sifat Nazorati (QC)'

        return {
          id: a.id,
          source: 'shop_arrival' as const,
          actNumber: actNum,
          date: d,
          year: d.getFullYear(),
          month: d.getMonth() + 1,
          dateStr: a.date,
          productName: a.nomenclature || 'Noma\'lum xomashyo',
          supplierName: a.supplier?.trim() || 'Noma\'lum ta\'minotchi',
          quantity: qty,
          quantityUnit: unit,
          temperature: temp,
          temperatureUnit: '°C',
          status,
          rating: status === 'REJECTED' ? 1 : status === 'CONDITIONAL' ? 3 : 5,
          conclusion:
            status === 'ACCEPTED'
              ? 'MUVOFIQ: Sifat talablariga to\'liq javob beradi. Qabul qilindi.'
              : status === 'CONDITIONAL'
              ? 'SHARTLI QABUL: Qisman nomuvofiqlik, sexda qayta saralashga yuborildi.'
              : 'RAD ETILDI: Sifat standartiga nomuvofiq. Qaytarildi.',
          notes: a.organoleptic || '',
          inspector,
          category: detectRejectionCategory(a.finalDecision || '', a.organoleptic || ''),
          images: [] as { id: number; url: string; type?: string | null }[],
        }
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)

    const earliestArrivalDateStr = arrivalActs.reduce((min, a) => (a.dateStr < min ? a.dateStr : min), '9999-99-99')

    // Map historical acts that occurred before shopArrival started
    const historicalActs = rawActs
      .map((a) => {
        const d = parseActDate(a.actDate)
        if (!d || isNaN(d.getTime())) return null
        const dateStr = a.actDate ? a.actDate.slice(0, 10) : ''
        if (dateStr >= earliestArrivalDateStr) return null

        const status = parseActStatus(a)
        if (status !== 'ACCEPTED' && unsignedIncoming.has(a.id)) return null
        const qty = a.warehouseKg || 0
        const temp =
          typeof a.temperature === 'string'
            ? parseFloat(a.temperature.replace(/[^0-9.-]/g, '')) || null
            : null

        return {
          id: 100000 + a.id,
          source: 'act' as const,
          actNumber: a.actNumber || `AKT-${a.id}`,
          date: d,
          year: d.getFullYear(),
          month: d.getMonth() + 1,
          dateStr,
          productName: a.productName || 'Noma\'lum xomashyo',
          supplierName: a.supplierName || 'Noma\'lum ta\'minotchi',
          quantity: qty,
          quantityUnit: 'kg',
          temperature: temp,
          temperatureUnit: '°C',
          status,
          rating: a.decisionRating || (status === 'ACCEPTED' ? 5 : 1),
          conclusion:
            a.decisionText ||
            (status === 'ACCEPTED'
              ? 'MUVOFIQ: Sifat talablariga to\'liq javob beradi. Qabul qilindi.'
              : 'RAD ETILDI: Sifat standartiga nomuvofiq.'),
          notes: a.notes || '',
          inspector: a.inspectorName?.trim() || 'Sifat Nazorati (QC)',
          category: detectRejectionCategory(a.decisionText || '', a.notes || ''),
          images: [] as { id: number; url: string; type?: string | null }[],
        }
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)

    type ParsedAct = Omit<(typeof arrivalActs)[number], 'source' | 'quantityUnit' | 'status'> & {
      source: string
      quantityUnit: string
      status: 'ACCEPTED' | 'REJECTED' | 'CONDITIONAL'
      canonicalId: string
      /** kg counted in the quantity totals (a paper act in crates or pieces adds none) */
      kg: number
      /** the act this row is, or that decided this receipt («paper:3», «system:5») */
      decisionAct?: string
      /** a paper act's quantity as written («120 yashik»; null when not written) */
      quantityText?: string | null
    }
    const allParsedActs: ParsedAct[] = [...arrivalActs, ...historicalActs].map((a) => ({
      ...a,
      canonicalId: inventoryMeta(a.productName).canonicalId,
      kg: a.quantity || 0,
    }))

    // the rejection / conditional-acceptance acts are part of the statistics: the paper ones (2025–2026
    // archive) and the signed system ones. A rejected batch is a rejected act of its day (or that day's
    // rejected receipt of the product, when there is one); a conditionally taken one makes that day's
    // receipt of the product conditional (it is not counted twice), or is a conditional act of its own.
    const allPaperActs = await prisma.paperQualityAct.findMany({ orderBy: [{ actDate: 'desc' }, { id: 'asc' }] })
    type DecisionAct = {
      key: string
      source: 'paper' | 'system'
      id: number
      kind: string
      actNumber: string
      date: string
      canonicalId: string
      productName: string
      supplierName: string | null
      quantity: number | null
      unit: string
      quantityText: string | null
      reason: string | null
      decision: string | null
      images: { id: number; url: string; type?: string | null }[]
    }
    const decisionActs: DecisionAct[] = [
      ...allPaperActs.map((p) => ({
        key: `paper:${p.id}`,
        source: 'paper' as const,
        id: p.id,
        kind: p.kind,
        actNumber: p.actNumber ? `№${p.actNumber} (qog'oz akt)` : "Qog'oz akt",
        date: p.actDate,
        canonicalId: p.canonicalId,
        productName: p.productName,
        supplierName: p.supplierName,
        quantity: p.quantity,
        unit: p.unit || '',
        quantityText: p.quantityText || null,
        reason: p.reason,
        decision: p.decision,
        images: (Array.isArray(p.photos) ? (p.photos as { url: string }[]) : []).map((ph, i) => ({ id: p.id * 100 + i, url: ph.url, type: 'paper-act' as string | null })),
      })),
      ...signedSystemActs.map((q) => {
        const snap = (q.snapshot || {}) as Record<string, any>
        const productName = String(snap.productName || '')
        const quantity = typeof snap.quantity === 'number' ? snap.quantity : null
        return {
          key: `system:${q.id}`,
          source: 'system' as const,
          id: q.id,
          kind: q.kind,
          actNumber: q.actNumber,
          date: q.actDate,
          canonicalId: inventoryMeta(productName).canonicalId,
          productName,
          supplierName: snap.supplierName ? String(snap.supplierName) : null,
          quantity,
          unit: quantity === null ? '' : 'kg',
          quantityText: null,
          reason: q.findings,
          decision: q.kind === 'REJECTION' ? [q.returnText, q.disposalText].filter(Boolean).join('; ') || null : q.decision,
          // the photos taken with the acts page's camera button
          images: (Array.isArray(q.photos) ? (q.photos as { url: string }[]) : []).map((ph, i) => ({ id: q.id * 100 + i, url: ph.url, type: 'act-photo' as string | null })),
        }
      }),
    ]
    for (const p of decisionActs) {
      const status = p.kind === 'REJECTION' ? ('REJECTED' as const) : ('CONDITIONAL' as const)
      const conclusion = p.decision || (status === 'REJECTED' ? 'RAD ETILDI' : 'SHARTLI QABUL')
      const category = detectRejectionCategory(conclusion, p.reason || '')
      const sameBatch = (a: ParsedAct, st: ParsedAct['status']) => a.dateStr === p.date && a.canonicalId === p.canonicalId && a.status === st && a.decisionAct === undefined
      const receipt = allParsedActs.find((a) => sameBatch(a, status)) || (status === 'CONDITIONAL' ? allParsedActs.find((a) => sameBatch(a, 'ACCEPTED')) : undefined)
      if (receipt) {
        Object.assign(receipt, { status, rating: status === 'REJECTED' ? 2 : 3, conclusion, notes: p.reason || receipt.notes, category, images: [...receipt.images, ...p.images], decisionAct: p.key })
        continue
      }
      const d = parseActDate(p.date)
      if (!d || isNaN(d.getTime())) continue
      allParsedActs.push({
        id: (p.source === 'paper' ? 200000 : 300000) + p.id,
        source: p.source,
        actNumber: p.actNumber,
        date: d,
        year: d.getFullYear(),
        month: d.getMonth() + 1,
        dateStr: p.date,
        productName: p.productName,
        supplierName: p.supplierName || "Noma'lum ta'minotchi",
        quantity: p.quantity ?? 0,
        quantityUnit: p.unit,
        temperature: null,
        temperatureUnit: '°C',
        status,
        rating: status === 'REJECTED' ? 2 : 3,
        conclusion,
        notes: p.reason || '',
        inspector: p.source === 'paper' ? "Sifat komissiyasi (qog'oz akt)" : 'Sifat komissiyasi',
        category,
        images: p.images,
        canonicalId: p.canonicalId,
        kg: p.unit === 'kg' ? p.quantity ?? 0 : 0,
        decisionAct: p.key,
        quantityText: p.source === 'paper' ? p.quantityText || '—' : null,
      })
    }

    // the products that have acts at all (the page's product chooser), most acts first
    const productCount = new Map<string, number>()
    for (const a of allParsedActs) productCount.set(a.canonicalId, (productCount.get(a.canonicalId) || 0) + 1)
    // the paper acts' products are chosen here too
    for (const a of allPaperActs) if (!productCount.has(a.canonicalId)) productCount.set(a.canonicalId, 0)
    const products = [...productCount]
      .filter(([id]) => id && id !== 'unknown')
      .sort((a, b) => b[1] - a[1])
      .map(([canonicalId, count]) => {
        const raw = allParsedActs.find((a) => a.canonicalId === canonicalId)?.productName
        if (!raw) return { canonicalId, count, ...namesOf(canonicalId, canonicalId) }
        const meta = inventoryMeta(raw)
        return { canonicalId, count, uz: meta.uz || raw, ru: meta.ru || raw, en: meta.en || raw }
      })
    const firstDate = allParsedActs.reduce((min, a) => (a.dateStr && a.dateStr < min ? a.dateStr : min), '9999-99-99')
    const firstYear = firstDate === '9999-99-99' ? new Date().getFullYear() : Number(firstDate.slice(0, 4))

    // the period: from–to (the director's period chooser); the old year/month still works
    const isDate = (v: string | null) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v)
    const pad = (n: number) => String(n).padStart(2, '0')
    let from = searchParams.get('from')
    let to = searchParams.get('to')
    if (!isDate(from) || !isDate(to)) {
      if (type === 'yearly') {
        from = `${year}-01-01`
        to = `${year}-12-31`
      } else {
        from = `${year}-${pad(month)}-01`
        to = `${year}-${pad(month)}-${pad(new Date(year, month, 0).getDate())}`
      }
    }
    if (from! > to!) [from, to] = [to, from]
    const product = searchParams.get('product') || ''

    const periodActs = allParsedActs.filter(
      (a) => a.dateStr >= from! && a.dateStr <= to! && (!product || a.canonicalId === product)
    )

    const total = periodActs.length
    const accepted = periodActs.filter((i) => i.status === 'ACCEPTED').length
    const rejected = periodActs.filter((i) => i.status === 'REJECTED').length
    const conditional = periodActs.filter((i) => i.status === 'CONDITIONAL').length
    const totalQuantity = Math.round(periodActs.reduce((sum, i) => sum + (i.kg || 0), 0) * 10) / 10

    type Tally = { name: string; count: number; totalQuantity: number; accepted: number; rejected: number }
    const tally = (keyOf: (a: (typeof periodActs)[number]) => string, nameOf: (a: (typeof periodActs)[number]) => string) => {
      const map = new Map<string, Tally>()
      for (const a of periodActs) {
        const key = keyOf(a)
        const t = map.get(key) || { name: nameOf(a), count: 0, totalQuantity: 0, accepted: 0, rejected: 0 }
        t.count++
        t.totalQuantity += a.kg || 0
        if (a.status === 'ACCEPTED') t.accepted++
        if (a.status === 'REJECTED') t.rejected++
        map.set(key, t)
      }
      return [...map.values()]
        .map((t) => ({ ...t, totalQuantity: Math.round(t.totalQuantity * 10) / 10 }))
        .sort((a, b) => b.count - a.count)
    }
    const byProduct = tally((a) => a.productName, (a) => a.productName).map((t, i) => ({ productId: i + 1, ...t }))
    const bySupplier = tally((a) => a.supplierName, (a) => a.supplierName).map((t, i) => ({ supplierId: i + 1, ...t }))

    const inspectorMap = new Map<string, { name: string; total: number; accepted: number; rejected: number; conditional: number; totalQuantity: number }>()
    for (const ins of periodActs) {
      const t = inspectorMap.get(ins.inspector) || { name: ins.inspector, total: 0, accepted: 0, rejected: 0, conditional: 0, totalQuantity: 0 }
      t.total++
      t.totalQuantity += ins.kg || 0
      if (ins.status === 'ACCEPTED') t.accepted++
      else if (ins.status === 'REJECTED') t.rejected++
      else if (ins.status === 'CONDITIONAL') t.conditional++
      inspectorMap.set(ins.inspector, t)
    }
    const byInspector = [...inspectorMap.values()]
      .map((item) => ({
        ...item,
        totalQuantity: Math.round(item.totalQuantity * 10) / 10,
        acceptRate: item.total > 0 ? Math.round((item.accepted / item.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total)

    // reasons count every rejected batch of the period, the paper ones too
    const reasonCounts: Record<string, number> = {}
    for (const r of periodActs) if (r.status === 'REJECTED') reasonCounts[r.category] = (reasonCounts[r.category] || 0) + 1
    const rejectedInspections = periodActs
      .filter((ins) => ins.status === 'REJECTED' || ins.status === 'CONDITIONAL')
      .sort((a, b) => b.dateStr.localeCompare(a.dateStr))
      .map((ins) => ({
        id: ins.id,
        actNumber: ins.actNumber,
        inspectionDate: ins.date.toISOString(),
        supplierName: ins.supplierName,
        productName: ins.productName,
        batchNumber: ins.actNumber,
        quantity: ins.quantity,
        quantityUnit: ins.quantityUnit,
        /** set for a paper act: shown instead of quantity + unit («—» when the act gives none) */
        quantityLabel: ins.source === 'paper' ? ins.quantityText || '—' : undefined,
        decisionAct: ins.decisionAct,
        temperature: ins.temperature,
        temperatureUnit: ins.temperatureUnit,
        conclusion: ins.conclusion,
        notes: ins.notes,
        inspector: ins.inspector,
        status: ins.status,
        rating: ins.rating,
        category: ins.category,
        images: ins.images,
        dateStr: ins.dateStr,
        /** the conditional-acceptance / rejection act (Акт условной приемки / забраковки) of this batch */
        qualityAct: null as null | { id: number; actNumber: string; kind: string; status: string },
      }))

    // the quality decision acts of the period (the reports page is where the director sees them):
    // each tied to its batch row by day and product; acts without a row are listed on their own
    const qualityActs = signedSystemActs
      .filter((q) => q.actDate >= from! && q.actDate <= to!)
      .map((q) => {
        const snap = (q.snapshot || {}) as Record<string, any>
        return {
          id: q.id,
          actNumber: q.actNumber,
          kind: q.kind,
          status: q.status,
          actDate: q.actDate,
          productName: String(snap.productName || ''),
          supplierName: String(snap.supplierName || ''),
          quantity: typeof snap.quantity === 'number' ? snap.quantity : null,
          unit: String(snap.unit || ''),
          canonicalId: inventoryMeta(String(snap.productName || '')).canonicalId,
          photos: (Array.isArray(q.photos) ? (q.photos as { url: string }[]) : []).map((ph) => ph.url),
          linked: false,
        }
      })
      .filter((q) => !product || q.canonicalId === product)
    for (const row of rejectedInspections) {
      const own = row.decisionAct?.startsWith('system:') ? Number(row.decisionAct.slice(7)) : null
      const q = own !== null ? qualityActs.find((x) => x.id === own) : undefined
      if (q) {
        q.linked = true
        row.qualityAct = { id: q.id, actNumber: q.actNumber, kind: q.kind, status: q.status }
      }
    }
    const viewerRole = (await getSession().catch(() => null))?.role || ''
    const paperActs = allPaperActs
      .filter((a) => a.actDate >= from! && a.actDate <= to! && (!product || a.canonicalId === product))
      .map((a) => ({
        id: a.id,
        kind: a.kind,
        actNumber: a.actNumber,
        actDate: a.actDate,
        productName: a.productName,
        canonicalId: a.canonicalId,
        names: namesOf(a.canonicalId, a.productName),
        supplierName: a.supplierName,
        quantity: a.quantity,
        unit: a.unit,
        quantityText: a.quantityText,
        reason: a.reason,
        decision: a.decision,
        accepted: a.accepted,
        photos: Array.isArray(a.photos) ? (a.photos as { url: string; originalUrl?: string; page?: number }[]) : [],
      }))

    const rejectionReasons = Object.entries(reasonCounts)
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count)

    // month by month over the period (the chart of a year or of several years)
    const monthlyData: {
      key: string
      year: number
      month: number
      total: number
      accepted: number
      rejected: number
      conditional: number
      quantity: number
      acceptRate: number
    }[] = []
    for (let y = Number(from!.slice(0, 4)), m = Number(from!.slice(5, 7)); `${y}-${pad(m)}` <= to!.slice(0, 7); m === 12 ? (y++, (m = 1)) : m++) {
      const key = `${y}-${pad(m)}`
      const acts = periodActs.filter((a) => a.dateStr.slice(0, 7) === key)
      const acc = acts.filter((a) => a.status === 'ACCEPTED').length
      monthlyData.push({
        key,
        year: y,
        month: m,
        total: acts.length,
        accepted: acc,
        rejected: acts.filter((a) => a.status === 'REJECTED').length,
        conditional: acts.filter((a) => a.status === 'CONDITIONAL').length,
        quantity: Math.round(acts.reduce((sum, a) => sum + (a.kg || 0), 0) * 10) / 10,
        acceptRate: acts.length > 0 ? Math.round((acc / acts.length) * 100) : 0,
      })
    }

    const acceptRate = total > 0 ? Math.round((accepted / total) * 100) : 0
    return NextResponse.json({
      from,
      to,
      product: product || null,
      products,
      firstYear,
      total,
      accepted,
      rejected,
      conditional,
      totalQuantity,
      acceptRate,
      yearlySummary: { total, accepted, rejected, conditional, totalQuantity, acceptRate },
      monthlyData,
      byProduct,
      bySupplier,
      byInspector,
      rejectedInspections,
      rejectionReasons,
      qualityActs: qualityActs.map((q) => ({ ...q, names: namesOf(q.canonicalId, q.productName) })),
      paperActs,
      viewerRole,
    })
  } catch (error) {
    console.error('Reports API error:', error)
    return NextResponse.json({ error: 'Server xatosi' }, { status: 500 })
  }
}
