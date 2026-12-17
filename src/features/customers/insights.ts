/**
 * What the RM should know about each customer, worked out from their holdings,
 * app activity and SIPs: net worth, products held and missing, flags to act on,
 * and portfolio analysis (lagging funds, overlap, concentration, tax).
 */
import { differenceInCalendarDays, differenceInMonths, parseISO } from 'date-fns'
import { accountsOf, activityOf, callRequestsOf, holdingsOf, incompleteFlowsOf, proposalsOf } from '@/api/customers'
import { cashOf } from '@/api/cash'
import { lastContactOf } from '@/api/meetingLogs'
import { pendingProposalOf, pendingRebalancesOf, portfolioForRebalance } from '@/api/rebalanceStatus'
import { NO_CONTACT_DAYS } from '@/features/calendar/outreach'
import { formatCompactINR } from '@/lib/format'
import { aumHistory, trackingLevel, type TrackingLevel } from '@/mocks/portfolio'
import { PRODUCTS } from '@/mocks/products'
import { SIPS } from '@/mocks/sips'
import type { CashPosition } from '@/types/cash'
import type { Client } from '@/types/client'
import type { AppActivity } from '@/types/engagement'
import type { AssetBucket, PortfolioHolding } from '@/types/portfolio'

/* ---------- Billions products ---------- */

/** Everything Billions offers that an RM can nudge a customer towards */
export type ProductFamily = 'mf' | 'model' | 'sif' | 'baskets' | 'global' | 'pms' | 'cat3' | 'private' | 'startups' | 'preipo' | 'gold' | 'bonds' | 'fd'

export const FAMILY: Record<ProductFamily, { label: string; short: string; how: string }> = {
  mf: { label: 'Mutual funds', short: 'MF', how: 'Bought in the app' },
  model: { label: 'Model portfolio', short: 'Model', how: 'Allocate, tailored by you' },
  sif: { label: 'SIFs', short: 'SIF', how: 'Bought in the app, ₹10 L minimum' },
  baskets: { label: 'Stock baskets', short: 'Baskets', how: 'Bought in the app' },
  global: { label: 'US stocks & ETFs', short: 'US', how: 'Through Dhan in GIFT City, under LRS' },
  pms: { label: 'PMS', short: 'PMS', how: 'Through you, ₹50 L minimum' },
  cat3: { label: 'Cat III AIFs', short: 'Cat III', how: 'Accredited investors, ₹1 Cr minimum' },
  private: { label: 'Private funds', short: 'Private', how: 'Cat II AIFs, accredited investors' },
  startups: { label: 'Startups', short: 'Startups', how: 'Cat I AIF and global SPVs' },
  preipo: { label: 'Pre-IPO', short: 'Pre-IPO', how: 'Express interest at a price range' },
  gold: { label: 'Gold', short: 'Gold', how: 'Gold Vault and gold ETFs' },
  bonds: { label: 'Bonds', short: 'Bonds', how: 'Listed bonds and NCDs' },
  fd: { label: 'Fixed deposits', short: 'FD', how: 'Small finance bank FDs' },
}

export const FAMILY_ORDER = Object.keys(FAMILY) as ProductFamily[]

/** Where in Research or Billions Products the RM can find each family */
export const FAMILY_LINK: Partial<Record<ProductFamily, string>> = {
  mf: '/research/products/mf',
  model: '/billions-products/mf-portfolio',
  sif: '/research/products/sif',
  pms: '/research/products/pms',
  cat3: '/research/products/cat-iii',
  private: '/research/products/private-funds',
  global: '/billions-products/us-strategies',
}

