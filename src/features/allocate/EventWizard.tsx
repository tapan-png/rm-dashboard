import { useState, type ReactNode } from 'react'
import { addMonths, format } from 'date-fns'
import { ArrowRight, Check } from 'lucide-react'
import { toast } from 'sonner'
import { createEvent, defaultReviewBy, effectiveTargets, previewEvent, resolveSlots, submitEvent, today, type NewEvent } from '@/api/allocate'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/hooks/useAuth'
import { formatCompactINR, formatDate, formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'
import { EVENT_TYPE_LABEL, IMPLEMENTATION_LABEL, type AllocCategory, type EventType, type Implementation, type MasterModel, type Priority, type UniverseFund } from '@/types/allocate'
import { FundStatusBadge, PriorityBadge } from './bits'
import { DELTA_EVENT_TYPES, EVENT_TYPE_HINT, FUND_EVENT_TYPES, PRIORITIES, PRIORITY_META, type EventPrefill } from './rebalanceShared'

const STEPS = ['Type and reason', 'Scope and change', 'Timing', 'Preview'] as const
const ymd = (d: Date) => format(d, 'yyyy-MM-dd')

/** Errors for one step; empty means the step is good */
type Errors = Partial<Record<string, string>>

export function EventWizard({ open, prefill, models, universe, onClose, onSaved }: { open: boolean; prefill: EventPrefill | null; models: MasterModel[]; universe: UniverseFund[]; onClose: () => void; onSaved: (id: string) => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        {open && <Body key={JSON.stringify(prefill)} prefill={prefill ?? {}} models={models} universe={universe} onClose={onClose} onSaved={onSaved} />}
      </DialogContent>
    </Dialog>
  )
}

function Body({ prefill, models, universe, onClose, onSaved }: { prefill: EventPrefill; models: MasterModel[]; universe: UniverseFund[]; onClose: () => void; onSaved: (id: string) => void }) {
  const { profile } = useAuth()
  const live = models.filter((m) => m.status !== 'retired')
  const [step, setStep] = useState(0)
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)

  const [type, setType] = useState<EventType>(prefill.type ?? 'fund-replacement')
  const [title, setTitle] = useState(prefill.title ?? '')
  const [reason, setReason] = useState(prefill.reason ?? '')
  const [modelIds, setModelIds] = useState<string[]>(prefill.modelIds ?? [])
  const [fromFundId, setFromFundId] = useState(prefill.fromFundId ?? '')
  const [toFundId, setToFundId] = useState(prefill.toFundId ?? '')
  const [deltas, setDeltas] = useState<Partial<Record<AllocCategory, string>>>(() => Object.fromEntries(Object.entries(prefill.deltas ?? {}).map(([k, v]) => [k, String(v)])))
  const firstPriority = prefill.priority ?? (prefill.type === 'fund-exit' ? 'P1' : prefill.type === 'tactical' ? 'P3' : 'P2')
  const [implementation, setImplementation] = useState<Implementation>(prefill.implementation ?? (prefill.type === 'tactical' || prefill.type === 'hold-only' ? 'contribution-first' : 'staged-sale'))
  const [priority, setPriority] = useState<Priority>(firstPriority)
  const [reviewBy, setReviewBy] = useState(defaultReviewBy(firstPriority))
  const [expiresOn, setExpiresOn] = useState(prefill.expiresOn ?? '')

  const chosen = live.filter((m) => modelIds.includes(m.id))
  const isFund = FUND_EVENT_TYPES.includes(type)
  const isDelta = DELTA_EVENT_TYPES.includes(type)

  // "From" funds: what the chosen models resolve to now, plus funds research has flagged in their categories
  const fromOptions = (() => {
    const resolved = new Map<string, UniverseFund>()
    for (const m of chosen) for (const s of resolveSlots(m, universe)) if (s.fund) resolved.set(s.fund.id, s.fund)
    const cats = new Set(chosen.flatMap((m) => m.categories.map((c) => c.category)))
    const flagged = universe.filter((f) => cats.has(f.category) && !resolved.has(f.id) && (!f.open || !['preferred', 'approved'].includes(f.status)))
    return { resolved: [...resolved.values()], flagged }
  })()
  const fromFund = universe.find((f) => f.id === fromFundId)
  const toOptions = fromFund ? universe.filter((f) => f.category === fromFund.category && f.id !== fromFund.id && f.open && (f.status === 'preferred' || f.status === 'approved')).sort((a, b) => b.score - a.score) : []

  const deltaCats = [...new Set(chosen.flatMap((m) => m.categories.map((c) => c.category)))]
  const deltaNums: Partial<Record<AllocCategory, number>> = Object.fromEntries(
    Object.entries(deltas)
      .map(([k, v]) => [k, Number(v)] as const)
      .filter(([k, v]) => deltaCats.includes(k as AllocCategory) && v !== 0 && Number.isFinite(v)),
  )
  const net = Object.values(deltaNums).reduce((s, v) => s + (v ?? 0), 0)

  const draft: NewEvent = {
    type,
    title: title.trim(),
    reason: reason.trim(),
    modelIds,
    fromFundId: isFund ? fromFundId || undefined : undefined,
    toFundId: isFund ? toFundId || undefined : undefined,
    deltas: isDelta ? deltaNums : undefined,
    implementation,
    priority,
    reviewBy,
    expiresOn: expiresOn || undefined,
  }

  /* ---------- Validation, per step ---------- */
  const errors: Errors[] = [{}, {}, {}, {}]
  if (title.trim().length < 8) errors[0].title = 'Give the event a title of at least 8 characters.'
  if (reason.trim().length < 20) errors[0].reason = 'Say why, in at least 20 characters: investors and the IC will read it.'
  if (!modelIds.length) errors[1].models = 'Pick at least one model.'
  if (isFund) {
    if (!fromFundId) errors[1].from = 'Pick the fund this event acts on.'
    if (type === 'fund-replacement' && !toFundId) errors[1].to = 'Pick the fund that replaces it.'
  }
  if (isDelta && modelIds.length) {
    if (!Object.keys(deltaNums).length) errors[1].deltas = 'Enter at least two category changes.'
    else if (Math.abs(net) > 0.001) errors[1].deltas = `Changes must net to zero; they add up to ${net > 0 ? '+' : '−'}${Math.abs(net)} pp.`
    else {
      const bad: string[] = []
      for (const m of chosen) {
        const eff = effectiveTargets(m)
        for (const [cat, d] of Object.entries(deltaNums)) {
          const row = m.categories.find((c) => c.category === cat)
          if (!row) {
            bad.push(`${m.name} has no ${cat}`)
            continue
          }
          const next = (eff[cat] ?? row.target) + (d ?? 0)
          if (next < row.tacticalMin || next > row.tacticalMax) bad.push(`${m.name} ${cat} would be ${+next.toFixed(1)}%, outside ${row.tacticalMin}–${row.tacticalMax}%`)
        }
      }
      if (bad.length) errors[1].deltas = bad.slice(0, 3).join('; ') + (bad.length > 3 ? `; and ${bad.length - 3} more` : '')
    }
  }
  if (!reviewBy) errors[2].reviewBy = 'Set a review deadline.'
  else if (reviewBy < ymd(today())) errors[2].reviewBy = 'The review deadline can’t be in the past.'
  const maxExpiry = ymd(addMonths(today(), 6))
  if (type === 'tactical' && !expiresOn) errors[2].expiresOn = 'A tactical tilt needs an expiry date.'
  else if (expiresOn && expiresOn <= ymd(today())) errors[2].expiresOn = 'Expiry must be after today.'
  else if (type === 'tactical' && expiresOn > maxExpiry) errors[2].expiresOn = `Tactical tilts last at most 6 months, until ${formatDate(maxExpiry)}.`

  const stepOk = (i: number) => Object.keys(errors[i]).length === 0
  const err = (k: string) => (shown ? errors[step][k] : undefined)
  const next = () => {
    if (!stepOk(step)) return setShown(true)
    setShown(false)
    setStep((s) => s + 1)
  }

  const preview = step === 3 ? previewEvent(draft) : null

  const save = async (submit: boolean) => {
    if (![0, 1, 2].every(stepOk)) return
    setBusy(true)
    try {
      const ev = await createEvent(draft, profile.name)
      if (submit) await submitEvent(ev.id)
      toast.success(submit ? `${ev.ref} sent to the Investment Committee` : `${ev.ref} saved as a draft`)
      onSaved(ev.id)
    } catch {
      toast.error('Couldn’t save the event. Try again.')
    } finally {
      setBusy(false)
    }
  }

  /** New type: reset the defaults that depend on it */
  const pickType = (t: EventType) => {
    setType(t)
    const p: Priority = t === 'fund-exit' ? 'P1' : t === 'tactical' ? 'P3' : 'P2'
    setPriority(p)
    setReviewBy(defaultReviewBy(p))
    setImplementation(t === 'tactical' || t === 'hold-only' ? 'contribution-first' : 'staged-sale')
  }
  const toggleModel = (id: string) => setModelIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))

  return (
    <>
      <DialogHeader>
        <DialogTitle>New rebalance event</DialogTitle>
        <DialogDescription>The engine turns one event into a proposal for each investor who needs it, after the IC approves.</DialogDescription>
      </DialogHeader>

      <ol className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} className={cn('flex items-center gap-1.5', i === step ? 'font-medium text-foreground' : 'text-muted-foreground')} aria-current={i === step ? 'step' : undefined}>
            <span className={cn('flex size-5 items-center justify-center rounded-full text-xs', i < step ? 'bg-primary text-primary-foreground' : i === step ? 'border border-primary' : 'border')}>{i < step ? <Check className="size-3" /> : i + 1}</span>
            {s}
          </li>
        ))}
      </ol>

      <div className="space-y-4 text-sm">
        {step === 0 && (
          <>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Event type</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(Object.keys(EVENT_TYPE_LABEL) as EventType[]).map((t) => (
                  <label key={t} className={cn('cursor-pointer rounded-lg border p-3', type === t && 'border-primary bg-brand-50')}>
                    <input type="radio" name="event-type" className="sr-only" checked={type === t} onChange={() => pickType(t)} />
                    <span className="block font-medium">{EVENT_TYPE_LABEL[t]}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{EVENT_TYPE_HINT[t]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <Field id="ev-title" label="Title" error={err('title')}>
              <Input id="ev-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Replace Indus Peak Small Cap with Aster Small Cap" aria-invalid={!!err('title')} />
            </Field>
            <Field id="ev-reason" label="Reason" error={err('reason')} hint="The research or IC view behind it, in plain words.">
              <Textarea id="ev-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={!!err('reason')} />
            </Field>
          </>
        )}

        {step === 1 && (
          <>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Models in scope</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {live.map((m) => (
                  <label key={m.id} className={cn('flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2', modelIds.includes(m.id) && 'border-primary bg-brand-50')}>
                    <input type="checkbox" className="size-4 accent-primary" checked={modelIds.includes(m.id)} onChange={() => toggleModel(m.id)} />
                    <span className="min-w-0 flex-1 truncate">{m.name}</span>
                    <span className="text-xs text-muted-foreground">{m.code}</span>
                  </label>
                ))}
              </div>
              {err('models') && <p className="mt-1 text-xs text-negative-800">{err('models')}</p>}
            </fieldset>

            {isFund && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="ev-from" label={type === 'fund-replacement' ? 'Replace this fund' : type === 'fund-exit' ? 'Exit this fund' : 'Hold this fund'} error={err('from')}>
                  <Select
                    value={fromFundId}
                    onValueChange={(v) => {
                      setFromFundId(v)
                      setToFundId('')
                    }}
                    disabled={!chosen.length}
                  >
                    <SelectTrigger id="ev-from" className="w-full" aria-invalid={!!err('from')}>
                      <SelectValue placeholder={chosen.length ? 'Pick a fund' : 'Pick models first'} />
                    </SelectTrigger>
                    <SelectContent>
                      {fromOptions.resolved.length > 0 && (
                        <SelectGroup>
                          <SelectLabel>In these models now</SelectLabel>
                          {fromOptions.resolved.map((f) => (
                            <SelectItem key={f.id} value={f.id}>
                              {f.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      )}
                      {fromOptions.flagged.length > 0 && (
                        <SelectGroup>
                          <SelectLabel>Flagged by research</SelectLabel>
                          {fromOptions.flagged.map((f) => (
                            <SelectItem key={f.id} value={f.id}>
                              {f.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      )}
                    </SelectContent>
                  </Select>
                </Field>
                <Field id="ev-to" label={type === 'fund-replacement' ? 'With this fund' : type === 'fund-exit' ? 'Move the money to (optional)' : 'Redirect SIPs to (optional)'} error={err('to')} hint={type !== 'fund-replacement' ? 'Leave empty and the engine uses the next-ranked eligible fund.' : undefined}>
                  <Select value={toFundId} onValueChange={setToFundId} disabled={!fromFund}>
                    <SelectTrigger id="ev-to" className="w-full" aria-invalid={!!err('to')}>
                      <SelectValue placeholder={fromFund ? (toOptions.length ? 'Pick a fund' : 'No eligible fund') : 'Pick the first fund'} />
                    </SelectTrigger>
                    <SelectContent>
                      {toOptions.map((f) => (
                        <SelectItem key={f.id} value={f.id}>
                          {f.name} · {f.score}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                {fromFund && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs sm:col-span-2">
                    <span className="font-medium">{fromFund.name}</span>
                    <FundStatusBadge status={fromFund.status} />
                    <span className="tabular-nums">Score {fromFund.score}</span>
                    {!fromFund.open && <span className="text-muted-foreground">Closed to new money</span>}
                    {toFundId && (
                      <>
                        <ArrowRight className="size-3.5 text-muted-foreground" aria-label="to" />
                        <span className="font-medium">{universe.find((f) => f.id === toFundId)?.name}</span>
                        <span className="tabular-nums">Score {universe.find((f) => f.id === toFundId)?.score}</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {isDelta && (
              <fieldset>
                <legend className="text-sm font-medium">Category changes, percentage points</legend>
                <p className="mb-2 text-xs text-muted-foreground">Must net to zero and keep each model inside its tactical range.</p>
                {!chosen.length ? (
                  <p className="text-xs text-muted-foreground">Pick models first.</p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {deltaCats.map((cat) => (
                      <div key={cat} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5">
                        <Label htmlFor={`d-${cat}`} className="min-w-0 truncate text-sm font-normal">
                          {cat}
                        </Label>
                        <Input id={`d-${cat}`} type="number" step="0.5" inputMode="decimal" className="h-8 w-20 text-right tabular-nums" value={deltas[cat] ?? ''} placeholder="0" onChange={(e) => setDeltas((d) => ({ ...d, [cat]: e.target.value }))} />
                      </div>
                    ))}
                  </div>
                )}
                {chosen.length > 0 && <p className={cn('mt-2 text-xs tabular-nums', Math.abs(net) > 0.001 ? 'text-negative-800' : 'text-muted-foreground')}>
                  Net {net > 0 ? '+' : net < 0 ? '−' : ''}
                  {Math.abs(net)} pp
                </p>}
                {err('deltas') && <p className="mt-1 text-xs text-negative-800">{err('deltas')}</p>}
              </fieldset>
            )}

            {type === 'drift' && <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">Drift correction needs no fund. The engine checks each investor against the soft band (± the smaller of 5 pp and 20% of the target) and proposes only trades above max(₹1,000, the scheme minimum).</p>}
          </>
        )}

        {step === 2 && (
          <>
            <Field id="ev-impl" label="Implementation">
              <Select value={implementation} onValueChange={(v) => setImplementation(v as Implementation)}>
                <SelectTrigger id="ev-impl" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(IMPLEMENTATION_LABEL) as Implementation[]).map((k) => (
                    <SelectItem key={k} value={k}>
                      {IMPLEMENTATION_LABEL[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field id="ev-priority" label="Priority">
                <Select
                  value={priority}
                  onValueChange={(v) => {
                    setPriority(v as Priority)
                    setReviewBy(defaultReviewBy(v as Priority))
                  }}
                >
                  <SelectTrigger id="ev-priority" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map((p) => (
                      <SelectItem key={p} value={p}>
                        {p} {PRIORITY_META[p].label}, {PRIORITY_META[p].window.toLowerCase()}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field id="ev-review" label="Review deadline" error={err('reviewBy')}>
                <Input id="ev-review" type="date" value={reviewBy} min={ymd(today())} onChange={(e) => setReviewBy(e.target.value)} aria-invalid={!!err('reviewBy')} />
              </Field>
              <Field id="ev-expiry" label={type === 'tactical' ? 'Expires on' : 'Expires on (optional)'} error={err('expiresOn')} hint={type === 'tactical' ? 'At most 6 months.' : undefined}>
                <Input id="ev-expiry" type="date" value={expiresOn} min={ymd(today())} max={type === 'tactical' ? maxExpiry : undefined} onChange={(e) => setExpiresOn(e.target.value)} aria-invalid={!!err('expiresOn')} />
              </Field>
            </div>
            {implementation === 'immediate' && priority !== 'P0' && priority !== 'P1' && <p className="rounded-lg bg-caution-100 px-3 py-2 text-xs text-caution-1000">Selling now at {priority} usually costs more tax and exit load than it saves. Staged sale is the default for medium and low priorities.</p>}
          </>
        )}

        {step === 3 && preview && (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="Investors affected" value={formatNumber(preview.affected)} />
              <Stat label="Get a proposal" value={formatNumber(preview.actionable)} />
              <Stat label="AUM touched" value={formatCompactINR(preview.aum)} />
              <Stat label="Blocked" value={formatNumber(preview.blocked)} sub="Locked units, stale data, pledges" />
              <Stat label="Redemptions" value={formatCompactINR(preview.turnover)} />
              <Stat label="Est. tax" value={formatCompactINR(preview.estTax)} />
              <Stat label="Est. exit load" value={formatCompactINR(preview.estExitLoad)} />
              <Stat label="Priority" value={<PriorityBadge p={priority} />} sub={`Review by ${formatDate(reviewBy)}`} />
            </div>
            <div className="rounded-lg border p-3">
              <p className="font-medium">How the engine will correct each portfolio</p>
              <ol className="mt-2 space-y-1 text-muted-foreground">
                <li>1. Retain what’s already right; no trade under max(₹1,000, the scheme minimum).</li>
                <li>2. Put fresh money where it’s needed first.</li>
                <li>3. Change SIPs so new instalments close the gap.</li>
                <li>4. Only then redeem and replace{implementation === 'contribution-first' ? ' (not used: this event is contribution-first)' : implementation === 'staged-sale' ? ', in stages, avoiding exit loads and short-term gains where it can' : ', at once'}.</li>
                <li>5. Reconcile once orders settle.</li>
              </ol>
              <p className="mt-2 text-muted-foreground">
                {preview.turnover > 0
                  ? `Selling ${formatCompactINR(preview.turnover)} costs about ${formatCompactINR(preview.estTax + preview.estExitLoad)} in tax and exit load across investors. `
                  : 'No sales, so no tax or exit load. '}
                {formatNumber(preview.affected - preview.actionable)} investors are inside their bands or below the trade minimum and get nothing.
              </p>
            </div>
          </>
        )}
      </div>

      <DialogFooter className="gap-2 sm:justify-between">
        <Button variant="ghost" onClick={step === 0 ? onClose : () => (setShown(false), setStep((s) => s - 1))} disabled={busy}>
          {step === 0 ? 'Cancel' : 'Back'}
        </Button>
        {step < 3 ? (
          <Button onClick={next}>Continue</Button>
        ) : (
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="outline" onClick={() => save(false)} disabled={busy}>
              Save as draft
            </Button>
            <Button onClick={() => save(true)} disabled={busy}>
              Save and send to IC
            </Button>
          </div>
        )}
      </DialogFooter>
    </>
  )
}

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? <p className="text-xs text-negative-800">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="rounded-lg border p-2.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-base font-semibold tabular-nums">{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  )
}

