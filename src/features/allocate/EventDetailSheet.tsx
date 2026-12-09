import { useState, type ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { closeEvent, decideEvent, deleteDraftEvent, submitEvent } from '@/api/allocate'
import { Button } from '@/components/ui/button'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { formatCompactINR, formatDate, formatNumber } from '@/lib/format'
import { EVENT_TYPE_LABEL, IMPLEMENTATION_LABEL, type MasterModel, type RebalanceEvent, type UniverseFund } from '@/types/allocate'
import { EventStatusBadge, FundStatusBadge, PriorityBadge } from './bits'
import { adoptionOf, modelNames, PRIORITY_META, type EventPrefill } from './rebalanceShared'

interface Props {
  event: RebalanceEvent | null
  models: MasterModel[]
  universe: UniverseFund[]
  onClose: () => void
  onChanged: () => void
  onRevise: (p: EventPrefill) => void
}

export function EventDetailSheet({ event, ...rest }: Props) {
  return (
    <Sheet open={!!event} onOpenChange={(o) => !o && rest.onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-xl" onFocusOutside={(e) => e.preventDefault()}>
        {event && <Body key={event.id + event.status} e={event} {...rest} />}
      </SheetContent>
    </Sheet>
  )
}

function Body({ e, models, universe, onClose, onChanged, onRevise }: Omit<Props, 'event'> & { e: RebalanceEvent }) {
  const [note, setNote] = useState('')
  const [noteErr, setNoteErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const from = universe.find((f) => f.id === e.fromFundId)
  const to = universe.find((f) => f.id === e.toFundId)
  const p = e.preview

  const run = async (fn: () => Promise<void>, msg: string, close = false) => {
    setBusy(true)
    try {
      await fn()
      toast.success(msg)
      onChanged()
      if (close) onClose()
    } catch {
      toast.error('That didn’t go through. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const decide = (approve: boolean) => {
    if (!approve && note.trim().length < 10) return setNoteErr('Tell the manager what to change, in at least 10 characters.')
    run(() => decideEvent(e.id, approve, note.trim() || 'Approved.'), approve ? `${e.ref} approved and published; proposals are going out` : `${e.ref} sent back to the manager`)
  }

  const revise = () =>
    onRevise({ type: e.type, title: e.title, reason: e.reason, modelIds: e.modelIds, fromFundId: e.fromFundId, toFundId: e.toFundId, deltas: e.deltas, implementation: e.implementation, priority: e.priority, expiresOn: e.expiresOn })

  return (
    <>
      <SheetHeader className="pb-0">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="tabular-nums">{e.ref}</span>
          <EventStatusBadge status={e.status} />
          <PriorityBadge p={e.priority} />
          <span>{e.source === 'system' ? 'Raised by the engine' : `By ${e.createdBy}`}</span>
        </div>
        <SheetTitle className="text-base">{e.title}</SheetTitle>
        <SheetDescription>{EVENT_TYPE_LABEL[e.type]}</SheetDescription>
      </SheetHeader>

      <div className="space-y-5 px-4 pb-6 text-sm">
        <p>{e.reason}</p>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          <Row label="Models">{modelNames(e.modelIds, models).join(', ')}</Row>
          {(from || to) && (
            <Row label="Change">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {from && <FundChip f={from} />}
                {to && (
                  <>
                    <ArrowRight className="size-3.5 text-muted-foreground" aria-label="to" />
                    <FundChip f={to} />
                  </>
                )}
              </span>
            </Row>
          )}
          {e.deltas && Object.keys(e.deltas).length > 0 && (
            <Row label="Category changes">
              <span className="flex flex-wrap gap-1.5">
                {Object.entries(e.deltas).map(([k, v]) => (
                  <span key={k} className="rounded bg-muted px-1.5 py-px text-xs tabular-nums">
                    {k} {(v ?? 0) > 0 ? '+' : '−'}
                    {Math.abs(v ?? 0)} pp
                  </span>
                ))}
              </span>
            </Row>
          )}
          <Row label="Implementation">{IMPLEMENTATION_LABEL[e.implementation]}</Row>
          <Row label="Priority">
            {e.priority} {PRIORITY_META[e.priority].label.toLowerCase()}, review by {formatDate(e.reviewBy)}
          </Row>
          {e.expiresOn && <Row label="Expires">{formatDate(e.expiresOn)}</Row>}
          <Row label="Dates">
            Created {formatDate(e.createdAt)}
            {e.publishedAt && `, published ${formatDate(e.publishedAt)}`}
            {e.closedAt && `, closed ${formatDate(e.closedAt)}`}
          </Row>
          {e.icNote && <Row label="IC note">{e.icNote}</Row>}
        </dl>

        <section>
          <h3 className="mb-2 text-sm font-medium">Impact {e.status === 'draft' || e.status === 'ic-review' || e.status === 'rejected' ? 'preview' : 'at publish'}</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Num label="Affected" value={formatNumber(p.affected)} />
            <Num label="Get a proposal" value={formatNumber(p.actionable)} />
            <Num label="AUM touched" value={formatCompactINR(p.aum)} />
            <Num label="Blocked" value={formatNumber(p.blocked)} />
            <Num label="Redemptions" value={formatCompactINR(p.turnover)} />
            <Num label="Est. tax" value={formatCompactINR(p.estTax)} />
            <Num label="Est. exit load" value={formatCompactINR(p.estExitLoad)} />
          </div>
        </section>

        {e.funnel && (e.status === 'published' || e.status === 'closed') && <Funnel e={e} />}

        {e.status !== 'closed' && (
        <Actions>
          {e.status === 'draft' && (
            <>
              <Button onClick={() => run(() => submitEvent(e.id), `${e.ref} sent to the Investment Committee`)} disabled={busy}>
                Send to IC
              </Button>
              {confirmDelete ? (
                <>
                  <Button variant="destructive" onClick={() => run(() => deleteDraftEvent(e.id), `${e.ref} deleted`, true)} disabled={busy}>
                    Delete draft for good
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                    Keep it
                  </Button>
                </>
              ) : (
                <Button variant="outline" onClick={() => setConfirmDelete(true)} disabled={busy}>
                  Delete
                </Button>
              )}
            </>
          )}
          {e.status === 'ic-review' && (
            <div className="w-full space-y-2">
              <p className="text-xs text-muted-foreground">Demo: act as the Investment Committee.</p>
              <Label htmlFor="ic-note">IC note</Label>
              <Textarea
                id="ic-note"
                rows={2}
                value={note}
                onChange={(ev) => {
                  setNote(ev.target.value)
                  setNoteErr('')
                }}
                placeholder="Conditions, or what to change"
                aria-invalid={!!noteErr}
              />
              {noteErr && <p className="text-xs text-negative-800">{noteErr}</p>}
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => decide(true)} disabled={busy}>
                  Approve and publish
                </Button>
                <Button variant="outline" onClick={() => decide(false)} disabled={busy}>
                  Send back
                </Button>
              </div>
            </div>
          )}
          {e.status === 'rejected' && (
            <>
              <Button onClick={revise} disabled={busy}>
                Revise as a new draft
              </Button>
              <Button variant="outline" onClick={() => run(() => submitEvent(e.id), `${e.ref} sent to the IC again`)} disabled={busy}>
                Resubmit as is
              </Button>
            </>
          )}
          {e.status === 'published' && (
            <Button variant="outline" onClick={() => run(() => closeEvent(e.id), `${e.ref} closed; pending proposals expire`)} disabled={busy}>
              Close event
            </Button>
          )}
        </Actions>
        )}
      </div>
    </>
  )
}

const funnelConfig: ChartConfig = { value: { label: 'Investors' } }

function Funnel({ e }: { e: RebalanceEvent }) {
  const f = e.funnel!
  const adoption = adoptionOf(e)
  const data = [
    { stage: 'Proposed', value: f.proposed, fill: 'var(--color-ink-300)' },
    { stage: 'Accepted', value: f.accepted, fill: 'var(--chart-1)' },
    { stage: 'Declined', value: f.declined, fill: 'var(--color-negative-700)' },
    { stage: 'Pending', value: f.pending, fill: 'var(--color-caution-600)' },
    { stage: 'Executing', value: f.executing, fill: 'var(--chart-2)' },
    { stage: 'Completed', value: f.completed, fill: 'var(--color-positive-700)' },
  ]
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium">Investor consent</h3>
        {adoption !== null && <span className="text-xs text-muted-foreground">Adoption <span className="text-sm font-semibold tabular-nums text-foreground">{adoption.toFixed(0)}%</span> accepted of proposed</span>}
      </div>
      <ChartContainer config={funnelConfig} className="h-52 w-full">
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 48, top: 0, bottom: 0 }}>
          <CartesianGrid horizontal={false} />
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="stage" tickLine={false} axisLine={false} width={76} fontSize={12} />
          <ChartTooltip cursor={false} content={<ChartTooltipContent hideIndicator formatter={(v) => <span className="tabular-nums">{formatNumber(Number(v))} investors</span>} />} />
          <Bar dataKey="value" radius={4}>
            {data.map((d) => (
              <Cell key={d.stage} fill={d.fill} />
            ))}
            <LabelList dataKey="value" position="right" fontSize={12} className="fill-foreground tabular-nums" formatter={(v: unknown) => formatNumber(Number(v))} />
          </Bar>
        </BarChart>
      </ChartContainer>
      <p className="mt-1 text-xs text-muted-foreground">Accepted proposals move to executing, then completed once orders settle.</p>
    </section>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  )
}

function Num({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border p-2.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-base font-semibold tabular-nums">{value}</p>
    </div>
  )
}

function FundChip({ f }: { f: UniverseFund }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="font-medium">{f.name}</span>
      <span className="text-xs tabular-nums text-muted-foreground">score {f.score}</span>
      <FundStatusBadge status={f.status} />
    </span>
  )
}

function Actions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-2 border-t pt-4">{children}</div>
}
