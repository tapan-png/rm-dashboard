import { Fragment, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createColumnHelper, createSortedRowModel, rowSortingFeature, sortFn_alphanumeric, sortFn_basic, tableFeatures, useTable } from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { stockMetricsOf } from '@/api/research'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { RESEARCH_RISK_LABEL, type ResearchAction, type Security } from '@/types/research'
import { ActionPill, BillionsBadges, RankMove, ReturnCell, ScoreBar, Signed, Stars } from './bits'
import type { ResearchPage } from './researchPages'
import { formatCr } from './securityData'

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
})

const ACTION_ORDER: Record<ResearchAction, number> = { Buy: 5, Accumulate: 4, Hold: 3, Watch: 2, Sell: 1 }
/** Nulls sort to the bottom when sorting high to low */
const NONE = -9999

interface Row {
  s: Security
  rank: number
  name: string
  score: number
  rating: number
  action: number
  m1: number
  m6: number
  y1: number
  y3: number
  y5: number
  size: number
  cost: number
  risk: number
}

const RISK_ORDER: Record<Security['risk'], number> = { low: 1, moderate: 2, 'moderately-high': 3, high: 4, 'very-high': 5 }
const helper = createColumnHelper<typeof features, Row>()
const TOP = 20

/** Column ids aligned right */
const RIGHT = new Set(['m1', 'm6', 'y1', 'y3', 'y5', 'size', 'cost'])

/**
 * Every security in one category, ranked. The first 20 by rank are the
 * "Ranked top 20"; the rest stay listed with their performance.
 */
