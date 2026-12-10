/**
 * Market overview and the research team's reading list for the Home page.
 * Levels are illustrative, not live prices, and every note, fund and author is
 * fictional: this demo is public on GitHub Pages.
 */
import { seeded } from '@/mocks/products'

/* ---------- Market overview ---------- */

export type MarketUnit = 'points' | 'percent' | 'inr'

export interface MarketQuote {
  id: string
  name: string
  /** Shown under the name, e.g. "NSE" or "₹ per 10 g" */
  note: string
  level: number
  /** Change since the previous close, in the quote's own unit (points, % points for yields, ₹) */
  change: number
  unit: MarketUnit
  /**
   * Whether a rise is good news for most clients' portfolios. Indices and gold
   * colour by direction; yields and the rupee are shown in a neutral colour.
   */
  colourBySign: boolean
  /** Closing levels for the last 20 sessions, oldest first; the last equals `level` */
  spark: number[]
}

/** A gentle random walk ending at today's level, so the sparkline matches the number. */
function walk(id: string, level: number, dailyVol: number, drift: number): number[] {
  const rnd = seeded('mkt-' + id)
  const pts = [level]
  let v = level
  for (let i = 0; i < 19; i++) {
    v = v / (1 + drift + (rnd() - 0.5) * 2 * dailyVol)
    pts.unshift(v)
  }
  return pts.map((p) => +p.toFixed(2))
}

function quote(id: string, name: string, note: string, level: number, change: number, unit: MarketUnit, colourBySign: boolean, vol: number, drift: number): MarketQuote {
  const spark = walk(id, level, vol, drift)
  // The previous session closes where today's change says it did
  spark[spark.length - 2] = +(level - change).toFixed(2)
  return { id, name, note, level, change, unit, colourBySign, spark }
}

export const MARKET_ASOF = 'Close, 9 Dec 2026'

export const MARKET: MarketQuote[] = [
  quote('nifty', 'Nifty 50', 'NSE', 26842.35, 148.6, 'points', true, 0.006, 0.0008),
  quote('sensex', 'Sensex', 'BSE', 88416.2, 452.9, 'points', true, 0.006, 0.0008),
  quote('mid150', 'Nifty Midcap 150', 'NSE', 22318.5, -96.4, 'points', true, 0.009, 0.0004),
  quote('small250', 'Nifty Smallcap 250', 'NSE', 17624.8, -158.2, 'points', true, 0.011, -0.0002),
  quote('gsec', '10Y G-sec yield', 'Benchmark bond', 6.42, -0.03, 'percent', false, 0.002, -0.0003),
  quote('usdinr', 'USD/INR', 'Rupees per dollar', 88.94, 0.12, 'inr', false, 0.0015, 0.0002),
  quote('gold', 'Gold', '₹ per 10 g, MCX', 131480, 640, 'inr', true, 0.007, 0.0012),
]

/** The research team's one-paragraph stance, shown under the market numbers */
export const HOUSE_VIEW_NOTE = {
  updated: '2026-12-01',
  text: 'Stay neutral on equity: large caps over mid and small caps, where valuations still run ahead of earnings. In debt, add duration on dips as rate cuts near; prefer high-quality corporate bonds to credit. Keep 8–10% in gold as a hedge.',
}

/* ---------- From research: notes shared with RMs ---------- */

export type ResearchType = 'market-note' | 'fund-review' | 'house-view' | 'sector' | 'webinar'

export const RESEARCH_TYPE_LABEL: Record<ResearchType, string> = {
  'market-note': 'Market note',
  'fund-review': 'Fund review',
  'house-view': 'House view',
  sector: 'Sector deep dive',
  webinar: 'Webinar',
}

export interface ResearchItem {
  id: string
  title: string
  type: ResearchType
  author: string
  /** yyyy-MM-dd */
  date: string
  /** Minutes to read, or the webinar's length */
  minutes: number
  tags: string[]
  summary: string
  /** Three points the RM can use with clients */
  points: string[]
  /** Where it lives in the dashboard, when it has a page */
  to?: string
}

