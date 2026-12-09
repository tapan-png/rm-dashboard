/** The proposal as a PDF: allocation today and after, market caps, and every action with its note */
import { format, parseISO } from 'date-fns'
import { formatCompactINR } from '@/lib/format'
import { PdfCanvas } from '@/lib/pdf'
import { ACTION_LABEL, type AllocationSnapshot, type ProposalAction } from '@/types/engagement'
import { BUCKET_LABEL, BUCKET_ORDER, type AssetBucket } from '@/types/portfolio'
import { capLabel } from './proposalPlan'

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
  pdf.text(L, y, `${f.modelName} · ${formatCompactINR(f.lumpsum)} now · ${formatCompactINR(f.sip)} a month · ${format(new Date(), 'd MMM yyyy')}`, { size: 9 })
  y += 20
  if (f.note) y = pdf.para(L, y, f.note, R - L, { size: 9.5, italic: true }) + 6

  // Allocation
  const table = (title: string, rows: [string, number, number][]) => {
    need(30 + rows.length * 14)
    pdf.text(L, y, title, { size: 11, bold: true })
    y += 16
    pdf.text(L, y, '', { size: 8 })
    pdf.text(360, y, 'Today', { size: 8, bold: true, align: 'right' })
    pdf.text(450, y, 'Proposed', { size: 8, bold: true, align: 'right' })
    pdf.text(R, y, 'Change', { size: 8, bold: true, align: 'right' })
    y += 4
    pdf.line(L, y, R, y)
    y += 12
    for (const [label, a, b] of rows) {
      const d = b - a
      pdf.text(L, y, label, { size: 9 })
      pdf.text(360, y, `${a.toFixed(1)}%`, { size: 9, align: 'right' })
      pdf.text(450, y, `${b.toFixed(1)}%`, { size: 9, align: 'right' })
      pdf.text(R, y, Math.abs(d) < 0.05 ? '–' : `${d > 0 ? '+' : '-'}${Math.abs(d).toFixed(1)} pts`, { size: 9, align: 'right' })
      y += 14
    }
    y += 8
  }
  const bucketKeys = BUCKET_ORDER.filter((k) => f.before.buckets[k] || f.after.buckets[k])
  table('Asset allocation', bucketKeys.map((k) => [BUCKET_LABEL[k as AssetBucket], f.before.buckets[k] ?? 0, f.after.buckets[k] ?? 0]))
  const capKeys = ['large', 'mid', 'small', 'us'].filter((k) => f.before.caps[k] || f.after.caps[k])
  if (capKeys.length) table('Equity by market cap', capKeys.map((k) => [capLabel(k), f.before.caps[k] ?? 0, f.after.caps[k] ?? 0]))

  // Actions
  need(40)
  pdf.text(L, y, 'What we’ll do', { size: 11, bold: true })
  y += 16
  for (const a of f.actions) {
    need(44)
    const amount = ['sip', 'stp', 'swp'].includes(a.kind) ? `${formatCompactINR(a.amount)} a month${a.months ? ` x ${a.months}` : ''}` : formatCompactINR(a.amount)
    pdf.text(L, y, ACTION_LABEL[a.kind], { size: 9, bold: true })
    pdf.para(100, y, `${a.name}${a.toName ? ` -> ${a.toName}` : ''}${a.startsOn ? ` (from ${format(parseISO(a.startsOn), 'MMM yyyy')})` : ''}`, 360, { size: 9 })
    pdf.text(R, y, amount, { size: 9, align: 'right' })
    y += 12
    y = pdf.para(100, y, a.note, R - 100, { size: 8.5 }) + 4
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
