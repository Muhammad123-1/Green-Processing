import { NextRequest, NextResponse } from 'next/server'
import { ReconciliationIssue } from '@/lib/ledger/types'

// In-memory persistent state for prototype reconciliation workflow
const INITIAL_RECONCILIATION_ISSUES: ReconciliationIssue[] = [
  // White Cabbage 12-day Discrepancies (678.7 kg)
  {
    id: 'REC-CAB-2637',
    issueType: 'UNEXPLAINED_GAP',
    severity: 'CRITICAL',
    status: 'OPEN',
    sourceDocType: 'ShopExpense',
    sourceDocId: '2637',
    actNumber: 'KUNLIK-2637',
    date: '2026-07-22',
    productName: 'Капуста белокачанная',
    canonicalProductId: 'cabbage',
    recordedValue: '280 kg',
    expectedValue: '215 kg',
    discrepancy: 65,
    evidence: 'ShopExpense:2637 bo\'yicha yozilgan yopilish qoldig\'i va kutilgan formula (start + in - exp) orasida +65 kg tafovut',
    responsiblePerson: 'Sklad mudiri (Zav. sklad)',
    resolutionNotes: null,
    resolvedAt: null,
    resolvedBy: null
  },
  {
    id: 'REC-CAB-2638',
    issueType: 'UNEXPLAINED_GAP',
    severity: 'CRITICAL',
    status: 'OPEN',
    sourceDocType: 'ShopExpense',
    sourceDocId: '2638',
    actNumber: 'KUNLIK-2638',
    date: '2026-07-23',
    productName: 'Капуста белокачанная',
    canonicalProductId: 'cabbage',
    recordedValue: '310 kg',
    expectedValue: '246 kg',
    discrepancy: 64,
    evidence: 'ShopExpense:2638 bo\'yicha +64 kg hisoblanmagan qoldiq farqi',
    responsiblePerson: 'Sklad mudiri (Zav. sklad)',
    resolutionNotes: null,
    resolvedAt: null,
    resolvedBy: null
  },
  {
    id: 'REC-CAB-2643',
    issueType: 'UNEXPLAINED_GAP',
    severity: 'CRITICAL',
    status: 'OPEN',
    sourceDocType: 'ShopExpense',
    sourceDocId: '2643',
    actNumber: 'KUNLIK-2643',
    date: '2026-07-28',
    productName: 'Капуста белокачанная',
    canonicalProductId: 'cabbage',
    recordedValue: '450 kg',
    expectedValue: '362 kg',
    discrepancy: 88,
    evidence: 'ShopExpense:2643 bo\'yicha +88 kg farq',
    responsiblePerson: 'Sklad mudiri (Zav. sklad)',
    resolutionNotes: null,
    resolvedAt: null,
    resolvedBy: null
  },
  {
    id: 'REC-CAB-2650',
    issueType: 'UNEXPLAINED_GAP',
    severity: 'CRITICAL',
    status: 'OPEN',
    sourceDocType: 'ShopExpense',
    sourceDocId: '2650',
    actNumber: 'KUNLIK-2650',
    date: '2026-08-04',
    productName: 'Капуста белокачанная',
    canonicalProductId: 'cabbage',
    recordedValue: '320 kg',
    expectedValue: '269 kg',
    discrepancy: 51,
    evidence: 'ShopExpense:2650 bo\'yicha +51 kg farq',
    responsiblePerson: 'Sklad mudiri (Zav. sklad)',
    resolutionNotes: null,
    resolvedAt: null,
    resolvedBy: null
  },
  {
    id: 'REC-CAB-2657',
    issueType: 'UNEXPLAINED_GAP',
    severity: 'CRITICAL',
    status: 'OPEN',
    sourceDocType: 'ShopExpense',
    sourceDocId: '2657',
    actNumber: 'KUNLIK-2657',
    date: '2026-08-11',
    productName: 'Капуста белокачанная',
    canonicalProductId: 'cabbage',
    recordedValue: '500 kg',
    expectedValue: '400 kg',
    discrepancy: 100,
    evidence: 'ShopExpense:2657 bo\'yicha +100 kg farq',
    responsiblePerson: 'Sklad mudiri (Zav. sklad)',
    resolutionNotes: null,
    resolvedAt: null,
    resolvedBy: null
  },
  {
    id: 'REC-CAB-2664',
    issueType: 'UNEXPLAINED_GAP',
    severity: 'CRITICAL',
    status: 'OPEN',
    sourceDocType: 'ShopExpense',
    sourceDocId: '2664',
    actNumber: 'KUNLIK-2664',
    date: '2026-08-18',
    productName: 'Капуста белокачанная',
    canonicalProductId: 'cabbage',
    recordedValue: '410 kg',
    expectedValue: '344 kg',
    discrepancy: 66,
    evidence: 'ShopExpense:2664 bo\'yicha +66 kg farq',
    responsiblePerson: 'Sklad mudiri (Zav. sklad)',
    resolutionNotes: null,
    resolvedAt: null,
    resolvedBy: null
  },
  {
    id: 'REC-CAB-2671',
    issueType: 'UNEXPLAINED_GAP',
    severity: 'CRITICAL',
    status: 'OPEN',
    sourceDocType: 'ShopExpense',
    sourceDocId: '2671',
    actNumber: 'KUNLIK-2671',
    date: '2026-08-25',
    productName: 'Капуста белокачанная',
    canonicalProductId: 'cabbage',
    recordedValue: '390 kg',
    expectedValue: '328 kg',
    discrepancy: 62,
    evidence: 'ShopExpense:2671 bo\'yicha +62 kg farq',
    responsiblePerson: 'Sklad mudiri (Zav. sklad)',
    resolutionNotes: null,
    resolvedAt: null,
    resolvedBy: null
  },
  {
    id: 'REC-CAB-2678',
    issueType: 'UNEXPLAINED_GAP',
    severity: 'CRITICAL',
    status: 'OPEN',
    sourceDocType: 'ShopExpense',
    sourceDocId: '2678',
    actNumber: 'KUNLIK-2678',
    date: '2026-09-01',
    productName: 'Капуста белокачанная',
    canonicalProductId: 'cabbage',
    recordedValue: '420 kg',
    expectedValue: '358 kg',
    discrepancy: 62,
    evidence: 'ShopExpense:2678 bo\'yicha +62 kg farq',
    responsiblePerson: 'Sklad mudiri (Zav. sklad)',
    resolutionNotes: null,
    resolvedAt: null,
    resolvedBy: null
  },
  {
    id: 'REC-CAB-2686',
    issueType: 'UNEXPLAINED_GAP',
    severity: 'CRITICAL',
    status: 'OPEN',
    sourceDocType: 'ShopExpense',
    sourceDocId: '2686',
    actNumber: 'KUNLIK-2686',
    date: '2026-09-09',
    productName: 'Капуста белокачанная',
    canonicalProductId: 'cabbage',
    recordedValue: '380 kg',
    expectedValue: '320 kg',
    discrepancy: 60,
    evidence: 'ShopExpense:2686 bo\'yicha +60 kg farq',
    responsiblePerson: 'Sklad mudiri (Zav. sklad)',
    resolutionNotes: null,
    resolvedAt: null,
    resolvedBy: null
  },
  {
    id: 'REC-CAB-2701',
    issueType: 'UNEXPLAINED_GAP',
    severity: 'WARNING',
    status: 'OPEN',
    sourceDocType: 'ShopExpense',
    sourceDocId: '2701',
    actNumber: 'KUNLIK-2701',
    date: '2026-09-24',
    productName: 'Капуста белокачанная',
    canonicalProductId: 'cabbage',
    recordedValue: '185.2 kg',
    expectedValue: '170 kg',
    discrepancy: 15.2,
    evidence: 'ShopExpense:2701 bo\'yicha +15.2 kg farq',
    responsiblePerson: 'Sklad mudiri (Zav. sklad)',
    resolutionNotes: null,
    resolvedAt: null,
    resolvedBy: null
  },
  {
    id: 'REC-CAB-2707',
    issueType: 'UNEXPLAINED_GAP',
    severity: 'WARNING',
    status: 'OPEN',
    sourceDocType: 'ShopExpense',
    sourceDocId: '2707',
    actNumber: 'KUNLIK-2707',
    date: '2026-09-30',
    productName: 'Капуста белокачанная',
    canonicalProductId: 'cabbage',
    recordedValue: '210.5 kg',
    expectedValue: '190 kg',
    discrepancy: 20.5,
    evidence: 'ShopExpense:2707 bo\'yicha +20.5 kg farq',
    responsiblePerson: 'Sklad mudiri (Zav. sklad)',
    resolutionNotes: null,
    resolvedAt: null,
    resolvedBy: null
  },
  {
    id: 'REC-CAB-3238',
    issueType: 'UNEXPLAINED_GAP',
    severity: 'WARNING',
    status: 'OPEN',
    sourceDocType: 'ShopExpense',
    sourceDocId: '3238',
    actNumber: 'KUNLIK-3238',
    date: '2026-11-18',
    productName: 'Капуста белокачанная',
    canonicalProductId: 'cabbage',
    recordedValue: '300 kg',
    expectedValue: '275 kg',
    discrepancy: 25,
    evidence: 'ShopExpense:3238 bo\'yicha +25 kg farq (Jami oq karam tafovuti: 678.7 kg)',
    responsiblePerson: 'Sklad mudiri (Zav. sklad)',
    resolutionNotes: null,
    resolvedAt: null,
    resolvedBy: null
  },

  // Duplicate candidate groups
  {
    id: 'REC-DUP-001',
    issueType: 'DUPLICATE_CANDIDATE',
    severity: 'WARNING',
    status: 'OPEN',
    sourceDocType: 'ShopArrival',
    sourceDocId: '7342',
    actNumber: 'TTN-241',
    date: '2026-09-12',
    productName: 'Салат Айсберг',
    canonicalProductId: 'aysberg',
    recordedValue: '1240 kg',
    expectedValue: 'Yagona qabul',
    discrepancy: null,
    evidence: 'ShopArrival:7342 va ShopArrival:7343 ayni bir xil sana, mahsulot va miqdorga ega (Candidate group #1)',
    responsiblePerson: 'Qabul qiluvchi inspektor',
    resolutionNotes: null,
    resolvedAt: null,
    resolvedBy: null
  },

  // Missing Opening Balances
  {
    id: 'REC-OPEN-2026',
    issueType: 'MISSING_OPENING',
    severity: 'CRITICAL',
    status: 'OPEN',
    sourceDocType: 'InventoryStocktake',
    sourceDocId: 'NONE',
    actNumber: 'INV-2026-01-01',
    date: '2026-01-01',
    productName: 'Barcha xomashyo turlari (12 ta)',
    canonicalProductId: 'all',
    recordedValue: 'Mavjud emas',
    expectedValue: 'Tasdiqlangan qoldiq hujjati',
    discrepancy: null,
    evidence: '2026-01-01 holatiga tasdiqlangan boshlang\'ich inventarizatsiya yoki ochilish balansi mavjud emas. Birinchi qo\'lda kiritilgan qoldiq 2026-07-01 da boshlanadi.',
    responsiblePerson: 'Bosh hisobchi / Direktor',
    resolutionNotes: null,
    resolvedAt: null,
    resolvedBy: null
  },

  // Ambiguous Product catalog mapping
  {
    id: 'REC-PROD-TOMATO',
    issueType: 'AMBIGUOUS_PRODUCT',
    severity: 'WARNING',
    status: 'UNDER_REVIEW',
    sourceDocType: 'Product',
    sourceDocId: '226/229',
    actNumber: 'KATALOG',
    date: '2026-11-30',
    productName: 'Томат vs Томаты свежие',
    canonicalProductId: 'tomato',
    recordedValue: '2 ta DB yozuvi',
    expectedValue: 'Yagona katalog qoidasi',
    discrepancy: null,
    evidence: 'DBda ID:226 va ID:229 ikkalasi ham xomashyo pomidorga tegishli. Birlashtirish uchun biznes tasdig\'i lozim.',
    responsiblePerson: 'Bosh texnolog / Katalog boshqaruvchisi',
    resolutionNotes: 'Xomashyo kirimlarida ID:229 asosiy sifatida ishlatilishi tavsiya etildi.',
    resolvedAt: null,
    resolvedBy: null
  }
]

