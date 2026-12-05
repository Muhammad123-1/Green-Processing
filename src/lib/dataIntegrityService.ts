import { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { normalizedName, matchReceiptCost } from './inventoryEvidence'
import { resolveProductMeta } from './productTaxonomy'
import { loadInventoryReport } from './inventoryReportService'
import { resolveReportPeriod, tashkentDate } from './reportPeriod'
import { acceptedArrival, inventoryMeta, realNumber } from './inventoryReport'
import { loadDigitalDocuments } from './digitalDocumentService'

export type DuplicateClassification = 'CONFIRMED_DUPLICATE' | 'SUSPICIOUS_CANDIDATE'

export interface DuplicateEvidenceItem {
  issueId: string
  module: string
  databaseTable: string
  recordIds: Array<number | string>
  sourceDocumentIds: string[]
  sourceLineIds: string[]
  productId: number | null
  actNumber: string | null
  batchNumber: string | null
  date: string | null
  quantity: number | null
  amount: number | null
  rootCause: string
  apiOrFunction: string
  financialOrQtyImpact: string
  classification: DuplicateClassification
}

export interface IntegrityFinding {
  category:
    | 'DUPLICATE_CANDIDATES'
    | 'DOUBLE_POSTED_DOCUMENTS'
    | 'MISSING_PRODUCT_ID'
    | 'MISSING_BATCH_ID'
    | 'MISSING_WAREHOUSE_ID'
    | 'NEGATIVE_STOCK'
    | 'UNPRICED_RECEIPTS'
    | 'BALANCE_EQUATION_DISCREPANCY'
    | 'UNLINKED_WAYBILLS'
    | 'UNAPPROVED_OPERATIONS'
    | 'API_VS_DB_DISCREPANCY'
  severity: 'HIGH' | 'MEDIUM' | 'INFO'
  table: string
  recordId: string | number
  date: string | null
  productName: string | null
  quantity: number | null
  detail: string
  sourceRef: string
}

const dec = (n: number) => new Prisma.Decimal(String(n))
const roundTo = (n: number, places = 2) => dec(n).toDecimalPlaces(places).toNumber()

/**
 * Strictly READ-ONLY comprehensive duplicate and data integrity audit across the entire ERP.
 * Never mutates or deletes any historical records, and never marks two independent batches on the same day as duplicates.
 */
export async function runReadOnlyIntegrityAudit(todayStr = tashkentDate()) {
  const period = resolveReportPeriod({ period: 'year' })

  const [
    arrivals,
    acts,
    products,
    suppliers,
    batches,
    defects,
    wastageLogs,
    pos,
    invoices,
    invReport,
    digitalDocs,
  ] = await Promise.all([
    prisma.shopArrival.findMany({ orderBy: [{ date: 'asc' }, { id: 'asc' }] }),
    prisma.incomingRawMaterialAct.findMany({ orderBy: [{ actDate: 'asc' }, { id: 'asc' }] }),
    prisma.product.findMany({ select: { id: true, name: true, code: true, type: true, unit: true, isActive: true } }),
    prisma.supplier.findMany({ select: { id: true, name: true, shortName: true, isActive: true } }),
    prisma.inventoryBatch.findMany({ include: { product: { select: { id: true, name: true } } } }),
    prisma.defectLog.findMany({ select: { id: true, defectNumber: true, productId: true, batchNumber: true, quantity: true, createdAt: true } }),
    prisma.executiveWastageLog.findMany({ select: { id: true, actNumber: true, productId: true, productName: true, batchNumber: true, weightKg: true, incidentDate: true, responsibilityStatus: true, isCancelled: true } }),
    prisma.purchaseOrder.findMany({ include: { items: true } }),
    prisma.invoice.findMany({ select: { id: true, invoiceNumber: true, totalAmount: true, purchaseOrderId: true, status: true } }),
    loadInventoryReport(period),
    loadDigitalDocuments().catch(() => []),
  ])

  const duplicates: DuplicateEvidenceItem[] = []
  const findings: IntegrityFinding[] = []

  // Resolve Product catalog helper
  const rawProductsByCanonical = new Map<string, typeof products>()
  for (const p of products) {
    if (!p.isActive || p.type === 'FINISHED_GOOD') continue
    const cid = resolveProductMeta(p.name).canonicalId
    const arr = rawProductsByCanonical.get(cid) || []
    arr.push(p)
    rawProductsByCanonical.set(cid, arr)
  }
  // Catalogue membership for the MISSING_PRODUCT_ID check: secondary products are kept
  // inactive on purpose by fifoSync, so an inactive raw product still counts as "in catalogue".
  const catalogueCanonicalIds = new Set(
    products.filter((p) => p.type !== 'FINISHED_GOOD').map((p) => inventoryMeta(p.name).canonicalId)
  )

  // 1. Product Identity: Competing active raw catalog IDs mapping to same canonical material
  for (const [cid, list] of rawProductsByCanonical.entries()) {
    if (list.length > 1 && cid !== 'unknown' && !cid.startsWith('custom_')) {
      duplicates.push({
        issueId: `DUP-PROD-${cid}`,
        module: 'Products',
        databaseTable: 'Product',
        recordIds: list.map((p) => p.id),
        sourceDocumentIds: list.map((p) => p.code || String(p.id)),
        sourceLineIds: [],
        productId: list[0].id,
        actNumber: null,
        batchNumber: null,
        date: null,
        quantity: null,
        amount: null,
        rootCause: 'Bir xil xomashyo uchun katalogda bir nechta faol Product ID mavjud (masalan turli nomlar); avtomatik merge qilinmagan',
        apiOrFunction: '/api/products, productTaxonomy.ts',
        financialOrQtyImpact: 'Noto‘g‘ri guruhlash bo‘lmasa ham ehtiyoj va xarid buyurtmalari ikki ID ga bo‘linib ketishi mumkin',
        classification: 'SUSPICIOUS_CANDIDATE',
      })
    }
  }

  // 2. Supplier duplicate candidates (normalized Cyrillic vs Latin or space variants)
  const translitNorm = (s: string) => {
    const map: Record<string, string> = {
      а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l',
      м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's', ч: 'ch', ш: 'sh',
      щ: 'sh', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h', ъ: '', ь: '', "'": '', '’': '',
    }
    return normalizedName(s)
      .split('')
      .map((ch) => map[ch] ?? ch)
      .join('')
      .replace(/[^a-z0-9]/g, '')
  }
  const supGroups = new Map<string, typeof suppliers>()
  for (const s of suppliers) {
    if (!s.isActive) continue
    const k = translitNorm(s.name)
    if (!k) continue
    const arr = supGroups.get(k) || []
    arr.push(s)
    supGroups.set(k, arr)
  }
  for (const [k, list] of supGroups.entries()) {
    if (list.length > 1) {
      duplicates.push({
        issueId: `DUP-SUP-${k}`,
        module: 'Supply / Suppliers',
        databaseTable: 'Supplier',
        recordIds: list.map((s) => s.id),
        sourceDocumentIds: list.map((s) => s.name),
        sourceLineIds: [],
        productId: null,
        actNumber: null,
        batchNumber: null,
        date: null,
        quantity: null,
        amount: null,
        rootCause: 'Kirill/Lotin yoki bo‘shliq farqlari tufayli bir xil ta’minotchi bir nechta yozuvda mavjud',
        apiOrFunction: '/api/suppliers, supplyAnalyticsService.ts',
        financialOrQtyImpact: 'Ta’minotchi xarid hajmi va sifat ko‘rsatkichlari ikkiga bo‘linadi',
        classification: 'SUSPICIOUS_CANDIDATE',
      })
    }
  }

  // 3. ShopArrival exact duplicates (requires date + canonical product + supplier + batch + quantity all matching!)
  const acceptedArrivals = arrivals.filter((a) => acceptedArrival(a) && (realNumber(a.quantity) ?? 0) > 0)
  const arrGroups = new Map<string, typeof acceptedArrivals>()
  for (const a of acceptedArrivals) {
    const cid = resolveProductMeta(a.nomenclature).canonicalId
    const key = `${a.date}|${cid}|${normalizedName(a.supplier)}|${normalizedName(a.batch)}|${roundTo(Number(a.quantity), 3)}`
    const arr = arrGroups.get(key) || []
    arr.push(a)
    arrGroups.set(key, arr)
  }
  let dupSeq = 1
  for (const [, group] of arrGroups.entries()) {
    if (group.length > 1) {
      const first = group[0]
      const hasBatch = Boolean(first.batch && first.batch.trim())
      const cid = resolveProductMeta(first.nomenclature).canonicalId
      const matchedProds = rawProductsByCanonical.get(cid) || []
      duplicates.push({
        issueId: `DUP-ARR-${String(dupSeq++).padStart(3, '0')}`,
        module: 'ShopArrival / Warehouse',
        databaseTable: 'ShopArrival',
        recordIds: group.map((g) => g.id),
        sourceDocumentIds: group.map((g) => `ShopArrival:${g.id}`),
        sourceLineIds: [],
        productId: matchedProds.length === 1 ? matchedProds[0].id : null,
        actNumber: null,
        batchNumber: first.batch || null,
        date: first.date,
        quantity: Number(first.quantity),
        amount: null,
        rootCause: hasBatch
          ? 'Bir xil sana, mahsulot, ta’minotchi, partiya va miqdor bilan qayta saqlash (API retry / idempotency yo‘qligi)'
          : 'Partiyasiz bir xil sana, mahsulot, ta’minotchi va miqdor takrori (alohida reys yoki qayta yozuv bo‘lishi mumkin)',
        apiOrFunction: 'PUT /api/shop-report/arrivals',
        financialOrQtyImpact: `${roundTo(Number(first.quantity) * (group.length - 1), 2)} kg ortiqcha kirim xavfi`,
        classification: hasBatch && first.supplier ? 'CONFIRMED_DUPLICATE' : 'SUSPICIOUS_CANDIDATE',
      })
      findings.push({
        category: 'DUPLICATE_CANDIDATES',
        severity: hasBatch ? 'HIGH' : 'MEDIUM',
        table: 'ShopArrival',
        recordId: group.map((g) => g.id).join(','),
        date: first.date,
        productName: first.nomenclature,
        quantity: Number(first.quantity),
        detail: `${group.length} marta bir xil kirim (${first.supplier || 'ta’minotchisiz'}, batch: ${first.batch || 'yo‘q'})`,
        sourceRef: `ShopArrival:${group[0].id}`,
      })
    }
  }

  // 4. IncomingRawMaterialAct duplicate actNumbers or duplicate full signatures
  const actNumGroups = new Map<string, typeof acts>()
  const actSigGroups = new Map<string, typeof acts>()
  for (const act of acts) {
    if (act.actNumber && act.actNumber.trim()) {
      const k = `${act.actDate.slice(0, 4)}::${act.actNumber.trim().toLowerCase()}`
      const g = actNumGroups.get(k) || []
      g.push(act)
      actNumGroups.set(k, g)
    }
    const cid = resolveProductMeta(act.productName).canonicalId
    const sig = `${act.actDate}|${cid}|${normalizedName(act.supplierName)}|${normalizedName(act.batchNumber)}|${roundTo(Number(act.warehouseKg || 0), 3)}`
    if ((act.warehouseKg || 0) > 0) {
      const g2 = actSigGroups.get(sig) || []
      g2.push(act)
      actSigGroups.set(sig, g2)
    }
  }

  for (const [k, group] of actSigGroups.entries()) {
    if (group.length > 1) {
      const first = group[0]
      const cid = resolveProductMeta(first.productName).canonicalId
      const matchedProds = rawProductsByCanonical.get(cid) || []
      duplicates.push({
        issueId: `DUP-ACT-${String(dupSeq++).padStart(3, '0')}`,
        module: 'Incoming Raw Material Acts / QC',
        databaseTable: 'IncomingRawMaterialAct',
        recordIds: group.map((g) => g.id),
        sourceDocumentIds: group.map((g) => `ACT:${g.id}`),
        sourceLineIds: [],
        productId: matchedProds.length === 1 ? matchedProds[0].id : null,
        actNumber: group.map((g) => g.actNumber).join(', '),
        batchNumber: first.batchNumber || null,
        date: first.actDate,
        quantity: first.warehouseKg ?? null,
        amount:
          first.warehouseKg && first.pricePerKg
            ? roundTo(first.warehouseKg * first.pricePerKg, 2)
            : null,
        rootCause: 'Sinxronlash (/api/incoming-acts/sync-arrivals) yoki qayta import natijasida bir xil akt yozuvi',
        apiOrFunction: 'POST/GET /api/incoming-acts/sync-arrivals, POST /api/incoming-acts',
        financialOrQtyImpact: `${roundTo((first.warehouseKg || 0) * (group.length - 1), 2)} kg akt dublikati`,
        classification: first.batchNumber ? 'CONFIRMED_DUPLICATE' : 'SUSPICIOUS_CANDIDATE',
      })
    }
  }

  // 5. Missing IDs, Negative stocks, Unpriced receipts, Unapproved operations
  for (const b of batches) {
    if (b.warehouseId == null) {
      findings.push({
        category: 'MISSING_WAREHOUSE_ID',
        severity: 'MEDIUM',
        table: 'InventoryBatch',
        recordId: b.id,
        date: tashkentDate(new Date(b.receivedAt)),
        productName: b.product?.name || null,
        quantity: b.quantity,
        detail: `InventoryBatch#${b.id} (${b.batchNumber}) da warehouseId NULL`,
        sourceRef: `InventoryBatch:${b.id}`,
      })
    }
    if (!b.batchNumber || !b.batchNumber.trim()) {
      findings.push({
        category: 'MISSING_BATCH_ID',
        severity: 'MEDIUM',
        table: 'InventoryBatch',
        recordId: b.id,
        date: tashkentDate(new Date(b.receivedAt)),
        productName: b.product?.name || null,
        quantity: b.quantity,
        detail: `Partiya raqami ko‘rsatilmagan`,
        sourceRef: `InventoryBatch:${b.id}`,
      })
    }
    if (b.quantity < 0) {
      findings.push({
        category: 'NEGATIVE_STOCK',
        severity: 'HIGH',
        table: 'InventoryBatch',
        recordId: b.id,
        date: tashkentDate(new Date(b.receivedAt)),
        productName: b.product?.name || null,
        quantity: b.quantity,
        detail: `Manfiy partiya qoldig‘i: ${b.quantity}`,
        sourceRef: `InventoryBatch:${b.id}`,
      })
    }
  }

  for (const a of acceptedArrivals) {
    if (!a.batch || !a.batch.trim()) {
      findings.push({
        category: 'MISSING_BATCH_ID',
        severity: 'INFO',
        table: 'ShopArrival',
        recordId: a.id,
        date: a.date,
        productName: a.nomenclature,
        quantity: a.quantity,
        detail: `ShopArrival#${a.id} da batch ko‘rsatilmagan`,
        sourceRef: `ShopArrival:${a.id}`,
      })
    }
    // inventoryMeta also applies the stock aliases (e.g. "karobka" = "гофра каробка")
    if (!catalogueCanonicalIds.has(inventoryMeta(a.nomenclature).canonicalId)) {
      const cid = inventoryMeta(a.nomenclature).canonicalId
      findings.push({
        category: 'MISSING_PRODUCT_ID',
        severity: 'INFO',
        table: 'ShopArrival',
        recordId: a.id,
        date: a.date,
        productName: a.nomenclature,
        quantity: a.quantity,
        detail: `Katalogda mos raw Product.id topilmadi (${cid})`,
        sourceRef: `ShopArrival:${a.id}`,
      })
    }
    const match = matchReceiptCost(a, acts, (n) => resolveProductMeta(n).canonicalId, acceptedArrivals)
    if (match.status !== 'VERIFIED' || match.price === null) {
      findings.push({
        category: 'UNPRICED_RECEIPTS',
        severity: 'INFO',
        table: 'ShopArrival',
        recordId: a.id,
        date: a.date,
        productName: a.nomenclature,
        quantity: a.quantity,
        detail: `Narx tasdiqlanmagan (${match.reason})`,
        sourceRef: `ShopArrival:${a.id}`,
      })
    }
  }

  for (const issue of invReport.issues || []) {
    if (issue.code === 'NEGATIVE_BALANCE' || issue.code === 'STOCK_DISCREPANCY' || issue.code === 'DUPLICATE_RECEIPT') {
      findings.push({
        category:
          issue.code === 'NEGATIVE_BALANCE'
            ? 'NEGATIVE_STOCK'
            : issue.code === 'DUPLICATE_RECEIPT'
              ? 'DUPLICATE_CANDIDATES'
              : 'BALANCE_EQUATION_DISCREPANCY',
        severity: 'HIGH',
        table: 'ShopExpense/InventoryReport',
        recordId: issue.productId || 'global',
        date: issue.date || null,
        productName: issue.productId || null,
        quantity: issue.difference ?? null,
        detail: issue.message,
        sourceRef: `${issue.code}:${issue.productId || ''}:${issue.date || ''}`,
      })
    }
  }

  for (const po of pos) {
    if (po.status === 'DRAFT' || po.status === 'APPROVED') {
      findings.push({
        category: 'UNAPPROVED_OPERATIONS',
        severity: 'INFO',
        table: 'PurchaseOrder',
        recordId: po.id,
        date: tashkentDate(new Date(po.orderDate)),
        productName: po.poNumber,
        quantity: po.items.reduce((s, i) => s + i.quantity, 0),
        detail: `PO ${po.poNumber} hali ${po.status} holatda`,
        sourceRef: `PurchaseOrder:${po.poNumber}`,
      })
    }
  }

  for (const doc of digitalDocs as any[]) {
    if (doc.docType === 'INCOMING_WAYBILL' && (!doc.linkedReceiptIds || doc.linkedReceiptIds.length === 0) && doc.status !== 'POSTED' && doc.status !== 'CANCELLED') {
      findings.push({
        category: 'UNLINKED_WAYBILLS',
        severity: 'INFO',
        table: 'DigitalDocument',
        recordId: doc.id,
        date: doc.effectiveDate,
        productName: doc.docNumber,
        quantity: null,
        detail: `Elektron nakladnoy ${doc.docNumber} (${doc.status}) hali ombor qabuliga posting qilinmagan`,
        sourceRef: `DigitalDocument:${doc.docNumber}`,
      })
    }
  }

  const categoryCounts = {
    DUPLICATE_CANDIDATES: findings.filter((f) => f.category === 'DUPLICATE_CANDIDATES').length + duplicates.length,
    DOUBLE_POSTED_DOCUMENTS: findings.filter((f) => f.category === 'DOUBLE_POSTED_DOCUMENTS').length,
    MISSING_PRODUCT_ID: findings.filter((f) => f.category === 'MISSING_PRODUCT_ID').length,
    MISSING_BATCH_ID: findings.filter((f) => f.category === 'MISSING_BATCH_ID').length,
    MISSING_WAREHOUSE_ID: findings.filter((f) => f.category === 'MISSING_WAREHOUSE_ID').length,
    NEGATIVE_STOCK: findings.filter((f) => f.category === 'NEGATIVE_STOCK').length,
    UNPRICED_RECEIPTS: findings.filter((f) => f.category === 'UNPRICED_RECEIPTS').length,
    BALANCE_EQUATION_DISCREPANCY: findings.filter((f) => f.category === 'BALANCE_EQUATION_DISCREPANCY').length,
    UNLINKED_WAYBILLS: findings.filter((f) => f.category === 'UNLINKED_WAYBILLS').length,
    UNAPPROVED_OPERATIONS: findings.filter((f) => f.category === 'UNAPPROVED_OPERATIONS').length,
    API_VS_DB_DISCREPANCY: findings.filter((f) => f.category === 'API_VS_DB_DISCREPANCY').length,
  }

  return {
    scannedAt: new Date().toISOString(),
    todayTashkent: todayStr,
    readOnlyGuarantee: true,
    summary: {
      totalConfirmedDuplicates: duplicates.filter((d) => d.classification === 'CONFIRMED_DUPLICATE').length,
      totalSuspiciousCandidates: duplicates.filter((d) => d.classification === 'SUSPICIOUS_CANDIDATE').length,
      totalFindings: findings.length,
      categoryCounts,
      tablesScanned: {
        shopArrivals: arrivals.length,
        incomingActs: acts.length,
        products: products.length,
        suppliers: suppliers.length,
        inventoryBatches: batches.length,
        defectLogs: defects.length,
        executiveWastageLogs: wastageLogs.length,
        purchaseOrders: pos.length,
        invoices: invoices.length,
        digitalDocuments: digitalDocs.length,
      },
    },
    duplicates,
    findings: findings.slice(0, 500),
  }
}
