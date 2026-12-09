/**
 * The RM team and customers who belong to other RMs or to no one yet. Only an
 * admin sees these, on Customers › All Customers. Fictional; the demo is public.
 */
import type { Client, CustomerStage, KycStatus, RiskProfile, Segment } from '@/types/client'

export interface TeamMember {
  id: string
  name: string
  city: string
  /** Most customers an RM should look after */
  capacity: number
}

export const TEAM: TeamMember[] = [
  { id: 'rm-001', name: 'Riya Kapoor', city: 'Mumbai', capacity: 80 },
  { id: 'rm-002', name: 'Kabir Anand', city: 'Delhi', capacity: 80 },
  { id: 'rm-003', name: 'Meera Iyer', city: 'Bengaluru', capacity: 70 },
  { id: 'rm-004', name: 'Sanjay Rao', city: 'Mumbai', capacity: 80 },
  { id: 'rm-005', name: 'Nisha Verma', city: 'Pune', capacity: 60 },
]

export const rmName = (id?: string) => TEAM.find((m) => m.id === id)?.name

type Row = [string, string, string, string, Segment, RiskProfile, number, KycStatus, CustomerStage, string | null, string, 'auto' | 'admin']

// id, name, mobile, city, segment, risk, AUM with Billions, KYC, stage, RM (null = unassigned), joined / assigned, how
const ROWS: Row[] = [
  ['o-101', 'Pranav Bhatt', '9811401101', 'Delhi', 'UHNI', 'aggressive', 196000000, 'verified', 'client', 'rm-002', '2024-02-11', 'admin'],
  ['o-102', 'Shreya Gill', '9811401102', 'Chandigarh', 'HNI', 'moderate', 54200000, 'verified', 'client', 'rm-002', '2025-06-03', 'auto'],
  ['o-103', 'Naveen Reddy', '9848401103', 'Hyderabad', 'HNI', 'moderate', 38500000, 'verified', 'client', 'rm-003', '2024-09-20', 'auto'],
  ['o-104', 'Ankita Rao', '9845401104', 'Bengaluru', 'UHNI', 'moderate', 141000000, 'verified', 'client', 'rm-003', '2023-11-02', 'admin'],
  ['o-105', 'Rakesh Jhaveri', '9820401105', 'Mumbai', 'HNI', 'aggressive', 61700000, 'expiring', 'client', 'rm-004', '2025-01-15', 'auto'],
  ['o-106', 'Devika Nair', '9820401106', 'Mumbai', 'Emerging', 'moderate', 9600000, 'verified', 'client', 'rm-004', '2026-03-08', 'auto'],
  ['o-107', 'Tushar Kulkarni', '9823401107', 'Pune', 'HNI', 'conservative', 33300000, 'verified', 'client', 'rm-005', '2025-08-21', 'auto'],
  ['o-108', 'Aditya Sinha', '9831401108', 'Kolkata', 'HNI', 'aggressive', 0, 'verified', 'app', 'rm-002', '2026-11-25', 'auto'],
  ['o-109', 'Lavanya Krishnan', '9840401109', 'Chennai', 'HNI', 'moderate', 0, 'pending', 'app', 'rm-003', '2026-12-02', 'auto'],
  ['o-110', 'Harsh Mehra', '9824401110', 'Ahmedabad', 'UHNI', 'aggressive', 0, 'verified', 'app', 'rm-004', '2026-11-30', 'admin'],
  // New sign-ups the automatic rules couldn't place (no RM in their city, or every RM there is full)
  ['o-111', 'Gurpreet Sandhu', '9815401111', 'Amritsar', 'HNI', 'moderate', 0, 'verified', 'app', null, '2026-12-08', 'auto'],
  ['o-112', 'Rhea D’Souza', '9822401112', 'Goa', 'HNI', 'aggressive', 0, 'verified', 'app', null, '2026-12-07', 'auto'],
  ['o-113', 'Vikram Choksi', '9825401113', 'Vadodara', 'UHNI', 'moderate', 0, 'verified', 'app', null, '2026-12-06', 'auto'],
  ['o-114', 'Sana Mirza', '9849401114', 'Hyderabad', 'Emerging', 'aggressive', 0, 'pending', 'app', null, '2026-12-08', 'auto'],
  ['o-115', 'Omkar Joshi', '9823401115', 'Nashik', 'HNI', 'conservative', 0, 'verified', 'app', null, '2026-12-05', 'auto'],
]

const emailOf = (name: string) => name.toLowerCase().replace(/[^a-z ]/g, '').split(' ').join('.') + '@example.com'

export const ORG_CUSTOMERS: Client[] = ROWS.map(([id, name, mobile, city, segment, riskProfile, aum, kyc, stage, rmId, date, how]) => ({
  id,
  name,
  mobile,
  email: emailOf(name),
  city,
  segment,
  riskProfile,
  aum,
  kyc,
  accredited: segment === 'UHNI',
  stage,
  rmId: rmId ?? undefined,
  assignedAt: date,
  assignedBy: how,
  joinedAt: date,
  lastContact: rmId && stage === 'client' ? '2026-11-20' : undefined,
}))

/** How many customers each RM looks after beyond this demo's own book (the other RMs' fuller books) */
export const OTHER_BOOK_SIZE: Record<string, number> = { 'rm-002': 61, 'rm-003': 54, 'rm-004': 77, 'rm-005': 38 }
