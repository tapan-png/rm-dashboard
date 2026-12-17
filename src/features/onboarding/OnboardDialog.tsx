import { useState, type FormEvent, type ReactNode } from 'react'
import { addYears, format, parseISO } from 'date-fns'
import { Loader2, Send, Smartphone, TriangleAlert, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { createLead, profileOf } from '@/api/customers'
import { accreditationFit, applicationsOf, LINK_DAYS, startApplication } from '@/api/onboarding'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { suitabilityWarnings } from '@/features/actions/suitability'
import { ClientPicker } from '@/features/clients/ClientPicker'
import { useNow } from '@/hooks/useNow'
import { formatCompactINR, formatMobile, formatNumber, initials } from '@/lib/format'
import { PRODUCTS } from '@/mocks/products'
import type { Client } from '@/types/client'
import { APPLICATION_LABEL, APPLICATION_STEPS, CHANNEL_LABEL, stateOf, type LinkChannel, type OnboardingType } from '@/types/onboarding'
import { ChannelPicker } from './OnboardingBits'

const AIFS = PRODUCTS.filter((p) => p.type === 'private' || p.type === 'cat3')
const COUNTRIES = ['United Arab Emirates', 'United States', 'United Kingdom', 'Singapore', 'Canada', 'Australia', 'Other']
const AGENCIES = ['CDSL Ventures', 'NSDL Database Management']

/** Who the RM picks for each type, and what they're called */
const PERSON: Record<OnboardingType, string> = {
  'individual-demat': 'Client',
  'minor-demat': 'Guardian',
  'huf-demat': 'Karta',
  'nri-demat': 'Client',
  aif: 'Client',
  accreditation: 'Client',
}

/**
 * Starts an onboarding for an existing customer or someone new. The RM fills in
 * what they know; the client does the rest (KYC, selfie, signature) on a link.
 */
export function OnboardDialog({ type, client: initial, onClose, onStarted }: { type: OnboardingType; client?: Client; onClose: () => void; onStarted: (id: string) => void }) {
  const [client, setClient] = useState<Client | null>(initial ?? null)
  const [who, setWho] = useState<'existing' | 'new'>('existing')
  const person = PERSON[type]
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" onFocusOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{APPLICATION_LABEL[type]}: onboard a client</DialogTitle>
          <DialogDescription>
            {client ? 'Fill in what you know. The client does the rest on a secure link.' : person === 'Client' ? 'Pick someone already on Billions, or add someone new.' : `Pick the ${person.toLowerCase()} first: someone already on Billions, or someone new.`}
          </DialogDescription>
        </DialogHeader>
        {client ? (
          <Details type={type} client={client} onChange={() => setClient(null)} onClose={onClose} onStarted={onStarted} />
        ) : (
          <div className="space-y-4">
            <ToggleGroup type="single" variant="outline" spacing={0} value={who} onValueChange={(v) => v && setWho(v as typeof who)} className="w-full" aria-label={person}>
              {(['existing', 'new'] as const).map((w) => (
                <ToggleGroupItem key={w} value={w} className="flex-1 data-[state=on]:border-primary data-[state=on]:bg-brand-50 data-[state=on]:text-brand-800">
                  {w === 'existing' ? 'On Billions already' : 'Someone new'}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {who === 'existing' ? <ClientPicker onPick={setClient} /> : <NewPerson nri={type === 'nri-demat'} onAdded={setClient} />}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function NewPerson({ nri, onAdded }: { nri: boolean; onAdded: (c: Client) => void }) {
  const [name, setName] = useState('')
  const [mobile, setMobile] = useState('')
  const [email, setEmail] = useState('')
  const [city, setCity] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const errors = {
    name: name.trim().length < 2 ? 'Enter their name.' : '',
    mobile: /^[6-9]\d{9}$/.test(mobile) ? '' : 'Enter a 10-digit Indian mobile number.',
    email: /^\S+@\S+\.\S+$/.test(email.trim()) ? '' : 'Enter a valid email.',
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (Object.values(errors).some(Boolean)) return
    setBusy(true)
    try {
      onAdded(await createLead({ name, mobile, email, city, approxNetWorth: 0, source: 'network' }))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Couldn’t add them. Try again.')
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="np-name" label="Full name, as on PAN" error={tried ? errors.name : ''}>
          <Input id="np-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <Field id="np-mobile" label="Mobile" error={tried ? errors.mobile : ''} hint={nri ? 'Their Indian number, for the KYC OTPs' : undefined}>
          <Input id="np-mobile" inputMode="numeric" className="tabular-nums" value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} />
        </Field>
        <Field id="np-email" label="Email" error={tried ? errors.email : ''}>
          <Input id="np-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field id="np-city" label="City" hint="Optional">
          <Input id="np-city" value={city} onChange={(e) => setCity(e.target.value)} />
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">They’re added to your Leads too, and get an SMS to join the app.</p>
      <DialogFooter>
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <UserPlus />}
          Add and continue
        </Button>
      </DialogFooter>
    </form>
  )
}

function Field({ id, label, error, hint, children, className }: { id: string; label: string; error?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={className ? `space-y-1.5 ${className}` : 'space-y-1.5'}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

function Pick({ id, value, onChange, options }: { id: string; value: string; onChange: (v: string) => void; options: (string | [string, string])[] }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder="Choose" />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => {
          const [v, l] = typeof o === 'string' ? [o, o] : o
          return (
            <SelectItem key={v} value={v}>
              {l}
            </SelectItem>
          )
        })}
      </SelectContent>
    </Select>
  )
}

function Details({ type, client, onChange, onClose, onStarted }: { type: OnboardingType; client: Client; onChange: () => void; onClose: () => void; onStarted: (id: string) => void }) {
  const now = useNow()
  const profile = profileOf(client)
  const first = client.name.split(' ')[0]
  const [f, setF] = useState<Record<string, string>>({
    relation: 'Father',
    coparceners: '2',
    country: COUNTRIES[0],
    status: 'NRI',
    bank: 'NRE',
    agency: AGENCIES[0],
    basis: 'Net worth',
    fund: AIFS[0]?.id ?? '',
    amount: '10000000',
    huf: `${client.name} HUF`,
  })
  const set = (k: string) => (v: string) => setF((p) => ({ ...p, [k]: v }))
  const [channel, setChannel] = useState<LinkChannel>('whatsapp')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)

  const own = type === 'individual-demat' || type === 'nri-demat' || type === 'accreditation'
  const running = applicationsOf(client.id).find((a) => a.type === type && !a.holder && !['done', 'withdrawn'].includes(stateOf(a)))
  const fund = AIFS.find((p) => p.id === f.fund)
  const amount = Number(f.amount) || 0
  const fit = type === 'accreditation' ? accreditationFit(client) : null
  const dob = f.dob ? parseISO(f.dob) : null

  // Why this can't start at all
  const block =
    own && running
      ? `${first} already has one on the way (${running.ref}).`
      : (type === 'individual-demat' || type === 'nri-demat') && profile.demat
        ? `${first} already has a demat account with Billions.`
        : type === 'accreditation' && client.accredited
          ? `${first} is already an accredited investor.`
          : type !== 'accreditation' && type !== 'aif' && client.entity
            ? 'Trusts, LLPs and companies can’t open this type of account.'
            : type === 'aif' && client.stage === 'lead'
              ? 'They need to join the app and finish KYC before an AIF. Start with a demat account.'
              : ''

  const errors: Record<string, string> = {}
  if (type === 'minor-demat') {
    if (!f.name?.trim()) errors.name = 'Enter the child’s name.'
    if (!dob) errors.dob = 'Enter their date of birth.'
    else if (dob > now) errors.dob = 'This date is in the future.'
    else if (addYears(dob, 18) <= now) errors.dob = 'They’re 18 or older. Open an individual demat instead.'
  }
  if (type === 'huf-demat') {
    if (!f.huf?.trim()) errors.huf = 'Enter the HUF’s name.'
    if (!(Number(f.coparceners) >= 1)) errors.coparceners = 'At least one.'
  }
  if (type === 'aif' && fund && amount < Math.min(fund.minInvestment, 1e7)) errors.amount = `At least ${formatCompactINR(Math.min(fund.minInvestment, 1e7))}.`

  const details: [string, string][] =
    type === 'minor-demat'
      ? [['Guardian', `${client.name} (${f.relation.toLowerCase()})`], ...(dob ? ([['Date of birth', format(dob, 'd MMM yyyy')], ['Turns 18', format(addYears(dob, 18), 'd MMM yyyy')]] as [string, string][]) : [])]
      : type === 'huf-demat'
        ? [['Karta', client.name], ['Coparceners', f.coparceners], ...(f.formed ? ([['Formed', format(parseISO(f.formed), 'd MMM yyyy')]] as [string, string][]) : [])]
        : type === 'nri-demat'
          ? [['Lives in', f.country], ['Status', f.status], ['Bank account', f.bank === 'NRE' ? 'NRE, money can go back abroad' : 'NRO']]
          : type === 'aif'
            ? [['Accredited', client.accredited ? 'Yes' : 'No']]
            : type === 'accreditation'
              ? [['Qualifies on', f.basis], ['Agency', f.agency]]
              : [['Depository', 'CDSL, through Dhan']]

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (block || Object.keys(errors).length) return
    setBusy(true)
    try {
      const a = await startApplication({
        type,
        clientId: client.id,
        holder: type === 'minor-demat' ? f.name.trim() : type === 'huf-demat' ? f.huf.trim() : undefined,
        productId: type === 'aif' ? f.fund : undefined,
        amount: type === 'aif' ? amount : undefined,
        details,
        channel,
      })
      toast.success(`Link sent to ${first} by ${CHANNEL_LABEL[channel]}. You’ll see each step here and on Home.`)
      onStarted(a.id)
    } catch {
      toast.error('Couldn’t start it. Try again.')
      setBusy(false)
    }
  }

  const err = (k: string) => (tried ? (errors[k] ?? '') : '')
  const warnings = type === 'aif' && fund ? suitabilityWarnings(client, fund, amount, 'invest') : []
  const clientSteps = APPLICATION_STEPS[type].filter((s) => s.owner === 'client').map((s) => s.label)

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="flex items-center gap-3 rounded-lg border bg-muted/50 p-3">
        <Avatar className="size-9">
          <AvatarFallback className="text-xs">{initials(client.name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{client.name}</p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {PERSON[type] === 'Client' ? '' : `${PERSON[type]} · `}
            {formatMobile(client.mobile)} · {client.email}
          </p>
        </div>
        <Button type="button" variant="link" size="sm" onClick={onChange}>
          Change
        </Button>
      </div>

      {block ? (
        <p className="flex gap-2 rounded-lg border border-caution-200 bg-warning-muted p-3 text-sm text-caution-1000">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          {block}
        </p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {type === 'minor-demat' && (
              <>
                <Field id="od-name" label="Child’s full name" error={err('name')}>
                  <Input id="od-name" value={f.name ?? ''} onChange={(e) => set('name')(e.target.value)} />
                </Field>
                <Field id="od-dob" label="Date of birth" error={err('dob')}>
                  <Input id="od-dob" type="date" value={f.dob ?? ''} onChange={(e) => set('dob')(e.target.value)} />
                </Field>
                <Field id="od-rel" label={`${first} is their`}>
                  <Pick id="od-rel" value={f.relation} onChange={set('relation')} options={['Father', 'Mother', 'Legal guardian']} />
                </Field>
              </>
            )}
            {type === 'huf-demat' && (
              <>
                <Field id="od-huf" label="HUF name, as on its PAN" error={err('huf')} className="sm:col-span-2">
                  <Input id="od-huf" value={f.huf} onChange={(e) => set('huf')(e.target.value)} />
                </Field>
                <Field id="od-cop" label="Coparceners" error={err('coparceners')}>
                  <Input id="od-cop" inputMode="numeric" value={f.coparceners} onChange={(e) => set('coparceners')(e.target.value.replace(/\D/g, '').slice(0, 2))} />
                </Field>
                <Field id="od-formed" label="Formed on" hint="Optional">
                  <Input id="od-formed" type="date" value={f.formed ?? ''} onChange={(e) => set('formed')(e.target.value)} />
                </Field>
              </>
            )}
            {type === 'nri-demat' && (
              <>
                <Field id="od-country" label="Lives in">
                  <Pick id="od-country" value={f.country} onChange={set('country')} options={COUNTRIES} />
                </Field>
                <Field id="od-status" label="Status">
                  <Pick id="od-status" value={f.status} onChange={set('status')} options={[['NRI', 'NRI (Indian passport)'], ['OCI', 'OCI card holder']]} />
                </Field>
                <Field id="od-bank" label="Bank account to invest from" hint="NRE money can be taken abroad freely; NRO has a yearly limit." className="sm:col-span-2">
                  <Pick id="od-bank" value={f.bank} onChange={set('bank')} options={[['NRE', 'NRE (income from abroad)'], ['NRO', 'NRO (income from India)']]} />
                </Field>
              </>
            )}
            {type === 'aif' && (
              <>
                <Field id="od-fund" label="Fund" className="sm:col-span-2">
                  <Pick id="od-fund" value={f.fund} onChange={set('fund')} options={AIFS.map((p) => [p.id, `${p.name} (min ${formatCompactINR(p.minInvestment)})`])} />
                </Field>
                <Field id="od-amount" label="Commitment, ₹" error={err('amount')} hint={amount ? formatCompactINR(amount) : undefined}>
                  <Input id="od-amount" inputMode="numeric" className="tabular-nums" value={amount ? formatNumber(amount) : ''} onChange={(e) => set('amount')(e.target.value.replace(/\D/g, ''))} />
                </Field>
              </>
            )}
            {type === 'accreditation' && (
              <>
                <Field id="od-basis" label="Qualifies on">
                  <Pick id="od-basis" value={f.basis} onChange={set('basis')} options={['Net worth', 'Income', 'Income and net worth']} />
                </Field>
                <Field id="od-agency" label="Agency">
                  <Pick id="od-agency" value={f.agency} onChange={set('agency')} options={AGENCIES} />
                </Field>
                <p className="text-xs text-muted-foreground sm:col-span-2">
                  {fit ? `They track ${formatCompactINR(fit.netWorth)}. ${fit.why}.` : 'What they track doesn’t show they qualify yet. They’ll need papers for assets or income you can’t see here.'}
                </p>
              </>
            )}
          </div>

          {warnings.length > 0 && (
            <ul className="space-y-1.5 rounded-lg border border-caution-200 bg-warning-muted p-3 text-sm text-caution-1000">
              {warnings.map((w) => (
                <li key={w} className="flex gap-2">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                  {w}
                </li>
              ))}
            </ul>
          )}

          <div className="space-y-1.5">
            <Label>Send the link by</Label>
            <ChannelPicker value={channel} onChange={setChannel} />
          </div>
          <div className="flex gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
            <Smartphone className="mt-px size-3.5 shrink-0" />
            <p>
              On the link {first} does: {clientSteps.map((s, i) => (i ? s.charAt(0).toLowerCase() + s.slice(1) : s)).join(', ')}. It works for {LINK_DAYS} days.
            </p>
          </div>
        </>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        {!block && (
          <Button type="submit" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Send />}
            Start and send link
          </Button>
        )}
      </DialogFooter>
    </form>
  )
}
