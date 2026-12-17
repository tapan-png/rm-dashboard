/** What the customer does in the Billions app, goals they've set, and model portfolio proposals. */

export type AppActivityKind =
  | 'viewed-product'
  | 'sip-abandoned'
  | 'checkout-abandoned'
  | 'proposal-viewed'
  | 'linked-accounts'
  | 'added-asset'
  | 'used-calculator'
  | 'redeem-started'
  | 'consent-expired'
  | 'opened-app'
  | 'joined'

export interface AppActivity {
  id: string
  clientId: string
  at: string
  kind: AppActivityKind
  text: string
  productId?: string
  /** Worth acting on: buying interest or a risk of money leaving */
  signal?: 'interest' | 'risk'
}

export type GoalKind = 'retirement' | 'education' | 'home' | 'wedding' | 'wealth' | 'emergency' | 'cash-reserve'

export const GOAL_LABEL: Record<GoalKind, string> = {
  retirement: 'Retirement',
  education: 'Child’s education',
  home: 'Buy a home',
  wedding: 'Child’s wedding',
  wealth: 'Grow wealth',
  emergency: 'Emergency fund',
  'cash-reserve': 'Cash Reserve',
}

/**
 * A Cash Reserve isn't something to grow towards: it's an amount the client
 * wants kept liquid, so plans, SIP gaps and model blends leave it out.
 */
export const isCashReserve = (g: { kind: GoalKind }) => g.kind === 'cash-reserve'

export interface Goal {
  id: string
  clientId: string
  kind: GoalKind
  name: string
  /** In today's money, ₹ */
  target: number
  /** Target date, ISO. For a Cash Reserve, the date to review it. */
  targetDate: string
  /** Value of what's set aside for it today, ₹ */
  current: number
  /** Monthly SIP going towards it, ₹ */
  monthlySip: number
  /** Return assumed on the money, % a year */
  expectedReturn: number
  /** Model portfolio the goal follows */
  modelId?: string
  /** Inflation assumed for the target, % a year (6 when not set) */
  inflation?: number
  /** Who set it up: the client in the app, or the RM for them */
  setBy?: 'client' | 'rm'
  /** Cash Reserve: what the money is being kept for */
  purpose?: string
  /** Cash Reserve: ids of the cash lines it's kept in (bank accounts first, then liquid products, when not set) */
  keptIn?: string[]
}

/** Billions model portfolios (Allocate), built from mutual funds and SIFs */
export interface ModelPortfolio {
  id: string
  name: string
  riskLabel: string
  /** Allocate risk level, 1 (capital preservation) to 6 (aggressive growth) */
  riskLevel?: number
  horizon: string
  funds: { productId: string; weight: number }[]
  /** Return the model aims for over the horizon, % a year */
  expectedReturn: number
  note?: string
}

/**
 * Tailored portfolio proposals. The client sees "Ready to review" in the app and
 * accepts with an OTP; accepting places the switches and the new SIP mix.
 */
export type ProposalStatus = 'draft' | 'ic-review' | 'ic-returned' | 'sent' | 'viewed' | 'accepted' | 'declined' | 'expired' | 'withdrawn'

export const PROPOSAL_STATUS_LABEL: Record<ProposalStatus, string> = {
  draft: 'Draft',
  'ic-review': 'With Investment Committee',
  'ic-returned': 'Sent back by IC',
  sent: 'Sent',
  viewed: 'Viewed by client',
  accepted: 'Accepted',
  declined: 'Declined',
  expired: 'Expired',
  withdrawn: 'Withdrawn',
}

/** Proposals expire after 15 days without a reply */
export const PROPOSAL_DAYS = 15

export interface ProposalLine {
  productId: string
  /** Weight in the model, % */
  modelWeight: number
  /** Weight after tailoring, %; 0 means skipped */
  weight: number
  /** Why it differs from the model */
  reason?: string
}

export type ProposalActionKind = 'hold' | 'buy' | 'sell' | 'switch' | 'sip' | 'stp' | 'swp'

export const ACTION_LABEL: Record<ProposalActionKind, string> = {
  hold: 'Hold',
  buy: 'Buy',
  sell: 'Sell',
  switch: 'Switch',
  sip: 'Start SIP',
  stp: 'STP',
  swp: 'SWP',
}

/** One step in a proposal: what happens to a fund, and the RM's note on why */
export interface ProposalAction {
  id: string
  kind: ProposalActionKind
  /** The fund the action is on (for a switch or STP, the one money leaves) */
  name: string
  productId?: string
  /** Switch and STP: where the money goes */
  toName?: string
  toProductId?: string
  /** ₹: the value held (hold), the one-off amount, or the monthly amount (SIP, STP, SWP) */
  amount: number
  /** SIP, STP and SWP: how many months; open-ended when missing */
  months?: number
  /** SWP: first withdrawal, ISO date */
  startsOn?: string
  /** Written by Billions from the data; the RM can rewrite it */
  note: string
  /** Added by the RM, not generated from the model */
  manual?: boolean
}

/** Allocation snapshot for the proposal: % by asset class, and the equity's market-cap split */
export interface AllocationSnapshot {
  buckets: Record<string, number>
  caps: Record<string, number>
  total: number
}

/** One goal in a goal-based plan: the model its horizon allows and its share of the plan */
export interface ProposalBlend {
  goalId: string
  modelId: string
  /** Share of the plan, 0–1 */
  weight: number
}

export interface Proposal {
  id: string
  ref: string
  clientId: string
  /** The model of the highest-weight goal (or the risk-profile model) */
  modelId: string
  goalId?: string
  /** Goals the plan is built for */
  goalIds?: string[]
  /** How the goal models were blended, when built from goals */
  blend?: ProposalBlend[]
  lines: ProposalLine[]
  /** Lump sum to invest now, ₹ */
  lumpsum: number
  /** Monthly SIP, ₹ */
  sip: number
  /** Note from the RM, shown first in the app */
  note: string
  /** "What's different from your model plan" bullets */
  differences: string[]
  status: ProposalStatus
  createdAt: string
  updatedAt: string
  sentAt?: string
  viewedAt?: string
  expiresAt?: string
  /** Why the plan needs the Investment Committee's approval before it goes to the client */
  icReasons?: string[]
  icNote?: string
  /** The steps to get from today's portfolio to the plan */
  actions?: ProposalAction[]
  before?: AllocationSnapshot
  after?: AllocationSnapshot
}
