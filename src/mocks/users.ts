/**
 * Everyone with access to the RM dashboard, for User Management. The RMs match
 * the team in mocks/team.ts. Fictional throughout; the demo is public.
 */
import type { LoginEvent, SignInMethod, TeamUser, UserRole, UserStatus } from '@/types/user'

const DEVICES = ['Chrome on Mac', 'Chrome on Windows', 'Safari on iPhone', 'Edge on Windows']

/** A seeded run of sign-ins, most recent first: the newest is `hoursAgo` before 17 Dec 2026, 10:00 */
function logins(seed: number, hoursAgo: number, place: string, method: SignInMethod, count = 6): LoginEvent[] {
  const base = new Date('2026-12-17T10:00:00+05:30').getTime()
  return Array.from({ length: count }, (_, i) => ({
    at: new Date(base - (hoursAgo + i * (20 + ((seed * 7 + i * 13) % 30))) * 3600e3).toISOString(),
    method: i % 4 === 3 ? (method === 'google' ? 'otp' : 'google') : method,
    device: DEVICES[(seed + i) % DEVICES.length],
    place,
  }))
}

type Seed = [
  id: string,
  name: string,
  role: UserRole,
  status: UserStatus,
  email: string,
  mobile: string,
  employeeId: string,
  branch: string,
  manager: string,
  invitedAt: string,
  joinedAt: string | null,
  lastHoursAgo: number | null,
  method: SignInMethod,
  arn?: string,
  note?: string,
]

const SEEDS: Seed[] = [
  ['rm-001', 'Riya Kapoor', 'admin', 'active', 'riya.kapoor@billions.example', '9820012345', 'BLN-RM-0142', 'Mumbai, Lower Parel', 'Arjun Malhotra', '2023-04-05', '2023-04-12', 0.2, 'google', 'ARN-284519'],
  ['u-arjun', 'Arjun Malhotra', 'admin', 'active', 'arjun.malhotra@billions.example', '9820019001', 'BLN-HD-0007', 'Mumbai, Lower Parel', 'CEO office', '2022-11-01', '2022-11-02', 26, 'google'],
  ['rm-002', 'Kabir Anand', 'senior-rm', 'active', 'kabir.anand@billions.example', '9811019002', 'BLN-RM-0118', 'Delhi, Connaught Place', 'Arjun Malhotra', '2023-01-09', '2023-01-10', 3, 'google', 'ARN-271104'],
  ['rm-003', 'Meera Iyer', 'rm', 'active', 'meera.iyer@billions.example', '9845019003', 'BLN-RM-0155', 'Bengaluru, Indiranagar', 'Arjun Malhotra', '2023-07-17', '2023-07-18', 1.5, 'otp', 'ARN-290377'],
  ['rm-004', 'Sanjay Rao', 'senior-rm', 'active', 'sanjay.rao@billions.example', '9820019004', 'BLN-RM-0121', 'Mumbai, Lower Parel', 'Arjun Malhotra', '2023-02-01', '2023-02-01', 52, 'google', 'ARN-268930'],
  ['rm-005', 'Nisha Verma', 'associate-rm', 'active', 'nisha.verma@billions.example', '9823019005', 'BLN-RM-0187', 'Pune, Baner', 'Riya Kapoor', '2025-06-02', '2025-06-03', 6, 'otp', 'ARN-301822'],
  ['u-farah', 'Farah Siddiqui', 'ic', 'active', 'farah.siddiqui@billions.example', '9820019006', 'BLN-IC-0003', 'Mumbai, Lower Parel', 'CIO office', '2023-03-14', '2023-03-14', 20, 'google'],
  ['u-vikram', 'Vikram Shenoy', 'ic', 'active', 'vikram.shenoy@billions.example', '9845019007', 'BLN-IC-0005', 'Bengaluru, Indiranagar', 'CIO office', '2024-01-22', '2024-01-23', 140, 'google'],
  ['u-tanvi', 'Tanvi Bhosale', 'associate-rm', 'active', 'tanvi.bhosale@billions.example', '9822019008', 'BLN-RM-0203', 'Mumbai, Lower Parel', 'Riya Kapoor', '2026-11-24', '2026-11-26', 400, 'otp', 'ARN-315540'],
  ['u-rahul', 'Rahul Menon', 'rm', 'invited', 'rahul.menon@billions.example', '9847019009', 'BLN-RM-0211', 'Bengaluru, Indiranagar', 'Arjun Malhotra', '2026-12-15', null, null, 'google', 'ARN-318806'],
  ['u-ishaan', 'Ishaan Chawla', 'associate-rm', 'invited', 'ishaan.chawla@billions.example', '9811019010', 'BLN-RM-0209', 'Delhi, Connaught Place', 'Kabir Anand', '2026-12-02', null, null, 'otp'],
  ['u-pooja', 'Pooja Nair', 'rm', 'suspended', 'pooja.nair@billions.example', '9820019011', 'BLN-RM-0163', 'Mumbai, Lower Parel', 'Arjun Malhotra', '2024-05-06', '2024-05-07', 650, 'google', 'ARN-295511', 'On leave until Feb; access paused'],
  ['u-deepak', 'Deepak Sharma', 'rm', 'removed', 'deepak.sharma@billions.example', '9811019012', 'BLN-RM-0109', 'Delhi, Connaught Place', 'Arjun Malhotra', '2022-12-12', '2022-12-13', 1900, 'google', 'ARN-262217', 'Left Billions; book handed to Kabir Anand'],
]

