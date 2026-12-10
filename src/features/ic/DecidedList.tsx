import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { History } from 'lucide-react'
import { formatTurnaround, turnaroundHours, type IcDecisionRecord } from '@/api/ic'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { formatDate } from '@/lib/format'
import { DecisionPill, KindPill } from './bits'

type Filter = 'all' | 'approved' | 'returned'

export function DecidedList({ decided }: { decided: IcDecisionRecord[] }) {
  const [filter, setFilter] = useState<Filter>('all')
  const rows = useMemo(() => decided.filter((d) => filter === 'all' || (filter === 'approved' ? d.approve : !d.approve)), [decided, filter])
  const approved = decided.filter((d) => d.approve).length

  if (decided.length === 0)
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border py-14 text-center">
        <History className="size-6 text-muted-foreground" aria-hidden />
        <p className="text-sm font-medium">No decisions yet</p>
        <p className="text-sm text-muted-foreground">Requests you approve or send back are listed here with how long they took.</p>
      </div>
    )

  return (
    <div className="space-y-3">
      <ToggleGroup type="single" variant="outline" spacing={0} value={filter} onValueChange={(v) => v && setFilter(v as Filter)} aria-label="Decision">
        <ToggleGroupItem value="all" className="px-3 text-xs data-[state=on]:bg-brand-50 data-[state=on]:text-brand-800">
          All <span className="tabular-nums">{decided.length}</span>
        </ToggleGroupItem>
        <ToggleGroupItem value="approved" className="px-3 text-xs data-[state=on]:bg-brand-50 data-[state=on]:text-brand-800">
          Approved <span className="tabular-nums">{approved}</span>
        </ToggleGroupItem>
        <ToggleGroupItem value="returned" className="px-3 text-xs data-[state=on]:bg-brand-50 data-[state=on]:text-brand-800">
          Sent back <span className="tabular-nums">{decided.length - approved}</span>
        </ToggleGroupItem>
      </ToggleGroup>

      {rows.length === 0 ? (
        <p className="rounded-lg border py-10 text-center text-sm text-muted-foreground">Nothing here yet.</p>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Request</TableHead>
                <TableHead>Decision</TableHead>
                <TableHead className="hidden lg:table-cell">Note</TableHead>
                <TableHead className="hidden md:table-cell">Decided</TableHead>
                <TableHead className="pr-4 text-right">Turnaround</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((d) => (
                <TableRow key={d.id} className="align-top">
                  <TableCell className="max-w-80 pl-4 whitespace-normal">
                    <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <KindPill kind={d.kind} />
                      <span className="tabular-nums">{d.ref}</span>
                    </span>
                    {d.link ? (
                      <Link to={d.link} className="mt-1 block font-medium hover:underline">
                        {d.title}
                      </Link>
                    ) : (
                      <span className="mt-1 block font-medium">{d.title}</span>
                    )}
                    <span className="block text-xs text-muted-foreground">{d.subtitle}</span>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <DecisionPill approve={d.approve} />
                    <span className="mt-0.5 block text-xs text-muted-foreground">by {d.by}</span>
                    <span className="mt-0.5 block text-xs lg:hidden">{d.note}</span>
                  </TableCell>
                  <TableCell className="hidden max-w-96 text-xs whitespace-normal lg:table-cell">{d.note || <span className="text-muted-foreground">No note</span>}</TableCell>
                  <TableCell className="hidden tabular-nums md:table-cell">{d.at ? formatDate(d.at) : '–'}</TableCell>
                  <TableCell className="pr-4 text-right tabular-nums">{formatTurnaround(turnaroundHours(d))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
