import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Sparkline } from '@/features/home/bits'
import { formatCompactINR, formatPct, formatSignedCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { SIP_PRODUCTS, type PerfClientRow, type PerfProduct } from '@/types/productPerformance'

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
})

/** Sort keys: missing values sort below every real one */
interface Row {
  r: PerfClientRow
  id: string
  name: string
  billions: number
  external: number
  share: number
  sip: number
  potential: number
  undrawn: number
  returns: number
  returnsPct: number
  xirr: number
  trend: number
}

const helper = createColumnHelper<typeof features, Row>()
const NONE = -Infinity

const RIGHT = new Set(['billions', 'external', 'share', 'sip', 'potential', 'undrawn', 'returns', 'returnsPct', 'xirr'])

const Muted = ({ children }: { children: string }) => <span className="block text-right text-xs text-muted-foreground">{children}</span>

/** A signed %, coloured, or a dash */
function SignedPct({ value }: { value: number | null }) {
  if (value === null) return <Muted>–</Muted>
  const zero = +value.toFixed(1) === 0
  return <span className={cn('block text-right tabular-nums', !zero && (value > 0 ? 'text-positive-800' : 'text-negative-800'))}>{zero ? '0%' : `${value > 0 ? '+' : '−'}${formatPct(Math.abs(value))}`}</span>
}

/** 12-month change in the product's value, %, for sorting the trend column */
function trendChange(t: number[]) {
  const first = t.find((v) => v > 0)
  const last = t[t.length - 1]
  return first ? ((last - first) / first) * 100 : NONE
}

