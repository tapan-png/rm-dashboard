/**
 * Billions Allocate: model mutual fund portfolios built from category
 * policies, a ranked fund universe and rebalance events. Follows the
 * "Allocate portfolio strategy" deck (Nov 2026, Phase 1 design).
 */

export type AssetSleeve = 'equity' | 'debt' | 'gold'

export const SLEEVE_LABEL: Record<AssetSleeve, string> = { equity: 'Equity', debt: 'Debt & liquidity', gold: 'Gold' }

export type AllocCategory =
  | 'Large cap'
  | 'Flexi cap'
  | 'Mid cap'
  | 'Small cap'
  | 'International equity'
  | 'High-quality debt'
  | 'Liquid'
  | 'Gold FoF'
  | 'SIF: hybrid long-short'
  | 'SIF: equity long-short'

export const CATEGORY_SLEEVE: Record<AllocCategory, AssetSleeve> = {
  'Large cap': 'equity',
  'Flexi cap': 'equity',
  'Mid cap': 'equity',
  'Small cap': 'equity',
  'International equity': 'equity',
  'High-quality debt': 'debt',
  Liquid: 'debt',
  'Gold FoF': 'gold',
  'SIF: hybrid long-short': 'equity',
  'SIF: equity long-short': 'equity',
}

export const ALLOC_CATEGORIES = Object.keys(CATEGORY_SLEEVE) as AllocCategory[]

/** Research status: rank decides purchase preference; status decides hold, add or exit */
export type FundStatus = 'preferred' | 'approved' | 'hold-only' | 'review' | 'exit'

export const FUND_STATUS_LABEL: Record<FundStatus, string> = {
  preferred: 'Preferred',
  approved: 'Approved',
  'hold-only': 'Hold only',
  review: 'Under review',
  exit: 'Exit',
}

/** A scheme in the researched universe */
export interface UniverseFund {
  id: string
  name: string
  amc: string
  kind: 'mf' | 'sif'
  category: AllocCategory
  /** Research score out of 100; buy needs 85+, retain 75+ */
  score: number
  status: FundStatus
  /** On the Billions product shelf, when it is */
  productId?: string
  returns: { y1: number; y3: number | null; y5: number | null }
  benchmark1y: number
  /** Expense ratio, regular plan, % */
  ter: number
  minLumpsum: number
  minSip: number
  /** Fund size, ₹ Cr */
  aumCr: number
  /** Taking new money */
  open: boolean
}

/** One rank slot inside a category: "Large cap #1 at 20%" */
export interface Slot {
  rank: number
  weight: number
}

export interface CategoryRow {
  category: AllocCategory
  /** Strategic target, % */
  target: number
  slots: Slot[]
  tacticalMin: number
  tacticalMax: number
  /** Ceiling for the risk policy, % */
  hardMax: number
}

export type ModelStatus = 'draft' | 'ic-review' | 'published' | 'retired'

export const MODEL_STATUS_LABEL: Record<ModelStatus, string> = {
  draft: 'Draft',
  'ic-review': 'With IC',
  published: 'Published',
  retired: 'Retired',
}

/** A time-bound tilt the IC approves on top of the strategic target */
export interface TacticalOverlay {
  id: string
  thesis: string
  /** Points by category; must net to zero */
  deltas: Partial<Record<AllocCategory, number>>
  approvedBy?: string
  startsOn: string
  expiresOn: string
  status: 'proposed' | 'active' | 'expired'
}

export interface ModelVersion {
  version: string
  at: string
  by: string
  note: string
}

export interface MasterModel {
  id: string
  code: string
  name: string
  /** 1 (capital preservation) to 6 (aggressive growth) */
  riskLevel: number
  riskLabel: string
  /** Shortest goal horizon it suits, years */
  horizonMin: number
  objective: string
  benchmark: string
  status: ModelStatus
  categories: CategoryRow[]
  /** Advanced variant (₹25 L+): a SIF sleeve taken from these equity categories */
  sifSleeve?: { pct: number; category: AllocCategory; fundedFrom: AllocCategory[] }
  overlays: TacticalOverlay[]
  owner: string
  reviewOn: string
  versions: ModelVersion[]
  createdAt: string
}

