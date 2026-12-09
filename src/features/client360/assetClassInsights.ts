/**
 * Asset-class (bucket) view of a customer's whole portfolio for Client 360 ›
 * Analysis: size, gain, return, how it sits against their model, and a few
 * plain-language insights worked out from the holdings and product shelf.
 * Pure and deterministic: same holdings and date in, same rows out.
 */
import { differenceInCalendarDays, differenceInMonths, parseISO } from 'date-fns'
import { equitySplit, lagging, overlaps, regularElsewhere } from '@/features/customers/insights'
import { formatCompactINR, formatPct } from '@/lib/format'
import { defaultModelFor } from '@/mocks/engagement'
import { PRODUCTS } from '@/mocks/products'
import type { Client } from '@/types/client'
import type { Product } from '@/types/product'
import { BUCKET_ORDER, type AssetBucket, type PortfolioHolding } from '@/types/portfolio'
import type { TabId } from './Client360'

const EQUITY_CATEGORIES = new Set(['Large cap', 'Flexi cap', 'Mid cap', 'Small cap', 'ELSS', 'Balanced advantage'])
const productOf = (h: PortfolioHolding): Product | undefined => (h.productId ? PRODUCTS.find((p) => p.id === h.productId) : undefined)
const sum = (list: PortfolioHolding[]) => list.reduce((s, h) => s + h.value, 0)
const pct = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0)

/** The model portfolio's weight in each bucket, % */
export function modelMixFor(client: Client): Map<AssetBucket, number> {
  const out = new Map<AssetBucket, number>()
  for (const f of defaultModelFor(client).funds) {
    const p = PRODUCTS.find((x) => x.id === f.productId)
    const b: AssetBucket = p?.type === 'sif' ? 'alternatives' : p && EQUITY_CATEGORIES.has(p.category) ? 'equity' : 'debt'
    out.set(b, (out.get(b) ?? 0) + f.weight)
  }
  return out
}

/** Value-weighted XIRR of the holdings that have one, % a year */
export function weightedXirr(list: PortfolioHolding[]): number | null {
  const withX = list.filter((h) => h.xirr !== undefined)
  const v = sum(withX)
  return v ? withX.reduce((s, h) => s + h.xirr! * h.value, 0) / v : null
}

export type InsightTone = 'warn' | 'good' | 'info'
export interface ClassInsight {
  text: string
  tone: InsightTone
}
export interface ClassAction {
  label: string
  /** A Client 360 tab to open */
  tab?: Extract<TabId, 'products' | 'portfolio'>
  /** Or a route elsewhere in the app */
  to?: string
}

export interface AssetClassRow {
  bucket: AssetBucket
  holdings: number
  value: number
  invested: number
  gain: number
  /** Share of everything tracked, property included, % */
  shareOfNetWorth: number
  /** Share of financial assets (property left out), % */
  shareOfFinancial: number
  xirr: number | null
  /** Model weight, %, when the model has this bucket */
  target: number | null
  /** Points above (+) or below (−) the model */
  delta: number | null
  insights: ClassInsight[]
  action?: ClassAction
}

const TONE_RANK: Record<InsightTone, number> = { warn: 0, good: 1, info: 2 }
const top3 = (list: ClassInsight[]) => [...list].sort((a, b) => TONE_RANK[a.tone] - TONE_RANK[b.tone]).slice(0, 3)

/** One row per asset class the customer holds, largest first */
export function assetClassRows(client: Client, holdings: PortfolioHolding[], now: Date): AssetClassRow[] {
  const total = sum(holdings)
  const fin = holdings.filter((h) => h.bucket !== 'real-estate')
  const finTotal = sum(fin)
  const mix = modelMixFor(client)
  const rows: AssetClassRow[] = []
  for (const bucket of BUCKET_ORDER) {
    const list = holdings.filter((h) => h.bucket === bucket)
    if (!list.length) continue
    const value = sum(list)
    const invested = list.reduce((s, h) => s + h.invested, 0)
    const shareOfFinancial = bucket === 'real-estate' ? 0 : pct(value, finTotal)
    const target = bucket !== 'real-estate' && mix.has(bucket) ? mix.get(bucket)! : null
    const { insights, action } = INSIGHTS[bucket]({ client, list, all: holdings, value, total, now })
    rows.push({
      bucket,
      holdings: list.length,
      value,
      invested,
      gain: value - invested,
      shareOfNetWorth: pct(value, total),
      shareOfFinancial,
      xirr: weightedXirr(list),
      target,
      delta: target === null ? null : shareOfFinancial - target,
      insights: top3(insights),
      action,
    })
  }
  return rows.sort((a, b) => b.value - a.value)
}

