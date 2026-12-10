import type { ReactNode } from 'react'
import { RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

/** A titled block on the Home page, with a count beside the title */
export function HomeSection({
  title,
  count,
  description,
  action,
  children,
  className,
  id,
}: {
  title: string
  count?: number | null
  description?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
  id?: string
}) {
  return (
    <section aria-labelledby={id} className={cn('min-w-0 rounded-xl border bg-card p-4', className)}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h2 id={id} className="flex items-center gap-2 text-base font-semibold">
            {title}
            {count !== undefined && count !== null && <span className="rounded-full bg-muted px-2 py-px text-xs font-medium tabular-nums text-muted-foreground">{count}</span>}
          </h2>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="rounded-lg bg-muted/50 px-3 py-6 text-center text-sm text-muted-foreground">{children}</p>
}

export function ErrorState({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg bg-muted/50 px-3 py-6 text-center text-sm text-muted-foreground">
      Couldn’t load {what}.
      <Button size="sm" variant="outline" onClick={onRetry}>
        <RotateCw />
        Try again
      </Button>
    </div>
  )
}

export function RowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Filter chips with counts; chips with nothing in them are left out */
export function FilterChips<T extends string>({
  value,
  onChange,
  options,
  allCount,
  label,
}: {
  value: T | 'all'
  onChange: (v: T | 'all') => void
  options: { id: T; label: string; count: number }[]
  allCount: number
  label: string
}) {
  const chips = [{ id: 'all' as const, label: 'All', count: allCount }, ...options.filter((o) => o.count > 0)]
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {chips.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors',
            value === o.id ? 'border-brand-800 bg-brand-800 text-primary-foreground' : 'bg-card text-foreground hover:bg-muted',
          )}
        >
          {o.label}
          <span className={cn('tabular-nums', value === o.id ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{o.count}</span>
        </button>
      ))}
    </div>
  )
}

/** A tiny line chart of recent values, drawn in the current text colour */
export function Sparkline({ values, className, label }: { values: number[]; className?: string; label?: string }) {
  if (values.length < 2) return null
  const w = 80
  const h = 24
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const span = hi - lo || 1
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 2 - ((v - lo) / span) * (h - 4)).toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn('h-6 w-20 overflow-visible', className)} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} preserveAspectRatio="none">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
