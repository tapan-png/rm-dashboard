import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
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
import { formatDistanceToNowStrict } from 'date-fns'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, Layers, Lock, Search, Sparkles, Table2, UsersRound, X } from 'lucide-react'
import { householdOf } from '@/api/customers'
import { KpiCard } from '@/components/shared/KpiCard'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useNow } from '@/hooks/useNow'
import { formatCompactINR, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ASSIGNED_BY_LABEL, RISK_PROFILE_LABEL, type RiskProfile, type Segment } from '@/types/client'
import { Change, CustomerAvatar, FlagChip, StageBadge } from './CustomerBits'
import { eligibility, FAMILY, FAMILY_ORDER, FLAG_LABEL, summarize, type CustomerSummary, type FlagId } from './insights'
import { useCustomers } from './useCustomers'

/** Ready-made views that answer "who should I call today?" */
type View = 'all' | 'waiting' | 'calls' | 'stuck' | 'regular' | 'new' | 'overdue' | 'not-invested' | 'not-tracking' | 'interest' | 'risk' | 'money' | 'portfolio' | 'compliance' | 'top'

const VIEWS: { id: View; label: string; test: (s: CustomerSummary) => boolean; hint: string }[] = [
  { id: 'all', label: 'Everyone', test: () => true, hint: '' },
  { id: 'new', label: 'New to you', test: (s) => s.flags.includes('new'), hint: 'Assigned in the last 30 days and not contacted yet.' },
  { id: 'calls', label: 'Booked a call', test: (s) => s.flags.includes('call-request'), hint: 'Booked a call with you in the app. Confirm it and send the invite.' },
  { id: 'waiting', label: 'Waiting on client', test: (s) => s.flags.includes('rebalance-pending') || s.flags.includes('proposal-pending'), hint: 'Sent a rebalance or a tailored proposal to their app and haven’t approved it yet. Remind them or call.' },
  { id: 'stuck', label: 'Stuck in the app', test: (s) => s.flags.includes('stuck'), hint: 'Started something in the app (a PMS, an AIF, a demat, KYC) and stopped partway.' },
  { id: 'regular', label: 'Regular funds elsewhere', test: (s) => s.flags.includes('regular-funds'), hint: 'Hold regular-plan funds through another distributor. Move them to Billions’ ARN.' },
  { id: 'interest', label: 'Showing interest', test: (s) => s.flags.includes('interest'), hint: 'Looked at products, started a SIP or opened a proposal in the last two weeks.' },
  { id: 'risk', label: 'At risk', test: (s) => s.flags.includes('redeem') || s.flags.includes('failed-sip'), hint: 'Looked at redeeming, or a SIP debit failed.' },
  { id: 'overdue', label: 'Overdue for a call', test: (s) => s.flags.includes('overdue'), hint: 'No contact for 30 days (UHNI), 45 (HNI) or 60 (Emerging).' },
  { id: 'not-invested', label: 'Not invested yet', test: (s) => s.client.stage === 'app', hint: 'On the app, nothing invested through Billions.' },
  { id: 'money', label: 'Idle cash or FD maturing', test: (s) => s.flags.includes('idle-cash') || s.flags.includes('fd-maturing'), hint: 'Money that could be put to work.' },
  { id: 'portfolio', label: 'Portfolio issues', test: (s) => s.flags.includes('concentrated') || s.flags.includes('lagging'), hint: 'Too much in one holding, or funds lagging their benchmark.' },
  { id: 'not-tracking', label: 'Not tracking assets', test: (s) => s.tracking === 'none' || s.flags.includes('consent'), hint: 'Haven’t linked AA or MF Central, or their consent has expired.' },
  { id: 'compliance', label: 'KYC to fix', test: (s) => s.flags.includes('kyc'), hint: 'KYC pending or expiring.' },
  { id: 'top', label: 'Top 10 by AUM', test: () => true, hint: 'Your largest clients with Billions.' },
]

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
})

interface Row {
  s: CustomerSummary
  id: string
  name: string
  aum: number
  netWorth: number
  change: number
  xirr: number
  cash: number
  contact: number
  products: number
}

const helper = createColumnHelper<typeof features, Row>()

const SEGMENTS: Segment[] = ['UHNI', 'HNI', 'Emerging']
const RISKS: RiskProfile[] = ['aggressive', 'moderate', 'conservative']

