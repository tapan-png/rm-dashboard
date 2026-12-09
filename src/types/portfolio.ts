/**
 * A customer's whole portfolio as Billions sees it: what they hold through
 * Billions, plus external assets. External assets come from Account Aggregator
 * (banks, demat, NPS, insurance) and MF Central (mutual funds held elsewhere),
 * or the customer adds them by hand in the app (property, physical gold and so on).
 */

export type AssetClass =
  | 'equity'
  | 'mf'
  | 'sif'
  | 'cat3'
  | 'pms'
  | 'startups'
  | 'private'
  | 'preipo'
  | 'global'
  | 'baskets'
  | 'nps'
  | 'epf'
  | 'gold'
  | 'bonds'
  | 'fd'
  | 'cash'
  | 'real-estate'

/** Names as the Billions app shows them, in the app's order */
export const ASSET_CLASS_LABEL: Record<AssetClass, string> = {
  equity: 'Stocks & ETFs',
  mf: 'Mutual funds',
  sif: 'SIFs',
  cat3: 'Cat III AIFs',
  pms: 'PMS',
  startups: 'Startups',
  private: 'Private funds',
  preipo: 'Pre-IPO',
  global: 'US stocks',
  baskets: 'Stock baskets',
  nps: 'NPS',
  epf: 'EPF and PPF',
  gold: 'Gold',
  bonds: 'Bonds',
  fd: 'Fixed deposits',
  cash: 'Bank accounts',
  'real-estate': 'Real estate',
}

export const ASSET_CLASS_ORDER = Object.keys(ASSET_CLASS_LABEL) as AssetClass[]

/** Broad buckets for allocation charts, as in the app */
export type AssetBucket = 'equity' | 'debt' | 'alternatives' | 'gold' | 'cash' | 'real-estate'

export const BUCKET_LABEL: Record<AssetBucket, string> = {
  equity: 'Equity',
  debt: 'Debt & fixed income',
  alternatives: 'Alternatives',
  gold: 'Gold',
  cash: 'Cash',
  'real-estate': 'Real estate',
}

export const BUCKET_ORDER = Object.keys(BUCKET_LABEL) as AssetBucket[]

/** Where Billions learnt about a holding */
export type HoldingSource = 'billions' | 'aa' | 'mfc' | 'manual'

export const SOURCE_LABEL: Record<HoldingSource, string> = {
  billions: 'Billions',
  aa: 'Account Aggregator',
  mfc: 'MF Central',
  manual: 'Added by the client',
}

export const SOURCE_SHORT: Record<HoldingSource, string> = {
  billions: 'Billions',
  aa: 'AA',
  mfc: 'MFC',
  manual: 'Manual',
}

export interface PortfolioHolding {
  id: string
  clientId: string
  source: HoldingSource
  assetClass: AssetClass
  /** Equity, debt and so on, for allocation */
  bucket: AssetBucket
  name: string
  /** AMC, bank, broker or issuer */
  institution: string
  /** Billions product, when there is one */
  productId?: string
  /** Mutual funds: regular plan through a distributor, or direct */
  plan?: 'regular' | 'direct'
  /** Regular plans held elsewhere: the distributor (broker) and its ARN */
  distributor?: { name: string; arn: string }
  /** Amount put in, ₹ */
  invested: number
  /** Value today, ₹ */
  value: number
  /** First investment, ISO date */
  since: string
  /** Annualised return, % */
  xirr?: number
  /** Deposits and bonds */
  maturity?: string
  ratePct?: number
  /** Folio, account or policy number, masked */
  account?: string
}

/** An account the customer has linked through Account Aggregator or MF Central */
export interface LinkedAccount {
  id: string
  clientId: string
  source: 'aa' | 'mfc'
  institution: string
  kind: 'Bank account' | 'Demat account' | 'Mutual fund folios' | 'NPS'
  /** Masked account number */
  account: string
  linkedAt: string
  lastSyncAt: string
  /** AA consents run for a fixed period; the customer renews them in the app */
  consentUntil?: string
  status: 'active' | 'updating' | 'expired'
}

/** Billions assets under management at each month end, ₹ */
export interface AumPoint {
  month: string
  billions: number
  external: number
}
