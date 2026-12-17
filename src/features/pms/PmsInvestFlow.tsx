import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { addYears, format, parseISO } from 'date-fns'
import { ArrowLeft, ArrowRight, Check, Loader2, Send, Smartphone, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { cashOf } from '@/api/cash'
import { profileOf, saveRiskProfile } from '@/api/customers'
import { customerById } from '@/api/customerStore'
import { applicationsOf, LINK_DAYS, startApplication } from '@/api/onboarding'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { suitabilityWarnings } from '@/features/actions/suitability'
import { ReserveNote } from '@/features/client360/cash/ReserveNote'
import { levelOf, RISK_LEVELS, RISK_QUESTIONS, RISK_VALID_YEARS, scoreOf } from '@/features/client360/risk'
import { RiskScale } from '@/features/client360/RiskFlow'
import { ClientPicker } from '@/features/clients/ClientPicker'
import { ChannelPicker } from '@/features/onboarding/OnboardingBits'
import { useNow } from '@/hooks/useNow'
import { formatCompactINR, formatINR, formatMobile, formatNumber, initials } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import { CHANNEL_LABEL, stateOf, type LinkChannel } from '@/types/onboarding'
import type { Product } from '@/types/product'
import { GENDERS, INCOME_RANGES, MARITAL, OCCUPATIONS } from '@/types/profile'
import { feeAt, feeModels, feeText, type FeeModelId } from './fees'

const STEPS = ['Amount and fee', 'Risk profile', 'Account questions', 'Review and send']
const EXPERIENCE = ['None', 'Less than 1 year', '1 to 3 years', '3 to 5 years', 'More than 5 years']
const SOURCES = ['Salary', 'Business income', 'Sale of property', 'Sale of investments', 'Inheritance or gift', 'Savings']
const PREVIEW_RETURN = 15

/**
 * Investing in a PMS for a client: amount and fee model, risk profile, and the
 * questions for the PMS's own demat account. The selfie and signature have to
 * be the client's, so the last step sends them a link; from there it's an
 * application the RM follows on Home and on the client's profile.
 */
export function PmsInvestFlow({ product, client: initial, onDone }: { product: Product; client?: Client; onDone: () => void }) {
  const [client, setClient] = useState<Client | null>(initial ?? null)
  return (
    <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl" onFocusOutside={(e) => e.preventDefault()}>
      <DialogHeader>
        <DialogTitle>Invest in a PMS</DialogTitle>
        <DialogDescription>
          {product.name} · {product.house}
        </DialogDescription>
      </DialogHeader>
      {client ? <Flow key={client.id} product={product} client={client} onChangeClient={initial ? undefined : () => setClient(null)} onDone={onDone} /> : <ClientPicker onPick={setClient} />}
    </DialogContent>
  )
}

function Flow({ product, client, onChangeClient, onDone }: { product: Product; client: Client; onChangeClient?: () => void; onDone: () => void }) {
  const navigate = useNavigate()
  const now = useNow()
  const profile = profileOf(client)
  const cash = cashOf(client)
  const first = client.entity || client.relation === 'huf' ? client.name : client.name.split(' ')[0]
  const models = feeModels(product)
  // A trust, company, LLP or HUF: someone signs for it, and it can't have a nominee
  const isBody = !!client.entity || client.relation === 'huf'
  const signer = client.relation === 'huf' ? 'Karta' : 'Authorised signatory'

  const [step, setStep] = useState(0)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)

  // 1. Amount and fee
  const [amount, setAmount] = useState(product.minInvestment)
  const [feeId, setFeeId] = useState<FeeModelId>(models.find((m) => m.standard)?.id ?? 'fixed')
  const fee = models.find((m) => m.id === feeId)!

  // 2. Risk profile: what's on file, or new answers
  const validTill = addYears(parseISO(profile.risk.assessedAt), RISK_VALID_YEARS)
  const lapsed = validTill < now
  const [retake, setRetake] = useState(lapsed)
  const [answers, setAnswers] = useState<(number | undefined)[]>(() => RISK_QUESTIONS.map(() => undefined))
  const answered = answers.every((a) => a !== undefined)
  const level = retake ? (answered ? levelOf(scoreOf(answers as number[])) : null) : profile.risk.level
  const [consent, setConsent] = useState(false)

  // 3. Account questions, filled in from their profile where we can
  const [q, setQ] = useState<Record<string, string>>({
    name: profile.nameAsPerPan,
    pan: profile.pan,
    dob: profile.dob,
    gender: profile.gender,
    marital: profile.maritalStatus,
    occupation: profile.occupation,
    income: profile.incomeRange,
    line1: profile.address.line1,
    city: profile.address.city,
    pincode: profile.address.pincode,
    bank: profile.banks[0] ? `${profile.banks[0].bank} ${profile.banks[0].account}` : '',
    nominee: profile.nominees[0]?.name ?? '',
    nomineeRelation: profile.nominees[0]?.relation ?? '',
    signer: '',
    father: '',
    mother: '',
    experience: '',
    source: '',
    pep: '',
    taxAbroad: profile.residency === 'NRI' ? 'Yes' : '',
  })
  const set = (k: string) => (v: string) => setQ((p) => ({ ...p, [k]: v }))
  const [noNominee, setNoNominee] = useState(false)

  // 4. Send
  const [channel, setChannel] = useState<LinkChannel>('whatsapp')

  const block =
    client.stage === 'lead'
      ? `${first} isn’t on the app yet. Open their account first, from Onboarding.`
      : client.relation === 'child' && addYears(parseISO(profile.dob), 18) > now
        ? `${first} is under 18. A PMS account has to be in an adult’s name.`
      : client.kyc === 'pending'
        ? `${first}’s KYC isn’t complete. Finish that first, from Onboarding.`
        : applicationsOf(client.id).some((a) => a.type === 'pms' && a.productId === product.id && !['done', 'withdrawn'].includes(stateOf(a)))
          ? `${first} already has an investment in this PMS on the way. Follow it on their profile.`
          : ''

  // Suitability against the profile that will be on file once this is sent
  const risky = level === null ? [] : suitabilityWarnings({ ...client, riskProfile: level <= 2 ? 'conservative' : level === 3 ? 'moderate' : 'aggressive' }, product, 0, 'invest')
  const aboveProfile = risky.some((w) => w.includes('above what suits'))

  const errors: Record<string, string> = {}
  if (step === 0 && amount < product.minInvestment) errors.amount = `At least ${formatCompactINR(product.minInvestment)}, the minimum for this PMS.`
  if (step === 1) {
    if (level === null) errors.risk = 'Answer every question.'
    else if (aboveProfile && !consent) errors.risk = 'Record their consent to go ahead.'
  }
  if (step === 2) {
    const need: Record<string, string> = {
      name: 'name',
      ...(isBody ? { dob: 'date it was formed', signer: `${signer.toLowerCase()}’s name` } : { dob: 'date of birth', father: 'father’s name', mother: 'mother’s name' }),
      line1: 'address',
      city: 'city',
      bank: 'bank account',
    }
    for (const [k, v] of Object.entries(need)) if (!q[k]?.trim()) errors[k] = `Enter their ${v}.`
    if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(q.pan)) errors.pan = 'A PAN looks like ABCDE1234F.'
    if (!/^\d{6}$/.test(q.pincode)) errors.pincode = 'Enter a 6-digit PIN code.'
    for (const k of ['experience', 'source', 'pep', 'taxAbroad']) if (!q[k]) errors[k] = 'Choose one.'
    if (!isBody && !noNominee && !q.nominee.trim()) errors.nominee = 'Add a nominee, or tick that they don’t want one.'
  }
  const lastRow: [string, string] = isBody ? [signer, q.signer] : ['Nominee', noNominee ? 'None, by choice' : q.nominee]
  const err = (k: string) => (tried ? (errors[k] ?? '') : '')

  const next = () => {
    setTried(true)
    if (Object.keys(errors).length) return
    setTried(false)
    setStep(step + 1)
  }

  const send = async () => {
    setBusy(true)
    try {
      if (retake) await saveRiskProfile(client.id, answers as number[])
      const a = await startApplication({
        type: 'pms',
        clientId: client.id,
        productId: product.id,
        amount,
        channel,
        // Amount, risk profile and questions are done; the selfie is the client's
        step: 3,
        details: [
          ['Fee', feeText(fee)],
          ['Risk profile', RISK_LEVELS[level!].label],
          ...(aboveProfile ? ([['Above their profile', 'Consent recorded']] as [string, string][]) : []),
          ['Pays from', q.bank],
          lastRow,
        ],
      })
      toast.success(`Link sent to ${first} by ${CHANNEL_LABEL[channel]} for the selfie and signature.`, {
        description: 'You’ll see each step in Client updates on Home.',
        action: { label: 'See status', onClick: () => navigate(`/customers/clients/${client.id}?app=${a.id}`) },
      })
      onDone()
    } catch {
      toast.error('Couldn’t send the link. Try again.')
      setBusy(false)
    }
  }

  if (block)
    return (
      <div className="space-y-4">
        <Who client={client} onChange={onChangeClient} />
        <p className="flex gap-2 rounded-lg border border-caution-200 bg-warning-muted p-3 text-sm text-caution-1000">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          {block}
        </p>
        <div className="flex justify-end">
          <Button variant="outline" onClick={onDone}>
            Close
          </Button>
        </div>
      </div>
    )

  return (
    <div className="space-y-5">
      <ol className="flex gap-1.5" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} className="min-w-0 flex-1" aria-current={i === step ? 'step' : undefined}>
            <span className={cn('block h-1.5 rounded-full', i < step ? 'bg-positive-700' : i === step ? 'bg-brand-700' : 'bg-muted')} />
            <span className={cn('mt-1 block truncate text-xs', i === step ? 'font-medium' : 'text-muted-foreground')}>{s}</span>
          </li>
        ))}
      </ol>
      <Who client={client} onChange={step === 0 ? onChangeClient : undefined} />

      {step === 0 && (
        <div className="space-y-4">
          <Field id="pms-amount" label="Amount, ₹" error={err('amount')} hint={`${formatCompactINR(amount)} · minimum ${formatCompactINR(product.minInvestment)}`}>
            <Input id="pms-amount" inputMode="numeric" className="tabular-nums" value={amount ? formatNumber(amount) : ''} onChange={(e) => setAmount(Number(e.target.value.replace(/\D/g, '')) || 0)} />
          </Field>
          {cash.total > 0 && (
            <p className={cn('rounded-md px-3 py-2 text-xs', amount > cash.free ? 'bg-caution-100 text-caution-1000' : 'bg-muted/60 text-muted-foreground')}>
              They have {formatCompactINR(cash.free)} in cash free to invest{cash.reserved ? `, after leaving the ${formatCompactINR(cash.reserved)} Cash Reserve alone` : ''}.
              {amount > cash.free ? ' This is more than that, so ask where the rest will come from.' : ''}
            </p>
          )}
          {amount > cash.free && <ReserveNote cash={cash} />}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Fee model</legend>
            {models.map((m) => (
              <label key={m.id} className={cn('flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm hover:bg-muted/40', feeId === m.id && 'border-brand-700 bg-brand-50')}>
                <input type="radio" name="fee" className="mt-0.5 size-4 accent-primary" checked={feeId === m.id} onChange={() => setFeeId(m.id)} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 font-medium">
                    {m.label}
                    {m.standard && <span className="rounded bg-muted px-1.5 py-px text-xs font-normal">Standard for this PMS</span>}
                  </span>
                  <span className="block text-xs text-muted-foreground">{feeText(m)}</span>
                </span>
                <span className="text-right text-xs text-muted-foreground">
                  <span className="block text-sm font-medium text-foreground tabular-nums">{formatCompactINR(feeAt(m, amount, PREVIEW_RETURN))}</span>
                  in year 1
                </span>
              </label>
            ))}
            <p className="text-xs text-muted-foreground">Year 1 fee is an example, if the portfolio returns {PREVIEW_RETURN}% before fees. Includes 18% GST; brokerage and custody are extra. Profit share has a high-water mark.</p>
          </fieldset>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          {!retake ? (
            <div className="rounded-lg border p-4">
              <p className="text-xs text-muted-foreground">
                On file since {format(parseISO(profile.risk.assessedAt), 'd MMM yyyy')}, valid till {format(validTill, 'd MMM yyyy')}
              </p>
              <p className="text-lg font-semibold">{RISK_LEVELS[profile.risk.level].label}</p>
              <div className="my-2">
                <RiskScale level={profile.risk.level} />
              </div>
              <p className="text-sm text-muted-foreground">What they see: “{RISK_LEVELS[profile.risk.level].meaning}”</p>
              <Button size="sm" variant="outline" className="mt-3" onClick={() => setRetake(true)}>
                Something changed: ask again
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm">{lapsed ? `Their risk profile ran out on ${format(validTill, 'd MMM yyyy')}. Ask ${first} these again.` : `Ask ${first} each question and pick what they say.`}</p>
                {!lapsed && (
                  <Button size="sm" variant="ghost" onClick={() => setRetake(false)}>
                    Use the one on file
                  </Button>
                )}
              </div>
              {RISK_QUESTIONS.map((rq, qi) => (
                <fieldset key={rq.id} className="space-y-1.5">
                  <legend className="text-sm font-medium">
                    {qi + 1}. {rq.question}
                  </legend>
                  <div className="flex flex-wrap gap-1.5">
                    {rq.options.map((o, i) => (
                      <label key={o.label} title={o.detail} className={cn('cursor-pointer rounded-full border px-3 py-1.5 text-xs hover:bg-muted/50 has-focus-visible:ring-2 has-focus-visible:ring-ring', answers[qi] === i && 'border-brand-800 bg-brand-800 text-primary-foreground hover:bg-brand-800')}>
                        <input type="radio" name={rq.id} className="sr-only" checked={answers[qi] === i} onChange={() => setAnswers((p) => p.map((x, j) => (j === qi ? i : x)))} />
                        {o.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              {level !== null && (
                <p className="rounded-md bg-brand-50 px-3 py-2 text-sm">
                  Their profile: <b className="font-semibold">{RISK_LEVELS[level].label}</b>. What they see: “{RISK_LEVELS[level].meaning}”
                </p>
              )}
            </div>
          )}
          {aboveProfile && (
            <div className="space-y-2 rounded-lg border border-caution-200 bg-warning-muted p-3 text-sm text-caution-1000">
              <p className="flex gap-2">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                This PMS is riskier than what suits their profile.
              </p>
              <label className="flex cursor-pointer items-start gap-2 text-foreground">
                <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                {first} understands this and still wants to go ahead. I have it in writing or on a recorded call.
              </label>
            </div>
          )}
          {err('risk') && <p className="text-xs text-destructive">{err('risk')}</p>}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-5">
          <p className="text-sm text-muted-foreground">A PMS needs its own demat and bank account in {isBody ? client.name : first}’s name. We’ve filled in what’s on their profile; check it with them.</p>
          <Group title="Identity">
            <Field id="q-name" label="Name, as on PAN" error={err('name')}>
              <Input id="q-name" value={q.name} onChange={(e) => set('name')(e.target.value)} />
            </Field>
            <Field id="q-pan" label="PAN" error={err('pan')}>
              <Input id="q-pan" className="font-mono uppercase" maxLength={10} value={q.pan} onChange={(e) => set('pan')(e.target.value.toUpperCase())} />
            </Field>
            <Field id="q-dob" label={isBody ? 'Formed on' : 'Date of birth'} error={err('dob')}>
              <Input id="q-dob" type="date" value={q.dob} onChange={(e) => set('dob')(e.target.value)} />
            </Field>
            {isBody ? (
              <Field id="q-signer" label={`${signer}’s name`} error={err('signer')}>
                <Input id="q-signer" value={q.signer} onChange={(e) => set('signer')(e.target.value)} />
              </Field>
            ) : (
              <Pick id="q-gender" label="Gender" value={q.gender} onChange={set('gender')} options={GENDERS} />
            )}
          </Group>
          {!isBody && <Group title="Family">
            <Field id="q-father" label="Father’s name" error={err('father')}>
              <Input id="q-father" value={q.father} onChange={(e) => set('father')(e.target.value)} />
            </Field>
            <Field id="q-mother" label="Mother’s name" error={err('mother')}>
              <Input id="q-mother" value={q.mother} onChange={(e) => set('mother')(e.target.value)} />
            </Field>
            <Pick id="q-marital" label="Marital status" value={q.marital} onChange={set('marital')} options={MARITAL} />
          </Group>}
          <Group title="Work and money">
            {!isBody && <Pick id="q-occ" label="Occupation" value={q.occupation} onChange={set('occupation')} options={OCCUPATIONS} />}
            <Pick id="q-income" label="Yearly income" value={q.income} onChange={set('income')} options={INCOME_RANGES} />
            <Pick id="q-exp" label="Experience in stocks" value={q.experience} onChange={set('experience')} options={EXPERIENCE} error={err('experience')} />
            <Pick id="q-source" label="Where this money comes from" value={q.source} onChange={set('source')} options={SOURCES} error={err('source')} />
          </Group>
          <Group title="Address and bank">
            <Field id="q-line1" label="Address" error={err('line1')}>
              <Input id="q-line1" value={q.line1} onChange={(e) => set('line1')(e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field id="q-city" label="City" error={err('city')}>
                <Input id="q-city" value={q.city} onChange={(e) => set('city')(e.target.value)} />
              </Field>
              <Field id="q-pin" label="PIN code" error={err('pincode')}>
                <Input id="q-pin" inputMode="numeric" value={q.pincode} onChange={(e) => set('pincode')(e.target.value.replace(/\D/g, '').slice(0, 6))} />
              </Field>
            </div>
            <Pick id="q-bank" label="Bank account they’ll pay from" value={q.bank} onChange={set('bank')} options={profile.banks.map((b) => `${b.bank} ${b.account}`)} error={err('bank')} />
          </Group>
          {!isBody && <Group title="Nominee">
            <Field id="q-nominee" label="Nominee’s name" error={err('nominee')}>
              <Input id="q-nominee" disabled={noNominee} value={noNominee ? '' : q.nominee} onChange={(e) => set('nominee')(e.target.value)} />
            </Field>
            <label className="flex cursor-pointer items-center gap-2 text-sm sm:mt-6">
              <input type="checkbox" className="size-4 accent-primary" checked={noNominee} onChange={(e) => setNoNominee(e.target.checked)} />
              {first} doesn’t want a nominee
            </label>
          </Group>}
          <Group title="Declarations">
            <Pick id="q-pep" label="Holds or is related to someone in public office" value={q.pep} onChange={set('pep')} options={['No', 'Yes']} error={err('pep')} />
            <Pick id="q-tax" label="Pays tax in another country" value={q.taxAbroad} onChange={set('taxAbroad')} options={['No', 'Yes']} error={err('taxAbroad')} />
          </Group>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-lg border p-3 text-sm">
            {(
              [
                ['PMS', product.name],
                ['Amount', formatINR(amount)],
                ['Fee', feeText(fee)],
                ['Risk profile', `${RISK_LEVELS[level!].label}${retake ? ', new' : ''}${aboveProfile ? ' · consent recorded' : ''}`],
                ['Account in the name of', q.name],
                ['Pays from', q.bank],
                lastRow,
              ] as [string, string][]
            ).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-right font-medium tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="space-y-3 rounded-lg border border-brand-200 bg-brand-50 p-3 text-sm">
            <p className="flex items-center gap-2 font-medium">
              <Smartphone className="size-4 text-brand-700" />
              {first} has to do the rest themselves
            </p>
            <ul className="space-y-1">
              {['Check these details', 'Take a live selfie', 'Sign, then e-Sign the PMS agreement and power of attorney with an Aadhaar OTP'].map((s) => (
                <li key={s} className="flex gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-brand-700" />
                  {s}
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-1.5">
            <Label>Send the link by</Label>
            <ChannelPicker value={channel} onChange={setChannel} />
            <p className="text-xs text-muted-foreground">Works for {LINK_DAYS} days. No money moves until the account is open and {first} transfers it.</p>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 border-t pt-4">
        {step > 0 ? (
          <Button
            variant="ghost"
            onClick={() => {
              setTried(false)
              setStep(step - 1)
            }}
          >
            <ArrowLeft />
            Back
          </Button>
        ) : (
          <Button variant="outline" onClick={onDone}>
            Cancel
          </Button>
        )}
        {tried && Object.keys(errors).length > 0 && step === 2 && <span className="text-xs text-destructive">Some answers are missing.</span>}
        {step < 3 ? (
          <Button onClick={next}>
            Continue
            <ArrowRight />
          </Button>
        ) : (
          <Button onClick={send} disabled={busy || !customerById(client.id)}>
            {busy ? <Loader2 className="animate-spin" /> : <Send />}
            Send link to {first}
          </Button>
        )}
      </div>
    </div>
  )
}

function Who({ client, onChange }: { client: Client; onChange?: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-muted/50 p-3">
      <Avatar className="size-9">
        <AvatarFallback className="text-xs">{initials(client.name)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{client.name}</p>
        <p className="text-xs text-muted-foreground tabular-nums">
          {formatMobile(client.mobile)} · {client.email}
        </p>
      </div>
      {onChange && (
        <Button type="button" variant="link" size="sm" onClick={onChange}>
          Change
        </Button>
      )}
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      <div className="grid items-start gap-3 sm:grid-cols-2">{children}</div>
    </section>
  )
}

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

function Pick({ id, label, value, onChange, options, error }: { id: string; label: string; value: string; onChange: (v: string) => void; options: readonly string[]; error?: string }) {
  return (
    <Field id={id} label={label} error={error}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder="Choose" />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o} value={o}>
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}