export function ClientsList() {
  const now = useNow()
  const navigate = useNavigate()
  const { customers, error, reload } = useCustomers()
  const [params, setParams] = useSearchParams()
  const view = (VIEWS.find((v) => v.id === params.get('view'))?.id ?? 'all') as View
  const layout = params.get('layout') === 'products' ? 'products' : 'table'
  const q = params.get('q') ?? ''
  const segment = params.get('segment') ?? 'all'
  const risk = params.get('risk') ?? 'all'
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (!value || value === 'all' || (key === 'layout' && value === 'table')) next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  const summaries = useMemo(() => (customers ?? []).filter((c) => c.stage !== 'lead').map((c) => summarize(c, now)), [customers, now])

  const rows = useMemo(() => {
    const v = VIEWS.find((x) => x.id === view)!
    const query = q.trim().toLowerCase()
    let list = summaries.filter(v.test).filter((s) => {
      const c = s.client
      if (segment !== 'all' && c.segment !== segment) return false
      if (risk !== 'all' && c.riskProfile !== risk) return false
      if (!query) return true
      const digits = query.replace(/\D/g, '')
      return c.name.toLowerCase().includes(query) || c.city.toLowerCase().includes(query) || c.email.toLowerCase().includes(query) || (digits.length >= 3 && c.mobile.includes(digits))
    })
    if (view === 'top') list = [...list].sort((a, b) => b.billions - a.billions).slice(0, 10)
    return list.map<Row>((s) => ({
      s,
      id: s.client.id,
      name: s.client.name,
      aum: s.billions,
      netWorth: s.netWorth,
      change: s.change1m ?? -999,
      xirr: s.xirr ?? -999,
      cash: s.cash.total,
      contact: s.daysSinceContact ?? 99999,
      products: s.families.size,
    }))
  }, [summaries, view, q, segment, risk])

  const counts = useMemo(() => Object.fromEntries(VIEWS.map((v) => [v.id, v.id === 'top' ? Math.min(10, summaries.length) : summaries.filter(v.test).length])), [summaries])

  const clients = summaries.filter((s) => s.client.stage === 'client')
  const appUsers = summaries.filter((s) => s.client.stage === 'app')
  const bookAum = clients.reduce((s, x) => s + x.billions, 0)
  const tracked = summaries.reduce((s, x) => s + x.external, 0)
  const newOnes = summaries.filter((s) => s.flags.includes('new'))
  const atRisk = summaries.filter((s) => s.flags.includes('redeem') || s.flags.includes('failed-sip'))

  const toggle = (id: string) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelected(next)
  }

  const exportCsv = () => {
    const pick = rows.filter((r) => selected.size === 0 || selected.has(r.id))
    const lines = [['Name', 'Stage', 'Mobile', 'Email', 'City', 'Segment', 'Risk profile', 'With Billions (₹)', 'Tracked elsewhere (₹)', 'Cash available (₹)', 'Kept in Cash Reserve (₹)', 'Last contact (days)'].join(',')]
    for (const { s } of pick) {
      const c = s.client
      lines.push([c.name, c.stage, c.mobile, c.email, c.city, c.segment, c.riskProfile, s.billions, s.external, s.cash.total, s.cash.reserved, s.daysSinceContact ?? ''].map((x) => `"${String(x).replace(/"/g, '""')}"`).join(','))
    }
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'clients.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const columns = useMemo(
    () =>
      helper.columns([
        helper.display({
          id: 'pick',
          header: () => null,
          cell: (c) => (
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={selected.has(c.row.original.id)}
              onChange={() => toggle(c.row.original.id)}
              onClick={(e) => e.stopPropagation()}
              aria-label={`Select ${c.row.original.name}`}
            />
          ),
        }),
        helper.accessor('name', {
          header: 'Customer',
          sortFn: 'alphanumeric',
          cell: (c) => {
            const { client } = c.row.original.s
            const home = householdOf(client)
            return (
              <span className="flex min-w-0 items-center gap-3">
                <CustomerAvatar name={client.name} />
                <span className="flex min-w-0 flex-col">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium">{client.name}</span>
                    {client.stage === 'app' && <StageBadge stage="app" />}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {client.segment} · {client.city}
                    {home && ` · ${home.name}`}
                  </span>
                </span>
              </span>
            )
          },
        }),
        helper.accessor('aum', {
          header: 'With Billions',
          sortFn: 'basic',
          cell: (c) => {
            const s = c.row.original.s
            return (
              <span className="flex flex-col items-end tabular-nums">
                <span className="font-semibold">{s.billions ? formatCompactINR(s.billions) : '–'}</span>
                <span className="text-xs text-muted-foreground">
                  {s.tracking === 'none' ? 'Not tracking' : `${formatPct(s.share * 100, 0)} of ${formatCompactINR(s.netWorth)}`}
                </span>
              </span>
            )
          },
        }),
        helper.accessor('change', {
          header: '1M',
          sortFn: 'basic',
          cell: (c) => <Change value={c.row.original.s.change1m} className="block text-right" />,
        }),
        helper.accessor('xirr', {
          header: 'XIRR',
          sortFn: 'basic',
          cell: (c) => <Change value={c.row.original.s.xirr} className="block text-right" />,
        }),
        helper.accessor('cash', {
          header: 'Cash available',
          sortFn: 'basic',
          cell: (c) => {
            const { cash } = c.row.original.s
            return (
              <span className="flex flex-col items-end tabular-nums">
                <span className="font-medium">{cash.total ? formatCompactINR(cash.total) : '–'}</span>
                {cash.reserved > 0 ? (
                  <span className="inline-flex items-center gap-1 text-xs whitespace-nowrap text-caution-1000" title="Kept for a Cash Reserve goal. Don’t withdraw or invest it.">
                    <Lock className="size-3" aria-hidden />
                    {formatCompactINR(cash.reserved)} reserved
                  </span>
                ) : (
                  !cash.banksLinked && <span className="text-xs whitespace-nowrap text-muted-foreground">Banks not linked</span>
                )}
              </span>
            )
          },
        }),
        helper.accessor('contact', {
          header: 'Last contact',
          sortFn: 'basic',
          cell: (c) => {
            const s = c.row.original.s
            return s.lastContact ? (
              <span className={cn('whitespace-nowrap', s.flags.includes('overdue') && 'text-destructive')}>{formatDistanceToNowStrict(s.lastContact, { addSuffix: true })}</span>
            ) : (
              <span className="text-muted-foreground">Never</span>
            )
          },
        }),
        helper.accessor('products', {
          header: 'Products',
          sortFn: 'basic',
          cell: (c) => {
            const fams = [...c.row.original.s.families.keys()]
            if (!fams.length) return <span className="text-muted-foreground">None yet</span>
            return (
              <span className="flex flex-wrap gap-1">
                {fams.slice(0, 3).map((f) => (
                  <span key={f} className="rounded bg-muted px-1.5 py-px text-xs">
                    {FAMILY[f].short}
                  </span>
                ))}
                {fams.length > 3 && <span className="text-xs text-muted-foreground">+{fams.length - 3}</span>}
              </span>
            )
          },
        }),
        helper.display({
          id: 'flags',
          header: 'To act on',
          cell: (c) => <Flags flags={c.row.original.s.flags} />,
        }),
      ]),
    [selected], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const table = useTable({ features, columns, data: rows, initialState: { pagination: { pageIndex: 0, pageSize: 20 }, sorting: [{ id: 'aum', desc: true }] } })
  const page = table.state.pagination

  const viewHint = VIEWS.find((v) => v.id === view)!.hint

  return (
    <div className="space-y-5">
      {newOnes.length > 0 && view !== 'new' && (
        <button
          type="button"
          onClick={() => set('view', 'new')}
          className="flex w-full items-center gap-3 rounded-lg border border-brand-200 bg-brand-50 px-4 py-3 text-left text-sm hover:bg-brand-100"
        >
          <UsersRound className="size-5 shrink-0 text-brand-700" />
          <span className="min-w-0 flex-1">
            <b className="font-medium">{newOnes.length} new customers were assigned to you</b> in the last 30 days and you haven’t spoken to them yet.{' '}
            <span className="text-muted-foreground">
              {[...new Set(newOnes.map((s) => ASSIGNED_BY_LABEL[s.client.assignedBy]))].join(', ')}.
            </span>
          </span>
          <span className="shrink-0 font-medium text-brand-800">See them</span>
        </button>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="With Billions" value={formatCompactINR(bookAum)} sub={`${clients.length} invested clients`} loading={!customers} />
        <KpiCard label="Tracked elsewhere" value={formatCompactINR(tracked)} sub={`Billions is ${formatPct((bookAum / (bookAum + tracked || 1)) * 100, 0)} of what your customers track`} loading={!customers} />
        <KpiCard
          label="On the app, not invested"
          value={String(appUsers.length)}
          sub={`${formatCompactINR(appUsers.reduce((s, x) => s + x.external, 0))} tracked elsewhere`}
          onClick={() => set('view', 'not-invested')}
          active={view === 'not-invested'}
          loading={!customers}
        />
        <KpiCard label="At risk" value={String(atRisk.length)} sub="Looked at redeeming or a SIP failed" onClick={() => set('view', 'risk')} active={view === 'risk'} tone={atRisk.length ? 'warn' : undefined} loading={!customers} />
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Views">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={view === v.id}
            onClick={() => set('view', v.id)}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors',
              view === v.id ? 'border-brand-700 bg-brand-700 text-primary-foreground' : 'hover:bg-muted',
            )}
          >
            {v.label}
            {customers && v.id !== 'all' && <span className={cn('tabular-nums', view === v.id ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{counts[v.id]}</span>}
          </button>
        ))}
      </div>

      {/* Search, filters and layout stay under the top bar while the list scrolls */}
      <div className="sticky top-16 z-10 -mx-6 flex flex-wrap items-center gap-2 border-b bg-background px-6 py-3 lg:-mx-8 lg:px-8">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => set('q', e.target.value)} placeholder="Name, mobile, email or city" className="pl-8" aria-label="Search customers" />
        </div>
        <Select value={segment} onValueChange={(v) => set('segment', v)}>
          <SelectTrigger className="w-36" aria-label="Segment">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All segments</SelectItem>
            {SEGMENTS.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={risk} onValueChange={(v) => set('risk', v)}>
          <SelectTrigger className="w-40" aria-label="Risk profile">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All risk profiles</SelectItem>
            {RISKS.map((r) => (
              <SelectItem key={r} value={r}>
                {RISK_PROFILE_LABEL[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="ml-auto flex rounded-md border p-0.5" role="group" aria-label="Layout">
          <Button size="sm" variant={layout === 'table' ? 'secondary' : 'ghost'} className="h-7" onClick={() => set('layout', 'table')} aria-pressed={layout === 'table'}>
            <Table2 />
            List
          </Button>
          <Button size="sm" variant={layout === 'products' ? 'secondary' : 'ghost'} className="h-7" onClick={() => set('layout', 'products')} aria-pressed={layout === 'products'}>
            <Layers />
            Products held
          </Button>
        </div>
      </div>

      {viewHint && <p className="-mt-2 text-xs text-muted-foreground">{viewHint}</p>}

      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/50 px-3 py-2 text-sm">
          <span className="font-medium">{selected.size} selected</span>
          <Button size="sm" asChild>
            <Link to={`/orders/bulk?clients=${[...selected].join(',')}`}>
              <Layers />
              Bulk order
            </Link>
          </Button>
          <Button size="sm" variant="outline" onClick={exportCsv}>
            <Download />
            Export
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            <X />
            Clear
          </Button>
        </div>
      )}

      {error ? (
        <div className="rounded-lg border p-8 text-center text-sm">
          <p>Couldn’t load your customers.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={reload}>
            Try again
          </Button>
        </div>
      ) : !customers ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading customers">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-lg border p-10 text-center">
          <p className="text-sm font-medium">No one here</p>
          <p className="mt-1 text-sm text-muted-foreground">Nobody matches this view and these filters.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
            Clear filters
          </Button>
        </div>
      ) : layout === 'products' ? (
        <ProductMatrix rows={rows.map((r) => r.s)} />
      ) : (
        <>
          {/* The table scrolls inside its own box so the header row stays in view under the filters */}
          <div className="max-h-[calc(100svh-14rem)] overflow-auto rounded-lg border [&>[data-slot=table-container]]:overflow-visible">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_var(--border)]">
                {table.getHeaderGroups().map((hg) => (
                  <TableRow key={hg.id}>
                    {hg.headers.map((h) => {
                      const sorted = h.column.getIsSorted()
                      const right = ['aum', 'change', 'xirr', 'cash'].includes(h.column.id)
                      return (
                        <TableHead key={h.id} className={cn('text-xs', right && 'text-right', h.column.id === 'pick' && 'w-8')}>
                          {h.column.getCanSort() ? (
                            <button type="button" onClick={h.column.getToggleSortingHandler()} className={cn('inline-flex items-center gap-1 hover:text-foreground', right && 'flex-row-reverse')}>
                              <table.FlexRender header={h} />
                              {sorted === 'asc' ? <ArrowUp className="size-3" /> : sorted === 'desc' ? <ArrowDown className="size-3" /> : <ArrowUpDown className="size-3 opacity-40" />}
                            </button>
                          ) : (
                            <table.FlexRender header={h} />
                          )}
                        </TableHead>
                      )
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.map((r) => (
                  <TableRow key={r.id} className={cn('cursor-pointer', selected.has(r.original.id) && 'bg-brand-50/60')} onClick={() => navigate(`/customers/clients/${r.original.id}`)}>
                    {r.getAllCells().map((cell) => (
                      <TableCell key={cell.id} className={cn('py-2.5', ['name', 'flags'].includes(cell.column.id) && 'max-w-64')}>
                        <table.FlexRender cell={cell} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex items-center justify-between text-sm text-muted-foreground">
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
    </div>
  )
}

function Flags({ flags }: { flags: FlagId[] }) {
  if (!flags.length) return <span className="text-xs text-muted-foreground">Nothing</span>
  return (
    <span className="flex flex-wrap gap-1">
      {flags.slice(0, 2).map((f) => (
        <FlagChip key={f} flag={f} />
      ))}
      {flags.length > 2 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="text-xs text-muted-foreground">+{flags.length - 2}</span>
          </TooltipTrigger>
          <TooltipContent>{flags.slice(2).map((f) => FLAG_LABEL[f]).join(', ')}</TooltipContent>
        </Tooltip>
      )}
    </span>
  )
}

/** Which Billions products each customer holds: amount if held, a dot if they could buy it, blank if not eligible. */
function ProductMatrix({ rows }: { rows: CustomerSummary[] }) {
  const navigate = useNavigate()
  const holders = (f: (typeof FAMILY_ORDER)[number]) => rows.filter((s) => s.families.has(f)).length
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-sm bg-brand-200" /> Holds it (value with Billions)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="size-3 text-positive-800" /> Can buy it: worth suggesting
        </span>
        <span>– Not eligible</span>
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="sticky left-0 z-10 bg-muted px-3 py-2 text-left font-medium">Customer</th>
              {FAMILY_ORDER.map((f) => (
                <th key={f} className="px-2 py-2 text-center font-medium whitespace-nowrap">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span>{FAMILY[f].short}</span>
                    </TooltipTrigger>
                    <TooltipContent>
                      {FAMILY[f].label}: {FAMILY[f].how}
                    </TooltipContent>
                  </Tooltip>
                  <span className="block font-normal tabular-nums">{holders(f)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.client.id} className="cursor-pointer border-t hover:bg-muted/40" onClick={() => navigate(`/customers/clients/${s.client.id}?tab=products`)}>
                <td className="sticky left-0 z-10 bg-card px-3 py-2">
                  <span className="block truncate font-medium">{s.client.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{s.billions ? formatCompactINR(s.billions) : 'Not invested'}</span>
                </td>
                {FAMILY_ORDER.map((f) => {
                  const v = s.families.get(f)
                  const el = eligibility(s.client, f, s.netWorth)
                  return (
                    <td key={f} className="px-1 py-1 text-center">
                      {v !== undefined ? (
                        <span className="inline-block min-w-14 rounded bg-brand-100 px-1.5 py-1 text-xs font-medium text-brand-900 tabular-nums">{formatCompactINR(v)}</span>
                      ) : el.ok ? (
                        <Sparkles className="mx-auto size-3.5 text-positive-800" aria-label="Can buy" />
                      ) : (
                        <span className="text-muted-foreground" title={el.why}>
                          –
                        </span>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
