/**
 * Attachments compose can build from the dashboard: statements, the latest
 * proposal, factsheets and research notes. Each is a real PDF (so its size is
 * real and the RM can open it), handed back with its EmailAttachment chip.
 */
import { format } from 'date-fns'
import { blendText, customerById, holdingsOf, modelById, profileOf, proposalsOf } from '@/api/customers'
import { proposalPdf } from '@/features/client360/model/proposalPdf'
import { STATEMENT_GROUPS, financialYears, statementLines } from '@/features/client360/reports/statements'
import { buildPdf, type PdfLine } from '@/lib/pdf'
import { formatDate, formatNumber } from '@/lib/format'
import { catalogProduct } from '@/mocks/catalog'
import { resourceById } from '@/mocks/resources'
import type { EmailAttachment } from '@/types/inbox'
import type { Product } from '@/types/product'
import type { RmProfile } from '@/types/user'
import type { AttachRequest } from './clientContext'

export interface BuiltAttachment {
  attachment: EmailAttachment
  blob?: Blob
}

const PDF = 'application/pdf'
const kb = (b: Blob) => Math.max(1, Math.round(b.size / 1024))
const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '-')
const asPdf = (name: string, blob: Blob): BuiltAttachment => ({ attachment: { name: safe(name), type: PDF, sizeKb: kb(blob) }, blob })
/** Helvetica in the PDF writer has no rupee sign */
const rs = (s: string) => s.replace(/₹/g, 'Rs ').replace(/−/g, '-')

export type StatementKind = 'holding' | 'cg'

/** A statement for the client's mutual funds (or the first product group they hold) */
export function buildStatement(clientId: string, kind: StatementKind, now = new Date()): BuiltAttachment | undefined {
  const c = customerById(clientId)
  if (!c) return undefined
  const holdings = holdingsOf(clientId)
  const group = STATEMENT_GROUPS.find((g) => g.id === 'mf' && holdings.some((h) => h.source === 'billions' && g.classes.includes(h.assetClass))) ??
    STATEMENT_GROUPS.find((g) => holdings.some((h) => h.source === 'billions' && g.classes.includes(h.assetClass)) && g.reports.some((r) => r.id === kind))
  const def = group?.reports.find((r) => r.id === kind)
  if (!group || !def) return undefined
  const period = kind === 'holding' ? `As on ${format(now, 'd MMM yyyy')}` : financialYears(now)[0].label
  const lines = statementLines(c, profileOf(c).pan, group, def, period, holdings).map((l) => ({ ...l, text: rs(l.text), right: l.right ? rs(l.right) : undefined }))
  return asPdf(`${c.name} ${group.name} ${def.name} ${kind === 'holding' ? format(now, 'd MMM yyyy') : period}.pdf`, buildPdf(lines))
}

export function hasStatement(clientId: string) {
  return holdingsOf(clientId).some((h) => h.source === 'billions')
}

/** The proposal PDF, only for proposals the client can already see (never ones under IC review) */
export function buildProposal(clientId: string, proposalId: string, rm: RmProfile): BuiltAttachment | undefined {
  const p = proposalsOf(clientId).find((x) => x.id === proposalId)
  if (!p || !p.actions || !p.before || !p.after) return undefined
  if (!['sent', 'viewed', 'accepted', 'declined', 'expired'].includes(p.status)) return undefined
  const name = customerById(p.clientId)?.name ?? 'Client'
  const blob = proposalPdf({
    ref: p.ref,
    clientName: name,
    rm: { name: rm.name, designation: rm.designation, arn: rm.arn, euin: rm.euin },
    modelName: p.blend?.length ? `Goal plan: ${blendText(p.clientId, p.blend)}` : (modelById(p.modelId)?.name ?? ''),
    lumpsum: p.lumpsum,
    sip: p.sip,
    note: p.note,
    before: p.before,
    after: p.after,
    actions: p.actions,
  })
  return asPdf(`${p.ref} ${name} proposal.pdf`, blob)
}

