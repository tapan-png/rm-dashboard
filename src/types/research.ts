/**
 * Research: the whole market's securities (mutual funds, SIFs, stocks, PMS,
 * AIFs, bonds…), each ranked and scored within its category, and Billions'
 * house view by asset class. Shared by House View, Products and Resources.
 */

/** What kind of security it is: the "asset type" view */
export type AssetType = 'mf' | 'sif' | 'stocks' | 'pms' | 'aif' | 'bonds' | 'gold' | 'global'

export const ASSET_TYPE_LABEL: Record<AssetType, string> = {
  mf: 'Mutual funds',
  sif: 'SIFs',
  stocks: 'Stocks',
  pms: 'PMS',
  aif: 'AIFs',
  bonds: 'Bonds',
  gold: 'Gold',
  global: 'US stocks',
}

/** Broad asset class: the "asset class" view */
export type ResearchAssetClass = 'equity' | 'debt' | 'hybrid' | 'gold' | 'alternatives' | 'international'

export const RESEARCH_CLASS_LABEL: Record<ResearchAssetClass, string> = {
  equity: 'Equity',
  debt: 'Debt',
  hybrid: 'Hybrid',
  gold: 'Gold & commodities',
  alternatives: 'Alternatives',
  international: 'International',
}

/** Research's call on a security, as in the Funds prototype */
export type ResearchAction = 'Buy' | 'Accumulate' | 'Hold' | 'Watch' | 'Sell'

/** House view stance on an asset class or category */
export type Stance = 'overweight' | 'neutral' | 'underweight'

export interface Security {
  id: string
  name: string
  assetType: AssetType
  assetClass: ResearchAssetClass
  /** e.g. Large cap, Mid cap, Corporate bond, Banks */
  category: string
  /** AMC, PMS manager, issuer or company */
  house: string
  /** On the Billions shelf (src/mocks/products.ts), when it is */
  productId?: string
  /** Fund size or market cap, ₹ Cr */
  sizeCr: number
  returns: { m1: number; m6: number; y1: number; y3: number | null; y5: number | null }
  benchmarkReturns: { y1: number; y3: number; y5: number }
  /** Expense ratio or fee, % a year (funds) */
  costPct?: number
  risk: 'low' | 'moderate' | 'moderately-high' | 'high' | 'very-high'
  /** Rank within its category, 1 = best */
  rank: number
  /** Rank last month, for movement */
  prevRank?: number
  /** Composite score 0–100 */
  score: number
  /** Star rating 1–5 */
  rating: number
  action: ResearchAction
  /** On Billions' recommended list for its category */
  recommended: boolean

  /* Added by the Products build: optional research detail */
  /** Benchmark name, e.g. Nifty 100 TRI */
  benchmark?: string
  /** Stocks: market-cap band */
  marketCap?: MarketCapBand
  /** AIFs: SEBI category */
  aifCategory?: 'II' | 'III'
  /** Year it launched or listed */
  launchYear?: number
  /** Latest NAV or price */
  price?: number
  /** Ticker for stocks and ETFs */
  ticker?: string
  /** Annualised volatility over 3 years, % */
  volatilityPct?: number
  /** Worst peak-to-trough fall over 3 years, % (negative) */
  maxDrawdownPct?: number
  /** Factor scores that make up `score` */
  factors?: ResearchFactor[]
  /** Category average returns, for context */
  categoryAvg?: { y1: number; y3: number | null; y5: number | null }
  /** Bonds: yield to maturity % */
  ytmPct?: number
  /** Bonds: credit rating, e.g. AAA, Sovereign */
  creditRating?: string
  /** Bonds: maturity year */
  maturityYear?: number
}

/* ---------- Additions from the Products build (all optional on Security) ---------- */

/** One part of the composite score, as in the Funds prototype's "How we score" */
export interface ResearchFactor {
  key: string
  label: string
  /** Share of the composite, 0–1 */
  weight: number
  /** 0–100, against the rest of the category */
  score: number
  /** Plain-language note on what drove it */
  note: string
}

export type MarketCapBand = 'Large cap' | 'Mid cap' | 'Small cap'

export const RESEARCH_ACTIONS: ResearchAction[] = ['Buy', 'Accumulate', 'Hold', 'Watch', 'Sell']

export const RESEARCH_RISK_LABEL: Record<Security['risk'], string> = {
  low: 'Low',
  moderate: 'Moderate',
  'moderately-high': 'Moderately high',
  high: 'High',
  'very-high': 'Very high',
}

/** Stock fundamentals research keeps alongside a Security (stocks and US stocks) */
export interface StockMetrics {
  pe: number
  pb: number
  /** Return on equity, % */
  roe: number
  /** Debt to equity, x */
  debtEquity: number
  /** Revenue growth over 3 years, % a year */
  revenueGrowth: number
  /** Profit growth over 3 years, % a year */
  profitGrowth: number
  /** Dividend yield, % */
  dividendYield: number
  /** Sector median P/E, for context */
  sectorPe: number
}

/** Bond terms research keeps alongside a Security */
export interface BondMetrics {
  couponPct: number
  /** Modified duration, years */
  durationYrs: number
  /** Issue size, ₹ Cr */
  issueSizeCr: number
  /** Interest paid, e.g. Half-yearly */
  frequency: string
}
