import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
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
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Layers, Plus, Search, X } from 'lucide-react'
import { clientById, getBatches, getOrders, productById } from '@/api/orders'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatCompactINR, formatINR } from '@/lib/format'
import { useNow } from '@/hooks/useNow'
import { cn } from '@/lib/utils'
import { PRODUCT_TYPE_LABEL, type ProductType } from '@/types/product'
import { ORDER_STATUS_LABEL, ORDER_TYPE_LABEL, type BulkBatch, type Order, type OrderStatus, type OrderType } from '@/types/order'
import { OrderProduct, OrderStatusBadge } from './OrderBits'
import { OPEN_STATUSES } from './orderMeta'
import { OrderSheet } from './OrderSheet'

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
})

/** A row with the names resolved, so sorting and search work on what the RM sees. */
interface Row extends Order {
  clientName: string
  productName: string
  productType: ProductType
  batchTitle?: string
}

const helper = createColumnHelper<typeof features, Row>()
const columns = helper.columns([
  helper.accessor('createdAt', {
    header: 'Placed',
    sortFn: 'alphanumeric',
    cell: (c) => (
      <span className="flex flex-col whitespace-nowrap tabular-nums">
        <span>{format(parseISO(c.getValue()), 'd MMM yyyy')}</span>
        <span className="text-xs text-muted-foreground">{format(parseISO(c.getValue()), 'h:mm a')}</span>
      </span>
    ),
  }),
  helper.accessor('clientName', {
    header: 'Client',
    sortFn: 'alphanumeric',
    cell: (c) => (
      <span className="flex flex-col">
        <span className="font-medium">{c.getValue()}</span>
        <span className="font-mono text-xs text-muted-foreground">{c.row.original.ref}</span>
      </span>
    ),
  }),
  helper.accessor('productName', {
    header: 'Product',
    sortFn: 'alphanumeric',
    cell: (c) => (
      <span className="block max-w-72">
        <OrderProduct order={c.row.original} compact />
      </span>
    ),
  }),
  helper.accessor('type', {
    header: 'Type',
    sortFn: 'alphanumeric',
    cell: (c) => (
      <span className="flex flex-col whitespace-nowrap">
        {ORDER_TYPE_LABEL[c.getValue()]}
        {c.row.original.batchTitle && (
          <span className="flex items-center gap-1 text-xs text-brand-800">
            <Layers className="size-3" />
            Bulk
          </span>
        )}
      </span>
    ),
  }),
  helper.accessor('amount', {
    header: 'Amount',
    sortFn: 'basic',
    cell: (c) => (
      <span className="block text-right font-semibold whitespace-nowrap tabular-nums">
        {formatINR(c.getValue())}
        {['sip', 'stp', 'swp'].includes(c.row.original.type) && <span className="font-normal text-muted-foreground">/mo</span>}
      </span>
    ),
  }),
  helper.accessor('status', {
    header: 'Status',
    sortFn: 'alphanumeric',
    cell: (c) => {
      const o = c.row.original
      const left = differenceInCalendarDays(parseISO(o.expiresAt), new Date())
      return (
        <span className="flex flex-col items-start gap-0.5">
          <OrderStatusBadge order={o} />
          {o.status === 'awaiting' && (
            <span className="text-xs whitespace-nowrap text-muted-foreground">{left <= 0 ? 'Expires today' : `Expires in ${left}d`}</span>
          )}
        </span>
      )
    },
  }),
  helper.accessor('updatedAt', {
    header: 'Updated',
    sortFn: 'alphanumeric',
    cell: (c) => <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">{format(parseISO(c.getValue()), 'd MMM, h:mm a')}</span>,
  }),
])

const RANGES = [
  { id: '7', label: 'Last 7 days', days: 7 },
  { id: '30', label: 'Last 30 days', days: 30 },
  { id: '90', label: 'Last 90 days', days: 90 },
  { id: 'all', label: 'All time', days: Infinity },
]
const STATUSES: (OrderStatus | 'open')[] = ['open', 'awaiting', 'processing', 'completed', 'failed', 'declined', 'expired', 'cancelled']
const TYPES: OrderType[] = ['lumpsum', 'sip', 'stp', 'swp', 'switch', 'redeem', 'interest']
const PRODUCT_TYPES: ProductType[] = ['mf', 'sif', 'pms', 'private', 'cat3']

