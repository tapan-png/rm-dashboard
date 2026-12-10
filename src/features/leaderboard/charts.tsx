import { eachDayOfInterval, format, parseISO, startOfDay, subDays } from 'date-fns'
import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Line, LineChart, ReferenceLine, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { formatCompactINR, formatPct } from '@/lib/format'
import { formatKra } from './kraFormat'
import { INTERACTION_LABEL, KRA, type Interaction, type InteractionKind, type KraId, type MonthPoint, type RmStanding } from './types'

const firstName = (name: string) => name.split(' ')[0]
const axisInr = (v: number) => formatCompactINR(v).replace('₹', '')

/** A tooltip row: swatch, label, value */
function Row({ color, label, value }: { color?: string; label: string; value: string }) {
  return (
    <div className="flex w-full items-center justify-between gap-4">
      <span className="flex items-center gap-1.5 text-muted-foreground">
        {color && <span className="size-2.5 rounded-[2px]" style={{ background: color }} />}
        {label}
      </span>
      <span className="font-medium tabular-nums text-foreground">{value}</span>
    </div>
  )
}

/* ---------- AUM by RM, the signed-in RM highlighted ---------- */

const aumConfig = { aum: { label: 'AUM', color: 'var(--chart-2)' } } satisfies ChartConfig

