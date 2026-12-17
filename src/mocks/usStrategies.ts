/**
 * US Strategies fixtures: Billions' baskets of US stocks and ETFs, weekly NAVs
 * for each basket and for the S&P 500 and Nasdaq 100 (seeded, so the same on
 * every load), the rupee's path against the dollar, client holdings, LRS used
 * outside Billions, and the IC's rebalance history. Basket names, people and
 * numbers are fictional; the tickers are real US securities.
 */
import { addDays, format, parseISO } from 'date-fns'
import { seeded } from '@/mocks/products'
import type { UsBasket, UsCategory, UsConstituent, UsFxPoint, UsInvestment, UsNavPoint, UsRebalanceEvent, UsSecurityType } from '@/types/usStrategies'

/** One mock rate for the whole page: rupees per US dollar */
export const USD_INR = 84.2

/** Last weekly close in the data (a Friday) */
export const US_AS_OF = '2026-12-11'

/** Start of the Indian financial year, for LRS */
export const FY_START = '2026-04-01'

/* ---------- Securities ---------- */

interface Security {
  name: string
  type: UsSecurityType
  category: UsCategory
  /** Last price, US$ */
  price: number
}

export const US_SECURITIES: Record<string, Security> = {
  AAPL: { name: 'Apple', type: 'stock', category: 'Technology', price: 246.3 },
  MSFT: { name: 'Microsoft', type: 'stock', category: 'Technology', price: 468.9 },
  NVDA: { name: 'NVIDIA', type: 'stock', category: 'Technology', price: 182.4 },
  AMZN: { name: 'Amazon.com', type: 'stock', category: 'Consumer', price: 228.7 },
  GOOGL: { name: 'Alphabet (Class A)', type: 'stock', category: 'Technology', price: 214.5 },
  META: { name: 'Meta Platforms', type: 'stock', category: 'Technology', price: 702.1 },
  AVGO: { name: 'Broadcom', type: 'stock', category: 'Technology', price: 341.8 },
  AMD: { name: 'Advanced Micro Devices', type: 'stock', category: 'Technology', price: 196.2 },
  TSM: { name: 'Taiwan Semiconductor (ADR)', type: 'stock', category: 'International', price: 262.4 },
  ASML: { name: 'ASML Holding (ADR)', type: 'stock', category: 'International', price: 948.6 },
  MU: { name: 'Micron Technology', type: 'stock', category: 'Technology', price: 151.3 },
  QCOM: { name: 'Qualcomm', type: 'stock', category: 'Technology', price: 168.9 },
  MRVL: { name: 'Marvell Technology', type: 'stock', category: 'Technology', price: 92.7 },
  ANET: { name: 'Arista Networks', type: 'stock', category: 'Technology', price: 128.4 },
  LRCX: { name: 'Lam Research', type: 'stock', category: 'Technology', price: 104.6 },
  KLAC: { name: 'KLA Corp', type: 'stock', category: 'Technology', price: 812.3 },
  NFLX: { name: 'Netflix', type: 'stock', category: 'Consumer', price: 112.6 },
  TSLA: { name: 'Tesla', type: 'stock', category: 'Consumer', price: 388.2 },
  LLY: { name: 'Eli Lilly', type: 'stock', category: 'Healthcare', price: 912.5 },
  UNH: { name: 'UnitedHealth Group', type: 'stock', category: 'Healthcare', price: 334.6 },
  JNJ: { name: 'Johnson & Johnson', type: 'stock', category: 'Healthcare', price: 186.2 },
  ABBV: { name: 'AbbVie', type: 'stock', category: 'Healthcare', price: 221.4 },
  MRK: { name: 'Merck & Co', type: 'stock', category: 'Healthcare', price: 97.8 },
  TMO: { name: 'Thermo Fisher Scientific', type: 'stock', category: 'Healthcare', price: 548.3 },
  ISRG: { name: 'Intuitive Surgical', type: 'stock', category: 'Healthcare', price: 562.9 },
  ABT: { name: 'Abbott Laboratories', type: 'stock', category: 'Healthcare', price: 131.7 },
  AMGN: { name: 'Amgen', type: 'stock', category: 'Healthcare', price: 318.4 },
  VRTX: { name: 'Vertex Pharmaceuticals', type: 'stock', category: 'Healthcare', price: 462.1 },
  DHR: { name: 'Danaher', type: 'stock', category: 'Healthcare', price: 228.9 },
  SYK: { name: 'Stryker', type: 'stock', category: 'Healthcare', price: 371.5 },
  PG: { name: 'Procter & Gamble', type: 'stock', category: 'Consumer', price: 158.6 },
  KO: { name: 'Coca-Cola', type: 'stock', category: 'Consumer', price: 70.4 },
  PEP: { name: 'PepsiCo', type: 'stock', category: 'Consumer', price: 148.2 },
  MCD: { name: 'McDonald’s', type: 'stock', category: 'Consumer', price: 306.5 },
  HD: { name: 'Home Depot', type: 'stock', category: 'Consumer', price: 384.9 },
  WMT: { name: 'Walmart', type: 'stock', category: 'Consumer', price: 104.3 },
  COST: { name: 'Costco Wholesale', type: 'stock', category: 'Consumer', price: 948.7 },
  XOM: { name: 'Exxon Mobil', type: 'stock', category: 'Energy', price: 117.2 },
  CVX: { name: 'Chevron', type: 'stock', category: 'Energy', price: 156.8 },
  MMM: { name: '3M', type: 'stock', category: 'Consumer', price: 152.4 },
  JPM: { name: 'JPMorgan Chase', type: 'stock', category: 'Financials', price: 306.1 },
  BAC: { name: 'Bank of America', type: 'stock', category: 'Financials', price: 52.3 },
  GS: { name: 'Goldman Sachs', type: 'stock', category: 'Financials', price: 782.4 },
  MS: { name: 'Morgan Stanley', type: 'stock', category: 'Financials', price: 158.9 },
  V: { name: 'Visa', type: 'stock', category: 'Financials', price: 348.2 },
  MA: { name: 'Mastercard', type: 'stock', category: 'Financials', price: 571.6 },
  AXP: { name: 'American Express', type: 'stock', category: 'Financials', price: 362.7 },
  BLK: { name: 'BlackRock', type: 'stock', category: 'Financials', price: 1084.3 },
  SPGI: { name: 'S&P Global', type: 'stock', category: 'Financials', price: 512.8 },
  PYPL: { name: 'PayPal', type: 'stock', category: 'Financials', price: 68.4 },
  VOO: { name: 'Vanguard S&P 500 ETF', type: 'etf', category: 'Broad market ETF', price: 624.5 },
  QQQ: { name: 'Invesco QQQ Trust', type: 'etf', category: 'Broad market ETF', price: 598.3 },
  VTI: { name: 'Vanguard Total Stock Market ETF', type: 'etf', category: 'Broad market ETF', price: 334.1 },
  SCHD: { name: 'Schwab US Dividend Equity ETF', type: 'etf', category: 'Broad market ETF', price: 28.6 },
  VYM: { name: 'Vanguard High Dividend Yield ETF', type: 'etf', category: 'Broad market ETF', price: 141.2 },
  SMH: { name: 'VanEck Semiconductor ETF', type: 'etf', category: 'Sector ETF', price: 318.7 },
  XLK: { name: 'Technology Select Sector SPDR', type: 'etf', category: 'Sector ETF', price: 282.4 },
  XLV: { name: 'Health Care Select Sector SPDR', type: 'etf', category: 'Sector ETF', price: 148.6 },
  XLF: { name: 'Financial Select Sector SPDR', type: 'etf', category: 'Sector ETF', price: 53.8 },
  IGV: { name: 'iShares Expanded Tech-Software ETF', type: 'etf', category: 'Sector ETF', price: 108.2 },
  CIBR: { name: 'First Trust Nasdaq Cybersecurity ETF', type: 'etf', category: 'Sector ETF', price: 74.6 },
  BOTZ: { name: 'Global X Robotics & AI ETF', type: 'etf', category: 'Sector ETF', price: 36.9 },
  ARKK: { name: 'ARK Innovation ETF', type: 'etf', category: 'Sector ETF', price: 71.3 },
  KWEB: { name: 'KraneShares China Internet ETF', type: 'etf', category: 'International', price: 38.4 },
  VEA: { name: 'Vanguard FTSE Developed Markets ETF', type: 'etf', category: 'International', price: 58.7 },
  BND: { name: 'Vanguard Total Bond Market ETF', type: 'etf', category: 'Bond ETF', price: 74.2 },
  SHY: { name: 'iShares 1-3 Year Treasury Bond ETF', type: 'etf', category: 'Bond ETF', price: 82.9 },
  IEF: { name: 'iShares 7-10 Year Treasury Bond ETF', type: 'etf', category: 'Bond ETF', price: 96.1 },
  TLT: { name: 'iShares 20+ Year Treasury Bond ETF', type: 'etf', category: 'Bond ETF', price: 89.4 },
  TIP: { name: 'iShares TIPS Bond ETF', type: 'etf', category: 'Bond ETF', price: 111.6 },
  LQD: { name: 'iShares iBoxx Investment Grade Corporate Bond ETF', type: 'etf', category: 'Bond ETF', price: 110.3 },
  HYG: { name: 'iShares iBoxx High Yield Corporate Bond ETF', type: 'etf', category: 'Bond ETF', price: 80.7 },
  GLD: { name: 'SPDR Gold Shares', type: 'etf', category: 'Gold ETF', price: 384.2 },
  DBC: { name: 'Invesco DB Commodity Index Tracking Fund', type: 'etf', category: 'Commodity ETF', price: 23.1 },
}

