import { format, parseISO } from 'date-fns'
import type { ReactNode } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ReferenceLine, XAxis, YAxis } from 'recharts'
import type { AllocateData } from '@/api/allocate'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { formatCompactINR, formatNumber } from '@/lib/format'
import { modelColor } from './bits'
import { ADOPTION_SERIES, type ModelRow } from './overviewData'

const monthLabel = (m: string) => format(parseISO(m + '-01'), 'MMM yy')
const axis = { tickLine: false, axisLine: false, fontSize: 12 } as const

/** Tooltip row: swatch, series name, formatted value */
function tipRow(config: ChartConfig, fmt: (v: number) => ReactNode) {
  return function TipRow(value: unknown, name: unknown, item: { color?: string }) {
    return (
      <div className="flex w-full items-center justify-between gap-4">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: item.color }} />
          {config[String(name)]?.label ?? String(name)}
        </span>
        <span className="font-medium tabular-nums text-foreground">{fmt(Number(value))}</span>
      </div>
    )
  }
}

const modelConfig = (rows: ModelRow[]): ChartConfig => Object.fromEntries(rows.map((r) => [r.model.id, { label: r.model.name, color: modelColor(r.model.riskLevel) }]))

/** Month-end AUM, stacked by model */
export function AumTrendChart({ rows }: { rows: ModelRow[] }) {
  const withStats = rows.filter((r) => r.stats?.aumHistory.length)
  const months = [...new Set(withStats.flatMap((r) => r.stats!.aumHistory.map((p) => p.month)))].sort()
  const data = months.map((month) => {
    const out: Record<string, number | string> = { label: monthLabel(month) }
    for (const r of withStats) out[r.model.id] = r.stats!.aumHistory.find((p) => p.month === month)?.aum ?? 0
    return out
  })
  const config = modelConfig(withStats)
  // Highest risk at the top of the stack reads best: draw lowest risk first
  const order = [...withStats].sort((a, b) => a.model.riskLevel - b.model.riskLevel)
  return (
    <ChartContainer config={config} className="aspect-auto h-64 w-full">
      <AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" {...axis} tickMargin={8} />
        <YAxis {...axis} width={76} tickFormatter={(v: number) => formatCompactINR(v).replace('₹', '')} />
        <ChartTooltip content={<ChartTooltipContent formatter={tipRow(config, formatCompactINR)} />} />
        {order.map((r) => (
          <Area key={r.model.id} dataKey={r.model.id} stackId="aum" type="monotone" fill={modelColor(r.model.riskLevel)} stroke={modelColor(r.model.riskLevel)} fillOpacity={0.55} />
        ))}
      </AreaChart>
    </ChartContainer>
  )
}

