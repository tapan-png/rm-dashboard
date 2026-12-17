/**
 * User Management (admin): who can use the RM dashboard, their role, how they
 * sign in, and whether they still have access. Saved to localStorage.
 */
import { addDays, isAfter } from 'date-fns'
import { allCustomers, read, write } from '@/api/customerStore'
import { assignRm } from '@/api/customers'
import { ROLES } from '@/lib/roles'
import { INVITE_DAYS, SEED_USERS } from '@/mocks/users'
import { OTHER_BOOK_SIZE, TEAM } from '@/mocks/team'
import type { NewUser, SignInMethod, TeamUser, UserRole } from '@/types/user'

const KEY = 'rm-dashboard:users'
const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

function load(): TeamUser[] {
  return read<TeamUser[] | null>(KEY, null) ?? SEED_USERS
}
function save(users: TeamUser[]) {
  write(KEY, users)
}

export async function getUsers(): Promise<TeamUser[]> {
  await delay()
  return load()
}

/** Forget every change made in User Management */
export function resetUsers() {
  localStorage.removeItem(KEY)
}

/* ---------- Derived state ---------- */

export const inviteExpiresAt = (u: TeamUser) => addDays(new Date(u.invitedAt), INVITE_DAYS)
export const inviteExpired = (u: TeamUser, now = new Date()) => u.status === 'invited' && isAfter(now, inviteExpiresAt(u))
export const lastLogin = (u: TeamUser) => u.logins[0]

/** Roles that look after customers */
export const RM_ROLES: UserRole[] = ['associate-rm', 'rm', 'senior-rm', 'admin']
export const hasBook = (role: UserRole) => RM_ROLES.includes(role)

/** Customers this user looks after (the demo's customers plus the rest of their book) */
export function bookSize(u: TeamUser): number {
  const here = allCustomers().filter((c) => c.rmId === u.id && c.stage !== 'lead').length
  return here + (u.status === 'removed' ? 0 : (OTHER_BOOK_SIZE[u.id] ?? 0))
}
/** Customers that would need a new RM if this user lost access */
export const customersOf = (u: TeamUser) => allCustomers().filter((c) => c.rmId === u.id)

/** RMs a book can be handed to: active, with a book, and on the customer team */
export function handoverTargets(users: TeamUser[], except: string) {
  return users.filter((u) => u.id !== except && u.status === 'active' && hasBook(u.role) && TEAM.some((m) => m.id === u.id))
}

/* ---------- Changes ---------- */

export class UserError extends Error {}

function update(id: string, by: string, text: string, patch: (u: TeamUser) => Partial<TeamUser>): TeamUser {
  const users = load()
  const i = users.findIndex((u) => u.id === id)
  if (i < 0) throw new UserError('That user no longer exists.')
  const u = users[i]
  const next = { ...u, ...patch(u), audit: [{ at: new Date().toISOString(), by, text }, ...u.audit] }
  users[i] = next
  save(users)
  return next
}

const activeAdmins = (users: TeamUser[]) => users.filter((u) => u.role === 'admin' && u.status === 'active')

/** Stops a change that would leave nobody able to run User Management */
function guardLastAdmin(id: string, losingAdmin: boolean) {
  if (!losingAdmin) return
  const admins = activeAdmins(load())
  if (admins.length === 1 && admins[0].id === id) throw new UserError('There must always be at least one active admin.')
}

export async function inviteUser(input: NewUser, by: string): Promise<TeamUser> {
  await delay()
  const users = load()
  const email = input.email.trim().toLowerCase()
  if (users.some((u) => u.email.toLowerCase() === email && u.status !== 'removed')) throw new UserError('Someone already has access with that email.')
  const now = new Date().toISOString()
  const user: TeamUser = {
    id: `u-${Date.now().toString(36)}`,
    ...input,
    name: input.name.trim(),
    email,
    status: 'invited',
    methods: ['google', 'otp'],
    invitedAt: now,
    invitedBy: by,
    logins: [],
    audit: [{ at: now, by, text: `Invited as ${ROLES[input.role].label}` }],
  }
  save([user, ...users])
  return user
}

export async function resendInvite(id: string, by: string) {
  await delay()
  return update(id, by, 'Invite sent again', () => ({ invitedAt: new Date().toISOString() }))
}

export async function revokeInvite(id: string, by: string) {
  await delay()
  return update(id, by, 'Invite revoked', () => ({ status: 'removed', statusNote: 'Invite revoked before they signed up' }))
}

