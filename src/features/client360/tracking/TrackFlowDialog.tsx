/**
 * Linking a client's accounts with them on a call: the RM runs the flow, the
 * client reads out each OTP they receive. One dialog runs the unified "Track
 * all assets" flow, the flow for a single asset type and consent renewal, all
 * from the same steps, in the order of the app's Track your assets:
 *
 * - Mutual funds: MF Central first (OTP, All AMCs, generate and download the
 *   CAS QR, upload it), then the Account Aggregator to pick the folios that
 *   update daily.
 * - Account Aggregator types (stocks, bank, NPS, insurance): Finvu OTP, Finvu
 *   finds the accounts on the mobile, the client picks them and approves the
 *   consent, then each institution not yet linked with Finvu sends its own OTP.
 * - EPF: UAN and the EPFO OTP.
 */
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, ImageUp, Info, Loader2, X } from 'lucide-react'
import { toast } from 'sonner'
import { profileOf } from '@/api/customers'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { formatMobile } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import { LINKED_TYPES, linkedType, maskMobile, maskPan, MOBILE_RE, PAN_RE, lowerLabel, TYPE_LABEL, type TypeStatus } from './assetTypes'
import { discover, renewConsent, saveFound, type FoundAccount } from './discover'
import { AaFooter, AccountGroups, CasQr, ConsentCard, Discovery, Field, FindingStep, McFrame, MF_STEPS, OtpEntry, OtpStep, ResultSummary, StepActions, StepHead, useOtp, type DiscoveryJob, type PickGroup } from './FlowBits'
import type { LinkedTypeId } from './store'

export type FlowMode = { kind: 'all' } | { kind: 'type'; typeId: LinkedTypeId } | { kind: 'renew'; typeId: LinkedTypeId }

type StepId = 'confirm' | 'choose' | 'mfIntro' | 'mfcOtp' | 'mfcQr' | 'mfcReady' | 'qrUpload' | 'aaOtp' | 'aaFind' | 'aaFound' | 'fipOtp' | 'consent' | 'uan' | 'epfOtp' | 'insMethod' | 'policy' | 'fetch' | 'result'
interface Step {
  id: StepId
  /** Institution sending its own OTP, for fipOtp */
  fip?: string
}
/** Steps that move on by themselves: no counter, and Back skips over them */
const AUTO: StepId[] = ['aaFind', 'fetch', 'result']
/** Linked through Finvu. Mutual funds too, after MF Central, so the folios update daily. */
const AA_TYPES: LinkedTypeId[] = ['mf', 'stocks', 'bank', 'nps', 'insurance']
/** Who we ask when nothing turns up */
const DEFAULT_SOURCE: Record<LinkedTypeId, string> = {
  mf: 'Finvu',
  stocks: 'CDSL and NSDL',
  bank: 'Banks on Finvu',
  nps: 'Protean CRA',
  epf: 'EPFO',
  insurance: 'Insurance repository',
}
/** What Finvu looks for, mid-sentence */
const AA_NOUN: Record<LinkedTypeId, string> = {
  mf: 'mutual funds',
  stocks: 'demat accounts',
  bank: 'bank accounts',
  nps: 'NPS account',
  epf: 'EPF',
  insurance: 'insurance policies',
}
/** One of them */
const AA_ONE: Record<LinkedTypeId, string> = {
  mf: 'folio',
  stocks: 'demat account',
  bank: 'bank account',
  nps: 'NPS account',
  epf: 'EPF account',
  insurance: 'policy',
}
/** What an institution's own OTP links */
const FIP_NOUN: Record<LinkedTypeId, string> = {
  mf: 'folios',
  stocks: 'demat',
  bank: 'account',
  nps: 'NPS account',
  epf: 'EPF',
  insurance: 'policies',
}
const INSURERS = ['HDFC Life', 'ICICI Lombard', 'LIC']
const UAN_RE = /^\d{12}$/
const POLICY_RE = /^[A-Z0-9/-]{6,20}$/i
const QR_FILE = 'mfcentral_cas_qr.png'

