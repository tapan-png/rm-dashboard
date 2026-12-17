import { useEffect, useState } from 'react'
import { parseISO } from 'date-fns'
import { Check, Info, Loader2, X } from 'lucide-react'
import { toast } from 'sonner'
import { decideUsRebalance } from '@/api/usStrategies'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { Empty, Section } from '@/features/client360/bits'
import { useAuth } from '@/hooks/useAuth'
import { formatDate, formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'
import { US_REBALANCE_STATUS_LABEL, type UsRebalanceEvent, type UsRebalanceStatus } from '@/types/usStrategies'
import { basketColor, formatCompactUSD, RebalanceStatusBadge } from './bits'
import { ChangesTable, ExecutionLog, StatusSteps, TalkingPoints, turnoverOf } from './RebalanceParts'
import type { UsCtx } from './UsStrategies'

const FILTERS: (UsRebalanceStatus | 'all')[] = ['all', 'suggested', 'executing', 'done', 'rejected']

/** Just decided here: the page re-reads until it's done */
const fresh = (e: UsRebalanceEvent) => !!e.decidedAt && Date.now() - parseISO(e.decidedAt).getTime() < 13000

/**
 * The IC's rebalances of the US baskets. Once approved, a rebalance applies to
 * every invested client's holdings: there is no client approval step.
 */
export function RebalancesTab({ data, reload, goTo, params }: UsCtx) {
  const { profile } = useAuth()
  const canDecide = profile.role === 'ic' || profile.role === 'admin'
  const [filter, setFilter] = useState<UsRebalanceStatus | 'all'>('all')
  const openId = params.get('event')
  const open = data.events.find((e) => e.id === openId) ?? null
  const matches = (e: UsRebalanceEvent, s: UsRebalanceStatus | 'all') => s === 'all' || e.status === s || (s === 'executing' && e.status === 'approved')
  const shown = data.events.filter((e) => matches(e, filter))
  const basketOf = (id: string) => data.baskets.find((b) => b.basket.id === id)

  // Move a just-approved rebalance along: approved → executing → done
  const moving = data.events.some((e) => (e.status === 'approved' || e.status === 'executing') && fresh(e))
  useEffect(() => {
    if (!moving) return
    const t = setTimeout(reload, 1500)
    return () => clearTimeout(t)
  }, [moving, data, reload])

  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2 rounded-lg border bg-card px-3 py-2.5 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-brand-800" aria-hidden />
        <span>
          Unlike MF model portfolios, clients don’t approve basket rebalances. Once the IC approves one, the trades run in every invested client’s account automatically.{' '}
          {canDecide ? 'As an IC member you can approve or reject suggested rebalances here or from the Investment Committee queue.' : 'Use the talking points to let clients know what changed and why.'}
        </span>
      </p>

      <Section title="Rebalances" description="Suggested by the US strategies manager, decided by the Investment Committee">
        <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
          {FILTERS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setFilter(s)}
              aria-pressed={filter === s}
              className={cn('rounded-full border px-2.5 py-1 text-xs', filter === s ? 'border-primary bg-brand-50 font-medium' : 'text-muted-foreground hover:bg-muted')}
            >
              {s === 'all' ? 'All' : s === 'suggested' ? 'Waiting for IC' : US_REBALANCE_STATUS_LABEL[s]} <span className="tabular-nums">{data.events.filter((e) => matches(e, s)).length}</span>
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <Empty>{filter === 'all' ? 'No rebalances yet.' : 'No rebalances with this status.'}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rebalance</TableHead>
                  <TableHead>Basket</TableHead>
                  <TableHead>Changes</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Dates</TableHead>
                  <TableHead className="text-right">Clients</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((e) => {
                  const b = basketOf(e.basketId)
                  const holders = new Set(b?.holdings.map((h) => h.investment.clientId)).size
                  return (
                    <TableRow key={e.id} className="cursor-pointer" tabIndex={0} onClick={() => goTo('rebalances', { event: e.id })} onKeyDown={(k) => k.key === 'Enter' && goTo('rebalances', { event: e.id })}>
                      <TableCell className="max-w-80 min-w-56 whitespace-normal">
                        <span className="font-medium">{e.title}</span>
                        <span className="block text-xs text-muted-foreground tabular-nums">
                          {e.ref} · by {e.suggestedBy}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap">
                        <span className="flex items-center gap-1.5">
                          <span className="size-2 rounded-full" style={{ background: basketColor(e.basketId) }} aria-hidden />
                          {b?.basket.name ?? e.basketId}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">
                        <span className="block tabular-nums">
                          {e.changes.filter((c) => c.from === 0).length} added · {e.changes.filter((c) => c.to === 0).length} removed · {e.changes.filter((c) => c.from > 0 && c.to > 0).length} re-weighted
                        </span>
                        <span className="text-muted-foreground tabular-nums">{turnoverOf(e)}% of the basket moves</span>
                      </TableCell>
                      <TableCell>
                        <RebalanceStatusBadge status={e.status} />
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">
                        <p>Suggested {formatDate(e.createdAt)}</p>
                        <p className="text-muted-foreground">{e.completedAt ? `Done ${formatDate(e.completedAt)}` : e.decidedAt ? `Decided ${formatDate(e.decidedAt)}` : 'Waiting for the IC'}</p>
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums">{e.executions ? formatNumber(e.executions.length) : formatNumber(holders)}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </Section>

      <RebalanceSheet event={open} data={data} canDecide={canDecide} by={profile.name} onClose={() => goTo('rebalances')} onChanged={reload} />
    </div>
  )
}

interface SheetProps {
  event: UsRebalanceEvent | null
  data: UsCtx['data']
  canDecide: boolean
  by: string
  onClose: () => void
  onChanged: () => void
}

function RebalanceSheet({ event, ...rest }: SheetProps) {
  return (
    <Sheet open={!!event} onOpenChange={(o) => !o && rest.onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-2xl" onFocusOutside={(e) => e.preventDefault()}>
        {event && <SheetBody key={event.id} e={event} {...rest} />}
      </SheetContent>
    </Sheet>
  )
}

function SheetBody({ e, data, canDecide, by, onChanged }: Omit<SheetProps, 'event'> & { e: UsRebalanceEvent }) {
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null)
  const b = data.baskets.find((x) => x.basket.id === e.basketId)
  const holders = b?.holdings.length ?? 0
  const aum = b?.aumUsd ?? 0

  const decide = async (approve: boolean) => {
    if (!approve && note.trim().length < 10) return setError('Say why, in at least 10 characters, so the manager can revise it.')
    setError('')
    setBusy(approve ? 'approve' : 'reject')
    try {
      await decideUsRebalance(e.id, approve, note, by)
      toast.success(approve ? `${e.ref} approved. Trades start in ${holders} ${holders === 1 ? 'client’s account' : 'clients’ accounts'}.` : `${e.ref} rejected and sent back to ${e.suggestedBy}.`)
      onChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'That didn’t go through. Try again.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <SheetHeader className="pb-0">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="tabular-nums">{e.ref}</span>
          <RebalanceStatusBadge status={e.status} />
          <span>Suggested by {e.suggestedBy}</span>
        </div>
        <SheetTitle className="text-base">{e.title}</SheetTitle>
        <SheetDescription>
          {b?.basket.name ?? e.basketId} · {holders} {holders === 1 ? 'client holds' : 'clients hold'} {formatCompactUSD(aum)}
        </SheetDescription>
      </SheetHeader>

      <div className="space-y-5 px-4 pb-6 text-sm">
        <StatusSteps e={e} />
        <p>{e.summary}</p>

        <section className="space-y-2">
          <h3 className="text-sm font-medium">Changes · {turnoverOf(e)}% of the basket moves</h3>
          <ChangesTable e={e} />
        </section>

        {e.icNote && (
          <section className="space-y-1">
            <h3 className="text-sm font-medium">IC decision</h3>
            <p>
              {e.icNote} <span className="text-muted-foreground">({e.decidedBy}, {e.decidedAt ? formatDate(e.decidedAt) : ''})</span>
            </p>
          </section>
        )}

        {e.executions && (
          <section className="space-y-1">
            <h3 className="text-sm font-medium">Execution in client accounts</h3>
            <p className="text-xs text-muted-foreground">Applied automatically; no client approval needed.</p>
            <ExecutionLog executions={e.executions} />
          </section>
        )}

        <TalkingPoints points={e.talkingPoints} />

        {e.status === 'suggested' &&
          (canDecide ? (
            <section className="space-y-2 border-t pt-4">
              <Label htmlFor="us-ic-note" className="text-xs">
                Note to {e.suggestedBy} <span className="font-normal text-muted-foreground">(needed to reject)</span>
              </Label>
              <Textarea
                id="us-ic-note"
                rows={2}
                value={note}
                onChange={(x) => {
                  setNote(x.target.value)
                  if (error && x.target.value.trim().length >= 10) setError('')
                }}
                placeholder="e.g. Approved; execute in the next US session."
                aria-invalid={!!error}
              />
              {error && <p className="text-xs text-destructive">{error}</p>}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">Approving updates the basket and trades for all {holders} clients.</p>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => decide(false)} disabled={!!busy}>
                    {busy === 'reject' ? <Loader2 className="animate-spin" /> : <X />}
                    Reject
                  </Button>
                  <Button onClick={() => decide(true)} disabled={!!busy}>
                    {busy === 'approve' ? <Loader2 className="animate-spin" /> : <Check />}
                    Approve
                  </Button>
                </div>
              </div>
            </section>
          ) : (
            <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">Waiting for the Investment Committee. Nothing changes in client accounts until it’s approved.</p>
          ))}
      </div>
    </>
  )
}