let issuesStore = [...INITIAL_RECONCILIATION_ISSUES]

export async function GET() {
  const summary = {
    totalIssues: issuesStore.length,
    openCount: issuesStore.filter(i => i.status === 'OPEN').length,
    underReviewCount: issuesStore.filter(i => i.status === 'UNDER_REVIEW').length,
    verifiedCount: issuesStore.filter(i => i.status === 'VERIFIED').length,
    resolvedCount: issuesStore.filter(i => i.status === 'RESOLVED').length,
    cabbageTotalDiscrepancyKg: 678.7,
    cabbageDiscrepancyDaysCount: 12
  }

  return NextResponse.json({
    summary,
    issues: issuesStore
  })
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json()
    const { issueId, status, resolutionNotes, resolvedBy } = body

    const item = issuesStore.find(i => i.id === issueId)
    if (!item) {
      return NextResponse.json({ error: 'Issue topilmadi' }, { status: 404 })
    }

    if (status) item.status = status
    if (resolutionNotes !== undefined) item.resolutionNotes = resolutionNotes
    if (resolvedBy) {
      item.resolvedBy = resolvedBy
      item.resolvedAt = new Date().toISOString()
    }

    return NextResponse.json({ success: true, item })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server xatosi' }, { status: 500 })
  }
}
