/**
 * Everything the security detail page shows that isn't stored on the
 * Security itself: price history, rolling returns, technicals, fundamentals,
 * news and talking points. All deterministic from the security's id, so the
 * page looks the same on every visit.
 */
import { addDays, format } from 'date-fns'
import { allSecurities, bondMetricsOf, peersOf, shelfProductOf, stockMetricsOf } from '@/api/research'
import { seeded } from '@/mocks/products'
import { formatCompactINR, formatNumber, formatPct } from '@/lib/format'
import { RESEARCH_RISK_LABEL, type Security } from '@/types/research'

/** Prices are as of the last market close */
export const AS_OF = new Date(2026, 11, 9)
export const AS_OF_LABEL = 'Close, 9 Dec 2026'

const DAYS_PER_YEAR = 252

/** ₹ crores with Indian grouping: ₹38,420 Cr; lakh crore above ₹1,00,000 Cr */
export function formatCr(cr: number) {
  if (cr >= 100000) return `₹${+(cr / 100000).toFixed(cr >= 1000000 ? 1 : 2)} L Cr`
  return `₹${formatNumber(cr)} Cr`
}
export const PERIODS = [
  { key: 'm1', label: '1M', days: 21 },
  { key: 'm6', label: '6M', days: 126 },
  { key: 'y1', label: '1Y', days: 252 },
  { key: 'y3', label: '3Y', days: 756 },
  { key: 'y5', label: '5Y', days: 1260 },
] as const
export type PeriodKey = (typeof PERIODS)[number]['key']

const gauss = (r: () => number) => (r() + r() + r() + r() - 2) * 1.73
const round = (n: number, d = 1) => +n.toFixed(d)

/* ---------- Price history ---------- */

/** Cumulative growth (not annualised) for each period, or null when it's too young */
function growths(s: Security): Record<PeriodKey, number | null> {
  const r = s.returns
  return {
    m1: r.m1 / 100,
    m6: r.m6 / 100,
    y1: r.y1 / 100,
    y3: r.y3 === null ? null : Math.pow(1 + r.y3 / 100, 3) - 1,
    y5: r.y5 === null ? null : Math.pow(1 + r.y5 / 100, 5) - 1,
  }
}

/** The benchmark's own short-period returns aren't stored; scale them from 1Y */
export function benchmarkReturn(s: Security, key: PeriodKey): number {
  const b = s.benchmarkReturns
  if (key === 'm1') return round(b.y1 / 12 + (seeded(s.id + ':bm1')() - 0.5) * 1.2)
  if (key === 'm6') return round(b.y1 / 2 + (seeded(s.id + ':bm6')() - 0.5) * 2)
  return b[key]
}

function benchmarkGrowths(s: Security): Record<PeriodKey, number> {
  const b = s.benchmarkReturns
  return {
    m1: benchmarkReturn(s, 'm1') / 100,
    m6: benchmarkReturn(s, 'm6') / 100,
    y1: b.y1 / 100,
    y3: Math.pow(1 + b.y3 / 100, 3) - 1,
    y5: Math.pow(1 + b.y5 / 100, 5) - 1,
  }
}

/**
 * Daily values over up to 5 years that hit each stated return exactly
 * (a Brownian bridge between the anchor points). Index 0 is the oldest day.
 */
function bridge(seed: string, anchors: { day: number; value: number }[], dailyVol: number): number[] {
  const rnd = seeded(seed)
  const total = anchors[anchors.length - 1].day
  const out: number[] = new Array(total + 1)
  for (let a = 0; a < anchors.length - 1; a++) {
    const from = anchors[a]
    const to = anchors[a + 1]
    const n = to.day - from.day
    const walk = [0]
    for (let i = 1; i <= n; i++) walk.push(walk[i - 1] + gauss(rnd) * dailyVol)
    const l0 = Math.log(from.value)
    const l1 = Math.log(to.value)
    for (let i = 0; i <= n; i++) {
      const t = i / n
      out[from.day + i] = Math.exp(l0 + (l1 - l0) * t + walk[i] - walk[n] * t)
    }
  }
  return out
}

interface History {
  /** Security values, oldest first; ends at the latest price */
  values: number[]
  /** Benchmark values on the same days */
  bench: number[]
  /** Days of history the security has (younger funds start later) */
  available: number
}

const cache = new Map<string, History>()

