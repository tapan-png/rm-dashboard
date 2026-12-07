/** Investment products an RM can research, compare and transact in. */
export type ProductType = 'mf' | 'sif' | 'pms' | 'private' | 'cat3'

export type RiskLevel = 'low' | 'moderate' | 'moderately-high' | 'high' | 'very-high'
export type HouseView = 'positive' | 'neutral' | 'negative'

export interface Holding {
  name: string
  /** % of the portfolio */
  weight: number
  sector: string
}

export interface Fundamentals {
  /** Portfolio P/E */
  pe?: number
  /** Portfolio P/B */
  pb?: number
  /** Portfolio return on equity, % */
  roe?: number
  /** Weighted average market cap, ₹ Cr */
  avgMarketCapCr?: number
  /** Market-cap split, % of equity */
  largeCapPct?: number
  midCapPct?: number
  smallCapPct?: number
  /** Number of holdings */
  holdingsCount?: number
  /** Portfolio turnover, % a year */
  turnoverPct?: number
  /** Debt funds: yield to maturity, % */
  ytmPct?: number
  /** Debt funds: modified duration, years */
  durationYrs?: number
  /** Net equity exposure after hedges, % (hybrid, SIF, Cat III) */
  netEquityPct?: number
  /** Gross short exposure, % (SIF, Cat III) */
  shortPct?: number
}

export interface Product {
  id: string
  type: ProductType
  name: string
  /** AMC, PMS provider or fund manager firm */
  house: string
  category: string
  benchmark: string
  risk: RiskLevel
  houseView: HouseView
  /** Assets under management, ₹ Cr */
  aumCr: number
  /** ISO date */
  launched: string
  manager: string
  /** ISO date the current manager took over */
  managerSince: string
  /** Minimum investment, ₹ */
  minInvestment: number
  /** Minimum SIP, ₹ (mutual funds) */
  minSip?: number
  /** Yearly cost to the investor, % (TER for funds; fixed fee for PMS/AIF) */
  costPct: number
  /** Regular-plan TER for mutual funds, % */
  costRegularPct?: number
  /** Profit share over the hurdle, % (PMS, AIF) */
  profitSharePct?: number
  /** Hurdle rate for the profit share, % */
  hurdlePct?: number
  exitLoad: string
  lockIn?: string
  /** Annualised returns, % (null when the product is too young) */
  returns: { y1: number | null; y3: number | null; y5: number | null; y10: number | null; sinceLaunch: number }
  benchmarkReturns: { y1: number; y3: number; y5: number }
  /** Risk over 3 years */
  stdDevPct: number
  sharpe: number
  maxDrawdownPct: number
  fundamentals: Fundamentals
  holdings: Holding[]
  /** Private funds: vintage, size and status instead of NAV history */
  privateDetails?: {
    vintage: number
    targetSizeCr: number
    drawnPct: number
    tenureYrs: number
    status: 'open' | 'closing-soon' | 'closed'
    irrPct: number | null
    tvpi: number | null
  }
}

export const PRODUCT_TYPE_LABEL: Record<ProductType, { short: string; long: string; plural: string }> = {
  mf: { short: 'MF', long: 'Mutual fund', plural: 'mutual funds' },
  sif: { short: 'SIF', long: 'Specialised investment fund', plural: 'SIF strategies' },
  pms: { short: 'PMS', long: 'PMS strategy', plural: 'PMS strategies' },
  private: { short: 'Private fund', long: 'Private fund (Cat I/II AIF)', plural: 'private funds' },
  cat3: { short: 'Cat III', long: 'Category III AIF', plural: 'Category III funds' },
}

export const RISK_LABEL: Record<RiskLevel, string> = {
  low: 'Low',
  moderate: 'Moderate',
  'moderately-high': 'Moderately high',
  high: 'High',
  'very-high': 'Very high',
}