/** Growth of ₹100 for several models, or one model against its benchmark */
export function GrowthChart({ data, rows, benchmarkOf }: { data: Record<string, number | string>[]; rows: ModelRow[]; benchmarkOf?: ModelRow }) {
  const config: ChartConfig = benchmarkOf
    ? { [benchmarkOf.model.id]: { label: benchmarkOf.model.name, color: modelColor(benchmarkOf.model.riskLevel) }, [`${benchmarkOf.model.id}__bm`]: { label: 'Benchmark', color: 'var(--muted-foreground)' } }
    : modelConfig(rows)
  const shown = data.map((d) => ({ ...d, label: monthLabel(String(d.month)) }))
  const values = data.flatMap((d) => Object.values(d).filter((v): v is number => typeof v === 'number'))
  const lo = values.length ? Math.floor(Math.min(100, ...values) / 5) * 5 : 90
  const hi = values.length ? Math.ceil(Math.max(100, ...values) / 5) * 5 : 110
  return (
    <ChartContainer config={config} className="aspect-auto h-72 w-full">
      <LineChart data={shown} margin={{ left: 0, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" {...axis} tickMargin={8} minTickGap={24} />
        <YAxis {...axis} width={40} domain={[lo, hi]} allowDataOverflow={false} />
        <ReferenceLine y={100} stroke="var(--border)" />
        <ChartTooltip content={<ChartTooltipContent formatter={tipRow(config, (v) => `₹${v.toFixed(1)}`)} />} />
        {benchmarkOf ? (
          <>
            <Line dataKey={`${benchmarkOf.model.id}__bm`} type="monotone" stroke="var(--muted-foreground)" strokeDasharray="4 4" strokeWidth={1.5} dot={false} />
            <Line dataKey={benchmarkOf.model.id} type="monotone" stroke={modelColor(benchmarkOf.model.riskLevel)} strokeWidth={2} dot={false} />
          </>
        ) : (
          rows.map((r) => <Line key={r.model.id} dataKey={r.model.id} type="monotone" stroke={modelColor(r.model.riskLevel)} strokeWidth={2} dot={false} />)
        )}
      </LineChart>
    </ChartContainer>
  )
}

/** AUM split by model */
export function AumDonut({ rows, total }: { rows: ModelRow[]; total: number }) {
  const data = rows.filter((r) => r.stats && r.stats.aum > 0).map((r) => ({ id: r.model.id, aum: r.stats!.aum, fill: modelColor(r.model.riskLevel) }))
  const config = modelConfig(rows)
  return (
    <ChartContainer config={config} className="relative aspect-square h-44 w-44 shrink-0">
      <PieChart>
        <ChartTooltip content={<ChartTooltipContent hideLabel nameKey="id" formatter={tipRow(config, (v) => `${formatCompactINR(v)} · ${total ? ((v / total) * 100).toFixed(1) : 0}%`)} />} />
        <Pie data={data} dataKey="aum" nameKey="id" innerRadius="62%" outerRadius="100%" strokeWidth={2} stroke="var(--card)">
          {data.map((d) => (
            <Cell key={d.id} fill={d.fill} />
          ))}
        </Pie>
        <text x="50%" y="46%" textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground text-xs">
          Total
        </text>
        <text x="50%" y="58%" textAnchor="middle" dominantBaseline="middle" className="fill-foreground text-sm font-semibold tabular-nums">
          {formatCompactINR(total)}
        </text>
      </PieChart>
    </ChartContainer>
  )
}

/** Why investors need action, horizontal bars */
export function ReasonsChart({ reasons }: { reasons: AllocateData['reasons'] }) {
  const config: ChartConfig = { count: { label: 'Investors', color: 'var(--chart-1)' } }
  const data = [...reasons].sort((a, b) => b.count - a.count)
  return (
    <ChartContainer config={config} className="aspect-auto w-full" style={{ height: Math.max(160, data.length * 34) }}>
      <BarChart data={data} layout="vertical" margin={{ left: 0, right: 40, top: 0, bottom: 0 }}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="reason" {...axis} width={150} />
        <ChartTooltip cursor={{ fill: 'var(--muted)' }} content={<ChartTooltipContent hideLabel={false} formatter={tipRow(config, formatNumber)} />} />
        <Bar dataKey="count" fill="var(--color-count)" radius={4} barSize={18} label={{ position: 'right', fontSize: 12, fill: 'var(--foreground)', formatter: (v: unknown) => formatNumber(Number(v)) }} />
      </BarChart>
    </ChartContainer>
  )
}

const adoptionConfig: ChartConfig = Object.fromEntries(ADOPTION_SERIES.map((x) => [x.key, { label: x.label, color: x.color }]))

/** Rebalance proposals by month, by how investors answered */
export function AdoptionChart({ adoption }: { adoption: AllocateData['adoption'] }) {
  const data = adoption.map((a) => ({ ...a, label: monthLabel(a.month) }))
  return (
    <ChartContainer config={adoptionConfig} className="aspect-auto h-56 w-full">
      <BarChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" {...axis} tickMargin={8} />
        <YAxis {...axis} width={44} tickFormatter={(v: number) => formatNumber(v)} />
        <ChartTooltip cursor={{ fill: 'var(--muted)' }} content={<ChartTooltipContent formatter={tipRow(adoptionConfig, formatNumber)} />} />
        <Bar dataKey="accepted" stackId="a" fill="var(--color-accepted)" />
        <Bar dataKey="pending" stackId="a" fill="var(--color-pending)" />
        <Bar dataKey="declined" stackId="a" fill="var(--color-declined)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartContainer>
  )
}
