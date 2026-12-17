import type { ReactNode } from 'react'
import { IC_KIND_LABEL, IC_PRIORITY_LABEL, type IcKind, type IcPriority } from '@/api/ic'
import { cn } from '@/lib/utils'

const KIND_STYLE: Record<IcKind, string> = {
  proposal: 'bg-brand-100 text-brand-800',
  model: 'bg-muted text-foreground',
  tilt: 'bg-caution-100 text-caution-1000',
  event: 'bg-positive-100 text-positive-900',
  'us-rebalance': 'bg-brand-100 text-brand-800',
}

const PRIORITY_STYLE: Record<IcPriority, string> = {
  high: 'bg-negative-100 text-negative-800',
  medium: 'bg-caution-100 text-caution-1000',
  low: 'bg-muted text-muted-foreground',
}

export function Pill({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={cn('inline-flex items-center rounded px-1.5 py-px text-xs font-medium whitespace-nowrap', className)}>{children}</span>
}

export const KindPill = ({ kind }: { kind: IcKind }) => <Pill className={KIND_STYLE[kind]}>{IC_KIND_LABEL[kind]}</Pill>
export const PriorityPill = ({ p }: { p: IcPriority }) => <Pill className={PRIORITY_STYLE[p]}>{IC_PRIORITY_LABEL[p]}</Pill>
export const DecisionPill = ({ approve }: { approve: boolean }) => <Pill className={approve ? 'bg-positive-100 text-positive-900' : 'bg-negative-100 text-negative-800'}>{approve ? 'Approved' : 'Sent back'}</Pill>

/** A signed change in percentage points: "+5 pts", "−2 pts", "–" */
export function Delta({ value, unit = 'pts', className }: { value: number; unit?: string; className?: string }) {
  const zero = Math.abs(value) < 0.05
  return (
    <span className={cn('tabular-nums', zero ? 'text-muted-foreground' : value > 0 ? 'text-positive-800' : 'text-negative-800', className)}>
      {zero ? '–' : `${value > 0 ? '+' : '−'}${+Math.abs(value).toFixed(1)} ${unit}`}
    </span>
  )
}

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-1.5">
        <h3 className="text-sm font-medium">{title}</h3>
        {aside && <span className="text-xs text-muted-foreground">{aside}</span>}
      </div>
      {children}
    </section>
  )
}

export function Facts({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">{children}</dl>
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  )
}