interface Input {
  client: Client
  list: PortfolioHolding[]
  all: PortfolioHolding[]
  value: number
  total: number
  now: Date
}
type Builder = (i: Input) => { insights: ClassInsight[]; action?: ClassAction }

const equity: Builder = ({ client, list, all, value }) => {
  const insights: ClassInsight[] = []
  let action: ClassAction | undefined
  // Largest single holding within equity
  const largest = [...list].sort((a, b) => b.value - a.value)[0]
  const largestShare = pct(largest.value, value)
  if (list.length > 1 && largestShare >= 25)
    insights.push({ tone: largestShare >= 40 ? 'warn' : 'info', text: `${largest.name} is ${formatPct(largestShare, 0)} of their equity.` })
  // Company size, looking through funds
  const split = equitySplit(list)
  if (split.total) {
    const midSmall = pct((split.caps.get('mid') ?? 0) + (split.caps.get('small') ?? 0), split.total)
    const high = client.riskProfile !== 'aggressive' && midSmall > 40
    insights.push({ tone: high ? 'warn' : 'info', text: `Mid and small caps are ${formatPct(midSmall, 0)} of equity${high ? `, high for a ${client.riskProfile} profile` : ''}.` })
  }
  const us = sum(list.filter((h) => h.assetClass === 'global'))
  if (us) insights.push({ tone: 'info', text: `US stocks are ${formatPct(pct(us, value), 0)} of equity, a hedge against the rupee.` })
  // Funds trailing their benchmark
  const lag = lagging(all)
  if (lag.length) {
    const lagValue = lag.reduce((s, l) => s + l.holding.value, 0)
    insights.push({ tone: 'warn', text: `${lag.length} ${lag.length === 1 ? 'fund trails' : 'funds trail'} the benchmark by 3 points or more (${formatCompactINR(lagValue)}).` })
    action = { label: 'See better funds', to: '/research/products/mf' }
  }
  // Regular plans held through other distributors
  const reg = regularElsewhere(all)
  if (reg.length) {
    insights.push({ tone: 'good', text: `${formatCompactINR(sum(reg))} in ${reg.length} regular ${reg.length === 1 ? 'plan' : 'plans'} with other distributors could move to Billions.` })
    action ??= { label: 'Open portfolio', tab: 'portfolio' }
  }
  // Funds that own the same stocks
  const ov = overlaps(all)[0]
  if (ov && ov.pct >= 25) insights.push({ tone: 'warn', text: `${ov.a.name} and ${ov.b.name} share ${formatPct(ov.pct, 0)} of their stocks.` })
  return { insights, action }
}

const debt: Builder = ({ list, now }) => {
  const insights: ClassInsight[] = []
  let action: ClassAction | undefined
  const soon = list.filter((h) => h.maturity && h.source !== 'manual').filter((h) => {
    const d = differenceInCalendarDays(parseISO(h.maturity!), now)
    return d >= 0 && d <= 30
  })
  if (soon.length) {
    insights.push({ tone: 'good', text: `${formatCompactINR(sum(soon))} matures in the next 30 days; plan where it goes.` })
    action = { label: 'Suggest bonds', tab: 'products' }
  }
  // Deposits and bonds: rate and time left
  const dated = list.filter((h) => h.ratePct !== undefined && h.maturity)
  const datedValue = sum(dated)
  if (datedValue) {
    const rate = dated.reduce((s, h) => s + h.ratePct! * h.value, 0) / datedValue
    const months = dated.reduce((s, h) => s + Math.max(0, differenceInMonths(parseISO(h.maturity!), now)) * h.value, 0) / datedValue
    insights.push({ tone: 'info', text: `FDs and bonds earn ${formatPct(rate, 1)} on average, with ${months >= 12 ? `${+(months / 12).toFixed(1)} years` : `${Math.round(months)} months`} left.` })
  }
  // Credit: corporate NCDs and small finance bank FDs carry more risk than G-secs and bank FDs
  const credit = list.filter((h) => /NCD/.test(h.name) || /Small Finance/i.test(h.name))
  if (credit.length) insights.push({ tone: 'info', text: `${formatPct(pct(sum(credit), sum(list)), 0)} is in NCDs and small finance bank FDs: higher rates, more credit risk.` })
  // Debt funds: yield and duration
  const funds = list.map((h) => ({ h, p: productOf(h) })).filter((x) => x.p?.fundamentals.ytmPct !== undefined)
  const fundValue = funds.reduce((s, x) => s + x.h.value, 0)
  if (fundValue) {
    const ytm = funds.reduce((s, x) => s + x.p!.fundamentals.ytmPct! * x.h.value, 0) / fundValue
    const dur = funds.reduce((s, x) => s + (x.p!.fundamentals.durationYrs ?? 0) * x.h.value, 0) / fundValue
    insights.push({ tone: 'info', text: `Debt funds yield ${formatPct(ytm, 1)} with ${+dur.toFixed(1)} years' duration.` })
  }
  const locked = list.filter((h) => h.assetClass === 'epf')
  if (locked.length) insights.push({ tone: 'info', text: `${formatCompactINR(sum(locked))} in EPF or PPF is locked in for years.` })
  return { insights, action }
}