/** How a model portfolio has done and who holds it */
export interface ModelStats {
  modelId: string
  subscribers: number
  aum: number
  /** Monthly SIPs into the model, ₹ */
  sipBook: number
  netInflow1m: number
  /** Month-end AUM, 12 months, ₹ */
  aumHistory: { month: string; aum: number }[]
  /** Growth of ₹100, 36 month-ends: model and benchmark */
  nav: { month: string; model: number; benchmark: number }[]
  volatility: number
  maxDrawdown: number
  /** Investors by portfolio health */
  health: Record<HealthState, number>
}

export type HealthState = 'on-track' | 'deviation' | 'p3' | 'p2' | 'p1' | 'p0' | 'stale'

export const HEALTH_LABEL: Record<HealthState, string> = {
  'on-track': 'On track',
  deviation: 'Deviation, no action',
  p3: 'Low priority',
  p2: 'Medium priority',
  p1: 'High priority',
  p0: 'Critical review',
  stale: 'Data refresh needed',
}

export const HEALTH_ORDER: HealthState[] = ['on-track', 'deviation', 'p3', 'p2', 'p1', 'p0', 'stale']

export type EventType = 'fund-replacement' | 'fund-exit' | 'hold-only' | 'tactical' | 'strategic' | 'drift'

export const EVENT_TYPE_LABEL: Record<EventType, string> = {
  'fund-replacement': 'Fund replacement',
  'fund-exit': 'Fund exit',
  'hold-only': 'Hold only: redirect SIPs',
  tactical: 'Tactical tilt',
  strategic: 'Strategic weights',
  drift: 'Drift correction',
}

export type EventStatus = 'draft' | 'ic-review' | 'published' | 'closed' | 'rejected'

export const EVENT_STATUS_LABEL: Record<EventStatus, string> = {
  draft: 'Draft',
  'ic-review': 'With IC',
  published: 'Live',
  closed: 'Closed',
  rejected: 'Sent back',
}

export type Priority = 'P0' | 'P1' | 'P2' | 'P3' | 'P4'

export type Implementation = 'contribution-first' | 'staged-sale' | 'immediate'

export const IMPLEMENTATION_LABEL: Record<Implementation, string> = {
  'contribution-first': 'Fresh money and SIPs first, no sales',
  'staged-sale': 'Redirect SIPs, staged sale where suitable',
  immediate: 'Sell and buy now',
}

/** What publishing an event would do, worked out before anyone approves it */
export interface EventPreview {
  affected: number
  /** Of those, how many get a proposal (the rest are within bands or too small) */
  actionable: number
  aum: number
  /** One-way redemptions, ₹ */
  turnover: number
  estTax: number
  estExitLoad: number
  /** Can't act: locked units, stale data, pledges */
  blocked: number
}

/** Where investors are with the proposal the event created */
export interface EventFunnel {
  proposed: number
  accepted: number
  declined: number
  pending: number
  executing: number
  completed: number
}

export interface RebalanceEvent {
  id: string
  ref: string
  type: EventType
  title: string
  reason: string
  modelIds: string[]
  fromFundId?: string
  toFundId?: string
  /** Tactical or strategic changes, points by category */
  deltas?: Partial<Record<AllocCategory, number>>
  implementation: Implementation
  priority: Priority
  reviewBy: string
  expiresOn?: string
  status: EventStatus
  source: 'manager' | 'system'
  createdBy: string
  createdAt: string
  publishedAt?: string
  closedAt?: string
  icNote?: string
  preview: EventPreview
  funnel?: EventFunnel
}

/** A model as client screens use it (same shape as ModelPortfolio in engagement types) */
export interface ModelPortfolioLike {
  id: string
  name: string
  riskLabel: string
  riskLevel?: number
  horizon: string
  funds: { productId: string; weight: number }[]
  expectedReturn: number
  note?: string
}
