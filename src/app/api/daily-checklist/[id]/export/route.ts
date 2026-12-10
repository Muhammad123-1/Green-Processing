import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import ExcelJS from 'exceljs'
import path from 'path'
import fs from 'fs'

type Params = { params: Promise<{ id: string }> }

export async function GET(req: Request, { params }: Params) {
  try {
    const { id } = await params
    const checklistId = parseInt(id)
    if (isNaN(checklistId)) {
      return NextResponse.json({ error: "Noto'g'ri ID" }, { status: 400 })
    }

    const doc = await prisma.dailyQCChecklist.findUnique({
      where: { id: checklistId },
    })

    if (!doc) {
      return NextResponse.json({ error: 'Topilmadi' }, { status: 404 })
    }

    const form = JSON.parse(doc.formData || '{}')

    const templatePath = path.join(process.cwd(), 'data', 'FSSC_22000_QC_Checklist_3Languages_Fixed.xlsx')

    if (fs.existsSync(templatePath)) {
      const workbook = new ExcelJS.Workbook()
      await workbook.xlsx.readFile(templatePath)
      const ws = workbook.worksheets[0]

      // Fill Metadata (Rows 4-5)
      ws.getCell('A4').value = `Сана / Дата / Date: « ${doc.date} »`
      ws.getCell('C4').value = `Смена / Shift: ${doc.shift === '1' ? '[✓] 1-Смена   [  ] 2-Смена' : '[  ] 1-Смена   [✓] 2-Смена'}`
      ws.getCell('E4').value = `Назоратчи / Контролер / Inspector: ${doc.inspector || form.inspectorName || ''}`
      ws.getCell('G4').value = `Линия / Линия / Line: ${doc.lineName || '—'}`

      ws.getCell('A5').value = `Смена бошлиғи / Мастер / Supervisor: ${doc.supervisor || form.supervisorName || ''}`
      ws.getCell('C5').value = `Партия № / Партия № / Batch №: ${doc.batchNumber || ''}`
      ws.getCell('E5').value = `Брак / Брак / Rejected: ${doc.rejectedKg ?? '—'} кг (kg)`
      ws.getCell('G5').value = `Умумий чиқиш / Выход / Total Output: ${doc.totalOutputBox ?? '—'} коробка / box`

      // Section 1: Packaging status per product (template rows 9-14). An unchecked product stays blank, never "OK".
      const statusP = (val: unknown) => (val === true ? '✓ Мос / OK\n(ОПРП / OPRP)' : val === false ? '✗ Н/К (Не соотв)' : '—')
      const PACK_ROWS: Record<string, number> = { lemon: 9, cucumber: 10, tomato: 11, iceberg: 12, onion: 13, coleslaw: 14 }
      const legacyPack: Record<string, unknown> = {
        lemon: form.packLemon, cucumber: form.packCucumber, tomato: form.packTomato,
        iceberg: form.packIceberg, onion: form.packOnion, coleslaw: form.packColeslaw,
      }
      const packItems: any[] = Array.isArray(form.packagingItems) ? form.packagingItems : []
      for (const [id, row] of Object.entries(PACK_ROWS)) {
        const item = packItems.find((p) => p?.id === id)
        ws.getCell(`H${row}`).value = statusP(item ? item.statusOk : packItems.length ? null : legacyPack[id])
      }
      const customItems = packItems.filter((p) => p && !(p.id in PACK_ROWS))
      customItems.forEach((c: any, idx: number) => {
        ws.spliceRows(15 + idx, 0, [
          String(7 + idx),
          c.nameUz ? (c.nameSub ? `${c.nameUz}\n${c.nameSub}` : c.nameUz) : `Маҳсулот ${7 + idx}`,
          c.packWeight || '',
          c.packsPerBox || '',
          c.boxTotalWeight || '',
          c.weightTolerance || '—',
          c.inspectionFrequency || '',
          statusP(c.statusOk),
        ])
      })
      const offset = customItems.length

      // Section 2: Process & Safety (Rows 18-31 + offset). Empty readings stay empty.
      const statusT = (val: unknown) => (val === true ? '[✓] Мос / OK' : val === false ? '[✗] Н/К (Не соотв)' : '[  ] —')
      const v = (x: unknown) => (x == null || String(x).trim() === '' ? '—' : String(x))
      const tick = (x: unknown) => (x === true ? '✓' : x === false ? '✗' : ' ')
      const row = (r: number, reading: string, key: string) => {
        ws.getCell(`D${r + offset}`).value = reading
        ws.getCell(`E${r + offset}`).value = statusT(form[`${key}Ok`])
        if (form[`${key}Disc`]) ws.getCell(`F${r + offset}`).value = form[`${key}Disc`]
        if (form[`${key}Act`]) ws.getCell(`G${r + offset}`).value = form[`${key}Act`]
      }
      const six = (prefix: string, unit: string) => {
        const c = [1, 2, 3, 4, 5, 6].map((i) => `${i}) ${v(form[`${prefix}${i}`])}${form[`${prefix}${i}`] ? unit : ''}`)
        return `${c[0]}  ${c[1]}\n${c[2]}  ${c[3]}\n${c[4]}  ${c[5]}`
      }

      row(18, `08:00: [ ${v(form.rawMaterialTemp1)} ] °C\n14:00: [ ${v(form.rawMaterialTemp2)} ] °C${form.rawMaterialTemp3 ? `\n__:__: [ ${form.rawMaterialTemp3} ] °C` : ''}`, 'rawMaterial')
      row(19, form.cleaningOk === true ? 'Соғлом / Чисто: [✓]' : form.cleaningOk === false ? 'Соғлом / Чисто: [✗]' : '—', 'cleaning')
      row(20, `Калибр / Размер:\n[ ${v(form.cuttingSize)} ] мм (mm)`, 'cutting')
      row(21, six('dezTemp', '°C'), 'dezTemp')
      row(22, six('dezChlorine', 'ppm'), 'dezChlorine')
      // the norms the shop's disinfection journal works by (the template still printed +1…+3 °C and 300 mg/l)
      ws.getCell('B21').value = 'Дезинфекция ваннаси / Ванна дезинфекции / Bath\nUZB: +2°C … +6°C\nRUS: +2°C … +6°C\nENG: +2°C … +6°C'
      ws.getCell('B22').value = 'Дезинфекция ваннаси / Ванна дезинфекции / Bath\nUZB: 50 … 100 ppm\nRUS: 50 … 100 ppm\nENG: 50 … 100 ppm'
      row(23, `Коул-Слоу Доза:\n[ ${v(form.preservative)} ] г/кг (g/kg)`, 'preservative')
      row(24, form.residualChlorineOk === true ? '[✓] 0 mg/l (OK)' : form.residualChlorineOk === false ? '[✗] Хлор бор / Есть' : '—', 'residualChlorine')
      row(25, form.dryingOk === true ? 'Салфетка: [✓] Қуруқ / Dry' : form.dryingOk === false ? 'Салфетка: [✗] Нам / Wet' : '—', 'drying')
      row(26, form.inspectionOk === true ? 'Визуал: [✓] Тоза / Clean' : form.inspectionOk === false ? 'Визуал: [✗] Нотоза' : '—', 'inspection')
      row(27, `Лимон: [ ${v(form.weightLemon)} ] дона\n1 kg: [ ${v(form.weight1kg)} ] g\n0.5 kg: [ ${v(form.weight500g)} ] g`, 'weight')
      // sealing keeps its status under sealingStatusOk
      ws.getCell(`D${28 + offset}`).value = form.sealingStatusOk === true ? 'Шов: [✓] Герметик / OK' : form.sealingStatusOk === false ? 'Шов: [✗] Ҳаво бор / Утечка' : '—'
      ws.getCell(`E${28 + offset}`).value = statusT(form.sealingStatusOk)
      if (form.sealingDisc) ws.getCell(`F${28 + offset}`).value = form.sealingDisc
      if (form.sealingAct) ws.getCell(`G${28 + offset}`).value = form.sealingAct
      row(29, `Fe:[${tick(form.metalFe)}] NonFe:[${tick(form.metalNonFe)}] SS:[${tick(form.metalSs)}]`, 'metal')
      row(30, `Эрталаб: [ ${v(form.fgStoreTemp)} ] °C\nКечқурун: [ ${v(form.fgStoreTemp2)} ] °C`, 'fgStore')
      row(31, `Тозалик: [${tick(form.hygieneClean)}]\nМахсус кийим: [${tick(form.hygieneGear)}]`, 'hygiene')

      // Section 3: Sign-Offs (Row 34 + offset)
      const sign = (title: string, name: unknown, time: unknown) => `${title}\nФ.И.Ш: ${v(name)}\nВақт: ${v(time)}`
      ws.getCell(`A${34 + offset}`).value = sign('СНБ (ОТК) Назоратчиси\nКонтролер ОКК / QC Inspector', form.inspectorName || doc.inspector, form.inspectorTime)
      ws.getCell(`D${34 + offset}`).value = sign('Смена бошлиғи\nМастер смены / Shift Supervisor', form.supervisorName || doc.supervisor, form.supervisorTime)
      ws.getCell(`F${34 + offset}`).value = sign('Сифат мутахассиси\nИнженер по качеству / QA Engineer', form.qaEngineerName, form.qaEngineerTime)

      const buffer = await workbook.xlsx.writeBuffer()

      return new NextResponse(buffer, {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="QC_Checklist_${doc.date}_Smena-${doc.shift}.xlsx"`,
        },
      })
    }

    // Fallback: standard workbook generation
    const workbook = new ExcelJS.Workbook()
    const worksheet = workbook.addWorksheet('Smena Yakuni (QC)')
    worksheet.addRow({ param: 'YAGONA KUNLIK QC CHECK-LIST', value: '', norm: '' })
    const buffer = await workbook.xlsx.writeBuffer()

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="Checklist_${doc.date}_Smena-${doc.shift}.xlsx"`,
      },
    })
  } catch (error: any) {
    console.error('Excel export error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
