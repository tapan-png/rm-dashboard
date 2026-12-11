/** A customer's profile details, as the Billions app's Profile Details screen shows them. */

export const GENDERS = ['Male', 'Female', 'Other'] as const
export const MARITAL = ['Married', 'Unmarried'] as const
export const INCOME_RANGES = ['Up to ₹1L', '₹1L to ₹5L', '₹5L to ₹10L', '₹10L to ₹25L', 'Above ₹25L'] as const
export const OCCUPATIONS = ['Private Sector', 'Self Employed', 'Public Sector', 'Business', 'Professional', 'Agriculture', 'Others'] as const
export const RELATIONS = ['Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Brother', 'Sister', 'Other'] as const

export interface Nominee {
  id: string
  name: string
  relation: string
  /** yyyy-MM-dd */
  dob: string
  /** Share, %; all nominees add up to 100 */
  share: number
}

export interface BankAccount {
  bank: string
  account: string
  ifsc: string
  /** Asset classes this account is primary for */
  primaryFor: string[]
}

export interface ClientProfile {
  displayName: string
  nameAsPerPan: string
  /** yyyy-MM-dd */
  dob: string
  pan: string
  gender: (typeof GENDERS)[number]
  maritalStatus: (typeof MARITAL)[number]
  incomeRange: (typeof INCOME_RANGES)[number]
  occupation: (typeof OCCUPATIONS)[number]
  /** Wedding anniversary as MM-DD; only the RM sees it */
  anniversary?: string
  /** Year they married, when the RM knows it (1950 to this year); goes with `anniversary` */
  anniversaryYear?: number
  address: { line1: string; city: string; pincode: string }
  residency: 'Resident Indian' | 'NRI'
  fatca: 'Declared' | 'Not declared'
  /** Demat with Dhan; null before it is opened, when identity fields can still be edited */
  demat: { clientId: string; ucc: string; ckycId: string; depository: 'CDSL'; segments: string[]; sellAuthorisation: string } | null
  banks: BankAccount[]
  nominees: Nominee[]
  risk: RiskRecord
}

/** Risk levels, 1 (lowest) to 5, as in the app */
export type RiskLevel = 1 | 2 | 3 | 4 | 5

export interface RiskRecord {
  level: RiskLevel
  /** The option picked for each question, by index */
  answers: number[]
  /** yyyy-MM-dd */
  assessedAt: string
  /** Who filled it in: the client in the app, or the RM or ops with the client */
  by: 'client' | 'rm'
}

/** A change waiting on the client or on support */
export interface PendingChange {
  field: string
  label: string
  value: string
  /** waiting-client: the client confirms in the app (OTP, selfie, eSign); support: Dhan updates it in 2–3 working days */
  status: 'waiting-client' | 'support'
  at: string
}
