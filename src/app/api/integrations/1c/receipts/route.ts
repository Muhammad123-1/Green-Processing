/**
 * GET /api/integrations/1c/receipts?from=YYYY-MM-DD&to=YYYY-MM-DD[&entity=Document_…] (admin, director)
 * Reads the posted goods receipts («Поступление товаров и услуг») of a period from 1C with their lines.
 * Read only: nothing is written to our database yet (first look at what 1C sends, then map it).
 */
import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { OneCError, odataDate, oneCList } from '@/lib/onec/odata'

export const dynamic = 'force-dynamic'

const isYmd = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!['ADMIN', 'DIRECTOR'].includes(String(session.role).toUpperCase())) return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 })
  const sp = request.nextUrl.searchParams
  const to = isYmd(sp.get('to')) ? sp.get('to')! : new Date().toISOString().slice(0, 10)
  const from = isYmd(sp.get('from')) ? sp.get('from')! : to
  // the document name differs between 1C configurations: it can be passed, see /ping for the list
  const entity = /^Document_[\p{L}\d_]+$/u.test(sp.get('entity') || '') ? sp.get('entity')! : 'Document_ПоступлениеТоваровУслуг'
  try {
    const docs = await oneCList<any>(entity, {
      filter: `Date ge ${odataDate(from)} and Date le ${odataDate(to, true)} and Posted eq true and DeletionMark eq false`,
      orderby: 'Date asc',
      expand: sp.get('expand') === '0' ? undefined : ['Контрагент'],
    })
    return NextResponse.json({
      from,
      to,
      entity,
      count: docs.length,
      // the first document as 1C sends it, to see its exact field names
      sample: docs[0] ?? null,
      documents: docs.map((d) => ({
        id: d.Ref_Key,
        number: d.Number,
        date: d.Date,
        supplier: d.Контрагент?.Description ?? null,
        supplierInn: d.Контрагент?.ИНН ?? null,
        supplierKey: d.Контрагент_Key ?? null,
        total: d.СуммаДокумента ?? null,
        lines: (d.Товары || []).map((l: any) => ({
          productKey: l.Номенклатура_Key,
          qty: l.Количество,
          price: l.Цена,
          sum: l.Сумма,
          vat: l.СуммаНДС ?? null,
        })),
      })),
    })
  } catch (e) {
    const err = e as OneCError
    return NextResponse.json({ error: err.message, status: err.status ?? null }, { status: 502 })
  }
}
