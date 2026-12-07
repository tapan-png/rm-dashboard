import { useState } from 'react'
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { formatCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Product } from '@/types/product'
import { COLUMN_COLORS, feeImpact, navPath, overlap } from './compareLogic'

const PERIODS = [
  { months: 12, label: '1Y' },
  { months: 36, label: '3Y' },
  { months: 60, label: '5Y' },
]

function Panel({ title, sub, children, action }: { title: string; sub?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-lg border bg-card p-4">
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

export function GrowthChart({ products }: { products: Product[] }) {
  const [months, setMonths] = useState(36)
  const amount = 1000000
  const paths = products.map((p) => navPath(p, months))
  const missing = products.filter((_, i) => !paths[i])
  const data = Array.from({ length: months + 1 }, (_, m) => {
    const row: Record<string, number> = { m }
    products.forEach((p, i) => {
      const path = paths[i]
      if (path) row[p.id] = path[m] * amount
    })
    return row
  })
  const config: ChartConfig = Object.fromEntries(products.map((p, i) => [p.id, { label: p.name, color: COLUMN_COLORS[i] }]))
  const labelFor = (m: number) => {
    const ago = months - m
    return ago === 0 ? 'Today' : ago % 12 === 0 ? `${ago / 12}Y ago` : `${ago} months ago`
  }

  return (
    <Panel
      title="Growth of ₹10 L"
      sub="If invested at the start of the period. Past returns, not a promise of future ones."
      action={
        <div className="flex gap-1">
          {PERIODS.map((p) => (
            <button
              key={p.months}
              type="button"
              onClick={() => setMonths(p.months)}
              className={cn(
                'h-7 rounded-full px-3 text-xs',
                p.months === months ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-brand-50',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      }
    >
      <ChartContainer config={config} className="aspect-auto h-64 w-full">
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey="m"
            tickLine={false}
            axisLine={false}
            tickMargin={6}
            ticks={Array.from({ length: months / 12 + 1 }, (_, i) => i * 12)}
            tickFormatter={(m: number) => labelFor(m)}
          />
          <YAxis tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => formatCompactINR(v).replace('₹', '')} domain={['auto', 'auto']} />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_, payload) => labelFor(Number(payload?.[0]?.payload?.m ?? 0))}
                formatter={(value, name, item) => (
                  <div className="flex w-full items-center justify-between gap-4">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <span className="size-2.5 rounded-[2px]" style={{ background: item.color }} />
                      {config[String(name)]?.label ?? String(name)}
                    </span>
                    <span className="font-medium tabular-nums text-foreground">{formatCompactINR(Number(value))}</span>
                  </div>
                )}
              />
            }
          />
          {products.map((p, i) =>
            paths[i] ? (
              <Line key={p.id} dataKey={p.id} type="monotone" stroke={COLUMN_COLORS[i]} strokeWidth={2} dot={false} isAnimationActive={false} />
            ) : null,
          )}
        </LineChart>
      </ChartContainer>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {products.map((p, i) => (
          <div key={p.id} className="flex items-center justify-between gap-2 rounded-md bg-muted/60 px-3 py-2 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: COLUMN_COLORS[i] }} />
              <span className="truncate">{p.name}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{paths[i] ? formatCompactINR((paths[i] as number[])[months] * amount) : 'Too new'}</span>
          </div>
        ))}
      </div>
      {missing.length > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          {missing.map((p) => p.name).join(', ')} {missing.length > 1 ? 'don’t' : 'doesn’t'} have this much history yet.
        </p>
      )}
    </Panel>
  )
}

export function HoldingsOverlap({ products }: { products: Product[] }) {
  const pairs: [number, number][] = []
  for (let i = 0; i < products.length; i++) for (let j = i + 1; j < products.length; j++) pairs.push([i, j])
  const common = new Set(pairs.flatMap(([i, j]) => overlap(products[i], products[j]).names))

  return (
    <Panel title="Top holdings and overlap" sub="Overlap counts the smaller weight of each stock both portfolios hold, from their top 10 holdings.">
      {pairs.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {pairs.map(([i, j]) => {
            const o = overlap(products[i], products[j])
            const high = o.pct >= 20
            return (
              <div
                key={`${i}-${j}`}
                className={cn(
                  'rounded-lg border px-3 py-2 text-sm',
                  high ? 'border-caution-200 bg-warning-muted text-caution-1000' : 'bg-muted/50',
                )}
              >
                <span className="font-semibold tabular-nums">{o.pct.toFixed(0)}% overlap</span>
                <span className="text-muted-foreground">
                  {' '}
                  · {products[i].name.split(' ')[0]} and {products[j].name.split(' ')[0]}
                  {o.names.length ? ` share ${o.names.length} of their top 10` : ''}
                </span>
              </div>
            )
          })}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        {products.map((p, i) => (
          <div key={p.id}>
            <p className="mb-1.5 flex items-center gap-2 text-sm font-medium">
              <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: COLUMN_COLORS[i] }} />
              <span className="truncate">{p.name}</span>
            </p>
            <ol className="space-y-1 text-sm">
              {p.holdings.map((h) => (
                <li
                  key={h.name}
                  className={cn('flex justify-between gap-2 rounded px-1.5 py-0.5', common.has(h.name) && 'bg-brand-50 text-brand-900')}
                >
                  <span className="truncate">{h.name}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{h.weight.toFixed(1)}%</span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </Panel>
  )
}

export function FeeImpact({ products }: { products: Product[] }) {
  const amount = 10000000
  const years = 10
  const gross = 12
  const rows = products.map((p) => ({ p, ...feeImpact(p, amount, years, gross) }))
  const minFees = Math.min(...rows.map((r) => r.fees))
  const maxFees = Math.max(...rows.map((r) => r.fees)) || 1

  return (
    <Panel
      title="What fees cost on ₹1 Cr over 10 years"
      sub={`Assumes the same ${gross}% a year before costs for each. Profit shares are estimated at that return. Mutual funds use the regular plan.`}
    >
      <div className="space-y-3">
        {rows.map((r, i) => (
          <div key={r.p.id} className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: COLUMN_COLORS[i] }} />
                <span className="truncate">{r.p.name}</span>
                <span className="text-xs text-muted-foreground">{r.costPct.toFixed(2)}% a year</span>
              </span>
              <span className={cn('font-semibold tabular-nums', r.fees === minFees && rows.length > 1 && 'text-success')}>
                {formatCompactINR(r.fees)} in fees
              </span>
            </div>
            <div className="h-2 rounded-full bg-muted">
              <div className="h-2 rounded-full" style={{ width: `${(r.fees / maxFees) * 100}%`, background: COLUMN_COLORS[i] }} />
            </div>
            <p className="text-xs text-muted-foreground">Leaves {formatCompactINR(r.value)} after 10 years</p>
          </div>
        ))}
      </div>
    </Panel>
  )
}
