/**
 * US Strategies: Billions' own baskets of US stocks and ETFs, bought for
 * clients under the Liberalised Remittance Scheme (LRS). Like a smallcase,
 * each basket is a list of securities with target weights; the Investment
 * Committee approves every rebalance, which then applies to every invested
 * client's holdings without asking the client.
 */

export type UsSecurityType = 'stock' | 'etf'

export type UsCategory =
  | 'Technology'
  | 'Healthcare'
  | 'Financials'
  | 'Consumer'
  | 'Energy'
  | 'Broad market ETF'
  | 'Sector ETF'
  | 'Bond ETF'
  | 'Gold ETF'
  | 'Commodity ETF'
  | 'International'

export interface UsConstituent {
  ticker: string
  name: string
  type: UsSecurityType
  category: UsCategory
  /** Target weight, %; a basket's weights add up to 100 */
  weight: number
}

export type UsBenchmarkId = 'sp500' | 'ndx'

export const US_BENCHMARK_LABEL: Record<UsBenchmarkId, string> = {
  sp500: 'S&P 500',
  ndx: 'Nasdaq 100',
}

export interface UsBasket {
  id: string
  /** Short code, e.g. USCG */
  code: string
  name: string
  /** One line: what the basket is for */
  theme: string
  description: string
  /** 1 (lowest) to 6, same scale as the MF model portfolios */
  riskLevel: number
  riskLabel: string
  benchmark: UsBenchmarkId
  /** Smallest first investment, US$ */
  minUsd: number
  /** yyyy-MM-dd */
  launchedOn: string
  /** yyyy-MM-dd */
  lastRebalancedOn: string
  reviewEvery: 'Quarterly' | 'Half-yearly'
  manager: string
  constituents: UsConstituent[]
}

/** One weekly close: basket NAV per unit in US$ (100 at launch), or a benchmark index level */
export interface UsNavPoint {
  /** yyyy-MM-dd, a Friday */
  date: string
  nav: number
}

/** Rupees per US dollar on a date */
export interface UsFxPoint {
  date: string
  rate: number
}

/** A client's holding in one basket, through Billions */
export interface UsInvestment {
  clientId: string
  basketId: string
  /** Money put in, US$ */
  investedUsd: number
  /** yyyy-MM-dd of the first investment */
  since: string
  /** Part of investedUsd sent abroad this financial year (counts against LRS) */
  thisFyUsd: number
}

/** Return in US$ and in rupees (which adds the rupee's fall against the dollar) */
export interface UsDualReturn {
  usd: number
  inr: number
}

export interface UsBasketStats {
  /** % for 1M, 6M and 1Y; 3Y and since launch are yearly (CAGR) when over a year. null when too young */
  m1: UsDualReturn | null
  m6: UsDualReturn | null
  y1: UsDualReturn | null
  y3: UsDualReturn | null
  sinceLaunch: UsDualReturn
  /** Since launch is yearly (CAGR) when the basket is over a year old */
  sinceLaunchAnnualised: boolean
  /** Annualised from the last 52 weekly returns, % */
  volatility: number
  /** Worst fall from a peak since launch, % (negative) */
  maxDrawdown: number
}

/* ---------- Rebalances ---------- */

export type UsRebalanceStatus = 'suggested' | 'approved' | 'executing' | 'done' | 'rejected'

export const US_REBALANCE_STATUS_LABEL: Record<UsRebalanceStatus, string> = {
  suggested: 'Suggested',
  approved: 'Approved by IC',
  executing: 'Executing',
  done: 'Done',
  rejected: 'Rejected by IC',
}

export type UsChangeAction = 'add' | 'remove' | 'reweight'

export const US_CHANGE_LABEL: Record<UsChangeAction, string> = {
  add: 'Added',
  remove: 'Removed',
  reweight: 'Weight changed',
}

export interface UsRebalanceChange {
  ticker: string
  name: string
  type: UsSecurityType
  category: UsCategory
  /** Weight before and after, %; 0 when added or removed */
  from: number
  to: number
  reason: string
}

export interface UsTrade {
  ticker: string
  /** Units (fractional shares allowed) */
  units: number
  usd: number
}

/** What a rebalance did in one client's account */
export interface UsExecution {
  clientId: string
  sold: UsTrade[]
  bought: UsTrade[]
  status: 'pending' | 'done'
  /** ISO, when done */
  at?: string
}

export interface UsRebalanceEvent {
  id: string
  ref: string
  basketId: string
  title: string
  /** The whole case, one paragraph */
  summary: string
  changes: UsRebalanceChange[]
  /** Who suggested it to the IC */
  suggestedBy: string
  /** yyyy-MM-dd */
  createdAt: string
  status: UsRebalanceStatus
  /** IC decision: ISO */
  decidedAt?: string
  decidedBy?: string
  icNote?: string
  /** Done: ISO, when every client's trades settled */
  completedAt?: string
  /** For RMs: what to tell clients */
  talkingPoints: string[]
  /** Executing and done events: per client */
  executions?: UsExecution[]
}

/** LRS: each resident individual can send up to US$ 250,000 abroad per financial year */
export const LRS_LIMIT_USD = 250000
