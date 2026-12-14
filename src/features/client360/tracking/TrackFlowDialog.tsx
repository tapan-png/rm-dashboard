/**
 * Linking a client's accounts with them on a call: the RM starts the flow,
 * the client reads out the OTPs they receive. One dialog runs the unified
 * "Track all assets" flow, the flow for a single asset type, and consent
 * renewal, as in the app's Track your assets.
 */
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { profileOf } from '@/api/customers'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { formatMobile } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import { LINKED_TYPES, linkedType, maskMobile, maskPan, MOBILE_RE, PAN_RE, lowerLabel, type TypeStatus } from './assetTypes'
import { discover, renewConsent, saveFound, type DiscoverInput, type FoundAccount } from './discover'
import { AaFooter, ConsentCard, Discovery, Field, OtpStep, ResultSummary, StepActions, StepHead, type DiscoveryJob } from './FlowBits'
import type { LinkedTypeId } from './store'

export type FlowMode = { kind: 'all' } | { kind: 'type'; typeId: LinkedTypeId } | { kind: 'renew'; typeId: LinkedTypeId }

type StepId = 'confirm' | 'choose' | 'consent' | 'aaOtp' | 'pan' | 'mfcOtp' | 'uan' | 'epfOtp' | 'pran' | 'craOtp' | 'insMethod' | 'policy' | 'pick' | 'discover' | 'result'

const AA_TYPES: LinkedTypeId[] = ['stocks', 'bank', 'nps', 'insurance']
/** Who we ask when nothing turns up */
const DEFAULT_SOURCE: Record<LinkedTypeId, string> = {
  mf: 'MF Central',
  stocks: 'CDSL and NSDL',
  bank: 'Banks on Finvu',
  nps: 'Protean CRA',
  epf: 'EPFO',
  insurance: 'Insurance repository',
}
const INSURERS = ['HDFC Life', 'ICICI Lombard', 'LIC']
const UAN_RE = /^\d{12}$/
const PRAN_RE = /^\d{12}$/
const POLICY_RE = /^[A-Z0-9/-]{6,20}$/i