const pct = (n: number | null | undefined) => (n === null || n === undefined ? 'n/a' : `${n > 0 ? '+' : n < 0 ? '-' : ''}${Math.abs(n).toFixed(1)}%`)

/** A one-page factsheet from the same numbers as Research */
export function buildFactsheet(productId: string): BuiltAttachment | undefined {
  const p: Product | undefined = catalogProduct(productId)
  if (!p) return undefined
  const lines: PdfLine[] = [
    { text: p.name, size: 18, bold: true },
    { text: `${p.house} | ${p.category} | Factsheet as at 30 November 2026`, size: 10, gap: 2 },
    { text: 'Illustrative: a fictional product for the Billions RM dashboard demo. Not an offer or advice.', size: 8, gap: 4 },
    { text: 'Key facts', size: 12, bold: true, gap: 14 },
    { text: 'Benchmark', right: p.benchmark },
    { text: 'Fund manager', right: `${p.manager}, since ${formatDate(p.managerSince)}` },
    { text: 'Assets under management', right: `Rs ${formatNumber(p.aumCr)} Cr` },
    { text: 'Yearly cost', right: `${p.costPct.toFixed(2)}%` },
    { text: 'Exit load', right: p.exitLoad },
    { text: 'Returns (annualised)', size: 12, bold: true, gap: 14 },
    { text: 'Period', right: 'Fund  |  Benchmark', bold: true },
    { text: '1 year', right: `${pct(p.returns.y1)}  |  ${pct(p.benchmarkReturns.y1)}` },
    { text: '3 years', right: `${pct(p.returns.y3)}  |  ${pct(p.benchmarkReturns.y3)}` },
    { text: '5 years', right: `${pct(p.returns.y5)}  |  ${pct(p.benchmarkReturns.y5)}` },
    ...(p.holdings.length ? [{ text: 'Top holdings', size: 12, bold: true, gap: 14 } as PdfLine, ...p.holdings.slice(0, 8).map((h) => ({ text: `${h.name} (${h.sector})`, right: `${h.weight.toFixed(1)}%` }))] : []),
    { text: 'Mutual fund investments are subject to market risks, read all scheme related documents carefully. Past performance does not guarantee future returns.', size: 8, gap: 18 },
  ]
  return asPdf(`${p.name} factsheet Nov 2026.pdf`, buildPdf(lines))
}

/** A research note or article written for clients */
export function buildResearch(resourceId: string): BuiltAttachment | undefined {
  const r = resourceById(resourceId)
  if (!r) return undefined
  const lines: PdfLine[] = [
    { text: 'Billions Research', size: 10, bold: true },
    { text: r.title, size: 16, bold: true, gap: 6 },
    { text: `${r.author} | ${formatDate(r.date)} | ${r.minutes} min read`, size: 9, gap: 4 },
    { text: r.summary, gap: 12 },
    ...(r.points ?? []).map((p, i) => ({ text: `${i + 1}. ${p}`, gap: i ? 2 : 10 })),
    { text: 'For information only; not investment advice. Mutual fund investments are subject to market risks, read all scheme related documents carefully.', size: 8, gap: 18 },
  ]
  return asPdf(`${r.title}.pdf`, buildPdf(lines))
}

export function buildAttachment(req: AttachRequest, rm: RmProfile): BuiltAttachment | undefined {
  switch (req.kind) {
    case 'statement':
      return buildStatement(req.clientId, req.which ?? 'holding')
    case 'proposal':
      return buildProposal(req.clientId, req.proposalId, rm)
    case 'factsheet':
      return buildFactsheet(req.productId)
    case 'research':
      return buildResearch(req.resourceId)
  }
}

export function fromFile(f: File): BuiltAttachment {
  return { attachment: { name: f.name, type: f.type || 'application/octet-stream', sizeKb: Math.max(1, Math.round(f.size / 1024)) }, blob: f }
}

export function formatSize(sizeKb: number) {
  return sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`
}
