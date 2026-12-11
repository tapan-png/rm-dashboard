/** The proposal as a PDF: allocation today and after, market caps, and every action with its note */
import { format, parseISO } from 'date-fns'
import { formatCompactINR } from '@/lib/format'
import { cssRgb, PdfCanvas, type Rgb } from '@/lib/pdf'
import { ACTION_LABEL, type AllocationSnapshot, type ProposalAction } from '@/types/engagement'
import { BUCKET_LABEL, BUCKET_ORDER, type AssetBucket } from '@/types/portfolio'
import { BUCKET_COLOR } from '../bits'
import { capLabel, groupActions } from './proposalPlan'

const CAP_COLOR: Record<string, string> = { large: 'var(--chart-1)', mid: 'var(--chart-2)', small: 'var(--chart-3)', us: 'var(--chart-4)' }

export interface ProposalPdfInput {
  ref: string
  clientName: string
  rm: { name: string; designation: string; arn: string; euin?: string }
  modelName: string
  lumpsum: number
  sip: number
  note: string
  before: AllocationSnapshot
  after: AllocationSnapshot
  actions: ProposalAction[]
}

const L = 40
const R = 555

export function proposalPdf(f: ProposalPdfInput): Blob {
  const pdf = new PdfCanvas()
  let y = 50
  const need = (h: number) => {
    if (y + h > pdf.height - 50) {
      pdf.newPage()
      y = 50
    }
  }

  pdf.text(L, y, 'BILLIONS', { size: 14, bold: true })
  pdf.text(R, y, `Proposal ${f.ref}`, { size: 9, align: 'right' })
  y += 26
  pdf.text(L, y, `Model portfolio plan for ${f.clientName}`, { size: 15, bold: true })
  y += 16
  // Goal plans name every goal's model, so the line can wrap
  y = pdf.para(L, y, `${f.modelName} · ${formatCompactINR(f.lumpsum)} now · ${formatCompactINR(f.sip)} a month · ${format(new Date(), 'd MMM yyyy')}`, R - L, { size: 9 }) + 8
  if (f.note) y = pdf.para(L, y, f.note, R - L, { size: 9.5, italic: true }) + 6

  // Allocation and market caps: a donut for today and one for the plan, with a legend of paired bars
  const grey = cssRgb('var(--muted-foreground)')
  const chart = (title: string, keys: string[], label: (k: string) => string, color: (k: string) => Rgb, before: Record<string, number>, after: Record<string, number>) => {
    if (!keys.length) return
    const rowH = 20
    const h = Math.max(128, 34 + keys.length * rowH)
    need(h + 30)
    y += 6
    pdf.text(L, y, title, { size: 11, bold: true })
    y += 14
    const top = y
    // Two donuts
    for (const [i, which, data] of [[0, 'Today', before], [1, 'Proposed', after]] as const) {
      const cx = L + 55 + i * 120
      const cy = top + 56
      pdf.pie(cx, cy, 48, keys.map((k) => ({ value: data[k] ?? 0, rgb: color(k) })), 26)
      pdf.text(cx, cy + 3, which, { size: 8.5, bold: true, align: 'center' })
    }
    // Legend: swatch, name, today and proposed bars, change
    const lx = 300
    pdf.text(lx + 150, top + 6, 'Today', { size: 7.5, align: 'right' })
    pdf.text(lx + 205, top + 6, 'Proposed', { size: 7.5, align: 'right' })
    pdf.text(R, top + 6, 'Change', { size: 7.5, align: 'right' })
    let ly = top + 22
    for (const k of keys) {
      const a0 = before[k] ?? 0
      const b0 = after[k] ?? 0
      const d = b0 - a0
      pdf.fillRect(lx, ly - 7, 7, 7, color(k))
      pdf.text(lx + 11, ly, label(k), { size: 8.5 })
      pdf.text(lx + 150, ly, `${a0.toFixed(1)}%`, { size: 8.5, align: 'right' })
      pdf.text(lx + 205, ly, `${b0.toFixed(1)}%`, { size: 8.5, bold: true, align: 'right' })
      pdf.text(R, ly, Math.abs(d) < 0.05 ? '-' : `${d > 0 ? '+' : '-'}${Math.abs(d).toFixed(1)} pts`, { size: 8.5, align: 'right' })
      // Paired bars under the row: today in grey, proposed in the class colour
      pdf.fillRect(lx + 11, ly + 5, Math.max(0.5, (a0 / 100) * 200), 2, grey)
      pdf.fillRect(lx + 11, ly + 8, Math.max(0.5, (b0 / 100) * 200), 2, color(k))
      ly += rowH
    }
    y = top + h
  }
  const bucketKeys = BUCKET_ORDER.filter((k) => f.before.buckets[k] || f.after.buckets[k])
  chart('Asset allocation', bucketKeys, (k) => BUCKET_LABEL[k as AssetBucket], (k) => cssRgb(BUCKET_COLOR[k] ?? 'var(--muted-foreground)'), f.before.buckets, f.after.buckets)
  const capKeys = ['large', 'mid', 'small', 'us'].filter((k) => f.before.caps[k] || f.after.caps[k])
  chart('Equity by market cap', capKeys, capLabel, (k) => cssRgb(CAP_COLOR[k] ?? 'var(--muted-foreground)'), f.before.caps, f.after.caps)

  // Actions, clubbed under one heading per kind
  need(40)
  pdf.text(L, y, 'What we will do', { size: 11, bold: true })
  y += 16
  for (const g of groupActions(f.actions)) {
    const monthly = ['sip', 'stp', 'swp'].includes(g.kind)
    need(50)
    pdf.text(L, y, ACTION_LABEL[g.kind], { size: 10, bold: true })
    pdf.text(R, y, `${g.items.length} ${g.items.length === 1 ? 'fund' : 'funds'} | ${formatCompactINR(g.total)}${monthly ? ' a month' : ''}`, { size: 8.5, align: 'right' })
    y += 4
    pdf.line(L, y, R, y, 0.4)
    y += 12
    for (const a of g.items) {
      need(36)
      const amount = monthly ? `${formatCompactINR(a.amount)} a month${a.months ? ` x ${a.months}` : ''}` : formatCompactINR(a.amount)
      pdf.para(L + 10, y, `${a.name}${a.toName ? ` -> ${a.toName}` : ''}${a.startsOn ? ` (from ${format(parseISO(a.startsOn), 'MMM yyyy')})` : ''}`, 400, { size: 9, bold: true })
      pdf.text(R, y, amount, { size: 9, align: 'right' })
      y += 12
      y = pdf.para(L + 10, y, a.note, R - L - 10, { size: 8.5 }) + 5
    }
    y += 6
  }

  need(60)
  y += 10
  pdf.line(L, y, R, y)
  y += 14
  pdf.text(L, y, `${f.rm.name}, ${f.rm.designation} · ARN ${f.rm.arn}${f.rm.euin ? ` · EUIN ${f.rm.euin}` : ''}`, { size: 8.5 })
  y += 12
  pdf.para(L, y, 'Mutual fund investments are subject to market risks; read all scheme-related documents carefully. Tax figures are estimates under current rules. Nothing is bought or sold until you approve it in the Billions app.', R - L, { size: 7.5 })
  return pdf.toBlob()
}