/** A constituent from the securities list */
export function constituent(ticker: string, weight: number): UsConstituent {
  const s = US_SECURITIES[ticker]
  return { ticker, name: s?.name ?? ticker, type: s?.type ?? 'stock', category: s?.category ?? 'Technology', weight }
}
const mix = (rows: [string, number][]) => rows.map(([t, w]) => constituent(t, w))

/* ---------- Baskets (current targets, after every rebalance approved so far) ---------- */

const PM = 'Nisha Varghese (US strategies)'

export const US_BASKETS: UsBasket[] = [
  {
    id: 'usb-core-growth',
    code: 'USCG',
    name: 'US Core Growth',
    theme: 'America’s largest growth companies, anchored by two index ETFs',
    description: 'Ten mega-cap growth leaders across software, platforms, chips and consumer, with a fifth of the basket in S&P 500 and Nasdaq 100 ETFs to keep it close to the market.',
    riskLevel: 5,
    riskLabel: 'High',
    benchmark: 'ndx',
    minUsd: 5000,
    launchedOn: '2020-06-05',
    lastRebalancedOn: '2026-10-06',
    reviewEvery: 'Quarterly',
    manager: PM,
    constituents: mix([
      ['AAPL', 12], ['MSFT', 12], ['NVDA', 10], ['AMZN', 9], ['GOOGL', 9], ['META', 7], ['AVGO', 6], ['LLY', 5], ['V', 5], ['COST', 5], ['QQQ', 10], ['VOO', 10],
    ]),
  },
  {
    id: 'usb-ai-semis',
    code: 'USAI',
    name: 'AI & Semiconductors',
    theme: 'The chip designers, foundries, toolmakers and networks behind AI; single stocks only',
    description: 'A concentrated bet on AI compute: GPU and custom-silicon designers, the leading foundry and lithography makers, chip-equipment makers, memory and data-centre networking. Single stocks only.',
    riskLevel: 6,
    riskLabel: 'Very high',
    benchmark: 'ndx',
    minUsd: 5000,
    launchedOn: '2021-03-05',
    lastRebalancedOn: '2026-04-07',
    reviewEvery: 'Quarterly',
    manager: PM,
    constituents: mix([
      ['NVDA', 16], ['AVGO', 12], ['AMD', 10], ['TSM', 10], ['MSFT', 10], ['ASML', 8], ['MU', 7], ['QCOM', 6], ['ANET', 6], ['KLAC', 8], ['LRCX', 7],
    ]),
  },
  {
    id: 'usb-dividend',
    code: 'USDA',
    name: 'Dividend Aristocrats',
    theme: 'Companies that have raised dividends for 25 years or more',
    description: 'Steady compounders in staples, healthcare, energy and banking with long records of rising dividends, and a dividend ETF for diversification. Lower swings than the market.',
    riskLevel: 4,
    riskLabel: 'Moderately high',
    benchmark: 'sp500',
    minUsd: 3000,
    launchedOn: '2020-06-05',
    lastRebalancedOn: '2026-12-15',
    reviewEvery: 'Half-yearly',
    manager: PM,
    constituents: mix([
      ['JNJ', 8], ['PG', 8], ['KO', 8], ['PEP', 7], ['MCD', 7], ['ABBV', 7], ['XOM', 7], ['CVX', 6], ['JPM', 7], ['HD', 7], ['WMT', 7], ['SCHD', 21],
    ]),
  },
  {
    id: 'usb-all-weather',
    code: 'USAW',
    name: 'All-Weather US',
    theme: 'Stocks, Treasuries, inflation bonds and gold, all in ETFs',
    description: 'A risk-balanced mix of ETFs built to hold up across growth, inflation and recession: US and developed-market equity, Treasuries across maturities, TIPS, gold and broad commodities.',
    riskLevel: 3,
    riskLabel: 'Moderate',
    benchmark: 'sp500',
    minUsd: 2000,
    launchedOn: '2021-09-03',
    lastRebalancedOn: '2026-09-08',
    reviewEvery: 'Quarterly',
    manager: PM,
    constituents: mix([
      ['VTI', 30], ['VEA', 10], ['TLT', 15], ['IEF', 15], ['TIP', 10], ['GLD', 12], ['DBC', 8],
    ]),
  },
  {
    id: 'usb-healthcare',
    code: 'USHC',
    name: 'US Healthcare Leaders',
    theme: 'Pharma, med-tech and life-science leaders; single stocks only',
    description: 'Twelve large US healthcare companies across obesity and immunology drugs, robotic surgery, diagnostics and life-science tools. Single stocks only, no ETFs.',
    riskLevel: 4,
    riskLabel: 'Moderately high',
    benchmark: 'sp500',
    minUsd: 3000,
    launchedOn: '2022-04-01',
    lastRebalancedOn: '2026-07-03',
    reviewEvery: 'Quarterly',
    manager: PM,
    constituents: mix([
      ['LLY', 14], ['UNH', 12], ['JNJ', 10], ['ABBV', 9], ['MRK', 9], ['TMO', 8], ['ISRG', 8], ['ABT', 7], ['AMGN', 7], ['VRTX', 6], ['DHR', 5], ['SYK', 5],
    ]),
  },
  {
    id: 'usb-global-tech',
    code: 'USGT',
    name: 'Global Tech ETF Basket',
    theme: 'Technology through seven ETFs, no single stocks',
    description: 'Broad technology exposure without stock picking: the Nasdaq 100, the tech sector, semiconductors, software, cybersecurity, robotics and a slice of China’s internet platforms.',
    riskLevel: 5,
    riskLabel: 'High',
    benchmark: 'ndx',
    minUsd: 2000,
    launchedOn: '2021-03-05',
    lastRebalancedOn: '2026-07-07',
    reviewEvery: 'Quarterly',
    manager: PM,
    constituents: mix([
      ['QQQ', 30], ['XLK', 20], ['SMH', 15], ['IGV', 10], ['CIBR', 10], ['KWEB', 8], ['BOTZ', 7],
    ]),
  },
  {
    id: 'usb-financials',
    code: 'USFP',
    name: 'US Financials & Payments',
    theme: 'Large banks, card networks and market infrastructure',
    description: 'The biggest US banks and brokers, the two card networks, and asset-management and ratings franchises, with a financials sector ETF for breadth.',
    riskLevel: 4,
    riskLabel: 'Moderately high',
    benchmark: 'sp500',
    minUsd: 3000,
    launchedOn: '2023-02-03',
    lastRebalancedOn: '2026-06-02',
    reviewEvery: 'Quarterly',
    manager: PM,
    constituents: mix([
      ['JPM', 12], ['BAC', 8], ['GS', 8], ['MS', 7], ['V', 12], ['MA', 12], ['AXP', 8], ['BLK', 7], ['SPGI', 6], ['XLF', 20],
    ]),
  },
  {
    id: 'usb-bond-income',
    code: 'USBI',
    name: 'US Bond & Income',
    theme: 'Dollar income from bond ETFs, a little dividend equity and gold',
    description: 'For clients who want dollar assets without equity swings: total-market, short Treasury, corporate and inflation-linked bond ETFs, with a dividend ETF and gold.',
    riskLevel: 2,
    riskLabel: 'Moderately low',
    benchmark: 'sp500',
    minUsd: 2000,
    launchedOn: '2024-01-05',
    lastRebalancedOn: '2026-10-02',
    reviewEvery: 'Half-yearly',
    manager: PM,
    constituents: mix([
      ['BND', 30], ['SHY', 20], ['LQD', 15], ['TIP', 10], ['VYM', 15], ['GLD', 10],
    ]),
  },
]

