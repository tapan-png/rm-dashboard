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
}