/** Can this customer buy it, and if not, why not */
export function eligibility(c: Client, f: ProductFamily, netWorth: number): { ok: boolean; why?: string } {
  if (c.stage === 'lead') return { ok: false, why: 'Not on the app yet' }
  if (c.kyc === 'pending') return { ok: false, why: 'KYC not complete' }
  switch (f) {
    case 'model':
      return { ok: true, why: 'Can be tailored' }
    case 'sif':
      return netWorth >= 5e6 ? { ok: true } : { ok: false, why: '₹10 L minimum is too large a share' }
    case 'pms':
      if (netWorth < 2e7) return { ok: false, why: '₹50 L minimum is too large a share' }
      if (c.riskProfile === 'conservative') return { ok: false, why: 'Too risky for a conservative profile' }
      return { ok: true }
    case 'cat3':
    case 'private':
    case 'startups':
      return c.accredited ? { ok: true } : { ok: false, why: 'Needs accreditation' }
    case 'preipo':
      return netWorth >= 1e7 && c.riskProfile !== 'conservative' ? { ok: true } : { ok: false, why: 'Only for larger, higher-risk portfolios' }
    default:
      return { ok: true }
  }
}

const FAMILY_OF_CLASS: Partial<Record<PortfolioHolding['assetClass'], ProductFamily>> = {
  mf: 'mf',
  sif: 'sif',
  baskets: 'baskets',
  global: 'global',
  pms: 'pms',
  cat3: 'cat3',
  private: 'private',
  startups: 'startups',
  preipo: 'preipo',
  gold: 'gold',
  bonds: 'bonds',
  fd: 'fd',
}

/** Value held through Billions in each product family */
export function familiesHeld(c: Client, holdings = holdingsOf(c.id)): Map<ProductFamily, number> {
  const out = new Map<ProductFamily, number>()
  for (const h of holdings) {
    if (h.source !== 'billions') continue
    const f = FAMILY_OF_CLASS[h.assetClass]
    if (f) out.set(f, (out.get(f) ?? 0) + h.value)
  }
  if (proposalsOf(c.id).some((p) => p.status === 'accepted') || portfolioForRebalance(c.id)) out.set('model', out.get('mf') ?? 0)
  return out
}

/* ---------- Summary per customer ---------- */

export type FlagId =
  | 'call-request'
  | 'stuck'
  | 'regular-funds'
  | 'new'
  | 'overdue'
  | 'not-tracking'
  | 'consent'
  | 'failed-sip'
  | 'idle-cash'
  | 'fd-maturing'
  | 'concentrated'
  | 'kyc'
  | 'redeem'
  | 'interest'
  | 'lagging'
  | 'rebalance-pending'
  | 'proposal-pending'

export const FLAG_LABEL: Record<FlagId, string> = {
  'call-request': 'Booked a call in the app',
  stuck: 'Stuck in the app',
  'regular-funds': 'Regular funds elsewhere',
  new: 'New to you',
  overdue: 'Overdue for a call',
  'not-tracking': 'Not tracking assets',
  consent: 'AA consent expired',
  'failed-sip': 'SIP debit failed',
  'idle-cash': 'Idle cash',
  'fd-maturing': 'FD maturing',
  concentrated: 'Concentrated',
  kyc: 'KYC to fix',
  redeem: 'Looked at redeeming',
  interest: 'Showing interest',
  lagging: 'Lagging funds',
  'rebalance-pending': 'Rebalance not done',
  'proposal-pending': 'Proposal not acted on',
}

export const FLAG_TONE: Record<FlagId, 'risk' | 'warn' | 'good' | 'info'> = {
  'call-request': 'good',
  stuck: 'warn',
  'regular-funds': 'good',
  new: 'info',
  overdue: 'warn',
  'not-tracking': 'info',
  consent: 'warn',
  'failed-sip': 'risk',
  'idle-cash': 'good',
  'fd-maturing': 'good',
  concentrated: 'warn',
  kyc: 'warn',
  redeem: 'risk',
  interest: 'good',
  lagging: 'warn',
  'rebalance-pending': 'warn',
  'proposal-pending': 'info',
}

export interface CustomerSummary {
  client: Client
  billions: number
  external: number
  netWorth: number
  /** Billions as a share of everything tracked, 0–1 */
  share: number
  /** Billions AUM change over the last month, % */
  change1m: number | null
  /** Value-weighted return on Billions holdings, % a year */
  xirr: number | null
  families: Map<ProductFamily, number>
  tracking: TrackingLevel
  flags: FlagId[]
  lastContact: Date | null
  daysSinceContact: number | null
  /** Last thing they did in the app */
  lastActive?: AppActivity
  /** Savings balances left after Cash Reserve goals, ₹ */
  idleCash: number
  /** Bank balances kept for Cash Reserve goals, ₹ */
  reservedInBank: number
  maturingSoon: number
  /** Cash Available: banks, wallets and liquid products, and what Cash Reserve goals keep of it */
  cash: CashPosition
}

