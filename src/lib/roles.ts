import type { UserRole } from '@/types/user'

/**
 * The four profiles on the RM dashboard and what each may do. In production
 * these come from User Management; here they drive the demo's role switcher.
 */
export interface RoleInfo {
  label: string
  designation: string
  /** Largest proposal (lump sum plus a year of SIP) they can send without the Investment Committee, ₹ */
  proposalLimit: number
  /** Sees every customer and User Management */
  admin: boolean
  summary: string
}

export const ROLES: Record<UserRole, RoleInfo> = {
  'associate-rm': {
    label: 'Associate RM',
    designation: 'Associate Relationship Manager',
    proposalLimit: 2500000,
    admin: false,
    summary: 'Works their own book. Model portfolio proposals up to ₹25 L go straight to the client; larger ones go to the Investment Committee.',
  },
  rm: {
    label: 'RM',
    designation: 'Relationship Manager',
    proposalLimit: 10000000,
    admin: false,
    summary: 'Works their own book. Model portfolio proposals up to ₹1 Cr go straight to the client.',
  },
  'senior-rm': {
    label: 'Senior RM',
    designation: 'Senior Relationship Manager',
    proposalLimit: 50000000,
    admin: false,
    summary: 'Works their own book, usually the largest clients. Model portfolio proposals up to ₹5 Cr go straight to the client.',
  },
  ic: {
    label: 'Investment Committee',
    designation: 'Investment Committee member',
    proposalLimit: 0,
    admin: false,
    summary: 'Reviews and approves model portfolios, tactical tilts, rebalance events and tailored client proposals that go beyond the model or an RM’s limit.',
  },
  admin: {
    label: 'Admin',
    designation: 'Senior Relationship Manager · Admin',
    proposalLimit: 50000000,
    admin: true,
    summary: 'Everything a Senior RM can do, plus every customer on Billions, assigning RMs and User Management.',
  },
}

export const ROLE_ORDER: UserRole[] = ['associate-rm', 'rm', 'senior-rm', 'ic', 'admin']

export const isAdmin = (role: UserRole) => ROLES[role].admin

/** Can see a page restricted to these roles; admins see everything */
export const canSee = (role: UserRole, allowed?: UserRole[]) => !allowed || isAdmin(role) || allowed.includes(role)