export const RESEARCH_ITEMS: ResearchItem[] = [
  {
    id: 'rs-1209-mkt',
    title: 'Markets this week: rate-cut hopes lift large caps',
    type: 'market-note',
    author: 'Aditya Raman',
    date: '2026-12-09',
    minutes: 4,
    tags: ['Equity', 'Rates'],
    summary: 'Large caps gained as bond yields eased ahead of the RBI meeting, while small caps slipped for a third week. Foreign investors turned net buyers for the first time since September.',
    points: ['Large caps led; small caps fell for a third week', 'Foreign investors bought ₹6,200 Cr of Indian shares', 'A rate cut is largely priced in; the tone of the policy matters more'],
  },
  {
    id: 'rs-1208-tejas',
    title: 'Tejas Midcap Opportunities: still a hold after a weak year',
    type: 'fund-review',
    author: 'Kavitha Menon',
    date: '2026-12-08',
    minutes: 7,
    tags: ['Mutual funds', 'Mid cap'],
    summary: 'The fund trailed its benchmark by 2.4 points over the year, mostly from an early bet on capital goods. The process and team are unchanged; we keep it on the approved list with a hold.',
    points: ['Trailed the benchmark by 2.4 points over one year', 'Five-year record is still in the top quartile', 'No new SIPs above 10% of a client’s equity'],
    to: '/research/products/mf',
  },
  {
    id: 'rs-1201-hv',
    title: 'House view, December: neutral equity, longer duration',
    type: 'house-view',
    author: 'Research desk',
    date: '2026-12-01',
    minutes: 9,
    tags: ['Asset allocation', 'Debt', 'Gold'],
    summary: 'We stay neutral on Indian equity with a large-cap tilt, move to overweight on duration in debt, and keep gold at 8–10% of portfolios.',
    points: ['Equity neutral; prefer large caps to mid and small caps', 'Debt: overweight duration, high-quality corporate bonds', 'Gold 8–10% as a hedge against a weaker rupee'],
    to: '/research/house-view',
  },
  {
    id: 'rs-1204-banks',
    title: 'Private banks: margins have bottomed, deposits haven’t',
    type: 'sector',
    author: 'Rohit Bhandari',
    date: '2026-12-04',
    minutes: 12,
    tags: ['Banks', 'Equity'],
    summary: 'Lending margins look to have bottomed, but deposit growth still trails loan growth. We prefer the two largest private banks over mid-sized lenders for the next year.',
    points: ['Margins should stop falling from the March quarter', 'Deposit growth is still the constraint on lending', 'Prefer large private banks to mid-sized lenders'],
  },
  {
    id: 'rs-1211-webinar',
    title: 'Webinar: explaining long-short SIFs to clients',
    type: 'webinar',
    author: 'Neha Saxena',
    date: '2026-12-11',
    minutes: 45,
    tags: ['SIF', 'Training'],
    summary: 'A 45-minute session on how long-short SIFs work, who they suit, and how to talk about the ₹10 L minimum. Thursday at 4 pm, with a recording afterwards.',
    points: ['How the short book softens falls', 'Who they suit: HNI clients with 5+ year money', 'Questions clients ask about tax and lock-ins'],
  },
  {
    id: 'rs-1127-credit',
    title: 'Indus Peak Private Credit Fund II: our due diligence',
    type: 'fund-review',
    author: 'Kavitha Menon',
    date: '2026-11-27',
    minutes: 10,
    tags: ['AIF', 'Private credit', 'Accredited'],
    summary: 'A senior secured private credit fund targeting 13–14% gross. Strong underwriting and low past losses; the risk is concentration in real-estate-linked loans.',
    points: ['Targets 13–14% gross, paid out quarterly', 'Senior secured loans with a 1.8x cover', 'Watch the 30% exposure to real-estate-linked borrowers'],
    to: '/research/products/private-funds',
  },
  {
    id: 'rs-1124-gold',
    title: 'Gold at a record: hold, don’t chase',
    type: 'market-note',
    author: 'Aditya Raman',
    date: '2026-11-24',
    minutes: 3,
    tags: ['Gold', 'Rupee'],
    summary: 'Gold in rupees hit a record as the rupee weakened and central banks kept buying. We would hold existing allocations rather than add after the run.',
    points: ['Up 21% in rupees this year', 'A weaker rupee did a third of the work', 'Rebalance back to 8–10% rather than add'],
  },
  {
    id: 'rs-1120-pharma',
    title: 'Pharma: US generics recovery has further to run',
    type: 'sector',
    author: 'Rohit Bhandari',
    date: '2026-11-20',
    minutes: 11,
    tags: ['Healthcare', 'Equity'],
    summary: 'Fewer price cuts in US generics and new launches support earnings for two more years. Valuations are fair, not cheap; we prefer funds with a healthcare tilt to sector funds.',
    points: ['US price cuts have slowed to low single digits', 'Earnings upgrades likely for the next two years', 'Use diversified funds with a healthcare tilt, not sector funds'],
  },
]
