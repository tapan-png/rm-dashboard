/**
 * What the RM has read, saved for later and registered for, kept in
 * localStorage so it survives a refresh. Keys start rm-dashboard:resources-.
 */
import { buildPdf, downloadBlob, type PdfLine } from '@/lib/pdf'
import { formatCompactINR, formatDate, formatNumber } from '@/lib/format'
import { PRODUCTS } from '@/mocks/products'
import type { Resource } from '@/mocks/resources'

const KEYS = {
  read: 'rm-dashboard:resources-read',
  saved: 'rm-dashboard:resources-saved',
  registered: 'rm-dashboard:resources-registered',
} as const

export type ResourceList = keyof typeof KEYS

export function readIds(list: ResourceList): string[] {
  try {
    const raw = localStorage.getItem(KEYS[list])
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function setInList(list: ResourceList, id: string, on: boolean): string[] {
  const ids = new Set(readIds(list))
  if (on) ids.add(id)
  else ids.delete(id)
  const next = [...ids]
  try {
    localStorage.setItem(KEYS[list], JSON.stringify(next))
  } catch {
    // Storage full or blocked: the change lasts until the page is refreshed
  }
  return next
}

/** Published in the last week, counted from the demo's today */
export const NEW_SINCE = '2026-12-04'

export const shareLink = (r: Resource) => `https://billions.example/resources/${r.id}`

const pct = (n: number | null) => (n === null ? 'n/a' : `${n > 0 ? '+' : n < 0 ? '-' : ''}${Math.abs(n).toFixed(1)}%`)

/** A one-page factsheet PDF for a shelf product, from the same numbers as the rest of the dashboard */
export function downloadFactsheet(r: Resource) {
  const p = PRODUCTS.find((x) => x.id === r.productId)
  if (!p) return false
  const lines: PdfLine[] = [
    { text: p.name, size: 18, bold: true },
    { text: `${p.house} | ${p.category} | Factsheet as at 30 November 2026`, size: 10, gap: 2 },
    { text: 'Illustrative: a fictional product for the Billions RM dashboard demo. Not an offer or advice.', size: 8, gap: 4 },
    { text: 'Key facts', size: 12, bold: true, gap: 14 },
    { text: 'Benchmark', right: p.benchmark },
    { text: 'Fund manager', right: `${p.manager}, since ${formatDate(p.managerSince)}` },
    { text: 'Launched', right: formatDate(p.launched) },
    { text: 'Assets under management', right: `Rs ${formatNumber(p.aumCr)} Cr` },
    { text: 'Minimum investment', right: formatCompactINR(p.minInvestment) },
    { text: 'Yearly cost', right: `${p.costPct.toFixed(2)}%${p.profitSharePct ? ` + ${p.profitSharePct}% over ${p.hurdlePct ?? 0}% hurdle` : ''}` },
    { text: 'Exit load', right: p.exitLoad },
    { text: 'Risk', right: p.risk.replace('-', ' ') },
    { text: 'Returns (annualised)', size: 12, bold: true, gap: 14 },
    { text: 'Period', right: 'Fund  |  Benchmark', bold: true },
    { text: '1 year', right: `${pct(p.returns.y1)}  |  ${pct(p.benchmarkReturns.y1)}` },
    { text: '3 years', right: `${pct(p.returns.y3)}  |  ${pct(p.benchmarkReturns.y3)}` },
    { text: '5 years', right: `${pct(p.returns.y5)}  |  ${pct(p.benchmarkReturns.y5)}` },
    { text: 'Since launch', right: pct(p.returns.sinceLaunch) },
    { text: 'Risk measures (3 years)', size: 12, bold: true, gap: 14 },
    { text: 'Standard deviation', right: `${p.stdDevPct.toFixed(1)}%` },
    { text: 'Sharpe ratio', right: p.sharpe.toFixed(2) },
    { text: 'Largest fall', right: `${p.maxDrawdownPct.toFixed(1)}%` },
    { text: 'Top holdings', size: 12, bold: true, gap: 14 },
    ...p.holdings.slice(0, 10).map((h) => ({ text: `${h.name} (${h.sector})`, right: `${h.weight.toFixed(1)}%` })),
    { text: 'Past performance does not guarantee future returns. Read all scheme documents carefully.', size: 8, gap: 18 },
  ]
  downloadBlob(buildPdf(lines), `${p.name.replace(/[^a-z0-9]+/gi, '-')}-factsheet-Nov-2026.pdf`)
  return true
}