const IDLE_CASH_MIN = 1000000
/** One stock above this share of financial assets is flagged */
export const CONCENTRATED = 0.1

export function summarize(c: Client, now: Date): CustomerSummary {
  const holdings = holdingsOf(c.id)
  const billions = c.aum
  const external = holdings.filter((h) => h.source !== 'billions').reduce((s, h) => s + h.value, 0)
  const netWorth = billions + external
  const hist = c.stage === 'client' ? aumHistory(c) : []
  const prev = hist.length > 1 ? hist[hist.length - 2].billions : 0
  const bil = holdings.filter((h) => h.source === 'billions' && h.xirr !== undefined)
  const bilValue = bil.reduce((s, h) => s + h.value, 0)
  const activity = activityOf(c.id)
  const tracking = trackingLevel(c)
  const last = lastContactOf(c)
  const days = last ? differenceInCalendarDays(now, last) : null
  const cash = cashOf(c)
  // Money in a Cash Reserve is meant to sit there, so it isn't idle
  const reservedInBank = cash.lines.filter((l) => l.kind === 'bank').reduce((s, l) => s + l.reserved, 0)
  const idleCash = cash.byKind.bank - reservedInBank
  const maturingSoon = holdings
    .filter((h) => h.maturity && h.source !== 'manual')
    .filter((h) => {
      const d = differenceInCalendarDays(parseISO(h.maturity!), now)
      return d >= 0 && d <= 30
    })
    .reduce((s, h) => s + h.value, 0)

  const flags: FlagId[] = []
  if (callRequestsOf(c.id).length) flags.push('call-request')
  // Sent to their app and waiting on them
  if (pendingRebalancesOf(c.id, now).length) flags.push('rebalance-pending')
  if (pendingProposalOf(c.id, now)) flags.push('proposal-pending')
  if (incompleteFlowsOf(c.id).length) flags.push('stuck')
  if (regularElsewhere(holdings).length) flags.push('regular-funds')
  if (c.stage !== 'lead' && !last && differenceInCalendarDays(now, parseISO(c.assignedAt)) <= 30) flags.push('new')
  if (c.stage === 'client' && days !== null && days > NO_CONTACT_DAYS[c.segment]) flags.push('overdue')
  if (activity.some((a) => a.signal === 'risk' && a.kind === 'redeem-started')) flags.push('redeem')
  if (SIPS.some((s) => s.clientId === c.id && s.failedInRow > 0 && s.status === 'active')) flags.push('failed-sip')
  if (activity.some((a) => a.signal === 'interest' && differenceInCalendarDays(now, parseISO(a.at)) <= 14)) flags.push('interest')
  if (idleCash >= IDLE_CASH_MIN && idleCash > netWorth * 0.05) flags.push('idle-cash')
  if (maturingSoon > 0) flags.push('fd-maturing')
  if (c.stage !== 'lead' && tracking === 'none') flags.push('not-tracking')
  if (accountsOf(c.id).some((a) => a.status === 'expired')) flags.push('consent')
  const top = concentration(holdings).top
  if (top && top.share > CONCENTRATED) flags.push('concentrated')
  if (c.kyc !== 'verified' && c.stage !== 'lead') flags.push('kyc')
  if (lagging(holdings).length) flags.push('lagging')

  return {
    client: c,
    billions,
    external,
    netWorth,
    share: netWorth ? billions / netWorth : 0,
    change1m: prev ? ((billions - prev) / prev) * 100 : null,
    xirr: bilValue ? bil.reduce((s, h) => s + h.xirr! * h.value, 0) / bilValue : null,
    families: familiesHeld(c, holdings),
    tracking,
    flags,
    lastContact: last,
    daysSinceContact: days,
    lastActive: activity[0],
    idleCash,
    reservedInBank,
    maturingSoon,
    cash,
  }
}

