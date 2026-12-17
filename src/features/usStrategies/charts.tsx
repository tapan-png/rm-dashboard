import { format, parseISO } from 'date-fns'
import type { ReactNode } from 'react'
import { Cell, CartesianGrid, Line, LineChart, Pie, PieChart, ReferenceLine, XAxis, YAxis } from 'recharts'
import { pointAt, type UsPeriod } from '@/api/usStrategies'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import type { UsNavPoint } from '@/types/usStrategies'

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

export interface PerfLine {
  key: string
  label: string
  color: string
  series: UsNavPoint[]
  dashed?: boolean
}

/**
 * Lines rebased to 100 at the start date. A line whose series starts after
 * that date is left out (the caller says so). Long periods are thinned to
 * about 160 points so the chart stays light.
 */
export function rebase(lines: PerfLine[], start: string, dates: string[]) {
  // Start on the last weekly close on or before the start date
  const first = [...dates].reverse().find((d) => d <= start) ?? dates[0]
  const shown = lines.filter((l) => l.series.length && l.series[0].date <= first)
  const base = new Map(shown.map((l) => [l.key, pointAt(l.series, first)?.nav ?? 1]))
  const all = dates.filter((d) => d >= first)
  const step = Math.max(1, Math.ceil(all.length / 160))
  const picked = all.filter((_, i) => i % step === 0 || i === all.length - 1)
  const rows = picked.map((date) => {
    const row: Record<string, number | string> = { date }
    for (const l of shown) {
      const p = pointAt(l.series, date)
      if (p) row[l.key] = +((p.nav / (base.get(l.key) ?? 1)) * 100).toFixed(2)
    }
    return row
  })
  return { rows, shown }
}

/** Growth of 100, rebased to the start of the period */
export function PerformanceChart({ lines, start, dates, period }: { lines: PerfLine[]; start: string; dates: string[]; period: UsPeriod }) {
  const { rows, shown } = rebase(lines, start, dates)
  const config: ChartConfig = Object.fromEntries(shown.map((l) => [l.key, { label: l.label, color: l.color }]))
  const values = rows.flatMap((r) => Object.values(r).filter((v): v is number => typeof v === 'number'))
  const rawLo = values.length ? Math.min(100, ...values) : 90
  const rawHi = values.length ? Math.max(100, ...values) : 110
  const step = rawHi - rawLo <= 30 ? 5 : rawHi - rawLo <= 80 ? 10 : rawHi - rawLo <= 200 ? 25 : 50
  const lo = Math.floor(rawLo / step) * step
  const hi = Math.ceil(rawHi / step) * step
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step)
  const short = period === '1m' || period === '6m'
  const tick = (d: string) => format(parseISO(d), short ? 'd MMM' : 'MMM yy')
  return (
    <ChartContainer config={config} className="aspect-auto h-72 w-full">
      <LineChart data={rows} margin={{ left: 0, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="date" {...axis} tickMargin={8} minTickGap={28} tickFormatter={tick} />
        <YAxis {...axis} width={40} domain={[lo, hi]} ticks={ticks} />
        <ReferenceLine y={100} stroke="var(--border)" />
        <ChartTooltip content={<ChartTooltipContent labelFormatter={(d) => format(parseISO(String(d)), 'd MMM yyyy')} formatter={tipRow(config, (v) => v.toFixed(1))} />} />
        {shown.map((l) => (
          <Line key={l.key} dataKey={l.key} type="monotone" stroke={l.color} strokeWidth={l.dashed ? 1.5 : 2} strokeDasharray={l.dashed ? '4 4' : undefined} dot={false} connectNulls />
        ))}
      </LineChart>
    </ChartContainer>
  )
}

/** Weight by category */
export function CategoryDonut({ slices, center }: { slices: { key: string; label: string; value: number; color: string }[]; center: string }) {
  const config: ChartConfig = Object.fromEntries(slices.map((s) => [s.key, { label: s.label, color: s.color }]))
  return (
    <ChartContainer config={config} className="relative aspect-square h-44 w-44 shrink-0">
      <PieChart>
        <ChartTooltip content={<ChartTooltipContent hideLabel nameKey="key" formatter={tipRow(config, (v) => `${v}%`)} />} />
        <Pie data={slices} dataKey="value" nameKey="key" innerRadius="62%" outerRadius="100%" strokeWidth={2} stroke="var(--card)">
          {slices.map((s) => (
            <Cell key={s.key} fill={s.color} />
          ))}
        </Pie>
        <text x="50%" y="46%" textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground text-xs">
          Holdings
        </text>
        <text x="50%" y="58%" textAnchor="middle" dominantBaseline="middle" className="fill-foreground text-sm font-semibold tabular-nums">
          {center}
        </text>
      </PieChart>
    </ChartContainer>
  )
}