export function historyOf(s: Security): History {
  const hit = cache.get(s.id)
  if (hit) return hit
  const g = growths(s)
  const bg = benchmarkGrowths(s)
  const end = s.price ?? 100
  const total = PERIODS[PERIODS.length - 1].days
  const avail = g.y5 !== null ? total : g.y3 !== null ? PERIODS[3].days : PERIODS[2].days
  const anchorsFor = (gr: Record<PeriodKey, number | null>, last: number, limit: number) => {
    const pts = PERIODS.filter((p) => p.days <= limit && gr[p.key] !== null)
      .map((p) => ({ day: total - p.days, value: last / (1 + (gr[p.key] as number)) }))
      .reverse()
    return [...pts, { day: total, value: last }]
  }
  const vol = (s.volatilityPct ?? 12) / 100 / Math.sqrt(DAYS_PER_YEAR)
  const sAnchors = anchorsFor(g, end, avail)
  // Pad the start flat so every series has `total` days; the chart only shows what's available
  if (sAnchors[0].day > 0) sAnchors.unshift({ day: 0, value: sAnchors[0].value })
  const values = bridge(s.id + ':path', sAnchors, vol)
  const bench = bridge(s.id + ':bench', anchorsFor(bg, 100, total), vol * 0.85)
  const h = { values, bench, available: avail }
  cache.set(s.id, h)
  return h
}

/** Chart points for one period, both rebased to 100 at the start, about 120 points */
export function chartSeries(s: Security, key: PeriodKey) {
  const h = historyOf(s)
  const days = Math.min(PERIODS.find((p) => p.key === key)!.days, h.available)
  const start = h.values.length - 1 - days
  const step = Math.max(1, Math.round(days / 120))
  const v0 = h.values[start]
  const b0 = h.bench[start]
  const pts: { day: number; date: string; value: number; benchmark: number }[] = []
  for (let i = start; i < h.values.length; i += step) {
    pts.push({ day: i - start, date: format(addDays(AS_OF, Math.round(((i - (h.values.length - 1)) * 365) / DAYS_PER_YEAR)), days > 300 ? 'MMM yy' : 'd MMM'), value: round((h.values[i] / v0) * 100, 2), benchmark: round((h.bench[i] / b0) * 100, 2) })
  }
  const last = h.values.length - 1
  if (pts[pts.length - 1].day !== last - start) pts.push({ day: last - start, date: format(AS_OF, days > 300 ? 'MMM yy' : 'd MMM'), value: round((h.values[last] / v0) * 100, 2), benchmark: round((h.bench[last] / b0) * 100, 2) })
  return { points: pts, truncated: days < PERIODS.find((p) => p.key === key)!.days }
}

/* ---------- Rolling returns ---------- */

export interface Rolling {
  windowLabel: string
  min: number
  median: number
  max: number
  /** % of windows that beat the benchmark */
  beatPct: number
  /** % of windows with a positive return */
  positivePct: number
  benchMedian: number
}

/** 1-year rolling returns over up to 3 years of daily history */
export function rollingReturns(s: Security): Rolling | null {
  const h = historyOf(s)
  const span = Math.min(h.available, PERIODS[3].days)
  if (span < DAYS_PER_YEAR + 21) return null
  const end = h.values.length - 1
  const rs: number[] = []
  const bs: number[] = []
  for (let i = end - span + DAYS_PER_YEAR; i <= end; i += 5) {
    rs.push((h.values[i] / h.values[i - DAYS_PER_YEAR] - 1) * 100)
    bs.push((h.bench[i] / h.bench[i - DAYS_PER_YEAR] - 1) * 100)
  }
  const sorted = [...rs].sort((a, b) => a - b)
  const bsorted = [...bs].sort((a, b) => a - b)
  return {
    windowLabel: `1-year windows over the last ${span >= PERIODS[3].days ? '3 years' : '2 years'}`,
    min: round(sorted[0]),
    median: round(sorted[Math.floor(sorted.length / 2)]),
    max: round(sorted[sorted.length - 1]),
    beatPct: Math.round((rs.filter((r, i) => r > bs[i]).length / rs.length) * 100),
    positivePct: Math.round((rs.filter((r) => r > 0).length / rs.length) * 100),
    benchMedian: round(bsorted[Math.floor(bsorted.length / 2)]),
  }
}

/* ---------- Technicals ---------- */

export interface Technicals {
  price: number
  dma50: number
  dma200: number
  rsi: number
  high52: number
  low52: number
  /** 3-month return, % */
  momentum3m: number
  trend: 'Uptrend' | 'Downtrend' | 'Sideways'
  rsiNote: string
  signals: string[]
}

export function technicalsOf(s: Security): Technicals {
  const v = historyOf(s).values
  const end = v.length - 1
  const avg = (n: number) => v.slice(end - n + 1).reduce((a, x) => a + x, 0) / n
  const year = v.slice(end - DAYS_PER_YEAR + 1)
  let gain = 0
  let loss = 0
  for (let i = end - 13; i <= end; i++) {
    const d = v[i] - v[i - 1]
    if (d > 0) gain += d
    else loss -= d
  }
  const rsi = loss === 0 ? 85 : Math.round(100 - 100 / (1 + gain / loss))
  const price = v[end]
  const dma50 = avg(50)
  const dma200 = avg(200)
  const momentum3m = round((price / v[end - 63] - 1) * 100)
  const trend = price > dma50 && dma50 > dma200 ? 'Uptrend' : price < dma50 && dma50 < dma200 ? 'Downtrend' : 'Sideways'
  const high52 = Math.max(...year)
  const low52 = Math.min(...year)
  const offHigh = round((1 - price / high52) * 100)
  const signals = [
    dma50 > dma200 ? '50-day average above the 200-day: the longer trend is up' : '50-day average below the 200-day: the longer trend is down',
    offHigh < 3 ? 'Trading near its 52-week high' : `${offHigh}% below its 52-week high`,
    momentum3m >= 0 ? `Up ${formatPct(momentum3m)} over 3 months` : `Down ${formatPct(-momentum3m)} over 3 months`,
  ]
  return {
    price,
    dma50,
    dma200,
    rsi,
    high52,
    low52,
    momentum3m,
    trend,
    rsiNote: rsi >= 70 ? 'Overbought: short-term gains may cool' : rsi <= 30 ? 'Oversold: selling may be overdone' : 'Neutral',
    signals,
  }
}

