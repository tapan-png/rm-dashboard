import { useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { hasCustomTargets, resetTargets, saveTargets } from '@/api/leaderboard'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatCompactINR } from '@/lib/format'
import { formatKra, unitSuffix } from './kraFormat'
import { KRA, KRA_LIST, type KraId, type PeriodInfo, type RmStanding, type Targets } from './types'

/** How each target is typed: in crore, lakh or as a count */
const ENTRY: Record<KraId, { unit: string; factor: number; step: string }> = {
  aum: { unit: '₹ Cr', factor: 1e7, step: '0.01' },
  inflows: { unit: '₹ Cr', factor: 1e7, step: '0.01' },
  newClients: { unit: 'clients', factor: 1, step: '1' },
  leadsAdded: { unit: 'leads', factor: 1, step: '1' },
  leadsConverted: { unit: 'leads', factor: 1, step: '1' },
  appUsers: { unit: 'users', factor: 1, step: '1' },
  sipBook: { unit: '₹ L a month', factor: 1e5, step: '0.1' },
  revenue: { unit: '₹ L', factor: 1e5, step: '0.1' },
}

const toEntry = (id: KraId, n: number) => String(+(n / ENTRY[id].factor).toFixed(2))

/** Lets an admin set one RM's targets for the period. Kept in localStorage. */
export function TargetsDialog({ rm, period, onClose }: { rm: RmStanding; period: PeriodInfo; onClose: () => void }) {
  const [values, setValues] = useState<Record<KraId, string>>(() => Object.fromEntries(KRA_LIST.map((k) => [k.id, toEntry(k.id, rm.kras[k.id].target)])) as Record<KraId, string>)
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState<'save' | 'reset' | null>(null)
  const custom = hasCustomTargets(rm.rmId, period.id)

  const errorOf = (id: KraId): string | null => {
    const raw = values[id].trim()
    if (!raw) return 'Enter a target.'
    const n = Number(raw)
    if (!Number.isFinite(n) || n <= 0) return 'Must be more than zero.'
    if (ENTRY[id].factor === 1 && !Number.isInteger(n)) return 'Whole numbers only.'
    const value = n * ENTRY[id].factor
    const k = rm.kras[id]
    if (KRA[id].kind === 'level' && value <= k.start) return `Must be above ${formatCompactINR(k.start)}, where ${period.label} began.`
    if (value > Math.max(k.target, k.achieved, 1) * 10) return 'That’s more than ten times the current target. Check the number.'
    return null
  }
  const errors = Object.fromEntries(KRA_LIST.map((k) => [k.id, errorOf(k.id)])) as Record<KraId, string | null>
  const valid = KRA_LIST.every((k) => !errors[k.id])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!valid) return
    setSaving('save')
    try {
      const targets = Object.fromEntries(KRA_LIST.map((k) => [k.id, Math.round(Number(values[k.id]) * ENTRY[k.id].factor)])) as Targets
      await saveTargets(rm.rmId, period.id, targets)
      toast.success(`Targets saved for ${rm.name}, ${period.label}.`)
      onClose()
    } catch {
      toast.error('Couldn’t save the targets. Try again.')
      setSaving(null)
    }
  }

  const reset = async () => {
    setSaving('reset')
    try {
      await resetTargets(rm.rmId, period.id)
      toast.success(`${rm.name}’s targets are back to the defaults.`)
      onClose()
    } catch {
      toast.error('Couldn’t reset the targets. Try again.')
      setSaving(null)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl" onFocusOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Targets for {rm.name}</DialogTitle>
          <DialogDescription>
            {period.label} ({period.range}). AUM and SIP book are levels to reach by the end of the period; the rest add up over it.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
            {KRA_LIST.map((k) => {
              const err = touched || values[k.id] !== toEntry(k.id, rm.kras[k.id].target) ? errors[k.id] : null
              const id = `target-${k.id}`
              return (
                <div key={k.id} className="space-y-1">
                  <Label htmlFor={id} className="text-xs">
                    {k.label} <span className="font-normal text-muted-foreground">({ENTRY[k.id].unit})</span>
                  </Label>
                  <Input
                    id={id}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={ENTRY[k.id].step}
                    value={values[k.id]}
                    onChange={(e) => setValues((v) => ({ ...v, [k.id]: e.target.value }))}
                    aria-invalid={Boolean(err)}
                    aria-describedby={`${id}-hint`}
                    className="tabular-nums"
                  />
                  <p id={`${id}-hint`} className={err ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
                    {err ?? `Achieved so far: ${formatKra(KRA[k.id].unit, rm.kras[k.id].achieved)}${unitSuffix(KRA[k.id].unit)}`}
                  </p>
                </div>
              )
            })}
          </div>
          <DialogFooter className="gap-2 sm:justify-between">
            {custom ? (
              <Button type="button" variant="ghost" onClick={reset} disabled={saving !== null}>
                {saving === 'reset' && <Loader2 className="animate-spin" />}
                Reset to defaults
              </Button>
            ) : (
              <span />
            )}
            <span className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={saving !== null}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving !== null || (touched && !valid)}>
                {saving === 'save' && <Loader2 className="animate-spin" />}
                Save targets
              </Button>
            </span>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
