import { useMemo, useState, type ReactNode } from 'react'
import { format, parseISO, subWeeks } from 'date-fns'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { CLIENT_TALKING_POINTS, CPI_TREND, GSEC_TREND, INDICES, indexTrend, MACRO, MARKET_VIEW_ASOF, WHATS_HAPPENING, type IndexQuote } from '@/mocks/houseView'
import { Block, SignedPct } from './bits'
import { signedText } from './stance'

const dec2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const dec0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const ASOF = parseISO('2026-12-09')
const crore = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}₹${dec0.format(Math.abs(n))} Cr`

export function MarketView() {
  const [indexId, setIndexId] = useState('nifty')
  const index = INDICES.find((i) => i.id === indexId) ?? INDICES[0]

  return (
    <div className="space-y-6">
      <p className="text-xs text-muted-foreground">{MARKET_VIEW_ASOF}. Levels are made up for the demo, not live prices.</p>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Block id="mkt-trend" title={`${index.name}: last 12 months`} description="Weekly closes. Pick an index in the table to chart it.">
          <IndexChart q={index} />
        </Block>
        <Block id="mkt-indices" title="Indices" description="Change over 1 day, 1 month and 1 year">
          <IndexTable selected={indexId} onSelect={setIndexId} />
        </Block>
      </div>

      <MacroStrip />

      <div className="grid gap-6 lg:grid-cols-2">
        <Block id="mkt-rates" title="Rates and inflation" description="10-year G-sec yield and CPI inflation, month-end">
          <RatesChart />
          <p className="mt-3 text-sm">
            Repo rate <span className="font-semibold tabular-nums">{MACRO.repo.rate.toFixed(2)}%</span>
            <span className="text-muted-foreground"> · last changed {formatDate(MACRO.repo.lastChangeOn)} ({signedText(MACRO.repo.lastChange * 100, 0, ' bps')})</span>
          </p>
          <p className="text-sm">
            Next RBI policy <span className="font-semibold">{formatDate(MACRO.repo.nextPolicy)}</span>
            <span className="text-muted-foreground"> · {MACRO.repo.expectation}</span>
          </p>
        </Block>
        <Block id="mkt-flows" title="Who’s buying" description="Net buying by foreign (FII) and domestic (DII) institutions, ₹ Cr">
          <FlowsChart />
          <Breadth />
        </Block>
      </div>

      <Block id="mkt-valuation" title="Valuations" description="Price to earnings now against the 10-year average">
        <Valuations />
      </Block>

      <div className="grid gap-6 lg:grid-cols-2">
        <Block id="mkt-happening" title="What’s happening">
          <ul className="space-y-3">
            {WHATS_HAPPENING.map((h) => (
              <li key={h.date + h.text} className="grid grid-cols-[56px_minmax(0,1fr)] gap-3 text-sm">
                <span className="text-xs font-medium text-muted-foreground tabular-nums">{format(parseISO(h.date), 'd MMM')}</span>
                <span>{h.text}</span>
              </li>
            ))}
          </ul>
        </Block>
        <Block id="mkt-clients" title="What it means for clients" description="Talking points for this week’s calls">
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            {CLIENT_TALKING_POINTS.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
        </Block>
      </div>
    </div>
  )
}

/* ---------- Index trend ---------- */

const trendConfig = { level: { label: 'Close', color: 'var(--chart-1)' } } satisfies ChartConfig

function IndexChart({ q }: { q: IndexQuote }) {
  const data = useMemo(() => {
    const pts = indexTrend(q)
    return pts.map((level, i) => ({ level, date: format(subWeeks(ASOF, pts.length - 1 - i), 'd MMM yy') }))
  }, [q])
  const up = q.y1 >= 0
  return (
    <>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="text-2xl font-semibold tabular-nums">{dec2.format(q.level)}</span>
        <span className="text-sm">
          <SignedPct value={q.d1} digits={2} /> <span className="text-muted-foreground">today</span>
        </span>
        <span className="text-sm">
          <SignedPct value={q.y1} /> <span className="text-muted-foreground">over 1 year</span>
        </span>
      </div>
      <ChartContainer config={trendConfig} className="aspect-auto h-64 w-full">
        <AreaChart data={data} margin={{ top: 4, left: 0, right: 8 }}>
          <defs>
            <linearGradient id="hv-trend" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={up ? 'var(--success)' : 'var(--destructive)'} stopOpacity={0.18} />
              <stop offset="100%" stopColor={up ? 'var(--success)' : 'var(--destructive)'} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} fontSize={12} interval={12} />
          <YAxis tickLine={false} axisLine={false} width={64} fontSize={12} domain={['auto', 'auto']} tickFormatter={(v: number) => dec0.format(v)} />
          <ChartTooltip cursor={false} content={<ChartTooltipContent labelKey="date" formatter={(v) => <span className="font-medium tabular-nums">{dec2.format(Number(v))}</span>} />} />
          <Area dataKey="level" type="linear" stroke={up ? 'var(--success)' : 'var(--destructive)'} strokeWidth={2} fill="url(#hv-trend)" />
        </AreaChart>
      </ChartContainer>
    </>
  )
}

function IndexTable({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const head = 'px-2 py-1.5 text-right text-xs font-medium text-muted-foreground'
  const row = (q: IndexQuote) => (
    <tr
      key={q.id}
      onClick={() => onSelect(q.id)}
      className={cn('cursor-pointer border-t hover:bg-muted/50', q.id === selected && 'bg-accent/60')}
      aria-selected={q.id === selected}
    >
      <td className="py-1.5 pr-2 text-sm">
        <button type="button" className="text-left font-medium" onClick={() => onSelect(q.id)}>
          {q.name}
        </button>
      </td>
      <td className="px-2 py-1.5 text-right text-sm tabular-nums">{dec2.format(q.level)}</td>
      <td className="px-2 py-1.5 text-right text-sm">
        <SignedPct value={q.d1} digits={2} />
      </td>
      <td className="px-2 py-1.5 text-right text-sm">
        <SignedPct value={q.m1} />
      </td>
      <td className="py-1.5 pl-2 text-right text-sm">
        <SignedPct value={q.y1} />
      </td>
    </tr>
  )
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px]">
        <thead>
          <tr>
            <th className="py-1.5 pr-2 text-left text-xs font-medium text-muted-foreground">Index</th>
            <th className={head}>Level</th>
            <th className={head}>1D</th>
            <th className={head}>1M</th>
            <th className={cn(head, 'pr-0')}>1Y</th>
          </tr>
        </thead>
        <tbody>
          {INDICES.filter((q) => q.group === 'broad').map(row)}
          <tr>
            <td colSpan={5} className="pt-3 pb-1 text-xs font-medium text-muted-foreground">
              Sectors
            </td>
          </tr>
          {INDICES.filter((q) => q.group === 'sector').map(row)}
        </tbody>
      </table>
    </div>
  )
}

/* ---------- Macro tiles ---------- */

function Tile({ label, value, sub, note }: { label: string; value: string; sub?: ReactNode; note?: string }) {
  return (
    <div className="min-w-0 rounded-xl border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
      {sub && <p className="text-xs">{sub}</p>}
      {note && <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>}
    </div>
  )
}

function MacroStrip() {
  const gsec = GSEC_TREND[GSEC_TREND.length - 1].value
  const gsecPrev = GSEC_TREND[GSEC_TREND.length - 2].value
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
      <Tile
        label="India VIX"
        value={MACRO.vix.level.toFixed(1)}
        sub={<span className="text-muted-foreground tabular-nums">{signedText(MACRO.vix.d1)} today</span>}
        note={`1-year average ${MACRO.vix.avg1y}`}
      />
      <Tile label="10Y G-sec yield" value={`${gsec.toFixed(2)}%`} sub={<span className="text-muted-foreground tabular-nums">{signedText((gsec - gsecPrev) * 100, 0, ' bps')} this month</span>} />
      <Tile label="RBI repo rate" value={`${MACRO.repo.rate.toFixed(2)}%`} note={`Next policy ${format(parseISO(MACRO.repo.nextPolicy), 'd MMM')}`} />
      <Tile label={`CPI inflation, ${MACRO.cpi.month}`} value={`${MACRO.cpi.latest.toFixed(1)}%`} note={`RBI target ${MACRO.cpi.target}%`} />
      <Tile
        label="USD/INR"
        value={`₹${MACRO.usdinr.level.toFixed(2)}`}
        sub={<span className="text-muted-foreground tabular-nums">{signedText(MACRO.usdinr.y1)} over 1 year</span>}
        note="A higher number is a weaker rupee"
      />
      <Tile
        label="Brent crude"
        value={`$${MACRO.crude.level.toFixed(1)}`}
        sub={<span className="text-muted-foreground tabular-nums">{signedText(MACRO.crude.m1)} this month</span>}
        note="US$ a barrel"
      />
      <Tile
        label="Gold"
        value={`₹${dec0.format(MACRO.gold.level)}`}
        sub={
          <>
            <SignedPct value={MACRO.gold.y1} /> <span className="text-muted-foreground">over 1 year</span>
          </>
        }
        note="Per 10 g, MCX"
      />
    </div>
  )
}

/* ---------- Rates ---------- */

const ratesConfig = {
  gsec: { label: '10Y G-sec', color: 'var(--chart-1)' },
  cpi: { label: 'CPI inflation', color: 'var(--chart-4)' },
} satisfies ChartConfig

function RatesChart() {
  const data = GSEC_TREND.map((g) => ({ label: format(parseISO(g.month + '-01'), 'MMM'), gsec: g.value, cpi: CPI_TREND.find((c) => c.month === g.month)?.value }))
  return (
    <ChartContainer config={ratesConfig} className="aspect-auto h-52 w-full">
      <LineChart data={data} margin={{ top: 8, left: 0, right: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} fontSize={12} />
        <YAxis tickLine={false} axisLine={false} width={40} fontSize={12} domain={[2, 7]} tickFormatter={(v: number) => `${v}%`} />
        <ReferenceLine y={MACRO.cpi.target} stroke="var(--muted-foreground)" strokeDasharray="4 4" label={{ value: 'RBI target', position: 'insideTopLeft', fontSize: 12, fill: 'var(--muted-foreground)' }} />
        <ChartTooltip content={<ChartTooltipContent formatter={(v, name) => <span className="flex w-full justify-between gap-4"><span className="text-muted-foreground">{ratesConfig[name as keyof typeof ratesConfig]?.label}</span><span className="font-medium tabular-nums">{Number(v).toFixed(2)}%</span></span>} />} />
        <Line dataKey="gsec" type="monotone" stroke="var(--color-gsec)" strokeWidth={2} dot={false} />
        <Line dataKey="cpi" type="monotone" stroke="var(--color-cpi)" strokeWidth={2} dot={false} connectNulls />
      </LineChart>
    </ChartContainer>
  )
}

/* ---------- Flows and breadth ---------- */

const flowsConfig = {
  fii: { label: 'FII', color: 'var(--chart-2)' },
  dii: { label: 'DII', color: 'var(--chart-1)' },
} satisfies ChartConfig

function FlowsChart() {
  return (
    <ChartContainer config={flowsConfig} className="aspect-auto h-52 w-full">
      <BarChart data={MACRO.flows} margin={{ top: 8, left: 0, right: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} fontSize={12} />
        <YAxis tickLine={false} axisLine={false} width={56} fontSize={12} tickFormatter={(v: number) => `${v < 0 ? '−' : ''}${dec0.format(Math.abs(v) / 1000)}k`} />
        <ReferenceLine y={0} stroke="var(--border)" />
        <ChartTooltip cursor={false} content={<ChartTooltipContent formatter={(v, name) => <span className="flex w-full justify-between gap-4"><span className="text-muted-foreground">{flowsConfig[name as keyof typeof flowsConfig]?.label}</span><span className="font-medium tabular-nums">{crore(Number(v))}</span></span>} />} />
        <Bar dataKey="fii" fill="var(--color-fii)" radius={2} maxBarSize={28} />
        <Bar dataKey="dii" fill="var(--color-dii)" radius={2} maxBarSize={28} />
      </BarChart>
    </ChartContainer>
  )
}

function Breadth() {
  const b = MACRO.breadth
  const total = b.advances + b.declines + b.unchanged
  const latest = MACRO.flows[MACRO.flows.length - 1]
  return (
    <div className="mt-3 space-y-2 border-t pt-3 text-sm">
      <p>
        {latest.month}: FII <span className={cn('font-semibold tabular-nums', latest.fii >= 0 ? 'text-positive-800' : 'text-negative-800')}>{crore(latest.fii)}</span>, DII{' '}
        <span className={cn('font-semibold tabular-nums', latest.dii >= 0 ? 'text-positive-800' : 'text-negative-800')}>{crore(latest.dii)}</span>
      </p>
      <div>
        <p className="mb-1 text-xs text-muted-foreground">
          Breadth on NSE, 9 Dec: {dec0.format(b.advances)} up, {dec0.format(b.declines)} down, {b.unchanged} unchanged
        </p>
        <div className="flex h-2 overflow-hidden rounded-full" role="img" aria-label={`${b.advances} advances, ${b.declines} declines`}>
          <span className="bg-positive-700" style={{ width: `${(b.advances / total) * 100}%` }} />
          <span className="bg-ink-100" style={{ width: `${(b.unchanged / total) * 100}%` }} />
          <span className="bg-negative-700" style={{ width: `${(b.declines / total) * 100}%` }} />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        {b.above200dma}% of Nifty 500 stocks are above their 200-day average · {b.newHighs} new 52-week highs, {b.newLows} new lows
      </p>
    </div>
  )
}

/* ---------- Valuations ---------- */

function Valuations() {
  const rows = INDICES.filter((q) => q.pe !== undefined && q.pe10y !== undefined)
  const max = Math.max(...rows.map((r) => Math.max(r.pe ?? 0, r.pe10y ?? 0))) * 1.1
  return (
    <ul className="space-y-3">
      {rows.map((q) => {
        const pe = q.pe ?? 0
        const avg = q.pe10y ?? 0
        const prem = ((pe - avg) / avg) * 100
        return (
          <li key={q.id} className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[160px_minmax(0,1fr)_260px]">
            <span className="text-sm font-medium">{q.name}</span>
            <div className="relative h-3 rounded-full bg-muted">
              <span className="absolute inset-y-0 left-0 rounded-full bg-brand-300" style={{ width: `${(pe / max) * 100}%` }} />
              <span className="absolute -inset-y-1 w-0.5 bg-foreground" style={{ left: `${(avg / max) * 100}%` }} title={`10-year average ${avg}`} />
            </div>
            <span className="text-sm tabular-nums">
              <span className="font-semibold">{pe.toFixed(1)}x</span>
              <span className="text-muted-foreground"> vs {avg.toFixed(1)}x avg · </span>
              <span className={cn(prem > 8 ? 'text-negative-800' : prem < -5 ? 'text-positive-800' : 'text-foreground')}>
                {signedText(prem, 0)} {prem >= 0 ? 'premium' : 'discount'}
              </span>
            </span>
          </li>
        )
      })}
      <li className="text-xs text-muted-foreground">The bar is today’s P/E; the line marks the 10-year average. Mid and small caps still trade well above theirs.</li>
    </ul>
  )
}