/* ---------- Weekly series (seeded) ---------- */

const SERIES_START = '2019-01-04'

/** Every Friday from the start of the data to US_AS_OF */
export const US_WEEKS: string[] = (() => {
  const out: string[] = []
  for (let d = parseISO(SERIES_START); format(d, 'yyyy-MM-dd') <= US_AS_OF; d = addDays(d, 7)) out.push(format(d, 'yyyy-MM-dd'))
  return out
})()

/** Normal noise from a seeded uniform source */
function gauss(rnd: () => number) {
  const u = Math.max(1e-9, rnd())
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd())
}

/** Broad market drift by period, so the series has a 2020 crash and a 2022 bear market */
function regime(date: string) {
  if (date >= '2020-02-21' && date <= '2020-03-20') return { mkt: -0.07, tech: 0.004, bond: 0.004, gold: 0 }
  if (date >= '2020-03-27' && date <= '2020-08-28') return { mkt: 0.011, tech: 0.004, bond: 0.001, gold: 0.004 }
  if (date >= '2022-01-07' && date <= '2022-10-14') return { mkt: -0.0055, tech: -0.0035, bond: -0.003, gold: -0.0004 }
  if (date >= '2025-02-21' && date <= '2025-04-04') return { mkt: -0.018, tech: -0.004, bond: 0.001, gold: 0.003 }
  return { mkt: 0.0026, tech: 0.0008, bond: 0.0004, gold: 0.0016 }
}

