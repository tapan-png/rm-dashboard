import { Area, AreaChart, Bar, BarChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { formatCompactINR } from '@/lib/format'

export interface Series {
  key: string
  label: string
  /** A CSS colour token, e.g. var(--chart-1) */
  color: string
}

function configOf(series: Series[]): ChartConfig {
  return Object.fromEntries(series.map((s) => [s.key, { label: s.label, color: s.color }]))
}

const axisTick = (v: number) => formatCompactINR(v).replace('₹', '')

function tooltip(labelPrefix: string) {
  return (
    <ChartTooltip
      cursor={{ fill: 'var(--muted)' }}
      content={
        <ChartTooltipContent
          labelFormatter={(l) => `${labelPrefix}${String(l)}`}
          formatter={(value, name, item) => (
            <div className="flex w-full items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="size-2.5 rounded-[2px]" style={{ background: item.color }} />
                {String(name)}
              </span>
              <span className="font-medium tabular-nums text-foreground">{formatCompactINR(Number(value))}</span>
            </div>
          )}
        />
      }
    />
  )
}

/** Stacked yearly bars, e.g. head start + invested + gains. */
export function StackedBars({
  data,
  xKey,
  series,
  xPrefix = 'Year ',
}: {
  data: Record<string, number>[]
  xKey: string
  series: Series[]
  xPrefix?: string
}) {
  const config = configOf(series)
  return (
    <ChartContainer config={config} className="aspect-auto h-56 w-full">
      <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey={xKey} tickLine={false} axisLine={false} tickMargin={6} minTickGap={12} />
        <YAxis tickLine={false} axisLine={false} width={56} tickFormatter={axisTick} />
        {tooltip(xPrefix)}
        {series.map((s, i) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.label}
            stackId="a"
            fill={s.color}
            radius={i === series.length - 1 ? [2, 2, 0, 0] : 0}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    </ChartContainer>
  )
}

/** A filled line over time, e.g. a withdrawal balance or a retirement corpus. */
export function AreaLine({
  data,
  xKey,
  series,
  xPrefix = '',
  marker,
}: {
  data: Record<string, number>[]
  xKey: string
  series: Series[]
  xPrefix?: string
  marker?: { x: number; label: string }
}) {
  const config = configOf(series)
  return (
    <ChartContainer config={config} className="aspect-auto h-56 w-full">
      <AreaChart data={data} margin={{ top: 16, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey={xKey} tickLine={false} axisLine={false} tickMargin={6} minTickGap={16} />
        <YAxis tickLine={false} axisLine={false} width={56} tickFormatter={axisTick} />
        {tooltip(xPrefix)}
        {marker && (
          <ReferenceLine
            x={marker.x}
            stroke="var(--m-secondary-600)"
            strokeDasharray="4 4"
            label={{ value: marker.label, position: 'top', fill: 'var(--muted-foreground)', fontSize: 12 }}
          />
        )}
        {series.map((s) => (
          <Area
            key={s.key}
            dataKey={s.key}
            name={s.label}
            type="monotone"
            stroke={s.color}
            fill={s.color}
            fillOpacity={0.15}
            strokeWidth={2}
            isAnimationActive={false}
          />
        ))}
      </AreaChart>
    </ChartContainer>
  )
}

/** A two-part bar showing how a total splits (e.g. invested vs gains). */
export function SplitBar({ parts }: { parts: { value: number; color: string; label: string }[] }) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0) || 1
  return (
    <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-[2px]" role="img" aria-label={parts.map((p) => p.label).join(', ')}>
      {parts.map((p) => (
        <span key={p.label} style={{ flexGrow: Math.max(0, p.value) / total, background: p.color }} />
      ))}
    </div>
  )
}