export function TrackFlowDialog({ client, statuses, mode, onClose }: { client: Client; statuses: Record<LinkedTypeId, TypeStatus>; mode: FlowMode | null; onClose: () => void }) {
  return (
    <Dialog open={!!mode} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg" onFocusOutside={(e) => e.preventDefault()} onInteractOutside={(e) => e.preventDefault()}>
        {mode && <Flow key={JSON.stringify(mode)} client={client} statuses={statuses} mode={mode} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function Flow({ client, statuses, mode, onClose }: { client: Client; statuses: Record<LinkedTypeId, TypeStatus>; mode: FlowMode; onClose: () => void }) {
  const first = client.name.split(' ')[0]
  const profile = useMemo(() => profileOf(client), [client])
  const [mobile, setMobile] = useState(client.mobile)
  const [pan, setPan] = useState(profile.pan)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  // Unified flow: everything not linked yet, plus expired consents to renew
  const choosable = LINKED_TYPES.filter((t) => statuses[t.id].state !== 'linked').map((t) => t.id)
  const [chosen, setChosen] = useState<Set<LinkedTypeId>>(() => new Set(mode.kind === 'all' ? choosable : [mode.typeId]))
  const [uan, setUan] = useState('')
  const [pran, setPran] = useState('')
  const [insMethod, setInsMethod] = useState<'aa' | 'policy'>('aa')
  const [insurer, setInsurer] = useState(INSURERS[0])
  const [policyNo, setPolicyNo] = useState('')
  const [picked, setPicked] = useState<Set<string> | null>(null)
  const [jobs, setJobs] = useState<DiscoveryJob[]>([])
  const [at, setAt] = useState(0)
  const [error, setError] = useState('')

  const typeId = mode.kind === 'all' ? null : mode.typeId
  const renewing = (t: LinkedTypeId) => statuses[t].state === 'expired'
  const fetchTypes = [...chosen].filter((t) => !renewing(t))
  const aaChosen = [...chosen].filter((t) => AA_TYPES.includes(t))

  const steps: StepId[] = (() => {
    if (mode.kind === 'renew') return ['consent', 'aaOtp', 'result']
    if (mode.kind === 'all') {
      const s: StepId[] = ['confirm', 'choose']
      if (aaChosen.length) s.push('consent', 'aaOtp')
      if (fetchTypes.includes('mf')) s.push('mfcOtp')
      if (fetchTypes.includes('epf')) s.push('uan', 'epfOtp')
      s.push('discover', 'result')
      return s
    }
    switch (mode.typeId) {
      case 'mf':
        return ['pan', 'mfcOtp', 'discover', 'result']
      case 'stocks':
      case 'bank':
        return ['consent', 'aaOtp', 'pick', 'discover', 'result']
      case 'nps':
        return ['pran', 'craOtp', 'discover', 'result']
      case 'epf':
        return ['uan', 'epfOtp', 'discover', 'result']
      case 'insurance':
        return insMethod === 'aa' ? ['insMethod', 'consent', 'aaOtp', 'pick', 'discover', 'result'] : ['insMethod', 'policy', 'discover', 'result']
    }
  })()
  const inputSteps: StepId[] = steps.filter((s) => s !== 'discover' && s !== 'result')
  const step = steps[at]
  const num = inputSteps.indexOf(step) + 1
  const total = inputSteps.length
  const next = () => {
    setError('')
    setAt((i) => Math.min(i + 1, steps.length - 1))
  }
  const back =
    at > 0 && step !== 'result'
      ? () => {
          setError('')
          setAt((i) => i - 1)
        }
      : undefined
  const masked = maskMobile(mobile)
  const input: DiscoverInput = { uan: uan || undefined, pran: pran || undefined, policy: typeId === 'insurance' && insMethod === 'policy' ? { insurer, number: policyNo } : undefined }

  // Found for the single-type flows that let the RM pick accounts first
  const candidates: FoundAccount[] = useMemo(() => (typeId && (typeId === 'stocks' || typeId === 'bank' || typeId === 'insurance') ? discover(client, typeId) : []), [client, typeId])
  const pickedSet = picked ?? new Set(candidates.map((c) => c.key))

  const buildJobs = (): DiscoveryJob[] => {
    const types: LinkedTypeId[] = mode.kind === 'all' ? fetchTypes : mode.kind === 'type' ? [mode.typeId] : []
    return types.flatMap((t) => {
      let found = discover(client, t, input)
      if (mode.kind === 'type' && steps.includes('pick')) found = candidates.filter((c) => pickedSet.has(c.key))
      if (!found.length) return [{ id: `${t}-none`, source: DEFAULT_SOURCE[t], typeId: t, found: [] }]
      return found.map((f) => ({ id: `${t}-${f.key}`, source: f.institution, typeId: t, found: [f] }))
    })
  }
  const startDiscovery = () => {
    setJobs(buildJobs())
    next()
  }
  /** On to the next step, building the discovery list when that's next */
  const advance = () => (steps[at + 1] === 'discover' ? startDiscovery() : next())
  const finish = () => {
    const byType = new Map<LinkedTypeId, FoundAccount[]>()
    jobs.forEach((j) => byType.set(j.typeId, [...(byType.get(j.typeId) ?? []), ...j.found]))
    byType.forEach((found, t) => found.length && saveFound(client.id, t, found))
    if (mode.kind === 'all') [...chosen].filter(renewing).forEach((t) => renewConsent(client.id, t, statuses[t].accounts.map((a) => a.id)))
    next()
  }
  const renewedTypes: LinkedTypeId[] = mode.kind === 'renew' ? [mode.typeId] : mode.kind === 'all' ? [...chosen].filter(renewing) : []

  const title = mode.kind === 'all' ? 'Track all assets' : mode.kind === 'renew' ? `Renew consent: ${lowerLabel(mode.typeId)}` : `Track ${lowerLabel(mode.typeId)}`

  const body = (() => {
    switch (step) {
      case 'confirm': {
        const mobileErr = touched.mobile && !MOBILE_RE.test(mobile) ? 'Enter a 10-digit Indian mobile number starting with 6 to 9.' : ''
        const panErr = touched.pan && !PAN_RE.test(pan) ? 'PAN is 5 letters, 4 digits and a letter, like ABCDE1234F.' : ''
        return (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              setTouched({ mobile: true, pan: true })
              if (MOBILE_RE.test(mobile) && PAN_RE.test(pan)) next()
            }}
          >
            <StepHead step={num} total={total} title="Confirm their mobile and PAN">
              Accounts are found by the mobile and PAN they’re registered with. The OTPs go to this mobile, so check it with {first}.
            </StepHead>
            <Field id="trk-mobile" label="Mobile number" error={mobileErr} hint={`From their profile: ${formatMobile(client.mobile)}`}>
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">+91</span>
                <Input id="trk-mobile" inputMode="numeric" value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} onBlur={() => setTouched((t) => ({ ...t, mobile: true }))} aria-invalid={!!mobileErr} aria-describedby={mobileErr ? 'trk-mobile-error' : undefined} className="tabular-nums" />
              </div>
            </Field>
            <Field id="trk-pan" label="PAN" error={panErr} hint={`From their profile: ${maskPan(profile.pan)}`}>
              <Input id="trk-pan" value={pan} maxLength={10} onChange={(e) => setPan(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))} onBlur={() => setTouched((t) => ({ ...t, pan: true }))} aria-invalid={!!panErr} aria-describedby={panErr ? 'trk-pan-error' : undefined} className="uppercase tabular-nums" />
            </Field>
            <StepActions>
              <Button type="submit">Continue</Button>
            </StepActions>
          </form>
        )
      }
      case 'choose':
        return (
          <div className="space-y-4">
            <StepHead step={num} total={total} title="Choose what to fetch">
              Everything not linked yet is ticked. Property, gold and other assets are added by hand from the Portfolio tab.
            </StepHead>
            <ul className="divide-y rounded-lg border">
              {LINKED_TYPES.map((t) => {
                const st = statuses[t.id]
                const linked = st.state === 'linked'
                const on = chosen.has(t.id)
                const Icon = t.icon
                return (
                  <li key={t.id}>
                    <label className={cn('flex items-start gap-3 px-3 py-2.5', linked ? 'cursor-default' : 'cursor-pointer hover:bg-muted/40')}>
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 accent-primary"
                        checked={linked || on}
                        disabled={linked}
                        onChange={() => {
                          setError('')
                          setChosen((s) => {
                            const n = new Set(s)
                            if (n.has(t.id)) n.delete(t.id)
                            else n.add(t.id)
                            return n
                          })
                        }}
                      />
                      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{t.label}</span>
                        <span className="block text-xs text-muted-foreground">{linked ? 'Already linked. It updates every day.' : st.state === 'expired' ? 'Consent expired. This renews it.' : `${t.covers}. Through ${t.via}.`}</span>
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
            {error && <p className="text-xs text-destructive">{error}</p>}
            <StepActions onBack={back}>
              <Button type="button" onClick={() => (chosen.size ? advance() : setError('Pick at least one asset type to fetch.'))}>
                Continue
              </Button>
            </StepActions>
          </div>
        )
      case 'consent': {
        const types = mode.kind === 'all' ? aaChosen : [typeId!]
        return (
          <div className="space-y-4">
            <StepHead step={num} total={total} title={mode.kind === 'renew' ? 'Renew their consent' : 'Consent they’ll approve'}>
              {mode.kind === 'renew'
                ? `Their Account Aggregator consent ran out, so values are old. Renewing it with an OTP starts daily updates again.`
                : `Read this out to ${first}. They approve it with the Finvu OTP in the next step and can revoke it in Finvu any time.`}
            </StepHead>
            <ConsentCard types={types} renew={mode.kind === 'renew'} />
            {mode.kind === 'all' && fetchTypes.includes('mf') && <p className="text-xs text-muted-foreground">Mutual funds come from MF Central with a separate OTP, after this one.</p>}
            <AaFooter />
            <StepActions onBack={back}>
              <Button type="button" onClick={next}>
                Continue
              </Button>
            </StepActions>
          </div>
        )
      }
      case 'aaOtp':
        return (
          <OtpStep
            key="aa"
            step={num}
            total={total}
            title={mode.kind === 'renew' ? 'Approve the renewal' : 'Approve with Finvu'}
            sender="Finvu"
            what={`Finvu, the Account Aggregator, sends an OTP to approve the consent.`}
            mobile={masked}
            clientFirst={first}
            verifyLabel={mode.kind === 'renew' ? 'Verify and renew' : 'Verify and approve'}
            onBack={back}
            onVerified={() => {
              if (mode.kind === 'renew') {
                renewConsent(client.id, mode.typeId, statuses[mode.typeId].accounts.map((a) => a.id))
                setJobs([])
                next()
              } else advance()
            }}
            footer={<AaFooter />}
          />
        )
      case 'pan': {
        const panErr = touched.pan && !PAN_RE.test(pan) ? 'PAN is 5 letters, 4 digits and a letter, like ABCDE1234F.' : ''
        return (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              setTouched((t) => ({ ...t, pan: true }))
              if (PAN_RE.test(pan)) advance()
            }}
          >
            <StepHead step={num} total={total} title="Confirm their PAN">
              MF Central finds funds from every fund house by PAN, whichever app or distributor they were bought through.
            </StepHead>
            <Field id="trk-pan1" label="PAN" error={panErr} hint={`From their profile: ${maskPan(profile.pan)}`}>
              <Input id="trk-pan1" value={pan} maxLength={10} onChange={(e) => setPan(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))} onBlur={() => setTouched((t) => ({ ...t, pan: true }))} aria-invalid={!!panErr} aria-describedby={panErr ? 'trk-pan1-error' : undefined} className="uppercase tabular-nums" />
            </Field>
            <StepActions onBack={back}>
              <Button type="submit">Continue</Button>
            </StepActions>
          </form>
        )
      }
      case 'mfcOtp':
        return (
          <OtpStep
            key="mfc"
            step={num}
            total={total}
            title="Fetch mutual funds from MF Central"
            sender="MF Central"
            what={`MF Central sends an OTP to the mobile registered with PAN ${maskPan(pan)}. It covers folios at CAMS and KFintech.`}
            mobile={masked}
            clientFirst={first}
            onBack={back}
            onVerified={advance}
          />
        )
      case 'uan':
      case 'pran': {
        const isUan = step === 'uan'
        const v = isUan ? uan : pran
        const ok = (isUan ? UAN_RE : PRAN_RE).test(v)
        const err = touched[step] && !ok ? `${isUan ? 'UAN' : 'PRAN'} is 12 digits.` : ''
        return (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              setTouched((t) => ({ ...t, [step]: true }))
              if (ok) advance()
            }}
          >
            <StepHead step={num} total={total} title={isUan ? 'Their UAN' : 'Their PRAN'}>
              {isUan ? 'The Universal Account Number is on their payslip or the EPFO member portal. It brings in EPF with every employer.' : 'The Permanent Retirement Account Number is on their NPS card or statement.'}
            </StepHead>
            <Field id={`trk-${step}`} label={isUan ? 'UAN' : 'PRAN'} error={err} hint="12 digits">
              <Input id={`trk-${step}`} inputMode="numeric" value={v} onChange={(e) => (isUan ? setUan : setPran)(e.target.value.replace(/\D/g, '').slice(0, 12))} onBlur={() => setTouched((t) => ({ ...t, [step]: true }))} aria-invalid={!!err} aria-describedby={err ? `trk-${step}-error` : undefined} className="tabular-nums" />
            </Field>
            <StepActions onBack={back}>
              <Button type="submit">Continue</Button>
            </StepActions>
          </form>
        )
      }
      case 'epfOtp':
        return <OtpStep key="epf" step={num} total={total} title="Verify with EPFO" sender="EPFO" what={`EPFO sends an OTP to the mobile linked to UAN ••${uan.slice(-4)}.`} mobile={masked} clientFirst={first} onBack={back} onVerified={advance} />
      case 'craOtp':
        return <OtpStep key="cra" step={num} total={total} title="Verify with Protean CRA" sender="Protean CRA" what={`The NPS record keeper sends an OTP to the mobile linked to PRAN ••${pran.slice(-4)}.`} mobile={masked} clientFirst={first} onBack={back} onVerified={advance} />
      case 'insMethod':
        return (
          <div className="space-y-4">
            <StepHead step={num} total={total} title="How to find their policies" />
            <div className="space-y-2" role="radiogroup" aria-label="How to find policies">
              {(
                [
                  ['aa', 'Through the Account Aggregator', 'Finds every policy on their mobile and PAN in the insurance repository. One OTP.'],
                  ['policy', 'By policy number', 'For one policy at a time, when it isn’t in the repository.'],
                ] as const
              ).map(([k, t, d]) => (
                <label key={k} className={cn('flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5', insMethod === k && 'border-primary')}>
                  <input type="radio" name="ins-method" className="mt-0.5 accent-primary" checked={insMethod === k} onChange={() => setInsMethod(k)} />
                  <span>
                    <span className="block text-sm font-medium">{t}</span>
                    <span className="block text-xs text-muted-foreground">{d}</span>
                  </span>
                </label>
              ))}
            </div>
            <StepActions onBack={back}>
              <Button type="button" onClick={next}>
                Continue
              </Button>
            </StepActions>
          </div>
        )
      case 'policy': {
        const ok = POLICY_RE.test(policyNo)
        const err = touched.policy && !ok ? 'Enter the policy number as printed: 6 to 20 letters, digits, / or -.' : ''
        return (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              setTouched((t) => ({ ...t, policy: true }))
              if (ok) advance()
            }}
          >
            <StepHead step={num} total={total} title="Add a policy by number">
              We check it with the insurer against {first}’s PAN.
            </StepHead>
            <Field id="trk-insurer" label="Insurer">
              <select id="trk-insurer" value={insurer} onChange={(e) => setInsurer(e.target.value)} className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm">
                {INSURERS.map((i) => (
                  <option key={i}>{i}</option>
                ))}
              </select>
            </Field>
            <Field id="trk-policy" label="Policy number" error={err}>
              <Input id="trk-policy" value={policyNo} onChange={(e) => setPolicyNo(e.target.value.toUpperCase().slice(0, 20))} onBlur={() => setTouched((t) => ({ ...t, policy: true }))} aria-invalid={!!err} aria-describedby={err ? 'trk-policy-error' : undefined} className="tabular-nums" />
            </Field>
            <StepActions onBack={back}>
              <Button type="submit">Find policy</Button>
            </StepActions>
          </form>
        )
      }
      case 'pick': {
        const noun = typeId === 'stocks' ? 'demats' : typeId === 'bank' ? 'bank accounts' : 'policies'
        return (
          <div className="space-y-4">
            <StepHead step={num} total={total} title={candidates.length ? `Pick the ${noun} to track` : `No ${noun} found`}>
              {candidates.length ? `Finvu found these on ${masked}. All are ticked; untick any ${first} doesn’t want to share.` : `Nothing on ${masked} and PAN ${maskPan(pan)}. ${typeId === 'insurance' ? 'Go back and add the policy by its number.' : `${first} may hold them under another number.`}`}
            </StepHead>
            {candidates.length > 0 && (
              <ul className="divide-y rounded-lg border">
                {candidates.map((c) => (
                  <li key={c.key}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-muted/40">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={pickedSet.has(c.key)}
                        onChange={() => {
                          setError('')
                          const n = new Set(pickedSet)
                          if (n.has(c.key)) n.delete(c.key)
                          else n.add(c.key)
                          setPicked(n)
                        }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{c.institution}</span>
                        <span className="block text-xs text-muted-foreground">
                          {c.label} · {c.account}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {error && <p className="text-xs text-destructive">{error}</p>}
            <AaFooter />
            <StepActions onBack={back}>
              {candidates.length ? (
                <Button type="button" onClick={() => (pickedSet.size ? startDiscovery() : setError(`Pick at least one of the ${noun}.`))}>
                  Track {pickedSet.size || ''} selected
                </Button>
              ) : (
                <Button type="button" variant="outline" onClick={onClose}>
                  Close
                </Button>
              )}
            </StepActions>
          </div>
        )
      }
      case 'discover':
        return <Discovery jobs={jobs} onDone={finish} />
      case 'result':
        return (
          <div className="space-y-4">
            <ResultSummary jobs={jobs} clientFirst={first} renewed={renewedTypes} />
            <StepActions>
              <Button
                type="button"
                onClick={() => {
                  const n = jobs.reduce((s, j) => s + j.found.length, 0)
                  if (n || renewedTypes.length) toast.success(n ? `Linked ${n} ${n === 1 ? 'account' : 'accounts'} for ${first}.` : `Consent renewed for ${first}.`)
                  onClose()
                }}
              >
                Done
              </Button>
            </StepActions>
          </div>
        )
    }
  })()

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {mode.kind === 'all' ? `With ${first} on the call. They share each OTP they receive and you enter it here.` : mode.kind === 'type' ? `${linkedType(mode.typeId).covers}. Through ${linkedType(mode.typeId).via}.` : `${first} shares the OTP from Finvu.`}
        </DialogDescription>
      </DialogHeader>
      {body}
    </>
  )
}
