import { Link } from 'react-router-dom'
import { ArrowRight, Check, Circle, MessageSquareQuote, X } from 'lucide-react'
import { customerById } from '@/api/customerStore'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatDate, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import { US_CHANGE_LABEL, type UsExecution, type UsRebalanceEvent, type UsTrade } from '@/types/usStrategies'
import { actionOf, ActionPill, formatUSD, TypePill } from './bits'

/** Suggested → Approved by IC → Executing → Done, or stopped at Rejected */
export function StatusSteps({ e }: { e: UsRebalanceEvent }) {
  const order = ['suggested', 'approved', 'executing', 'done'] as const
  const at = e.status === 'rejected' ? 0 : order.indexOf(e.status)
  const labels = ['Suggested', e.status === 'rejected' ? 'Rejected by IC' : 'Approved by IC', 'Executing', 'Done']
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs" aria-label="Progress">
      {labels.map((label, i) => {
        const rejected = e.status === 'rejected' && i === 1
        const done = !rejected && (i < at || (i === at && e.status === 'done'))
        const current = !rejected && i === at && e.status !== 'done'
        const skipped = e.status === 'rejected' && i > 1
        return (
          <li key={label} className="flex items-center gap-2">
            {i > 0 && <span className={cn('h-px w-4', skipped ? 'bg-border' : 'bg-muted-foreground')} aria-hidden />}
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5',
                done && 'border-positive-700 text-positive-900',
                current && 'border-primary bg-brand-50 font-medium text-brand-800',
                rejected && 'border-negative-700 bg-negative-100 text-negative-800',
                skipped && 'text-muted-foreground',
              )}
              aria-current={current ? 'step' : undefined}
            >
              {done ? <Check className="size-3" /> : rejected ? <X className="size-3" /> : <Circle className="size-2.5" />}
              {label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** What changes: each security, before → after, and why */
export function ChangesTable({ e }: { e: UsRebalanceEvent }) {
  return (
    <div className="overflow-x-auto">
      <Table className="text-sm">
        <TableHeader>
          <TableRow>
            <TableHead>Security</TableHead>
            <TableHead>Change</TableHead>
            <TableHead className="text-right">Weight</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {e.changes.map((c) => {
            const a = actionOf(c)
            return (
              <TableRow key={c.ticker} className="align-top">
                <TableCell className="max-w-72 whitespace-normal">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-medium">{c.ticker}</span>
                    <span>{c.name}</span>
                    <TypePill type={c.type} />
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">{c.reason}</span>
                </TableCell>
                <TableCell>
                  <ActionPill action={a} />
                  <span className="sr-only">{US_CHANGE_LABEL[a]}</span>
                </TableCell>
                <TableCell className="text-right whitespace-nowrap">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <span className={cn(c.from === 0 && 'text-muted-foreground')}>{formatPct(c.from)}</span>
                    <ArrowRight className="size-3 text-muted-foreground" aria-label="to" />
                    <span className={cn('font-semibold', c.to > c.from ? 'text-positive-800' : 'text-negative-800')}>{formatPct(c.to)}</span>
                  </span>
                  <span className={cn('block text-xs tabular-nums', c.to > c.from ? 'text-positive-800' : 'text-negative-800')}>
                    {c.to > c.from ? '+' : '−'}
                    {Math.abs(c.to - c.from)} pts
                  </span>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

const tradesText = (ts: UsTrade[]) => (ts.length ? ts.map((t) => `${t.units.toFixed(2)} ${t.ticker}`).join(', ') : '–')
const sum = (ts: UsTrade[]) => ts.reduce((s, t) => s + t.usd, 0)

/** Each invested client's trades for an approved rebalance */
export function ExecutionLog({ executions }: { executions: UsExecution[] }) {
  if (!executions.length) return <p className="rounded-lg bg-muted/50 px-3 py-4 text-center text-sm text-muted-foreground">No client held this basket when it was approved.</p>
  const done = executions.filter((x) => x.status === 'done').length
  return (
    <>
      <p className="mb-2 text-xs text-muted-foreground tabular-nums">
        {done} of {executions.length} clients done · sold {formatUSD(executions.reduce((s, x) => s + sum(x.sold), 0))}, bought {formatUSD(executions.reduce((s, x) => s + sum(x.bought), 0))}
      </p>
      <div className="overflow-x-auto">
        <Table className="text-sm">
          <TableHeader>
            <TableRow>
              <TableHead>Client</TableHead>
              <TableHead>Units sold</TableHead>
              <TableHead>Units bought</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {executions.map((x) => (
              <TableRow key={x.clientId} className="align-top">
                <TableCell>
                  <Link to={`/customers/clients/${x.clientId}`} className="font-medium hover:underline">
                    {customerById(x.clientId)?.name ?? x.clientId}
                  </Link>
                </TableCell>
                <TableCell className="max-w-48 whitespace-normal text-xs tabular-nums">
                  {tradesText(x.sold)}
                  {x.sold.length > 0 && <span className="block text-muted-foreground">{formatUSD(sum(x.sold))}</span>}
                </TableCell>
                <TableCell className="max-w-48 whitespace-normal text-xs tabular-nums">
                  {tradesText(x.bought)}
                  {x.bought.length > 0 && <span className="block text-muted-foreground">{formatUSD(sum(x.bought))}</span>}
                </TableCell>
                <TableCell className="text-xs whitespace-nowrap">
                  {x.status === 'done' ? (
                    <span className="inline-flex items-center gap-1 text-positive-900">
                      <Check className="size-3.5" />
                      Done{x.at ? `, ${formatDate(x.at)}` : ''}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Pending</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  )
}

/** For RMs: what to say to invested clients */
export function TalkingPoints({ points }: { points: string[] }) {
  return (
    <div className="rounded-lg bg-brand-50 p-3">
      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-brand-800">
        <MessageSquareQuote className="size-3.5" aria-hidden />
        What to tell clients
      </p>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </div>
  )
}

/** Weight moved: half the sum of absolute changes */
export const turnoverOf = (e: UsRebalanceEvent) => e.changes.reduce((s, c) => s + Math.abs(c.to - c.from), 0) / 2
