import { useState, type FormEvent } from 'react'
import { addMonths, isAfter, parseISO } from 'date-fns'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { decideOverlay, effectiveTargets, endOverlay, proposeOverlay, today } from '@/api/allocate'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Empty, Section } from '@/features/client360/bits'
import type { AllocCategory, MasterModel, TacticalOverlay } from '@/types/allocate'
import type { AllocateCtx } from './AllocatePage'
import { pc, pp, ymd } from './modelsLib'

const OVERLAY_STYLE: Record<TacticalOverlay['status'], string> = {
  active: 'bg-positive-100 text-positive-900',
  proposed: 'bg-caution-100 text-caution-1000',
  expired: 'bg-muted text-muted-foreground',
}
const OVERLAY_LABEL: Record<TacticalOverlay['status'], string> = { active: 'Active', proposed: 'With IC', expired: 'Ended' }

/** Time-bound tactical tilts: propose, IC decision, end early */
export function ModelOverlays({ ctx, model: m }: { ctx: AllocateCtx; model: MasterModel }) {
  const [proposing, setProposing] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const order: TacticalOverlay['status'][] = ['proposed', 'active', 'expired']
  const list = [...m.overlays].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.startsOn.localeCompare(a.startsOn))

  async function act(id: string, fn: () => Promise<void>, msg: string) {
    setBusy(id)
    try {
      await fn()
      ctx.reload()
      toast.success(msg)
    } catch {
      toast.error('Couldn’t update the tilt. Try again.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Section
      title="Tactical tilts"
      description="Time-bound shifts on top of the strategic targets. They net to zero, stay inside tactical ranges and need IC approval."
      action={
        m.status === 'published' ? (
          <Button size="sm" variant="outline" onClick={() => setProposing(true)}>
            <Plus />
            Propose a tilt
          </Button>
        ) : undefined
      }
    >
      {list.length ? (
        <ul className="divide-y">
          {list.map((o) => (
            <li key={o.id} className={cn('flex flex-wrap items-start gap-3 py-3', o.status === 'expired' && 'opacity-70')}>
              <span className={cn('inline-flex items-center rounded px-1.5 py-px text-xs font-medium', OVERLAY_STYLE[o.status])}>{OVERLAY_LABEL[o.status]}</span>
              <div className="min-w-0 flex-1 basis-80">
                <p className="text-sm">{o.thesis}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {Object.entries(o.deltas).map(([k, v]) => (
                    <span key={k} className="rounded border px-1.5 py-0.5 text-xs">
                      {k} <span className="font-semibold tabular-nums">{pp(v ?? 0)}</span>
                    </span>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {formatDate(o.startsOn)} to {formatDate(o.expiresOn)}
                  {o.approvedBy && ` · Approved by ${o.approvedBy}`}
                </p>
              </div>
              <div className="flex gap-2">
                {o.status === 'proposed' && (
                  <>
                    <Button size="sm" variant="outline" disabled={!!busy} onClick={() => act(o.id, () => decideOverlay(m.id, o.id, false), 'The IC sent the tilt back. It’s been withdrawn.')}>
                      IC: send back
                    </Button>
                    <Button size="sm" disabled={!!busy} onClick={() => act(o.id, () => decideOverlay(m.id, o.id, true), `The IC approved the tilt. ${m.name}’s effective targets now include it.`)}>
                      IC: approve
                    </Button>
                  </>
                )}
                {o.status === 'active' && (
                  <Button size="sm" variant="outline" disabled={!!busy} onClick={() => act(o.id, () => endOverlay(m.id, o.id), `Tilt ended. ${m.name} is back on its strategic targets for these categories.`)}>
                    End early
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{m.status === 'published' ? 'No tilts. The model runs on its strategic targets.' : 'Tilts can be proposed once the model is published.'}</Empty>
      )}
      {proposing && <ProposeDialog ctx={ctx} model={m} onClose={() => setProposing(false)} />}
    </Section>
  )
}

function ProposeDialog({ ctx, model: m, onClose }: { ctx: AllocateCtx; model: MasterModel; onClose: () => void }) {
  const eff = effectiveTargets(m)
  const [thesis, setThesis] = useState('')
  const [deltas, setDeltas] = useState<Record<string, string>>({})
  const [expires, setExpires] = useState(ymd(addMonths(today(), 3)))
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)

  const val = (c: AllocCategory) => {
    const n = parseFloat(deltas[c] ?? '')
    return Number.isFinite(n) ? n : 0
  }
  const net = m.categories.reduce((s, c) => s + val(c.category), 0)
  const moved = m.categories.filter((c) => val(c.category) !== 0)
  const rowErr = (c: MasterModel['categories'][number]) => {
    const after = (eff[c.category] ?? c.target) + val(c.category)
    if (after < c.tacticalMin || after > c.tacticalMax) return `Would be ${pc(after)}, outside ${c.tacticalMin}–${c.tacticalMax}%`
    if (after > c.hardMax) return `Above the ${c.hardMax}% hard max`
    return null
  }
  const maxExpiry = addMonths(today(), 6)
  const errors = {
    thesis: thesis.trim().length < 15 ? 'Explain the view in a sentence or two (15 characters or more).' : null,
    deltas: !moved.length ? 'Move at least one category.' : Math.abs(net) > 0.01 ? `Tilts net to ${pp(net)}; they must net to zero.` : m.categories.some(rowErr) ? 'Keep every category inside its tactical range.' : null,
    expires: !expires ? 'Pick an expiry date.' : !isAfter(parseISO(expires), today()) ? 'Expiry must be in the future.' : isAfter(parseISO(expires), maxExpiry) ? `Tilts last 6 months at most (by ${formatDate(ymd(maxExpiry))}).` : null,
  }
  const ok = !errors.thesis && !errors.deltas && !errors.expires

  async function submit(e: FormEvent) {
    e.preventDefault()
    setTried(true)
    if (!ok) return
    setBusy(true)
    try {
      const d: Partial<Record<AllocCategory, number>> = {}
      for (const c of moved) d[c.category] = val(c.category)
      await proposeOverlay(m.id, { thesis: thesis.trim(), deltas: d, startsOn: ymd(today()), expiresOn: expires })
      ctx.reload()
      toast.success(`Tilt sent to the Investment Committee for ${m.name}.`)
      onClose()
    } catch {
      toast.error('Couldn’t send the tilt. Try again.')
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl" onFocusOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Propose a tactical tilt</DialogTitle>
          <DialogDescription>For {m.name}. Points move between categories and must net to zero; the IC approves before it goes live.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="ov-thesis">Thesis</Label>
            <Textarea id="ov-thesis" rows={3} value={thesis} onChange={(e) => setThesis(e.target.value)} aria-invalid={tried && !!errors.thesis} />
            {tried && errors.thesis && <p className="text-xs text-negative-800">{errors.thesis}</p>}
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium">Change by category, pp</p>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[520px] text-sm">
                <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Category</th>
                    <th className="px-2 py-2 text-right font-medium">Now</th>
                    <th className="px-2 py-2 font-medium">Change</th>
                    <th className="px-2 py-2 text-right font-medium">After</th>
                    <th className="px-3 py-2 text-right font-medium">Tactical range</th>
                  </tr>
                </thead>
                <tbody>
                  {m.categories.map((c) => {
                    const now = eff[c.category] ?? c.target
                    const err = rowErr(c)
                    return (
                      <tr key={c.category} className="border-t align-top">
                        <td className="px-3 py-1.5">
                          {c.category}
                          {err && <span className="block text-xs text-negative-800">{err}</span>}
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{pc(now)}</td>
                        <td className="px-2 py-1.5">
                          <Input
                            type="number"
                            inputMode="decimal"
                            step={0.5}
                            value={deltas[c.category] ?? ''}
                            onChange={(e) => setDeltas((d) => ({ ...d, [c.category]: e.target.value }))}
                            placeholder="0"
                            aria-label={`${c.category} change in points`}
                            aria-invalid={!!err}
                            className="h-8 w-20 tabular-nums"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-right font-semibold tabular-nums">{pc(now + val(c.category))}</td>
                        <td className="px-3 py-1.5 text-right text-muted-foreground tabular-nums">
                          {c.tacticalMin}–{c.tacticalMax}%
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t bg-muted/30">
                    <td className="px-3 py-2 font-medium" colSpan={2}>
                      Net
                    </td>
                    <td className={cn('px-2 py-2 font-semibold tabular-nums', Math.abs(net) > 0.01 && 'text-negative-800')} colSpan={3}>
                      {pp(net)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            {tried && errors.deltas && <p className="mt-1.5 text-xs text-negative-800">{errors.deltas}</p>}
          </div>
          <div className="space-y-1.5 sm:w-56">
            <Label htmlFor="ov-exp">Expires on</Label>
            <Input id="ov-exp" type="date" value={expires} min={ymd(today())} max={ymd(maxExpiry)} onChange={(e) => setExpires(e.target.value)} aria-invalid={tried && !!errors.expires} />
            {tried && errors.expires ? <p className="text-xs text-negative-800">{errors.expires}</p> : <p className="text-xs text-muted-foreground">Six months at most; the tilt ends on its own then.</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Send to IC
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
