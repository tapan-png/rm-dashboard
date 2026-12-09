/**
 * A tiny PDF writer for plain statements: A4 pages of text lines in Helvetica.
 * Enough for demo downloads an RM can forward on WhatsApp; no images or fonts.
 */

export interface PdfLine {
  text: string
  size?: number
  bold?: boolean
  /** Extra space above, in points */
  gap?: number
  /** A second column, right-aligned */
  right?: string
}

const PAGE_W = 595
const PAGE_H = 842
const MARGIN = 50

/** PDF's built-in fonts only cover Latin-1, so swap the rupee sign and typographic marks */
const clean = (s: string) =>
  s
    .replace(/₹/g, 'Rs ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/−/g, '-')
    .replace(/·/g, '|')
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')

/** Rough Helvetica width, for right-aligning numbers */
const widthOf = (s: string, size: number) => s.length * size * 0.52

export function buildPdf(lines: PdfLine[]): Blob {
  const pages: string[] = []
  let ops: string[] = []
  let y = PAGE_H - MARGIN
  const flush = () => {
    pages.push(ops.join('\n'))
    ops = []
    y = PAGE_H - MARGIN
  }
  for (const l of lines) {
    const size = l.size ?? 10
    y -= (l.gap ?? 0) + size * 1.45
    if (y < MARGIN) {
      flush()
      y -= size * 1.45
    }
    const font = l.bold ? 'F2' : 'F1'
    ops.push(`BT /${font} ${size} Tf ${MARGIN} ${y.toFixed(1)} Td (${clean(l.text)}) Tj ET`)
    if (l.right) {
      const r = clean(l.right)
      ops.push(`BT /${font} ${size} Tf ${(PAGE_W - MARGIN - widthOf(r, size)).toFixed(1)} ${y.toFixed(1)} Td (${r}) Tj ET`)
    }
  }
  flush()

  // Objects: 1 catalog, 2 pages, 3 regular font, 4 bold font, then a page + content pair per page
  const objs: string[] = []
  const kids = pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objs[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
  pages.forEach((content, i) => {
    const pageId = 5 + i * 2
    objs[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageId + 1} 0 R >>`
    objs[pageId + 1] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`
  })

  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  for (let i = 1; i < objs.length; i++) {
    offsets[i] = out.length
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`
  }
  const xref = out.length
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`
  for (let i = 1; i < objs.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return new Blob([out], { type: 'application/pdf' })
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