/* ---------- Fundamentals ---------- */

export interface FactRow {
  label: string
  value: string
}

export interface FundPortfolio {
  holdings: { name: string; weight: number; sector: string; id?: string }[]
  sectors: { name: string; weight: number }[]
  marketCap: { name: string; weight: number }[] | null
  ratios: FactRow[]
  facts: FactRow[]
}

const MANAGERS = ['Anirudh Kale', 'Meera Iyer', 'Siddharth Bose', 'Kavya Nair', 'Rahul Deshpande', 'Priya Venkatesh', 'Arjun Malhotra', 'Neha Kulkarni', 'Vikram Rao', 'Ishita Sen', 'Farhan Qureshi', 'Lakshmi Pillai']

const EQUITY_CATS: Record<string, { large: number; mid: number; small: number }> = {
  'Large cap': { large: 88, mid: 9, small: 3 },
  'Flexi cap': { large: 62, mid: 24, small: 14 },
  'Large & mid cap': { large: 52, mid: 40, small: 8 },
  'Mid cap': { large: 12, mid: 70, small: 18 },
  'Small cap': { large: 4, mid: 18, small: 78 },
  ELSS: { large: 68, mid: 20, small: 12 },
  'Value & contra': { large: 64, mid: 24, small: 12 },
  Focused: { large: 66, mid: 24, small: 10 },
  'Sectoral & thematic': { large: 58, mid: 28, small: 14 },
  'Index funds': { large: 100, mid: 0, small: 0 },
  'Aggressive hybrid': { large: 70, mid: 20, small: 10 },
  'Balanced advantage': { large: 80, mid: 15, small: 5 },
  'Multi-asset': { large: 78, mid: 16, small: 6 },
}

/** Top holdings, sector and market-cap split, and portfolio ratios for a fund */
/** A fund's exit load, from the product sheet when Billions has one, otherwise the category norm */
export function exitLoadOf(s: Security): string {
  const p = shelfProductOf(s)
  if (p?.exitLoad) return p.exitLoad
  if (s.assetClass === 'debt') return s.category === 'Liquid' ? 'Graded, up to 0.007% within 7 days' : 'Nil'
  if (s.category === 'ELSS') return 'Nil · 3-year lock-in'
  if (s.category === 'Arbitrage') return '0.25% within 30 days'
  if (s.category === 'Index funds' || s.category === 'ETFs') return 'Nil'
  if (s.assetType === 'aif') return s.aifCategory === 'II' ? 'Closed-ended; no early exit' : '2% within 12 months'
  return '1% if redeemed within 1 year'
}

/** True when a fund can be redeemed any time at no charge (a lock-in doesn't count as free) */
export function hasNoExitLoad(s: Security): boolean {
  if (!['mf', 'sif', 'pms', 'aif'].includes(s.assetType)) return false
  return /^(nil|none)$/i.test(exitLoadOf(s).trim())
}