export function OrderBook() {
  const [params, setParams] = useSearchParams()
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [batches, setBatches] = useState<BulkBatch[]>([])
  const [error, setError] = useState(false)
  const [reload, setReload] = useState(0)
  const [openId, setOpenId] = useState<string | null>(null)
  const now = useNow()

  const q = params.get('q') ?? ''
  const status = params.get('status') ?? 'all'
  const type = params.get('type') ?? 'all'
  const ptype = params.get('product') ?? 'all'
  const range = params.get('range') ?? '90'
  const batchId = params.get('batch')

  const set = (k: string, v: string | null) => {
    const next = new URLSearchParams(params)
    if (v === null || v === 'all' || v === '') next.delete(k)
    else next.set(k, v)
    setParams(next, { replace: true })
  }

  useEffect(() => {
    let live = true
    Promise.all([getOrders(), getBatches()])
      .then(([o, b]) => {
        if (!live) return
        setOrders(o)
        setBatches(b)
        setError(false)
      })
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [reload])

  const rows = useMemo<Row[]>(() => {
    if (!orders) return []
    const titles = new Map(batches.map((b) => [b.id, b.title]))
    return orders.map((o) => {
      const p = productById(o.productId)
      return {
        ...o,
        clientName: clientById(o.clientId)?.name ?? 'Unknown',
        productName: p?.name ?? '',
        productType: p?.type ?? 'mf',
        batchTitle: o.batchId ? titles.get(o.batchId) : undefined,
      }
    })
  }, [orders, batches])

  const filtered = useMemo(() => {
    const days = RANGES.find((r) => r.id === range)?.days ?? 90
    const needle = q.trim().toLowerCase()
    return rows.filter(
      (r) =>
        (!batchId || r.batchId === batchId) &&
        (batchId || differenceInCalendarDays(now, parseISO(r.createdAt)) < days) &&
        (status === 'all' || (status === 'open' ? OPEN_STATUSES.includes(r.status) : r.status === status)) &&
        (type === 'all' || r.type === type) &&
        (ptype === 'all' || r.productType === ptype) &&
        (!needle || [r.clientName, r.productName, r.ref].some((s) => s.toLowerCase().includes(needle))),
    )
  }, [rows, q, status, type, ptype, range, batchId, now])

  const table = useTable({
    features,
    columns,
    data: filtered,
    initialState: { sorting: [{ id: 'createdAt', desc: true }], pagination: { pageIndex: 0, pageSize: 15 } },
  })

  const batch = batches.find((b) => b.id === batchId)
  const opened = rows.find((r) => r.id === openId) ?? null

  // Headline numbers for the period shown
  const waiting = rows.filter((r) => r.status === 'awaiting')
  const done30 = rows.filter((r) => r.status === 'completed' && r.type !== 'interest' && differenceInCalendarDays(now, parseISO(r.updatedAt)) <= 30)
  const problems = rows.filter((r) => ['failed', 'expired', 'declined'].includes(r.status) && differenceInCalendarDays(now, parseISO(r.updatedAt)) <= 30)
  // SIP instalments and interest-check tickets aren't money moving today, so they stay out of totals
  const sum = (l: Row[]) => l.reduce((s, r) => s + (['sip', 'stp', 'swp', 'interest'].includes(r.type) ? 0 : r.amount), 0)

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Waiting for clients" value={String(waiting.length)} sub={`${formatCompactINR(sum(waiting))} waiting for approval`} onClick={() => set('status', 'awaiting')} loading={!orders} />
        <Kpi label="Completed" value={String(done30.length)} sub={`${formatCompactINR(sum(done30))} in the last 30 days`} onClick={() => set('status', 'completed')} loading={!orders} />
        <Kpi label="Failed, declined or expired" value={String(problems.length)} sub="In the last 30 days" onClick={() => set('status', 'failed')} loading={!orders} tone={problems.length ? 'warn' : undefined} />
        <Kpi label="Bulk orders" value={String(batches.length)} sub="See progress" to="/orders/bulk" loading={!orders} />
      </div>

      {batch && (
        <div className="flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm">
          <Layers className="size-4 text-brand-700" />
          <span className="min-w-0 flex-1 truncate">
            Showing the bulk order <b className="font-medium">{batch.title}</b> · {format(parseISO(batch.createdAt), 'd MMM yyyy')}
          </span>
          <Button size="sm" variant="ghost" onClick={() => set('batch', null)}>
            <X />
            Show all orders
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => set('q', e.target.value)} placeholder="Client, fund or reference" className="pl-8" aria-label="Search orders" />
        </div>
        <Filter label="Status" all="All statuses" value={status} onChange={(v) => set('status', v)} options={STATUSES.map((s) => [s, s === 'open' ? 'In progress' : ORDER_STATUS_LABEL[s]])} />
        <Filter label="Type" all="All types" value={type} onChange={(v) => set('type', v)} options={TYPES.map((t) => [t, ORDER_TYPE_LABEL[t]])} />
        <Filter label="Product" all="All products" value={ptype} onChange={(v) => set('product', v)} options={PRODUCT_TYPES.map((t) => [t, PRODUCT_TYPE_LABEL[t].short])} />
        {!batchId && (
          <Select value={range} onValueChange={(v) => set('range', v === '90' ? null : v)}>
            <SelectTrigger className="w-36" aria-label="Date range">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANGES.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Button asChild className="ml-auto">
          <Link to="/orders/bulk">
            <Plus />
            New bulk order
          </Link>
        </Button>
      </div>

      <div className="overflow-hidden rounded-lg border bg-card">
        {error ? (
          <div className="flex flex-col items-center gap-3 p-10 text-sm text-muted-foreground">
            Couldn’t load your orders.
            <Button variant="outline" onClick={() => setReload((n) => n + 1)}>
              Try again
            </Button>
          </div>
        ) : !orders ? (
          <div className="space-y-2 p-4" aria-busy="true">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-3 p-10 text-center text-sm text-muted-foreground">
            No orders match these filters.
            <Button variant="outline" onClick={() => setParams({}, { replace: true })}>
              Clear filters
            </Button>
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((g) => (
                  <TableRow key={g.id} className="hover:bg-transparent">
                    {g.headers.map((h) => {
                      const sorted = h.column.getIsSorted()
                      return (
                        <TableHead key={h.id} className={cn(h.column.id === 'amount' && 'text-right')}>
                          <button
                            type="button"
                            onClick={h.column.getToggleSortingHandler()}
                            className={cn('inline-flex items-center gap-1 text-xs font-medium hover:text-foreground', h.column.id === 'amount' && 'flex-row-reverse')}
                          >
                            <table.FlexRender header={h} />
                            {sorted === 'asc' ? <ArrowUp className="size-3" /> : sorted === 'desc' ? <ArrowDown className="size-3" /> : null}
                          </button>
                        </TableHead>
                      )
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    className="cursor-pointer"
                    tabIndex={0}
                    onClick={() => setOpenId(row.original.id)}
                    onKeyDown={(e) => e.key === 'Enter' && setOpenId(row.original.id)}
                  >
                    {row.getAllCells().map((cell) => (
                      <TableCell key={cell.id} className="align-top text-sm">
                        <table.FlexRender cell={cell} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex items-center justify-between border-t px-4 py-2 text-xs text-muted-foreground">
              <span>
                {filtered.length} {filtered.length === 1 ? 'order' : 'orders'} · {formatCompactINR(sum(filtered))} in lump sums, switches and redemptions
              </span>
              <span className="flex items-center gap-2">
                Page {table.state.pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}
                <Button size="icon-sm" variant="ghost" aria-label="Previous page" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>
                  <ChevronLeft />
                </Button>
                <Button size="icon-sm" variant="ghost" aria-label="Next page" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>
                  <ChevronRight />
                </Button>
              </span>
            </div>
          </>
        )}
      </div>

      <OrderSheet
        order={opened}
        batch={opened?.batchId ? batches.find((b) => b.id === opened.batchId) : undefined}
        onClose={() => setOpenId(null)}
        onChanged={() => setReload((n) => n + 1)}
      />
    </div>
  )
}

function Filter({ label, all, value, onChange, options }: { label: string; all: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-40" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{all}</SelectItem>
        {options.map(([v, l]) => (
          <SelectItem key={v} value={v}>
            {l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function Kpi({
  label,
  value,
  sub,
  onClick,
  to,
  loading,
  tone,
}: {
  label: string
  value: string
  sub: string
  onClick?: () => void
  to?: string
  loading: boolean
  tone?: 'warn'
}) {
  const body = (
    <>
      <span className="text-xs text-muted-foreground">{label}</span>
      {loading ? <Skeleton className="h-7 w-12" /> : <span className={cn('text-2xl font-semibold tabular-nums', tone === 'warn' && 'text-destructive')}>{value}</span>}
      <span className="text-xs text-muted-foreground">{sub}</span>
    </>
  )
  const cls = 'flex flex-col items-start gap-1 rounded-lg border bg-card p-4 text-left transition-colors hover:bg-muted/50'
  return to ? (
    <Link to={to} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  )
}

