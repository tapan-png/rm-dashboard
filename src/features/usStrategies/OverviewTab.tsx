import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import { periodStart, pointAt, US_PERIOD_LABEL, type UsBasketRow, type UsPeriod, type UsStrategiesData } from '@/api/usStrategies'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Empty, Section } from '@/features/client360/bits'
import { formatCompactINR, formatDate, formatNumber, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import { LRS_LIMIT_USD, type UsDualReturn } from '@/types/usStrategies'
import { BENCHMARK_COLOR, basketColor, DualPct, formatCompactUSD, formatUSD, Kpi, Legend, RiskScale, Segmented, SignedPct } from './bits'
import { PerformanceChart, type PerfLine } from './charts'
import type { UsCtx } from './UsStrategies'

const PERIODS: UsPeriod[] = ['1m', '6m', '1y', '3y', 'launch']

export function BasketLink({ row, goTo }: { row: UsBasketRow; goTo: UsCtx['goTo'] }) {
  return (
    <button type="button" onClick={() => goTo('baskets', { basket: row.basket.id })} className="flex min-w-0 items-center gap-2 text-left text-sm font-medium hover:underline">
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: basketColor(row.basket.id) }} aria-hidden />
      <span className="truncate">{row.basket.name}</span>
    </button>
  )
}

/** Totals for the KPI row */
function totalsOf(data: UsStrategiesData) {
  const aumUsd = data.baskets.reduce((s, b) => s + b.aumUsd, 0)
  const clients = new Set(data.baskets.flatMap((b) => b.holdings.map((h) => h.investment.clientId))).size
  const withY1 = data.baskets.filter((b) => b.stats.y1)
  const avg = (k: keyof UsDualReturn) => (withY1.length ? withY1.reduce((s, b) => s + (b.stats.y1?.[k] ?? 0), 0) / withY1.length : null)
  const kinds = {
    stocks: data.baskets.filter((b) => b.stockPct === 100).length,
    etfs: data.baskets.filter((b) => b.etfPct === 100).length,
  }
  return { aumUsd, clients, avgUsd: avg('usd'), avgInr: avg('inr'), kinds, mixed: data.baskets.length - kinds.stocks - kinds.etfs }
}

/** US Strategies overview: AUM, performance against the US indices, and LRS headroom */
export function OverviewTab({ data, goTo }: UsCtx) {
  const t = useMemo(() => totalsOf(data), [data])
  const sp = data.benchmarks.find((b) => b.id === 'sp500')
  if (!data.baskets.length) return <Empty>No US baskets yet.</Empty>

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="AUM in US baskets" value={formatCompactUSD(t.aumUsd)} sub={`${formatCompactINR(t.aumUsd * data.usdInr)} at ₹${data.usdInr} a dollar`} />
        <Kpi label="Clients invested" value={formatNumber(t.clients)} sub={`of ${formatNumber(data.lrs.length)} clients who can invest under LRS`} />
        <Kpi label="Baskets" value={formatNumber(data.baskets.length)} sub={`${t.kinds.stocks} all stocks · ${t.kinds.etfs} all ETFs · ${t.mixed} mixed`} />
        <Kpi
          label="Average 1Y return, US$"
          value={t.avgUsd === null ? '–' : <SignedPct value={t.avgUsd} />}
          sub={
            <>
              S&P 500 {sp?.stats.y1 ? <SignedPct value={sp.stats.y1.usd} /> : '–'} · in ₹ {t.avgInr === null ? '–' : <SignedPct value={t.avgInr} />}
            </>
          }
        />
      </div>

      <PerformanceSection data={data} goTo={goTo} />
      <LrsSection data={data} />
    </div>
  )
}

/* ---------- Performance ---------- */