/* ---------- Analysis ---------- */

/** Funds trailing their benchmark by 3 points or more over a year, or on the house view's negative list */
export function lagging(holdings: PortfolioHolding[]) {
  return holdings
    .filter((h) => h.assetClass === 'mf' && h.productId)
    .map((h) => ({ h, p: PRODUCTS.find((p) => p.id === h.productId)! }))
    .filter(({ p }) => p && (p.houseView === 'negative' || (p.returns.y1 ?? 0) < p.benchmarkReturns.y1 - 3))
    .map(({ h, p }) => ({ holding: h, product: p, gap: (p.returns.y1 ?? 0) - p.benchmarkReturns.y1 }))
}

/** How much two equity funds own the same stocks: the sum of the smaller weight of each common stock, % */
export function overlaps(holdings: PortfolioHolding[]) {
  const funds = holdings
    .filter((h) => h.productId && (h.assetClass === 'mf' || h.assetClass === 'sif'))
    .map((h) => PRODUCTS.find((p) => p.id === h.productId)!)
    .filter((p, i, all) => p && p.holdings.length && all.findIndex((x) => x.id === p.id) === i)
  const out: { a: (typeof funds)[number]; b: (typeof funds)[number]; pct: number; common: string[] }[] = []
  for (let i = 0; i < funds.length; i++)
    for (let j = i + 1; j < funds.length; j++) {
      const common = funds[i].holdings.filter((x) => funds[j].holdings.some((y) => y.name === x.name))
      const pct = common.reduce((s, x) => s + Math.min(x.weight, funds[j].holdings.find((y) => y.name === x.name)!.weight), 0)
      if (pct >= 8) out.push({ a: funds[i], b: funds[j], pct, common: common.map((x) => x.name) })
    }
  return out.sort((a, b) => b.pct - a.pct)
}

/** Single securities (not funds, which are already spread out) */
const SINGLE = new Set<PortfolioHolding['assetClass']>(['equity', 'global', 'preipo'])

/** Largest single security by share of financial assets (property and cash left out) */
export function concentration(holdings: PortfolioHolding[]) {
  const fin = holdings.filter((h) => h.assetClass !== 'real-estate' && h.assetClass !== 'cash')
  const total = fin.reduce((s, h) => s + h.value, 0)
  // Group the same stock held in more than one place
  const byName = new Map<string, number>()
  for (const h of fin) if (SINGLE.has(h.assetClass)) byName.set(h.name, (byName.get(h.name) ?? 0) + h.value)
  const sorted = [...byName.entries()].sort((a, b) => b[1] - a[1])
  const top = sorted[0] && total ? { name: sorted[0][0], value: sorted[0][1], share: sorted[0][1] / total } : undefined
  const stocks = fin.filter((h) => h.assetClass === 'equity')
  const stockTotal = stocks.reduce((s, h) => s + h.value, 0)
  const topStock = stocks.sort((a, b) => b.value - a.value)[0]
  return { top, total, topStock: topStock && stockTotal ? { name: topStock.name, share: topStock.value / stockTotal } : undefined }
}

/** Unrealised gains split into short and long term, with losses that could be booked against gains */
export function taxView(holdings: PortfolioHolding[], now: Date) {
  let stcg = 0
  let ltcg = 0
  const harvest: PortfolioHolding[] = []
  for (const h of holdings) {
    if (h.assetClass === 'cash' || h.assetClass === 'real-estate' || h.assetClass === 'epf' || h.assetClass === 'nps' || h.source === 'manual') continue
    const gain = h.value - h.invested
    const months = differenceInMonths(now, parseISO(h.since))
    const equityLike = ['equity', 'mf', 'baskets', 'pms'].includes(h.assetClass) && h.bucket === 'equity'
    const long = months >= (equityLike ? 12 : 24)
    if (gain < -10000) harvest.push(h)
    if (long) ltcg += gain
    else stcg += gain
  }
  return { stcg, ltcg, harvest: harvest.sort((a, b) => a.value - a.invested - (b.value - b.invested)) }
}