const PLACE: Record<string, string> = { Mumbai: 'Mumbai, IN', Delhi: 'New Delhi, IN', Bengaluru: 'Bengaluru, IN', Pune: 'Pune, IN' }

export const SEED_USERS: TeamUser[] = SEEDS.map(([id, name, role, status, email, mobile, employeeId, branch, reportingManager, invitedAt, joinedAt, lastHoursAgo, method, arn, note], i) => ({
  id,
  name,
  role,
  status,
  email,
  mobile,
  employeeId,
  branch,
  reportingManager,
  arn,
  euin: arn ? 'E' + arn.slice(4) : undefined,
  methods: ['google', 'otp'],
  invitedAt: `${invitedAt}T10:00:00+05:30`,
  invitedBy: id === 'u-arjun' ? 'Billions HR' : role === 'associate-rm' && status !== 'active' ? 'Kabir Anand' : id === 'u-tanvi' || id === 'u-rahul' ? 'Riya Kapoor' : 'Arjun Malhotra',
  joinedAt: joinedAt ? `${joinedAt}T11:00:00+05:30` : undefined,
  logins: lastHoursAgo === null ? [] : logins(i + 1, lastHoursAgo, PLACE[branch.split(',')[0]] ?? 'Mumbai, IN', method),
  statusNote: note,
  audit: [
    { at: `${invitedAt}T10:00:00+05:30`, by: id === 'u-arjun' ? 'Billions HR' : 'Arjun Malhotra', text: `Invited as ${role === 'ic' ? 'Investment Committee' : role === 'associate-rm' ? 'Associate RM' : role === 'senior-rm' ? 'Senior RM' : role === 'admin' ? 'Admin' : 'RM'}` },
    ...(joinedAt ? [{ at: `${joinedAt}T11:00:00+05:30`, by: name, text: 'Accepted the invite and signed in' }] : []),
    ...(status === 'suspended' ? [{ at: '2026-12-01T09:30:00+05:30', by: 'Arjun Malhotra', text: `Suspended: ${note}` }] : []),
    ...(status === 'removed' ? [{ at: '2026-10-31T18:00:00+05:30', by: 'Arjun Malhotra', text: `Access removed: ${note}` }] : []),
  ].reverse(),
}))

/** Invites lapse if not accepted in this many days */
export const INVITE_DAYS = 7
