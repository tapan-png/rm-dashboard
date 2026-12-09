/**
 * What sits inside one holding: its purchase lots, how much is long or short
 * term for capital gains, the tax if sold today, and what would attract an
 * exit load or is still locked in. Mock maths for the demo, following Indian
 * rules from July 2024: equity LTCG 12.5% above ₹1.25 L a year after 12
 * months, STCG 20%; debt funds bought after April 2023 at the slab rate.
 */
import { addMonths, differenceInCalendarDays, differenceInMonths, format, parseISO, startOfMonth } from 'date-fns'
import { MOCK_ORDERS } from '@/mocks/orders'
import { PRODUCTS, seeded } from '@/mocks/products'
import { SIPS } from '@/mocks/sips'
import type { Product } from '@/types/product'
import type { PortfolioHolding } from '@/types/portfolio'

export interface Lot {
  date: string
  invested: number
  value: number
  units: number
  /** Long term for capital gains */
  long: boolean
  /** Exit load applies if sold today */
  exitLoad: boolean
  /** Still in a lock-in (ELSS, AIFs) */
  locked: boolean
  source: 'lump sum' | 'SIP' | 'order'
}

export type TaxRule = 'equity' | 'debt' | 'unlisted' | 'fund-level' | 'none'

export interface HoldingDetail {
  product?: Product
  nav?: number
  units?: number
  lots: Lot[]
  rule: TaxRule
  /** Months to count as long term */
  longAfter: number
  ltcg: number
  stcg: number
  /** Rough tax if everything were sold today, ₹ */
  taxEstimate: number
  exit: { pct: number; months: number; freePct: number; amount: number; load: number; text: string } | null
  lockedValue: number
  lockText?: string
  sip?: { amount: number; day: number }
}

const EQUITY_CATEGORIES = ['Large cap', 'Flexi cap', 'Mid cap', 'Small cap', 'ELSS', 'Balanced advantage']

/** "1% if redeemed within 1 year", "0.5% within 3 months", "1% on units above 10% redeemed within 1 year" */
export function parseExitLoad(text: string) {
  const m = text.match(/([\d.]+)%.*?within (\d+) (year|month)/i)
  if (!m) return null
  const months = Number(m[2]) * (m[3].toLowerCase().startsWith('year') ? 12 : 1)
  const free = text.match(/above (\d+)%/)
  return { pct: Number(m[1]), months, freePct: free ? Number(free[1]) : 0 }
}

function ruleFor(h: PortfolioHolding, p?: Product): { rule: TaxRule; longAfter: number } {
  if (h.assetClass === 'cash' || h.assetClass === 'real-estate' || h.assetClass === 'epf' || h.assetClass === 'nps') return { rule: 'none', longAfter: 0 }
  if (h.assetClass === 'cat3') return { rule: 'fund-level', longAfter: 0 }
  if (h.assetClass === 'private' || h.assetClass === 'startups' || h.assetClass === 'preipo') return { rule: 'unlisted', longAfter: 24 }
  if (h.assetClass === 'fd' || h.assetClass === 'bonds') return { rule: 'debt', longAfter: 0 }
  if (h.assetClass === 'mf' && p && !EQUITY_CATEGORIES.includes(p.category)) return { rule: 'debt', longAfter: 0 }
  if (h.assetClass === 'mf' && !p && /liquid|bond|debt/i.test(h.name)) return { rule: 'debt', longAfter: 0 }
  return { rule: 'equity', longAfter: 12 }
}

/** Mutual funds and anything held through Billions get the full breakdown */
export const hasFullDetail = (h: PortfolioHolding) => h.assetClass === 'mf' || h.source === 'billions'