/** Demo only: the invited user signs in for the first time */
export async function acceptInvite(id: string) {
  await delay()
  const now = new Date().toISOString()
  const u = load().find((x) => x.id === id)
  return update(id, u?.name ?? 'User', 'Accepted the invite and signed in', () => ({
    status: 'active',
    joinedAt: now,
    logins: [{ at: now, method: 'google', device: 'Chrome on Mac', place: 'Mumbai, IN' }],
  }))
}

export async function changeRole(id: string, role: UserRole, by: string) {
  await delay()
  const u = load().find((x) => x.id === id)
  if (!u) throw new UserError('That user no longer exists.')
  guardLastAdmin(id, u.role === 'admin' && role !== 'admin')
  if (hasBook(u.role) && !hasBook(role) && customersOf(u).length) throw new UserError(`${u.name} still looks after customers. Hand their book to another RM before making them Investment Committee.`)
  return update(id, by, `Role changed from ${ROLES[u.role].label} to ${ROLES[role].label}`, () => ({ role }))
}

export type DetailsPatch = Pick<TeamUser, 'name' | 'employeeId' | 'branch' | 'reportingManager' | 'arn' | 'euin'>

export async function updateDetails(id: string, patch: DetailsPatch, by: string) {
  await delay()
  return update(id, by, 'Profile details updated', () => patch)
}

export interface LoginPatch {
  email: string
  mobile: string
  methods: SignInMethod[]
}

/** Sign-in details. Changing the email or mobile signs them out everywhere. */
export async function updateLogin(id: string, patch: LoginPatch, by: string) {
  await delay()
  const users = load()
  const u = users.find((x) => x.id === id)
  if (!u) throw new UserError('That user no longer exists.')
  const email = patch.email.trim().toLowerCase()
  if (users.some((x) => x.id !== id && x.email.toLowerCase() === email && x.status !== 'removed')) throw new UserError('Someone else already signs in with that email.')
  if (!patch.methods.length) throw new UserError('Leave at least one way to sign in.')
  const parts = [
    email !== u.email && `email changed to ${email}`,
    patch.mobile !== u.mobile && `OTP mobile changed to ••••• ${patch.mobile.slice(-5)}`,
    patch.methods.join() !== u.methods.join() && `sign-in allowed with ${patch.methods.map((m) => (m === 'google' ? 'Google' : 'email OTP')).join(' and ')}`,
  ].filter(Boolean) as string[]
  if (!parts.length) return u
  const text = parts.join('; ')
  return update(id, by, text.charAt(0).toUpperCase() + text.slice(1) + (email !== u.email || patch.mobile !== u.mobile ? '. Signed out of every device' : ''), () => ({ email, mobile: patch.mobile, methods: patch.methods }))
}

export async function signOutEverywhere(id: string, by: string) {
  await delay()
  return update(id, by, 'Signed out of every device', () => ({}))
}

export async function suspendUser(id: string, note: string, by: string) {
  await delay()
  const u = load().find((x) => x.id === id)
  guardLastAdmin(id, u?.role === 'admin')
  return update(id, by, `Suspended${note.trim() ? `: ${note.trim()}` : ''}`, () => ({ status: 'suspended', statusNote: note.trim() || undefined }))
}

export async function reactivateUser(id: string, by: string) {
  await delay()
  return update(id, by, 'Access restored', () => ({ status: 'active', statusNote: undefined }))
}

/** Takes away access for good, handing any customers to another RM first */
export async function removeAccess(id: string, opts: { handoverTo?: string; note: string }, by: string) {
  await delay()
  const u = load().find((x) => x.id === id)
  if (!u) throw new UserError('That user no longer exists.')
  guardLastAdmin(id, u.role === 'admin')
  const book = customersOf(u)
  const total = bookSize(u)
  let note = opts.note.trim()
  if (book.length) {
    if (!opts.handoverTo) throw new UserError('Choose who takes over their customers.')
    await assignRm(book.map((c) => c.id), opts.handoverTo, by, note || `Handed over from ${u.name}`)
    const to = load().find((x) => x.id === opts.handoverTo)?.name
    note = `${note ? note + '. ' : ''}${total} customer${total === 1 ? '' : 's'} handed to ${to}`
  }
  return update(id, by, `Access removed${note ? `: ${note}` : ''}`, () => ({ status: 'removed', statusNote: note || undefined }))
}
