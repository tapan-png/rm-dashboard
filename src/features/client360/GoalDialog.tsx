import { useState, type FormEvent } from 'react'
import { addYears, format } from 'date-fns'
import { Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { cashOf } from '@/api/cash'
import { removeGoal, saveGoal } from '@/api/customers'
import { addGoalToPortfolio } from '@/api/modelPortfolio'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatCompactINR } from '@/lib/format'
import { MODEL_FOR_RISK } from '@/mocks/engagement'
import type { CashLine } from '@/types/cash'
import type { Client } from '@/types/client'
import { GOAL_LABEL, isCashReserve, type Goal, type GoalKind } from '@/types/engagement'
import { goalProgress, INFLATION } from './goalMath'

/** Sensible starting points per goal type: years away, expected return, inflation */
const DEFAULTS: Record<GoalKind, { years: number; ret: number; inflation: number }> = {
  retirement: { years: 15, ret: 12, inflation: 6 },
  education: { years: 8, ret: 11.5, inflation: 10 },
  home: { years: 5, ret: 11, inflation: 6 },
  wedding: { years: 7, ret: 11, inflation: 7 },
  wealth: { years: 10, ret: 12, inflation: 6 },
  emergency: { years: 1, ret: 6.5, inflation: 6 },
  // Kept, not grown: the date is when to review it
  'cash-reserve': { years: 1, ret: 0, inflation: 0 },
}