/** Weekly factor returns: market, tech over market, bonds, gold */
const FACTORS = (() => {
  const rnd = seeded('us-factors-v1')
  return US_WEEKS.map((date) => {
    const r = regime(date)
    return {
      date,
      mkt: r.mkt + 0.019 * gauss(rnd),
      tech: r.tech + 0.009 * gauss(rnd),
      bond: r.bond + 0.0065 * gauss(rnd),
      gold: r.gold + 0.017 * gauss(rnd),
    }
  })
})()

function compound(returns: number[], dates: string[], start = 100): UsNavPoint[] {
  let v = start
  return dates.map((date, i) => {
    if (i > 0) v *= 1 + returns[i]
    return { date, nav: +v.toFixed(4) }
  })
}

/** Index levels (rebased to 100 at the start of the data) */
export const US_BENCHMARK_SERIES: Record<'sp500' | 'ndx', UsNavPoint[]> = {
  sp500: compound(
    FACTORS.map((f) => f.mkt),
    US_WEEKS,
  ),
  ndx: compound(
    FACTORS.map((f) => 1.08 * f.mkt + f.tech),
    US_WEEKS,
  ),
}

/** How each basket loads on the factors, plus its own drift and noise (weekly) */
const LOADINGS: Record<string, { mkt: number; tech: number; bond: number; gold: number; alpha: number; idio: number }> = {
  'usb-core-growth': { mkt: 1.05, tech: 0.65, bond: 0, gold: 0, alpha: 0.0004, idio: 0.006 },
  'usb-ai-semis': { mkt: 1.3, tech: 1.25, bond: 0, gold: 0, alpha: 0.0011, idio: 0.014 },
  'usb-dividend': { mkt: 0.72, tech: -0.3, bond: 0.15, gold: 0, alpha: 0.0003, idio: 0.006 },
  'usb-all-weather': { mkt: 0.36, tech: 0, bond: 0.85, gold: 0.22, alpha: 0.0002, idio: 0.003 },
  'usb-healthcare': { mkt: 0.68, tech: -0.25, bond: 0.1, gold: 0, alpha: 0.0003, idio: 0.01 },
  'usb-global-tech': { mkt: 1.12, tech: 0.9, bond: 0, gold: 0, alpha: 0.0001, idio: 0.008 },
  'usb-financials': { mkt: 1.05, tech: -0.3, bond: -0.2, gold: 0, alpha: 0.0007, idio: 0.009 },
  'usb-bond-income': { mkt: 0.18, tech: 0, bond: 0.8, gold: 0.1, alpha: 0.0003, idio: 0.002 },
}

