/**
 * Every customer's holdings, as Billions sees them.
 *
 * - Billions holdings add up exactly to each client's AUM. Mutual funds come
 *   from positions.ts (about 35% of AUM); the rest is split across the other
 *   Billions products the client is eligible for.
 * - External assets come from Account Aggregator (bank accounts, FDs, demat
 *   stocks, NPS), MF Central (funds held with other distributors or direct) and
 *   assets the customer added by hand (property, gold, EPF, unlisted shares).
 *
 * Fictional throughout; the demo is public.
 */
import { addDays, addMonths, format, subMonths, subYears } from 'date-fns'
import { CLIENTS } from '@/mocks/clients'
import { ORG_CUSTOMERS } from '@/mocks/team'
import { POSITIONS } from '@/mocks/positions'
import { PRODUCTS, seeded } from '@/mocks/products'
import type { Client } from '@/types/client'
import { trackedLevel } from '@/features/client360/tracking/store'
import type { AssetBucket, AssetClass, AumPoint, HoldingSource, LinkedAccount, PortfolioHolding } from '@/types/portfolio'

const TODAY = new Date(2026, 11, 9)
const ymd = (d: Date) => format(d, 'yyyy-MM-dd')
const roundTo = (n: number, step: number) => Math.round(n / step) * step
const pick = <T,>(rnd: () => number, list: T[]) => list[Math.floor(rnd() * list.length)]

export const BUCKET_OF: Record<AssetClass, AssetBucket> = {
  equity: 'equity',
  mf: 'equity',
  baskets: 'equity',
  global: 'equity',
  sif: 'alternatives',
  cat3: 'alternatives',
  pms: 'equity',
  startups: 'alternatives',
  private: 'alternatives',
  preipo: 'alternatives',
  nps: 'equity',
  epf: 'debt',
  gold: 'gold',
  bonds: 'debt',
  fd: 'debt',
  cash: 'cash',
  'real-estate': 'real-estate',
}

/** Debt mutual funds count as debt */
export const DEBT_CATEGORIES = new Set(['Corporate bond', 'Short duration', 'Liquid'])

/** Typical yearly return by asset class, as [low, high] %, for making up cost and XIRR */
const RETURN: Record<AssetClass, [number, number]> = {
  equity: [-12, 26],
  mf: [4, 22],
  baskets: [2, 20],
  global: [6, 30],
  sif: [7, 13],
  cat3: [6, 18],
  pms: [-4, 24],
  startups: [-10, 35],
  private: [10, 18],
  preipo: [-15, 40],
  nps: [8, 12],
  epf: [8, 8.25],
  gold: [11, 16],
  bonds: [7.5, 9.5],
  fd: [6.8, 8],
  cash: [0, 0],
  'real-estate': [4, 9],
}

let seq = 0
function holding(
  rnd: () => number,
  client: Client,
  source: HoldingSource,
  assetClass: AssetClass,
  name: string,
  institution: string,
  value: number,
  extra: Partial<PortfolioHolding> = {},
): PortfolioHolding {
  const years = extra.since ? (TODAY.getTime() - new Date(extra.since).getTime()) / 3.156e10 : 0.6 + rnd() * 5
  // Funds on the shelf return close to their own 3-year record; everything else by asset class
  const shelf = extra.productId ? PRODUCTS.find((p) => p.id === extra.productId) : undefined
  const record = shelf?.returns.y3 ?? shelf?.returns.y1 ?? shelf?.returns.sinceLaunch
  const [lo, hi] = record !== undefined && record !== null ? [record - 3, record + 3] : RETURN[assetClass]
  const xirr = +(lo + rnd() * (hi - lo)).toFixed(1)
  const invested = assetClass === 'cash' ? value : roundTo(value / Math.pow(1 + xirr / 100, years), 100)
  const product = extra.productId ? PRODUCTS.find((p) => p.id === extra.productId) : undefined
  return {
    id: `h-${++seq}`,
    clientId: client.id,
    source,
    assetClass,
    // Debt funds count as debt, whether on our shelf or not
    bucket: product?.category === 'Gold FoF' ? 'gold' : (product && DEBT_CATEGORIES.has(product.category)) || (assetClass === 'mf' && !product && /liquid|bond|debt|duration|gilt|money market/i.test(name)) ? 'debt' : BUCKET_OF[assetClass],
    name,
    institution,
    invested,
    value,
    since: ymd(subMonths(TODAY, Math.round(years * 12))),
    xirr: assetClass === 'cash' ? undefined : xirr,
    ...extra,
  }
}

