'use client'

/**
 * A4 landscape print of a journal: title block, the official columns (header repeated on every page),
 * rows that do not split across pages, page numbers and signature lines.
 * Rendered only for print (hidden on screen).
 */
import React from 'react'

export interface PrintColumn {
  label: string
  /** relative width (the table is fixed-layout, widths are normalised to 100%) */
  width?: number
  align?: 'left' | 'center'
}

export default function PrintSheet({
  title,
  subtitle,
  columns,
  rows,
  signatures = [],
  rowTone,
}: {
  title: string
  subtitle: string
  columns: PrintColumn[]
  rows: string[][]
  signatures?: string[]
  /** light grey / pattern for rows to stand out in black and white print */
  rowTone?: (index: number) => 'normal' | 'warn' | 'bad'
}) {
  const NUM = 5 // the № column (room for 3 digits)
  const total = columns.reduce((n, c) => n + (c.width || 1), 0) + NUM
  const pct = (w: number) => `${((w / total) * 100).toFixed(2)}%`
  return (
    <div className="sanpin-print hidden print:block">
      <style>{`
        @page { size: A4 landscape; margin: 10mm 9mm 12mm 9mm; }
        @media print {
          html, body { background: #fff !important; }
          /* the app layout around the sheet: white page, no frame or offsets */
          /* the app frame is one screen high (h-screen, overflow hidden): let it grow so every page prints */
          html, body, *:has(.sanpin-print) { height: auto !important; min-height: 0 !important; max-height: none !important; overflow: visible !important; display: block !important; position: static !important; }
          *:has(.sanpin-print) { background: #fff !important; box-shadow: none !important; border-color: transparent !important; margin: 0 !important; padding: 0 !important; max-width: none !important; }
          .sanpin-print { color: #000; font-family: 'Times New Roman', Times, serif; font-size: 9.5pt; }
          .sanpin-print table { width: 100%; border-collapse: collapse; table-layout: fixed; }
          .sanpin-print thead { display: table-header-group; }
          .sanpin-print tr { break-inside: avoid; page-break-inside: avoid; }
          .sanpin-print th, .sanpin-print td { border: 0.6pt solid #000; padding: 3pt 4pt; vertical-align: top; word-wrap: break-word; overflow-wrap: anywhere; }
          .sanpin-print th { background: #e5e7eb !important; font-weight: 700; text-align: center; vertical-align: middle; font-size: 9pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .sanpin-print tr.warn td { background: #fef3c7 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .sanpin-print tr.bad td { background: #fee2e2 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9pt', marginBottom: '4pt' }}>
        <span>«Green Processing»</span>
        <span>СанПиН журнали</span>
      </div>
      <h1 style={{ textAlign: 'center', fontSize: '13pt', fontWeight: 700, margin: '0 0 2pt' }}>{title}</h1>
      <p style={{ textAlign: 'center', fontSize: '10pt', margin: '0 0 8pt' }}>{subtitle}</p>
      <table>
        <colgroup>
          <col style={{ width: pct(NUM) }} />
          {columns.map((c, i) => (
            <col key={i} style={{ width: pct(c.width || 1) }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th>№</th>
            {columns.map((c, i) => (
              <th key={i}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length + 1} style={{ textAlign: 'center', padding: '10pt' }}>
                Ёзувлар йўқ
              </td>
            </tr>
          )}
          {rows.map((r, i) => {
            const tone = rowTone?.(i) || 'normal'
            return (
              <tr key={i} className={tone === 'normal' ? '' : tone}>
                <td style={{ textAlign: 'center' }}>{i + 1}</td>
                {r.map((v, j) => (
                  <td key={j} style={{ textAlign: columns[j]?.align || 'left' }}>
                    {v}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
      {signatures.length > 0 && (
        <div style={{ display: 'flex', gap: '28pt', marginTop: '16pt', fontSize: '10pt', breakInside: 'avoid' }}>
          {signatures.map((s) => (
            <div key={s} style={{ flex: 1 }}>
              {s}: <span style={{ display: 'inline-block', width: '55%', borderBottom: '0.6pt solid #000' }}>&nbsp;</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
