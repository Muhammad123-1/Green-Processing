import { NextRequest, NextResponse } from 'next/server'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import QRCode from 'qrcode'
import { getSession } from '@/app/actions/auth'
import { canViewSupply } from '@/lib/supplyAuth'
import { getDigitalDocumentById } from '@/lib/digitalDocumentService'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

const CYR_MAP: Record<string, string> = {
  А: 'A', Б: 'B', В: 'V', Г: 'G', Д: 'D', Е: 'E', Ё: 'Yo', Ж: 'Zh', З: 'Z', И: 'I', Й: 'Y', К: 'K', Л: 'L',
  М: 'M', Н: 'N', О: 'O', П: 'P', Р: 'R', С: 'S', Т: 'T', У: 'U', Ф: 'F', Х: 'Kh', Ц: 'Ts', Ч: 'Ch', Ш: 'Sh',
  Щ: 'Shch', Ъ: '', Ы: 'Y', Ь: '', Э: 'E', Ю: 'Yu', Я: 'Ya', Ў: "O'", Қ: 'Q', Ғ: "G'", Ҳ: 'H',
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l',
  м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: "o'", қ: 'q', ғ: "g'", ҳ: 'h',
  '‘': "'", '’': "'", '“': '"', '”': '"', '—': '-', '№': '#',
}

function toPdfAsciiSafe(val: unknown): string {
  return String(val ?? '')
    .split('')
    .map((ch) => CYR_MAP[ch] ?? ch)
    .join('')
    .replace(/[^\x20-\x7E]/g, ' ')
}

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canViewSupply(session.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { id } = await params
    const doc = await getDigitalDocumentById(decodeURIComponent(id))
    if (!doc) return NextResponse.json({ error: 'Hujjat topilmadi' }, { status: 404 })

    const { searchParams } = new URL(req.url)
    const lang = searchParams.get('lang') || 'uz'
    const origin = req.nextUrl.origin
    const verifyUrl = `${origin}/documents/${encodeURIComponent(doc.id)}`

    const pdf = await PDFDocument.create()
    const page = pdf.addPage([595, 842])
    const font = await pdf.embedFont(StandardFonts.Helvetica)
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold)

    // Embed QR code pointing to authenticated ERP viewer
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 140, margin: 1 })
    const qrBytes = Buffer.from(qrDataUrl.split(',')[1], 'base64')
    const qrImg = await pdf.embedPng(qrBytes)
    page.drawImage(qrImg, { x: 470, y: 710, width: 85, height: 85 })

    let y = 790
    const draw = (text: string, size = 10, isBold = false, x = 40) => {
      page.drawText(toPdfAsciiSafe(text), {
        x,
        y,
        size,
        font: isBold ? bold : font,
        color: rgb(0.1, 0.12, 0.16),
      })
    }

    draw('GREEN PROCESSING ERP - ELEKTRON HUJJAT / NAKLADNOY', 13, true)
    y -= 20
    draw(`Doc #: ${doc.docNumber}   |   Type: ${doc.docType}   |   Status: ${doc.status}`, 10, true)
    y -= 16
    draw(`Effective Date: ${doc.effectiveDate}   |   Created: ${doc.createdAt.slice(0, 10)}   |   By: ${doc.createdByName}`, 9)
    y -= 14
    draw(`Supplier: ${doc.supplierName || '-'}   |   Warehouse: ${doc.warehouseName || '-'}`, 9)
    y -= 14
    draw(`Approved By: ${doc.approvedByName || 'NOT APPROVED'}   |   Posted By: ${doc.postedByName || 'NOT POSTED'}`, 9)
    y -= 12
    draw(`Note: QR code verifies document identity only after ERP login; approval requires server RBAC.`, 8)
    y -= 24

    // Table Header
    draw('#', 9, true, 40)
    draw('Product (ID)', 9, true, 65)
    draw('Batch', 9, true, 240)
    draw('Plan', 9, true, 315)
    draw('Actual', 9, true, 375)
    draw('Price', 9, true, 440)
    draw('Total', 9, true, 505)
    y -= 6
    page.drawLine({ start: { x: 40, y }, end: { x: 555, y }, thickness: 0.8, color: rgb(0.7, 0.7, 0.7) })
    y -= 14

    for (const l of doc.lines) {
      if (y < 80) break
      const prodLabel = lang === 'ru' ? l.productNameRu : lang === 'en' ? l.productNameEn : l.productNameUz
      draw(String(l.lineNo), 9, false, 40)
      draw(`${prodLabel.slice(0, 26)} (#${l.productId ?? '-'})`, 8.5, false, 65)
      draw(l.batchNumber || '-', 8.5, false, 240)
      draw(l.plannedQuantity != null ? `${l.plannedQuantity} ${l.unit}` : '-', 8.5, false, 315)
      draw(`${l.actualQuantity} ${l.unit}`, 8.5, false, 375)
      draw(l.unitPrice != null ? String(l.unitPrice) : '-', 8.5, false, 440)
      draw(l.lineAmount != null ? String(l.lineAmount) : '-', 8.5, false, 505)
      y -= 15
    }

    y -= 10
    page.drawLine({ start: { x: 40, y }, end: { x: 555, y }, thickness: 0.8, color: rgb(0.7, 0.7, 0.7) })
    y -= 16
    draw(
      `TOTAL (${doc.currency}): ${doc.totalAmount != null ? doc.totalAmount.toLocaleString('en-US') : 'N/A'}`,
      10,
      true,
      40
    )

    const bytes = await pdf.save()
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${doc.docNumber}.pdf"`,
      },
    })
  } catch (error: any) {
    console.error('Digital document PDF error:', error)
    return NextResponse.json({ error: error?.message || 'PDF yaratishda xatolik' }, { status: 500 })
  }
}
