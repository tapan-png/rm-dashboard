import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { addMonths, format, isBefore, parseISO } from 'date-fns'
import { Bell, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { allCustomers, householdOf, nudgesOf, sendNudge } from '@/api/customers'
import { customerById } from '@/api/customerStore'
import { Button } from '@/components/ui/button'
import { formatMobile } from '@/lib/format'
import { cn } from '@/lib/utils'
import { seeded } from '@/mocks/products'
import { SIPS } from '@/mocks/sips'
import { ASSIGNED_BY_LABEL, RELATION_LABEL, RISK_PROFILE_LABEL, type Client } from '@/types/client'
import type { ClientCtx } from './Client360'
import { Section } from './bits'

const KYC_LABEL: Record<Client['kyc'], string> = { verified: 'Verified', expiring: 'Expiring soon', pending: 'Not complete' }
const NOMINEES = ['Spouse', 'Son', 'Daughter', 'Mother', 'Father']

/** Made-up but stable identity details, since the fixtures don't carry them */
function identity(c: Client) {
  const rnd = seeded('id-' + c.id)
  const letters = 'ABCDEFGHJKLMNPRSTUVWXYZ'
  const pan = `${letters[Math.floor(rnd() * 23)]}${letters[Math.floor(rnd() * 23)]}${letters[Math.floor(rnd() * 23)]}P${c.name.split(' ').pop()![0]}${1000 + Math.floor(rnd() * 8999)}${letters[Math.floor(rnd() * 23)]}`
  const profiled = c.joinedAt ? addMonths(parseISO(c.joinedAt), Math.floor(rnd() * 24)) : new Date()
  return {
    pan: `${pan.slice(0, 2)}•••••${pan.slice(-3)}`,
    residency: c.id === 'c-019' ? 'NRI' : 'Resident Indian',
    nominee: NOMINEES[Math.floor(rnd() * NOMINEES.length)],
    profiledAt: profiled,
    fatca: 'Declared',
  }
}

export function ProfileTab({ client: c, now }: ClientCtx) {
  const id = identity(c)
  const home = householdOf(c)
  const referrer = c.referredBy ? customerById(c.referredBy) : undefined
  const referred = allCustomers().filter((x) => x.referredBy === c.id)
  const mandates = [...new Map(SIPS.filter((s) => s.clientId === c.id).map((s) => [s.mandate.bank + s.mandate.last4, s.mandate])).values()]
  // Risk profiles are valid for 12 months; an expired one blocks proposals
  const profileDue = addMonths(id.profiledAt, 12)
  const expired = isBefore(profileDue, now)

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="Identity and KYC">
        <Rows
          rows={[
            ['Mobile', <span key="v" className="tabular-nums">{formatMobile(c.mobile)}</span>],
            ['Email', c.email],
            ['City', c.city],
            ['PAN', <span key="v" className="font-mono">{id.pan}</span>],
            ['Residency', id.residency],
            ['KYC', <span key="v" className={cn(c.kyc !== 'verified' && 'text-destructive')}>{KYC_LABEL[c.kyc]}</span>],
            ['FATCA', id.fatca],
            ['Accredited investor', c.accredited ? 'Yes' : 'No'],
            ['Nominee', id.nominee],
          ]}
        />
        {c.kyc !== 'verified' && <NudgeRow client={c} />}
      </Section>

      <Section title="Risk profile">
        <Rows
          rows={[
            ['Profile', RISK_PROFILE_LABEL[c.riskProfile]],
            ['Last assessed', format(id.profiledAt, 'd MMM yyyy')],
            ['Valid till', <span key="v" className={cn(expired && 'text-destructive')}>{format(profileDue, 'd MMM yyyy')}{expired && ' (expired)'}</span>],
          ]}
        />
        {expired && <p className="mt-2 text-xs text-muted-foreground">An expired risk profile blocks new proposals. Ask them to retake it in the app.</p>}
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
                <li key={mid} className="flex justify-between gap-3 py-2 first:pt-0">
                  {mid === c.id ? <span className="font-medium">{m.name} (this client)</span> : <Link to={`/customers/clients/${mid}`} className="font-medium hover:underline">{m.name}</Link>}
                  <span className="text-muted-foreground">{RELATION_LABEL[relation]}</span>
                </li>
              )
            })}
          </ul>
        )}
      </Section>

      <Section title="Bank mandates" description="For SIPs through Billions.">
        {mandates.length === 0 ? (
          <p className="text-sm text-muted-foreground">No mandates registered.</p>
        ) : (
          <Rows rows={mandates.map((m) => [`${m.bank} ••${m.last4}`, `${m.status === 'expiring' ? 'Expires' : 'Valid till'} ${format(parseISO(m.expires), 'd MMM yyyy')}`])} />
        )}
      </Section>
    </div>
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

function NudgeRow({ client }: { client: Client }) {
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(() => nudgesOf(client.id).some((n) => n.kind === 'finish-kyc'))
  return sent ? (
    <p className="mt-3 text-xs text-muted-foreground">Asked them to finish KYC in the app.</p>
  ) : (
    <Button
      size="sm"
      variant="outline"
      className="mt-3"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        await sendNudge(client.id, 'finish-kyc')
        setSent(true)
        setBusy(false)
        toast.success('Asked them to finish KYC in the app.')
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Bell />}
      Nudge to finish KYC
    </Button>
  )
}
