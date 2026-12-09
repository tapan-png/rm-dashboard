export type RiskProfile = 'conservative' | 'moderate' | 'aggressive'
export type Segment = 'HNI' | 'UHNI' | 'Emerging'
export type KycStatus = 'verified' | 'expiring' | 'pending'

/**
 * Where a customer is with Billions:
 * - lead: added by the RM, mobile not verified, so not on the app yet
 * - app: verified mobile on the Billions app and assigned to an RM, nothing invested through Billions yet
 * - client: has investments through Billions
 */
export type CustomerStage = 'lead' | 'app' | 'client'

export const STAGE_LABEL: Record<CustomerStage, string> = {
  lead: 'Lead',
  app: 'On the app',
  client: 'Client',
}

/** How a customer came to this RM. Leads the RM adds are theirs; app users are assigned automatically or by an admin. */
export type AssignedBy = 'self' | 'auto' | 'admin'

export const ASSIGNED_BY_LABEL: Record<AssignedBy, string> = {
  self: 'Added by you',
  auto: 'Assigned automatically',
  admin: 'Assigned by an admin',
}

export type Relation = 'self' | 'spouse' | 'parent' | 'child' | 'sibling' | 'huf'

export const RELATION_LABEL: Record<Relation, string> = {
  self: 'Head of family',
  spouse: 'Spouse',
  parent: 'Parent',
  child: 'Child',
  sibling: 'Sibling',
  huf: 'HUF',
}

export type EntityType = 'trust' | 'llp' | 'company'

export const ENTITY_LABEL: Record<EntityType, string> = {
  trust: 'Family trust',
  llp: 'LLP',
  company: 'Private limited company',
}

/** A lead's place in the RM's pipeline. Once the lead verifies their mobile they join the app and leave the pipeline. */
export type LeadStage = 'new' | 'contacted' | 'meeting' | 'lost'

export const LEAD_STAGE_LABEL: Record<LeadStage, string> = {
  new: 'New',
  contacted: 'Contacted',
  meeting: 'Meeting set',
  lost: 'Lost',
}

export type LeadSource = 'referral' | 'event' | 'inbound' | 'network'

export const LEAD_SOURCE_LABEL: Record<LeadSource, string> = {
  referral: 'Client referral',
  event: 'Event',
  inbound: 'Website enquiry',
  network: 'Your network',
}

export interface LeadInfo {
  stage: LeadStage
  source: LeadSource
  /** When the RM added the lead, ISO */
  createdAt: string
  /** When the lead moved to its current stage, ISO */
  stageSince: string
  nextAction?: string
  /** ISO date */
  nextActionDate?: string
  /** When the app invite (SMS link to verify the mobile) was last sent, ISO */
  inviteSentAt?: string
  lostReason?: string
  notes?: string
}

export interface Client {
  id: string
  name: string
  /** 10-digit Indian mobile number */
  mobile: string
  email: string
  city: string
  segment: Segment
  riskProfile: RiskProfile
  /** Assets with Billions, ₹. Equals the sum of the client's Billions holdings. */
  aum: number
  kyc: KycStatus
  /** Accredited investor (needed for some AIF structures) */
  accredited: boolean
  /** ISO date of the last call or meeting; missing when the RM hasn't spoken to them yet */
  lastContact?: string
  stage: CustomerStage
  /** When the customer was assigned to this RM, ISO date */
  assignedAt: string
  assignedBy: AssignedBy
  /** When the customer verified their mobile on the app, ISO date */
  joinedAt?: string
  /** The customer who referred them */
  referredBy?: string
  /** Rough net worth the RM noted when adding a lead, ₹ */
  approxNetWorth?: number
  householdId?: string
  relation?: Relation
  /** The RM who looks after them; missing when no one has been assigned yet */
  rmId?: string
  /** People are individuals; a family office may also hold money through these */
  entity?: EntityType
  /** Pipeline details, for leads */
  lead?: LeadInfo
}

export const RISK_PROFILE_LABEL: Record<RiskProfile, string> = {
  conservative: 'Conservative',
  moderate: 'Moderate',
  aggressive: 'Aggressive',
}