export function fundPortfolio(s: Security): FundPortfolio {
  const p = shelfProductOf(s)
  const rnd = seeded(s.id + ':pf')
  const debt = s.assetClass === 'debt'
  const goldish = s.assetClass === 'gold'
  const privateFund = s.assetType === 'aif' && s.aifCategory === 'II'
  const mix = EQUITY_CATS[s.category] ?? (!privateFund && (s.assetType === 'pms' || s.assetType === 'aif' || s.assetType === 'sif') ? { large: 55, mid: 30, small: 15 } : null)

  let holdings: FundPortfolio['holdings']
  if (p && p.holdings.length) {
    holdings = p.holdings.slice(0, 10).map((h) => ({ name: h.name, weight: h.weight, sector: h.sector }))
  } else if (privateFund) {
    // Unlisted portfolio companies or loans, all fictional
    const names = ['Kirana Cloud', 'Saffron Health', 'Vayu Mobility', 'Ledgerly', 'Tarang Foods', 'Neev Housing', 'Pragati Logistics', 'Sutra Textiles', 'Chalo Kitchens', 'Krishi Grid', 'Sanjeevani Labs', 'Pathshala Online']
    const sectors = ['B2B retail tech', 'Diagnostics', 'EV charging', 'SME fintech', 'Packaged foods', 'Affordable housing', 'Warehousing', 'Exports', 'Cloud kitchens', 'Agri supply chain', 'Pharma services', 'Edtech']
    const picks = names.map((n, i) => [n, sectors[i]] as const).sort(() => rnd() - 0.5).slice(0, 8)
    const raw = picks.map((_, i) => 10 - i * 0.8 + rnd())
    const total = raw.reduce((a, x) => a + x, 0)
    const credit = s.category === 'Private credit' || s.category === 'Real estate'
    holdings = picks.map(([n, sec], i) => ({ name: credit ? `${n} senior secured loan` : n, weight: round((raw[i] / total) * 78, 2), sector: sec }))
  } else if (goldish) {
    holdings = [
      { name: `${s.house.replace(/ Mutual Fund$/, '')} Gold ETF`, weight: 98.6, sector: 'Gold' },
      { name: 'Cash and equivalents', weight: 1.4, sector: 'Cash' },
    ]
  } else if (debt || s.category === 'Arbitrage') {
    const pool = allSecurities().filter((x) => x.assetType === 'bonds' && (s.category === 'Gilt' ? x.creditRating === 'Sovereign' : x.category !== 'Corporate AA'))
    const picks = [...pool].sort(() => rnd() - 0.5).slice(0, 10)
    const raw = picks.map((_, i) => 10 - i * 0.6 + rnd())
    const total = raw.reduce((a, x) => a + x, 0)
    holdings = picks.map((b, i) => ({ name: b.name, weight: round((raw[i] / total) * 62, 2), sector: b.category, id: b.id }))
  } else {
    const stocks = allSecurities().filter((x) => x.assetType === 'stocks')
    const large = stocks.filter((x) => x.marketCap === 'Large cap')
    const mid = stocks.filter((x) => x.marketCap === 'Mid cap')
    const m = mix ?? { large: 60, mid: 30, small: 10 }
    const nLarge = Math.max(1, Math.round((m.large / 100) * 10))
    const pick = (pool: Security[], n: number) => [...pool].sort(() => rnd() - 0.5).slice(0, n)
    const picks = [...pick(large, nLarge), ...pick(mid, 10 - nLarge)]
    const raw = picks.map((_, i) => 10 - i * 0.7 + rnd())
    const total = raw.reduce((a, x) => a + x, 0)
    const top10 = s.category === 'Focused' || s.assetType === 'pms' ? 58 : s.category === 'Index funds' ? 56 : 44
    holdings = picks.map((x, i) => ({ name: x.name, weight: round((raw[i] / total) * top10, 2), sector: x.category, id: x.id })).sort((a, b) => b.weight - a.weight)
  }

  const bySector = new Map<string, number>()
  holdings.forEach((h) => bySector.set(h.sector, (bySector.get(h.sector) ?? 0) + h.weight))
  const top = holdings.reduce((a, h) => a + h.weight, 0)
  const sectors = [...bySector].map(([name, w]) => ({ name, weight: round((w / top) * 100) })).sort((a, b) => b.weight - a.weight).slice(0, 6)

  const f = p?.fundamentals
  const marketCap =
    debt || goldish
      ? null
      : f?.largeCapPct !== undefined
        ? [
            { name: 'Large cap', weight: f.largeCapPct },
            { name: 'Mid cap', weight: f.midCapPct ?? 0 },
            { name: 'Small cap', weight: f.smallCapPct ?? 0 },
          ]
        : mix
          ? [
              { name: 'Large cap', weight: mix.large },
              { name: 'Mid cap', weight: mix.mid },
              { name: 'Small cap', weight: mix.small },
            ]
          : null

  const ratios: FactRow[] = []
  if (privateFund) {
    const d = p?.privateDetails
    const vintage = d?.vintage ?? s.launchYear ?? 2022
    ratios.push(
      { label: 'Vintage', value: String(vintage) },
      { label: 'Target size', value: formatCr(d?.targetSizeCr ?? Math.round(s.sizeCr * 1.2)) },
      { label: 'Capital drawn', value: formatPct(d?.drawnPct ?? Math.min(100, Math.round((AS_OF.getFullYear() - vintage) * 22 + rnd() * 15)), 0) },
      { label: 'Tenure', value: `${d?.tenureYrs ?? (s.category === 'Private credit' ? 5 : 8)} years` },
      { label: 'Net IRR', value: formatPct(d?.irrPct ?? s.returns.y1) },
      { label: 'TVPI', value: `${(d?.tvpi ?? round(1 + (s.returns.y1 / 100) * Math.max(1, AS_OF.getFullYear() - vintage) * 0.8, 2)).toFixed(2)}x` },
    )
  } else if (debt) {
    const ytm = f?.ytmPct ?? round(s.benchmarkReturns.y1 - 0.3 + rnd() * 0.6, 2)
    const dur = f?.durationYrs ?? round(s.category === 'Liquid' ? 0.08 : s.category === 'Money market' ? 0.4 : s.category === 'Gilt' ? 7 + rnd() * 3 : 1.5 + rnd() * 3, 2)
    ratios.push({ label: 'Yield to maturity', value: formatPct(ytm, 2) }, { label: 'Modified duration', value: `${dur} years` }, { label: 'Average rating', value: s.category === 'Gilt' ? 'Sovereign' : 'AAA' })
  } else if (!goldish) {
    const stockIds = holdings.map((h) => h.id).filter((x): x is string => !!x)
    const ms = stockIds.map((id) => stockMetricsOf(id)).filter((x) => !!x)
    const wavg = (k: 'pe' | 'pb' | 'roe') => (ms.length ? round(ms.reduce((a, m) => a + m[k], 0) / ms.length) : null)
    ratios.push(
      { label: 'P/E', value: String(f?.pe ?? wavg('pe') ?? round(24 + rnd() * 10)) },
      { label: 'P/B', value: String(f?.pb ?? wavg('pb') ?? round(3 + rnd() * 3)) },
      { label: 'ROE', value: formatPct(f?.roe ?? wavg('roe') ?? round(14 + rnd() * 6)) },
      { label: 'Holdings', value: String(f?.holdingsCount ?? Math.round(s.category === 'Focused' ? 25 + rnd() * 5 : s.category === 'Index funds' ? 50 : 40 + rnd() * 50)) },
    )
    if (f?.netEquityPct !== undefined) ratios.push({ label: 'Net equity', value: formatPct(f.netEquityPct, 0) })
    if (f?.shortPct !== undefined) ratios.push({ label: 'Short exposure', value: formatPct(f.shortPct, 0) })
  }

  const exitLoad = exitLoadOf(s)
  const manager = p?.manager ?? MANAGERS[Math.floor(rnd() * MANAGERS.length)]
  const facts: FactRow[] = [
    { label: s.assetType === 'aif' && s.aifCategory === 'II' ? 'Fund size' : 'AUM', value: formatCr(s.sizeCr) },
    { label: s.assetType === 'pms' || s.assetType === 'aif' ? 'Fixed fee' : 'Expense ratio', value: s.costPct !== undefined ? formatPct(s.costPct, 2) + ' a year' : '–' },
    { label: 'Exit load', value: exitLoad },
    { label: 'Fund manager', value: p ? `${manager} (since ${p.managerSince.slice(0, 4)})` : `${manager} (since ${Math.max(s.launchYear ?? 2015, 2012 + Math.floor(rnd() * 12))})` },
    { label: 'Minimum', value: p ? formatCompactINR(p.minInvestment) : s.assetType === 'mf' ? '₹1,000 · SIP ₹500' : s.assetType === 'sif' ? '₹10 L' : s.assetType === 'pms' ? '₹50 L' : '₹1 Cr' },
    { label: 'Benchmark', value: s.benchmark ?? '–' },
    { label: 'Launched', value: String(s.launchYear ?? '–') },
  ]
  return { holdings, sectors, marketCap, ratios, facts }
}