const cash: Builder = ({ value, total }) => {
  const share = pct(value, total)
  const extra = value * 0.04
  const insights: ClassInsight[] = [{ tone: 'info', text: `Savings accounts earn about 3%, below inflation.` }]
  if (share > 5 && value >= 1e6) {
    insights.unshift({ tone: 'good', text: `${formatPct(share, 0)} of net worth is idle. A liquid or short-duration fund could add about ${formatCompactINR(extra)} a year.` })
    return { insights, action: { label: 'Suggest a fund', tab: 'products' } }
  }
  insights.push({ tone: 'info', text: `${formatPct(share, 1)} of net worth${share <= 5 ? ', a sensible buffer' : ''}.` })
  return { insights }
}

const gold: Builder = ({ list, value, total }) => {
  const share = pct(value, total)
  const insights: ClassInsight[] = []
  const low = share < 3
  insights.push({ tone: low ? 'good' : share > 15 ? 'warn' : 'info', text: `Gold is ${formatPct(share, 1)} of net worth; 5–10% is a common hedge.` })
  const jewellery = sum(list.filter((h) => /jewellery/i.test(h.name)))
  if (jewellery) insights.push({ tone: 'info', text: `${formatPct(pct(jewellery, value), 0)} is jewellery: making charges, and hard to sell at full value.` })
  const sgb = sum(list.filter((h) => /Sovereign Gold Bond/i.test(h.name)))
  if (sgb) insights.push({ tone: 'info', text: `${formatCompactINR(sgb)} in SGBs pays 2.5% a year, tax-free if held to maturity.` })
  return { insights, action: low ? { label: 'Suggest gold', tab: 'products' } : undefined }
}

const alternatives: Builder = ({ list, value, total }) => {
  const insights: ClassInsight[] = []
  // Locked in: private markets, pre-IPO, startups, and products with a lock-in
  const locked = list.filter((h) => ['private', 'startups', 'preipo'].includes(h.assetClass) || productOf(h)?.lockIn)
  if (locked.length) {
    const longest = Math.max(0, ...locked.map((h) => productOf(h)?.privateDetails?.tenureYrs ?? 0))
    insights.push({
      tone: pct(sum(locked), total) > 20 ? 'warn' : 'info',
      text: `${formatCompactINR(sum(locked))} (${formatPct(pct(sum(locked), value), 0)}) can't be sold freely${longest ? `; the longest fund runs ${longest} years` : ''}.`,
    })
  }
  // Hedged funds: net equity
  const hedged = list.map((h) => ({ h, p: productOf(h) })).filter((x) => x.p?.fundamentals.netEquityPct !== undefined)
  const hedgedValue = hedged.reduce((s, x) => s + x.h.value, 0)
  if (hedgedValue) {
    const net = hedged.reduce((s, x) => s + x.p!.fundamentals.netEquityPct! * x.h.value, 0) / hedgedValue
    insights.push({ tone: 'info', text: `SIFs and Cat III funds hold about ${formatPct(net, 0)} net equity, so they fall less than plain equity.` })
  }
  const esops = sum(list.filter((h) => h.source === 'manual' && h.assetClass === 'preipo'))
  if (esops) insights.push({ tone: 'warn', text: `${formatCompactINR(esops)} in unlisted employer shares: tied to one company and hard to sell.` })
  const negative = list.filter((h) => productOf(h)?.houseView === 'negative')
  if (negative.length) insights.push({ tone: 'warn', text: `${negative.map((h) => h.name).join(', ')} ${negative.length === 1 ? 'is' : 'are'} on the house view's sell list.` })
  return { insights }
}

const realEstate: Builder = ({ list, value, total }) => {
  const share = pct(value, total)
  const insights: ClassInsight[] = [
    { tone: share > 50 ? 'warn' : 'info', text: `Property is ${formatPct(share, 0)} of net worth; it can't be sold in parts and yields little.` },
  ]
  if (list.some((h) => h.source === 'manual')) insights.push({ tone: 'info', text: 'Values were added by the client and aren’t updated automatically.' })
  return { insights }
}

const INSIGHTS: Record<AssetBucket, Builder> = { equity, debt, cash, gold, alternatives, 'real-estate': realEstate }
