/**
 * Fictional customers in the RM's book: invested clients, app users not yet
 * invested, and leads. Names, numbers and emails are made up; this demo is
 * public on GitHub Pages. AUM is assets with Billions; src/mocks/portfolio.ts
 * splits it into holdings that add up to it exactly.
 */
import type { AssignedBy, Client, CustomerStage, KycStatus, LeadInfo, Relation, RiskProfile, Segment } from '@/types/client'

type Row = [string, string, string, string, Segment, RiskProfile, number, KycStatus, boolean, string, CustomerStage]

// id, name, mobile, city, segment, risk, aum (₹), kyc, accredited, last contact, stage
const ROWS: Row[] = [
  ['c-001', 'Aarav Malhotra', '9820011201', 'Mumbai', 'UHNI', 'aggressive', 182500000, 'verified', true, '2026-12-02', 'client'],
  ['c-002', 'Ishita Bose', '9830022302', 'Kolkata', 'HNI', 'moderate', 46200000, 'verified', false, '2026-11-28', 'client'],
  ['c-003', 'Rohan Deshpande', '9822033403', 'Pune', 'HNI', 'aggressive', 61800000, 'verified', false, '2026-12-04', 'client'],
  ['c-004', 'Meenakshi Iyer', '9840044504', 'Chennai', 'HNI', 'conservative', 38900000, 'expiring', false, '2026-11-19', 'client'],
  ['c-005', 'Kabir Sethi', '9810055605', 'Delhi', 'UHNI', 'aggressive', 254000000, 'verified', true, '2026-12-05', 'client'],
  ['c-006', 'Nandini Reddy', '9848066706', 'Hyderabad', 'HNI', 'moderate', 52700000, 'verified', false, '2026-11-30', 'client'],
  ['c-007', 'Vivek Agarwal', '9831077807', 'Kolkata', 'UHNI', 'moderate', 128400000, 'verified', true, '2026-12-01', 'client'],
  ['c-008', 'Tanvi Joshi', '9823088908', 'Pune', 'Emerging', 'aggressive', 8600000, 'verified', false, '2026-11-12', 'client'],
  ['c-009', 'Siddharth Rao', '9845099109', 'Bengaluru', 'HNI', 'aggressive', 73100000, 'verified', false, '2026-11-25', 'client'],
  ['c-010', 'Priya Nair', '9847010210', 'Kochi', 'HNI', 'conservative', 29400000, 'verified', false, '2026-10-02', 'client'],
  ['c-011', 'Arjun Kapoor', '9811021311', 'Gurugram', 'UHNI', 'aggressive', 211300000, 'verified', true, '2026-12-03', 'client'],
  ['c-012', 'Lakshmi Venkatesh', '9841032412', 'Chennai', 'HNI', 'moderate', 44800000, 'pending', false, '2026-11-08', 'client'],
  ['c-013', 'Harsh Vardhan', '9829043513', 'Jaipur', 'Emerging', 'moderate', 11200000, 'verified', false, '2026-11-21', 'client'],
  ['c-014', 'Zoya Khan', '9819054614', 'Mumbai', 'HNI', 'aggressive', 57600000, 'verified', false, '2026-12-06', 'client'],
  ['c-015', 'Anand Krishnan', '9844065715', 'Bengaluru', 'UHNI', 'moderate', 167900000, 'verified', true, '2026-11-27', 'client'],
  ['c-016', 'Ritika Chawla', '9815076816', 'Chandigarh', 'HNI', 'moderate', 33500000, 'expiring', false, '2026-11-15', 'client'],
  ['c-017', 'Manish Gupta', '9839087917', 'Lucknow', 'HNI', 'conservative', 41000000, 'verified', false, '2026-10-15', 'client'],
  ['c-018', 'Sneha Patil', '9822098018', 'Mumbai', 'Emerging', 'aggressive', 9800000, 'verified', false, '2026-12-02', 'client'],
  ['c-019', 'Farhan Siddiqui', '9849109119', 'Hyderabad', 'HNI', 'aggressive', 68200000, 'verified', false, '2026-11-29', 'client'],
  ['c-020', 'Deepa Menon', '9846110220', 'Thiruvananthapuram', 'HNI', 'moderate', 36700000, 'verified', false, '2026-10-20', 'client'],
  ['c-021', 'Gaurav Bhatia', '9812121321', 'Delhi', 'UHNI', 'aggressive', 143600000, 'verified', true, '2026-12-04', 'client'],
  ['c-022', 'Pooja Shetty', '9845132422', 'Mangaluru', 'HNI', 'moderate', 48300000, 'verified', false, '2026-11-26', 'client'],
  ['c-023', 'Nikhil Jain', '9828143523', 'Indore', 'Emerging', 'moderate', 12900000, 'verified', false, '2026-11-17', 'client'],
  ['c-024', 'Shalini Mathur', '9818154624', 'Noida', 'HNI', 'conservative', 27800000, 'expiring', false, '2026-09-24', 'client'],
  ['c-025', 'Rahul Choudhary', '9829165725', 'Jaipur', 'HNI', 'aggressive', 55100000, 'verified', false, '2026-12-01', 'client'],
  ['c-026', 'Aditi Kulkarni', '9823176826', 'Nashik', 'Emerging', 'moderate', 7400000, 'verified', false, '2026-11-22', 'client'],
  ['c-027', 'Sameer Kohli', '9811187927', 'Delhi', 'UHNI', 'moderate', 119800000, 'verified', true, '2026-10-26', 'client'],
  ['c-028', 'Kavya Srinivasan', '9840198028', 'Chennai', 'HNI', 'aggressive', 62400000, 'verified', false, '2026-12-05', 'client'],
  ['c-029', 'Yash Thakkar', '9824209129', 'Ahmedabad', 'HNI', 'aggressive', 49700000, 'verified', false, '2026-11-18', 'client'],
  ['c-030', 'Mehul Shah', '9825210230', 'Surat', 'UHNI', 'moderate', 158200000, 'verified', true, '2026-11-30', 'client'],
  // On the app but not invested through Billions yet
  ['c-031', 'Ananya Ghosh', '9830221331', 'Kolkata', 'Emerging', 'aggressive', 0, 'verified', false, '', 'app'],
  ['c-032', 'Vikrant Saxena', '9810232432', 'Gurugram', 'HNI', 'moderate', 0, 'verified', false, '', 'app'],
  ['c-033', 'Radhika Pillai', '9847243533', 'Kochi', 'HNI', 'conservative', 0, 'pending', false, '2026-11-29', 'app'],
  ['c-034', 'Kunal Arora', '9815254634', 'Ludhiana', 'UHNI', 'aggressive', 0, 'verified', true, '2026-12-06', 'app'],
  ['c-041', 'Rajat Mehra', '9811341141', 'Delhi', 'UHNI', 'moderate', 0, 'verified', false, '', 'app'],
  ['c-042', 'Sonal Agrawal', '9829352242', 'Jaipur', 'HNI', 'aggressive', 0, 'verified', false, '', 'app'],
  ['c-043', 'Dev Malhotra', '9819363343', 'Mumbai', 'Emerging', 'aggressive', 0, 'pending', false, '', 'app'],
  ['c-044', 'Fatima Sheikh', '9848374444', 'Hyderabad', 'HNI', 'moderate', 0, 'verified', false, '2026-11-20', 'app'],
  // Leads the RM added; not on the app until they verify their mobile
  ['c-035', 'Neha Bansal', '9811265735', 'Delhi', 'HNI', 'moderate', 0, 'pending', false, '2026-11-27', 'lead'],
  ['c-036', 'Suresh Hegde', '9844276836', 'Bengaluru', 'HNI', 'conservative', 0, 'pending', false, '2026-12-02', 'lead'],
  ['c-037', 'Tara Fernandes', '9822287937', 'Goa', 'Emerging', 'moderate', 0, 'pending', false, '', 'lead'],
  ['c-038', 'Imran Qadri', '9849298038', 'Hyderabad', 'HNI', 'aggressive', 0, 'pending', false, '2026-12-04', 'lead'],
  ['c-039', 'Pallavi Deshmukh', '9823309139', 'Nagpur', 'HNI', 'moderate', 0, 'pending', false, '', 'lead'],
  ['c-040', 'Abhinav Tiwari', '9839310240', 'Varanasi', 'Emerging', 'aggressive', 0, 'pending', false, '2026-12-01', 'lead'],
  ['c-053', 'Harini Raghavan', '9840385553', 'Chennai', 'UHNI', 'moderate', 0, 'pending', false, '2026-11-30', 'lead'],
  ['c-054', 'Varun Khanna', '9810396654', 'Delhi', 'HNI', 'aggressive', 0, 'pending', false, '', 'lead'],
  ['c-055', 'Meera Joshi', '9823407755', 'Pune', 'HNI', 'conservative', 0, 'pending', false, '2026-11-14', 'lead'],
  // Family members of existing clients
  ['c-045', 'Sunita Malhotra', '9820011245', 'Mumbai', 'HNI', 'moderate', 41500000, 'verified', false, '2026-11-18', 'client'],
  ['c-046', 'Aarav Malhotra HUF', '9820011246', 'Mumbai', 'HNI', 'moderate', 26800000, 'verified', false, '2026-11-18', 'client'],
  ['c-047', 'Vihaan Malhotra', '9820011247', 'Mumbai', 'Emerging', 'aggressive', 4200000, 'verified', false, '2026-11-18', 'client'],
  ['c-048', 'Rhea Sethi', '9810055648', 'Delhi', 'HNI', 'aggressive', 38600000, 'verified', false, '2026-11-22', 'client'],
  ['c-049', 'Lalitha Krishnan', '9844065749', 'Bengaluru', 'HNI', 'conservative', 22400000, 'verified', false, '2026-11-06', 'client'],
  ['c-050', 'Mehul Shah HUF', '9825210250', 'Surat', 'HNI', 'moderate', 31700000, 'verified', false, '2026-11-30', 'client'],
  ['c-051', 'Kinjal Shah', '9825210251', 'Surat', 'HNI', 'moderate', 0, 'verified', false, '', 'app'],
  ['c-052', 'Raghav Iyer', '9840044552', 'Chennai', 'Emerging', 'aggressive', 0, 'verified', false, '', 'app'],
  // Entities run by family offices
  ['c-056', 'Sethi Family Trust', '9810055656', 'Delhi', 'UHNI', 'moderate', 92500000, 'verified', true, '2026-11-22', 'client'],
  ['c-057', 'KS Ventures LLP', '9810055657', 'Delhi', 'HNI', 'aggressive', 48000000, 'verified', true, '2026-11-22', 'client'],
  ['c-058', 'Kapoor Holdings Pvt Ltd', '9811021358', 'Gurugram', 'UHNI', 'moderate', 135000000, 'verified', true, '2026-12-03', 'client'],
  ['c-059', 'Arjun Kapoor Family Trust', '9811021359', 'Gurugram', 'HNI', 'conservative', 64000000, 'verified', true, '2026-12-03', 'client'],
  ['c-060', 'Shah Textiles Pvt Ltd', '9825210260', 'Surat', 'HNI', 'conservative', 57500000, 'verified', false, '2026-11-30', 'client'],
]

