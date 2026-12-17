import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowUpDown, Ban, KeyRound, MoreHorizontal, Pencil, RotateCcw, Search, SearchX, Send, UserPlus, UserX } from 'lucide-react'
import { toast } from 'sonner'
import { acceptInvite, bookSize, getUsers, hasBook, inviteExpired, lastLogin, reactivateUser, resendInvite, revokeInvite, signOutEverywhere, UserError } from '@/api/users'
import { KpiCard } from '@/components/shared/KpiCard'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAuth } from '@/hooks/useAuth'
import { ROLE_ORDER, ROLES } from '@/lib/roles'
import { cn } from '@/lib/utils'
import type { TeamUser } from '@/types/user'
import { Avatar, RoleTag, SeenText, StatusPill, statusOf } from './bits'
import { UserDialog, type DialogKind } from './UserDialogs'
import { UserSheet, type QuickAction } from './UserSheet'

type View = 'current' | 'active' | 'invited' | 'suspended' | 'removed'
type SortKey = 'name' | 'role' | 'seen' | 'book'

const VIEWS: { id: View; label: string; match: (u: TeamUser) => boolean }[] = [
  { id: 'current', label: 'Everyone', match: (u) => u.status !== 'removed' },
  { id: 'active', label: 'Active', match: (u) => u.status === 'active' },
  { id: 'invited', label: 'Invited', match: (u) => u.status === 'invited' },
  { id: 'suspended', label: 'Suspended', match: (u) => u.status === 'suspended' },
  { id: 'removed', label: 'Access removed', match: (u) => u.status === 'removed' },
]