export function TrackFlowDialog({ client, statuses, mode, onClose }: { client: Client; statuses: Record<LinkedTypeId, TypeStatus>; mode: FlowMode | null; onClose: () => void }) {
  return (
    <Dialog open={!!mode} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" onFocusOutside={(e) => e.preventDefault()} onInteractOutside={(e) => e.preventDefault()}>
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
  const [insMethod, setInsMethod] = useState<'aa' | 'policy'>('aa')
  const [insurer, setInsurer] = useState(INSURERS[0])
  const [policyNo, setPolicyNo] = useState('')
  // MF Central
  const [allAmcs, setAllAmcs] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [qrFile, setQrFile] = useState<string | null>(null)
  const [mfcDone, setMfcDone] = useState(false)
  // Account Aggregator: items the client unticked, and whether they denied the consent
  const [off, setOff] = useState<Set<string>>(() => new Set())
  const [denied, setDenied] = useState(false)
  const [jobs, setJobs] = useState<DiscoveryJob[]>([])
  const [at, setAt] = useState(0)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const typeId = mode.kind === 'all' ? null : mode.typeId
  const renewing = (t: LinkedTypeId) => statuses[t].state === 'expired'
  const fetchTypes = mode.kind === 'renew' ? [] : [...chosen].filter((t) => !renewing(t))
  const renewTypes: LinkedTypeId[] = mode.kind === 'renew' ? [mode.typeId] : mode.kind === 'all' ? [...chosen].filter(renewing) : []
  const mfOn = fetchTypes.includes('mf')
  const epfOn = fetchTypes.includes('epf')
  const aaTypes = fetchTypes.filter((t) => AA_TYPES.includes(t) && !(t === 'insurance' && mode.kind === 'type' && insMethod === 'policy'))
  const aaStage = aaTypes.length > 0 || (mode.kind === 'all' && renewTypes.length > 0)
  const masked = maskMobile(mobile)

  // What Finvu finds on the client's mobile, by asset type
  const found = useMemo(() => Object.fromEntries(AA_TYPES.map((t) => [t, discover(client, t)])) as Record<LinkedTypeId, FoundAccount[]>, [client])
  const groups: PickGroup[] = aaTypes.flatMap((t) =>
    found[t].map((f, i) => ({
      key: `${t}:${f.key}`,
      typeId: t,
      institution: f.institution,
      // Accounts the client already shared once are linked with Finvu; the rest, like NPS at the CRA, send their own OTP
      needsOtp: !f.restore && (t === 'nps' || i % 2 === 1),
      items:
        t === 'mf' && f.holdings.length
          ? f.holdings.map((h) => ({ key: `${t}:${f.key}:${h.id}`, name: h.name, detail: h.account ?? '' }))
          : [{ key: `${t}:${f.key}`, name: f.account, detail: f.label }],
    })),
  )
  const isOn = (key: string) => !off.has(key)
  const groupOn = (g: PickGroup) => g.items.some((it) => isOn(it.key))
  const fips = denied ? [] : [...new Set(groups.filter((g) => g.needsOtp && groupOn(g)).map((g) => g.institution))]
  const fipType = (fip: string) => groups.find((g) => g.institution === fip)?.typeId ?? 'bank'

  const steps: Step[] = (() => {
    if (mode.kind === 'renew') return [{ id: 'aaOtp' }, { id: 'consent' }, { id: 'result' }]
    const s: StepId[] = []
    if (mode.kind === 'all') s.push('confirm', 'choose')
    if (mfOn) s.push('mfIntro', 'mfcOtp', 'mfcQr', 'mfcReady', 'qrUpload')
    if (typeId === 'insurance') s.push('insMethod', ...(insMethod === 'policy' ? (['policy'] as const) : []))
    const out: Step[] = s.map((id) => ({ id }))
    if (aaStage) out.push({ id: 'aaOtp' }, { id: 'aaFind' }, { id: 'aaFound' }, ...fips.map((fip) => ({ id: 'fipOtp' as const, fip })))
    if (epfOn) out.push({ id: 'uan' }, { id: 'epfOtp' })
    out.push({ id: 'fetch' }, { id: 'result' })
    return out
  })()
  const step = steps[Math.min(at, steps.length - 1)]
  const total = steps.filter((s) => !AUTO.includes(s.id)).length
  const num = steps.slice(0, at + 1).filter((s) => !AUTO.includes(s.id)).length

  const buildJobs = (noAa = denied): DiscoveryJob[] => {
    const out: DiscoveryJob[] = []
    aaTypes.forEach((t) => {
      const fs = found[t]
      if (t === 'mf') {
        fs.forEach((f) => {
          const g = groups.find((x) => x.key === `mf:${f.key}`)
          const picked = !noAa && !!g && groupOn(g)
          const holdings = f.holdings.filter((h) => isOn(`mf:${f.key}:${h.id}`))
          // From MF Central every folio comes in; through Finvu only the ones picked
          if (mfcDone) out.push({ id: `mf-${f.key}`, source: `MF Central · ${f.institution}`, typeId: 'mf', found: [{ ...f, via: picked ? 'aa' : 'mfc' }] })
          else if (picked) out.push({ id: `mf-${f.key}`, source: f.institution, typeId: 'mf', found: [{ ...f, via: 'aa', holdings: f.restore ? f.holdings : holdings }] })
        })
        if (!fs.length && !noAa) out.push({ id: 'mf-none', source: DEFAULT_SOURCE.mf, typeId: 'mf', found: [] })
        return
      }
      if (noAa) return
      if (!fs.length) {
        out.push({ id: `${t}-none`, source: DEFAULT_SOURCE[t], typeId: t, found: [] })
        return
      }
      fs.filter((f) => isOn(`${t}:${f.key}`)).forEach((f) => out.push({ id: `${t}-${f.key}`, source: f.institution, typeId: t, found: [f] }))
    })
    if (epfOn) {
      const fs = discover(client, 'epf', { uan })
      if (!fs.length) out.push({ id: 'epf-none', source: DEFAULT_SOURCE.epf, typeId: 'epf', found: [] })
      fs.forEach((f) => out.push({ id: `epf-${f.key}`, source: f.institution, typeId: 'epf', found: [f] }))
    }
    if (typeId === 'insurance' && insMethod === 'policy') {
      const fs = discover(client, 'insurance', { policy: { insurer, number: policyNo } })
      fs.forEach((f) => out.push({ id: `insurance-${f.key}`, source: f.institution, typeId: 'insurance', found: [f] }))
    }
    return out
  }
  /** Moves to a step, building the fetch list when that's where it lands */
  const goTo = (i: number, noAa?: boolean) => {
    setError('')
    if (steps[i]?.id === 'fetch') setJobs(buildJobs(noAa))
    setAt(i)
  }
  const next = () => goTo(at + 1)
  const prevIndex = (() => {
    for (let i = at - 1; i >= 0; i--) if (!AUTO.includes(steps[i].id)) return i
    return -1
  })()
  const back = prevIndex >= 0 && !AUTO.includes(step.id) ? () => goTo(prevIndex) : undefined

  /** Past MF Central without the QR: Finvu still brings in the folios picked there */
  const skipMfc = () => {
    setMfcDone(false)
    goTo(steps.findIndex((s) => s.id === 'qrUpload') + 1)
  }
  /** The client denied the AA consent, or Finvu found nothing to approve */
  const skipAa = (deny: boolean) => {
    const keepsMf = mfOn && mfcDone
    if (!keepsMf && !epfOn) {
      if (deny) toast('Nothing was shared', { description: `You can link ${first}’s accounts any time.` })
      onClose()
      return
    }
    // With the consent denied there are no institution OTPs, so what follows is EPF or the fetch
    const after = steps.findIndex((s) => s.id === 'aaFound') + 1
    const target = steps.slice(after).find((s) => s.id !== 'fipOtp')
    setDenied(true)
    setError('')
    if (target?.id === 'fetch') setJobs(buildJobs(true))
    setAt(after)
  }
  const approve = () => {
    if (!groups.some(groupOn) && !renewTypes.length) {
      setError('Tick at least one account to track, or deny the consent.')
      return
    }
    setDenied(false)
    if (renewTypes.length) renewTypes.forEach((t) => renewConsent(client.id, t, statuses[t].accounts.map((a) => a.id)))
    next()
  }
  const finish = () => {
    const byType = new Map<LinkedTypeId, FoundAccount[]>()
    jobs.forEach((j) => byType.set(j.typeId, [...(byType.get(j.typeId) ?? []), ...j.found]))
    byType.forEach((f, t) => f.length && saveFound(client.id, t, f))
    next()
  }

  const title = mode.kind === 'all' ? 'Track all assets' : mode.kind === 'renew' ? `Renew consent: ${lowerLabel(mode.typeId)}` : `Track ${lowerLabel(mode.typeId)}`
  const renewed = denied ? [] : renewTypes
  const mfOnlyAa = aaTypes.length === 1 && aaTypes[0] === 'mf'
  const mfJobs = jobs.filter((j) => j.typeId === 'mf' && j.found.length)
  const mfNotes = (() => {
    if (!mfJobs.length) return []
    const hs = mfJobs.flatMap((j) => j.found.flatMap((f) => f.holdings))
    const houses = new Set(hs.map((h) => h.institution)).size
    const daily = denied ? 0 : groups.filter((g) => g.typeId === 'mf').reduce((s, g) => s + g.items.filter((it) => isOn(it.key)).length, 0)
    if (!mfcDone) return [`Mutual funds: ${daily} ${daily === 1 ? 'folio' : 'folios'} linked through Finvu, updating daily. MF Central was skipped, so funds in other folios aren’t counted.`]
    return [`From MF Central: ${hs.length} ${hs.length === 1 ? 'fund' : 'funds'} across ${houses} fund ${houses === 1 ? 'house' : 'houses'}. ${daily >= hs.length ? 'All of them update daily through Finvu.' : daily ? `${daily} ${daily === 1 ? 'folio updates' : 'folios update'} daily through Finvu; the rest stay as fetched from MF Central.` : 'They stay as fetched from MF Central until it’s refreshed.'}`]
  })()

  const skipButton = (
    <Button type="button" variant="ghost" onClick={skipMfc}>
      Skip MF Central
    </Button>
  )

  const body = (() => {
    switch (step.id) {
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
              Everything not linked yet is ticked. Mutual funds come from MF Central first, then everything else through Finvu. Property, gold and other assets are added by hand from the Portfolio tab.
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
              <Button type="button" onClick={() => (chosen.size ? next() : setError('Pick at least one asset type to fetch.'))}>
                Continue
              </Button>
            </StepActions>
          </div>
        )
      case 'mfIntro':
        return (
          <div className="space-y-4">
            <StepHead step={num} total={total} title="Link mutual funds">
              {first}’s mutual funds will be fetched through MF Central.
            </StepHead>
            <ol className="space-y-3">
              {MF_STEPS.map((t, i) => (
                <li key={t} className="flex items-start gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700 tabular-nums">{i + 1}</span>
                  <span>
                    <span className="block text-xs font-medium tracking-wide text-muted-foreground">STEP {i + 1}</span>
                    <span className="block text-sm">{t}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
              <Info className="mt-0.5 size-4 shrink-0" />
              MF Central sends an OTP to {first}’s phone. It covers funds from every fund house, bought through any app.
            </p>
            <StepActions onBack={back}>
              {skipButton}
              <Button type="button" onClick={next}>
                Continue
              </Button>
            </StepActions>
          </div>
        )
      case 'mfcOtp':
        return <MfcOtpStep key="mfc" num={num} total={total} pan={pan} masked={masked} first={first} onBack={back} onVerified={next} />
      case 'mfcQr':
        return (
          <div className="space-y-4">
            <StepHead step={num} total={total} title={MF_STEPS[1]}>
              Include every fund house so no folio is left out.
            </StepHead>
            <McFrame step={2}>
              <div>
                <h4 className="text-base font-semibold">Generate CAS QR</h4>
                <p className="text-sm text-muted-foreground">Choose the fund houses to include</p>
              </div>
              <label className={cn('flex cursor-pointer items-center gap-3 rounded-md border px-3 py-3 text-sm', allAmcs && 'border-brand-700')}>
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={allAmcs}
                  onChange={() => {
                    setAllAmcs((v) => !v)
                    setError('')
                  }}
                  aria-describedby={error ? 'amc-error' : undefined}
                />
                All AMCs
              </label>
              {error && (
                <p id="amc-error" className="text-xs text-destructive">
                  {error}
                </p>
              )}
            </McFrame>
            <StepActions onBack={back}>
              <Button
                type="button"
                disabled={generating}
                onClick={() => {
                  if (!allAmcs) {
                    setError('Select All AMCs so funds from every fund house are included.')
                    return
                  }
                  setGenerating(true)
                  setTimeout(() => {
                    setGenerating(false)
                    next()
                  }, 700)
                }}
              >
                {generating && <Loader2 className="animate-spin" />}
                Generate QR
              </Button>
            </StepActions>
          </div>
        )
      case 'mfcReady':
        return (
          <div className="space-y-4">
            <StepHead step={num} total={total} title={MF_STEPS[2]} />
            <McFrame step={3}>
              <div>
                <h4 className="text-base font-semibold">CAS QR is ready</h4>
                <p className="text-sm text-muted-foreground">Valid for 30 minutes</p>
              </div>
              <div className="mx-auto w-max rounded-md border p-2">
                <CasQr />
              </div>
            </McFrame>
            <StepActions onBack={back}>
              <Button
                type="button"
                onClick={() => {
                  toast.success('QR downloaded', { description: QR_FILE })
                  next()
                }}
              >
                Download QR
              </Button>
            </StepActions>
          </div>
        )
      case 'qrUpload':
        return (
          <div className="space-y-4">
            <StepHead step={num} total={total} title="Upload QR code">
              Upload or paste the QR code from the MF Central website.
            </StepHead>
            {qrFile ? (
              <div className="flex items-center gap-3 rounded-lg border px-3 py-2.5">
                <ImageUp className="size-5 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{qrFile}</span>
                  <span className="flex items-center gap-1 text-xs text-positive-700">
                    <CheckCircle2 className="size-3.5" />
                    QR code read
                  </span>
                </span>
                <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove file" onClick={() => setQrFile(null)}>
                  <X />
                </Button>
              </div>
            ) : (
              <div className={cn('flex flex-col items-center gap-2 rounded-lg border border-dashed bg-muted/40 px-3 py-8', error && 'border-destructive')}>
                <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                  Upload
                </Button>
                <span className="text-xs text-muted-foreground">PNG or JPEG only</span>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  className="sr-only"
                  aria-label="QR code from MF Central"
                  aria-describedby={error ? 'qr-error' : undefined}
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (!f) return
                    if (!['image/png', 'image/jpeg'].includes(f.type)) {
                      setError('That file isn’t a PNG or JPEG. Upload the QR image downloaded from MF Central.')
                      return
                    }
                    setError('')
                    setQrFile(f.name)
                  }}
                />
                <button
                  type="button"
                  className="mt-1 rounded-full bg-muted px-3 py-1 text-xs hover:bg-muted/70"
                  onClick={() => {
                    setError('')
                    setQrFile(QR_FILE)
                  }}
                >
                  Use downloaded QR · {QR_FILE}
                </button>
              </div>
            )}
            {error && (
              <p id="qr-error" className="text-xs text-destructive">
                {error}
              </p>
            )}
            <StepActions onBack={back}>
              {skipButton}
              <Button
                type="button"
                onClick={() => {
                  if (!qrFile) {
                    setError('Upload the QR from MF Central to continue, or skip MF Central.')
                    return
                  }
                  setMfcDone(true)
                  toast(`Fetching ${first}’s mutual funds`, { description: aaStage ? 'Next, pick the folios to update daily.' : 'This carries on in the background.' })
                  next()
                }}
              >
                Continue
              </Button>
            </StepActions>
          </div>
        )
      case 'aaOtp': {
        const [t, d]: [string, ReactNode] =
          mode.kind === 'renew'
            ? ['Log in to Finvu', <>Finvu sent an OTP to {masked}. After logging in, {first} approves the renewed consent.</>]
            : mode.kind === 'all'
              ? ['Log in to Finvu', <>Finvu sent an OTP to {masked}. Finvu is the RBI-regulated Account Aggregator that shares {first}’s accounts with Billions.</>]
              : mfOnlyAa
                ? [
                    'Keep their funds updated daily',
                    <>
                      {mfcDone ? `${first}’s funds from MF Central are on their way. ` : ''}Log in to Finvu to pick the folios that update every day. Finvu sent an OTP to {masked}.
                    </>,
                  ]
                : [`Link their ${AA_NOUN[typeId!]}`, <>Finvu sent an OTP to {masked}. Once {first} logs in, Finvu finds every {AA_ONE[typeId!]} on this mobile.</>]
        return <OtpStep key="aa" step={num} total={total} title={t} what={d} mobile={masked} clientFirst={first} onBack={back} onVerified={next} footer={<AaFooter />} />
      }
      case 'aaFind':
        return (
          <FindingStep
            title={mode.kind === 'all' ? 'Finding their accounts' : `Finding their ${AA_NOUN[typeId!]}`}
            detail={mode.kind === 'all' ? `Checking banks, depositories, fund registrars and NPS linked to ${masked}` : `Checking accounts linked to ${masked}`}
            onDone={next}
          />
        )
      case 'aaFound': {
        const missing = aaTypes.filter((t) => !found[t].length)
        const nothing = !groups.length && !renewTypes.length
        const [t, d] =
          mfOnlyAa && mfcDone
            ? ['Select folios to update daily', 'The folios you pick refresh every day through Finvu. The rest stay as fetched from MF Central.']
            : mfOnlyAa
              ? ['Select folios to track', `Finvu found these on ${masked}. Only the folios ${first} picks are tracked, and they update daily.`]
              : typeId === 'stocks'
                ? ['We found these', 'Pick the demats to track. Along with stocks and ETFs, they bring in gold bonds, REITs and unlisted shares held in them.']
                : typeId === 'bank'
                  ? ['Their bank accounts', 'Accounts already linked with Finvu are ready; the rest need a quick OTP from the bank.']
                  : mode.kind === 'all'
                    ? ['We found these', `Pick the accounts to track on Billions. Ones already linked with Finvu are ready; the rest need a quick OTP.${aaTypes.includes('mf') ? ' Mutual fund folios picked here update daily.' : ''}`]
                    : ['We found these', `Pick the ${AA_NOUN[typeId!]} to track on Billions. ${first} can stop sharing any time.`]
        return (
          <div className="space-y-4">
            <StepHead step={num} total={total} title={nothing ? `No ${mode.kind === 'all' ? 'accounts' : AA_NOUN[typeId!]} found` : t}>
              {nothing ? `Finvu found nothing on ${masked}.` : d}
            </StepHead>
            {groups.length > 0 && (
              <AccountGroups
                groups={groups}
                isOn={isOn}
                onToggle={(key) => {
                  setError('')
                  setOff((s) => {
                    const n = new Set(s)
                    if (n.has(key)) n.delete(key)
                    else n.add(key)
                    return n
                  })
                }}
              />
            )}
            {missing.length > 0 && (
              <ul className="space-y-1 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                {missing.map((m) => (
                  <li key={m} className="flex items-start gap-1.5">
                    <Info className="mt-px size-3.5 shrink-0" />
                    {TYPE_LABEL[m]}: nothing on {masked}. {m === 'nps' ? `${first}’s PRAN may be registered with another mobile.` : `${first} may hold them under another number.`}
                  </li>
                ))}
              </ul>
            )}
            {!nothing && (
              <>
                <ConsentCard types={[...new Set([...groups.map((g) => g.typeId), ...renewTypes])]} />
                <p className="text-xs text-muted-foreground">
                  Read this out to {first}. {fips.length ? `After approval, ${new Intl.ListFormat('en-IN').format(fips)} ${fips.length === 1 ? 'sends' : 'each send'} an OTP to link what isn’t on Finvu yet.` : `${first} can revoke it in Finvu any time.`}
                </p>
              </>
            )}
            {error && <p className="text-xs text-destructive">{error}</p>}
            <AaFooter />
            <StepActions onBack={back}>
              {nothing ? (
                <Button type="button" variant={mfOn && mfcDone ? 'default' : 'outline'} onClick={() => skipAa(false)}>
                  {(mfOn && mfcDone) || epfOn ? 'Continue' : 'Close'}
                </Button>
              ) : (
                <>
                  <Button type="button" variant="ghost" onClick={() => skipAa(true)}>
                    Deny
                  </Button>
                  <Button type="button" onClick={approve}>
                    Approve & proceed
                  </Button>
                </>
              )}
            </StepActions>
          </div>
        )
      }
      case 'fipOtp': {
        const fip = step.fip!
        const i = fips.indexOf(fip)
        return (
          <OtpStep
            key={`fip-${fip}`}
            step={num}
            total={total}
            title={`Verify with ${fip}`}
            what={
              <>
                {fips.length > 1 ? `${i + 1} of ${fips.length}. ` : 'One more step. '}
                {fip} sent an OTP to {masked} to link {first}’s {FIP_NOUN[fipType(fip)]}.
              </>
            }
            mobile={masked}
            clientFirst={first}
            onBack={back}
            onVerified={() => {
              if (i < fips.length - 1) toast.success(`${fip} linked`)
              next()
            }}
            footer={<AaFooter />}
          />
        )
      }
      case 'consent':
        return (
          <div className="space-y-4">
            <StepHead step={num} total={total} title="Approve the renewed consent">
              Their Account Aggregator consent ran out, so values are old. Read this out to {first}; approving it starts daily updates again.
            </StepHead>
            <ConsentCard types={renewTypes} renew />
            <AaFooter />
            <StepActions onBack={back}>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  toast('Consent not renewed', { description: 'Values stay as they were last updated.' })
                  onClose()
                }}
              >
                Deny
              </Button>
              <Button
                type="button"
                onClick={() => {
                  renewTypes.forEach((t) => renewConsent(client.id, t, statuses[t].accounts.map((a) => a.id)))
                  setJobs([])
                  next()
                }}
              >
                Approve & renew
              </Button>
            </StepActions>
          </div>
        )
      case 'uan': {
        const ok = UAN_RE.test(uan)
        const err = touched.uan && !ok ? 'UAN is 12 digits.' : ''
        return (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              setTouched((t) => ({ ...t, uan: true }))
              if (ok) next()
            }}
          >
            <StepHead step={num} total={total} title="Their UAN">
              The Universal Account Number is on their payslip or the EPFO member portal. It brings in EPF with every employer.
            </StepHead>
            <Field id="trk-uan" label="UAN" error={err} hint="12 digits">
              <Input id="trk-uan" inputMode="numeric" value={uan} onChange={(e) => setUan(e.target.value.replace(/\D/g, '').slice(0, 12))} onBlur={() => setTouched((t) => ({ ...t, uan: true }))} aria-invalid={!!err} aria-describedby={err ? 'trk-uan-error' : undefined} className="tabular-nums" />
            </Field>
            <StepActions onBack={back}>
              <Button type="submit">Continue</Button>
            </StepActions>
          </form>
        )
      }
      case 'epfOtp':
        return <OtpStep key="epf" step={num} total={total} title="Verify with EPFO" what={`EPFO sent an OTP to the mobile linked to UAN ••${uan.slice(-4)}.`} mobile={masked} clientFirst={first} onBack={back} onVerified={next} />
      case 'insMethod':
        return (
          <div className="space-y-4">
            <StepHead step={num} total={total} title="How to find their policies" />
            <div className="space-y-2" role="radiogroup" aria-label="How to find policies">
              {(
                [
                  ['aa', 'Through the Account Aggregator', 'Log in to Finvu with an OTP; it finds every policy on their mobile in the insurance repository.'],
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
              if (ok) next()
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
      case 'fetch':
        return <Discovery jobs={jobs} onDone={finish} />
      case 'result':
        return (
          <div className="space-y-4">
            <ResultSummary jobs={jobs} clientFirst={first} renewed={renewed} notes={mfNotes} />
            <StepActions>
              <Button
                type="button"
                onClick={() => {
                  const n = jobs.reduce((s, j) => s + j.found.length, 0)
                  if (n || renewed.length) toast.success(n ? `Linked ${n} ${n === 1 ? 'account' : 'accounts'} for ${first}.` : `Consent renewed for ${first}.`)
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

/** MF Central step 1: verify identity with the OTP sent to the mobile on their PAN */
function MfcOtpStep({ num, total, pan, masked, first, onBack, onVerified }: { num: number; total: number; pan: string; masked: string; first: string; onBack?: () => void; onVerified: () => void }) {
  const otp = useOtp(onVerified)
  return (
    <div className="space-y-4">
      <StepHead step={num} total={total} title={MF_STEPS[0]} />
      <McFrame step={1}>
        <div>
          <h4 className="text-base font-semibold">Verify identity</h4>
          <p className="text-sm text-muted-foreground tabular-nums">
            PAN {maskPan(pan)} · OTP sent to {masked}
          </p>
        </div>
        <OtpEntry otp={otp} mobile={masked} clientFirst={first} id="mfc-otp" />
      </McFrame>
      <StepActions onBack={onBack}>
        <Button type="button" onClick={otp.verify} disabled={otp.verifying}>
          {otp.verifying && <Loader2 className="animate-spin" />}
          Verify OTP
        </Button>
      </StepActions>
    </div>
  )
}