/** Split `total` into `n` rounded parts that add up exactly */
function split(rnd: () => number, total: number, n: number, step = 1000): number[] {
  const w = Array.from({ length: n }, () => 0.4 + rnd())
  const sum = w.reduce((s, x) => s + x, 0)
  const parts = w.map((x) => roundTo((total * x) / sum, step))
  parts[n - 1] = total - parts.slice(0, -1).reduce((s, x) => s + x, 0)
  return parts
}

/* ---------- Billions holdings ---------- */

const US_STOCKS = ['NVIDIA', 'Microsoft', 'Apple', 'Alphabet', 'Amazon', 'Vanguard S&P 500 ETF', 'Invesco QQQ ETF']
const BASKETS = ['Billions Quality Compounders basket', 'Billions Banking Leaders basket', 'Billions Manufacturing basket']
const STARTUPS = ['Infinyte Club Startup Fund I', 'Global startups: Series B SPV (Sydecar)']
const PRE_IPO = ['Pre-IPO: Northwind Logistics', 'Pre-IPO: Lumen Health', 'Pre-IPO: Corvus Payments']
const BONDS = ['Sahyadri Housing Finance 8.9% NCD 2028', 'Tejas Infra Finance 9.2% NCD 2029', 'Govt of India 7.1% 2034']
const byType = (t: string) => PRODUCTS.filter((p) => p.type === t)