export function holdingDetail(h: PortfolioHolding, now: Date): HoldingDetail {
  const product = h.productId ? PRODUCTS.find((p) => p.id === h.productId) : undefined
  const { rule, longAfter } = ruleFor(h, product)
  const rnd = seeded('lots-' + h.id)
  const sipRow = h.source === 'billions' ? SIPS.find((s) => s.clientId === h.clientId && s.productId === h.productId && s.status === 'active') : undefined

  // Purchase lots: SIP instalments, completed lump-sum orders, and the first purchase for the rest
  const raw: { date: Date; invested: number; source: Lot['source'] }[] = []
  let left = h.invested
  if (sipRow) {
    let d = startOfMonth(addMonths(now, -1))
    const start = parseISO(sipRow.startDate)
    for (let i = 0; i < 60 && d >= start && left > sipRow.amount * 1.5; i++) {
      raw.push({ date: new Date(d.getFullYear(), d.getMonth(), Math.min(sipRow.day, 28)), invested: sipRow.amount, source: 'SIP' })
      left -= sipRow.amount
      d = addMonths(d, -1)
    }
  }
  if (h.source === 'billions' && h.productId) {
    for (const o of MOCK_ORDERS.filter((x) => x.clientId === h.clientId && x.productId === h.productId && x.type === 'lumpsum' && x.status === 'completed')) {
      if (o.amount < left * 0.9) {
        raw.push({ date: parseISO(o.createdAt), invested: o.amount, source: 'order' })
        left -= o.amount
      }
    }
  }
  if (h.assetClass !== 'cash' && h.assetClass !== 'real-estate') {
    // Older money usually came in more than one go: split what's left into two or three buys
    const buys = left > 500000 ? 2 + Math.floor(rnd() * 2) : 1
    const since = parseISO(h.since)
    for (let i = 0; i < buys; i++) {
      const date = i === 0 ? since : addMonths(since, Math.floor(rnd() * Math.max(1, differenceInMonths(now, since))))
      raw.push({ date, invested: Math.round(left / buys), source: 'lump sum' })
    }
  }

  // Values: share the holding's total gain across lots by how long each has been growing,
  // so older buys carry most of it and recent ones little
  const r = Math.max(0.01, (h.xirr ?? 0) / 100)
  const weight = raw.map((l) => l.invested * (Math.pow(1 + r, Math.max(0, differenceInCalendarDays(now, l.date)) / 365) - 1))
  const totalWeight = weight.reduce((s, x) => s + x, 0)
  const investedTotal = raw.reduce((s, l) => s + l.invested, 0)
  const totalGain = h.value - investedTotal
  const grown = raw.map((l, i) => l.invested + (totalWeight > 0 ? (totalGain * weight[i]) / totalWeight : (totalGain * l.invested) / (investedTotal || 1)))
  const scale = 1
  const nav = product && (h.assetClass === 'mf' || h.assetClass === 'sif') ? +(20 + rnd() * 380).toFixed(4) : undefined
  const ex = product ? parseExitLoad(product.exitLoad) : null
  const elss = product?.category === 'ELSS'
  const lockMonths = elss ? 36 : product?.lockIn ? (parseExitLoad(`0% within ${product.lockIn}`)?.months ?? 0) : 0

  const lots: Lot[] = raw
    .map((l, i) => {
      const value = Math.round(grown[i] * scale)
      const months = differenceInMonths(now, l.date)
      return {
        date: format(l.date, 'yyyy-MM-dd'),
        invested: Math.round(l.invested),
        value,
        units: nav ? +(value / nav).toFixed(3) : 0,
        long: rule === 'equity' || rule === 'unlisted' ? months >= longAfter : false,
        exitLoad: !!ex && months < ex.months,
        locked: lockMonths > 0 && months < lockMonths,
        source: l.source,
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date))

  const gainOf = (l: Lot) => l.value - l.invested
  const ltcg = lots.filter((l) => l.long).reduce((s, l) => s + gainOf(l), 0)
  const stcg = lots.filter((l) => !l.long).reduce((s, l) => s + gainOf(l), 0)
  const taxEstimate =
    rule === 'equity' ? Math.max(0, ltcg - 125000) * 0.125 + Math.max(0, stcg) * 0.2 : rule === 'unlisted' ? Math.max(0, ltcg) * 0.125 + Math.max(0, stcg) * 0.3 : rule === 'debt' ? Math.max(0, stcg + ltcg) * 0.3 : 0

  let exit: HoldingDetail['exit'] = null
  if (ex) {
    const within = lots.filter((l) => l.exitLoad).reduce((s, l) => s + l.value, 0)
    // Some funds let a share of units go free of load each year
    const chargeable = Math.max(0, within - (h.value * ex.freePct) / 100)
    exit = { ...ex, amount: within, load: Math.round((chargeable * ex.pct) / 100), text: product!.exitLoad }
  }

  return {
    product,
    nav,
    units: nav ? +(h.value / nav).toFixed(3) : undefined,
    lots,
    rule,
    longAfter,
    ltcg,
    stcg,
    taxEstimate: Math.round(taxEstimate),
    exit,
    lockedValue: lots.filter((l) => l.locked).reduce((s, l) => s + l.value, 0),
    lockText: elss ? '3 years from each instalment' : product?.lockIn,
    sip: sipRow ? { amount: sipRow.amount, day: sipRow.day } : undefined,
  }
}