/** Fundamentals as label/value rows for stocks, bonds and gold */
export function securityFacts(s: Security): FactRow[] {
  if (s.assetType === 'stocks' || (s.assetType === 'global' && s.marketCap)) {
    const m = stockMetricsOf(s.id)
    if (!m) return []
    return [
      { label: 'Market cap', value: formatCr(s.sizeCr) + (s.marketCap ? ` · ${s.marketCap}` : '') },
      { label: 'P/E', value: `${m.pe} (sector ${m.sectorPe})` },
      { label: 'P/B', value: String(m.pb) },
      { label: 'ROE', value: formatPct(m.roe) },
      { label: 'Debt / equity', value: s.category === 'Banks' || s.category === 'Financial services' ? 'Not meaningful for lenders' : `${m.debtEquity.toFixed(2)}x` },
      { label: 'Revenue growth (3Y)', value: `${m.revenueGrowth >= 0 ? '+' : '−'}${formatPct(Math.abs(m.revenueGrowth))} a year` },
      { label: 'Profit growth (3Y)', value: `${m.profitGrowth >= 0 ? '+' : '−'}${formatPct(Math.abs(m.profitGrowth))} a year` },
      { label: 'Dividend yield', value: formatPct(m.dividendYield, 2) },
      { label: 'Listed', value: String(s.launchYear ?? '–') },
    ]
  }
  if (s.assetType === 'bonds') {
    const b = bondMetricsOf(s.id)
    return [
      { label: 'Yield to maturity', value: s.ytmPct !== undefined ? formatPct(s.ytmPct, 2) : '–' },
      { label: 'Coupon', value: b ? `${formatPct(b.couponPct, 2)} · ${b.frequency}` : '–' },
      { label: 'Credit rating', value: s.creditRating ?? '–' },
      { label: 'Maturity', value: s.maturityYear ? `${s.maturityYear} (${s.maturityYear - AS_OF.getFullYear()} years)` : '–' },
      { label: 'Modified duration', value: b ? `${b.durationYrs} years` : '–' },
      { label: 'Clean price', value: s.price !== undefined ? `₹${s.price.toFixed(2)} per ₹100` : '–' },
      { label: 'Issue size', value: b ? formatCr(b.issueSizeCr) : '–' },
      { label: 'Issuer', value: s.house },
      { label: 'Issued', value: String(s.launchYear ?? '–') },
    ]
  }
  // Gold, silver and ETFs
  const sgb = s.category === 'Sovereign gold bonds'
  return [
    { label: sgb ? 'Price per gram' : 'Price', value: s.price !== undefined ? `₹${formatNumber(s.price)}` : '–' },
    { label: sgb ? 'Interest' : 'Expense ratio', value: sgb ? '2.5% a year, paid half-yearly' : s.costPct !== undefined ? formatPct(s.costPct, 2) + ' a year' : '–' },
    { label: 'Tracks', value: s.benchmark ?? '–' },
    { label: sgb ? 'Issue size' : 'Assets', value: formatCr(s.sizeCr) },
    { label: sgb ? 'Matures' : 'Launched', value: sgb ? `${s.maturityYear} · early exit from year 5` : String(s.launchYear ?? '–') },
    { label: 'Tax', value: sgb ? 'Gains tax free if held to maturity' : s.assetType === 'global' ? 'Taxed as foreign assets; LRS applies' : 'Long-term after 12 months' },
  ]
}

