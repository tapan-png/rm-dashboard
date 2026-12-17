import { useMemo, useState } from 'react'
import { Inbox, Search } from 'lucide-react'
import { IC_KIND_LABEL, waitingDays, type IcKind, type IcPriority, type IcRequest } from '@/api/ic'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { formatCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { KindPill, PriorityPill } from './bits'
import { waitingLabel } from './icFormat'

type KindFilter = IcKind | 'all'
type SortKey = 'oldest' | 'newest' | 'ticket' | 'priority'

const SORT_LABEL: Record<SortKey, string> = { oldest: 'Waiting longest', newest: 'Newest first', ticket: 'Largest ticket', priority: 'Priority' }
const KINDS: IcKind[] = ['proposal', 'model', 'tilt', 'event', 'us-rebalance']
const PRIORITY_RANK: Record<IcPriority, number> = { high: 0, medium: 1, low: 2 }
const money = (r: IcRequest) => r.ticket ?? r.impactAum ?? 0

export function PendingQueue({ pending, asOf, onOpen }: { pending: IcRequest[]; asOf: string; onOpen: (r: IcRequest) => void }) {
  const [kind, setKind] = useState<KindFilter>('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<SortKey>('oldest')
  const now = useMemo(() => new Date(asOf), [asOf])

  const counts = useMemo(() => Object.fromEntries(KINDS.map((k) => [k, pending.filter((r) => r.kind === k).length])) as Record<IcKind, number>, [pending])
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    const list = pending.filter((r) => (kind === 'all' || r.kind === kind) && (!term || [r.title, r.ref, r.subtitle, r.raisedBy, ...r.reasons].join(' ').toLowerCase().includes(term)))
    return [...list].sort((a, b) => {
      if (sort === 'newest') return b.submittedAt.localeCompare(a.submittedAt)
      if (sort === 'ticket') return money(b) - money(a)
      if (sort === 'priority') return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.submittedAt.localeCompare(b.submittedAt)
      return a.submittedAt.localeCompare(b.submittedAt)
    })
  }, [pending, kind, q, sort])

  if (pending.length === 0)
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border py-14 text-center">
        <Inbox className="size-6 text-muted-foreground" aria-hidden />
        <p className="text-sm font-medium">Nothing waiting for the IC</p>
        <p className="text-sm text-muted-foreground">Tailored proposals, model changes, tilts and rebalance events show up here when they’re sent for approval.</p>
      </div>
    )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup type="single" variant="outline" spacing={0} value={kind} onValueChange={(v) => v && setKind(v as KindFilter)} className="flex-wrap" aria-label="Request type">
          <ToggleGroupItem value="all" className="px-3 text-xs data-[state=on]:bg-brand-50 data-[state=on]:text-brand-800">
            All <span className="tabular-nums">{pending.length}</span>
          </ToggleGroupItem>
          {KINDS.map((k) => (
            <ToggleGroupItem key={k} value={k} disabled={!counts[k]} className="px-3 text-xs data-[state=on]:bg-brand-50 data-[state=on]:text-brand-800">
              {IC_KIND_LABEL[k]}s <span className="tabular-nums">{counts[k]}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search client, RM, ref or reason" className="pl-8" aria-label="Search requests" />
        </div>
        <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
          <SelectTrigger className="w-full sm:w-44" aria-label="Sort">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => (
              <SelectItem key={k} value={k}>
                {SORT_LABEL[k]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-lg border py-10 text-center text-sm">
          <p>No requests match.</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => {
              setQ('')
              setKind('all')
            }}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Request</TableHead>
                <TableHead className="hidden md:table-cell">From</TableHead>
                <TableHead className="hidden lg:table-cell">Why the IC</TableHead>
                <TableHead className="text-right">Ticket / money</TableHead>
                <TableHead className="text-right">Waiting</TableHead>
                <TableHead className="pr-4">Priority</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                const days = waitingDays(r.submittedAt, now)
                return (
                  <TableRow
                    key={r.key}
                    tabIndex={0}
                    className="cursor-pointer align-top"
                    onClick={() => onOpen(r)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onOpen(r)
                      }
                    }}
                    aria-label={`${r.ref} ${r.title}`}
                  >
                    <TableCell className="max-w-80 pl-4 whitespace-normal">
                      <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <KindPill kind={r.kind} />
                        <span className="tabular-nums">{r.ref}</span>
                      </span>
                      <span className="mt-1 block font-medium">{r.title}</span>
                      <span className="block text-xs text-muted-foreground">{r.subtitle}</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground md:hidden">From {r.raisedBy}</span>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{r.raisedBy}</TableCell>
                    <TableCell className="hidden max-w-96 whitespace-normal lg:table-cell">
                      <span className="line-clamp-2 text-xs">{r.reasons.join('; ')}</span>
                      {r.reasons.length > 2 && <span className="text-xs text-muted-foreground">{r.reasons.length} reasons</span>}
                    </TableCell>
                    <TableCell className="text-right">
                      {r.ticket !== undefined ? (
                        <span className="font-semibold tabular-nums">{formatCompactINR(r.ticket)}</span>
                      ) : r.impactAum !== undefined ? (
                        <>
                          <span className="font-semibold tabular-nums">{formatCompactINR(r.impactAum)}</span>
                          <span className="block text-xs text-muted-foreground">touched</span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">–</span>
                      )}
                    </TableCell>
                    <TableCell className={cn('text-right tabular-nums', days >= 5 && 'font-medium text-destructive')}>{waitingLabel(days)}</TableCell>
                    <TableCell className="pr-4 whitespace-normal">
                      <PriorityPill p={r.priority} />
                      <span className="mt-0.5 block max-w-40 text-xs text-muted-foreground">{r.priorityWhy.slice(0, 2).join(' · ')}</span>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