/** Add a goal for the client, or edit one. Changes show in the client's app. */
export function GoalDialog({ client, goal, now, onClose, linkToPortfolio, initialKind = 'retirement' }: { client: Client; goal?: Goal; now: Date; onClose: () => void; /** Also add the new goal to their model portfolio */ linkToPortfolio?: boolean; /** Type a new goal starts as */ initialKind?: GoalKind }) {
  const [kind, setKind] = useState<GoalKind>(goal?.kind ?? initialKind)
  const [name, setName] = useState(goal?.name ?? GOAL_LABEL[initialKind])
  const [target, setTarget] = useState(goal?.target ?? 0)
  const [date, setDate] = useState(goal?.targetDate ?? format(addYears(now, DEFAULTS[initialKind].years), 'yyyy-MM-dd'))
  const [current, setCurrent] = useState(goal?.current ?? 0)
  const [sip, setSip] = useState(goal?.monthlySip ?? 0)
  const [ret, setRet] = useState(goal?.expectedReturn ?? DEFAULTS[initialKind].ret)
  const [inflation, setInflation] = useState(goal?.inflation ?? INFLATION)
  const [purpose, setPurpose] = useState(goal?.purpose ?? '')
  const [keptIn, setKeptIn] = useState<string[]>(goal?.keptIn ?? [])
  const reserve = isCashReserve({ kind })
  const cash = cashOf(client)
  // Every goal sits in the client's one model portfolio, so there's no portfolio to pick here
  const modelId = goal?.modelId ?? MODEL_FOR_RISK[client.riskProfile]
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState<'save' | 'delete' | null>(null)

  const pickKind = (k: GoalKind) => {
    setKind(k)
    if (!goal) {
      setName(GOAL_LABEL[k])
      setDate(format(addYears(now, DEFAULTS[k].years), 'yyyy-MM-dd'))
      setRet(DEFAULTS[k].ret)
      setInflation(DEFAULTS[k].inflation)
    }
  }

  const errors = {
    name: !name.trim() ? 'Give the goal a name.' : '',
    target: target <= 0 ? (reserve ? 'Enter how much to keep.' : 'Enter how much they need, in today’s money.') : '',
    date: !date || date <= format(now, 'yyyy-MM-dd') ? 'Pick a date in the future.' : '',
  }
  const valid = !Object.values(errors).some(Boolean)
  const base = { id: goal?.id ?? 'draft', clientId: client.id, kind, name: name.trim(), target, targetDate: date }
  const draft: Goal = reserve
    ? { ...base, current: 0, monthlySip: 0, expectedReturn: 0, inflation: 0, purpose: purpose.trim() || undefined, keptIn: keptIn.length ? keptIn : undefined }
    : { ...base, current, monthlySip: sip, expectedReturn: ret, inflation, modelId }
  const preview = valid && !reserve ? goalProgress(draft, now) : null
  // Other reserves come first: this one can only use what they leave
  const own = cash.reserves.find((r) => r.goal.id === goal?.id)?.covered ?? 0
  const pool = keptIn.length ? cash.lines.filter((l) => keptIn.includes(l.id)).reduce((s, l) => s + l.value, 0) : cash.total
  const usable = Math.max(0, Math.min(pool, cash.free + own))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!valid) return
    setSaving('save')
    try {
      const saved = await saveGoal({ ...draft, id: goal?.id, setBy: goal?.setBy ?? 'rm' })
      if (linkToPortfolio && !goal && !reserve) await addGoalToPortfolio(client.id, saved)
      toast.success(goal ? `${reserve ? 'Cash Reserve' : 'Goal'} updated. The client sees the change in their app.` : `${reserve ? 'Cash Reserve' : 'Goal'} added to ${client.name.split(' ')[0]}’s app.`)
      onClose()
    } catch {
      toast.error('Couldn’t save the goal. Try again.')
      setSaving(null)
    }
  }

  const err = (k: keyof typeof errors) => touched && errors[k] && <p className="text-xs text-destructive">{errors[k]}</p>
  const num = (v: string) => Math.max(0, Number(v) || 0)

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg" onFocusOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{goal ? 'Edit goal' : 'Add a goal'}</DialogTitle>
          <DialogDescription>For {client.name}. Goals you add show in their app, marked as set up by you.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={kind} onValueChange={(v) => pickKind(v as GoalKind)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(GOAL_LABEL) as GoalKind[]).filter((k) => !linkToPortfolio || k !== 'cash-reserve').map((k) => (
                    <SelectItem key={k} value={k}>
                      {GOAL_LABEL[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="g-name">Name</Label>
              <Input id="g-name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={touched && !!errors.name} />
              {err('name')}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="g-target">{reserve ? 'Amount to keep as cash' : 'Needs, in today’s money'}</Label>
              <Input id="g-target" type="number" inputMode="numeric" step={100000} value={target || ''} onChange={(e) => setTarget(num(e.target.value))} className="tabular-nums" aria-invalid={touched && !!errors.target} />
              <p className="text-xs text-muted-foreground">{target ? formatCompactINR(target) : ' '}</p>
              {err('target')}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="g-date">{reserve ? 'Review it by' : 'By'}</Label>
              <Input id="g-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={touched && !!errors.date} />
              {err('date')}
            </div>
            {reserve ? (
              <ReserveFields purpose={purpose} onPurpose={setPurpose} lines={cash.lines} keptIn={keptIn} onKeptIn={setKeptIn} />
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="g-current">Set aside already</Label>
                  <Input id="g-current" type="number" inputMode="numeric" step={10000} value={current || ''} onChange={(e) => setCurrent(num(e.target.value))} className="tabular-nums" />
                  <p className="text-xs text-muted-foreground">{current ? formatCompactINR(current) : 'Optional'}</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="g-sip">Monthly SIP towards it</Label>
                  <Input id="g-sip" type="number" inputMode="numeric" step={1000} value={sip || ''} onChange={(e) => setSip(num(e.target.value))} className="tabular-nums" />
                  <p className="text-xs text-muted-foreground">{sip ? formatCompactINR(sip) : 'Optional'}</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="g-ret">Expected return, % a year</Label>
                  <Input id="g-ret" type="number" step={0.5} min={0} max={20} value={ret} onChange={(e) => setRet(Math.min(20, num(e.target.value)))} className="tabular-nums" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="g-inf">Inflation, % a year</Label>
                  <Input id="g-inf" type="number" step={0.5} min={0} max={15} value={inflation} onChange={(e) => setInflation(Math.min(15, num(e.target.value)))} className="tabular-nums" />
                </div>
              </>
            )}
          </div>
          {preview && (
            <p className={preview.onTrack ? 'rounded-md bg-positive-100 px-3 py-2 text-xs text-positive-900' : 'rounded-md bg-caution-100 px-3 py-2 text-xs text-caution-1000'}>
              Needs {formatCompactINR(preview.needed)} by then. On course for {formatCompactINR(preview.projected)}
              {preview.onTrack ? ': on track.' : `; a SIP of about ${formatCompactINR(Math.ceil(preview.sipNeeded / 1000) * 1000)} a month would get there.`}
            </p>
          )}
          {valid && reserve && (
            <p className={usable >= target ? 'rounded-md bg-positive-100 px-3 py-2 text-xs text-positive-900' : 'rounded-md bg-caution-100 px-3 py-2 text-xs text-caution-1000'}>
              {usable >= target
                ? `Covered: they have ${formatCompactINR(usable)} ${keptIn.length ? 'there' : 'in cash'}. ${formatCompactINR(target)} will be marked “don’t withdraw or invest” wherever you see their cash.`
                : `They have ${formatCompactINR(usable)} ${keptIn.length ? 'free there' : 'in cash'}, so it’s short by ${formatCompactINR(target - usable)}.`}
            </p>
          )}
          <DialogFooter className="sm:justify-between">
            {goal ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive"
                disabled={!!saving}
                onClick={async () => {
                  setSaving('delete')
                  await removeGoal(goal.id)
                  toast.success('Goal removed.')
                  onClose()
                }}
              >
                {saving === 'delete' ? <Loader2 className="animate-spin" /> : <Trash2 />}
                Remove goal
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={!!saving}>
                {saving === 'save' && <Loader2 className="animate-spin" />}
                {goal ? 'Save' : 'Add goal'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** What the reserve is for, and which accounts or products it sits in */
function ReserveFields({ purpose, onPurpose, lines, keptIn, onKeptIn }: { purpose: string; onPurpose: (v: string) => void; lines: CashLine[]; keptIn: string[]; onKeptIn: (ids: string[]) => void }) {
  const toggle = (id: string) => onKeptIn(keptIn.includes(id) ? keptIn.filter((x) => x !== id) : [...keptIn, id])
  return (
    <>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="g-purpose">What it’s for</Label>
        <Input id="g-purpose" value={purpose} onChange={(e) => onPurpose(e.target.value)} placeholder="Six months of expenses, a tax payment, a down payment" />
      </div>
      <fieldset className="space-y-1.5 sm:col-span-2">
        <legend className="text-sm font-medium">Kept in</legend>
        {lines.length === 0 ? (
          <p className="text-xs text-muted-foreground">No cash linked yet. It will count as soon as they link a bank account or add money to a wallet.</p>
        ) : (
          <>
            <ul className="max-h-40 divide-y overflow-y-auto rounded-md border">
              {lines.map((l) => (
                <li key={l.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-muted/50">
                    <input type="checkbox" className="size-4 accent-primary" checked={keptIn.includes(l.id)} onChange={() => toggle(l.id)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{l.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{l.access}</span>
                    </span>
                    <span className="tabular-nums">{formatCompactINR(l.value)}</span>
                  </label>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">{keptIn.length ? 'Counts only what you ticked.' : 'Nothing ticked: uses bank accounts first, then liquid products, then wallets.'}</p>
          </>
        )}
      </fieldset>
    </>
  )
}
