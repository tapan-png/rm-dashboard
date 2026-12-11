import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import { Minus, TrendingDown, TrendingUp } from 'lucide-react'
import { peersOf } from '@/api/research'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatNumber, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Security } from '@/types/research'
import { ActionPill, RankMove, Signed, Stars } from './bits'
import {
  benchmarkReturn,
  chartSeries,
  fundPortfolio,
  isFundLike,
  newsFor,
  PERIODS,
  rollingReturns,
  securityFacts,
  technicalsOf,
  type FactRow,
  type PeriodKey,
} from './securityData'

export function Panel({ title, sub, action, children, className }: { title: string; sub?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-lg border bg-card p-4', className)}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-medium">{title}</h2>
          {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export function Facts({ rows, cols = 2 }: { rows: FactRow[]; cols?: 2 | 3 }) {
  return (
    <dl className={cn('grid gap-x-6', cols === 3 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2')}>
      {rows.map((r) => (
        <div key={r.label} className="flex items-baseline justify-between gap-3 border-b border-dashed py-2 text-sm last:border-b-0">
          <dt className="text-muted-foreground">{r.label}</dt>
          <dd className="text-right tabular-nums">{r.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Horizontal bars for a split that adds up to 100 */
function SplitBars({ rows }: { rows: { name: string; weight: number }[] }) {
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.name} className="grid grid-cols-[8rem_1fr_3rem] items-center gap-3 text-sm">
          <span className="truncate text-muted-foreground">{r.name}</span>
          <span className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
            <span className="block h-full rounded-full bg-brand-700" style={{ width: `${Math.min(100, r.weight)}%` }} />
          </span>
          <span className="text-right tabular-nums">{formatPct(r.weight)}</span>
        </li>
      ))}
    </ul>
  )
}

/* ---------- Overview ---------- */

export function OverviewSection({ s }: { s: Security }) {
  const available = PERIODS.filter((p) => p.key === 'm1' || p.key === 'm6' || p.key === 'y1' || s.returns[p.key] !== null)
  const [period, setPeriod] = useState<PeriodKey>(available.some((p) => p.key === 'y3') ? 'y3' : 'y1')
  const { points } = chartSeries(s, period)
  const lastPt = points[points.length - 1]
  const config: ChartConfig = { value: { label: s.name, color: 'var(--chart-1)' }, benchmark: { label: s.benchmark ?? 'Benchmark', color: 'var(--chart-2)' } }
  const rolling = rollingReturns(s)
  const peers = peersOf(s)
  const rankIn = (key: PeriodKey) => {
    const v = s.returns[key]
    if (v === null) return null
    const vals = peers.map((p) => p.returns[key]).filter((x): x is number => x !== null)
    return { rank: vals.filter((x) => x > v).length + 1, of: vals.length }
  }
  const catAvg = (key: PeriodKey) => (key === 'y1' || key === 'y3' || key === 'y5' ? (s.categoryAvg?.[key] ?? null) : null)
  const facts = isFundLike(s) ? fundPortfolio(s).facts : securityFacts(s).slice(0, 6)

  return (
    <div className="space-y-4">
      <Panel
        title={s.assetType === 'bonds' ? 'Price history' : isFundLike(s) ? 'NAV against benchmark' : 'Price against benchmark'}
        sub={`Both rebased to 100 at the start of the period · ${s.benchmark ?? 'Benchmark'}`}
        action={
          <div className="flex gap-1" role="group" aria-label="Chart period">
            {PERIODS.map((p) => {
              const ok = available.some((a) => a.key === p.key)
              return (
                <button
                  key={p.key}
                  type="button"
                  disabled={!ok}
                  onClick={() => setPeriod(p.key)}
                  aria-pressed={period === p.key}
                  className={cn('h-7 rounded-full px-3 text-xs disabled:opacity-40', period === p.key ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-brand-50')}
                >
                  {p.label}
                </button>
              )
            })}
          </div>
        }
      >
        <ChartContainer config={config} className="aspect-auto h-64 w-full">
          <LineChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={6} minTickGap={40} />
            <YAxis tickLine={false} axisLine={false} width={40} domain={['auto', 'auto']} tickFormatter={(v: number) => String(Math.round(v))} />
            <ChartTooltip content={<ChartTooltipContent formatter={(value, name) => (
              <div className="flex w-full items-center justify-between gap-4">
                <span className="text-muted-foreground">{config[String(name)]?.label}</span>
                <span className="font-medium tabular-nums">{Number(value).toFixed(1)}</span>
              </div>
            )} />} />
            <Line dataKey="benchmark" type="monotone" stroke="var(--color-benchmark)" strokeWidth={1.5} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
            <Line dataKey="value" type="monotone" stroke="var(--color-value)" strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ChartContainer>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <span className="flex items-center gap-2">
            <span className="h-0.5 w-4 bg-chart-1" aria-hidden />
            {s.name} <Signed value={lastPt.value - 100} />
          </span>
          <span className="flex items-center gap-2 text-muted-foreground">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-chart-2" aria-hidden />
            Benchmark <Signed value={lastPt.benchmark - 100} />
          </span>
        </div>
      </Panel>

      <Panel title="Returns" sub="1M and 6M are absolute; 1Y and longer are a year, annualised">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">Period</TableHead>
              <TableHead className="text-right text-xs">This</TableHead>
              <TableHead className="text-right text-xs">Benchmark</TableHead>
              <TableHead className="text-right text-xs">Difference</TableHead>
              <TableHead className="text-right text-xs">Category average</TableHead>
              <TableHead className="text-right text-xs">Rank in category</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {PERIODS.map((p) => {
              const v = s.returns[p.key]
              const b = benchmarkReturn(s, p.key)
              const r = rankIn(p.key)
              return (
                <TableRow key={p.key}>
                  <TableCell>{p.label}</TableCell>
                  <TableCell className="text-right font-semibold">
                    <Signed value={v} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Signed value={b} />
                  </TableCell>
                  <TableCell className="text-right">{v === null ? <span className="text-muted-foreground">–</span> : <Signed value={v - b} />}</TableCell>
                  <TableCell className="text-right">
                    <Signed value={catAvg(p.key)} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{r ? `${r.rank} of ${r.of}` : '–'}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Rolling returns" sub={rolling?.windowLabel ?? '1-year windows'}>
          {rolling ? (
            <>
              <dl className="grid grid-cols-3 gap-3">
                {(
                  [
                    ['Worst', rolling.min],
                    ['Median', rolling.median],
                    ['Best', rolling.max],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-muted-foreground">{k}</dt>
                    <dd className="text-base font-semibold">
                      <Signed value={v} />
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-sm">
                Beat the benchmark in <span className="font-semibold tabular-nums">{rolling.beatPct}%</span> of windows and gave a positive return in{' '}
                <span className="font-semibold tabular-nums">{rolling.positivePct}%</span>. Benchmark median <Signed value={rolling.benchMedian} />.
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Not enough history yet: rolling returns need at least 13 months.</p>
          )}
        </Panel>
        <Panel title="Key facts">
          <Facts rows={facts} />
        </Panel>
      </div>
    </div>
  )
}

/* ---------- Fundamentals ---------- */

export function FundamentalsSection({ s }: { s: Security }) {
  if (!isFundLike(s)) {
    return (
      <Panel title={s.assetType === 'bonds' ? 'Bond terms' : s.assetType === 'gold' ? 'Product facts' : 'Fundamentals'} sub={s.assetType === 'stocks' || s.marketCap ? 'Trailing 12 months; growth over 3 years' : undefined}>
        <Facts rows={securityFacts(s)} cols={3} />
      </Panel>
    )
  }
  const pf = fundPortfolio(s)
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Panel title="Top 10 holdings" sub={`${formatPct(pf.holdings.reduce((a, h) => a + h.weight, 0))} of the portfolio`}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Holding</TableHead>
                <TableHead className="text-xs">Sector</TableHead>
                <TableHead className="text-right text-xs">Weight</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pf.holdings.map((h) => (
                <TableRow key={h.name}>
                  <TableCell className="font-medium">
                    {h.id ? (
                      <Link to={`/research/security/${h.id}`} className="hover:underline">
                        {h.name}
                      </Link>
                    ) : (
                      h.name
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{h.sector}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatPct(h.weight, 2)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
        <div className="space-y-4">
          <Panel title="Sectors" sub="Share of the top 10">
            <SplitBars rows={pf.sectors} />
          </Panel>
          {pf.marketCap && (
            <Panel title="Market cap" sub="Share of equity">
              <SplitBars rows={pf.marketCap} />
            </Panel>
          )}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {pf.ratios.length > 0 && (
          <Panel title={s.assetType === 'aif' && s.aifCategory === 'II' ? 'Fund terms' : 'Portfolio ratios'}>
            <Facts rows={pf.ratios} />
          </Panel>
        )}
        <Panel title="Fund facts">
          <Facts rows={pf.facts} />
        </Panel>
      </div>
    </div>
  )
}

/* ---------- Technicals ---------- */

export function TechnicalsSection({ s }: { s: Security }) {
  if ((s.assetType === 'aif' && s.aifCategory === 'II') || s.assetType === 'pms') {
    return (
      <Panel title="Technicals">
        <p className="text-sm text-muted-foreground">{s.assetType === 'pms' ? 'PMS strategies are held stock by stock in each client’s demat, so there is no single price to chart signals on.' : 'Closed-ended private funds are valued quarterly, so price-based signals don’t apply.'}</p>
      </Panel>
    )
  }
  const t = technicalsOf(s)
  const fmt = (n: number) => (n >= 1000 ? formatNumber(n) : n.toFixed(2))
  const pos = Math.max(0, Math.min(100, ((t.price - t.low52) / (t.high52 - t.low52 || 1)) * 100))
  const TrendIcon = t.trend === 'Uptrend' ? TrendingUp : t.trend === 'Downtrend' ? TrendingDown : Minus
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Panel title="Trend">
          <p className={cn('flex items-center gap-2 text-2xl font-semibold', t.trend === 'Uptrend' ? 'text-positive-800' : t.trend === 'Downtrend' ? 'text-negative-800' : 'text-foreground')}>
            <TrendIcon className="size-5" aria-hidden />
            {t.trend}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">From price against its 50- and 200-day averages</p>
        </Panel>
        <Panel title="RSI (14 days)">
          <p className="text-2xl font-semibold tabular-nums">{t.rsi}</p>
          <div className="relative mt-2 h-2 rounded-full bg-muted" aria-hidden>
            <span className="absolute inset-y-0 left-[30%] w-[40%] bg-brand-100" />
            <span className="absolute -top-0.5 h-3 w-1 rounded-full bg-foreground" style={{ left: `${t.rsi}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{t.rsiNote}</p>
        </Panel>
        <Panel title="Momentum (3 months)">
          <p className="text-2xl font-semibold">
            <Signed value={t.momentum3m} />
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Change in {isFundLike(s) ? 'NAV' : 'price'} over 63 trading days</p>
        </Panel>
      </div>
      <Panel title="52-week range">
        <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
          <span>Low {fmt(t.low52)}</span>
          <span>High {fmt(t.high52)}</span>
        </div>
        <div className="relative mt-1 h-2 rounded-full bg-muted" aria-label={`Current ${fmt(t.price)}, ${Math.round(pos)}% of the way from the 52-week low to the high`} role="img">
          <span className="absolute inset-y-0 left-0 rounded-full bg-brand-300" style={{ width: `${pos}%` }} />
          <span className="absolute -top-1 h-4 w-1 rounded-full bg-brand-900" style={{ left: `calc(${pos}% - 2px)` }} />
        </div>
        <Facts
          rows={[
            { label: isFundLike(s) ? 'NAV' : 'Price', value: fmt(t.price) },
            { label: '50-day average', value: `${fmt(t.dma50)} (${t.price >= t.dma50 ? 'above' : 'below'})` },
            { label: '200-day average', value: `${fmt(t.dma200)} (${t.price >= t.dma200 ? 'above' : 'below'})` },
            { label: 'Off 52-week high', value: `−${formatPct((1 - t.price / t.high52) * 100)}` },
          ]}
        />
      </Panel>
      <Panel title="Signals">
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {t.signals.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">Technicals describe recent price behaviour only. Our call rests on the score, not on these signals.</p>
      </Panel>
    </div>
  )
}

/* ---------- News ---------- */

const SENTIMENT = {
  positive: { label: 'Positive', className: 'bg-success-muted text-positive-900', icon: TrendingUp },
  neutral: { label: 'Neutral', className: 'bg-muted text-ink-700', icon: Minus },
  negative: { label: 'Negative', className: 'bg-negative-100 text-negative-800', icon: TrendingDown },
} as const

export function NewsSection({ s }: { s: Security }) {
  const items = newsFor(s)
  return (
    <Panel title="News" sub="Headlines from the last few weeks, tagged by research">
      {items.length ? (
        <ul className="divide-y">
          {items.map((n) => {
            const t = SENTIMENT[n.sentiment]
            return (
              <li key={n.headline} className="flex items-start justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{n.headline}</p>
                  <p className="text-xs text-muted-foreground">
                    {n.source} · {n.date}
                  </p>
                </div>
                <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', t.className)}>
                  <t.icon className="size-3" aria-hidden />
                  {t.label}
                </span>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No recent news.</p>
      )}
    </Panel>
  )
}

/* ---------- Score breakdown ---------- */

export function ScoreSection({ s }: { s: Security }) {
  const peers = peersOf(s)
  const shown = peers.slice(0, 10)
  if (!shown.some((p) => p.id === s.id)) shown.push(s)
  const weighted = (s.factors ?? []).reduce((a, f) => a + f.score * f.weight, 0)
  return (
    <div className="space-y-4">
      <Panel title="Score breakdown" sub={`Composite ${s.score}/100 from four factors, each scored against the ${peers.length} in ${s.category.toLowerCase()}`}>
        <ul className="space-y-3">
          {(s.factors ?? []).map((f) => (
            <li key={f.key} className="grid gap-1 sm:grid-cols-[10rem_1fr_3rem] sm:items-center sm:gap-3">
              <span className="text-sm font-medium">
                {f.label} <span className="text-xs font-normal text-muted-foreground">· {Math.round(f.weight * 100)}%</span>
              </span>
              <span className="flex flex-col gap-1">
                <span className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <span className={cn('block h-full rounded-full', f.score >= 70 ? 'bg-brand-700' : f.score >= 40 ? 'bg-brand-400' : 'bg-caution-600')} style={{ width: `${f.score}%` }} />
                </span>
                <span className="text-xs text-muted-foreground">{f.note}</span>
              </span>
              <span className="text-right text-sm font-semibold tabular-nums">{f.score}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-muted-foreground">
          Weighted factors {weighted.toFixed(0)}/100, scaled to {s.score}
          {s.productId ? ' with the house view on Billions shelf products taken into account' : ''}. Rank {s.rank} of {peers.length}; {s.rating} star{s.rating === 1 ? '' : 's'}.
        </p>
      </Panel>

      <Panel title={`Peers in ${s.category.toLowerCase()}`} sub={`Top 10 of ${peers.length}${peers.indexOf(s) >= 10 ? ', plus this one' : ''}`}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">Rank</TableHead>
              <TableHead className="text-xs">Name</TableHead>
              <TableHead className="text-xs">Score</TableHead>
              <TableHead className="text-xs">Rating</TableHead>
              <TableHead className="text-xs">Call</TableHead>
              <TableHead className="text-right text-xs">1Y</TableHead>
              <TableHead className="text-right text-xs">3Y</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((p) => (
              <TableRow key={p.id} className={cn(p.id === s.id && 'bg-brand-50 hover:bg-brand-50')}>
                <TableCell className="tabular-nums">
                  <span className="font-semibold">{p.rank}</span> <RankMove rank={p.rank} prevRank={p.prevRank} />
                </TableCell>
                <TableCell className="max-w-72 truncate font-medium">
                  {p.id === s.id ? (
                    <span>{p.name} (this)</span>
                  ) : (
                    <Link to={`/research/security/${p.id}`} className="hover:underline">
                      {p.name}
                    </Link>
                  )}
                </TableCell>
                <TableCell className="font-semibold tabular-nums">{p.score}</TableCell>
                <TableCell>
                  <Stars rating={p.rating} />
                </TableCell>
                <TableCell>
                  <ActionPill action={p.action} />
                </TableCell>
                <TableCell className="text-right">
                  <Signed value={p.returns.y1} />
                </TableCell>
                <TableCell className="text-right">
                  <Signed value={p.returns.y3} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
    </div>
  )
}
