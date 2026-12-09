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

export type Rgb = [number, number, number]

/**
 * A CSS colour (a token like var(--chart-1) included) as 0–1 RGB, so PDFs use
 * the same palette as the screen. Falls back to grey outside a browser.
 */
export function cssRgb(color: string): Rgb {
  try {
    const el = document.createElement('span')
    el.style.color = color
    document.body.appendChild(el)
    const resolved = getComputedStyle(el).color
    el.remove()
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.fillStyle = resolved
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
    return [r / 255, g / 255, b / 255]
  } catch {
    return [0.6, 0.6, 0.6]
  }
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

  return assemble(pages)
}

function assemble(pages: string[]): Blob {
  // Objects: 1 catalog, 2 pages, 3 regular font, 4 bold font, then a page + content pair per page
  const objs: string[] = []
  const kids = pages.map((_, i) => `${7 + i * 2} 0 R`).join(' ')
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objs[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
  objs[5] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>'
  objs[6] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-BoldOblique /Encoding /WinAnsiEncoding >>'
  pages.forEach((content, i) => {
    const pageId = 7 + i * 2
    objs[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> /Contents ${pageId + 1} 0 R >>`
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

/**
 * Draw a page by coordinates (points, origin at the top-left of an A4 page):
 * text, lines and boxes. For forms that need a fixed layout.
 */
export class PdfCanvas {
  private pages: string[][] = [[]]
  private get ops() {
    return this.pages[this.pages.length - 1]
  }
  readonly width = PAGE_W
  readonly height = PAGE_H

  newPage() {
    this.pages.push([])
  }

  text(x: number, y: number, s: string, opts: { size?: number; bold?: boolean; italic?: boolean; align?: 'left' | 'right' | 'center' } = {}) {
    const size = opts.size ?? 9
    const t = clean(s)
    const w = widthOf(s, size)
    const left = opts.align === 'right' ? x - w : opts.align === 'center' ? x - w / 2 : x
    const font = opts.bold && opts.italic ? 'F4' : opts.bold ? 'F2' : opts.italic ? 'F3' : 'F1'
    this.ops.push(`BT /${font} ${size} Tf ${left.toFixed(1)} ${(PAGE_H - y).toFixed(1)} Td (${t}) Tj ET`)
  }

  /** Text wrapped to a width; returns the y below the last line */
  para(x: number, y: number, s: string, width: number, opts: { size?: number; bold?: boolean; italic?: boolean; leading?: number } = {}) {
    const size = opts.size ?? 9
    const lead = opts.leading ?? size * 1.35
    let line = ''
    for (const word of s.split(' ')) {
      const next = line ? `${line} ${word}` : word
      if (widthOf(next, size) > width && line) {
        this.text(x, y, line, opts)
        y += lead
        line = word
      } else line = next
    }
    if (line) this.text(x, y, line, opts)
    return y + lead
  }

  line(x1: number, y1: number, x2: number, y2: number, width = 0.6) {
    this.ops.push(`${width} w ${x1} ${PAGE_H - y1} m ${x2} ${PAGE_H - y2} l S`)
  }

  rect(x: number, y: number, w: number, h: number, width = 0.6) {
    this.ops.push(`${width} w ${x} ${PAGE_H - y - h} ${w} ${h} re S`)
  }

  /** A filled polygon, colour as 0–1 RGB */
  fillPolygon(points: [number, number][], rgb: Rgb) {
    if (points.length < 3) return
    const [r, g, b] = rgb.map((v) => v.toFixed(3))
    const path = points.map(([x, y], i) => `${x.toFixed(1)} ${(PAGE_H - y).toFixed(1)} ${i ? 'l' : 'm'}`).join(' ')
    this.ops.push(`q ${r} ${g} ${b} rg ${path} h f Q`)
  }

  fillRect(x: number, y: number, w: number, h: number, rgb: Rgb) {
    this.fillPolygon([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], rgb)
  }

  /**
   * A pie (or donut, with `hole`) centred on cx, cy. Slices start at twelve
   * o'clock and go clockwise; values needn't add to 100.
   */
  pie(cx: number, cy: number, radius: number, slices: { value: number; rgb: Rgb }[], hole = 0) {
    const total = slices.reduce((s, x) => s + x.value, 0)
    if (!total) return
    let a = -Math.PI / 2
    for (const sl of slices) {
      const sweep = (sl.value / total) * Math.PI * 2
      if (sweep <= 0) continue
      const steps = Math.max(2, Math.ceil(sweep / (Math.PI / 60)))
      const outer: [number, number][] = []
      for (let i = 0; i <= steps; i++) {
        const t = a + (sweep * i) / steps
        outer.push([cx + radius * Math.cos(t), cy + radius * Math.sin(t)])
      }
      const inner: [number, number][] = []
      if (hole > 0) for (let i = steps; i >= 0; i--) {
        const t = a + (sweep * i) / steps
        inner.push([cx + hole * Math.cos(t), cy + hole * Math.sin(t)])
      }
      this.fillPolygon(hole > 0 ? [...outer, ...inner] : [[cx, cy], ...outer], sl.rgb)
      a += sweep
    }
  }

  toBlob(): Blob {
    return assemble(this.pages.map((p) => p.join('\n')))
  }
}
