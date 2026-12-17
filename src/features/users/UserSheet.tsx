import { format } from 'date-fns'
import { Link } from 'react-router-dom'
import { Ban, KeyRound, LogOut, Mail, Pencil, RotateCcw, Send, ShieldCheck, UserCheck, UserX } from 'lucide-react'
import { bookSize, hasBook, inviteExpired, inviteExpiresAt } from '@/api/users'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { formatCompactINR, formatMobile } from '@/lib/format'
import { ROLES } from '@/lib/roles'
import type { TeamUser } from '@/types/user'
import { ago, Avatar, METHOD_LABEL, RoleTag, StatusPill } from './bits'
import type { DialogKind } from './UserDialogs'

export type QuickAction = 'resend' | 'revoke' | 'accept' | 'reactivate' | 'signout'

const when = (iso: string) => format(new Date(iso), 'd MMM yyyy, h:mm a')

/** One user: what their role allows, how they sign in, their book and every change to their access */
export function UserSheet({
  user,
  self,
  onClose,
  onDialog,
  onQuick,
}: {
  user: TeamUser | null
  self: boolean
  onClose: () => void
  onDialog: (k: DialogKind) => void
  onQuick: (a: QuickAction) => void
}) {
  return (
    <Sheet open={!!user} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-lg">
        {user && <Body user={user} self={self} onDialog={onDialog} onQuick={onQuick} />}
      </SheetContent>
    </Sheet>
  )
}

function Body({ user: u, self, onDialog, onQuick }: { user: TeamUser; self: boolean; onDialog: (k: DialogKind) => void; onQuick: (a: QuickAction) => void }) {
  const role = ROLES[u.role]
  const book = hasBook(u.role) ? bookSize(u) : 0
  const live = u.status === 'active' || u.status === 'suspended'
  return (
    <div className="space-y-6 px-4 pb-8">
      <SheetHeader className="px-0">
        <div className="flex items-center gap-3">
          <Avatar name={u.name} muted={u.status === 'removed'} />
          <div className="min-w-0">
            <SheetTitle className="truncate">
              {u.name}
              {self && <span className="ml-1.5 text-sm font-normal text-muted-foreground">(you)</span>}
            </SheetTitle>
            <SheetDescription className="truncate">{u.email}</SheetDescription>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <RoleTag role={u.role} />
          <StatusPill u={u} />
        </div>
        {u.statusNote && u.status !== 'active' && <p className="mt-2 text-sm text-muted-foreground">{u.statusNote}</p>}
      </SheetHeader>

      {/* Actions for where they stand */}
      <div className="flex flex-wrap gap-2">
        {u.status === 'invited' && (
          <>
            <Button size="sm" onClick={() => onQuick('resend')}>
              <Send />
              {inviteExpired(u) ? 'Send a new invite' : 'Resend invite'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => onDialog('edit')}>
              <Pencil />
              Edit
            </Button>
            <Button size="sm" variant="outline" onClick={() => onQuick('revoke')}>
              <UserX />
              Revoke invite
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onQuick('accept')}>
              <UserCheck />
              Accept invite (demo)
            </Button>
          </>
        )}
        {live && (
          <>
            <Button size="sm" variant="outline" onClick={() => onDialog('edit')}>
              <Pencil />
              Edit role and details
            </Button>
            <Button size="sm" variant="outline" onClick={() => onDialog('login')}>
              <KeyRound />
              Update sign-in
            </Button>
            {u.status === 'active' && (
              <Button size="sm" variant="outline" onClick={() => onQuick('signout')}>
                <LogOut />
                Sign out everywhere
              </Button>
            )}
            {u.status === 'suspended' ? (
              <Button size="sm" onClick={() => onQuick('reactivate')}>
                <RotateCcw />
                Restore access
              </Button>
            ) : (
              !self && (
                <Button size="sm" variant="outline" onClick={() => onDialog('suspend')}>
                  <Ban />
                  Suspend
                </Button>
              )
            )}
            {!self && (
              <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => onDialog('remove')}>
                <UserX />
                Remove access
              </Button>
            )}
          </>
        )}
      </div>

      <section className="space-y-2">
        <h3 className="flex items-center gap-1.5 text-base font-medium">
          <ShieldCheck className="size-4 text-brand-800" aria-hidden />
          What they can do
        </h3>
        <p className="text-sm text-ink-700">{role.summary}</p>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          {role.proposalLimit > 0 && <Item k="Proposal limit" v={formatCompactINR(role.proposalLimit)} />}
          <Item k="Sees" v={role.admin ? 'Every customer and User Management' : u.role === 'ic' ? 'Investment Committee queue' : 'Their own book'} />
        </dl>
      </section>

      <section className="space-y-2">
        <h3 className="text-base font-medium">Profile</h3>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <Item k="Employee ID" v={u.employeeId} />
          <Item k="Branch" v={u.branch} />
          <Item k="Reports to" v={u.reportingManager} />
          <Item k="Mobile" v={formatMobile(u.mobile)} />
          {u.arn && <Item k="ARN" v={u.arn} />}
          {u.euin && <Item k="EUIN" v={u.euin} />}
          <Item k="Invited" v={`${format(new Date(u.invitedAt), 'd MMM yyyy')} by ${u.invitedBy}`} />
          <Item k="Joined" v={u.joinedAt ? format(new Date(u.joinedAt), 'd MMM yyyy') : u.status === 'invited' ? `Not yet · invite ${inviteExpired(u) ? 'expired' : 'expires'} ${ago(inviteExpiresAt(u).toISOString())}` : '–'} />
        </dl>
      </section>

      {hasBook(u.role) && u.status !== 'invited' && (
        <section className="space-y-1">
          <h3 className="text-base font-medium">Book</h3>
          <p className="text-sm">
            {book ? (
              <>
                Looks after <span className="font-medium tabular-nums">{book}</span> customers.{' '}
                <Link to="/customers/all" className="text-brand-800 hover:underline">
                  Reassign on All Customers
                </Link>
              </>
            ) : (
              <span className="text-muted-foreground">No customers.</span>
            )}
          </p>
        </section>
      )}

      <section className="space-y-2">
        <h3 className="text-base font-medium">Sign-in</h3>
        <p className="flex items-center gap-1.5 text-sm text-ink-700">
          <Mail className="size-4 text-muted-foreground" aria-hidden />
          Allowed: {u.methods.map((m) => METHOD_LABEL[m]).join(' and ')}
        </p>
        {u.logins.length ? (
          <ul className="divide-y rounded-md border text-sm">
            {u.logins.slice(0, 6).map((l) => (
              <li key={l.at} className="flex items-center justify-between gap-3 px-3 py-2">
                <span>
                  {when(l.at)}
                  <span className="block text-xs text-muted-foreground">
                    {l.device} · {l.place}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">{METHOD_LABEL[l.method]}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{u.status === 'invited' ? 'Hasn’t signed in yet: they haven’t accepted the invite.' : 'No sign-ins recorded.'}</p>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-base font-medium">Access log</h3>
        <ol className="space-y-2.5 border-l pl-4">
          {u.audit.map((a, i) => (
            <li key={i} className="text-sm">
              <p>{a.text}</p>
              <p className="text-xs text-muted-foreground">
                {when(a.at)} · {a.by}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

function Item({ k, v }: { k: string; v: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{k}</dt>
      <dd className="truncate">{v}</dd>
    </div>
  )
}