function PerformanceSection({ data, goTo }: { data: UsStrategiesData; goTo: UsCtx['goTo'] }) {
  const [period, setPeriod] = useState<UsPeriod>('1y')
  const [focus, setFocus] = useState('all')
  const focusRow = data.baskets.find((b) => b.basket.id === focus)
  const dates = data.benchmarks[0]?.series.map((p) => p.date) ?? []
  const effective: UsPeriod = !focusRow && period === 'launch' ? '3y' : period
  const start = periodStart(effective, focusRow?.basket.launchedOn ?? dates[0] ?? data.asOf)
  const lines: PerfLine[] = [
    ...(focusRow ? [focusRow] : data.baskets).map((b) => ({ key: b.basket.id, label: b.basket.name, color: basketColor(b.basket.id), series: b.series })),
    ...data.benchmarks.map((b) => ({ key: b.id, label: b.label, color: BENCHMARK_COLOR[b.id], series: b.series, dashed: true })),
  ]
  const missing = lines.filter((l) => l.series[0].date > start)
  const fxFrom = pointAt(data.fx, start)?.rate
  const fxMove = fxFrom ? (data.usdInr / fxFrom - 1) * 100 : null

  return (
    <Section
      title="Performance"
      description="Growth of 100 in US dollars, rebased to the start of the period, against the S&P 500 and Nasdaq 100. Pick a basket to see it alone, since launch."
      action={
        <Segmented
          label="Period"
          value={effective}
          onChange={setPeriod}
          options={PERIODS.map((p) => ({ value: p, label: US_PERIOD_LABEL[p], disabled: p === 'launch' && !focusRow, title: p === 'launch' && !focusRow ? 'Pick a basket: each launched on a different date' : undefined }))}
        />
      }
    >
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Baskets shown">
        {[{ id: 'all', name: 'All baskets', color: '' }, ...data.baskets.map((b) => ({ id: b.basket.id, name: b.basket.name, color: basketColor(b.basket.id) }))].map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={focus === o.id}
            onClick={() => setFocus(o.id)}
            className={cn('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs', focus === o.id ? 'border-primary bg-brand-50 text-brand-800' : 'text-muted-foreground hover:bg-muted/50')}
          >
            {o.color && <span className="size-2 rounded-full" style={{ background: o.color }} aria-hidden />}
            {o.name}
          </button>
        ))}
      </div>
      <PerformanceChart lines={lines} start={start} dates={dates} period={effective} />
      <div className="mt-3 space-y-1">
        <Legend items={lines.filter((l) => !missing.includes(l)).map((l) => ({ key: l.key, label: l.label, color: l.color, dashed: l.dashed }))} />
        <p className="text-xs text-muted-foreground">
          From {formatDate(start)} to {formatDate(data.asOf)}.
          {missing.length > 0 && ` Not shown, launched later: ${missing.map((l) => l.label).join(', ')}.`}
          {fxMove !== null && (
            <>
              {' '}
              The rupee moved from ₹{fxFrom?.toFixed(2)} to ₹{data.usdInr} a dollar, adding <SignedPct value={fxMove} /> to rupee returns.
            </>
          )}
        </p>
      </div>

      <div className="mt-5 overflow-x-auto">
        <Table className="min-w-[1100px] text-sm">
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-48">Basket</TableHead>
              {PERIODS.map((p) => (
                <TableHead key={p} className="text-right">
                  {p === '3y' ? '3Y CAGR' : US_PERIOD_LABEL[p]}
                </TableHead>
              ))}
              <TableHead className="text-right">Volatility</TableHead>
              <TableHead className="text-right">Max drawdown</TableHead>
              <TableHead className="text-right">Minimum</TableHead>
              <TableHead className="text-right">AUM</TableHead>
              <TableHead className="text-right">Clients</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.baskets.map((r) => (
              <TableRow key={r.basket.id}>
                <TableCell>
                  <BasketLink row={r} goTo={goTo} />
                  <span className="mt-1 block pl-4.5">
                    <RiskScale level={r.basket.riskLevel} label={r.basket.riskLabel} />
                  </span>
                </TableCell>
                <TableCell className="text-right">
                  <DualPct value={r.stats.m1} />
                </TableCell>
                <TableCell className="text-right">
                  <DualPct value={r.stats.m6} />
                </TableCell>
                <TableCell className="text-right">
                  <DualPct value={r.stats.y1} />
                </TableCell>
                <TableCell className="text-right">
                  <DualPct value={r.stats.y3} />
                </TableCell>
                <TableCell className="text-right">
                  <DualPct value={r.stats.sinceLaunch} />
                  <span className="block text-xs text-muted-foreground">{r.stats.sinceLaunchAnnualised ? 'a year' : 'total'}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatPct(r.stats.volatility)}</TableCell>
                <TableCell className="text-right">
                  <SignedPct value={r.stats.maxDrawdown} />
                </TableCell>
                <TableCell className="text-right">
                  <span className="block tabular-nums">{formatUSD(r.basket.minUsd)}</span>
                  <span className="block text-xs tabular-nums text-muted-foreground">{formatCompactINR(r.basket.minUsd * data.usdInr)}</span>
                </TableCell>
                <TableCell className="text-right">
                  {r.aumUsd > 0 ? (
                    <>
                      <span className="block font-semibold tabular-nums">{formatCompactUSD(r.aumUsd)}</span>
                      <span className="block text-xs tabular-nums text-muted-foreground">{formatCompactINR(r.aumUsd * data.usdInr)}</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">–</span>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(new Set(r.holdings.map((h) => h.investment.clientId)).size)}</TableCell>
              </TableRow>
            ))}
            {data.benchmarks.map((b) => (
              <TableRow key={b.id} className="bg-muted/30 hover:bg-muted/30">
                <TableCell>
                  <span className="flex items-center gap-2 text-sm">
                    <span className="w-2.5 border-t-2 border-dashed" style={{ borderColor: BENCHMARK_COLOR[b.id] }} aria-hidden />
                    {b.label}
                  </span>
                  <span className="block pl-4.5 text-xs text-muted-foreground">Benchmark</span>
                </TableCell>
                <TableCell className="text-right">
                  <DualPct value={b.stats.m1} />
                </TableCell>
                <TableCell className="text-right">
                  <DualPct value={b.stats.m6} />
                </TableCell>
                <TableCell className="text-right">
                  <DualPct value={b.stats.y1} />
                </TableCell>
                <TableCell className="text-right">
                  <DualPct value={b.stats.y3} />
                </TableCell>
                <TableCell className="text-right text-muted-foreground">–</TableCell>
                <TableCell className="text-right tabular-nums">{formatPct(b.stats.volatility)}</TableCell>
                <TableCell className="text-right text-muted-foreground">–</TableCell>
                <TableCell colSpan={3} />
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Each return is in US dollars, with the rupee return under it (₹), which adds the rupee’s fall against the dollar. 3Y and since launch over a year are yearly (CAGR). Volatility is annualised from the last 52 weekly returns; drawdown is the worst fall from a peak since launch.
      </p>
    </Section>
  )
}

/* ---------- LRS ---------- */

const NEAR = 80

function LrsSection({ data }: { data: UsStrategiesData }) {
  const used = data.lrs.filter((r) => r.usedUsd > 0)
  const near = data.lrs.filter((r) => r.pct >= NEAR)
  const total = used.reduce((s, r) => s + r.usedUsd, 0)
  const bands = [
    { label: 'Under 50%', n: used.filter((r) => r.pct < 50).length },
    { label: '50–80%', n: used.filter((r) => r.pct >= 50 && r.pct < NEAR).length },
    { label: `${NEAR}% or more`, n: near.length },
  ]
  return (
    <Section title="LRS used this financial year" description={`Each client can send up to ${formatUSD(LRS_LIMIT_USD)} abroad from ${formatDate(data.fyStart)} to 31 Mar. Includes Billions baskets, open invest orders and what clients declared elsewhere.`}>
      {used.length === 0 ? (
        <Empty>No client has used any LRS this year.</Empty>
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-3">
            <p className="text-sm">
              <span className="text-2xl font-semibold tabular-nums">{formatCompactUSD(total)}</span>
              <span className="ml-1.5 text-muted-foreground">sent by {used.length} clients</span>
            </p>
            <ul className="space-y-1.5 text-sm">
              {bands.map((b) => (
                <li key={b.label} className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">{b.label} of the limit</span>
                  <span className={cn('tabular-nums', b.label.includes('more') && b.n > 0 && 'font-semibold text-caution-1000')}>{b.n}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="lg:col-span-2">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium">
              <AlertTriangle className="size-3.5 text-caution-800" aria-hidden />
              {near.length ? `${near.length} ${near.length === 1 ? 'client is' : 'clients are'} at ${NEAR}% or more` : `No client is at ${NEAR}% yet`}
            </p>
            {near.length > 0 && (
              <ul className="divide-y">
                {near.map((r) => (
                  <li key={r.client.id} className="grid grid-cols-[minmax(0,11rem)_1fr_auto] items-center gap-3 py-2">
                    <Link to={`/customers/clients/${r.client.id}`} className="truncate text-sm font-medium hover:underline">
                      {r.client.name}
                    </Link>
                    <span>
                      <span className="flex h-2 overflow-hidden rounded-full bg-muted" aria-label={`${formatPct(r.pct, 0)} used`}>
                        <span style={{ width: `${(r.basketsUsd / LRS_LIMIT_USD) * 100}%`, background: 'var(--chart-1)' }} />
                        <span style={{ width: `${(r.pendingUsd / LRS_LIMIT_USD) * 100}%`, background: 'var(--chart-2)' }} />
                        <span style={{ width: `${(Math.min(r.otherUsd, LRS_LIMIT_USD) / LRS_LIMIT_USD) * 100}%`, background: 'var(--m-primary-300)' }} />
                      </span>
                    </span>
                    <span className="w-44 text-right text-xs tabular-nums">
                      <span className={cn('font-semibold', r.pct >= 95 ? 'text-negative-800' : 'text-caution-1000')}>{formatPct(r.pct, 0)}</span>
                      <span className="text-muted-foreground"> · {formatCompactUSD(r.remainingUsd)} left</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-2">
              <Legend
                items={[
                  { key: 'b', label: 'Billions baskets', color: 'var(--chart-1)' },
                  { key: 'p', label: 'Open orders', color: 'var(--chart-2)' },
                  { key: 'o', label: 'Declared elsewhere', color: 'var(--m-primary-300)' },
                ]}
              />
            </div>
          </div>
        </div>
      )}
    </Section>
  )
}
