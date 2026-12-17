import { formatDistanceToNowStrict } from 'date-fns'
import { cn } from '@/lib/utils'
import { inviteExpired, inviteExpiresAt, lastLogin } from '@/api/users'
import { ROLES } from '@/lib/roles'
import type { SignInMethod, TeamUser, UserRole } from '@/types/user'

export const METHOD_LABEL: Record<SignInMethod, string> = { google: 'Google', otp: 'Email OTP' }

export const ago = (iso: string) => formatDistanceToNowStrict(new Date(iso), { addSuffix: true })

export type StatusKey = 'active' | 'dormant' | 'invited' | 'expired' | 'suspended' | 'removed'

/** Active users who haven't signed in for two weeks show as dormant */
export function statusOf(u: TeamUser, now = new Date()): StatusKey {
  if (u.status === 'invited') return inviteExpired(u, now) ? 'expired' : 'invited'
  if (u.status === 'active') {
    const last = lastLogin(u)
    return last && now.getTime() - new Date(last.at).getTime() > 14 * 86400e3 ? 'dormant' : 'active'
  }
  return u.status
}

const STATUS: Record<StatusKey, { label: string; tone: string }> = {
  active: { label: 'Active', tone: 'bg-positive-100 text-positive-900' },
  dormant: { label: 'Not signed in lately', tone: 'bg-caution-100 text-caution-1000' },
  invited: { label: 'Invited · not registered', tone: 'bg-brand-100 text-brand-900' },
  expired: { label: 'Invite expired', tone: 'bg-negative-100 text-negative-800' },
  suspended: { label: 'Suspended', tone: 'bg-caution-100 text-caution-1000' },
  removed: { label: 'Access removed', tone: 'bg-muted text-muted-foreground' },
}

export function StatusPill({ u, className }: { u: TeamUser; className?: string }) {
  const s = STATUS[statusOf(u)]
  return <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', s.tone, className)}>{s.label}</span>
}

export function RoleTag({ role }: { role: UserRole }) {
  return (
    <span className={cn('inline-flex items-center rounded-md border px-1.5 py-0.5 text-xs whitespace-nowrap', role === 'admin' ? 'border-brand-300 bg-brand-50 text-brand-900' : role === 'ic' ? 'border-ink-300 bg-secondary text-ink-900' : 'text-ink-700')}>
      {ROLES[role].label}
    </span>
  )
}

/** "2 hours ago · Google" or the invite state */
export function SeenText({ u }: { u: TeamUser }) {
  const last = lastLogin(u)
  if (u.status === 'invited') {
    const exp = inviteExpiresAt(u)
    return <span className="text-muted-foreground">{inviteExpired(u) ? `Never signed in · invite lapsed ${ago(exp.toISOString())}` : `Never signed in · invite expires ${ago(exp.toISOString())}`}</span>
  }
  if (!last) return <span className="text-muted-foreground">Never</span>
  return (
    <span>
      {ago(last.at)}
      <span className="text-muted-foreground"> · {METHOD_LABEL[last.method]}</span>
    </span>
  )
}

export function initials(name: string) {
  return name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

export function Avatar({ name, muted }: { name: string; muted?: boolean }) {
  return (
    <span className={cn('inline-flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold', muted ? 'bg-muted text-muted-foreground' : 'bg-brand-100 text-brand-900')} aria-hidden>
      {initials(name)}
    </span>
  )
}