export function AumByRmChart({ rms, meId }: { rms: RmStanding[]; meId: string }) {
  const data = [...rms]
    .sort((a, b) => b.kras.aum.achieved - a.kras.aum.achieved)
    .map((r) => ({ name: r.rmId === meId ? `${firstName(r.name)} (you)` : firstName(r.name), aum: r.kras.aum.achieved, me: r.rmId === meId }))
  return (
    <ChartContainer config={aumConfig} className="aspect-auto h-60 w-full">
      <BarChart data={data} margin={{ top: 20, left: 0, right: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={8} fontSize={12} />
        <YAxis tickLine={false} axisLine={false} width={56} fontSize={12} tickFormatter={axisInr} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel formatter={(v, _n, item) => <Row label={String(item.payload.name)} value={formatCompactINR(Number(v))} />} />} />
        <Bar dataKey="aum" radius={[3, 3, 0, 0]} maxBarSize={56}>
          {data.map((d) => (
            <Cell key={d.name} fill={d.me ? 'var(--chart-1)' : 'var(--color-aum)'} />
          ))}
          <LabelList dataKey="aum" position="top" fontSize={12} className="fill-foreground" formatter={(v: unknown) => formatCompactINR(Number(v))} />
        </Bar>
      </BarChart>
    </ChartContainer>
  )
}

/* ---------- An RM's AUM and rank over the year ---------- */

const trendConfig = {
  aum: { label: 'AUM', color: 'var(--chart-1)' },
  rank: { label: 'Rank on AUM', color: 'var(--chart-4)' },
} satisfies ChartConfig

export function AumRankTrend({ history, n }: { history: MonthPoint[]; n: number }) {
  const data = history.map((p) => ({ ...p, label: format(parseISO(p.month + '-01'), 'MMM') }))
  return (
    <ChartContainer config={trendConfig} className="aspect-auto h-60 w-full">
      <ComposedChart data={data} margin={{ top: 8, left: 0, right: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} fontSize={12} />
        <YAxis yAxisId="aum" tickLine={false} axisLine={false} width={56} fontSize={12} tickFormatter={axisInr} domain={['dataMin - 100000000', 'auto']} />
        <YAxis yAxisId="rank" orientation="right" reversed domain={[1, n]} allowDecimals={false} ticks={Array.from({ length: n }, (_, i) => i + 1)} tickLine={false} axisLine={false} width={28} fontSize={12} tickFormatter={(v: number) => `#${v}`} />
        <ChartTooltip
          content={
            <ChartTooltipContent
              formatter={(v, name, item) => <Row color={item.color} label={trendConfig[name as keyof typeof trendConfig]?.label ?? String(name)} value={name === 'rank' ? `#${v} of ${n}` : formatCompactINR(Number(v))} />}
            />
          }
        />
        <Area yAxisId="aum" dataKey="aum" type="monotone" fill="var(--color-aum)" stroke="var(--color-aum)" fillOpacity={0.15} strokeWidth={2} />
        <Line yAxisId="rank" dataKey="rank" type="stepAfter" stroke="var(--color-rank)" strokeWidth={2} dot={{ r: 3, fill: 'var(--color-rank)' }} />
        <ChartLegend content={<ChartLegendContent />} />
      </ComposedChart>
    </ChartContainer>
  )
}

/* ---------- Compare RMs on one KRA ---------- */

const compareConfig = {
  achieved: { label: 'Achieved', color: 'var(--chart-1)' },
  expected: { label: 'Even pace by today', color: 'var(--chart-2)' },
} satisfies ChartConfig

export function CompareChart({ rms, kra }: { rms: RmStanding[]; kra: KraId }) {
  const meta = KRA[kra]
  const data = rms.map((r) => {
    const k = r.kras[kra]
    return { name: firstName(r.name), achieved: Math.round(k.pct), expected: Math.round((k.expected / k.target) * 100), raw: k }
  })
  return (
    <ChartContainer config={compareConfig} className="aspect-auto h-64 w-full">
      <BarChart data={data} margin={{ top: 8, left: 0, right: 8 }} barGap={2}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={8} fontSize={12} />
        <YAxis tickLine={false} axisLine={false} width={44} fontSize={12} tickFormatter={(v: number) => `${v}%`} domain={[0, (max: number) => Math.max(100, Math.ceil(max / 10) * 10)]} />
        <ReferenceLine y={100} stroke="var(--m-primary-500)" strokeDasharray="4 4" />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              formatter={(v, name, item) => {
                const raw = (item.payload as { raw: RmStanding['kras'][KraId] }).raw
                return (
                  <Row
                    color={item.color}
                    label={compareConfig[name as keyof typeof compareConfig]?.label ?? String(name)}
                    value={`${formatPct(Number(v), 0)} · ${formatKra(meta.unit, name === 'achieved' ? raw.achieved : raw.expected)}`}
                  />
                )
              }}
            />
          }
        />
        <Bar dataKey="expected" fill="var(--color-expected)" radius={[3, 3, 0, 0]} maxBarSize={36} />
        <Bar dataKey="achieved" fill="var(--color-achieved)" radius={[3, 3, 0, 0]} maxBarSize={36} />
        <ChartLegend content={<ChartLegendContent />} />
      </BarChart>
    </ChartContainer>
  )
}

/* ---------- Sparkline of AUM ---------- */

export function Sparkline({ points, label }: { points: MonthPoint[]; label: string }) {
  if (points.length < 2) return <span className="text-xs text-muted-foreground">–</span>
  const up = points[points.length - 1].aum >= points[0].aum
  return (
    <span role="img" aria-label={label} className="block">
      <LineChart width={88} height={28} data={points} margin={{ top: 3, bottom: 3, left: 2, right: 2 }}>
        <YAxis hide domain={['dataMin', 'dataMax']} />
        <Line dataKey="aum" type="monotone" stroke={up ? 'var(--chart-1)' : 'var(--chart-5)'} strokeWidth={1.5} dot={false} isAnimationActive={false} />
      </LineChart>
    </span>
  )
}

/* ---------- Activity over the last 30 days ---------- */

const KIND_COLOR: Record<InteractionKind, string> = {
  call: 'var(--chart-1)',
  video: 'var(--chart-2)',
  meeting: 'var(--chart-3)',
  whatsapp: 'var(--chart-4)',
}
const activityConfig = Object.fromEntries(Object.entries(KIND_COLOR).map(([k, color]) => [k, { label: INTERACTION_LABEL[k as InteractionKind], color }])) satisfies ChartConfig

export function ActivityChart({ interactions, now }: { interactions: Interaction[]; now: Date }) {
  const days = eachDayOfInterval({ start: subDays(startOfDay(now), 29), end: startOfDay(now) })
  const data = days.map((d) => {
    const key = format(d, 'yyyy-MM-dd')
    const row: Record<string, string | number> = { label: format(d, 'd MMM') }
    for (const k of Object.keys(KIND_COLOR)) row[k] = 0
    for (const i of interactions) if (format(parseISO(i.at), 'yyyy-MM-dd') === key) row[i.kind] = Number(row[i.kind]) + 1
    return row
  })
  return (
    <ChartContainer config={activityConfig} className="aspect-auto h-44 w-full">
      <BarChart data={data} margin={{ top: 4, left: 0, right: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={6} fontSize={12} interval={6} />
        <YAxis tickLine={false} axisLine={false} width={24} fontSize={12} allowDecimals={false} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
        {(Object.keys(KIND_COLOR) as InteractionKind[]).map((k, i, all) => (
          <Bar key={k} dataKey={k} stackId="a" fill={`var(--color-${k})`} radius={i === all.length - 1 ? [2, 2, 0, 0] : 0} />
        ))}
        <ChartLegend content={<ChartLegendContent />} />
      </BarChart>
    </ChartContainer>
  )
}