function billionsHoldings(c: Client): PortfolioHolding[] {
  const rnd = seeded('pf-bil-' + c.id)
  const mfs = POSITIONS.filter((p) => p.clientId === c.id).map((p) => {
    const product = PRODUCTS.find((x) => x.id === p.productId)!
    return holding(rnd, c, 'billions', 'mf', product.name, product.house, p.value, { productId: p.productId, plan: 'regular', account: `Folio ${1000000 + Math.floor(rnd() * 8999999)}` })
  })
  const rest = c.aum - mfs.reduce((s, h) => s + h.value, 0)
  if (rest <= 0) return mfs

  // Which other Billions products this client holds, by size and eligibility
  const classes: AssetClass[] = []
  // Customers outside this RM's fixtures have no fund positions yet, so give them some here
  if (!mfs.length) classes.push('mf')
  if (c.aum >= 2e6 && rnd() < 0.6) classes.push('sif')
  if (c.aum >= 1e7) classes.push('pms')
  if (c.accredited) classes.push(rnd() < 0.7 ? 'private' : 'startups', 'cat3')
  if (c.accredited && rnd() < 0.4) classes.push('preipo')
  if (rnd() < 0.55) classes.push('global')
  if (rnd() < 0.45) classes.push('baskets')
  if (rnd() < 0.5) classes.push('gold')
  if (c.riskProfile !== 'aggressive' || rnd() < 0.3) classes.push(rnd() < 0.5 ? 'bonds' : 'fd')
  // Keep a few, so portfolios differ
  const kept = classes.filter(() => rnd() < 0.8)
  const chosen: AssetClass[] = kept.length ? kept : [c.riskProfile === 'conservative' ? 'bonds' : 'baskets']
  const amounts = split(rnd, rest, chosen.length)

  const out = [...mfs]
  chosen.forEach((cls, i) => {
    const amount = amounts[i]
    const parts = cls === 'global' || cls === 'mf' ? 3 : cls === 'pms' || cls === 'sif' ? 1 + Math.floor(rnd() * 2) : 1
    const sizes = split(rnd, amount, parts)
    const products = cls === 'mf' ? byType('mf') : cls === 'sif' ? byType('sif') : cls === 'pms' ? byType('pms') : cls === 'cat3' ? byType('cat3') : cls === 'private' ? byType('private') : []
    const shuffled = [...products].sort(() => rnd() - 0.5)
    sizes.forEach((v, j) => {
      const p = shuffled[j]
      if (p) out.push(holding(rnd, c, 'billions', cls, p.name, p.house, v, { productId: p.id, ...(cls === 'mf' ? { plan: 'regular' as const } : {}) }))
      else if (cls === 'global') out.push(holding(rnd, c, 'billions', cls, US_STOCKS[(j + Math.floor(rnd() * 7)) % US_STOCKS.length], 'Dhan (GIFT City)', v))
      else if (cls === 'baskets') out.push(holding(rnd, c, 'billions', cls, pick(rnd, BASKETS), 'Billions', v))
      else if (cls === 'startups') out.push(holding(rnd, c, 'billions', cls, pick(rnd, STARTUPS), 'Infinyte Club', v))
      else if (cls === 'preipo') out.push(holding(rnd, c, 'billions', cls, pick(rnd, PRE_IPO), 'Billions Private', v))
      else if (cls === 'gold') out.push(holding(rnd, c, 'billions', cls, 'Billions Gold Vault', 'Billions', v))
      else if (cls === 'bonds') out.push(holding(rnd, c, 'billions', cls, pick(rnd, BONDS), 'Billions Bonds', v, { ratePct: 7.1 + Math.round(rnd() * 20) / 10, maturity: ymd(addMonths(TODAY, 18 + Math.floor(rnd() * 60))) }))
      else if (cls === 'fd') out.push(holding(rnd, c, 'billions', cls, 'Northbridge Small Finance Bank FD', 'Northbridge SFB', v, { ratePct: 8.1, maturity: ymd(addMonths(TODAY, 4 + Math.floor(rnd() * 30))) }))
    })
  })
  return out
}

/* ---------- External assets ---------- */

const BANKS = ['HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra Bank', 'State Bank of India']
const BROKERS = ['CDSL · Zerodha', 'CDSL · Groww', 'NSDL · ICICI Direct', 'CDSL · HDFC Securities']
const STOCKS = ['HDFC Bank', 'Reliance Industries', 'Infosys', 'ICICI Bank', 'TCS', 'Bajaj Finance', 'Larsen & Toubro', 'ITC', 'Titan', 'Kotak Mahindra Bank', 'Axis Bank', 'Bharti Airtel', 'Asian Paints', 'Sun Pharma']
/** Other distributors clients bought regular plans through (fictional ARNs) */
const DISTRIBUTORS = [
  { name: 'HDFC Bank wealth desk', arn: 'ARN-0012' },
  { name: 'Prudent Advisors', arn: 'ARN-41245' },
  { name: 'NJ Wealth partner', arn: 'ARN-77801' },
  { name: 'Family CA (independent)', arn: 'ARN-158203' },
]
const OTHER_FUNDS = ['Aster Flexi Cap Fund', 'Aster Midcap Fund', 'Meru Large & Midcap Fund', 'Meru Liquid Fund', 'Coromandel Value Fund', 'Coromandel Index Fund – Nifty 50']
const PROPERTIES = ['Flat in Worli', 'Flat in Bandra', 'Villa in Alibaug', 'Office in BKC', 'Plot near Lonavala', 'Flat in Whitefield', 'Flat in Gurugram Sector 54']

/** How much each customer tracks on the app: everything, some of it, or nothing yet. */
export type TrackingLevel = 'all' | 'partial' | 'none'

