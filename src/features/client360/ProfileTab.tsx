import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { addYears, format, getDaysInMonth, isBefore, parseISO } from 'date-fns'
import { Bell, Clock, FlaskConical, Loader2, Lock, Pencil, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import {
  allCustomers,
  cancelProfileChange,
  completeProfileChange,
  householdOf,
  nudgesOf,
  profileOf,
  requestProfileChange,
  saveNominees,
  sendNudge,
  updateProfile,
} from '@/api/customers'
import { customerById } from '@/api/customerStore'
import { anniversaryText } from '@/api/reminders'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatMobile, ordinal } from '@/lib/format'
import { cn } from '@/lib/utils'
import { SIPS } from '@/mocks/sips'
import { ASSIGNED_BY_LABEL, RELATION_LABEL, type Client } from '@/types/client'
import { GENDERS, INCOME_RANGES, MARITAL, OCCUPATIONS, RELATIONS, type ClientProfile, type Nominee, type PendingChange } from '@/types/profile'
import type { ClientCtx } from './Client360'
import { Section } from './bits'
import { RISK_LEVELS, RISK_QUESTIONS, RISK_VALID_YEARS } from './risk'
import { RiskFlow, RiskScale } from './RiskFlow'
import { PreferencesSection } from './PreferencesSection'

const KYC_LABEL: Record<Client['kyc'], string> = { verified: 'Verified', expiring: 'Expiring soon', pending: 'Not complete' }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/**
 * How each detail can be changed, as in the app:
 * - now: saved straight away
 * - client: the client confirms in the app (OTP, selfie, eSign)
 * - support: Dhan support updates it in 2–3 working days
 * - locked: fixed once the demat account is open
 */
type Mode = 'now' | 'client' | 'support' | 'locked'

interface FieldDef {
  key: keyof ClientProfile | 'mobile' | 'email'
  label: string
  value: string
  mode: Mode
  input?: 'text' | 'date' | 'select' | 'anniversary' | 'mobile' | 'email'
  options?: readonly string[]
  note?: string
}

