import { useMemo, useState, type ReactNode } from 'react'
import { AlertTriangle, ArrowRight } from 'lucide-react'
import { actionableOf } from '@/api/allocate'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Empty, Section } from '@/features/client360/bits'
import { formatCompactINR, formatDate, formatNumber, formatPct, formatSignedCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { EVENT_TYPE_LABEL, HEALTH_LABEL, HEALTH_ORDER, SLEEVE_LABEL, type HealthState } from '@/types/allocate'
import type { AllocateCtx } from './AllocatePage'
import { EventStatusBadge, FundStatusBadge, Kpi, modelColor, Pct, RiskScale, SleeveBar, SLEEVE_COLOR } from './bits'
import { AdoptionChart, AumDonut, AumTrendChart, GrowthChart, ReasonsChart } from './overviewCharts'
import { ADOPTION_SERIES, adoptionOf, fundContribution, growthSeries, isBuyable, isLive, modelRows, totalsOf, type ModelRow } from './overviewData'

const HEALTH_COLOR: Record<HealthState, string> = {
  'on-track': 'var(--m-green-700)',
  deviation: 'var(--m-green-100)',
  p3: 'var(--m-secondary-300)',
  p2: 'var(--m-yellow-600)',
  p1: 'var(--m-red-700)',
  p0: 'var(--m-red-800)',
  stale: 'var(--m-primary-300)',
}

/** Excess return in percentage points, signed and coloured */
function Pp({ value }: { value: number }) {
  const zero = +value.toFixed(1) === 0
  return <span className={cn('tabular-nums', !zero && (value > 0 ? 'text-positive-800' : 'text-negative-800'))}>{zero ? '0.0' : `${value > 0 ? '+' : '−'}${Math.abs(value).toFixed(1)}`} pp</span>
}

function ModelLink({ row, goTo }: { row: ModelRow; goTo: AllocateCtx['goTo'] }) {
  return (
    <button type="button" onClick={() => goTo('models', { model: row.model.id })} className="flex min-w-0 items-center gap-2 text-left text-sm font-medium hover:underline">
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: modelColor(row.model.riskLevel) }} aria-hidden />
      <span className="truncate">{row.model.name}</span>
    </button>
  )
}