/** Basket NAV per unit in US$, 100 at launch, weekly from launch */
export const US_BASKET_SERIES: Record<string, UsNavPoint[]> = Object.fromEntries(
  US_BASKETS.map((b) => {
    const l = LOADINGS[b.id]
    const rnd = seeded(`us-basket-${b.id}`)
    const from = FACTORS.findIndex((f) => f.date >= b.launchedOn)
    const rows = FACTORS.slice(from)
    const returns = rows.map((f) => l.mkt * f.mkt + l.tech * f.tech + l.bond * f.bond + l.gold * f.gold + l.alpha + l.idio * gauss(rnd))
    return [
      b.id,
      compound(
        returns,
        rows.map((f) => f.date),
      ),
    ]
  }),
)

/** Rupees per dollar, weekly: from about ₹70 in 2019 to today's rate, with small wobbles */
export const US_FX_SERIES: UsFxPoint[] = (() => {
  const rnd = seeded('usd-inr-v1')
  const n = US_WEEKS.length - 1
  const start = 70.1
  let wobble = 0
  return US_WEEKS.map((date, i) => {
    wobble = 0.85 * wobble + 0.004 * gauss(rnd)
    const trend = start * Math.pow(USD_INR / start, i / n)
    const rate = i === n ? USD_INR : trend * (1 + wobble * Math.sin((Math.PI * i) / n))
    return { date, rate: +rate.toFixed(2) }
  })
})()

/* ---------- Client holdings ---------- */

