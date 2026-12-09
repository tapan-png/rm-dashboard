import { CURRENT_USER } from '@/mocks/currentUser'
import { ROLES } from '@/lib/roles'
import type { RmProfile, SignInMethod, UserRole } from '@/types/user'

/**
 * Fake auth. There is no backend: signing in only stores a flag in
 * localStorage, and profile edits are kept there too.
 */
const SESSION_KEY = 'rm-dashboard:session'
const PROFILE_KEY = 'rm-dashboard:profile'

interface Session {
  signedInAt: string
  method: SignInMethod
}

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage unavailable (private mode): the session just won't persist.
  }
}

// Cached snapshots so useSyncExternalStore gets stable references.
let sessionCache = read<Session>(SESSION_KEY)
const saved = read<Partial<RmProfile>>(PROFILE_KEY) ?? {}
// Older saves may hold a role that no longer exists
if (saved.role && !(saved.role in ROLES)) delete saved.role
let profileCache: RmProfile = withRole({ ...CURRENT_USER, ...saved })

function withRole(p: RmProfile): RmProfile {
  return { ...p, designation: ROLES[p.role].designation }
}

function saveProfile(fields: Partial<RmProfile>) {
  write(PROFILE_KEY, { ...read<Partial<RmProfile>>(PROFILE_KEY), ...fields })
}

export function subscribeAuth(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const getSession = () => sessionCache
export const getProfile = () => profileCache

export async function signIn(method: SignInMethod): Promise<RmProfile> {
  await delay()
  sessionCache = { signedInAt: new Date().toISOString(), method }
  write(SESSION_KEY, sessionCache)
  notify()
  return profileCache
}

export async function signOut(): Promise<void> {
  await delay()
  sessionCache = null
  write(SESSION_KEY, null)
  notify()
}

/** Sends a mock OTP. Any 6-digit code is accepted by `signIn`. */
export async function requestOtp(email: string): Promise<{ sentTo: string }> {
  await delay()
  return { sentTo: email }
}

export async function updateMobile(mobile: string): Promise<RmProfile> {
  await delay()
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    throw new Error('Enter a valid 10-digit Indian mobile number.')
  }
  profileCache = { ...profileCache, mobile }
  saveProfile({ mobile })
  notify()
  return profileCache
}

/** Demo only: see the dashboard as an Associate RM, RM, Senior RM or Admin */
export function switchRole(role: UserRole): RmProfile {
  profileCache = withRole({ ...profileCache, role })
  saveProfile({ role })
  notify()
  return profileCache
}
