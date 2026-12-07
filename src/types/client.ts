export type RiskProfile = 'conservative' | 'moderate' | 'aggressive'
export type Segment = 'HNI' | 'UHNI' | 'Emerging'
export type KycStatus = 'verified' | 'expiring' | 'pending'

export interface Client {
  id: string
  name: string
  /** 10-digit Indian mobile number */
  mobile: string
  email: string
  city: string
  segment: Segment
  riskProfile: RiskProfile
  /** Assets with Billions, ₹ */
  aum: number
  kyc: KycStatus
  /** Accredited investor (needed for some AIF structures) */
  accredited: boolean
  /** ISO date of the last call or meeting */
  lastContact: string
  /** Lead (not yet invested) or client */
  stage: 'client' | 'lead'
}

export interface Meeting {
  id: string
  clientId: string
  title: string
  /** ISO date-times */
  start: string
  end: string
  kind: 'call' | 'video' | 'in-person'
}

export const RISK_PROFILE_LABEL: Record<RiskProfile, string> = {
  conservative: 'Conservative',
  moderate: 'Moderate',
  aggressive: 'Aggressive',
}
