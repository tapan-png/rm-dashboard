/**
 * Dashboard › Product performance: how each Billions product is doing in the
 * RM's book (or the whole firm, for admins).
 */

export type PerfProduct = 'mf' | 'sif' | 'pms' | 'mf-portfolio' | 'aif'

export const PERF_PRODUCTS: { id: PerfProduct; label: string; long: string; noun: string }[] = [
  { id: 'mf', label: 'MF', long: 'Mutual funds', noun: 'mutual funds' },
  { id: 'sif', label: 'SIF', long: 'Specialised investment funds', noun: 'SIFs' },
  { id: 'pms', label: 'PMS', long: 'PMS strategies', noun: 'PMS' },
  { id: 'mf-portfolio', label: 'MF Portfolio', long: 'Billions model portfolios', noun: 'MF Portfolio' },
  { id: 'aif', label: 'AIFs', long: 'Private funds, startups and Cat III AIFs', noun: 'AIFs' },
]

/** Products clients can run a monthly SIP in */
export const SIP_PRODUCTS: PerfProduct[] = ['mf', 'sif', 'mf-portfolio']

export interface PerfClientRow {
  clientId: string
  name: string
  city: string
  segment: string
  /** Value held in this product through Billions today, ₹ (Client 360 figure) */
  billions: number
  /** Value held in this product elsewhere, from tracked data, ₹ */
  external: number
  /** Billions over Billions plus external, 0–1; null when neither */
  shareOfWallet: number | null
  /** Running monthly SIP in this product, ₹ */
  sip: number
  /** Extra monthly SIP the client could likely afford, ₹; null when their mutual funds aren't tracked */
  sipPotential: number | null
  /** Mutual funds tracked through MF Central or Account Aggregator */
  mfTracked: boolean
  /** Any external assets tracked */
  tracked: boolean
  invested: number
  /** Value minus invested, ₹ */
  returns: number
  /** Returns over invested, % */
  returnsPct: number | null
  /** Value-weighted annualised return, % */
  xirr: number | null
  /** Month-end values in this product over the last 12 months, oldest first */
  trend: number[]
  /** AIFs: money committed and not yet called, ₹ */
  undrawn?: number
}

export interface PerfKpis {
  /** Sum of every row's Billions holding, ₹ */
  aum: number
  /** Month-end AUM in this product, last 12 months */
  aumTrend: number[]
  aumChangePct: number | null
  clients: number
  /** Clients in scope with a Billions holding in any product, for the penetration line */
  investedClients: number
  sipCount: number
  sipMonthly: number
  netInflow: number
  inflow: number
  outflow: number
  xirr: number | null
  external: number
  externalClients: number
  /** MF: direct MF plus the MF part of model portfolios; SIF: direct SIF plus the SIF part */
  consolidated?: { total: number; viaPortfolio: number; portfolioHoldsIt: boolean }
  /** PMS */
  strategies?: number
  avgTicket?: number
  /** AIFs */
  committed?: number
  drawn?: number
}

export type OpenItemId =
  | 'orders'
  | 'interest'
  | 'failed-sip'
  | 'mandate'
  | 'sip-ending'
  | 'proposal'
  | 'rebalance'
  | 'capital-call'

export interface OpenItem {
  id: OpenItemId
  label: string
  count: number
  /** ₹ involved, when it makes sense */
  amount?: number
  hint: string
  /** Where it's acted on */
  to: string
  action: string
  tone: 'risk' | 'warn' | 'info'
  /** The first few clients, linked to Client 360 */
  clients: { id: string; name: string }[]
  /** Distinct clients involved */
  clientCount: number
}

export interface ProductPerformanceData {
  product: PerfProduct
  scope: 'mine' | 'firm'
  kpis: PerfKpis
  openItems: OpenItem[]
  rows: PerfClientRow[]
  /** yyyy-MM month labels for the trend, oldest first */
  months: string[]
}