/* ---------- News ---------- */

export interface NewsItem {
  date: string
  headline: string
  source: string
  sentiment: 'positive' | 'neutral' | 'negative'
}

const SOURCES = ['Billions Research', 'Market Desk', 'Fund Flows Weekly', 'The Ledger', 'Dalal Street Digest', 'Ticker Times']

export function newsFor(s: Security): NewsItem[] {
  const rnd = seeded(s.id + ':news')
  const short = s.name.replace(/ (Fund|FoF|ETF)$/, '')
  const up = s.returns.m6 >= 0
  const moved = s.prevRank !== undefined ? s.prevRank - s.rank : 0
  const pool: Omit<NewsItem, 'date' | 'source'>[] = []
  const isFund = ['mf', 'sif', 'pms', 'aif'].includes(s.assetType)
  if (isFund) {
    pool.push(
      { headline: `${short} ${moved > 0 ? `climbs ${moved} places` : moved < 0 ? `slips ${-moved} places` : 'holds its place'} in our ${s.category.toLowerCase()} ranking`, sentiment: moved > 0 ? 'positive' : moved < 0 ? 'negative' : 'neutral' },
      { headline: `${s.house} ${rnd() < 0.5 ? 'adds a co-manager to its equity desk' : 'trims the expense ratio on direct plans'}`, sentiment: 'neutral' },
      { headline: `${s.category} funds saw ${up ? 'net inflows' : 'net outflows'} of ${formatCr(Math.round(800 + rnd() * 4000))} in November`, sentiment: up ? 'positive' : 'negative' },
      { headline: `${short}: ${s.returns.y1 >= s.benchmarkReturns.y1 ? 'ahead of' : 'behind'} its benchmark by ${formatPct(Math.abs(s.returns.y1 - s.benchmarkReturns.y1))} over the past year`, sentiment: s.returns.y1 >= s.benchmarkReturns.y1 ? 'positive' : 'negative' },
      { headline: `Portfolio update: ${short} ${rnd() < 0.5 ? 'raises cash to' : 'cuts cash to'} ${Math.round(2 + rnd() * 6)}% after the November rally`, sentiment: 'neutral' },
      { headline: `SEBI tightens disclosure norms for ${s.assetType === 'aif' ? 'AIF valuations' : s.assetType === 'pms' ? 'PMS performance reporting' : 'fund portfolio changes'}`, sentiment: 'neutral' },
    )
  } else if (s.assetType === 'bonds') {
    pool.push(
      { headline: 'RBI holds the repo rate; signals room for one more cut in 2027', sentiment: 'positive' },
      { headline: `${s.house} ${rnd() < 0.5 ? 'plans a fresh issue next quarter' : 'reports steady collections in Q2'}`, sentiment: 'neutral' },
      { headline: `10-year G-sec yield ${rnd() < 0.5 ? 'eases' : 'firms up'} ${Math.round(3 + rnd() * 8)} bps this week`, sentiment: 'neutral' },
      { headline: `${s.creditRating === 'Sovereign' ? 'Government borrowing calendar trimmed for H2' : `Rating agency reaffirms ${s.house} at ${s.creditRating}`}`, sentiment: 'positive' },
      { headline: 'FPI flows into Indian bonds hit a six-month high', sentiment: 'positive' },
    )
  } else if (s.assetType === 'global' && !s.marketCap) {
    pool.push(
      { headline: `${short} sees ${up ? 'record inflows' : 'outflows'} as investors ${up ? 'add' : 'trim'} US exposure`, sentiment: up ? 'positive' : 'negative' },
      { headline: `${s.house} cuts the expense ratio on ${short}`, sentiment: 'positive' },
      { headline: `${s.category.replace(/ ETFs$/, '')} ETFs ${up ? 'outperform' : 'lag'} the S&P 500 this quarter`, sentiment: up ? 'positive' : 'negative' },
      { headline: 'GIFT City trading volumes in US ETFs hit a new high', sentiment: 'neutral' },
      { headline: 'LRS remittances for overseas investing rise 18% this year', sentiment: 'neutral' },
      { headline: `Rupee ${rnd() < 0.5 ? 'weakens' : 'firms'} against the dollar, ${rnd() < 0.5 ? 'lifting' : 'denting'} rupee returns on US holdings`, sentiment: 'neutral' },
    )
  } else if (s.assetType === 'gold') {
    pool.push(
      { headline: `${s.category.startsWith('Silver') ? 'Silver' : 'Gold'} ${up ? 'extends gains as central banks keep buying' : 'eases as the dollar firms'}`, sentiment: up ? 'positive' : 'negative' },
      { headline: 'Rupee gold price at a record ahead of the wedding season', sentiment: 'positive' },
      { headline: `${s.category === 'Sovereign gold bonds' ? 'RBI announces premature redemption window for older SGB tranches' : `${s.house} cuts the expense ratio on its ETF`}`, sentiment: 'neutral' },
      { headline: 'Import duty on gold unchanged in the latest review', sentiment: 'neutral' },
    )
  } else {
    pool.push(
      { headline: `${short} ${up ? 'beats' : 'misses'} street estimates for the quarter; margins ${up ? 'widen' : 'narrow'}`, sentiment: up ? 'positive' : 'negative' },
      { headline: `${short} board approves ${rnd() < 0.5 ? 'an interim dividend' : 'a capacity expansion plan'}`, sentiment: 'positive' },
      { headline: `Brokerages ${s.returns.m1 >= 0 ? 'raise' : 'cut'} targets on ${short} after the results call`, sentiment: s.returns.m1 >= 0 ? 'positive' : 'negative' },
      { headline: `${s.category} stocks ${up ? 'outperform' : 'lag'} the ${s.assetType === 'global' ? 'S&P 500' : 'Nifty'} this month`, sentiment: up ? 'positive' : 'negative' },
      { headline: `Promoter group ${rnd() < 0.6 ? 'raises' : 'trims'} its stake in ${short}`, sentiment: 'neutral' },
      { headline: `${short} named in index rebalancing; passive flows expected`, sentiment: 'neutral' },
    )
  }
  const n = 4 + Math.floor(rnd() * 3)
  const items = [...pool].sort(() => rnd() - 0.5).slice(0, Math.min(n, pool.length))
  let day = 0
  return items.map((it) => {
    day += 1 + Math.floor(rnd() * 7)
    return { ...it, date: format(addDays(AS_OF, -day), 'd MMM yyyy'), source: SOURCES[Math.floor(rnd() * SOURCES.length)] }
  })
}

