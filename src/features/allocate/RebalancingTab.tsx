import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Empty, Section } from '@/features/client360/bits'
import { EVENT_STATUS_LABEL, EVENT_TYPE_LABEL, type EventStatus, type RebalanceEvent } from '@/types/allocate'
import type { AllocateCtx } from './AllocatePage'
import { EventStatusBadge, PriorityBadge } from './bits'
import { EventDetailSheet } from './EventDetailSheet'
import { EventWizard } from './EventWizard'
import { ActionQueue, DriftMonitor, FundWatchlist } from './RebalancePanels'
import { adoptionOf, modelNames, type EventPrefill } from './rebalanceShared'

const FILTERS: (EventStatus | 'all')[] = ['all', 'draft', 'ic-review', 'rejected', 'published', 'closed']

/**
 * Rebalancing: managers raise policy-driven events (not identical orders), the
 * IC approves them, and the engine sends each investor their own proposal.
 */
export function RebalancingTab({ data, reload, goTo, params }: AllocateCtx) {
  const [filter, setFilter] = useState<EventStatus | 'all'>('all')
  const [wizard, setWizard] = useState<{ prefill: EventPrefill | null } | null>(null)
  const openId = params.get('event')
  const open = data.events.find((e) => e.id === openId) ?? null
  const shown = data.events.filter((e) => filter === 'all' || e.status === filter)
  const count = (s: EventStatus | 'all') => (s === 'all' ? data.events.length : data.events.filter((e) => e.status === s).length)

  const openEvent = (id: string) => goTo('rebalancing', { event: id })
  const closeEvent = () => goTo('rebalancing')
  const startWizard = (prefill: EventPrefill | null) => {
    if (openId) closeEvent()
    setWizard({ prefill })
  }

  return (
    <div className="space-y-4">
      <ActionQueue data={data} />

      <Section
        title="Rebalance events"
        description="One event per policy change; the engine works out each investor’s proposal"
        action={
          <Button size="sm" onClick={() => startWizard(null)}>
            <Plus /> New rebalance event
          </Button>
        }
      >
        <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
          {FILTERS.map((s) => (
            <button key={s} onClick={() => setFilter(s)} aria-pressed={filter === s} className={cn('rounded-full border px-2.5 py-1 text-xs', filter === s ? 'border-primary bg-brand-50 font-medium' : 'text-muted-foreground hover:bg-muted')}>
              {s === 'all' ? 'All' : EVENT_STATUS_LABEL[s]} <span className="tabular-nums">{count(s)}</span>
            </button>
          ))}
        </div>
        {!shown.length ? (
          <Empty>{filter === 'all' ? 'No rebalance events yet. Start one when research or the IC changes a view.' : `No events are ${EVENT_STATUS_LABEL[filter as EventStatus].toLowerCase()}.`}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead>Models</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Dates</TableHead>
                  <TableHead className="w-40">Adoption</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((e) => (
                  <TableRow key={e.id} className="cursor-pointer" onClick={() => openEvent(e.id)}>
                    <TableCell className="min-w-56 max-w-80 whitespace-normal">
                      <button
                        className="text-left font-medium hover:underline"
                        onClick={(ev) => {
                          ev.stopPropagation()
                          openEvent(e.id)
                        }}
                      >
                        {e.title}
                      </button>
                      <p className="text-xs text-muted-foreground">
                        <span className="tabular-nums">{e.ref}</span> · {EVENT_TYPE_LABEL[e.type]} · {e.source === 'system' ? 'System' : 'Manager'}
                      </p>
                    </TableCell>
                    <TableCell className="max-w-48 whitespace-normal text-xs">{modelNames(e.modelIds, data.models).join(', ')}</TableCell>
                    <TableCell>
                      <PriorityBadge p={e.priority} />
                    </TableCell>
                    <TableCell>
                      <EventStatusBadge status={e.status} />
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      <p>Created {formatDate(e.createdAt)}</p>
                      <p className="text-muted-foreground">{e.closedAt ? `Closed ${formatDate(e.closedAt)}` : e.publishedAt ? `Live since ${formatDate(e.publishedAt)}` : `Review by ${formatDate(e.reviewBy)}`}</p>
                    </TableCell>
                    <TableCell>
                      <Adoption e={e} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Section>

      <div className="grid gap-4">
        <DriftMonitor models={data.models} onCreate={startWizard} />
        <FundWatchlist data={data} onCreate={startWizard} reload={reload} />
      </div>

      <EventDetailSheet event={open} models={data.models} universe={data.universe} onClose={closeEvent} onChanged={reload} onRevise={startWizard} />
      <EventWizard
        open={!!wizard}
        prefill={wizard?.prefill ?? null}
        models={data.models}
        universe={data.universe}
        onClose={() => setWizard(null)}
        onSaved={(id) => {
          setWizard(null)
          reload()
          openEvent(id)
        }}
      />
    </div>
  )
}

/** Accepted ÷ proposed, with a thin funnel bar: completed, executing, other accepted, declined */
function Adoption({ e }: { e: RebalanceEvent }) {
  const a = adoptionOf(e)
  if (a === null || !e.funnel) return <span className="text-xs text-muted-foreground">–</span>
  const f = e.funnel
  const pct = (n: number) => `${(n / f.proposed) * 100}%`
  return (
    <div className="min-w-28">
      <p className="text-sm font-semibold tabular-nums">{a.toFixed(0)}%</p>
      <span className="mt-1 flex h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-label={`${f.completed} completed, ${f.executing} executing, ${f.declined} declined, ${f.pending} pending of ${f.proposed} proposed`}>
        <span style={{ width: pct(f.completed), background: 'var(--color-positive-700)' }} />
        <span style={{ width: pct(f.executing), background: 'var(--chart-2)' }} />
        <span style={{ width: pct(Math.max(0, f.accepted - f.completed - f.executing)), background: 'var(--chart-1)' }} />
        <span style={{ width: pct(f.declined), background: 'var(--color-negative-700)' }} />
      </span>
    </div>
  )
}