export function ProfileTab({ client: c, now }: ClientCtx) {
  const p = profileOf(c)
  const [editing, setEditing] = useState<FieldDef | null>(null)
  const [risking, setRisking] = useState(false)
  const [nomineesOpen, setNomineesOpen] = useState(false)
  const demat = !!p.demat
  // Before the demat opens, identity details can still be changed; after, they're locked
  const identity: Mode = demat ? 'locked' : 'now'
  const home = householdOf(c)
  const referrer = c.referredBy ? customerById(c.referredBy) : undefined
  const referred = allCustomers().filter((x) => x.referredBy === c.id)
  const mandates = [...new Map(SIPS.filter((s) => s.clientId === c.id).map((s) => [s.mandate.bank + s.mandate.last4, s.mandate])).values()]
  const validTill = addYears(parseISO(p.risk.assessedAt), RISK_VALID_YEARS)
  const expired = isBefore(validTill, now)
  const pendingOf = (key: string) => p.pending.find((x) => x.field === key)

  const fields: FieldDef[] = [
    { key: 'displayName', label: 'Display name', value: p.displayName, mode: 'now', input: 'text', note: 'What the app calls them.' },
    { key: 'nameAsPerPan', label: 'Name as per PAN', value: p.nameAsPerPan, mode: 'locked' },
    { key: 'dob', label: 'Date of birth', value: format(parseISO(p.dob), 'd MMM yyyy'), mode: identity, input: 'date' },
    { key: 'mobile', label: 'Phone number', value: formatMobile(c.mobile), mode: 'client', input: 'mobile', note: 'They confirm in the app: email OTP, OTP on the new number, a selfie matched with KYC, and an Aadhaar eSign (₹50).' },
    { key: 'email', label: 'Email ID', value: c.email, mode: 'client', input: 'email', note: 'They confirm in the app: mobile OTP, OTP on the new email, a selfie matched with KYC, and an Aadhaar eSign (₹50).' },
    { key: 'pan', label: 'PAN', value: p.pan, mode: 'locked' },
    { key: 'gender', label: 'Gender', value: p.gender, mode: identity, input: 'select', options: GENDERS },
    { key: 'maritalStatus', label: 'Marital status', value: p.maritalStatus, mode: demat ? 'support' : 'now', input: 'select', options: MARITAL },
    { key: 'incomeRange', label: 'Income range', value: p.incomeRange, mode: 'client', input: 'select', options: INCOME_RANGES, note: 'They confirm with an OTP on their phone. Required as per SEBI guidelines.' },
    { key: 'occupation', label: 'Occupation', value: p.occupation, mode: demat ? 'support' : 'now', input: 'select', options: OCCUPATIONS },
    { key: 'address', label: 'Address', value: `${p.address.line1}, ${p.address.city} ${p.address.pincode}`, mode: 'support', input: 'text', note: 'Address changes need proof; support updates KYC in 2–3 working days.' },
  ]

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="Personal details" description={demat ? 'Name, date of birth, PAN and gender are locked now the demat account is open.' : 'Their demat isn’t open yet, so identity details can still be changed.'}>
        <dl className="divide-y text-sm">
          {fields.map((f) => (
            <FieldRow key={f.key} f={f} pending={pendingOf(f.key)} onEdit={() => setEditing(f)} />
          ))}
          <div className="flex items-center gap-3 py-2">
            <dt className="w-36 shrink-0 text-muted-foreground">Wedding anniversary</dt>
            <dd className="min-w-0 flex-1">
              {p.anniversary ? (
                <AnniversaryValue client={c} mmdd={p.anniversary} year={p.anniversaryYear} now={now} />
              ) : (
                <span className="text-muted-foreground">Not added</span>
              )}
            </dd>
            <Button size="sm" variant="ghost" onClick={() => setEditing({ key: 'anniversary', label: 'Wedding anniversary', value: p.anniversary ?? '', mode: 'now', input: 'anniversary', note: 'Only you see this. It shows on your calendar every year.' })}>
              {p.anniversary ? <Pencil /> : <Plus />}
              {p.anniversary ? 'Edit' : 'Add'}
            </Button>
          </div>
        </dl>
        <PendingList client={c} pending={p.pending} />
      </Section>

      <Section
        title="Risk profile"
        action={
          <Button size="sm" variant="outline" onClick={() => setRisking(true)}>
            <Pencil />
            Retake with them
          </Button>
        }
      >
        <p className="text-lg font-semibold">{RISK_LEVELS[p.risk.level].label}</p>
        <div className="my-2">
          <RiskScale level={p.risk.level} />
        </div>
        <p className="text-sm">{RISK_LEVELS[p.risk.level].meaning}</p>
        <p className={cn('mt-2 text-xs', expired ? 'text-destructive' : 'text-muted-foreground')}>
          Assessed on {format(parseISO(p.risk.assessedAt), 'd MMM yyyy')} {p.risk.by === 'rm' ? 'with you' : 'by them in the app'} · {expired ? 'expired on' : 'valid till'} {format(validTill, 'd MMM yyyy')}
          {expired && '. An expired profile blocks proposals.'}
        </p>
        <ul className="mt-3 divide-y text-sm">
          {RISK_QUESTIONS.map((q, i) => (
            <li key={q.id} className="flex justify-between gap-3 py-1.5">
              <span className="text-muted-foreground">{q.short}</span>
              <span className="text-right">{q.options[p.risk.answers[i]]?.label}</span>
            </li>
          ))}
        </ul>
        {expired && <NudgeButton client={c} kind="risk-profile" label="Nudge to retake in the app" />}
      </Section>

      <PreferencesSection client={c} />

      <Section
        title="Nominees"
        description="Up to 3; shares add up to 100%. Changes reach the depository in 2–3 working days."
        action={
          <Button size="sm" variant="outline" onClick={() => setNomineesOpen(true)}>
            <Pencil />
            {p.nominees.length ? 'Edit' : 'Add'}
          </Button>
        }
      >
        {p.nominees.length === 0 ? (
          <p className="text-sm text-muted-foreground">No nominee added.</p>
        ) : (
          <ul className="divide-y text-sm">
            {p.nominees.map((n) => (
              <li key={n.id} className="flex justify-between gap-3 py-2">
                <span>
                  {n.name}
                  <span className="block text-xs text-muted-foreground">
                    {n.relation} · born {format(parseISO(n.dob), 'd MMM yyyy')}
                  </span>
                </span>
                <span className="font-medium tabular-nums">{n.share}%</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="KYC and compliance">
        <Rows
          rows={[
            ['KYC', <span key="v" className={cn(c.kyc !== 'verified' && 'text-destructive')}>{KYC_LABEL[c.kyc]}</span>],
            ['Tax residency', p.residency],
            ['FATCA', p.fatca === 'Declared' ? 'Declared' : <span key="v" className="text-destructive">Not declared (needed before US stocks)</span>],
            ['Accredited investor', c.accredited ? 'Yes' : 'No'],
          ]}
        />
        {c.kyc !== 'verified' && <NudgeButton client={c} kind="finish-kyc" label="Nudge to finish KYC" />}
      </Section>

      <Section title="Demat details">
        {p.demat ? (
          <Rows
            rows={[
              ['Account', 'Dhan demat account'],
              ['Client ID', p.demat.clientId],
              ['UCC', p.demat.ucc],
              ['CKYC ID', p.demat.ckycId],
              ['Depository', p.demat.depository],
              ['Segments', p.demat.segments.join(', ')],
              ['KRA status', c.kyc === 'pending' ? 'Pending' : 'Verified'],
              ['Sell authorisation', p.demat.sellAuthorisation],
            ]}
          />
        ) : (
          <p className="text-sm text-muted-foreground">No demat account yet. They open one in the app under Onboarding.</p>
        )}
      </Section>

      <Section title="Bank accounts" description="Each asset class pays in and out of its primary bank. The client changes these in the app with an Aadhaar eSign.">
        <ul className="divide-y text-sm">
          {p.banks.map((b) => (
            <li key={b.account} className="py-2">
              <span className="flex justify-between gap-3">
                <span className="font-medium">
                  {b.bank} {b.account}
                </span>
                <span className="text-xs text-muted-foreground">{b.ifsc}</span>
              </span>
              <span className="text-xs text-muted-foreground">Primary for {b.primaryFor.join(', ')}</span>
            </li>
          ))}
        </ul>
        {mandates.length > 0 && (
          <>
            <h3 className="mt-3 text-sm font-medium">SIP mandates</h3>
            <Rows rows={mandates.map((m) => [`${m.bank} ••${m.last4}`, `${m.status === 'expiring' ? 'Expires' : 'Valid till'} ${format(parseISO(m.expires), 'd MMM yyyy')}`])} />
          </>
        )}
      </Section>

      <Section title="With you">
        <Rows
          rows={[
            ['Segment', c.segment],
            ['Joined the app', c.joinedAt ? format(parseISO(c.joinedAt), 'd MMM yyyy') : '–'],
            ['Assigned to you', `${format(parseISO(c.assignedAt), 'd MMM yyyy')} · ${ASSIGNED_BY_LABEL[c.assignedBy]}`],
            [
              'Referred by',
              referrer ? (
                <Link key="v" to={`/customers/clients/${referrer.id}`} className="text-brand-800 hover:underline">
                  {referrer.name}
                </Link>
              ) : (
                '–'
              ),
            ],
            [
              'Has referred',
              referred.length ? (
                <span key="v" className="flex flex-wrap justify-end gap-x-2">
                  {referred.map((r) => (
                    <Link key={r.id} to={r.stage === 'lead' ? `/customers/leads?lead=${r.id}` : `/customers/clients/${r.id}`} className="text-brand-800 hover:underline">
                      {r.name}
                    </Link>
                  ))}
                </span>
              ) : (
                'No one yet'
              ),
            ],
          ]}
        />
      </Section>

      <Section title="Family">
        {!home ? (
          <p className="text-sm text-muted-foreground">Not grouped with a family yet.</p>
        ) : (
          <ul className="divide-y text-sm">
            {home.members.map(([mid, relation]) => {
              const m = customerById(mid)
              if (!m) return null
              return (
                <li key={mid} className="flex justify-between gap-3 py-2">
                  {mid === c.id ? (
                    <span className="font-medium">{m.name} (this client)</span>
                  ) : (
                    <Link to={`/customers/clients/${mid}`} className="font-medium hover:underline">
                      {m.name}
                    </Link>
                  )}
                  <span className="text-muted-foreground">{RELATION_LABEL[relation]}</span>
                </li>
              )
            })}
          </ul>
        )}
      </Section>

      {editing && <EditField client={c} profile={p} f={editing} onClose={() => setEditing(null)} />}
      {risking && <RiskFlow client={c} current={p.risk} onClose={() => setRisking(false)} />}
      {nomineesOpen && <NomineesDialog client={c} nominees={p.nominees} onClose={() => setNomineesOpen(false)} />}
    </div>
  )
}

const MODE_HINT: Record<Mode, string> = {
  now: '',
  client: 'Client confirms in the app',
  support: 'Through support, 2–3 working days',
  locked: 'Locked',
}

function FieldRow({ f, pending, onEdit }: { f: FieldDef; pending?: PendingChange; onEdit: () => void }) {
  return (
    <div className="flex items-center gap-3 py-2">
      <dt className="w-36 shrink-0 text-muted-foreground">{f.label}</dt>
      <dd className="min-w-0 flex-1">
        <span className="block truncate">{f.value}</span>
        {pending && (
          <span className="flex items-center gap-1 text-xs text-caution-1000">
            <Clock className="size-3" />
            Changing to {pending.value}
          </span>
        )}
      </dd>
      {f.mode === 'locked' ? (
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" title="Fixed once the demat account is open. Changes go through support.">
          <Lock className="size-3.5" />
          Locked
        </span>
      ) : (
        <Button size="sm" variant="ghost" onClick={onEdit} disabled={!!pending}>
          <Pencil />
          {f.mode === 'now' ? 'Edit' : 'Change'}
        </Button>
      )}
    </div>
  )
}

function PendingList({ client, pending }: { client: Client; pending: PendingChange[] }) {
  if (!pending.length) return null
  return (
    <div className="mt-3 space-y-2 rounded-lg border border-dashed p-3">
      <h3 className="text-xs font-medium text-muted-foreground">Waiting</h3>
      {pending.map((x) => (
        <div key={x.field} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="min-w-0 flex-1">
            {x.label} → <b className="font-medium">{x.value}</b>
            <span className="block text-xs text-muted-foreground">
              {x.status === 'waiting-client' ? 'Sent to their app to confirm' : 'Raised with Dhan support, 2–3 working days'} · {format(parseISO(x.at), 'd MMM, h:mm a')}
            </span>
          </span>
          <Button
            size="sm"
            variant="secondary"
            onClick={async () => {
              await completeProfileChange(client.id, x.field)
              toast.success(`${x.label} updated.`)
            }}
          >
            <FlaskConical />
            {x.status === 'waiting-client' ? 'Client confirmed (demo)' : 'Support done (demo)'}
          </Button>
          <Button size="icon-sm" variant="ghost" onClick={() => cancelProfileChange(client.id, x.field)} aria-label={`Cancel the ${x.label} change`}>
            <X />
          </Button>
        </div>
      ))}
    </div>
  )
}

function EditField({ client, profile, f, onClose }: { client: Client; profile: ClientProfile; f: FieldDef; onClose: () => void }) {
  const initial = f.input === 'date' ? profile.dob : f.input === 'anniversary' ? (profile.anniversary ?? '') : f.key === 'address' ? profile.address.line1 : f.input === 'mobile' || f.input === 'email' ? '' : f.value
  const [value, setValue] = useState(initial)
  const [month, setMonth] = useState(f.input === 'anniversary' && initial ? initial.slice(0, 2) : '')
  const [day, setDay] = useState(f.input === 'anniversary' && initial ? String(Number(initial.slice(3))) : '')
  const [year, setYear] = useState(f.input === 'anniversary' && profile.anniversaryYear ? String(profile.anniversaryYear) : '')
  const [saving, setSaving] = useState(false)

  const [today] = useState(() => new Date())
  const thisYear = today.getFullYear()
  const yearError =
    f.input !== 'anniversary' || !year
      ? ''
      : !/^\d{4}$/.test(year) || Number(year) < 1950 || Number(year) > thisYear
        ? `A year from 1950 to ${thisYear}, or leave it blank.`
        : month && day && `${year}-${month}-${day.padStart(2, '0')}` > format(today, 'yyyy-MM-dd')
          ? 'That date hasn’t come yet this year.'
          : ''
  // 29 Feb only in a leap year (or when the year isn't known)
  const dayError = f.input === 'anniversary' && month && day && Number(day) > getDaysInMonth(new Date(year && !yearError ? Number(year) : 2024, Number(month) - 1)) ? `${MONTHS[Number(month) - 1]} doesn’t have a ${day}th${year ? ` in ${year}` : ''}.` : ''

  const invalid =
    f.input === 'mobile' ? !/^[6-9]\d{9}$/.test(value) : f.input === 'email' ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) : f.input === 'anniversary' ? !month || !day || !!yearError || !!dayError : !value.trim() || value === initial
  const display = f.input === 'mobile' ? formatMobile(value) : f.input === 'date' && value ? format(parseISO(value), 'd MMM yyyy') : value

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (invalid) return
    setSaving(true)
    try {
      if (f.input === 'anniversary') {
        const married = year ? Number(year) : undefined
        await updateProfile(client.id, { anniversary: `${month}-${day.padStart(2, '0')}`, anniversaryYear: married })
        const next = married ? anniversaryText(client.name, nextAnniversaryYear(`${month}-${day.padStart(2, '0')}`, today), married) : undefined
        toast.success(next?.years ? `Anniversary saved. Their ${ordinal(next.years)} is on your calendar.` : 'Anniversary saved. It shows on your calendar.')
      } else if (f.mode === 'now') {
        await updateProfile(client.id, f.key === 'address' ? { address: { ...profile.address, line1: value } } : { [f.key]: value })
        toast.success(`${f.label} updated.`)
      } else {
        await requestProfileChange(client.id, { field: f.key, label: f.label, value: display, status: f.mode === 'client' ? 'waiting-client' : 'support' })
        toast.success(f.mode === 'client' ? `Sent to ${client.name.split(' ')[0]}’s app to confirm.` : 'Raised with support. It updates in 2–3 working days.')
      }
      onClose()
    } catch {
      toast.error('Couldn’t save that. Try again.')
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md" onFocusOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>
            {f.input === 'anniversary' && !initial ? 'Add' : 'Change'} {f.label.toLowerCase()}
          </DialogTitle>
          <DialogDescription>{f.note ?? (MODE_HINT[f.mode] || `For ${client.name}.`)}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          {f.input === 'select' ? (
            <Select value={value} onValueChange={setValue}>
              <SelectTrigger className="w-full" aria-label={f.label}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {f.options!.map((o) => (
                  <SelectItem key={o} value={o}>
                    {o}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : f.input === 'anniversary' ? (
            <div className="grid grid-cols-2 gap-2">
              <Select value={day} onValueChange={setDay}>
                <SelectTrigger className="w-full" aria-label="Day">
                  <SelectValue placeholder="Day" />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 31 }, (_, i) => String(i + 1)).map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={month} onValueChange={setMonth}>
                <SelectTrigger className="w-full" aria-label="Month">
                  <SelectValue placeholder="Month" />
                </SelectTrigger>
                <SelectContent>
                  {MONTHS.map((m, i) => (
                    <SelectItem key={m} value={String(i + 1).padStart(2, '0')}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="anniv-year">
                  Year they married <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="anniv-year"
                  inputMode="numeric"
                  placeholder="e.g. 1998"
                  value={year}
                  onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  aria-invalid={!!yearError && year.length === 4}
                  className="w-32 tabular-nums"
                />
                {(yearError && year.length === 4) || dayError ? (
                  <p className="text-xs text-destructive">{dayError || yearError}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">With the year, your calendar says which anniversary it is and flags the big ones (25th, 50th).</p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="edit-field">{f.input === 'mobile' ? 'New mobile number' : f.input === 'email' ? 'New email' : f.label}</Label>
              <Input
                id="edit-field"
                type={f.input === 'date' ? 'date' : f.input === 'email' ? 'email' : 'text'}
                inputMode={f.input === 'mobile' ? 'numeric' : undefined}
                value={value}
                onChange={(e) => setValue(f.input === 'mobile' ? e.target.value.replace(/\D/g, '').slice(0, 10) : e.target.value)}
              />
              {f.input === 'mobile' || f.input === 'email' ? <p className="text-xs text-muted-foreground">Now {f.value}</p> : null}
            </div>
          )}
          {f.mode !== 'now' && <p className="rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">{MODE_HINT[f.mode]}. Nothing changes until then.</p>}
          <DialogFooter className="sm:justify-between">
            {f.input === 'anniversary' && initial ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive"
                onClick={async () => {
                  await updateProfile(client.id, { anniversary: '', anniversaryYear: undefined })
                  toast.success('Anniversary removed.')
                  onClose()
                }}
              >
                <Trash2 />
                Remove
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={invalid || saving}>
                {saving && <Loader2 className="animate-spin" />}
                {f.mode === 'client' ? 'Send to their app' : f.mode === 'support' ? 'Raise with support' : 'Save'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function NomineesDialog({ client, nominees, onClose }: { client: Client; nominees: Nominee[]; onClose: () => void }) {
  const [list, setList] = useState<Nominee[]>(nominees.length ? nominees : [{ id: crypto.randomUUID(), name: '', relation: 'Spouse', dob: '', share: 100 }])
  const [saving, setSaving] = useState(false)
  const total = list.reduce((s, n) => s + n.share, 0)
  const valid = list.every((n) => n.name.trim() && n.dob && n.share > 0) && (list.length === 0 || total === 100)
  const set = (id: string, patch: Partial<Nominee>) => setList((l) => l.map((n) => (n.id === id ? { ...n, ...patch } : n)))

  const save = async () => {
    setSaving(true)
    try {
      await saveNominees(client.id, list)
      toast.success('Nominees saved. Changes reflect in 2–3 working days.')
      onClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Couldn’t save. Try again.')
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl" onFocusOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Nominees</DialogTitle>
          <DialogDescription>For {client.name}. Up to 3, with shares adding up to 100%. The client gets a copy in the app.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {list.map((n, i) => (
            <fieldset key={n.id} className="grid min-w-0 gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_9rem_9rem_5rem_auto]">
              <legend className="sr-only">Nominee {i + 1}</legend>
              <Input value={n.name} onChange={(e) => set(n.id, { name: e.target.value })} placeholder="Name of nominee" aria-label={`Nominee ${i + 1} name`} />
              <Select value={n.relation} onValueChange={(v) => set(n.id, { relation: v })}>
                <SelectTrigger className="w-full" aria-label="Relationship">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RELATIONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input type="date" value={n.dob} onChange={(e) => set(n.id, { dob: e.target.value })} aria-label="Date of birth" />
              <div className="relative">
                <Input type="number" min={1} max={100} value={n.share} onChange={(e) => set(n.id, { share: Math.max(0, Math.min(100, Number(e.target.value))) })} className="pr-6 tabular-nums" aria-label="Share" />
                <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-muted-foreground">%</span>
              </div>
              <Button size="icon" variant="ghost" onClick={() => setList((l) => l.filter((x) => x.id !== n.id))} aria-label={`Remove nominee ${i + 1}`}>
                <Trash2 />
              </Button>
            </fieldset>
          ))}
          {list.length < 3 && (
            <Button size="sm" variant="outline" onClick={() => setList((l) => [...l, { id: crypto.randomUUID(), name: '', relation: 'Son', dob: '', share: 0 }])}>
              <Plus />
              Add a nominee
            </Button>
          )}
          {list.length > 0 && total !== 100 && <p className="text-xs text-destructive">Shares add up to {total}%. They need to make 100%.</p>}
          {list.length === 0 && <p className="text-xs text-muted-foreground">Saving with no nominees removes them all.</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!valid || saving}>
            {saving && <Loader2 className="animate-spin" />}
            Save nominees
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Rows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="text-right">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function NudgeButton({ client, kind, label }: { client: Client; kind: 'finish-kyc' | 'risk-profile'; label: string }) {
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(() => nudgesOf(client.id).some((n) => n.kind === kind))
  return sent ? (
    <p className="mt-3 text-xs text-muted-foreground">Nudge sent to their app.</p>
  ) : (
    <Button
      size="sm"
      variant="outline"
      className="mt-3"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        await sendNudge(client.id, kind)
        setSent(true)
        setBusy(false)
        toast.success('Nudge sent to their app.')
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Bell />}
      {label}
    </Button>
  )
}

/** The year of the next time this MM-DD comes round (today counts) */
function nextAnniversaryYear(mmdd: string, now: Date) {
  const y = now.getFullYear()
  return `${y}-${mmdd}` >= format(now, 'yyyy-MM-dd') ? y : y + 1
}

/** "12 February · married 1998", with the coming anniversary when the year is known */
function AnniversaryValue({ client, mmdd, year, now }: { client: Client; mmdd: string; year?: number; now: Date }) {
  const date = `${Number(mmdd.slice(3))} ${MONTHS[Number(mmdd.slice(0, 2)) - 1]}`
  if (!year) return <>{date}</>
  const next = anniversaryText(client.name, nextAnniversaryYear(mmdd, now), year)
  return (
    <>
      {date} · married {year}
      {next.years ? (
        <span className={cn('block text-xs', next.milestone ? 'font-medium text-brand-800' : 'text-muted-foreground')}>
          {ordinal(next.years)} anniversary next{next.milestone ? ': a milestone' : ''}
        </span>
      ) : null}
    </>
  )
}
