import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { addDays, addMonths, format, parseISO, setDate } from 'date-fns'
import { AlertTriangle, Loader2, Plus, Send } from 'lucide-react'
import { toast } from 'sonner'
import { addGoalToPortfolio, addLumpsum, setSip, setupSwp, splitByWeight, swpEndDate, withdraw, type ClientModelPortfolio } from '@/api/modelPortfolio'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { formatCompactINR, formatINR, ordinal } from '@/lib/format'
import { cn } from '@/lib/utils'
import { productName } from '@/mocks/engagement'
import { PRODUCTS } from '@/mocks/products'
import type { Client } from '@/types/client'
import type { Goal } from '@/types/engagement'
import type { ClientCtx } from '../Client360'
import { goalProgress } from '../goalMath'
import { productBucket } from './proposalPlan'

export type MoneyMode = 'lumpsum' | 'sip' | 'withdraw'

const DAYS = [1, 5, 10, 15, 20, 25]
/** Yearly withdrawals above this share of the value may run the portfolio down */
const SWP_SAFE_RATE = 0.08
const NO_GOAL = 'none'

/** Lump sum, SIP or withdrawal for the whole portfolio, split across its funds by weight */
export function MoneyDialog({
  ctx,
  pf,
  goals,
  mode,
  initialAmount,
  initialGoalId,
  onClose,
}: {
  ctx: ClientCtx
  pf: ClientModelPortfolio
  goals: Goal[]
  mode: MoneyMode
  initialAmount?: number
  initialGoalId?: string
  onClose: () => void
}) {
  const navigate = useNavigate()
  const first = ctx.client.name.split(' ')[0]
  const goalAmount = (id?: string) => {
    const g = goals.find((x) => x.id === id)
    return g ? Math.min(pf.value, Math.round(goalProgress(g, ctx.now).needed / 1000) * 1000) : 0
  }
  const [kind, setKind] = useState<'goal' | 'even'>(initialGoalId ? 'goal' : 'even')
  const [goalId, setGoalId] = useState(initialGoalId ?? goals[0]?.id ?? '')
  const [amount, setAmount] = useState(initialAmount ?? (mode === 'sip' ? pf.sip || 25000 : mode === 'withdraw' && initialGoalId ? goalAmount(initialGoalId) : 0))
  const [day, setDay] = useState(pf.sipDay || 5)
  const [note, setNote] = useState(
    mode === 'lumpsum' ? `${first}, here’s the lump sum we discussed, split across your portfolio.` : mode === 'sip' ? `${first}, your monthly SIP into your portfolio, as discussed.` : `${first}, here’s the withdrawal we discussed.`,
  )
  const [saving, setSaving] = useState(false)

  const lines = pf.lines.filter((l) => l.weight > 0)
  const goal = goals.find((g) => g.id === goalId)

  // SWP: a set amount paid out each month
  const [plan, setPlan] = useState<'once' | 'swp'>('once')
  const debtIds = lines.filter((l) => productBucket(PRODUCTS.find((p) => p.id === l.productId)) === 'debt').map((l) => l.productId)
  const [swpFunds, setSwpFunds] = useState<string[]>(debtIds.length ? debtIds : lines.map((l) => l.productId))
  const [startDate, setStartDate] = useState(() => {
    const next = addMonths(ctx.now, 1)
    return format(setDate(next, Math.min(next.getDate(), 28)), 'yyyy-MM-dd')
  })
  const [instalments, setInstalments] = useState(12)
  const [swpGoalId, setSwpGoalId] = useState(initialGoalId ?? NO_GOAL)
  const [touched, setTouched] = useState(false)
  const swp = mode === 'withdraw' && plan === 'swp'
  const swpGoal = goals.find((g) => g.id === swpGoalId)
  const start = startDate ? parseISO(startDate) : null
  const swpErrors = {
    amount: amount <= 0 ? 'Enter a monthly amount.' : amount * instalments > pf.value ? `${instalments} payouts add up to ${formatCompactINR(amount * instalments)}, more than the portfolio’s ${formatCompactINR(pf.value)}.` : '',
    start: !start || Number.isNaN(start.getTime()) ? 'Pick a start date.' : format(start, 'yyyy-MM-dd') <= format(ctx.now, 'yyyy-MM-dd') ? 'The first payout must be after today.' : start.getDate() > 28 ? 'SWPs pay out on the 1st to the 28th. Pick a date in that range.' : '',
    instalments: !Number.isInteger(instalments) || instalments < 1 || instalments > 360 ? 'Between 1 and 360 months.' : '',
    funds: swpFunds.length === 0 ? 'Pick at least one fund.' : '',
  }
  const swpInvalid = Object.values(swpErrors).some(Boolean)
  const swpEnd = start && !swpErrors.start && !swpErrors.instalments ? swpEndDate(startDate, instalments) : null
  const swpHigh = amount * 12 > pf.value * SWP_SAFE_RATE
  const swpParts = swpFunds.length ? splitByWeight(pf, amount, swpFunds) : []

  const stopping = mode === 'sip' && amount === 0 && pf.sip > 0
  const invalid = swp
    ? swpInvalid
    : mode === 'withdraw'
      ? amount <= 0 || amount > pf.value || (kind === 'goal' && !goal)
      : mode === 'sip'
        ? amount < 0 || (amount > 0 && amount < 1000) || (amount === pf.sip && day === pf.sipDay)
        : amount < 5000

  const submit = async () => {
    if (swp && swpInvalid) {
      setTouched(true)
      return
    }
    setSaving(true)
    try {
      const n =
        mode === 'lumpsum'
          ? await addLumpsum(ctx.client.id, amount, note)
          : mode === 'sip'
            ? await setSip(ctx.client.id, amount, day, note)
            : swp
              ? await setupSwp(ctx.client.id, { monthly: amount, startDate, instalments, productIds: swpFunds, goal: swpGoal ? { id: swpGoal.id, name: swpGoal.name } : undefined, note })
              : await withdraw(ctx.client.id, amount, kind === 'goal' && goal ? { id: goal.id, name: goal.name } : undefined, note)
      const message = stopping
        ? `SIP stopped. ${first} confirms in the app.`
        : swp && swpEnd
          ? `${first} gets ${formatCompactINR(amount)} a month from ${format(parseISO(startDate), 'd MMM yyyy')} to ${format(swpEnd, 'MMM yyyy')}, once they approve in the app.`
          : `${n} ${n === 1 ? 'order' : 'orders'} sent to ${first}’s app to approve.`
      toast.success(message, {
        action: { label: 'Order book', onClick: () => navigate(`/orders/book?q=${encodeURIComponent(ctx.client.name)}`) },
      })
      onClose()
    } catch {
      toast.error('That didn’t go through. Try again.')
      setSaving(false)
    }
  }

  const title = mode === 'lumpsum' ? 'Add a lump sum' : mode === 'sip' ? (pf.sip ? 'Change the SIP' : 'Set up a SIP') : 'Withdraw from the portfolio'
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg" onFocusOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {swp
              ? 'A set amount paid out every month from the funds you pick. Exit load and capital gains tax may apply on each payout.'
              : mode === 'withdraw'
              ? 'Taken from every fund by its weight, so the mix stays the same. Exit load and capital gains tax may apply.'
              : 'Split across the portfolio’s funds by weight. Each fund’s order goes to their app to approve.'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {mode === 'withdraw' && (
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="One-time or monthly">
              {(
                [
                  ['once', 'One-time withdrawal'],
                  ['swp', 'Monthly (SWP)'],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={plan === k}
                  onClick={() => {
                    setPlan(k)
                    setTouched(false)
                    if (k === 'swp') setAmount(initialAmount && initialAmount < pf.value / 12 ? initialAmount : Math.max(1000, Math.round((pf.value * 0.05) / 12 / 1000) * 1000))
                    else setAmount(kind === 'goal' ? goalAmount(goalId) : initialAmount ?? 0)
                  }}
                  className={cn('rounded-md px-3 py-1.5 text-sm', plan === k ? 'bg-card font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground')}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
          {mode === 'withdraw' && !swp && (
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="What the withdrawal is for">
              {(
                [
                  ['goal', 'For a goal', 'Pays out what a goal needs and closes it in the portfolio'],
                  ['even', 'Evenly across funds', 'Any amount, from every fund by weight'],
                ] as const
              ).map(([k, l, d]) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={kind === k}
                  disabled={k === 'goal' && goals.length === 0}
                  onClick={() => {
                    setKind(k)
                    if (k === 'goal') setAmount(goalAmount(goalId))
                  }}
                  className={cn('rounded-lg border p-3 text-left text-sm disabled:opacity-50', kind === k ? 'border-brand-700 bg-brand-50' : 'hover:bg-muted/50')}
                >
                  <span className="font-medium">{l}</span>
                  <span className="block text-xs text-muted-foreground">{k === 'goal' && goals.length === 0 ? 'No goals in the portfolio' : d}</span>
                </button>
              ))}
            </div>
          )}
          {mode === 'withdraw' && !swp && kind === 'goal' && (
            <div className="space-y-1.5">
              <Label>Goal</Label>
              <Select
                value={goalId}
                onValueChange={(v) => {
                  setGoalId(v)
                  setAmount(goalAmount(v))
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {goals.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.name} · by {format(parseISO(g.targetDate), 'MMM yyyy')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pf-amount">{mode === 'sip' || swp ? 'Monthly amount' : 'Amount'}</Label>
              <Input
                id="pf-amount"
                type="number"
                inputMode="numeric"
                min={0}
                step={mode === 'sip' || swp ? 1000 : 10000}
                value={amount || ''}
                onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))}
                className="w-48 tabular-nums"
                aria-invalid={swp && touched && !!swpErrors.amount}
              />
              <p className="text-xs text-muted-foreground">
                {formatINR(amount)}
                {swp ? ' a month' : mode === 'withdraw' ? ` of ${formatCompactINR(pf.value)}` : ''}
              </p>
            </div>
            {swp && (
              <div className="space-y-1.5">
                <Label htmlFor="swp-start">First payout</Label>
                <Input
                  id="swp-start"
                  type="date"
                  min={format(addDays(ctx.now, 1), 'yyyy-MM-dd')}
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value)
                    setTouched(true)
                  }}
                  className="w-44"
                  aria-invalid={touched && !!swpErrors.start}
                />
                <p className="text-xs text-muted-foreground">{start && !swpErrors.start ? `Then the ${ordinal(start.getDate())} of each month` : '1st to 28th of the month'}</p>
              </div>
            )}
            {swp && (
              <div className="space-y-1.5">
                <Label htmlFor="swp-n">Months</Label>
                <Input
                  id="swp-n"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={360}
                  value={instalments || ''}
                  onChange={(e) => {
                    setInstalments(Math.floor(Number(e.target.value) || 0))
                    setTouched(true)
                  }}
                  className="w-24 tabular-nums"
                  aria-invalid={touched && !!swpErrors.instalments}
                />
                <p className="text-xs text-muted-foreground">{swpEnd ? `Ends ${format(swpEnd, 'MMM yyyy')}` : '1 to 360'}</p>
              </div>
            )}
            {mode === 'sip' && (
              <div className="space-y-1.5">
                <Label>Debit date</Label>
                <Select value={String(day)} onValueChange={(v) => setDay(Number(v))}>
                  <SelectTrigger className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DAYS.map((d) => (
                      <SelectItem key={d} value={String(d)}>
                        {ordinal(d)} of each month
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {mode === 'sip' && pf.sip > 0 && (
              <Button type="button" variant="ghost" className="text-destructive" onClick={() => setAmount(0)}>
                Stop the SIP
              </Button>
            )}
          </div>
          {mode === 'withdraw' && !swp && amount > pf.value && <p className="text-xs text-destructive">More than the portfolio is worth.</p>}
          {swp && (touched || amount > 0) && (swpErrors.amount || (touched && (swpErrors.start || swpErrors.instalments))) && (
            <ul className="space-y-0.5 text-xs text-destructive">
              {[swpErrors.amount, touched ? swpErrors.start : '', touched ? swpErrors.instalments : ''].filter(Boolean).map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          {swp && amount > 0 && !swpErrors.amount && !swpErrors.instalments && (
            <p className="text-xs text-muted-foreground tabular-nums">
              {instalments} {instalments === 1 ? 'payout' : 'payouts'} of {formatCompactINR(amount)} = {formatCompactINR(amount * instalments)} in all, {Math.round(((amount * 12) / pf.value) * 1000) / 10}% of the value a year.
            </p>
          )}
          {swp && amount > 0 && swpHigh && !swpErrors.amount && (
            <p className="flex items-start gap-2 rounded-lg bg-caution-100 px-3 py-2 text-xs text-caution-1000">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              That’s more than {SWP_SAFE_RATE * 100}% of the portfolio a year ({formatCompactINR(amount * 12)} of {formatCompactINR(pf.value)}), so it may shrink the portfolio over time. Fine for a short spell; check it suits {first}.
            </p>
          )}
          {swp && (
            <div className="space-y-1.5">
              <Label>For a goal (optional)</Label>
              <Select value={swpGoalId} onValueChange={setSwpGoalId}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_GOAL}>Not for a goal: regular income</SelectItem>
                  {goals.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.name} · by {format(parseISO(g.targetDate), 'MMM yyyy')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {mode === 'lumpsum' && amount > 0 && amount < 5000 && <p className="text-xs text-destructive">At least ₹5,000.</p>}

          {swp && (
            <fieldset className="rounded-lg border">
              <legend className="sr-only">Pay out from</legend>
              <p className="border-b px-3 py-1.5 text-xs text-muted-foreground">
                Pays out from {debtIds.length ? 'the debt funds by default, so the equity keeps growing' : 'every fund by weight (no debt fund in the mix)'}. Split by weight across the funds ticked.
              </p>
              <ul className="divide-y text-sm">
                {lines.map((l) => {
                  const on = swpFunds.includes(l.productId)
                  const part = swpParts.find((x) => x.productId === l.productId)
                  return (
                    <li key={l.productId}>
                      <label className="flex cursor-pointer items-center gap-3 px-3 py-1.5">
                        <input
                          type="checkbox"
                          className="size-4 accent-primary"
                          checked={on}
                          onChange={() => setSwpFunds((f) => (on ? f.filter((x) => x !== l.productId) : [...f, l.productId]))}
                        />
                        <span className="min-w-0 flex-1 truncate">
                          {productName(l.productId)} <span className="text-xs text-muted-foreground">{l.weight}%</span>
                        </span>
                        <span className="tabular-nums text-muted-foreground">{on && part && amount > 0 ? `${formatCompactINR(part.amount)}/mo` : ''}</span>
                      </label>
                    </li>
                  )
                })}
              </ul>
              {swpErrors.funds && <p className="border-t px-3 py-1.5 text-xs text-destructive">{swpErrors.funds}</p>}
            </fieldset>
          )}
          {!swp && amount > 0 && (
            <div className="rounded-lg border">
              <p className="border-b px-3 py-1.5 text-xs text-muted-foreground">{mode === 'withdraw' ? 'Comes out of' : 'Goes into'}</p>
              <ul className="divide-y text-sm">
                {lines.map((l) => (
                  <li key={l.productId} className="flex justify-between gap-3 px-3 py-1.5">
                    <span className="truncate">
                      {productName(l.productId)} <span className="text-xs text-muted-foreground">{l.weight}%</span>
                    </span>
                    <span className="tabular-nums">{formatCompactINR((amount * l.weight) / 100)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="pf-note">Note to {first}</Label>
            <Textarea id="pf-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={(invalid && !swp) || saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Send />}
            {stopping ? 'Stop the SIP' : swp ? 'Send SWP to their app' : 'Send to their app'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Link one of their goals to the portfolio, or start a new one */
export function AddGoalDialog({ client, available, onNew, onClose }: { client: Client; available: Goal[]; onNew: () => void; onClose: () => void }) {
  const [saving, setSaving] = useState<string | null>(null)
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md" onFocusOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Add a goal to the portfolio</DialogTitle>
          <DialogDescription>The plan adjusts: the SIP needed for all its goals is worked out again.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {available.length === 0 ? (
            <p className="text-sm text-muted-foreground">All their goals are already in it.</p>
          ) : (
            available.map((g) => (
              <button
                key={g.id}
                type="button"
                disabled={!!saving}
                onClick={async () => {
                  setSaving(g.id)
                  await addGoalToPortfolio(client.id, g)
                  toast.success(`${g.name} added. Check the SIP it needs.`)
                  onClose()
                }}
                className="flex w-full items-center gap-3 rounded-lg border p-3 text-left text-sm hover:bg-muted/50"
              >
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{g.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {formatCompactINR(g.target)} by {format(parseISO(g.targetDate), 'MMM yyyy')}
                  </span>
                </span>
                {saving === g.id && <Loader2 className="size-4 animate-spin" />}
              </button>
            ))
          )}
          <Button variant="outline" className="w-full" onClick={onNew}>
            <Plus />
            A new goal
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