function Legend({ items }: { items: { key: string; label: ReactNode; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((i) => (
        <li key={i.key} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px]" style={{ background: i.color }} aria-hidden />
          {i.label}
        </li>
      ))}
    </ul>
  )
}

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <ToggleGroup type="single" variant="outline" size="sm" spacing={0} value={value} onValueChange={(v) => v && onChange(v as T)} aria-label={label}>
      {options.map((o) => (
        <ToggleGroupItem key={o.value} value={o.value} className="px-3 text-xs data-[state=on]:border-primary data-[state=on]:bg-brand-50 data-[state=on]:text-brand-800">
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** Investors by health as one 100% bar */
function HealthBar({ health, className }: { health: Record<HealthState, number>; className?: string }) {
  const total = HEALTH_ORDER.reduce((s, h) => s + health[h], 0)
  if (!total) return <span className={cn('block h-3 rounded-full bg-muted', className)} />
  return (
    <span className={cn('flex h-3 w-full overflow-hidden rounded-full bg-muted', className)}>
      {HEALTH_ORDER.filter((h) => health[h] > 0).map((h) => (
        <span key={h} style={{ width: `${(health[h] / total) * 100}%`, background: HEALTH_COLOR[h] }} title={`${HEALTH_LABEL[h]}: ${formatNumber(health[h])} (${formatPct((health[h] / total) * 100)})`} />
      ))}
    </span>
  )
}

/**
 * Billions Allocate overview: how the model portfolios and their funds are
 * doing, for the portfolio manager and the IC.
 */
export function OverviewTab({ data, goTo }: AllocateCtx) {
  const rows = useMemo(() => modelRows(data), [data])
  const totals = useMemo(() => totalsOf(data), [data])
  const funds = useMemo(() => fundContribution(data), [data])
  const withStats = rows.filter((r) => r.stats)

  if (!rows.length) return <Empty>No model portfolios yet. Create one on the Model portfolios tab.</Empty>

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="AUM in Allocate" value={formatCompactINR(totals.aum)} sub={`${withStats.length} of ${rows.length} models have investors`} />
        <Kpi label="Active portfolios" value={formatNumber(totals.subscribers)} sub="Investors following a model" />
        <Kpi
          label="Net inflows this month"
          value={<span className={totals.netInflow > 0 ? 'text-positive-800' : totals.netInflow < 0 ? 'text-negative-800' : undefined}>{formatSignedCompactINR(totals.netInflow)}</span>}
          sub={totals.aum ? `${formatPct((totals.netInflow / totals.aum) * 100)} of AUM` : undefined}
        />
        <Kpi label="Monthly SIP book" value={formatCompactINR(totals.sipBook)} sub={`${formatCompactINR(totals.sipBook * 12)} a year`} />
        <Kpi label="Investors needing action" value={formatNumber(totals.actionable)} sub={totals.subscribers ? `${formatPct((totals.actionable / totals.subscribers) * 100)} of portfolios` : 'No portfolios yet'} />
        <Kpi label="Rebalance adoption" value={totals.adoption === null ? '–' : formatPct(totals.adoption)} sub={totals.adoption === null ? 'No live events yet' : `Accepted, of ${formatNumber(totals.adoptionBase)} proposals`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Section title="AUM by model" description="Month-end AUM over the last 12 months" className="lg:col-span-3">
          {withStats.length ? (
            <>
              <AumTrendChart rows={rows} />
              <div className="mt-3">
                <Legend items={withStats.map((r) => ({ key: r.model.id, label: r.model.name, color: modelColor(r.model.riskLevel) }))} />
              </div>
            </>
          ) : (
            <Empty>No investors in any model yet.</Empty>
          )}
        </Section>
        <MixSection rows={rows} total={totals.aum} goTo={goTo} />
      </div>

      <PerformanceSection rows={rows} totalAum={totals.aum} goTo={goTo} />

      <div className="grid gap-4 lg:grid-cols-5">
        <Section title="Portfolio health" description="Investors by how far their portfolio is from its model" className="lg:col-span-3">
          <HealthSection rows={withStats} health={totals.health} goTo={goTo} />
        </Section>
        <Section title="Why investors need action" description={`${formatNumber(totals.actionable)} investors, by main reason`} className="lg:col-span-2">
          {data.reasons.some((r) => r.count > 0) ? <ReasonsChart reasons={data.reasons} /> : <Empty>No investor needs action.</Empty>}
        </Section>
      </div>

      <AdoptionSection data={data} goTo={goTo} />

      <FundSection funds={funds} rows={rows} total={totals.aum} goTo={goTo} />
    </div>
  )
}

/* ---------- AUM split and asset mix ---------- */

function MixSection({ rows, total, goTo }: { rows: ModelRow[]; total: number; goTo: AllocateCtx['goTo'] }) {
  return (
    <Section title="AUM split and asset mix" description="Share of AUM; equity, debt and gold with active tilts" className="lg:col-span-2">
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start lg:flex-col lg:items-center xl:flex-row xl:items-start">
        {total > 0 ? <AumDonut rows={rows} total={total} /> : null}
        <ul className="w-full min-w-0 flex-1 space-y-2.5">
          {rows.map((r) => (
            <li key={r.model.id} className="min-w-0">
              <span className="flex items-center justify-between gap-2">
                <ModelLink row={r} goTo={goTo} />
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{r.stats ? formatPct(r.share) : 'No investors'}</span>
              </span>
              <SleeveBar equity={r.mix.equity} debt={r.mix.debt} gold={r.mix.gold} className="mt-1" />
              <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">
                E {formatPct(r.mix.equity, 0)} · D {formatPct(r.mix.debt, 0)} · G {formatPct(r.mix.gold, 0)}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-3">
        <Legend items={(['equity', 'debt', 'gold'] as const).map((k) => ({ key: k, label: SLEEVE_LABEL[k], color: SLEEVE_COLOR[k] }))} />
      </div>
    </Section>
  )
}

/* ---------- Performance ---------- */

type Period = '1y' | '3y'

function PerformanceSection({ rows, totalAum, goTo }: { rows: ModelRow[]; totalAum: number; goTo: AllocateCtx['goTo'] }) {
  const [period, setPeriod] = useState<Period>('1y')
  const perf = rows.filter((r) => r.stats && r.returns)
  const [focus, setFocus] = useState<string>('all')
  const focusRow = perf.find((r) => r.model.id === focus)
  const months = period === '1y' ? 12 : 35
  const series = growthSeries(perf, months, focusRow ? [focusRow.model.id] : perf.map((r) => r.model.id), !!focusRow)
  const end = series[series.length - 1]

  return (
    <Section
      title="Performance"
      description="Growth of ₹100, rebased to the start of the period. Pick a model to see it against its benchmark."
      action={<Segmented label="Period" value={period} onChange={setPeriod} options={[{ value: '1y', label: '1Y' }, { value: '3y', label: '3Y' }]} />}
    >
      {perf.length === 0 ? (
        <Empty>No model has enough history yet.</Empty>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Models shown">
            {[{ id: 'all', name: 'All models', color: '' }, ...perf.map((r) => ({ id: r.model.id, name: r.model.name, color: modelColor(r.model.riskLevel) }))].map((o) => (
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
          <GrowthChart data={series} rows={perf} benchmarkOf={focusRow} />
          {focusRow && end ? (
            <p className="mt-2 text-xs text-muted-foreground">
              ₹100 became <span className="font-semibold tabular-nums text-foreground">₹{Number(end[focusRow.model.id]).toFixed(1)}</span> against <span className="tabular-nums">₹{Number(end[`${focusRow.model.id}__bm`]).toFixed(1)}</span> for the benchmark ({focusRow.model.benchmark}).
            </p>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">Dashed line: the selected model’s benchmark.</p>
          )}
        </>
      )}

      <div className="mt-5 overflow-x-auto">
        <Table className="text-sm">
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-44">Model</TableHead>
              <TableHead className="text-right">Investors</TableHead>
              <TableHead className="text-right">AUM</TableHead>
              {['1M', '3M', '6M', '1Y', '3Y CAGR'].map((h) => (
                <TableHead key={h} className="text-right">
                  {h}
                </TableHead>
              ))}
              <TableHead className="text-right">Volatility</TableHead>
              <TableHead className="text-right">Max drawdown</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
              const ret = r.returns
              return (
                <TableRow key={r.model.id}>
                  <TableCell>
                    <ModelLink row={r} goTo={goTo} />
                    <span className="mt-1 block pl-4.5">
                      <RiskScale level={r.model.riskLevel} label={r.model.riskLabel.toLowerCase() === r.model.name.toLowerCase() ? `Risk ${r.model.riskLevel}` : r.model.riskLabel} />
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{r.stats ? formatNumber(r.stats.subscribers) : '–'}</TableCell>
                  <TableCell className="text-right">
                    {r.stats ? (
                      <>
                        <span className="block font-semibold tabular-nums">{formatCompactINR(r.stats.aum)}</span>
                        <span className="block text-xs tabular-nums text-muted-foreground">{totalAum ? formatPct(r.share) : '–'} of total</span>
                      </>
                    ) : (
                      <span className="text-muted-foreground">–</span>
                    )}
                  </TableCell>
                  {(['m1', 'm3', 'm6', 'y1', 'y3'] as const).map((k) => (
                    <TableCell key={k} className="text-right">
                      {ret ? (
                        <>
                          <Pct value={ret[k].model} className="block font-semibold" />
                          <span className="block text-xs text-muted-foreground">
                            <span className="tabular-nums">BM {ret[k].bm.toFixed(1)}%</span> · <Pp value={ret[k].model - ret[k].bm} />
                          </span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">–</span>
                      )}
                    </TableCell>
                  ))}
                  <TableCell className="text-right tabular-nums">{r.stats ? formatPct(r.stats.volatility) : '–'}</TableCell>
                  <TableCell className="text-right">{r.stats ? <Pct value={r.stats.maxDrawdown} /> : <span className="text-muted-foreground">–</span>}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">BM: benchmark return. pp: percentage points over the benchmark. Volatility is annualised from the last 12 monthly returns.</p>
    </Section>
  )
}

/* ---------- Health ---------- */

function HealthSection({ rows, health, goTo }: { rows: ModelRow[]; health: Record<HealthState, number>; goTo: AllocateCtx['goTo'] }) {
  const total = HEALTH_ORDER.reduce((s, h) => s + health[h], 0)
  if (!total) return <Empty>No investors yet.</Empty>
  return (
    <>
      <p className="text-xs text-muted-foreground">All investors</p>
      <HealthBar health={health} className="mt-1 h-4" />
      <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
        {HEALTH_ORDER.map((h) => (
          <li key={h} className="flex items-center gap-1.5">
            <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: HEALTH_COLOR[h] }} aria-hidden />
            <span className="truncate text-muted-foreground">{HEALTH_LABEL[h]}</span>
            <span className="ml-auto tabular-nums">{formatNumber(health[h])}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 space-y-2.5 border-t pt-3">
        <p className="flex justify-between text-xs text-muted-foreground">
          <span>By model</span>
          <span>Need action</span>
        </p>
        {rows.map((r) => {
          const h = r.stats!.health
          const act = actionableOf(h)
          return (
            <div key={r.model.id} className="grid grid-cols-[minmax(0,10rem)_1fr_4.5rem] items-center gap-3">
              <ModelLink row={r} goTo={goTo} />
              <HealthBar health={h} />
              <span className="text-right text-xs tabular-nums">
                {formatNumber(act)} <span className="text-muted-foreground">· {r.stats!.subscribers ? formatPct((act / r.stats!.subscribers) * 100, 0) : '0%'}</span>
              </span>
            </div>
          )
        })}
      </div>
    </>
  )
}

/* ---------- Rebalancing adoption ---------- */

function AdoptionSection({ data, goTo }: { data: AllocateCtx['data']; goTo: AllocateCtx['goTo'] }) {
  const events = data.events.filter(isLive)
  const nameOf = (id: string) => data.models.find((m) => m.id === id)?.name ?? id
  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <Section title="Rebalance adoption" description="Proposals sent each month, by how investors answered" className="lg:col-span-2">
        {data.adoption.length ? (
          <>
            <AdoptionChart adoption={data.adoption} />
            <div className="mt-3">
              <Legend items={ADOPTION_SERIES} />
            </div>
          </>
        ) : (
          <Empty>No proposals sent yet.</Empty>
        )}
      </Section>
      <Section
        title="Live and closed events"
        description="Adoption: accepted, of everyone who got a proposal"
        className="lg:col-span-3"
        action={
          <Button variant="link" size="sm" className="h-auto p-0" onClick={() => goTo('rebalancing')}>
            All events
          </Button>
        }
      >
        {events.length === 0 ? (
          <Empty>No event has been published yet.</Empty>
        ) : (
          <ul className="divide-y">
            {events.map((e) => {
              const pct = adoptionOf(e.funnel)
              return (
                <li key={e.id}>
                  <button type="button" onClick={() => goTo('rebalancing', { event: e.id })} className="group flex w-full items-center gap-3 py-2.5 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium group-hover:underline">{e.title}</span>
                        <EventStatusBadge status={e.status} />
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {e.ref} · {EVENT_TYPE_LABEL[e.type]} · {e.modelIds.map(nameOf).join(', ')}
                        {e.publishedAt ? ` · ${formatDate(e.publishedAt)}` : ''}
                      </span>
                    </span>
                    <span className="w-28 shrink-0">
                      <span className="flex justify-between text-xs">
                        <span className="text-muted-foreground tabular-nums">{e.funnel ? formatNumber(e.funnel.proposed) : '–'}</span>
                        <span className="font-semibold tabular-nums">{pct === null ? '–' : formatPct(pct, 0)}</span>
                      </span>
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full rounded-full bg-positive-700" style={{ width: `${pct ?? 0}%` }} />
                      </span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Section>
    </div>
  )
}

/* ---------- Fund contribution ---------- */

function FundSection({ funds, rows, total, goTo }: { funds: ReturnType<typeof fundContribution>; rows: ModelRow[]; total: number; goTo: AllocateCtx['goTo'] }) {
  const [all, setAll] = useState(false)
  const flagged = funds.filter((f) => !isBuyable(f.status))
  const shown = all ? funds : funds.slice(0, 10)
  const nameOf = (id: string) => rows.find((r) => r.model.id === id)?.model.name ?? id
  return (
    <Section
      title="Fund contribution"
      description="AUM in Allocate by fund: each model’s AUM × the fund’s slot weight"
      action={
        funds.length > 10 && (
          <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setAll((v) => !v)}>
            {all ? 'Top 10' : `All ${funds.length} funds`}
          </Button>
        )
      }
    >
      {funds.length === 0 ? (
        <Empty>No fund holds money in Allocate yet.</Empty>
      ) : (
        <>
          {flagged.length > 0 && (
            <p className="mb-3 flex items-start gap-2 rounded-lg bg-caution-100 px-3 py-2 text-xs text-caution-1000">
              <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden />
              <span>
                {flagged.length} {flagged.length === 1 ? 'fund' : 'funds'} outside preferred and approved still {flagged.length === 1 ? 'holds' : 'hold'} {formatCompactINR(flagged.reduce((s, f) => s + f.aum, 0))} while rebalances move investors out.
              </span>
            </p>
          )}
          <div className="overflow-x-auto">
            <Table className="text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-56">Fund</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Research</TableHead>
                  <TableHead className="text-right">Score</TableHead>
                  <TableHead className="text-right">1Y vs benchmark</TableHead>
                  <TableHead className="text-right">AUM in Allocate</TableHead>
                  <TableHead className="text-right">Models</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((f) => {
                  const flag = !isBuyable(f.status)
                  return (
                    <TableRow key={f.id} className={cn(flag && 'bg-caution-100/40')}>
                      <TableCell>
                        <span className="flex items-center gap-1.5 font-medium">
                          {flag && <AlertTriangle className="size-3.5 shrink-0 text-caution-800" aria-label="Not preferred or approved" />}
                          <span className="truncate">{f.name}</span>
                        </span>
                        <span className="block text-xs text-muted-foreground">{f.leaving ? `Leaving: ${f.leaving.ref}${f.leaving.toName ? `, to ${f.leaving.toName}` : ''}` : f.amc}</span>
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">{f.category}</TableCell>
                      <TableCell>
                        <FundStatusBadge status={f.status} />
                      </TableCell>
                      <TableCell className={cn('text-right tabular-nums', f.score < 85 && 'text-negative-800')}>{f.score}</TableCell>
                      <TableCell className="text-right">
                        <Pct value={f.y1} className="block" />
                        <span className="block text-xs text-muted-foreground">
                          <Pp value={f.y1 - f.benchmark1y} />
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <span className="block font-semibold tabular-nums">{formatCompactINR(f.aum)}</span>
                        <span className="block text-xs tabular-nums text-muted-foreground">{total ? formatPct((f.aum / total) * 100) : '–'}</span>
                      </TableCell>
                      <TableCell className="text-right">
                        <span className="inline-flex items-center gap-1" title={f.models.map(nameOf).join(', ')}>
                          {f.models.map((id) => {
                            const r = rows.find((x) => x.model.id === id)
                            return (
                              <button
                                key={id}
                                type="button"
                                onClick={() => goTo('models', { model: id })}
                                className="size-2.5 rounded-full ring-offset-1 hover:ring-2 hover:ring-ring"
                                style={{ background: modelColor(r?.model.riskLevel ?? 0) }}
                                aria-label={nameOf(id)}
                              />
                            )
                          })}
                          <span className="ml-1 tabular-nums">{f.models.length}</span>
                        </span>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </Section>
  )
}
