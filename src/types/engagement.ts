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

export type GoalKind = 'retirement' | 'education' | 'home' | 'wedding' | 'wealth' | 'emergency'

export const GOAL_LABEL: Record<GoalKind, string> = {
  retirement: 'Retirement',
  education: 'Child’s education',
  home: 'Buy a home',
  wedding: 'Child’s wedding',
  wealth: 'Grow wealth',
  emergency: 'Emergency fund',
}

export interface Goal {
  id: string
  clientId: string
  kind: GoalKind
  name: string
  /** In today's money, ₹ */
  target: number
  /** Target date, ISO */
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
}

/** Billions model portfolios (Allocate), built from mutual funds and SIFs */
export interface ModelPortfolio {
  id: string
  name: string
  riskLabel: string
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

export interface Proposal {
  id: string
  ref: string
  clientId: string
  modelId: string
  goalId?: string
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
}
