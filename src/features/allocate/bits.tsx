import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { EVENT_STATUS_LABEL, FUND_STATUS_LABEL, MODEL_STATUS_LABEL, type EventStatus, type FundStatus, type ModelStatus, type Priority } from '@/types/allocate'

/** One colour per model, by risk level, for every chart on these pages */
export const MODEL_COLOR: Record<number, string> = {
  1: 'var(--m-secondary-300)',
  2: 'var(--chart-3)',
  3: 'var(--chart-4)',
  4: 'var(--m-secondary-500)',
  5: 'var(--chart-1)',
  6: 'var(--chart-5)',
}
export const modelColor = (riskLevel: number) => MODEL_COLOR[riskLevel] ?? 'var(--muted-foreground)'

export const SLEEVE_COLOR = { equity: 'var(--chart-1)', debt: 'var(--chart-2)', gold: 'var(--chart-4)' } as const

const MODEL_STATUS_STYLE: Record<ModelStatus, string> = {
  draft: 'bg-muted text-muted-foreground',
  'ic-review': 'bg-caution-100 text-caution-1000',
  published: 'bg-positive-100 text-positive-900',
  retired: 'bg-muted text-muted-foreground',
}
const EVENT_STATUS_STYLE: Record<EventStatus, string> = {
  draft: 'bg-muted text-muted-foreground',
  'ic-review': 'bg-caution-100 text-caution-1000',
  published: 'bg-brand-100 text-brand-800',
  closed: 'bg-positive-100 text-positive-900',
  rejected: 'bg-negative-100 text-negative-800',
}
const FUND_STATUS_STYLE: Record<FundStatus, string> = {
  preferred: 'bg-positive-100 text-positive-900',
  approved: 'bg-brand-100 text-brand-800',
  'hold-only': 'bg-caution-100 text-caution-1000',
  review: 'bg-caution-100 text-caution-1000',
  exit: 'bg-negative-100 text-negative-800',
}
export const PRIORITY_STYLE: Record<Priority, string> = {
  P0: 'bg-negative-700 text-primary-foreground',
  P1: 'bg-negative-100 text-negative-800',
  P2: 'bg-caution-100 text-caution-1000',
  P3: 'bg-brand-100 text-brand-800',
  P4: 'bg-muted text-muted-foreground',
}

function Pill({ className, children }: { className: string; children: ReactNode }) {
  return <span className={cn('inline-flex items-center rounded px-1.5 py-px text-xs font-medium whitespace-nowrap', className)}>{children}</span>
}
export const ModelStatusBadge = ({ status }: { status: ModelStatus }) => <Pill className={MODEL_STATUS_STYLE[status]}>{MODEL_STATUS_LABEL[status]}</Pill>
export const EventStatusBadge = ({ status }: { status: EventStatus }) => <Pill className={EVENT_STATUS_STYLE[status]}>{EVENT_STATUS_LABEL[status]}</Pill>
export const FundStatusBadge = ({ status }: { status: FundStatus }) => <Pill className={FUND_STATUS_STYLE[status]}>{FUND_STATUS_LABEL[status]}</Pill>
export const PriorityBadge = ({ p }: { p: Priority }) => <Pill className={PRIORITY_STYLE[p]}>{p}</Pill>

/** Risk level 1–6 as a dot scale, with its label */
export function RiskScale({ level, label }: { level: number; label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs" title={`Risk level ${level} of 6`}>
      <span className="flex gap-0.5" aria-hidden>
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <span key={i} className={cn('h-2 w-1.5 rounded-sm', i <= level ? 'bg-foreground' : 'bg-muted')} />
        ))}
      </span>
      {label && <span>{label}</span>}
      <span className="sr-only">Risk level {level} of 6</span>
    </span>
  )
}

/** A % return with a sign and colour */
export function Pct({ value, digits = 1, className }: { value: number | null | undefined; digits?: number; className?: string }) {
  if (value === null || value === undefined || Number.isNaN(value)) return <span className={cn('text-muted-foreground', className)}>–</span>
  const zero = +value.toFixed(digits) === 0
  return <span className={cn('tabular-nums', !zero && (value > 0 ? 'text-positive-800' : 'text-negative-800'), className)}>{zero ? '0.0' : `${value > 0 ? '+' : '−'}${Math.abs(value).toFixed(digits)}`}%</span>
}

/** Equity / debt / gold as one thin stacked bar */
export function SleeveBar({ equity, debt, gold, className }: { equity: number; debt: number; gold: number; className?: string }) {
  return (
    <span className={cn('flex h-2 w-full overflow-hidden rounded-full bg-muted', className)} aria-label={`Equity ${equity}%, debt ${debt}%, gold ${gold}%`}>
      <span style={{ width: `${equity}%`, background: 'var(--chart-1)' }} />
      <span style={{ width: `${debt}%`, background: 'var(--chart-2)' }} />
      <span style={{ width: `${gold}%`, background: 'var(--chart-4)' }} />
    </span>
  )
}

export function Kpi({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
    </div>
  )
}
