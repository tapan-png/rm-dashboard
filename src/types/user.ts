export type UserRole = 'associate-rm' | 'rm' | 'senior-rm' | 'admin' | 'ic'

export interface RmProfile {
  id: string
  name: string
  designation: string
  role: UserRole
  email: string
  /** 10-digit Indian mobile number without the +91 prefix */
  mobile: string
  employeeId: string
  /** AMFI registration number, shown on anything shared with clients */
  arn: string
  /** Employee Unique Identification Number, from AMFI; goes on every form the RM sends */
  euin?: string
  branch: string
  reportingManager: string
  joinedOn: string
}

export type SignInMethod = 'google' | 'otp'

/* ---------- User Management (admin) ---------- */

/** Where a dashboard user stands: invited users haven't signed in yet */
export type UserStatus = 'active' | 'invited' | 'suspended' | 'removed'

export interface LoginEvent {
  at: string
  method: SignInMethod
  device: string
  place: string
}

export interface UserAuditEntry {
  at: string
  by: string
  text: string
}

/** Someone with access to the RM dashboard, as an admin sees them */
export interface TeamUser {
  id: string
  name: string
  role: UserRole
  status: UserStatus
  /** Work email they sign in with */
  email: string
  /** 10-digit mobile for OTP sign-in, without +91 */
  mobile: string
  employeeId: string
  branch: string
  reportingManager: string
  arn?: string
  euin?: string
  /** Sign-in methods the admin allows for this user */
  methods: SignInMethod[]
  invitedAt: string
  invitedBy: string
  /** First sign-in, when they accepted the invite */
  joinedAt?: string
  /** Most recent first */
  logins: LoginEvent[]
  /** Why access was suspended or removed */
  statusNote?: string
  audit: UserAuditEntry[]
}

export interface NewUser {
  name: string
  email: string
  mobile: string
  role: UserRole
  branch: string
  reportingManager: string
  employeeId: string
  arn?: string
  euin?: string
}