/** [client, basket, invested US$, since, of which this financial year US$] */
const HOLDING_ROWS: [string, string, number, string, number][] = [
  ['c-001', 'usb-core-growth', 220000, '2021-02-12', 40000],
  ['c-001', 'usb-ai-semis', 120000, '2023-05-19', 20000],
  ['c-002', 'usb-dividend', 30000, '2024-08-09', 10000],
  ['c-003', 'usb-ai-semis', 45000, '2022-11-04', 15000],
  ['c-003', 'usb-global-tech', 25000, '2024-02-16', 0],
  ['c-005', 'usb-core-growth', 180000, '2020-09-11', 35000],
  ['c-005', 'usb-financials', 90000, '2023-06-09', 30000],
  ['c-005', 'usb-all-weather', 75000, '2022-03-04', 30000],
  ['c-006', 'usb-healthcare', 28000, '2023-09-15', 8000],
  ['c-007', 'usb-all-weather', 110000, '2021-12-10', 25000],
  ['c-007', 'usb-dividend', 85000, '2021-06-18', 0],
  ['c-009', 'usb-ai-semis', 60000, '2023-01-20', 20000],
  ['c-011', 'usb-core-growth', 150000, '2021-08-06', 50000],
  ['c-011', 'usb-ai-semis', 140000, '2022-06-24', 60000],
  ['c-011', 'usb-financials', 70000, '2024-03-08', 40000],
  ['c-014', 'usb-global-tech', 40000, '2022-10-07', 12000],
  ['c-015', 'usb-dividend', 160000, '2020-11-20', 30000],
  ['c-015', 'usb-healthcare', 95000, '2022-05-13', 20000],
  ['c-019', 'usb-ai-semis', 50000, '2024-04-26', 15000],
  ['c-021', 'usb-core-growth', 130000, '2021-04-23', 60000],
  ['c-021', 'usb-global-tech', 90000, '2021-07-30', 40000],
  ['c-021', 'usb-bond-income', 60000, '2025-01-17', 25000],
  ['c-025', 'usb-financials', 35000, '2024-10-11', 10000],
  ['c-027', 'usb-all-weather', 140000, '2022-01-14', 20000],
  ['c-027', 'usb-bond-income', 90000, '2024-06-21', 30000],
  ['c-028', 'usb-healthcare', 45000, '2023-03-24', 15000],
  ['c-029', 'usb-global-tech', 30000, '2025-05-09', 10000],
  ['c-030', 'usb-dividend', 120000, '2022-02-25', 20000],
  ['c-030', 'usb-bond-income', 80000, '2024-09-13', 35000],
  ['c-045', 'usb-bond-income', 25000, '2025-08-22', 25000],
  ['c-048', 'usb-core-growth', 20000, '2025-11-07', 5000],
]

export const US_INVESTMENTS: UsInvestment[] = HOLDING_ROWS.map(([clientId, basketId, investedUsd, since, thisFyUsd]) => ({ clientId, basketId, investedUsd, since, thisFyUsd }))

/** US$ each client sent abroad this financial year outside Billions’ baskets (education, travel, other brokers), as they declared */
export const LRS_OTHER_USD: Record<string, number> = {
  'c-001': 180000,
  'c-002': 12000,
  'c-003': 20000,
  'c-005': 120000,
  'c-006': 6000,
  'c-007': 45000,
  'c-009': 140000,
  'c-011': 60000,
  'c-014': 8000,
  'c-015': 30000,
  'c-019': 25000,
  'c-021': 80000,
  'c-025': 5000,
  'c-027': 95000,
  'c-028': 18000,
  'c-029': 2000,
  'c-030': 40000,
  'c-045': 15000,
  'c-048': 0,
}

/* ---------- Rebalances ---------- */

const ch = (ticker: string, from: number, to: number, reason: string) => ({ ...constituent(ticker, to), from, to, reason })

/**
 * The IC's US basket rebalances, newest first. Baskets above already hold the
 * targets of every approved event; suggested events are still waiting.
 */