const TRACKING: Record<string, TrackingLevel> = {
  'c-001': 'all',
  'c-007': 'all',
  // App users: some track everything, some nothing yet
  'c-031': 'none',
  'c-032': 'none',
  'c-033': 'partial',
  'c-034': 'all',
  'c-041': 'all',
  'c-042': 'none',
  'c-043': 'none',
  'c-044': 'partial',
  'c-051': 'none',
  'c-052': 'none',
  'c-047': 'none',
  'c-046': 'none',
}

/** Rough size of what app users hold elsewhere, ₹ */
const APP_WEALTH: Record<string, number> = {
  'c-033': 21000000,
  'c-034': 268000000,
  'c-041': 184000000,
  'c-044': 46000000,
  'o-108': 90000000,
  'o-110': 310000000,
  'o-113': 220000000,
}

/** How much the client tracks, counting accounts the RM linked with them from Client 360 */
export function trackingLevel(c: Client): TrackingLevel {
  const base = baseTrackingLevel(c)
  if (base === 'all' || c.stage === 'lead') return base
  return trackedLevel(c.id, base === 'partial') ?? base
}

function baseTrackingLevel(c: Client): TrackingLevel {
  if (c.stage === 'lead') return 'none'
  if (TRACKING[c.id]) return TRACKING[c.id]
  // App users who haven't invested only show external assets if they've linked some
  if (c.stage === 'app') return APP_WEALTH[c.id] ? 'all' : 'none'
  const r = seeded('pf-track-' + c.id)()
  return r < 0.62 ? 'all' : r < 0.84 ? 'partial' : 'none'
}