const emailOf = (name: string) => name.toLowerCase().replace(/[^a-z ]/g, '').split(' ').join('.') + '@example.com'

/** Families, grouped as households. The first member listed is the head. */
export const HOUSEHOLDS: { id: string; name: string; members: [string, Relation][] }[] = [
  { id: 'h-malhotra', name: 'Malhotra family', members: [['c-001', 'self'], ['c-045', 'spouse'], ['c-046', 'huf'], ['c-047', 'child']] },
  { id: 'h-sethi', name: 'Sethi family', members: [['c-005', 'self'], ['c-048', 'spouse']] },
  { id: 'h-krishnan', name: 'Krishnan family', members: [['c-015', 'self'], ['c-049', 'parent']] },
  { id: 'h-shah', name: 'Shah family', members: [['c-030', 'self'], ['c-050', 'huf'], ['c-051', 'spouse']] },
  { id: 'h-iyer', name: 'Iyer family', members: [['c-004', 'self'], ['c-052', 'child']] },
]

/**
 * Single-family offices: a team (often a CIO) that runs a family's money across
 * people and entities, and usually approves every trade.
 */
export const FAMILY_OFFICES: {
  id: string
  name: string
  /** The family it serves */
  householdId?: string
  /** Customers it manages: family members and entities */
  members: string[]
  contact: { name: string; role: string; mobile: string; email: string }
  mandate: string[]
}[] = [
  {
    id: 'fo-sethi',
    name: 'Sethi Family Office',
    householdId: 'h-sethi',
    members: ['c-005', 'c-048', 'c-056', 'c-057'],
    contact: { name: 'Rohan Bhalla', role: 'Chief investment officer', mobile: '9810077001', email: 'rohan.bhalla@example.com' },
    mandate: ['The family office approves every trade', 'Consolidated report every month', 'No small caps in the trust'],
  },
  {
    id: 'fo-kapoor',
    name: 'Kapoor Capital',
    members: ['c-011', 'c-058', 'c-059'],
    contact: { name: 'Leena D’Mello', role: 'Head of investments', mobile: '9811077002', email: 'leena.dmello@example.com' },
    mandate: ['Trades over ₹50 L need the CIO’s sign-off', 'Quarterly review with the family', 'Private markets up to 25%'],
  },
  {
    id: 'fo-shah',
    name: 'Shah Family Office',
    householdId: 'h-shah',
    members: ['c-030', 'c-050', 'c-060'],
    contact: { name: 'Hiren Desai', role: 'Family CFO', mobile: '9825077003', email: 'hiren.desai@example.com' },
    mandate: ['Company treasury stays in debt and arbitrage', 'Consolidated report every quarter'],
  },
]

