import { useMemo, useState, type FormEvent } from 'react'
import { ArrowRight, Plus, Smartphone, TriangleAlert, X } from 'lucide-react'
import { defaultModelFor, goalsOf, modelById, modelList, preferencesOf } from '@/api/customers'
import { preferenceConflicts } from './preferences'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/hooks/useAuth'
import { formatCompactINR, formatINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { productName } from '@/mocks/engagement'
import { PRODUCTS } from '@/mocks/products'
import { ROLES } from '@/lib/roles'
import type { ProposalLine } from '@/types/engagement'
import type { UserRole } from '@/types/user'
import { ProposalReview } from './model/ProposalReview'
import type { ClientCtx } from './Client360'

/** Moves bigger than this are called out for the Investment Committee, percentage points */
const MAX_SHIFT = 10

const FUND_POOL = PRODUCTS.filter((p) => (p.type === 'mf' || p.type === 'sif') && p.houseView !== 'negative')

function linesFor(modelId: string): ProposalLine[] {
  const m = modelById(modelId)!
  return m.funds.map((f) => ({ productId: f.productId, modelWeight: f.weight, weight: f.weight }))
}

/** Plain-language differences from the model, as the app shows them */
function differencesOf(lines: ProposalLine[]): string[] {
  const out: string[] = []
  const skipped = lines.filter((l) => l.modelWeight > 0 && l.weight === 0)
  const added = lines.filter((l) => l.modelWeight === 0 && l.weight > 0)
  if (skipped.length) out.push(`Skips ${skipped.length} ${skipped.length === 1 ? 'fund' : 'funds'}`)
  if (added.length) out.push(`Adds ${added.map((l) => productName(l.productId)).join(', ')}`)
  for (const l of lines) {
    if (l.modelWeight > 0 && l.weight > 0 && l.weight !== l.modelWeight) {
      const p = PRODUCTS.find((x) => x.id === l.productId)
      out.push(`${l.weight > l.modelWeight ? 'More' : 'Less'} in ${p?.type === 'sif' ? 'the SIF' : (p?.category.toLowerCase() ?? 'one fund')}`)
    }
  }
  return [...new Set(out)].slice(0, 4)
}

/**
 * Why a plan needs the Investment Committee before the client sees it. Any
 * change from the model portfolio for their risk profile, by anyone, goes to
 * the IC; so does a ticket above what the RM's role can send on their own.
 */
export function icReasons(opts: { lines: ProposalLine[]; modelId: string; profileModelId: string; lumpsum: number; sip: number; role: UserRole }): string[] {
  const { lines, modelId, profileModelId, lumpsum, sip, role } = opts
  const out: string[] = []
  const picked = modelById(modelId)
  const profileModel = modelById(profileModelId)
  if (modelId !== profileModelId) out.push(`Uses ${picked?.name ?? 'another model'} instead of ${profileModel?.name ?? 'the one'} for their risk profile${(picked?.riskLevel ?? 0) > (profileModel?.riskLevel ?? 0) ? ', which is riskier' : ''}`)
  const reweighted = lines.filter((l) => l.modelWeight > 0 && l.weight > 0 && l.weight !== l.modelWeight)
  if (reweighted.length) out.push(`${reweighted.length} ${reweighted.length === 1 ? 'fund’s weight changed' : 'funds’ weights changed'}${reweighted.some((l) => Math.abs(l.weight - l.modelWeight) > MAX_SHIFT) ? `, some by more than ${MAX_SHIFT} points` : ''}`)
  const skipped = lines.filter((l) => l.modelWeight > 0 && l.weight === 0)
  if (skipped.length) out.push(`Skips ${skipped.length === 1 ? 'a fund' : `${skipped.length} funds`} in the model`)
  const added = lines.filter((l) => l.modelWeight === 0 && l.weight > 0)
  if (added.length) out.push(`Adds ${added.length === 1 ? 'a fund' : `${added.length} funds`} from outside the model`)
  const ticket = lumpsum + sip * 12
  const r = ROLES[role]
  if (ticket > r.proposalLimit) out.push(`${formatCompactINR(ticket)} (lump sum plus a year of SIP) is above the ${formatCompactINR(r.proposalLimit)} an ${r.label} can send on their own`)
  return out
}

export function TailorDialog({ ctx, onClose, initialLumpsum, initialSip, initialGoalId }: { ctx: ClientCtx; onClose: () => void; initialLumpsum?: number; initialSip?: number; initialGoalId?: string }) {
  const { client, portfolio } = ctx
  const { profile } = useAuth()
  const goals = goalsOf(client.id)
  const [modelId, setModelId] = useState(defaultModelFor(client).id)
  const [goalId, setGoalId] = useState<string>(initialGoalId ?? 'none')
  const [lines, setLines] = useState<ProposalLine[]>(() => linesFor(defaultModelFor(client).id))
  // Start from part of their idle cash, between ₹5 L and ₹50 L
  const [lumpsum, setLumpsum] = useState(() => initialLumpsum ?? Math.round(Math.min(5000000, Math.max(500000, ctx.summary.idleCash * 0.5)) / 100000) * 100000)
  const [sip, setSip] = useState(initialSip ?? 50000)
  const first = client.name.split(' ')[0]
  const [note, setNote] = useState(`${first}, here’s your plan, set up for your ${client.riskProfile} profile. Take a look and tell me what you think.`)

  const total = lines.reduce((s, l) => s + l.weight, 0)
  const diffs = useMemo(() => differencesOf(lines), [lines])
  const heldFunds = new Set(portfolio.holdings.filter((h) => h.productId).map((h) => h.productId!))
  const alreadyHeld = lines.filter((l) => heldFunds.has(l.productId) && l.weight > 0)
  // Funds that go against what the client wants kept out
  const prefs = preferencesOf(client.id)
  const conflictsOf = (id: string) => {
    const p = PRODUCTS.find((x) => x.id === id)
    return p ? preferenceConflicts(p, prefs) : []
  }
  const against = lines.filter((l) => l.weight > 0 && conflictsOf(l.productId).length > 0)
  const valid = total === 100 && (lumpsum > 0 || sip > 0)
  const ic = icReasons({ lines, modelId, profileModelId: defaultModelFor(client).id, lumpsum, sip, role: profile.role })
  const [step, setStep] = useState<'plan' | 'proposal'>('plan')

  const pickModel = (id: string) => {
    setModelId(id)
    setLines(linesFor(id))
  }
  const setWeight = (id: string, w: number, reason?: string) => setLines((ls) => ls.map((l) => (l.productId === id ? { ...l, weight: Math.max(0, Math.min(100, w)), reason: reason ?? l.reason } : l)))
  const remove = (id: string) => setLines((ls) => ls.flatMap((l) => (l.productId !== id ? [l] : l.modelWeight ? [{ ...l, weight: 0, reason: l.reason ?? 'Not needed' }] : [])))
  const add = (id: string) => setLines((ls) => [...ls, { productId: id, modelWeight: 0, weight: 0 }])

  /** Skip some funds and spread their weight over the rest */
  const skipWhere = (skip: (id: string) => boolean, reason: string) => {
    setLines((ls) => {
      const freed = ls.filter((l) => skip(l.productId)).reduce((s, l) => s + l.weight, 0)
      const keep = ls.filter((l) => !skip(l.productId) && l.weight > 0)
      const keepTotal = keep.reduce((s, l) => s + l.weight, 0) || 1
      let left = freed
      const next = ls.map((l) => {
        if (skip(l.productId)) return { ...l, weight: 0, reason }
        if (l.weight === 0) return l
        const extra = Math.round((freed * l.weight) / keepTotal)
        left -= extra
        return { ...l, weight: l.weight + extra }
      })
      const lastKept = next.findLastIndex((l) => l.weight > 0)
      if (lastKept >= 0) next[lastKept] = { ...next[lastKept], weight: next[lastKept].weight + left }
      return next
    })
  }
  const skipHeld = () => skipWhere((id) => heldFunds.has(id), 'Already holds it')
  const skipAgainst = () => skipWhere((id) => conflictsOf(id).length > 0, 'Against their preferences')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (valid) setStep('proposal')
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-3xl" onFocusOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{step === 'plan' ? 'Model portfolio plan' : 'Proposal'}</DialogTitle>
          <DialogDescription>
            {step === 'plan'
              ? `Step 1 of 2. For ${client.name}: the model for their risk profile. Any change from it goes to the Investment Committee.`
              : `Step 2 of 2. Today’s portfolio against the plan, and every action to get there. ${first} reviews and accepts with an OTP.`}
          </DialogDescription>
        </DialogHeader>
        {step === 'proposal' ? (
          <ProposalReview
            ctx={ctx}
            draft={{ modelId, goalId: goalId === 'none' ? undefined : goalId, lines, lumpsum, sip, note: note.trim(), differences: diffs }}
            planIc={ic}
            goals={goals}
            onBack={() => setStep('plan')}
            onDone={onClose}
          />
        ) : (

        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Model</Label>
              <Select value={modelId} onValueChange={pickModel}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {modelList().map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name} · {m.horizon}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>For a goal</Label>
              <Select value={goalId} onValueChange={setGoalId}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No particular goal</SelectItem>
                  {goals.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium">Funds</h3>
              <span className="flex flex-wrap gap-2">
                {against.length > 0 && (
                  <Button type="button" size="sm" variant="outline" className="text-negative-800" onClick={skipAgainst}>
                    Skip the {against.length} against their preferences
                  </Button>
                )}
                {alreadyHeld.length > 0 && (
                  <Button type="button" size="sm" variant="outline" onClick={skipHeld}>
                    Skip the {alreadyHeld.length} they already hold
                  </Button>
                )}
              </span>
            </div>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[520px] text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Fund</th>
                    <th className="px-3 py-2 text-right font-medium">Model</th>
                    <th className="px-3 py-2 text-right font-medium">Tailored</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => (
                    <tr key={l.productId} className={cn('border-t', l.weight === 0 && 'text-muted-foreground')}>
                      <td className="px-3 py-1.5">
                        <span className={cn('block truncate', l.weight === 0 && 'line-through')}>{productName(l.productId)}</span>
                        {l.reason && l.weight === 0 && <span className="text-xs">{l.reason}</span>}
                        {heldFunds.has(l.productId) && l.weight > 0 && <span className="block text-xs text-caution-1000">Already holds this</span>}
                        {l.weight > 0 && conflictsOf(l.productId).length > 0 && <span className="block text-xs text-negative-800">Against their preferences: {conflictsOf(l.productId).join(', ')}</span>}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{l.modelWeight ? `${l.modelWeight}%` : 'Added'}</td>
                      <td className="px-3 py-1.5 text-right">
                        <span className="inline-flex items-center gap-1">
                          <Input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={100}
                            value={l.weight}
                            onChange={(e) => setWeight(l.productId, Number(e.target.value))}
                            className="h-8 w-16 text-right tabular-nums"
                            aria-label={`Weight for ${productName(l.productId)}`}
                          />
                          %
                        </span>
                      </td>
                      <td className="pr-2">
                        {l.weight > 0 && (
                          <Button type="button" size="icon-sm" variant="ghost" onClick={() => remove(l.productId)} aria-label={`Skip ${productName(l.productId)}`}>
                            <X />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t bg-muted/30">
                    <td className="px-3 py-2">
                      <Select value="" onValueChange={add}>
                          <SelectTrigger size="sm" className="w-56">
                            <Plus />
                            <SelectValue placeholder="Add a fund" />
                          </SelectTrigger>
                          <SelectContent>
                            {FUND_POOL.filter((p) => !lines.some((l) => l.productId === p.id)).map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                      </Select>
                    </td>
                    <td />
                    <td className={cn('px-3 py-2 text-right font-medium tabular-nums', total !== 100 && 'text-destructive')}>{total}%</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
            {total !== 100 && <p className="text-xs text-destructive">Weights add up to {total}%. They need to make 100%.</p>}
            {ic.length > 0 && (
              <div className="flex items-start gap-1.5 rounded-md bg-caution-100 px-3 py-2 text-xs text-caution-1000">
                <TriangleAlert className="mt-px size-3.5 shrink-0" />
                <span>
                  Changed from the model, so the proposal goes to the Investment Committee and can’t be downloaded or sent to the app until it’s approved: {ic.join('; ')}.
                </span>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tp-lump">Invest now</Label>
              <Input id="tp-lump" type="number" inputMode="numeric" min={0} step={10000} value={lumpsum} onChange={(e) => setLumpsum(Math.max(0, Number(e.target.value)))} className="tabular-nums" />
              <p className="text-xs text-muted-foreground">{formatINR(lumpsum)}</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tp-sip">Monthly SIP</Label>
              <Input id="tp-sip" type="number" inputMode="numeric" min={0} step={1000} value={sip} onChange={(e) => setSip(Math.max(0, Number(e.target.value)))} className="tabular-nums" />
              <p className="text-xs text-muted-foreground">{formatINR(sip)} a month</p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[1fr_16rem]">
            <div className="space-y-1.5">
              <Label htmlFor="tp-note">Your note to {first}</Label>
              <Textarea id="tp-note" rows={4} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <div className="rounded-lg border bg-muted/40 p-3 text-xs">
              <p className="flex items-center gap-1.5 font-medium">
                <Smartphone className="size-3.5" />
                What {first} sees
              </p>
              <p className="mt-2 font-medium text-brand-800">Ready to review</p>
              <p className="text-muted-foreground">Tailored by {profile.name}, your RM</p>
              <p className="mt-2 font-medium">What’s different from your model plan</p>
              {diffs.length ? (
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {diffs.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">The model as is</p>
              )}
              <p className="mt-2 text-muted-foreground">
                {formatCompactINR(lumpsum)} now · {formatCompactINR(sip)} a month. Nothing moves until they approve.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!valid}>
              Generate proposal
              <ArrowRight />
            </Button>
          </DialogFooter>
        </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