export function PerfClientTable({ product, rows: data }: { product: PerfProduct; rows: PerfClientRow[] }) {
  const [q, setQ] = useState('')
  const [trackedOnly, setTrackedOnly] = useState(false)
  const sips = SIP_PRODUCTS.includes(product)
  const externalLabel = product === 'mf-portfolio' ? 'MF elsewhere' : 'Elsewhere'

  const rows = useMemo<Row[]>(() => {
    const needle = q.trim().toLowerCase()
    return data
      .filter((r) => !trackedOnly || (product === 'mf' || product === 'mf-portfolio' ? r.mfTracked : r.tracked))
      .filter((r) => !needle || r.name.toLowerCase().includes(needle) || r.city.toLowerCase().includes(needle))
      .map((r) => ({
        r,
        id: r.clientId,
        name: r.name,
        billions: r.billions,
        external: r.tracked || r.mfTracked ? r.external : NONE,
        share: r.shareOfWallet ?? NONE,
        sip: r.sip,
        potential: r.sipPotential ?? NONE,
        undrawn: r.undrawn ?? 0,
        returns: r.billions > 0 ? r.returns : NONE,
        returnsPct: r.returnsPct ?? NONE,
        xirr: r.xirr ?? NONE,
        trend: trendChange(r.trend),
      }))
  }, [data, q, trackedOnly, product])

  const columns = useMemo(
    () =>
      helper.columns([
        helper.accessor('name', {
          header: 'Client',
          sortFn: 'alphanumeric',
          cell: (c) => {
            const r = c.row.original.r
            return (
              <span className="flex min-w-0 flex-col">
                <Link to={`/customers/clients/${r.clientId}`} className="truncate font-medium hover:underline">
                  {r.name}
                </Link>
                <span className="truncate text-xs text-muted-foreground">
                  {r.segment} · {r.city}
                </span>
              </span>
            )
          },
        }),
        helper.accessor('billions', {
          header: 'With Billions',
          sortFn: 'basic',
          cell: (c) => {
            const v = c.row.original.r.billions
            return v > 0 ? <span className="block text-right font-semibold tabular-nums">{formatCompactINR(v)}</span> : <Muted>None yet</Muted>
          },
        }),
        helper.accessor('external', {
          header: externalLabel,
          sortFn: 'basic',
          cell: (c) => {
            const r = c.row.original.r
            if (!r.tracked && !r.mfTracked) return <Muted>Not tracked</Muted>
            return r.external > 0 ? <span className="block text-right tabular-nums">{formatCompactINR(r.external)}</span> : <Muted>None</Muted>
          },
        }),
        helper.accessor('share', {
          header: 'Share of wallet',
          sortFn: 'basic',
          cell: (c) => {
            const r = c.row.original.r
            if (r.shareOfWallet === null || (!r.tracked && !r.mfTracked)) return <Muted>–</Muted>
            return (
              <span className="flex items-center justify-end gap-2">
                <span className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-muted xl:block" aria-hidden>
                  <span className="block h-full rounded-full bg-brand-600" style={{ width: `${r.shareOfWallet * 100}%` }} />
                </span>
                <span className="w-9 text-right tabular-nums">{formatPct(r.shareOfWallet * 100, 0)}</span>
              </span>
            )
          },
        }),
        ...(sips
          ? [
              helper.accessor('sip', {
                header: 'Monthly SIP',
                sortFn: 'basic',
                cell: (c) => {
                  const v = c.row.original.r.sip
                  return v > 0 ? <span className="block text-right tabular-nums">{formatCompactINR(v)}</span> : <Muted>None</Muted>
                },
              }),
              helper.accessor('potential', {
                header: 'SIP potential',
                sortFn: 'basic',
                cell: (c) => {
                  const v = c.row.original.r.sipPotential
                  if (v === null) return <Muted>Not tracked</Muted>
                  return v > 0 ? <span className="block text-right tabular-nums text-positive-800">+{formatCompactINR(v)}</span> : <Muted>At capacity</Muted>
                },
              }),
            ]
          : []),
        ...(product === 'aif'
          ? [
              helper.accessor('undrawn', {
                header: 'Still to call',
                sortFn: 'basic',
                cell: (c) => {
                  const v = c.row.original.r.undrawn ?? 0
                  return v > 0 ? <span className="block text-right tabular-nums">{formatCompactINR(v)}</span> : <Muted>Fully drawn</Muted>
                },
              }),
            ]
          : []),
        helper.accessor('returns', {
          header: 'Returns',
          sortFn: 'basic',
          cell: (c) => {
            const r = c.row.original.r
            if (r.billions <= 0) return <Muted>–</Muted>
            return <span className={cn('block text-right tabular-nums', r.returns > 0 ? 'text-positive-800' : r.returns < 0 ? 'text-negative-800' : undefined)}>{formatSignedCompactINR(r.returns)}</span>
          },
        }),
        helper.accessor('returnsPct', {
          header: 'Returns %',
          sortFn: 'basic',
          cell: (c) => <SignedPct value={c.row.original.r.returnsPct} />,
        }),
        helper.accessor('xirr', {
          header: 'XIRR',
          sortFn: 'basic',
          cell: (c) => <SignedPct value={c.row.original.r.xirr} />,
        }),
        helper.accessor('trend', {
          header: '12 months',
          sortFn: 'basic',
          cell: (c) => {
            const r = c.row.original.r
            const t = r.trend.filter((v, i) => v > 0 || i === r.trend.length - 1)
            if (r.billions <= 0 || t.length < 2) return <span className="text-xs text-muted-foreground">–</span>
            const up = t[t.length - 1] >= t[0]
            return <Sparkline values={t} className={up ? 'text-positive-700' : 'text-negative-700'} label={`${r.name}: value over the last 12 months`} />
          },
        }),
      ]),
    [product, sips, externalLabel],
  )

  const table = useTable({ features, columns, data: rows, initialState: { pagination: { pageIndex: 0, pageSize: 20 }, sorting: [{ id: 'billions', desc: true }] } })
  const page = table.state.pagination
  const shownTotal = rows.reduce((s, r) => s + r.r.billions, 0)
  const elsewhereOnly = rows.filter((r) => r.r.billions <= 0).length
  const trackedHint = product === 'mf' || product === 'mf-portfolio' ? 'Mutual funds tracked' : 'Tracked only'

  return (
    <section className="min-w-0 rounded-xl border bg-card">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4 pb-3">
        <div className="mr-auto min-w-0">
          <h2 className="text-base font-medium">Clients</h2>
          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
            {rows.length} {rows.length === 1 ? 'client' : 'clients'} · {formatCompactINR(shownTotal)} with Billions
            {elsewhereOnly > 0 && ` · ${elsewhereOnly} hold it only elsewhere`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Switch id="pp-tracked" checked={trackedOnly} onCheckedChange={setTrackedOnly} />
          <Label htmlFor="pp-tracked" className="text-sm font-normal">
            {trackedHint}
          </Label>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or city" className="pl-8" aria-label="Search clients" />
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="border-t px-4 py-10 text-center">
          <p className="text-sm font-medium">No clients here</p>
          <p className="mt-1 text-sm text-muted-foreground">{data.length ? 'Nobody matches this search and filter.' : 'No client holds this product yet.'}</p>
          {data.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => {
                setQ('')
                setTrackedOnly(false)
              }}
            >
              Clear filters
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto border-t">
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((hg) => (
                  <TableRow key={hg.id}>
                    {hg.headers.map((h) => {
                      const sorted = h.column.getIsSorted()
                      const right = RIGHT.has(h.column.id)
                      return (
                        <TableHead key={h.id} className={cn('text-xs', right && 'text-right', h.column.id === 'name' && 'pl-4')} aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined}>
                          <button type="button" onClick={h.column.getToggleSortingHandler()} className={cn('inline-flex items-center gap-1 whitespace-nowrap hover:text-foreground', right && 'flex-row-reverse')}>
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
                {table.getRowModel().rows.map((r) => (
                  <TableRow key={r.id}>
                    {r.getAllCells().map((cell) => (
                      <TableCell key={cell.id} className={cn('py-2.5', cell.column.id === 'name' && 'max-w-56 pl-4')}>
                        <table.FlexRender cell={cell} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex items-center justify-between border-t px-4 py-2.5 text-sm text-muted-foreground">
            <span className="tabular-nums">
              {page.pageIndex * page.pageSize + 1}–{Math.min(rows.length, (page.pageIndex + 1) * page.pageSize)} of {rows.length}
            </span>
            <div className="flex gap-1">
              <Button variant="outline" size="icon-sm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label="Previous page">
                <ChevronLeft />
              </Button>
              <Button variant="outline" size="icon-sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label="Next page">
                <ChevronRight />
              </Button>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