const ENTITIES: Record<string, Client['entity']> = { 'c-056': 'trust', 'c-057': 'llp', 'c-058': 'company', 'c-059': 'trust', 'c-060': 'company' }

/** Who referred whom (referred → referrer) */
const REFERRED_BY: Record<string, string> = {
  'c-009': 'c-003',
  'c-019': 'c-006',
  'c-028': 'c-015',
  'c-034': 'c-011',
  'c-035': 'c-021',
  'c-036': 'c-015',
  'c-038': 'c-019',
  'c-053': 'c-028',
  'c-054': 'c-005',
}

/** Pipeline details for leads. Dates are fixed around the demo's "today" of December 2026. */
const LEADS: Record<string, LeadInfo & { approxNetWorth: number }> = {
  'c-035': { stage: 'meeting', source: 'referral', createdAt: '2026-11-10', stageSince: '2026-11-27', nextAction: 'Walk through the moderate model portfolio', nextActionDate: '2026-12-11', inviteSentAt: '2026-11-10', approxNetWorth: 80000000 },
  'c-036': { stage: 'contacted', source: 'referral', createdAt: '2026-11-24', stageSince: '2026-12-02', nextAction: 'Send the FD and bond ladder note', nextActionDate: '2026-12-10', inviteSentAt: '2026-11-24', approxNetWorth: 45000000 },
  'c-037': { stage: 'new', source: 'event', createdAt: '2026-12-07', stageSince: '2026-12-07', nextAction: 'First call', nextActionDate: '2026-12-09', approxNetWorth: 12000000, notes: 'Met at the Goa investor evening.' },
  'c-038': { stage: 'meeting', source: 'referral', createdAt: '2026-11-02', stageSince: '2026-12-04', nextAction: 'Meeting at the office about PMS', nextActionDate: '2026-12-12', inviteSentAt: '2026-12-04', approxNetWorth: 150000000 },
  'c-039': { stage: 'new', source: 'inbound', createdAt: '2026-12-05', stageSince: '2026-12-05', nextAction: 'First call', nextActionDate: '2026-12-08', approxNetWorth: 30000000, notes: 'Asked about SIFs on the website.' },
  'c-040': { stage: 'contacted', source: 'network', createdAt: '2026-11-20', stageSince: '2026-12-01', nextAction: 'Follow up on app sign-up', nextActionDate: '2026-12-09', inviteSentAt: '2026-12-01', approxNetWorth: 9000000 },
  'c-053': { stage: 'contacted', source: 'referral', createdAt: '2026-11-25', stageSince: '2026-11-30', nextAction: 'Share private credit fund deck', nextActionDate: '2026-12-14', inviteSentAt: '2026-11-25', approxNetWorth: 350000000 },
  'c-054': { stage: 'new', source: 'referral', createdAt: '2026-12-08', stageSince: '2026-12-08', nextAction: 'First call', nextActionDate: '2026-12-10', approxNetWorth: 60000000 },
  'c-055': { stage: 'lost', source: 'network', createdAt: '2026-10-12', stageSince: '2026-11-14', inviteSentAt: '2026-10-20', lostReason: 'Staying with their bank’s wealth desk', approxNetWorth: 25000000 },
}

