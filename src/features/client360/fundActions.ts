/**
 * What to do with each fund a client holds: switch, redeem, wait for the exit
 * load, move to Billions' ARN, add more, or hold. One set of rules, used by the
 * Analysis tab and by the proposal's actions so both say the same thing.
 */
import { CATALOG, catalogProduct, researchOf } from '@/mocks/catalog'
import { addMonths, format, parseISO } from 'date-fns'
import { formatCompactINR } from '@/lib/format'
import { DEBT_CATEGORIES } from '@/mocks/portfolio'
import type { PortfolioHolding } from '@/types/portfolio'
import type { Product } from '@/types/product'
import { holdingDetail } from './holdingDetail'

export type FundActionKind = 'switch' | 'redeem' | 'wait' | 'move' | 'add' | 'hold'

export const FUND_ACTION_LABEL: Record<FundActionKind, string> = {
  switch: 'Switch',
  redeem: 'Redeem',
  wait: 'Switch after exit load',
  move: 'Move to Billions',
  add: 'Add more',
  hold: 'Hold',
}

/** Most urgent first */
export const FUND_ACTION_ORDER: FundActionKind[] = ['switch', 'redeem', 'wait', 'move', 'add', 'hold']

export interface FundAction {
  holding: PortfolioHolding
  product?: Product
  kind: FundActionKind
  /** Switch: the better fund */
  to?: Product
  reason: string
  /** 1-year return against the benchmark, points */
  gap?: number
  /** Tax if sold today, ₹ */
  tax: number
  /** Exit load if sold today, ₹ */
  exitLoad: number
}

const LAG = 3
const productOf = (id?: string) => catalogProduct(id)

/**
 * A better fund of the same kind: one in their plan if there is one, else
 * research's best-ranked Billions pick in the category (any fund in the market).
 */
export function betterFund(p: Product, prefer: string[] = []): Product | undefined {
  const same = CATALOG.filter((x) => x.id !== p.id && x.type === p.type && x.category === p.category && x.houseView !== 'negative')
  const inPlan = same.find((x) => prefer.includes(x.id))
  if (inPlan) return inPlan
  const rank = (x: Product) => researchOf(x.id)?.rank ?? 999
  const picks = same.filter((x) => researchOf(x.id)?.recommended)
  const best = [...(picks.length ? picks : same)].sort((a, b) => rank(a) - rank(b) || (b.returns.y3 ?? 0) - (a.returns.y3 ?? 0))[0]
  if (best) return best
  // Nothing in the same category: the plan's largest fund of the same kind of money
  const debt = DEBT_CATEGORIES.has(p.category)
  return prefer.map(productOf).find((x) => x && DEBT_CATEGORIES.has(x.category) === debt)
}

/**
 * The action for one fund. `plan` is the client's model portfolio funds,
 * largest weight first, when there is one.
 */
export function fundActionFor(h: PortfolioHolding, now: Date, plan: string[] = []): FundAction {
  const p = productOf(h.productId)
  const d = holdingDetail(h, now)
  const base = { holding: h, product: p, tax: d.taxEstimate, exitLoad: d.exit?.load ?? 0 }
  const gain = h.value - h.invested
  const taxText = d.taxEstimate > 0 ? `Selling now means about ${formatCompactINR(d.taxEstimate)} in tax${d.ltcg > 0 ? ` (${formatCompactINR(d.ltcg)} of the gain is long term)` : ''}` : 'Little or no tax to sell now'
  const gap = p ? (p.returns.y1 ?? 0) - p.benchmarkReturns.y1 : undefined
  const lagging = p && (p.houseView === 'negative' || (gap! < -LAG && (p.returns.y3 ?? 0) < p.benchmarkReturns.y3))

  if (p && lagging) {
    const why = p.houseView === 'negative' ? 'Our research is negative on it' : `It trails its benchmark by ${Math.abs(gap!).toFixed(1)} points over a year and over three`
    if (d.exit && d.exit.load > 0) {
      const lastLoaded = d.lots.filter((l) => l.exitLoad).map((l) => l.date).sort().pop()
      const free = lastLoaded ? format(addMonths(parseISO(lastLoaded), d.exit.months), 'd MMM yyyy') : undefined
      return { ...base, kind: 'wait', gap, reason: `${why}, but ${formatCompactINR(d.exit.amount)} is inside the exit load (${formatCompactINR(d.exit.load)} to sell now). Switch${free ? ` after ${free}` : ' once it ends'}; no new money meanwhile.` }
    }
    if (h.source === 'billions') {
      const to = betterFund(p, plan)
      if (to) return { ...base, kind: 'switch', to, gap, reason: `${why}. Switch to ${to.name}${to.returns.y3 ? ` (${to.returns.y3.toFixed(1)}% a year over 3 years)` : ''}. ${taxText}.` }
      return { ...base, kind: 'redeem', gap, reason: `${why}, and there’s no better fund like it in the market. Redeem and put the money into the plan. ${taxText}.` }
    }
  }
  if (h.source !== 'billions' && h.plan === 'regular' && h.distributor)
    return { ...base, kind: 'move', gap, reason: `Regular plan with ${h.distributor.name} (${h.distributor.arn}). Changing the ARN to Billions keeps the fund and its gains: no tax, no exit load.${lagging ? ' Then switch it, as it’s lagging.' : ''}` }
  if (h.source === 'billions' && gain < 0 && d.taxEstimate === 0 && !plan.includes(h.productId ?? ''))
    return { ...base, kind: 'redeem', gap, reason: `Down ${formatCompactINR(Math.abs(gain))} and not in their plan. Redeeming books the loss to set off against gains this year; the money goes into the plan.` }
  if (p && plan.includes(p.id))
    return { ...base, kind: p.houseView === 'positive' ? 'add' : 'hold', gap, reason: p.houseView === 'positive' ? `In their model portfolio and our research is positive. New money and SIPs go here.` : `In their model portfolio. It counts towards the plan, so there’s no need to sell and buy back.` }
  if (p?.houseView === 'positive' && h.source === 'billions') return { ...base, kind: 'add', gap, reason: `Our research is positive and it’s keeping up with its benchmark. A good place for more money. ${taxText}.` }
  if (!p) return { ...base, kind: 'hold', gap, reason: h.source === 'billions' ? 'Keep it.' : `Outside our research; keep it and review once a year. ${taxText}.` }
  return { ...base, kind: 'hold', gap, reason: `Keeping up with its benchmark. Keep it; new money goes into the plan’s funds. ${taxText}.` }
}

/** Every mutual fund and SIF they hold, with its action, most urgent first */
export function fundActions(holdings: PortfolioHolding[], now: Date, plan: string[] = []): FundAction[] {
  return holdings
    .filter((h) => h.assetClass === 'mf' || h.assetClass === 'sif')
    .map((h) => fundActionFor(h, now, plan))
    .sort((a, b) => FUND_ACTION_ORDER.indexOf(a.kind) - FUND_ACTION_ORDER.indexOf(b.kind) || b.holding.value - a.holding.value)
}