function externalHoldings(c: Client): { holdings: PortfolioHolding[]; accounts: LinkedAccount[] } {
  const level = baseTrackingLevel(c)
  if (level === 'none') return { holdings: [], accounts: [] }
  const rnd = seeded('pf-ext-' + c.id)
  const base = APP_WEALTH[c.id] ?? c.aum * (0.6 + rnd() * 2)
  const out: PortfolioHolding[] = []
  const accounts: LinkedAccount[] = []
  const linked = (source: 'aa' | 'mfc', institution: string, kind: LinkedAccount['kind']) => {
    // A few AA consents have lapsed, so their values are old
    const r = rnd()
    const forced = c.id === 'c-007' && source === 'aa' && kind === 'Bank account'
    const status: LinkedAccount['status'] = forced || (source === 'aa' && r < 0.12) ? 'expired' : r < 0.18 ? 'updating' : 'active'
    const linkedAt = subMonths(TODAY, 2 + Math.floor(rnd() * 20))
    accounts.push({
      id: `la-${c.id}-${accounts.length}`,
      clientId: c.id,
      source,
      institution,
      kind,
      account: kind === 'Mutual fund folios' ? 'All folios on your PAN' : `••${1000 + Math.floor(rnd() * 8999)}`,
      linkedAt: ymd(linkedAt),
      lastSyncAt: ymd(status === 'expired' ? addDays(TODAY, -34) : addDays(TODAY, -Math.floor(rnd() * 3))),
      consentUntil: source === 'aa' ? ymd(status === 'expired' ? addDays(TODAY, -34) : addMonths(linkedAt, 24)) : undefined,
      status,
    })
  }

  // MF Central: funds held directly or with other distributors
  const mfTotal = base * (0.15 + rnd() * 0.2)
  const fundCount = 1 + Math.floor(rnd() * 4)
  const funds = split(rnd, roundTo(mfTotal, 1000), fundCount)
  const billionsMfs = POSITIONS.filter((p) => p.clientId === c.id)
  const otherFunds = [...OTHER_FUNDS].sort(() => rnd() - 0.5)
  funds.forEach((v, i) => {
    // Some clients hold the same fund outside Billions too, often in the direct plan
    const same = i === 0 && billionsMfs.length && rnd() < 0.4 ? PRODUCTS.find((p) => p.id === billionsMfs[0].productId) : undefined
    const name = same ? same.name : otherFunds[i]
    const plan = rnd() < 0.55 ? 'direct' : 'regular'
    const dist = DISTRIBUTORS[Math.floor(rnd() * DISTRIBUTORS.length)]
    out.push(holding(rnd, c, 'mfc', 'mf', name, same?.house ?? name.split(' ')[0] + ' Mutual Fund', v, { plan, distributor: plan === 'regular' ? dist : undefined, productId: same?.id, account: `Folio ${2000000 + Math.floor(rnd() * 7999999)}` }))
  })
  linked('mfc', 'CAMS and KFintech', 'Mutual fund folios')
  if (level === 'partial') {
    // Partial trackers only linked MF Central, and some added a property by hand
    if (rnd() < 0.6) out.push(holding(rnd, c, 'manual', 'real-estate', pick(rnd, PROPERTIES), 'Added by the client', roundTo(base * (0.4 + rnd() * 0.5), 100000)))
    return { holdings: out, accounts }
  }

  // Account Aggregator: banks, deposits, demat and NPS
  const bankCount = 1 + Math.floor(rnd() * 2)
  const banks = [...BANKS].sort(() => rnd() - 0.5).slice(0, bankCount)
  banks.forEach((b, i) => {
    // About a third of clients leave a lot idle in savings
    const idle = i === 0 && rnd() < 0.35
    out.push(holding(rnd, c, 'aa', 'cash', `${b} savings account`, b, roundTo(idle ? base * (0.08 + rnd() * 0.06) : base * (0.01 + rnd() * 0.02), 1000), { ratePct: 3, account: `••${1000 + Math.floor(rnd() * 8999)}` }))
    linked('aa', b, 'Bank account')
  })
  const fdCount = Math.floor(rnd() * 3)
  for (let i = 0; i < fdCount; i++) {
    // Some FDs mature within the month: money to redeploy
    const soon = i === 0 && rnd() < 0.5
    out.push(holding(rnd, c, 'aa', 'fd', `${banks[0]} fixed deposit`, banks[0], roundTo(base * (0.04 + rnd() * 0.08), 10000), { ratePct: 6.6 + Math.round(rnd() * 8) / 10, maturity: ymd(soon ? addDays(TODAY, 5 + Math.floor(rnd() * 25)) : addMonths(TODAY, 3 + Math.floor(rnd() * 20))), since: ymd(subYears(TODAY, 1 + Math.floor(rnd() * 2))) }))
  }
  const broker = pick(rnd, BROKERS)
  const stockTotal = base * (0.2 + rnd() * 0.25)
  const stockCount = 3 + Math.floor(rnd() * 6)
  const concentrated = rnd() < 0.3
  const stockValues = split(rnd, roundTo(stockTotal, 1000), stockCount)
  if (concentrated) stockValues[0] += roundTo(stockTotal * 0.6, 1000)
  const names = [...STOCKS].sort(() => rnd() - 0.5)
  stockValues.forEach((v, i) => out.push(holding(rnd, c, 'aa', 'equity', names[i], broker.split(' · ')[1], v, { account: broker })))
  if (rnd() < 0.3) out.push(holding(rnd, c, 'aa', 'gold', 'Sovereign Gold Bond 2.5% (demat)', broker.split(' · ')[1], roundTo(base * 0.03, 1000)))
  linked('aa', broker, 'Demat account')
  if (rnd() < 0.45) {
    out.push(holding(rnd, c, 'aa', 'nps', 'NPS Tier 1', 'Protean CRA', roundTo(base * (0.02 + rnd() * 0.04), 1000)))
    linked('aa', 'Protean CRA', 'NPS')
  }

  // Added by hand
  if (rnd() < 0.7) out.push(holding(rnd, c, 'manual', 'real-estate', pick(rnd, PROPERTIES), 'Added by the client', roundTo(base * (0.5 + rnd() * 0.8), 100000)))
  if (rnd() < 0.5) out.push(holding(rnd, c, 'manual', 'gold', `Gold jewellery, ${200 + Math.floor(rnd() * 800)} g 22K`, 'Added by the client', roundTo(base * (0.02 + rnd() * 0.03), 1000)))
  if (rnd() < 0.4) out.push(holding(rnd, c, 'manual', 'epf', rnd() < 0.5 ? 'EPF balance' : 'PPF account', 'Added by the client', roundTo(base * (0.02 + rnd() * 0.03), 1000)))
  if (rnd() < 0.2) out.push(holding(rnd, c, 'manual', 'preipo', 'Unlisted shares: employer ESOPs', 'Added by the client', roundTo(base * (0.05 + rnd() * 0.1), 10000)))
  return { holdings: out, accounts }
}

