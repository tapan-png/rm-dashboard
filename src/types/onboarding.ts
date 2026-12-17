/**
 * Account openings the RM runs with a client: the six Onboarding types, and a
 * PMS investment (which opens its own demat account). Each is an application
 * that moves through steps; every step has someone it waits on.
 */

export const ONBOARDING_TYPES = ['individual-demat', 'minor-demat', 'huf-demat', 'nri-demat', 'aif', 'accreditation'] as const
export type OnboardingType = (typeof ONBOARDING_TYPES)[number]
export type ApplicationType = OnboardingType | 'pms'

export const APPLICATION_LABEL: Record<ApplicationType, string> = {
  'individual-demat': 'Individual demat',
  'minor-demat': 'Minor demat',
  'huf-demat': 'HUF demat',
  'nri-demat': 'NRI demat',
  aif: 'AIF',
  accreditation: 'Accreditation',
  pms: 'PMS',
}

/** Who a step waits on. Partner: Dhan, the fund or PMS house, a bank or the accreditation agency. */
export type StepOwner = 'client' | 'rm' | 'partner'

export interface ApplicationStep {
  label: string
  owner: StepOwner
  /** Name of the partner, when it's one */
  partner?: string
  /** What the RM has to do, for their own steps */
  todo?: string
}

export const APPLICATION_STEPS: Record<ApplicationType, ApplicationStep[]> = {
  'individual-demat': [
    { label: 'PAN and Aadhaar', owner: 'client' },
    { label: 'Bank account', owner: 'client' },
    { label: 'Selfie and signature', owner: 'client' },
    { label: 'Nominee', owner: 'client' },
    { label: 'e-Sign', owner: 'client' },
    { label: 'Account opened', owner: 'partner', partner: 'Dhan' },
  ],
  'minor-demat': [
    { label: 'Guardian’s KYC', owner: 'client' },
    { label: 'Birth certificate and PAN', owner: 'client' },
    { label: 'Minor’s bank account', owner: 'client' },
    { label: 'Guardian’s selfie and e-Sign', owner: 'client' },
    { label: 'Account opened', owner: 'partner', partner: 'Dhan' },
  ],
  'huf-demat': [
    { label: 'HUF PAN and deed', owner: 'client' },
    { label: 'Karta’s KYC', owner: 'client' },
    { label: 'Coparceners declared', owner: 'client' },
    { label: 'HUF bank account', owner: 'client' },
    { label: 'Karta’s selfie and e-Sign', owner: 'client' },
    { label: 'Account opened', owner: 'partner', partner: 'Dhan' },
  ],
  'nri-demat': [
    { label: 'Passport, visa and PAN', owner: 'client' },
    { label: 'Overseas address proof', owner: 'client' },
    { label: 'NRE or NRO bank account', owner: 'client' },
    { label: 'PIS permission', owner: 'partner', partner: 'their bank' },
    { label: 'Video verification and e-Sign', owner: 'client' },
    { label: 'Account opened', owner: 'partner', partner: 'Dhan' },
  ],
  aif: [
    { label: 'Expressed interest', owner: 'client' },
    { label: 'Accreditation check', owner: 'rm', todo: 'check their accreditation certificate' },
    { label: 'Contribution agreement (e-sign)', owner: 'client' },
    { label: 'First drawdown payment', owner: 'client' },
    { label: 'Units allotted', owner: 'partner', partner: 'the fund' },
  ],
  accreditation: [
    { label: 'Client agrees', owner: 'client' },
    { label: 'Net worth certificate from a CA', owner: 'client' },
    { label: 'Documents sent to the agency', owner: 'rm', todo: 'send their documents to the agency' },
    { label: 'Agency review', owner: 'partner', partner: 'the agency' },
    { label: 'Certificate issued', owner: 'partner', partner: 'the agency' },
  ],
  pms: [
    { label: 'Amount and fee', owner: 'rm' },
    { label: 'Risk profile', owner: 'rm' },
    { label: 'Account questions', owner: 'rm' },
    { label: 'Selfie and signature', owner: 'client' },
    { label: 'PMS account opened', owner: 'partner', partner: 'the PMS' },
    { label: 'Money transferred', owner: 'client' },
    { label: 'Invested', owner: 'partner', partner: 'the PMS' },
  ],
}

export type LinkChannel = 'whatsapp' | 'sms' | 'email'

export const CHANNEL_LABEL: Record<LinkChannel, string> = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email' }

/** The secure link the client finishes their part on */
export interface ApplicationLink {
  channel: LinkChannel
  /** ISO */
  sentAt: string
  openedAt?: string
  expiresAt: string
}

export interface ApplicationEvent {
  /** ISO */
  at: string
  text: string
}

export interface Application {
  id: string
  ref: string
  type: ApplicationType
  /** The person the RM deals with: the client, or the guardian or karta */
  clientId: string
  /** Whose account it is, when that's someone else: a minor, an HUF, a relative abroad */
  holder?: string
  /** Index of the step it's on; past the last one when finished */
  step: number
  /** What's holding it up, when something went wrong */
  blocker?: string
  productId?: string
  amount?: number
  /** Answers worth showing: [label, value] */
  details: [string, string][]
  link?: ApplicationLink
  startedAt: string
  updatedAt: string
  /** Set when the RM stops it */
  withdrawnAt?: string
  history: ApplicationEvent[]
}

/** done: finished; stuck: something went wrong; client, rm and partner: who it waits on */
export type ApplicationState = 'done' | 'stuck' | StepOwner | 'withdrawn'

export const STATE_LABEL: Record<ApplicationState, string> = {
  done: 'Onboarded',
  stuck: 'Stuck',
  client: 'Waiting on client',
  rm: 'Waiting on you',
  partner: 'In process',
  withdrawn: 'Stopped',
}

export function stateOf(a: Pick<Application, 'type' | 'step' | 'blocker' | 'withdrawnAt'>): ApplicationState {
  if (a.withdrawnAt) return 'withdrawn'
  const step = APPLICATION_STEPS[a.type][a.step]
  if (!step) return 'done'
  return a.blocker ? 'stuck' : step.owner
}

/** How someone could qualify as an accredited investor, from what they track */
export interface AccreditationFit {
  /** eligible: meets the net worth test; likely: only if their yearly income is ₹1 Cr or more */
  fit: 'eligible' | 'likely'
  netWorth: number
  why: string
}

/** One line on an onboarding page: someone onboarded, on the way, or who could start */
export interface OnboardingRow {
  id: string
  clientId: string
  /** Whose account it is */
  name: string
  /** "Guardian: Aarav Malhotra", when the account isn't the client's own */
  via?: string
  status: 'onboarded' | 'progress' | 'not-started'
  application?: Application
  /** When it was opened or certified, yyyy-MM-dd */
  since?: string
  /** Account number, funds held, certificate */
  detail?: string
  /** Second line: date turning 18, country, what's stopping them */
  note?: string
  /** Certificates: when it runs out, yyyy-MM-dd */
  expires?: string
  accreditation?: AccreditationFit
}
