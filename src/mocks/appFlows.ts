/**
 * Things customers started in the Billions app and haven't finished, and calls
 * they asked their RM for. Dates sit relative to the demo's "today" (9 Dec 2026).
 * Fictional.
 */

export type FlowKind = 'pms' | 'aif' | 'demat' | 'sip' | 'kyc' | 'track'

export interface IncompleteFlow {
  id: string
  clientId: string
  kind: FlowKind
  title: string
  /** Product the flow is for, when there is one */
  productId?: string
  amount?: number
  steps: string[]
  /** Index of the step they're stuck on */
  at: number
  /** When they last moved forward, ISO */
  since: string
  /** What's holding it up */
  blocker: string
}

export const FLOW_STEPS: Record<FlowKind, string[]> = {
  pms: ['Expressed interest', 'Call with RM', 'Documents and power of attorney', 'Account opening with the PMS', 'Fund transfer', 'Activated'],
  aif: ['Expressed interest', 'Accreditation check', 'Contribution agreement (e-sign)', 'First drawdown payment', 'Units allotted'],
  demat: ['PAN and Aadhaar', 'Bank account', 'Selfie and signature', 'Nominee', 'e-Sign', 'Account opened'],
  sip: ['Fund and amount', 'Bank mandate', 'Mandate approved by bank', 'First debit'],
  kyc: ['PAN', 'Aadhaar (DigiLocker)', 'Selfie', 'Address proof', 'KYC verified'],
  track: ['MF Central OTP', 'Account Aggregator login', 'Consent', 'Accounts linked'],
}

export const INCOMPLETE_FLOWS: IncompleteFlow[] = [
  { id: 'f1', clientId: 'c-034', kind: 'pms', title: 'Investing in Indus Peak Focused Leaders (PMS)', productId: 'pms-induspeak-leaders', amount: 5000000, steps: FLOW_STEPS.pms, at: 2, since: '2026-12-04T11:20:00', blocker: 'Power of attorney not signed' },
  { id: 'f2', clientId: 'c-011', kind: 'aif', title: 'Investing in Indus Peak Private Credit Fund II', productId: 'pf-induspeak-credit-2', amount: 10000000, steps: FLOW_STEPS.aif, at: 2, since: '2026-12-02T16:05:00', blocker: 'Contribution agreement sent for e-sign, not signed' },
  { id: 'f3', clientId: 'c-021', kind: 'aif', title: 'Investing in Sahyadri Growth Fund III', productId: 'pf-sahyadri-growth-3', amount: 15000000, steps: FLOW_STEPS.aif, at: 3, since: '2026-12-06T10:00:00', blocker: 'First drawdown of ₹45 L due by 15 Dec' },
  { id: 'f4', clientId: 'c-041', kind: 'demat', title: 'Opening an individual demat account', steps: FLOW_STEPS.demat, at: 2, since: '2026-12-07T19:40:00', blocker: 'Selfie didn’t match the PAN photo' },
  { id: 'f5', clientId: 'c-009', kind: 'sip', title: '₹50,000 SIP in Tejas Midcap Opportunities', productId: 'mf-tejas-midcap', amount: 50000, steps: FLOW_STEPS.sip, at: 1, since: '2026-12-08T09:15:00', blocker: 'Left at the bank mandate step' },
  { id: 'f6', clientId: 'c-033', kind: 'kyc', title: 'Completing KYC', steps: FLOW_STEPS.kyc, at: 3, since: '2026-11-28T13:00:00', blocker: 'Address proof upload failed twice' },
  { id: 'f7', clientId: 'c-044', kind: 'track', title: 'Tracking all assets', steps: FLOW_STEPS.track, at: 1, since: '2026-12-05T21:10:00', blocker: 'Stopped at the Account Aggregator login' },
]

export interface CallRequest {
  id: string
  clientId: string
  requestedAt: string
  /** Time the customer picked in the app, ISO */
  preferred: string
  topic: string
  channel: 'call' | 'video'
}

export const CALL_REQUESTS: CallRequest[] = [
  { id: 'cr1', clientId: 'c-042', requestedAt: '2026-12-08T20:14:00', preferred: '2026-12-10T11:00:00', topic: 'Wants to understand SIFs before investing', channel: 'call' },
  { id: 'cr2', clientId: 'c-019', requestedAt: '2026-12-09T08:02:00', preferred: '2026-12-09T17:30:00', topic: 'Thinking of redeeming Northbridge Flexi Cap', channel: 'call' },
  { id: 'cr3', clientId: 'c-031', requestedAt: '2026-12-07T22:40:00', preferred: '2026-12-11T15:00:00', topic: 'New to investing: where to start', channel: 'video' },
]

/**
 * People who invest on their own get an RM automatically once what they track
 * on Billions crosses this (the Gold tier).
 */
export const AUTO_ASSIGN_THRESHOLD = 5000000