/** Allocation by bucket, as amounts */
export function byBucket(holdings: PortfolioHolding[]) {
  const out = new Map<AssetBucket, number>()
  for (const h of holdings) out.set(h.bucket, (out.get(h.bucket) ?? 0) + h.value)
  return out
}

/* ---------- Nudges: what to suggest next ---------- */

export interface Nudge {
  family: ProductFamily
  title: string
  why: string
}

export function nudgesFor(s: CustomerSummary, holdings: PortfolioHolding[]): Nudge[] {
  const c = s.client
  const out: Nudge[] = []
  const can = (f: ProductFamily) => !s.families.has(f) && eligibility(c, f, s.netWorth).ok
  const externalMf = holdings.filter((h) => h.source === 'mfc').reduce((sum, h) => sum + h.value, 0)
  const proposalOpen = proposalsOf(c.id).some((p) => ['sent', 'viewed', 'accepted'].includes(p.status))
  if (can('model') && !proposalOpen && (externalMf > 0 || c.stage === 'app'))
    out.push({ family: 'model', title: 'Tailored model portfolio', why: externalMf ? `${formatCompactINR(externalMf)} sits in funds outside Billions. Bring it into one plan for their ${c.riskProfile} profile.` : `A ready plan for their ${c.riskProfile} profile is the easiest first investment.` })
  if (s.idleCash >= IDLE_CASH_MIN && (can('bonds') || can('fd')))
    out.push({ family: can('bonds') ? 'bonds' : 'fd', title: can('bonds') ? 'Bonds for idle cash' : 'FD for idle cash', why: `${formatCompactINR(s.idleCash)} is in savings accounts earning about 3%${s.reservedInBank ? `, on top of the ${formatCompactINR(s.reservedInBank)} kept as a Cash Reserve` : ''}.` })
  if (s.maturingSoon > 0)
    out.push({ family: 'bonds', title: 'Reinvest a maturing FD', why: `${formatCompactINR(s.maturingSoon)} matures in the next 30 days.` })
  if (can('private')) out.push({ family: 'private', title: 'Private funds', why: 'Accredited and holds no private markets yet. Two Cat II funds are open now.' })
  if (can('pms')) out.push({ family: 'pms', title: 'PMS', why: `${c.riskProfile === 'aggressive' ? 'An' : 'A'} ${c.riskProfile} investor with ${formatCompactINR(s.netWorth)} tracked; a concentrated PMS can sit beside their funds.` })
  if (can('sif')) out.push({ family: 'sif', title: 'SIFs', why: 'Long-short SIFs soften falls without leaving equity.' })
  if (can('global')) out.push({ family: 'global', title: 'US stocks', why: 'Nothing outside India yet; LRS allows up to $2.5 lakh a year.' })
  if (can('gold') && (byBucket(holdings).get('gold') ?? 0) < s.netWorth * 0.03) out.push({ family: 'gold', title: 'Gold', why: 'Less than 3% in gold.' })
  if (can('cat3')) out.push({ family: 'cat3', title: 'Cat III AIFs', why: 'Accredited, with room for a long-short or absolute-return fund.' })
  // One nudge per family, most useful first
  return out.filter((n, i) => out.findIndex((x) => x.family === n.family) === i).slice(0, 4)
}

/* ---------- Market cap and sector split of equity ---------- */

/** Sectors of the stocks people hold directly (from Account Aggregator) */
const STOCK_SECTOR: Record<string, string> = {
  'HDFC Bank': 'Financials',
  'ICICI Bank': 'Financials',
  'Kotak Mahindra Bank': 'Financials',
  'Axis Bank': 'Financials',
  'Bajaj Finance': 'Financials',
  'Reliance Industries': 'Energy',
  Infosys: 'IT',
  TCS: 'IT',
  'Larsen & Toubro': 'Industrials',
  ITC: 'Consumer staples',
  Titan: 'Consumer discretionary',
  'Asian Paints': 'Materials',
  'Bharti Airtel': 'Telecom',
  'Sun Pharma': 'Healthcare',
}