/* ---------- Everything together ---------- */

const built = [...CLIENTS, ...ORG_CUSTOMERS].map((c) => ({ c, bil: c.stage === 'client' ? billionsHoldings(c) : [], ext: externalHoldings(c) }))

/** Parked cash some clients keep outside savings: arbitrage funds (MF Central) and liquid ETFs (demat) */
const PARKED = [
  { name: 'Aster Arbitrage Fund', institution: 'Aster Mutual Fund', source: 'mfc' as const, xirr: 6.9 },
  { name: 'Coromandel Arbitrage Fund', institution: 'Coromandel Mutual Fund', source: 'mfc' as const, xirr: 7.1 },
  { name: 'Aster Nifty 1D Rate Liquid ETF', institution: 'Zerodha', source: 'aa' as const, xirr: 6.2 },
]
function parkedCash(c: Client): PortfolioHolding[] {
  if (baseTrackingLevel(c) !== 'all') return []
  const rnd = seeded('pf-parked-' + c.id)
  // The Shah company treasury stays in debt and arbitrage
  if (rnd() > 0.4 && c.id !== 'c-060') return []
  const p = c.id === 'c-060' ? PARKED[1] : pick(rnd, PARKED)
  const base = APP_WEALTH[c.id] ?? c.aum
  return [holding(rnd, c, p.source, 'mf', p.name, p.institution, roundTo(base * (0.02 + rnd() * 0.04), 10000), { plan: 'direct', bucket: 'debt', xirr: p.xirr, account: p.source === 'mfc' ? `Folio ${3000000 + Math.floor(rnd() * 6999999)}` : 'CDSL · Zerodha' })]
}

export const HOLDINGS: PortfolioHolding[] = [...built.flatMap((b) => [...b.bil, ...b.ext.holdings]), ...[...CLIENTS, ...ORG_CUSTOMERS].flatMap(parkedCash)]
export const LINKED_ACCOUNTS: LinkedAccount[] = built.flatMap((b) => b.ext.accounts)

/** Month-end values for the last 12 months, ending with today's values. */
export function aumHistory(c: Client): AumPoint[] {
  const rnd = seeded('pf-hist-' + c.id)
  const bilNow = c.aum
  const extNow = HOLDINGS.filter((h) => h.clientId === c.id && h.source !== 'billions').reduce((s, h) => s + h.value, 0)
  const pts: AumPoint[] = []
  let bil = bilNow
  let ext = extNow
  for (let i = 0; i < 12; i++) {
    pts.unshift({ month: format(subMonths(TODAY, i), 'yyyy-MM'), billions: Math.max(0, Math.round(bil)), external: Math.max(0, Math.round(ext)) })
    // Walk backwards: markets moved and money came in over the year
    bil = bil / (1 + (rnd() * 0.05 - 0.012)) - (rnd() < 0.25 ? c.aum * 0.03 : 0)
    ext = ext / (1 + (rnd() * 0.04 - 0.01))
  }
  return pts
}