export function SecurityTable({ rows: securities, page, total }: { rows: Security[]; page: ResearchPage; total: number }) {
  const navigate = useNavigate()
  // Stocks and bonds have no cost: show P/E or yield in that column instead
  const costLabel = page.costLabel ?? (page.assetType === 'bonds' ? 'YTM' : 'P/E')
  const costOf = (s: Security): number | null => (page.costLabel ? (s.costPct ?? null) : page.assetType === 'bonds' ? (s.ytmPct ?? null) : (stockMetricsOf(s.id)?.pe ?? null))

  const rows = useMemo<Row[]>(
    () =>
      securities.map((s) => ({
        s,
        rank: s.rank,
        name: s.name,
        score: s.score,
        rating: s.rating,
        action: ACTION_ORDER[s.action],
        m1: s.returns.m1,
        m6: s.returns.m6,
        y1: s.returns.y1,
        y3: s.returns.y3 ?? NONE,
        y5: s.returns.y5 ?? NONE,
        size: s.sizeCr,
        cost: costOf(s) ?? NONE,
        risk: RISK_ORDER[s.risk],
      })),
    [securities], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const columns = useMemo(
    () =>
      helper.columns([
        helper.accessor('rank', {
          header: 'Rank',
          sortFn: 'basic',
          cell: (c) => {
            const s = c.row.original.s
            const top = s.rank <= TOP
            return (
              <span className="flex items-baseline gap-1.5">
                <span className={cn('w-6 text-right tabular-nums', top ? 'text-base font-semibold text-brand-800' : 'text-sm text-muted-foreground')}>{s.rank}</span>
                <RankMove rank={s.rank} prevRank={s.prevRank} />
              </span>
            )
          },
        }),
        helper.accessor('name', {
          header: 'Name',
          sortFn: 'alphanumeric',
          cell: (c) => {
            const s = c.row.original.s
            return (
              <span className="flex min-w-0 flex-col gap-0.5">
                <Link to={`/research/security/${s.id}`} onClick={(e) => e.stopPropagation()} className="truncate font-medium hover:underline">
                  {s.name}
                </Link>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <span className="truncate">{s.ticker ? `${s.ticker}${s.marketCap ? ` · ${s.marketCap}` : ''}` : s.creditRating ? `${s.creditRating} · ${s.maturityYear}` : s.house}</span>
                  <BillionsBadges s={s} compact />
                </span>
              </span>
            )
          },
        }),
        helper.accessor('score', {
          header: 'Score',
          sortFn: 'basic',
          cell: (c) => <ScoreBar score={c.getValue()} className={c.row.original.s.rank > TOP ? 'opacity-70' : undefined} />,
        }),
        helper.accessor('rating', { header: 'Rating', sortFn: 'basic', cell: (c) => <Stars rating={c.getValue()} /> }),
        helper.accessor('action', { header: 'Call', sortFn: 'basic', cell: (c) => <ActionPill action={c.row.original.s.action} /> }),
        helper.accessor('m1', { header: '1M', sortFn: 'basic', cell: (c) => <Signed value={c.row.original.s.returns.m1} className="block text-right text-sm" /> }),
        helper.accessor('m6', { header: '6M', sortFn: 'basic', cell: (c) => <Signed value={c.row.original.s.returns.m6} className="block text-right text-sm" /> }),
        helper.accessor('y1', { header: page.irr ? '1Y IRR' : '1Y', sortFn: 'basic', cell: (c) => <ReturnCell value={c.row.original.s.returns.y1} benchmark={c.row.original.s.benchmarkReturns.y1} /> }),
        helper.accessor('y3', { header: page.irr ? '3Y IRR' : '3Y', sortFn: 'basic', cell: (c) => <ReturnCell value={c.row.original.s.returns.y3} benchmark={c.row.original.s.benchmarkReturns.y3} /> }),
        helper.accessor('y5', { header: '5Y', sortFn: 'basic', cell: (c) => <ReturnCell value={c.row.original.s.returns.y5} benchmark={c.row.original.s.benchmarkReturns.y5} /> }),
        helper.accessor('size', { header: page.sizeLabel, sortFn: 'basic', cell: (c) => <span className="block text-right text-sm whitespace-nowrap tabular-nums">{formatCr(c.getValue())}</span> }),
        helper.accessor('cost', {
          header: costLabel,
          sortFn: 'basic',
          cell: (c) => {
            const v = costOf(c.row.original.s)
            return <span className="block text-right text-sm tabular-nums">{v === null ? '–' : costLabel === 'P/E' ? v.toFixed(1) : `${v.toFixed(2)}%`}</span>
          },
        }),
        helper.accessor('risk', { header: 'Risk', sortFn: 'basic', cell: (c) => <span className="text-xs whitespace-nowrap text-muted-foreground">{RESEARCH_RISK_LABEL[c.row.original.s.risk]}</span> }),
      ]),
    [page, costLabel], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const table = useTable({ features, columns, data: rows, initialState: { sorting: [{ id: 'rank', desc: false }] } })
  const sorting = table.state.sorting
  const byRank = sorting.length === 1 && sorting[0].id === 'rank' && !sorting[0].desc
  const colCount = columns.length
  const showGroups = byRank && rows.some((r) => r.rank <= TOP)
  const restCount = rows.filter((r) => r.rank > TOP).length

  return (
    <div className="max-h-[calc(100svh-13rem)] overflow-auto rounded-lg border [&>[data-slot=table-container]]:overflow-visible">
      <Table>
        <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_var(--border)]">
          {table.getHeaderGroups().map((hg) => (
            <TableRow key={hg.id}>
              {hg.headers.map((h) => {
                const sorted = h.column.getIsSorted()
                const right = RIGHT.has(h.column.id)
                return (
                  <TableHead key={h.id} className={cn('text-xs', right && 'text-right', h.column.id === 'name' && 'min-w-64')} aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}>
                    <button type="button" onClick={h.column.getToggleSortingHandler()} className={cn('inline-flex items-center gap-1 hover:text-foreground', right && 'flex-row-reverse')}>
                      <table.FlexRender header={h} />
                      {sorted === 'asc' ? <ArrowUp className="size-3" /> : sorted === 'desc' ? <ArrowDown className="size-3" /> : <ArrowUpDown className="size-3 opacity-40" />}
                    </button>
                  </TableHead>
                )
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((r, i, all) => {
            const s = r.original.s
            const prev = all[i - 1]?.original.s
            const groupHead = showGroups && i === 0 && s.rank <= TOP
            const restHead = showGroups && s.rank > TOP && (!prev || prev.rank <= TOP)
            return (
              <Fragment key={r.id}>
                {(groupHead || restHead) && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={colCount} className={cn('py-2 text-xs', groupHead ? 'bg-brand-50 text-brand-900' : 'bg-muted/50 text-muted-foreground')}>
                      {groupHead ? (
                        <>
                          <span className="font-semibold">{total > TOP ? 'Ranked top 20' : `All ${total} ranked`}</span> · by composite score, best first
                        </>
                      ) : (
                        <>
                          <span className="font-semibold">Rest of the category</span> · {restCount} more, still tracked with their performance
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                )}
                <TableRow className={cn('cursor-pointer', s.rank <= TOP && 'border-l-2 border-l-brand-600', s.rank > TOP && 'text-muted-foreground')} onClick={() => navigate(`/research/security/${s.id}`)}>
                  {r.getAllCells().map((cell) => (
                    <TableCell key={cell.id} className={cn('py-2.5', cell.column.id === 'name' && 'max-w-80')}>
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              </Fragment>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
