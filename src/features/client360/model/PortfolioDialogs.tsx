import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { Loader2, Plus, Send } from 'lucide-react'
import { toast } from 'sonner'
import { addGoalToPortfolio, addLumpsum, setSip, withdraw, type ClientModelPortfolio } from '@/api/modelPortfolio'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { formatCompactINR, formatINR, ordinal } from '@/lib/format'
import { cn } from '@/lib/utils'
import { productName } from '@/mocks/engagement'
import type { Client } from '@/types/client'
import type { Goal } from '@/types/engagement'
import type { ClientCtx } from '../Client360'
import { goalProgress } from '../goalMath'

export type MoneyMode = 'lumpsum' | 'sip' | 'withdraw'

const DAYS = [1, 5, 10, 15, 20, 25]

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
  const stopping = mode === 'sip' && amount === 0 && pf.sip > 0
  const invalid = mode === 'withdraw' ? amount <= 0 || amount > pf.value || (kind === 'goal' && !goal) : mode === 'sip' ? amount < 0 || (amount > 0 && amount < 1000) || (amount === pf.sip && day === pf.sipDay) : amount < 5000

  const submit = async () => {
    setSaving(true)
    try {
      const n =
        mode === 'lumpsum'
          ? await addLumpsum(ctx.client.id, amount, note)
          : mode === 'sip'
            ? await setSip(ctx.client.id, amount, day, note)
            : await withdraw(ctx.client.id, amount, kind === 'goal' && goal ? { id: goal.id, name: goal.name } : undefined, note)
      toast.success(stopping ? `SIP stopped. ${first} confirms in the app.` : `${n} ${n === 1 ? 'order' : 'orders'} sent to ${first}’s app to approve.`, {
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
            {mode === 'withdraw'
              ? 'Taken from every fund by its weight, so the mix stays the same. Exit load and capital gains tax may apply.'
              : 'Split across the portfolio’s funds by weight. Each fund’s order goes to their app to approve.'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {mode === 'withdraw' && (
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
          {mode === 'withdraw' && kind === 'goal' && (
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
              <Label htmlFor="pf-amount">{mode === 'sip' ? 'Monthly amount' : 'Amount'}</Label>
              <Input id="pf-amount" type="number" inputMode="numeric" min={0} step={mode === 'sip' ? 1000 : 10000} value={amount || ''} onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))} className="w-48 tabular-nums" />
              <p className="text-xs text-muted-foreground">
                {formatINR(amount)}
                {mode === 'withdraw' ? ` of ${formatCompactINR(pf.value)}` : ''}
              </p>
            </div>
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
          {mode === 'withdraw' && amount > pf.value && <p className="text-xs text-destructive">More than the portfolio is worth.</p>}
          {mode === 'lumpsum' && amount > 0 && amount < 5000 && <p className="text-xs text-destructive">At least ₹5,000.</p>}

          {amount > 0 && (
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
          <Button onClick={submit} disabled={invalid || saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Send />}
            {stopping ? 'Stop the SIP' : 'Send to their app'}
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
