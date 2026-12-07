import { useState, type ReactNode } from 'react'
import { ChevronDown, Info, TriangleAlert, CircleCheck, Lightbulb } from 'lucide-react'
import { cn } from '@/lib/utils'

/** The headline answer at the top of the results column. */
export function ResultHero({
  label,
  value,
  suffix,
  sub,
  tone = 'default',
}: {
  label: ReactNode
  value: ReactNode
  suffix?: ReactNode
  sub?: ReactNode
  tone?: 'default' | 'positive' | 'warning'
}) {
  return (
    <div
      className={cn(
        'rounded-lg border p-5',
        tone === 'default' && 'border-brand-200 bg-brand-50',
        tone === 'positive' && 'border-positive-700/30 bg-success-muted',
        tone === 'warning' && 'border-caution-200 bg-warning-muted',
      )}
    >
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums text-brand-1000">
        {value}
        {suffix && <span className="ml-1 text-sm font-normal text-muted-foreground">{suffix}</span>}
      </p>
      {sub && <p className="mt-1.5 text-sm text-muted-foreground">{sub}</p>}
    </div>
  )
}

export interface StatItem {
  label: ReactNode
  value: ReactNode
  /** CSS colour (a token) for the legend swatch */
  swatch?: string
  tone?: 'default' | 'positive' | 'negative' | 'warning'
}

export function StatGrid({ items, columns }: { items: StatItem[]; columns?: 2 | 3 | 4 }) {
  const cols = columns ?? (items.length >= 4 ? 4 : items.length === 3 ? 3 : 2)
  return (
    <div
      className={cn(
        'grid divide-x divide-dashed rounded-lg border bg-card',
        cols === 2 && 'grid-cols-2',
        cols === 3 && 'grid-cols-3',
        cols === 4 && 'grid-cols-2 sm:grid-cols-4',
      )}
    >
      {items.map((s, i) => (
        <div key={i} className="min-w-0 p-3">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {s.swatch && <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: s.swatch }} />}
            {s.label}
          </p>
          <p
            className={cn(
              'mt-0.5 truncate text-base font-semibold tabular-nums',
              s.tone === 'positive' && 'text-success',
              s.tone === 'negative' && 'text-destructive',
              s.tone === 'warning' && 'text-warning',
            )}
          >
            {s.value}
          </p>
        </div>
      ))}
    </div>
  )
}

const CALLOUT = {
  info: { icon: Info, cls: 'border-brand-200 bg-brand-50 text-brand-1000', ic: 'text-brand-700' },
  tip: { icon: Lightbulb, cls: 'border-brand-200 bg-brand-50 text-brand-1000', ic: 'text-brand-700' },
  positive: { icon: CircleCheck, cls: 'border-positive-700/30 bg-success-muted text-positive-900', ic: 'text-success' },
  warning: { icon: TriangleAlert, cls: 'border-caution-200 bg-warning-muted text-caution-1000', ic: 'text-warning' },
} as const

export function Callout({
  tone = 'info',
  children,
  action,
}: {
  tone?: keyof typeof CALLOUT
  children: ReactNode
  action?: ReactNode
}) {
  const c = CALLOUT[tone]
  const Icon = c.icon
  return (
    <div className={cn('flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm', c.cls)}>
      <Icon className={cn('mt-0.5 size-4 shrink-0', c.ic)} />
      <div className="flex-1">{children}</div>
      {action}
    </div>
  )
}

/** Label / value rows with dashed dividers, like the app's breakdowns. */
export function Breakdown({
  rows,
  title,
}: {
  title?: string
  rows: { label: ReactNode; value: ReactNode; tone?: 'positive' | 'negative' | 'warning' | 'strong' }[]
}) {
  return (
    <div className="rounded-lg border bg-card">
      {title && <p className="border-b px-4 py-2.5 text-sm font-medium">{title}</p>}
      <dl className="px-4">
        {rows.map((r, i) => (
          <div
            key={i}
            className={cn(
              'flex items-center justify-between gap-4 border-b border-dashed py-2.5 text-sm last:border-b-0',
              r.tone === 'strong' && 'font-semibold',
            )}
          >
            <dt className={cn(r.tone !== 'strong' && 'text-muted-foreground')}>{r.label}</dt>
            <dd
              className={cn(
                'text-right tabular-nums',
                r.tone === 'positive' && 'text-success',
                r.tone === 'negative' && 'text-destructive',
                r.tone === 'warning' && 'text-warning',
              )}
            >
              {r.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** A collapsible year-by-year table under a chart. */
export function YearTable({
  columns,
  rows,
  title = 'Year by year',
}: {
  title?: string
  columns: string[]
  rows: ReactNode[][]
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="rounded-lg border bg-card" data-print-hide>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-4 py-2.5 text-sm font-medium"
        aria-expanded={open}
      >
        {title}
        <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="max-h-80 overflow-auto border-t">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
              <tr>
                {columns.map((c, i) => (
                  <th key={c} className={cn('px-4 py-2 font-medium', i === 0 ? 'text-left' : 'text-right')}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-dashed">
                  {r.map((cell, j) => (
                    <td key={j} className={cn('px-4 py-1.5 tabular-nums', j === 0 ? 'text-left' : 'text-right')}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/** Horizontal meter with markers, used for EMI share of income. */
export function Meter({
  value,
  max,
  marks,
  tone,
}: {
  value: number
  max: number
  marks: number[]
  tone: 'positive' | 'warning' | 'negative'
}) {
  const pct = Math.min(100, (value / max) * 100)
  return (
    <div className="space-y-1">
      <div className="relative h-2 rounded-full bg-muted">
        <div
          className={cn(
            'absolute inset-y-0 left-0 rounded-full',
            tone === 'positive' && 'bg-positive-700',
            tone === 'warning' && 'bg-caution-600',
            tone === 'negative' && 'bg-negative-700',
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="relative h-4 text-xs text-muted-foreground">
        {marks.map((m) => (
          <span key={m} className="absolute -translate-x-1/2" style={{ left: `${(m / max) * 100}%` }}>
            {m}%
          </span>
        ))}
      </div>
    </div>
  )
}