/** A typical diversified Indian equity fund's sector mix, for funds we can't look through */
const TYPICAL_SECTORS: [string, number][] = [
  ['Financials', 0.31],
  ['IT', 0.12],
  ['Consumer discretionary', 0.1],
  ['Industrials', 0.1],
  ['Energy', 0.08],
  ['Healthcare', 0.07],
  ['Consumer staples', 0.07],
  ['Materials', 0.07],
  ['Telecom', 0.04],
  ['Utilities', 0.04],
]

const BASKET_SECTOR: Record<string, string> = {
  'Billions Banking Leaders basket': 'Financials',
  'Billions Manufacturing basket': 'Industrials',
}

export type CapBucket = 'large' | 'mid' | 'small' | 'us'
export const CAP_LABEL: Record<CapBucket, string> = { large: 'Large cap', mid: 'Mid cap', small: 'Small cap', us: 'US stocks' }

/**
 * How the equity part of a portfolio splits by company size and sector. Funds
 * are looked through to their stocks; direct stocks count as they are.
 */
export function equitySplit(holdings: PortfolioHolding[]) {
  const caps = new Map<CapBucket, number>()
  const sectors = new Map<string, number>()
  const addCap = (k: CapBucket, v: number) => v > 0 && caps.set(k, (caps.get(k) ?? 0) + v)
  const addSector = (k: string, v: number) => v > 0 && sectors.set(k, (sectors.get(k) ?? 0) + v)
  for (const h of holdings) {
    const p = h.productId ? PRODUCTS.find((x) => x.id === h.productId) : undefined
    if (p) {
      const f = p.fundamentals
      const eq = (f.largeCapPct ?? 0) + (f.midCapPct ?? 0) + (f.smallCapPct ?? 0)
      if (!eq) continue
      // Hedged funds only count their net equity
      const equityValue = h.value * Math.min(1, (f.netEquityPct ?? 100) / 100)
      addCap('large', (equityValue * (f.largeCapPct ?? 0)) / eq)
      addCap('mid', (equityValue * (f.midCapPct ?? 0)) / eq)
      addCap('small', (equityValue * (f.smallCapPct ?? 0)) / eq)
      const total = p.holdings.reduce((s, x) => s + x.weight, 0)
      for (const x of p.holdings) addSector(x.sector, (equityValue * x.weight) / (total || 1))
    } else if (h.assetClass === 'mf' && !/liquid|arbitrage/i.test(h.name)) {
      // Funds outside the shelf: estimate from the category in the name
      const n = h.name.toLowerCase()
      const [l, m, sm] = n.includes('index') ? [100, 0, 0] : n.includes('midcap') && !n.includes('large') ? [10, 70, 20] : n.includes('large & midcap') ? [50, 40, 10] : n.includes('small') ? [5, 15, 80] : n.includes('value') ? [70, 20, 10] : [65, 20, 15]
      addCap('large', (h.value * l) / 100)
      addCap('mid', (h.value * m) / 100)
      addCap('small', (h.value * sm) / 100)
      for (const [sector, w] of TYPICAL_SECTORS) addSector(sector, h.value * w)
    } else if (h.assetClass === 'equity') {
      addCap('large', h.value)
      addSector(STOCK_SECTOR[h.name] ?? 'Other', h.value)
    } else if (h.assetClass === 'baskets') {
      addCap('large', h.value * 0.8)
      addCap('mid', h.value * 0.2)
      addSector(BASKET_SECTOR[h.name] ?? 'Diversified', h.value)
    }
  }
  const total = [...caps.values()].reduce((s, v) => s + v, 0)
  const sectorList = [...sectors.entries()].sort((a, b) => b[1] - a[1])
  return { caps, total, sectors: sectorList }
}

/** Regular-plan mutual funds bought through another distributor: candidates to move to Billions' ARN */
export const regularElsewhere = (holdings: PortfolioHolding[]) => holdings.filter((h) => h.assetClass === 'mf' && h.source !== 'billions' && h.plan === 'regular' && h.distributor)