/* ---------- Talking points for the RM ---------- */

const SUITS: Partial<Record<string, string>> = {
  'Large cap': 'a core equity holding for most clients with 5+ years',
  'Flexi cap': 'clients who want one equity fund and are happy to let the manager choose',
  'Mid cap': 'clients with 7+ years and room for deeper falls; add through SIPs',
  'Small cap': 'a small slice of equity for clients who won’t need the money for 7+ years',
  ELSS: 'clients on the old tax regime who can lock in for 3 years',
  'Balanced advantage': 'first-time equity investors and retirees who want the manager to handle the mix',
  Arbitrage: 'parking money for 3–12 months in a high tax bracket',
  Liquid: 'emergency money and cash waiting to be invested',
  'Corporate bond': 'money needed in 2–3 years',
  'Gold FoF': 'a 5–10% hedge in most portfolios',
}

/** 4–6 plain lines an RM can say to a client, built from the numbers */
export function talkingPoints(s: Security): string[] {
  const peers = peersOf(s)
  const n = peers.length
  const lines: string[] = []
  const ex3 = s.returns.y3 !== null ? s.returns.y3 - s.benchmarkReturns.y3 : null
  const ex1 = s.returns.y1 - s.benchmarkReturns.y1
  const top = s.factors ? [...s.factors].sort((a, b) => b.score - a.score) : []

  if (s.recommended) lines.push(`On Billions’ recommended list: #${s.rank} of ${n} in ${s.category.toLowerCase()}, scoring ${s.score}/100. Strongest on ${top[0]?.label.toLowerCase() ?? 'consistency'} (${top[0]?.score ?? '–'}/100).`)
  else if (s.action === 'Sell' || s.action === 'Watch') lines.push(`Not one we’d add now: #${s.rank} of ${n}, scoring ${s.score}/100, with a ${s.action} call. Weakest on ${top[top.length - 1]?.label.toLowerCase() ?? 'consistency'} (${top[top.length - 1]?.score ?? '–'}/100).`)
  else lines.push(`A ${s.action.toLowerCase()} for now: #${s.rank} of ${n} in ${s.category.toLowerCase()}, scoring ${s.score}/100. Fine to keep; not a first choice for new money.`)

  if (ex3 !== null) lines.push(`${ex3 >= 0 ? 'Beat' : 'Trailed'} its benchmark by ${formatPct(Math.abs(ex3))} a year over 3 years; ${Math.abs(ex1) < 0.1 ? 'in line with it over the last year' : `${ex1 >= 0 ? 'ahead' : 'behind'} by ${formatPct(Math.abs(ex1))} over the last year`}.`)
  else lines.push(`Only ${s.launchYear ? AS_OF.getFullYear() - s.launchYear : 1} year${s.launchYear && AS_OF.getFullYear() - s.launchYear > 1 ? 's' : ''} of history: ${ex1 >= 0 ? 'ahead of' : 'behind'} its benchmark by ${formatPct(Math.abs(ex1))} so far. Position it as a satellite, not a core holding.`)

  const suit = SUITS[s.category]
  if (suit) lines.push(`Suits ${suit}.`)
  else if (s.assetType === 'global' && !s.marketCap) lines.push(`Suits clients who want low-cost US exposure through GIFT City; it counts towards the client’s LRS limit of US$250,000 a year.`)
  else if (s.assetType === 'stocks' || s.assetType === 'global') lines.push(`Suits clients who want direct ${s.category.toLowerCase()} exposure and can hold through ${RESEARCH_RISK_LABEL[s.risk].toLowerCase()} swings; keep any one stock under 5% of the portfolio.`)
  else if (s.assetType === 'bonds') lines.push(`Suits clients who want a fixed ${s.ytmPct ? formatPct(s.ytmPct, 2) : ''} yield held to ${s.maturityYear ?? 'maturity'}; prices move if sold before then.`)
  else if (s.assetType === 'aif' || s.assetType === 'pms') lines.push(`Suits accredited or large clients who can commit ${s.assetType === 'pms' ? '₹50 L' : '₹1 Cr'} for several years and accept ${RESEARCH_RISK_LABEL[s.risk].toLowerCase()} risk.`)
  else lines.push(`Risk is ${RESEARCH_RISK_LABEL[s.risk].toLowerCase()}; match it to the client’s risk profile before suggesting it.`)

  if (s.maxDrawdownPct !== undefined && s.maxDrawdownPct < -5) lines.push(`Fell as much as ${formatPct(-s.maxDrawdownPct, 0)} in the last 3 years; set expectations before a client invests.`)
  else if (s.costPct !== undefined && s.costPct > 1.5) lines.push(`Costs ${formatPct(s.costPct, 2)} a year, so returns need to stay ahead of cheaper peers to justify it.`)

  const better = peers.filter((p) => p.recommended && p.id !== s.id).slice(0, 2)
  if (!s.recommended && better.length) lines.push(`If a client holds it, compare with ${better.map((b) => b.name).join(' and ')}, our picks in the same category.`)
  else if (s.recommended) {
    const next = peers.find((p) => p.id !== s.id && p.recommended)
    if (next) lines.push(`Versus ${next.name} (#${next.rank}): ${s.score >= next.score ? 'higher score' : 'slightly lower score'}${s.costPct !== undefined && next.costPct !== undefined ? `, ${s.costPct <= next.costPct ? 'cheaper' : 'costlier'} at ${formatPct(s.costPct, 2)}` : ''}.`)
  }

  if (s.prevRank !== undefined && s.prevRank !== s.rank) lines.push(`${s.prevRank > s.rank ? 'Up' : 'Down'} ${Math.abs(s.prevRank - s.rank)} place${Math.abs(s.prevRank - s.rank) === 1 ? '' : 's'} since last month (was #${s.prevRank})${s.prevRank > s.rank ? ', helped by recent returns' : '; worth watching if it keeps slipping'}.`)
  return lines.slice(0, 6)
}

/** One line on what it is: "Mutual fund · Large cap · Kestrel Mutual Fund" */
const SINGULAR: Record<Security['assetType'], string> = { mf: 'Mutual fund', sif: 'SIF', stocks: 'Stock', pms: 'PMS', aif: 'AIF', bonds: 'Bond', gold: 'Gold & silver', global: 'US stock' }
export const kindLine = (s: Security) =>
  [s.assetType === 'aif' ? `Cat ${s.aifCategory} AIF` : s.assetType === 'global' && !s.marketCap ? 'US ETF' : SINGULAR[s.assetType], s.category, s.house !== s.name ? s.house : s.ticker].filter(Boolean).join(' · ')

/** Funds of any kind (MF, SIF, PMS, AIF) have holdings and a manager */
export const isFundLike = (s: Security) => s.assetType === 'mf' || s.assetType === 'sif' || s.assetType === 'pms' || s.assetType === 'aif'