/** User Management (admins): invite people, set roles, manage sign-in and take access away */
export function UserManagement() {
  const { profile } = useAuth()
  const [users, setUsers] = useState<TeamUser[] | null>(null)
  const [error, setError] = useState(false)
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [role, setRole] = useState('all')
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'seen', desc: true })
  const [dialog, setDialog] = useState<DialogKind | null>(null)
  const [dialogUser, setDialogUser] = useState<string | null>(null)

  const view = (VIEWS.find((v) => v.id === params.get('view'))?.id ?? 'current') as View
  const openId = params.get('user')
  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const load = useCallback(() => {
    setError(false)
    getUsers()
      .then(setUsers)
      .catch(() => setError(true))
  }, [])
  useEffect(load, [load])

  const now = new Date()
  const rows = useMemo(() => {
    if (!users) return []
    const query = q.trim().toLowerCase()
    const match = VIEWS.find((v) => v.id === view)!.match
    const seen = (u: TeamUser) => (lastLogin(u) ? new Date(lastLogin(u).at).getTime() : u.status === 'invited' ? -1 : -2)
    const val = (u: TeamUser): string | number => (sort.key === 'name' ? u.name : sort.key === 'role' ? ROLE_ORDER.indexOf(u.role) : sort.key === 'book' ? (hasBook(u.role) ? bookSize(u) : -1) : seen(u))
    return users
      .filter((u) => match(u) && (role === 'all' || u.role === role) && (!query || `${u.name} ${u.email} ${u.branch} ${u.employeeId}`.toLowerCase().includes(query)))
      .sort((a, b) => {
        const x = val(a)
        const y = val(b)
        const c = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)
        return sort.desc ? -c : c
      })
  }, [users, q, role, view, sort])

  const count = (v: View) => users?.filter(VIEWS.find((x) => x.id === v)!.match).length ?? 0
  const active = users?.filter((u) => u.status === 'active') ?? []
  const invited = users?.filter((u) => u.status === 'invited') ?? []
  const expired = invited.filter((u) => inviteExpired(u, now)).length
  const dormant = active.filter((u) => statusOf(u, now) === 'dormant')
  const today = active.filter((u) => lastLogin(u) && now.getTime() - new Date(lastLogin(u).at).getTime() < 86400e3).length

  const openUser = users?.find((u) => u.id === openId) ?? null
  const target = users?.find((u) => u.id === (dialogUser ?? openId)) ?? undefined
  const isSelf = (u?: TeamUser) => !!u && u.id === profile.id

  const openDialog = (k: DialogKind, u?: TeamUser) => {
    setDialogUser(u?.id ?? null)
    setDialog(k)
  }

  const quick = async (a: QuickAction, u: TeamUser) => {
    const by = profile.name
    try {
      if (a === 'resend') {
        await resendInvite(u.id, by)
        toast.success(`New invite sent to ${u.email}. It lasts 7 days.`)
      } else if (a === 'revoke') {
        await revokeInvite(u.id, by)
        toast.success(`Invite to ${u.name} revoked`)
      } else if (a === 'accept') {
        await acceptInvite(u.id)
        toast.success(`${u.name} accepted the invite and signed in (demo)`)
      } else if (a === 'reactivate') {
        await reactivateUser(u.id, by)
        toast.success(`${u.name} can sign in again`)
      } else {
        await signOutEverywhere(u.id, by)
        toast.success(`${u.name} is signed out of every device`)
      }
      load()
    } catch (e) {
      toast.error(e instanceof UserError ? e.message : 'Couldn’t save. Try again.')
    }
  }

  const sortBy = (key: SortKey) => setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== 'name' && key !== 'role' }))

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="User Management"
        description="Who can use the RM dashboard, what their role lets them do, and how they sign in."
        actions={
          <Button onClick={() => openDialog('invite')}>
            <UserPlus />
            Invite user
          </Button>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Active users" value={active.length} sub={`${today} signed in the last 24 hours`} loading={!users} onClick={() => setParam('view', 'active')} active={view === 'active'} />
        <KpiCard
          label="Invited, not registered"
          value={invited.length}
          sub={expired ? `${expired} invite${expired === 1 ? '' : 's'} expired` : 'All invites still open'}
          tone={expired ? 'warn' : undefined}
          loading={!users}
          onClick={() => setParam('view', 'invited')}
          active={view === 'invited'}
        />
        <KpiCard label="Not signed in for 14 days" value={dormant.length} sub={dormant.length ? dormant.map((u) => u.name.split(' ')[0]).join(', ') : 'Everyone is signing in'} loading={!users} />
        <KpiCard label="Suspended" value={count('suspended')} sub={`${count('removed')} with access removed`} loading={!users} onClick={() => setParam('view', 'suspended')} active={view === 'suspended'} />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Status">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={view === v.id}
              onClick={() => setParam('view', v.id === 'current' ? null : v.id)}
              className={cn('inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors', view === v.id ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-ink-700 hover:bg-muted')}
            >
              {v.label}
              <span className={cn('text-xs tabular-nums', view === v.id ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{count(v.id)}</span>
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="relative w-56">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email or branch" className="pl-8" aria-label="Search users" />
          </div>
          <Select value={role} onValueChange={setRole}>
            <SelectTrigger className="w-44" aria-label="Role">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Every role</SelectItem>
              {ROLE_ORDER.map((r) => (
                <SelectItem key={r} value={r}>
                  {ROLES[r].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {error ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border py-16 text-center">
          <p className="text-sm font-medium">Couldn’t load users</p>
          <Button variant="outline" onClick={load}>
            Try again
          </Button>
        </div>
      ) : !users ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading users">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : !rows.length ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border py-16 text-center">
          <SearchX className="size-6 text-muted-foreground" aria-hidden />
          <p className="text-sm font-medium">No users match</p>
          <p className="text-sm text-muted-foreground">Try another status or role, or clear the search.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <SortHead label="User" k="name" sort={sort} onSort={sortBy} />
                <SortHead label="Role" k="role" sort={sort} onSort={sortBy} />
                <TableHead>Branch</TableHead>
                <SortHead label="Customers" k="book" sort={sort} onSort={sortBy} right />
                <TableHead>Status</TableHead>
                <SortHead label="Last signed in" k="seen" sort={sort} onSort={sortBy} />
                <TableHead className="w-10">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((u) => (
                <TableRow key={u.id} className={cn('cursor-pointer', u.status === 'removed' && 'text-muted-foreground')} onClick={() => setParam('user', u.id)}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar name={u.name} muted={u.status === 'removed' || u.status === 'invited'} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {u.name}
                          {isSelf(u) && <span className="ml-1 text-xs font-normal text-muted-foreground">(you)</span>}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <RoleTag role={u.role} />
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">{u.branch}</TableCell>
                  <TableCell className="text-right tabular-nums">{hasBook(u.role) && u.status !== 'invited' ? bookSize(u) : <span className="text-muted-foreground">–</span>}</TableCell>
                  <TableCell>
                    <StatusPill u={u} />
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    <SeenText u={u} />
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <RowMenu u={u} self={isSelf(u)} onDialog={(k) => openDialog(k, u)} onQuick={(a) => quick(a, u)} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Billions has no passwords: people sign in with Google or an email OTP. Invites last 7 days. Active users who haven’t signed in for 14 days are flagged.
      </p>

      <UserSheet user={openUser} self={isSelf(openUser ?? undefined)} onClose={() => setParam('user', null)} onDialog={(k) => openDialog(k, openUser ?? undefined)} onQuick={(a) => openUser && quick(a, openUser)} />
      <UserDialog
        kind={dialog}
        user={target}
        users={users ?? []}
        me={profile.name}
        onClose={() => {
          setDialog(null)
          setDialogUser(null)
        }}
        onSaved={load}
      />
    </div>
  )
}

function SortHead({ label, k, sort, onSort, right }: { label: string; k: SortKey; sort: { key: SortKey; desc: boolean }; onSort: (k: SortKey) => void; right?: boolean }) {
  const on = sort.key === k
  return (
    <TableHead className={cn(right && 'text-right')} aria-sort={on ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
      <button type="button" onClick={() => onSort(k)} className={cn('inline-flex items-center gap-1 hover:text-foreground', on && 'text-foreground')}>
        {label}
        <ArrowUpDown className="size-3.5 opacity-60" aria-hidden />
      </button>
    </TableHead>
  )
}

function RowMenu({ u, self, onDialog, onQuick }: { u: TeamUser; self: boolean; onDialog: (k: DialogKind) => void; onQuick: (a: QuickAction) => void }) {
  if (u.status === 'removed') return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${u.name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {u.status === 'invited' ? (
          <>
            <DropdownMenuItem onSelect={() => onQuick('resend')}>
              <Send />
              {inviteExpired(u) ? 'Send a new invite' : 'Resend invite'}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onDialog('edit')}>
              <Pencil />
              Edit
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => onQuick('revoke')}>
              <UserX />
              Revoke invite
            </DropdownMenuItem>
          </>
        ) : (
          <>
            <DropdownMenuItem onSelect={() => onDialog('edit')}>
              <Pencil />
              Edit role and details
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onDialog('login')}>
              <KeyRound />
              Update sign-in
            </DropdownMenuItem>
            {u.status === 'suspended' ? (
              <DropdownMenuItem onSelect={() => onQuick('reactivate')}>
                <RotateCcw />
                Restore access
              </DropdownMenuItem>
            ) : (
              !self && (
                <DropdownMenuItem onSelect={() => onDialog('suspend')}>
                  <Ban />
                  Suspend
                </DropdownMenuItem>
              )
            )}
            {!self && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => onDialog('remove')}>
                  <UserX />
                  Remove access
                </DropdownMenuItem>
              </>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
