import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ShoppingCart } from 'lucide-react'
import { periodStart, US_PERIOD_LABEL, type UsBasketRow, type UsPeriod } from '@/api/usStrategies'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Empty, Section } from '@/features/client360/bits'
import { formatCompactINR, formatDate, formatNumber, formatPct } from '@/lib/format'
import { US_BENCHMARK_LABEL, type UsCategory } from '@/types/usStrategies'
import { BENCHMARK_COLOR, basketColor, CATEGORY_COLOR, DualPct, formatCompactUSD, formatSignedCompactUSD, formatUSD, Kpi, Legend, RebalanceStatusBadge, RiskScale, Segmented, SignedPct, TypePill } from './bits'
import { CategoryDonut, PerformanceChart, type PerfLine } from './charts'
import type { UsCtx } from './UsStrategies'

const PERIODS: UsPeriod[] = ['1m', '6m', '1y', '3y', 'launch']

/** One basket: what it holds, how it has done, its rebalances and who holds it */
export function BasketDetail({ ctx, row, onInvest }: { ctx: UsCtx; row: UsBasketRow; onInvest: () => void }) {
  const { data, goTo } = ctx
  const b = row.basket
  const [period, setPeriod] = useState<UsPeriod>('1y')
  const ok = (p: UsPeriod) => p === 'launch' || periodStart(p, b.launchedOn) >= b.launchedOn
  const effective = ok(period) ? period : 'launch'
  const start = periodStart(effective, b.launchedOn)
  const dates = data.benchmarks[0]?.series.map((p) => p.date) ?? []
  const lines: PerfLine[] = [
    { key: b.id, label: b.name, color: basketColor(b.id), series: row.series },
    ...data.benchmarks.map((bm) => ({ key: bm.id, label: bm.label, color: BENCHMARK_COLOR[bm.id], series: bm.series, dashed: true })),
  ]

  const byCategory = new Map<UsCategory, number>()
  for (const c of b.constituents) byCategory.set(c.category, (byCategory.get(c.category) ?? 0) + c.weight)
  const slices = [...byCategory.entries()].sort((x, y) => y[1] - x[1]).map(([k, v]) => ({ key: k, label: k, value: v, color: CATEGORY_COLOR[k] }))
  const events = data.events.filter((e) => e.basketId === b.id)
  const clients = new Set(row.holdings.map((h) => h.investment.clientId)).size
  const lrsOf = new Map(data.lrs.map((r) => [r.client.id, r]))

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" className="-ml-2" onClick={() => goTo('baskets')}>
        <ArrowLeft />
        All baskets
      </Button>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="size-3 rounded-full" style={{ background: basketColor(b.id) }} aria-hidden />
            <h2 className="text-xl font-semibold">{b.name}</h2>
            <span className="font-mono text-xs text-muted-foreground">{b.code}</span>
          </div>
          <p className="mt-1 text-sm">{b.description}</p>
          <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
            <div>
              <dt className="sr-only">Risk</dt>
              <dd>
                <RiskScale level={b.riskLevel} label={b.riskLabel} />
              </dd>
            </div>
            <div>
              <dt className="inline">Benchmark: </dt>
              <dd className="inline text-foreground">{US_BENCHMARK_LABEL[b.benchmark]}</dd>
            </div>
            <div>
              <dt className="inline">Launched: </dt>
              <dd className="inline text-foreground">{formatDate(b.launchedOn)}</dd>
            </div>
            <div>
              <dt className="inline">Last rebalanced: </dt>
              <dd className="inline text-foreground">{formatDate(b.lastRebalancedOn)}</dd>
            </div>
            <div>
              <dt className="inline">Review: </dt>
              <dd className="inline text-foreground">{b.reviewEvery}</dd>
            </div>
            <div>
              <dt className="inline">Manager: </dt>
              <dd className="inline text-foreground">{b.manager}</dd>
            </div>
          </dl>
        </div>
        <Button onClick={onInvest}>
          <ShoppingCart />
          Invest for a client
        </Button>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="AUM" value={row.aumUsd ? formatCompactUSD(row.aumUsd) : '–'} sub={row.aumUsd ? formatCompactINR(row.aumUsd * data.usdInr) : 'No clients yet'} />
        <Kpi label="Clients invested" value={formatNumber(clients)} />
        <Kpi
          label="1Y return, US$"
          value={row.stats.y1 ? <SignedPct value={row.stats.y1.usd} /> : '–'}
          sub={row.stats.y1 ? <>In ₹ <SignedPct value={row.stats.y1.inr} /></> : 'Less than a year old'}
        />
        <Kpi
          label={row.stats.sinceLaunchAnnualised ? 'Since launch, a year' : 'Since launch'}
          value={<SignedPct value={row.stats.sinceLaunch.usd} />}
          sub={
            <>
              In ₹ <SignedPct value={row.stats.sinceLaunch.inr} /> · minimum {formatUSD(b.minUsd)} ({formatCompactINR(b.minUsd * data.usdInr)})
            </>
          }
        />
      </div>

      <Section
        title="Performance"
        description={`Growth of 100 in US dollars against the S&P 500 and Nasdaq 100. Benchmark: ${US_BENCHMARK_LABEL[b.benchmark]}.`}
        action={<Segmented label="Period" value={effective} onChange={setPeriod} options={PERIODS.map((p) => ({ value: p, label: US_PERIOD_LABEL[p], disabled: !ok(p), title: ok(p) ? undefined : 'Launched less than that ago' }))} />}
      >
        <PerformanceChart lines={lines} start={start} dates={dates} period={effective} />
        <div className="mt-3">
          <Legend items={lines.map((l) => ({ key: l.key, label: l.label, color: l.color, dashed: l.dashed }))} />
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 border-t pt-3 text-sm sm:grid-cols-4 lg:grid-cols-7">
          {(
            [
              ['1M', row.stats.m1],
              ['6M', row.stats.m6],
              ['1Y', row.stats.y1],
              ['3Y CAGR', row.stats.y3],
            ] as const
          ).map(([label, v]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd>
                <DualPct value={v} className="items-start" />
              </dd>
            </div>
          ))}
          <div>
            <dt className="text-xs text-muted-foreground">Since launch</dt>
            <dd>
              <DualPct value={row.stats.sinceLaunch} className="items-start" />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Volatility</dt>
            <dd className="font-semibold tabular-nums">{formatPct(row.stats.volatility)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Max drawdown</dt>
            <dd className="font-semibold">
              <SignedPct value={row.stats.maxDrawdown} />
            </dd>
          </div>
        </dl>
      </Section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Section title="Holdings" description={`${b.constituents.length} securities; target weights add up to 100%`} className="lg:col-span-2">
          <div className="overflow-x-auto">
            <Table className="text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead>Ticker</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Weight</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...b.constituents].sort((x, y) => y.weight - x.weight || x.ticker.localeCompare(y.ticker)).map((c) => (
                  <TableRow key={c.ticker}>
                    <TableCell className="font-mono text-xs font-medium">{c.ticker}</TableCell>
                    <TableCell>{c.name}</TableCell>
                    <TableCell>
                      <TypePill type={c.type} />
                    </TableCell>
                    <TableCell className="text-xs">
                      <span className="flex items-center gap-1.5">
                        <span className="size-2 rounded-full" style={{ background: CATEGORY_COLOR[c.category] }} aria-hidden />
                        {c.category}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="inline-flex items-center gap-2">
                        <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-muted sm:block">
                          <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, c.weight * 4)}%` }} />
                        </span>
                        <span className="w-10 font-semibold tabular-nums">{formatPct(c.weight)}</span>
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Section>
        <Section title="By category" description="Share of the basket">
          <div className="flex flex-col items-center gap-4">
            <CategoryDonut slices={slices} center={String(b.constituents.length)} />
            <ul className="w-full space-y-1.5 text-sm">
              {slices.map((s) => (
                <li key={s.key} className="flex items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: s.color }} aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{s.label}</span>
                  <span className="tabular-nums">{formatPct(s.value)}</span>
                </li>
              ))}
            </ul>
          </div>
        </Section>
      </div>

      <Section
        title="Rebalance history"
        description="Every change the IC has looked at; approved ones applied to every client in the basket"
        action={
          <Button variant="link" size="sm" className="h-auto p-0" onClick={() => goTo('rebalances')}>
            All rebalances
          </Button>
        }
      >
        {events.length === 0 ? (
          <Empty>No rebalances yet. The basket still holds its launch weights.</Empty>
        ) : (
          <ul className="divide-y">
            {events.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => goTo('rebalances', { event: e.id })} className="group flex w-full items-center gap-3 py-2.5 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium group-hover:underline">{e.title}</span>
                      <RebalanceStatusBadge status={e.status} />
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {e.ref} · suggested {formatDate(e.createdAt)}
                      {e.decidedAt ? ` · decided ${formatDate(e.decidedAt)}` : ''} · {e.changes.length} changes
                    </span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Clients invested" description="Your clients holding this basket, by current value">
        {row.holdings.length === 0 ? (
          <Empty>No client holds this basket yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <Table className="text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead>Client</TableHead>
                  <TableHead>Since</TableHead>
                  <TableHead className="text-right">Invested</TableHead>
                  <TableHead className="text-right">Value</TableHead>
                  <TableHead className="text-right">Gain, US$</TableHead>
                  <TableHead className="text-right">LRS used this year</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {row.holdings.map((h) => {
                  const lrs = lrsOf.get(h.investment.clientId)
                  return (
                    <TableRow key={h.investment.clientId}>
                      <TableCell>
                        <Link to={`/customers/clients/${h.investment.clientId}`} className="font-medium hover:underline">
                          {h.client?.name ?? h.investment.clientId}
                        </Link>
                        {h.client && <span className="block text-xs text-muted-foreground">{h.client.city}</span>}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">{formatDate(h.investment.since)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCompactUSD(h.investment.investedUsd)}</TableCell>
                      <TableCell className="text-right">
                        <span className="block font-semibold tabular-nums">{formatCompactUSD(h.valueUsd)}</span>
                        <span className="block text-xs tabular-nums text-muted-foreground">{formatCompactINR(h.valueUsd * data.usdInr)}</span>
                      </TableCell>
                      <TableCell className="text-right">
                        <span className={h.gainUsd >= 0 ? 'block tabular-nums text-positive-800' : 'block tabular-nums text-negative-800'}>{formatSignedCompactUSD(h.gainUsd)}</span>
                        <SignedPct value={h.gainPct} className="block text-xs" />
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums">{lrs ? `${formatPct(lrs.pct, 0)} · ${formatCompactUSD(lrs.remainingUsd)} left` : '–'}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </Section>
    </div>
  )
}
