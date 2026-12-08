/**
 * Fictional clients and leads in the RM's book. Names, numbers and emails are
 * made up; this demo is public on GitHub Pages.
 * AUM here is a placeholder until the Customers module adds holdings that sum to it.
 */
import type { Client, KycStatus, RiskProfile, Segment } from '@/types/client'

type Row = [string, string, string, string, Segment, RiskProfile, number, KycStatus, boolean, string, 'client' | 'lead']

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
  ['c-031', 'Ananya Ghosh', '9830221331', 'Kolkata', 'Emerging', 'aggressive', 0, 'pending', false, '2026-12-03', 'lead'],
  ['c-032', 'Vikrant Saxena', '9810232432', 'Gurugram', 'HNI', 'moderate', 0, 'pending', false, '2026-12-05', 'lead'],
  ['c-033', 'Radhika Pillai', '9847243533', 'Kochi', 'HNI', 'conservative', 0, 'pending', false, '2026-11-29', 'lead'],
  ['c-034', 'Kunal Arora', '9815254634', 'Ludhiana', 'UHNI', 'aggressive', 0, 'pending', false, '2026-12-06', 'lead'],
  ['c-035', 'Neha Bansal', '9811265735', 'Delhi', 'HNI', 'moderate', 0, 'pending', false, '2026-11-27', 'lead'],
  ['c-036', 'Suresh Hegde', '9844276836', 'Bengaluru', 'HNI', 'conservative', 0, 'pending', false, '2026-12-02', 'lead'],
  ['c-037', 'Tara Fernandes', '9822287937', 'Goa', 'Emerging', 'moderate', 0, 'pending', false, '2026-11-23', 'lead'],
  ['c-038', 'Imran Qadri', '9849298038', 'Hyderabad', 'HNI', 'aggressive', 0, 'pending', false, '2026-12-04', 'lead'],
  ['c-039', 'Pallavi Deshmukh', '9823309139', 'Nagpur', 'HNI', 'moderate', 0, 'pending', false, '2026-11-26', 'lead'],
  ['c-040', 'Abhinav Tiwari', '9839310240', 'Varanasi', 'Emerging', 'aggressive', 0, 'pending', false, '2026-12-01', 'lead'],
]

const emailOf = (name: string) => name.toLowerCase().replace(/[^a-z ]/g, '').split(' ').join('.') + '@example.com'

export const CLIENTS: Client[] = ROWS.map(([id, name, mobile, city, segment, riskProfile, aum, kyc, accredited, lastContact, stage]) => ({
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
  lastContact,
  stage,
}))

/** Where Mumbai clients live, for travel time to in-person meetings. Out-of-town clients meet at the office. */
export const HOME_AREA: Record<string, string> = {
  'c-001': 'Malabar Hill',
  'c-014': 'Bandra West',
  'c-018': 'Powai',
}