/** App users assigned recently: when and how */
const ASSIGNED: Record<string, [string, AssignedBy, string]> = {
  // id: [assigned on, by, joined the app on]
  'c-031': ['2026-12-07', 'auto', '2026-12-06'],
  'c-032': ['2026-12-08', 'admin', '2026-11-30'],
  'c-033': ['2026-11-21', 'auto', '2026-11-20'],
  'c-034': ['2026-11-12', 'self', '2026-11-12'],
  'c-041': ['2026-12-08', 'admin', '2026-10-02'],
  'c-042': ['2026-12-05', 'auto', '2026-12-04'],
  'c-043': ['2026-12-03', 'auto', '2026-12-02'],
  'c-044': ['2026-11-14', 'auto', '2026-11-13'],
  'c-051': ['2026-11-30', 'admin', '2026-11-28'],
  'c-052': ['2026-12-01', 'admin', '2026-11-29'],
}

const householdOf = new Map(HOUSEHOLDS.flatMap((h) => h.members.map(([id, relation]) => [id, { householdId: h.id, relation }] as const)))

export const CLIENTS: Client[] = ROWS.map(([id, name, mobile, city, segment, riskProfile, aum, kyc, accredited, lastContact, stage], i) => {
  const lead = LEADS[id]
  const assigned = ASSIGNED[id]
  // Invested clients joined over the last few years; the RM inherited most of them
  const joinedAt = assigned?.[2] ?? `${2021 + (i % 5)}-${String(1 + ((i * 5) % 12)).padStart(2, '0')}-${String(1 + ((i * 7) % 27)).padStart(2, '0')}`
  return {
    id,
    name,
    mobile,
    email: emailOf(name),
    city,
    segment,
    riskProfile,
    aum,
    kyc,
    accredited,
    lastContact: lastContact || undefined,
    stage,
    assignedAt: lead ? lead.createdAt : (assigned?.[0] ?? (joinedAt < '2023-04-12' ? '2023-04-12' : joinedAt)),
    assignedBy: lead ? 'self' : (assigned?.[1] ?? (i % 3 === 0 ? 'admin' : 'auto')),
    joinedAt: stage === 'lead' ? undefined : joinedAt,
    referredBy: REFERRED_BY[id],
    approxNetWorth: lead?.approxNetWorth,
    ...householdOf.get(id),
    rmId: 'rm-001',
    entity: ENTITIES[id],
    lead: lead ? (({ approxNetWorth: _nw, ...info }) => info)(lead) : undefined,
  }
})

/** Where Mumbai clients live, for travel time to in-person meetings. Out-of-town clients meet at the office. */
export const HOME_AREA: Record<string, string> = {
  'c-001': 'Malabar Hill',
  'c-014': 'Bandra West',
  'c-018': 'Powai',
}
