/**
 * The statements in the app's Reports & Statements, and how each is built as a
 * PDF for download or email. Content comes from the client's holdings and
 * orders; it is a demo, not a legal statement.
 */
import { differenceInMonths, format, parseISO } from 'date-fns'
import { formatINR } from '@/lib/format'
import type { PdfLine } from '@/lib/pdf'
import { MOCK_ORDERS } from '@/mocks/orders'
import { PRODUCTS } from '@/mocks/products'
import type { Client } from '@/types/client'
import { ORDER_TYPE_LABEL } from '@/types/order'
import type { PortfolioHolding } from '@/types/portfolio'
import type { StatementDef, StatementGroup } from '@/types/reports'

const R = (id: string, name: string, description: string, period: StatementDef['period']): StatementDef => ({ id, name, description, period })
const holding = R('holding', 'Holding Statement', 'Current holdings and value', 'today')
const pnl = R('pnl', 'P&L', 'Realised and unrealised gains', 'fy-custom')
const cg = R('cg', 'Capital Gains', 'Short and long term, for ITR', 'fy-custom')
const dividend = R('dividend', 'Dividend Report', 'Dividends received and TDS', 'fy')
const orders = R('orders', 'Order History', 'Every order placed', 'fy')
const contract = R('contract', 'Contract Note', 'Trade-wise confirmations', 'fy')

export const STATEMENT_GROUPS: StatementGroup[] = [
  { id: 'in-stocks', name: 'Indian Stocks & Baskets', classes: ['baskets', 'equity'], reports: [holding, pnl, cg, dividend, orders, contract] },
  {
    id: 'us-stocks',
    name: 'US Stocks',
    classes: ['global'],
    reports: [
      holding,
      pnl,
      cg,
      dividend,
      orders,
      contract,
      R('schedule-fa', 'Schedule FA', 'Foreign assets for ITR', 'fy'),
      R('schedule-fsi', 'Schedule FSI', 'Foreign source income for ITR', 'fy'),
      R('schedule-tr', 'Schedule TR', 'Tax relief claimed abroad', 'fy'),
      R('form-67', 'Form 67', 'Foreign tax credit claim', 'fy'),
    ],
  },
  { id: 'mf', name: 'Mutual Funds', classes: ['mf', 'sif'], reports: [holding, pnl, cg] },
  { id: 'pms', name: 'PMS', classes: ['pms'], reports: [holding, pnl, cg] },
  {
    id: 'aif',
    name: 'AIF',
    classes: ['private', 'cat3', 'startups', 'preipo'],
    reports: [R('soa', 'Statement of Accounts', 'Commitments, drawdowns and NAV', 'fy'), R('consent', 'Investment Consent Form', 'Signed consent for each deal', 'deal')],
  },
]

/** Financial years, newest first: India's FY runs April to March */
export function financialYears(now: Date, count = 3) {
  const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
  return Array.from({ length: count }, (_, i) => {
    const y = start - i
    return { label: `FY ${y}–${String(y + 1).slice(2)}`, from: `${y}-04-01`, to: `${y + 1}-03-31` }
  })
}

const fmtDate = (iso: string) => format(parseISO(iso), 'd MMM yyyy')

/** The statement as PDF lines */
export function statementLines(c: Client, pan: string, group: StatementGroup, def: StatementDef, period: string, holdings: PortfolioHolding[], deal?: PortfolioHolding): PdfLine[] {
  const mine = holdings.filter((h) => h.source === 'billions' && group.classes.includes(h.assetClass))
  const head: PdfLine[] = [
    { text: 'Billions', size: 16, bold: true },
    { text: `${group.name}: ${def.name}`, size: 13, bold: true, gap: 6 },
    { text: `${c.name}  |  PAN ${pan}  |  ${c.email}`, gap: 4 },
    { text: `Period: ${period}  |  Generated ${format(new Date(), 'd MMM yyyy, h:mm a')}` },
    { text: '', gap: 6 },
  ]
  const rows: PdfLine[] = []
  const sum = (f: (h: PortfolioHolding) => number) => mine.reduce((s, h) => s + f(h), 0)
  switch (def.id) {
    case 'holding':
      rows.push({ text: 'Holding', bold: true, right: 'Value' })
      for (const h of mine) rows.push({ text: `${h.name}  (${h.institution})`, right: formatINR(h.value) })
      rows.push({ text: 'Total', bold: true, right: formatINR(sum((h) => h.value)), gap: 6 })
      break
    case 'pnl':
      rows.push({ text: 'Holding', bold: true, right: 'Invested  |  Value  |  Gain' })
      for (const h of mine) rows.push({ text: h.name, right: `${formatINR(h.invested)}  |  ${formatINR(h.value)}  |  ${formatINR(h.value - h.invested)}` })
      rows.push({ text: 'Realised gains in the period', right: formatINR(0), gap: 6 })
      rows.push({ text: 'Unrealised gains', bold: true, right: formatINR(sum((h) => h.value - h.invested)) })
      break
    case 'cg': {
      let st = 0
      let lt = 0
      rows.push({ text: 'Holding', bold: true, right: 'Term  |  Gain' })
      for (const h of mine) {
        const long = differenceInMonths(new Date(), parseISO(h.since)) >= 12
        const g = h.value - h.invested
        if (long) lt += g
        else st += g
        rows.push({ text: h.name, right: `${long ? 'Long' : 'Short'}  |  ${formatINR(g)}` })
      }
      rows.push({ text: 'Short-term capital gains', right: formatINR(st), gap: 6 })
      rows.push({ text: 'Long-term capital gains', right: formatINR(lt) })
      rows.push({ text: 'Unrealised as of today; realised gains appear once units are sold.', size: 8, gap: 4 })
      break
    }
    case 'dividend':
      rows.push({ text: 'Company', bold: true, right: 'Dividend  |  TDS' })
      for (const h of mine.slice(0, 5)) {
        const d = Math.round(h.value * 0.008)
        rows.push({ text: h.name, right: `${formatINR(d)}  |  ${formatINR(Math.round(d * 0.1))}` })
      }
      if (!mine.length) rows.push({ text: 'No dividends in this period.' })
      break
    case 'orders':
    case 'contract': {
      const list = MOCK_ORDERS.filter((o) => o.clientId === c.id)
      rows.push({ text: 'Date  |  Product  |  Type', bold: true, right: 'Amount' })
      for (const o of list) rows.push({ text: `${fmtDate(o.createdAt)}  |  ${PRODUCTS.find((p) => p.id === o.productId)?.name ?? o.productId}  |  ${ORDER_TYPE_LABEL[o.type]}`, right: formatINR(o.amount) })
      if (!list.length) rows.push({ text: 'No orders in this period.' })
      break
    }
    case 'soa':
      rows.push({ text: 'Fund', bold: true, right: 'Commitment  |  Drawn  |  NAV value' })
      for (const h of mine) rows.push({ text: h.name, right: `${formatINR(h.invested * 1.4)}  |  ${formatINR(h.invested)}  |  ${formatINR(h.value)}` })
      break
    case 'consent':
      if (deal) {
        rows.push({ text: `Deal: ${deal.name}`, bold: true })
        rows.push({ text: `Amount: ${formatINR(deal.invested)}` })
        rows.push({ text: `Consent signed ${fmtDate(deal.since)} with Aadhaar eSign` })
      }
      break
    default:
      rows.push({ text: `${def.description}. Nothing to report for ${period}.` })
  }
  return [...head, ...rows, { text: 'This statement is password protected when emailed: the password is your PAN in capital letters.', size: 8, gap: 16 }]
}
