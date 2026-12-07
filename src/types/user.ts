export type UserRole = 'admin' | 'rm'

export interface RmProfile {
  id: string
  name: string
  designation: string
  role: UserRole
  email: string
  /** 10-digit Indian mobile number without the +91 prefix */
  mobile: string
  employeeId: string
  branch: string
  reportingManager: string
  joinedOn: string
}

export type SignInMethod = 'google' | 'otp'
