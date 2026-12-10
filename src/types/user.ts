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
