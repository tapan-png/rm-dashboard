import { useState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { bookSize, changeRole, customersOf, handoverTargets, hasBook, inviteUser, removeAccess, suspendUser, updateDetails, updateLogin, UserError } from '@/api/users'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { formatCompactINR } from '@/lib/format'
import { ROLE_ORDER, ROLES } from '@/lib/roles'
import type { SignInMethod, TeamUser, UserRole } from '@/types/user'
import { METHOD_LABEL } from './bits'

export type DialogKind = 'invite' | 'edit' | 'login' | 'suspend' | 'remove'

const BRANCHES = ['Mumbai, Lower Parel', 'Delhi, Connaught Place', 'Bengaluru, Indiranagar', 'Pune, Baner']
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Runs a change, toasts the result, and reports errors in the dialog */
function useRun(onDone: () => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true)
    setError('')
    try {
      await fn()
      toast.success(ok)
      onDone()
    } catch (e) {
      setError(e instanceof UserError ? e.message : 'Couldn’t save. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

function Footer({ busy, error, onCancel, label, disabled, destructive }: { busy: boolean; error: string; onCancel: () => void; label: string; disabled?: boolean; destructive?: boolean }) {
  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" variant={destructive ? 'destructive' : 'default'} disabled={busy || disabled}>
          {busy && <Loader2 className="animate-spin" />}
          {label}
        </Button>
      </DialogFooter>
    </>
  )
}

function RoleSelect({ value, onChange, id, locked }: { value: UserRole; onChange: (r: UserRole) => void; id: string; locked?: (r: UserRole) => boolean }) {
  return (
    <>
      <Select value={value} onValueChange={(v) => onChange(v as UserRole)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ROLE_ORDER.map((r) => (
            <SelectItem key={r} value={r} disabled={locked?.(r)}>
              {ROLES[r].label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="rounded-md bg-secondary px-3 py-2 text-xs text-ink-700">
        {ROLES[value].summary}
        {ROLES[value].proposalLimit > 0 && ` Proposal limit ${formatCompactINR(ROLES[value].proposalLimit)}.`}
      </p>
    </>
  )
}

/** Reports-to picker: active team members, keeping a current value that isn't one (e.g. CEO office) */
function ManagerSelect({ id, value, onChange, users, exclude }: { id: string; value: string; onChange: (v: string) => void; users: TeamUser[]; exclude?: string }) {
  const people = users.filter((u) => u.status === 'active' && u.name !== exclude && u.role !== 'associate-rm').sort((a, b) => ROLE_ORDER.indexOf(b.role) - ROLE_ORDER.indexOf(a.role) || a.name.localeCompare(b.name))
  const known = !value || people.some((u) => u.name === value)
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder="Choose a manager" />
      </SelectTrigger>
      <SelectContent>
        {!known && <SelectItem value={value}>{value}</SelectItem>}
        {people.map((u) => (
          <SelectItem key={u.id} value={u.name}>
            {u.name} <span className="text-muted-foreground">· {ROLES[u.role].label}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** One host for every User Management dialog */
export function UserDialog({ kind, user, users, me, onClose, onSaved }: { kind: DialogKind | null; user?: TeamUser; users: TeamUser[]; me: string; onClose: () => void; onSaved: () => void }) {
  const done = () => {
    onSaved()
    onClose()
  }
  return (
    <Dialog open={!!kind} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        {kind === 'invite' && <InviteBody users={users} me={me} onCancel={onClose} onDone={done} />}
        {kind === 'edit' && user && <EditBody key={user.id} user={user} users={users} me={me} onCancel={onClose} onDone={done} />}
        {kind === 'login' && user && <LoginBody key={user.id} user={user} me={me} onCancel={onClose} onDone={done} />}
        {kind === 'suspend' && user && <SuspendBody key={user.id} user={user} me={me} onCancel={onClose} onDone={done} />}
        {kind === 'remove' && user && <RemoveBody key={user.id} user={user} users={users} me={me} onCancel={onClose} onDone={done} />}
      </DialogContent>
    </Dialog>
  )
}

interface BodyProps {
  me: string
  onCancel: () => void
  onDone: () => void
}

function InviteBody({ users, me, onCancel, onDone }: BodyProps & { users: TeamUser[] }) {
  const [f, setF] = useState({ name: '', email: '', mobile: '', role: 'rm' as UserRole, branch: BRANCHES[0], reportingManager: me, employeeId: '', arn: '', euin: '' })
  const [tried, setTried] = useState(false)
  const { busy, error, run } = useRun(onDone)
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const needsArn = hasBook(f.role)
  const problems = {
    name: f.name.trim().length < 2 && 'Enter their full name',
    email: !EMAIL.test(f.email.trim()) && 'Enter a valid work email',
    mobile: !/^[6-9]\d{9}$/.test(f.mobile) && 'Enter a 10-digit mobile number',
    employeeId: !f.employeeId.trim() && 'Enter their employee ID',
    arn: needsArn && f.arn.trim() && !/^ARN-\d{5,6}$/.test(f.arn.trim()) && 'Use the format ARN-123456',
  }
  const bad = Object.values(problems).some(Boolean)
  const show = (k: keyof typeof problems) => tried && problems[k] && <p className="text-xs text-destructive">{problems[k]}</p>
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (bad) return
        run(
          () => inviteUser({ ...f, arn: needsArn ? f.arn.trim() || undefined : undefined, euin: needsArn ? f.euin.trim() || undefined : undefined }, me),
          `Invite sent to ${f.email.trim()}. They’ll show as invited until they sign in.`,
        )
      }}
    >
      <DialogHeader>
        <DialogTitle>Invite a user</DialogTitle>
        <DialogDescription>They get an email to sign in with Google or an email OTP. The invite lasts 7 days.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="iv-name" label="Full name">
          <Input id="iv-name" value={f.name} onChange={(e) => set('name')(e.target.value)} autoFocus />
          {show('name')}
        </Field>
        <Field id="iv-emp" label="Employee ID">
          <Input id="iv-emp" value={f.employeeId} onChange={(e) => set('employeeId')(e.target.value)} placeholder="BLN-RM-0000" />
          {show('employeeId')}
        </Field>
        <Field id="iv-email" label="Work email">
          <Input id="iv-email" type="email" value={f.email} onChange={(e) => set('email')(e.target.value)} placeholder="name@billions.example" />
          {show('email')}
        </Field>
        <Field id="iv-mobile" label="Mobile">
          <Input id="iv-mobile" inputMode="numeric" value={f.mobile} onChange={(e) => set('mobile')(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10 digits" />
          {show('mobile')}
        </Field>
      </div>
      <Field id="iv-role" label="Role">
        <RoleSelect id="iv-role" value={f.role} onChange={(r) => set('role')(r)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="iv-branch" label="Branch">
          <Select value={f.branch} onValueChange={set('branch')}>
            <SelectTrigger id="iv-branch" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {BRANCHES.map((b) => (
                <SelectItem key={b} value={b}>
                  {b}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="iv-mgr" label="Reports to">
          <ManagerSelect id="iv-mgr" value={f.reportingManager} onChange={set('reportingManager')} users={users} />
        </Field>
        {needsArn && (
          <>
            <Field id="iv-arn" label="ARN (optional)" hint="Needed before they can send forms to clients">
              <Input id="iv-arn" value={f.arn} onChange={(e) => set('arn')(e.target.value.toUpperCase())} placeholder="ARN-123456" />
              {show('arn')}
            </Field>
            <Field id="iv-euin" label="EUIN (optional)">
              <Input id="iv-euin" value={f.euin} onChange={(e) => set('euin')(e.target.value.toUpperCase())} placeholder="E123456" />
            </Field>
          </>
        )}
      </div>
      <Footer busy={busy} error={error} onCancel={onCancel} label="Send invite" />
    </form>
  )
}

function EditBody({ user, users, me, onCancel, onDone }: BodyProps & { user: TeamUser; users: TeamUser[] }) {
  const [role, setRole] = useState<UserRole>(user.role)
  const [f, setF] = useState({ name: user.name, employeeId: user.employeeId, branch: user.branch, reportingManager: user.reportingManager, arn: user.arn ?? '', euin: user.euin ?? '' })
  const { busy, error, run } = useRun(onDone)
  const self = user.name === me
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        run(async () => {
          if (role !== user.role) await changeRole(user.id, role, me)
          await updateDetails(user.id, { ...f, name: f.name.trim(), arn: f.arn.trim() || undefined, euin: f.euin.trim() || undefined }, me)
        }, `${f.name.trim()}’s details saved`)
      }}
    >
      <DialogHeader>
        <DialogTitle>Edit {user.name}</DialogTitle>
        <DialogDescription>Role and profile. Sign-in details are under Update sign-in.</DialogDescription>
      </DialogHeader>
      <Field id="ed-role" label="Role">
        <RoleSelect id="ed-role" value={role} onChange={setRole} locked={(r) => self && r !== 'admin'} />
        {self && <p className="text-xs text-muted-foreground">You can’t change your own role. Ask another admin.</p>}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="ed-name" label="Full name">
          <Input id="ed-name" value={f.name} onChange={(e) => set('name')(e.target.value)} />
        </Field>
        <Field id="ed-emp" label="Employee ID">
          <Input id="ed-emp" value={f.employeeId} onChange={(e) => set('employeeId')(e.target.value)} />
        </Field>
        <Field id="ed-branch" label="Branch">
          <Select value={f.branch} onValueChange={set('branch')}>
            <SelectTrigger id="ed-branch" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[...new Set([f.branch, ...BRANCHES])].map((b) => (
                <SelectItem key={b} value={b}>
                  {b}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="ed-mgr" label="Reports to">
          <ManagerSelect id="ed-mgr" value={f.reportingManager} onChange={set('reportingManager')} users={users} exclude={user.name} />
        </Field>
        {hasBook(role) && (
          <>
            <Field id="ed-arn" label="ARN">
              <Input id="ed-arn" value={f.arn} onChange={(e) => set('arn')(e.target.value.toUpperCase())} />
            </Field>
            <Field id="ed-euin" label="EUIN">
              <Input id="ed-euin" value={f.euin} onChange={(e) => set('euin')(e.target.value.toUpperCase())} />
            </Field>
          </>
        )}
      </div>
      <Footer busy={busy} error={error} onCancel={onCancel} label="Save changes" disabled={f.name.trim().length < 2} />
    </form>
  )
}

function LoginBody({ user, me, onCancel, onDone }: BodyProps & { user: TeamUser }) {
  const [email, setEmail] = useState(user.email)
  const [mobile, setMobile] = useState(user.mobile)
  const [methods, setMethods] = useState<SignInMethod[]>(user.methods)
  const { busy, error, run } = useRun(onDone)
  const changedId = email.trim().toLowerCase() !== user.email || mobile !== user.mobile
  const valid = EMAIL.test(email.trim()) && /^[6-9]\d{9}$/.test(mobile) && methods.length > 0
  const toggle = (m: SignInMethod, on: boolean) => setMethods((xs) => (on ? (['google', 'otp'] as SignInMethod[]).filter((x) => x === m || xs.includes(x)) : xs.filter((x) => x !== m)))
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        run(() => updateLogin(user.id, { email, mobile, methods }, me), `${user.name}’s sign-in updated`)
      }}
    >
      <DialogHeader>
        <DialogTitle>Update sign-in for {user.name}</DialogTitle>
        <DialogDescription>Billions has no passwords: people sign in with Google or a one-time code sent to their work email and mobile.</DialogDescription>
      </DialogHeader>
      <Field id="lg-email" label="Work email (their login)">
        <Input id="lg-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field id="lg-mobile" label="Mobile for OTP">
        <Input id="lg-mobile" inputMode="numeric" value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} />
      </Field>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">Allowed sign-in</legend>
        {(['google', 'otp'] as SignInMethod[]).map((m) => (
          <label key={m} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
            <span>
              {METHOD_LABEL[m]}
              <span className="block text-xs text-muted-foreground">{m === 'google' ? 'Single sign-on with their Billions Google account' : 'A 6-digit code to their work email, confirmed on mobile'}</span>
            </span>
            <Switch checked={methods.includes(m)} onCheckedChange={(on) => toggle(m, on)} aria-label={METHOD_LABEL[m]} />
          </label>
        ))}
        {!methods.length && <p className="text-xs text-destructive">Leave at least one way to sign in.</p>}
      </fieldset>
      {changedId && <p className="rounded-md bg-caution-100 px-3 py-2 text-xs text-caution-1000">Changing the email or mobile signs {user.name.split(' ')[0]} out of every device. They sign in again with the new details.</p>}
      <Footer busy={busy} error={error} onCancel={onCancel} label="Save sign-in" disabled={!valid} />
    </form>
  )
}

function SuspendBody({ user, me, onCancel, onDone }: BodyProps & { user: TeamUser }) {
  const [note, setNote] = useState('')
  const { busy, error, run } = useRun(onDone)
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        run(() => suspendUser(user.id, note, me), `${user.name} is suspended. Restore access any time.`)
      }}
    >
      <DialogHeader>
        <DialogTitle>Suspend {user.name}?</DialogTitle>
        <DialogDescription>They’re signed out and can’t sign in until you restore access. Their customers stay with them.</DialogDescription>
      </DialogHeader>
      <Field id="sp-note" label="Reason (optional)">
        <Textarea id="sp-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. On leave until February" rows={2} />
      </Field>
      <Footer busy={busy} error={error} onCancel={onCancel} label="Suspend" />
    </form>
  )
}

function RemoveBody({ user, users, me, onCancel, onDone }: BodyProps & { user: TeamUser; users: TeamUser[] }) {
  const book = customersOf(user)
  const targets = handoverTargets(users, user.id)
  const [to, setTo] = useState(targets[0]?.id ?? '')
  const [note, setNote] = useState('')
  const { busy, error, run } = useRun(onDone)
  const total = bookSize(user)
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        run(() => removeAccess(user.id, { handoverTo: book.length ? to : undefined, note }, me), book.length ? `${user.name}’s access removed and ${total} customers handed over` : `${user.name}’s access removed`)
      }}
    >
      <DialogHeader>
        <DialogTitle>Remove {user.name}’s access?</DialogTitle>
        <DialogDescription>They’re signed out and can’t sign in again. Their history stays in the audit log. To give access back later, send a new invite.</DialogDescription>
      </DialogHeader>
      {book.length > 0 && (
        <div className="space-y-3 rounded-md border p-3">
          <p className="text-sm">
            {user.name.split(' ')[0]} looks after <span className="font-medium tabular-nums">{total} customers</span>. Choose who takes them over: they’ll show as new in that RM’s clients, with your note.
          </p>
          <Field id="rm-to" label="Hand the book to">
            <Select value={to} onValueChange={setTo}>
              <SelectTrigger id="rm-to" className="w-full">
                <SelectValue placeholder="Choose an RM" />
              </SelectTrigger>
              <SelectContent>
                {targets.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name} · {ROLES[t.role].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      )}
      <Field id="rm-note" label={book.length ? 'Handover note for the new RM' : 'Reason (optional)'}>
        <Textarea id="rm-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder={book.length ? 'Anything the new RM should know' : 'e.g. Left Billions'} />
      </Field>
      <Footer busy={busy} error={error} onCancel={onCancel} label="Remove access" destructive disabled={book.length > 0 && !to} />
    </form>
  )
}