export const US_REBALANCES: UsRebalanceEvent[] = [
  {
    id: 'usr-108',
    ref: 'USR-26-108',
    basketId: 'usb-ai-semis',
    title: 'Swap Qualcomm for Marvell; top up NVIDIA',
    summary: 'Custom AI silicon is taking a larger share of data-centre spend, while Qualcomm’s growth still rests on handsets. We move its weight to Marvell, which designs custom accelerators and optical links for the hyperscalers, and add a point to NVIDIA after its guidance raise.',
    changes: [
      ch('QCOM', 6, 0, 'Handset-led revenue; little AI data-centre exposure and slowing growth'),
      ch('MRVL', 0, 5, 'Custom accelerators and optical interconnect for cloud data centres; orders up sharply'),
      ch('NVDA', 16, 17, 'Guidance raised again; still the core of AI compute'),
    ],
    suggestedBy: 'Nisha Varghese',
    createdAt: '2026-12-14',
    status: 'suggested',
    talkingPoints: [
      'We’re replacing Qualcomm with Marvell to keep the basket focused on AI data centres, not phones.',
      'NVIDIA goes up by one point; the basket’s overall risk doesn’t change.',
      'If the IC approves, the trades happen automatically in your account; you don’t need to do anything.',
    ],
  },
  {
    id: 'usr-107',
    ref: 'USR-26-107',
    basketId: 'usb-healthcare',
    title: 'Trim UnitedHealth; add to Intuitive Surgical and Vertex',
    summary: 'Medical cost trends in US health insurance are still rising and the 2027 Medicare Advantage rates leave little room to recover margins. We cut UnitedHealth by a third and put the weight into two companies growing earnings faster: Intuitive Surgical and Vertex.',
    changes: [
      ch('UNH', 12, 8, 'Medicare Advantage cost pressure; earnings outlook cut twice this year'),
      ch('ISRG', 8, 10, 'Robotic surgery procedures growing in the high teens; new system rolling out'),
      ch('VRTX', 6, 8, 'New pain and kidney drugs widen growth beyond cystic fibrosis'),
    ],
    suggestedBy: 'Nisha Varghese',
    createdAt: '2026-12-12',
    status: 'suggested',
    talkingPoints: [
      'We’re reducing health insurance (UnitedHealth) because its costs keep rising faster than its prices.',
      'The money goes to surgical robotics and a drug maker with new launches, both growing faster.',
      'Nothing for you to approve; the change is applied across the basket once the IC signs off.',
    ],
  },
  {
    id: 'usr-106',
    ref: 'USR-26-106',
    basketId: 'usb-dividend',
    title: 'Exit 3M; raise AbbVie',
    summary: '3M cut its dividend after the healthcare spin-off, so it no longer meets the basket’s rule of 25 years of rising dividends. We sell it and raise AbbVie, which has raised its dividend every year since its own spin-off and has a well-covered yield.',
    changes: [
      ch('MMM', 5, 0, 'Dividend cut; no longer a dividend aristocrat under the basket rules'),
      ch('ABBV', 2, 7, 'Dividend raised every year; payout well covered by cash flow'),
    ],
    suggestedBy: 'Nisha Varghese',
    createdAt: '2026-12-10',
    status: 'executing',
    decidedAt: '2026-12-15T16:20:00+05:30',
    decidedBy: 'Farah Siddiqui',
    icNote: 'Approved. Rule-based exit; execute in the next US session.',
    talkingPoints: [
      '3M cut its dividend, so it no longer belongs in a basket of companies that keep raising theirs.',
      'We’ve moved that money into AbbVie, a long-time dividend payer already in the basket.',
      'The trades are running in your account now; you’ll see them in your statement this week.',
    ],
  },
  {
    id: 'usr-105',
    ref: 'USR-26-105',
    basketId: 'usb-core-growth',
    title: 'Add Broadcom; exit Netflix and Tesla',
    summary: 'Quarterly review. Broadcom has become one of the largest beneficiaries of AI networking and custom chips. We fund it by exiting Netflix and Tesla, whose valuations now lean on growth that is harder to see.',
    changes: [
      ch('AVGO', 0, 6, 'AI networking and custom silicon now drive most of its growth'),
      ch('NFLX', 4, 0, 'Valuation stretched after the rally; slowing subscriber adds'),
      ch('TSLA', 2, 0, 'Car deliveries falling; value rests on unproven robotaxi plans'),
    ],
    suggestedBy: 'Nisha Varghese',
    createdAt: '2026-10-01',
    status: 'done',
    decidedAt: '2026-10-05T15:10:00+05:30',
    decidedBy: 'Vikram Shenoy',
    icNote: 'Approved as proposed.',
    completedAt: '2026-10-07T10:00:00+05:30',
    talkingPoints: [
      'We added Broadcom, a key maker of AI networking chips, at 6% of the basket.',
      'Netflix and Tesla are out: both looked expensive for the growth they’re now delivering.',
      'This was applied automatically in October; no action needed.',
    ],
  },
  {
    id: 'usr-104',
    ref: 'USR-26-104',
    basketId: 'usb-all-weather',
    title: 'More gold, fewer long Treasuries',
    summary: 'Long-dated Treasuries have hedged equity falls less well while inflation stays above target. We cut the 20-year Treasury ETF by four points and add the same to gold, which has done that job better this year.',
    changes: [
      ch('TLT', 19, 15, 'Long bonds and stocks have fallen together more often with inflation above 3%'),
      ch('GLD', 8, 12, 'Gold has held up in every equity fall this year; central banks still buying'),
    ],
    suggestedBy: 'Nisha Varghese',
    createdAt: '2026-09-02',
    status: 'done',
    decidedAt: '2026-09-04T12:00:00+05:30',
    decidedBy: 'Farah Siddiqui',
    icNote: 'Approved. Revisit if core inflation drops below 2.5%.',
    completedAt: '2026-09-09T10:00:00+05:30',
    talkingPoints: ['We moved some money from long-term US government bonds into gold to protect better against inflation.', 'The basket’s risk level is unchanged.'],
  },
  {
    id: 'usr-103',
    ref: 'USR-26-103',
    basketId: 'usb-global-tech',
    title: 'Replace ARK Innovation with a cybersecurity ETF',
    summary: 'ARK Innovation is concentrated in a handful of unprofitable names and has swung far more than the rest of the basket. Cybersecurity spending is one of the few parts of IT budgets still growing double digits; a broad cybersecurity ETF gives steadier exposure.',
    changes: [
      ch('ARKK', 10, 0, 'Concentrated, loss-making holdings; volatility well above the basket’s'),
      ch('CIBR', 0, 10, 'Diversified cybersecurity exposure; sector spending growing double digits'),
    ],
    suggestedBy: 'Nisha Varghese',
    createdAt: '2026-07-01',
    status: 'done',
    decidedAt: '2026-07-03T17:30:00+05:30',
    decidedBy: 'Vikram Shenoy',
    icNote: 'Approved as proposed.',
    completedAt: '2026-07-08T10:00:00+05:30',
    talkingPoints: ['We swapped a volatile innovation fund for a cybersecurity fund, an area where company spending keeps growing.'],
  },
  {
    id: 'usr-102',
    ref: 'USR-26-102',
    basketId: 'usb-financials',
    title: 'Exit PayPal; raise American Express',
    summary: 'PayPal keeps losing share in branded checkout and its turnaround is taking longer than planned. American Express has steadier growth from affluent card spending and pricing power on fees.',
    changes: [
      ch('PYPL', 6, 0, 'Losing checkout share; turnaround slower than planned'),
      ch('AXP', 2, 8, 'Affluent spending resilient; fee growth and buybacks'),
    ],
    suggestedBy: 'Nisha Varghese',
    createdAt: '2026-05-27',
    status: 'done',
    decidedAt: '2026-05-29T11:45:00+05:30',
    decidedBy: 'Farah Siddiqui',
    icNote: 'Approved.',
    completedAt: '2026-06-03T10:00:00+05:30',
    talkingPoints: ['PayPal is out and American Express is in, for steadier growth in payments.'],
  },
  {
    id: 'usr-101',
    ref: 'USR-26-101',
    basketId: 'usb-bond-income',
    title: 'Add high-yield bonds for income',
    summary: 'Proposed adding a high-yield corporate bond ETF at 10% for extra income, funded from short Treasuries.',
    changes: [
      ch('HYG', 0, 10, 'Yield about 2 points above investment grade'),
      ch('SHY', 20, 10, 'Short Treasuries yield less as rate cuts come through'),
    ],
    suggestedBy: 'Nisha Varghese',
    createdAt: '2026-05-04',
    status: 'rejected',
    decidedAt: '2026-05-07T15:00:00+05:30',
    decidedBy: 'Vikram Shenoy',
    icNote: 'Sent back. High yield adds equity-like risk to a basket sold as low risk; keep it investment grade.',
    talkingPoints: ['No change to the basket: the IC kept it to investment-grade bonds only.'],
  },
  {
    id: 'usr-100',
    ref: 'USR-26-100',
    basketId: 'usb-ai-semis',
    title: 'Trim AMD; add Arista Networks',
    summary: 'AI clusters need far more networking as they scale. We trim AMD after a strong run and add to Arista, the leading supplier of data-centre Ethernet switches.',
    changes: [
      ch('AMD', 14, 10, 'Strong run; GPU share gains slower than hoped'),
      ch('ANET', 2, 6, 'AI back-end networking orders accelerating'),
    ],
    suggestedBy: 'Nisha Varghese',
    createdAt: '2026-04-01',
    status: 'done',
    decidedAt: '2026-04-03T12:30:00+05:30',
    decidedBy: 'Farah Siddiqui',
    icNote: 'Approved as proposed.',
    completedAt: '2026-04-08T10:00:00+05:30',
    talkingPoints: ['We took some profit in AMD and added Arista, which builds the networks that connect AI chips.'],
  },
]
