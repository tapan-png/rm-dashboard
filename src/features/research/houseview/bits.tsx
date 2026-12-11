import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, RotateCw, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import type { Conviction } from '@/mocks/houseView'
import { CONVICTION_RANK, sign, STANCE_LABEL, STANCE_RANK } from './stance'
import type { ResearchAction, Stance } from '@/types/research'


const STANCE_TONE: Record<Stance, string> = {
  overweight: 'bg-success-muted text-positive-900',
  neutral: 'bg-muted text-ink-700',
  underweight: 'bg-negative-100/60 text-negative-800',
}

/** Overweight / Neutral / Underweight, with an arrow so colour isn't the only signal */
export function StanceChip({ stance, className }: { stance: Stance; className?: string }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-sm px-1.5 py-px text-xs font-semibold whitespace-nowrap', STANCE_TONE[stance], className)}>
      {stance === 'overweight' ? <ArrowUp className="size-3" aria-hidden /> : stance === 'underweight' ? <ArrowDown className="size-3" aria-hidden /> : <span aria-hidden>=</span>}
      {STANCE_LABEL[stance]}
    </span>
  )
}

/** "Upgraded from Underweight" when the stance moved; nothing otherwise */
export function StanceChange({ stance, prev, className }: { stance: Stance; prev?: Stance; className?: string }) {
  if (!prev || prev === stance) return null
  const up = STANCE_RANK[stance] > STANCE_RANK[prev]
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-xs font-medium', up ? 'text-positive-800' : 'text-negative-800', className)}>
      {up ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />}
      {up ? 'Upgraded' : 'Downgraded'} from {STANCE_LABEL[prev]}
    </span>
  )
}

/** Three bars filled up to the conviction level */
export function ConvictionMeter({ value }: { value: Conviction }) {
  const n = CONVICTION_RANK[value] + 1
  return (
    <span className="inline-flex items-end gap-0.5" aria-hidden>
      {[1, 2, 3].map((i) => (
        <span key={i} className={cn('w-1 rounded-[1px]', i <= n ? 'bg-brand-800' : 'bg-border')} style={{ height: 4 + i * 3 }} />
      ))}
    </span>
  )
}

const ACTION_TONE: Record<ResearchAction, string> = {
  Buy: 'bg-success-muted text-positive-900',
  Accumulate: 'bg-brand-50 text-brand-800',
  Hold: 'bg-muted text-ink-700',
  Watch: 'bg-warning-muted text-caution-1000',
  Sell: 'bg-negative-100/60 text-negative-800',
}

/** Research's call, as in the Funds prototype */
export function ActionPill({ action, className }: { action: ResearchAction; className?: string }) {
  return <span className={cn('inline-flex shrink-0 items-center rounded-sm px-1.5 py-px text-xs font-semibold tracking-wide whitespace-nowrap', ACTION_TONE[action], className)}>{action}</span>
}

export function Stars({ rating, className }: { rating: number; className?: string }) {
  const r = Math.max(0, Math.min(5, Math.round(rating)))
  return (
    <span className={cn('inline-flex items-center gap-px', className)} role="img" aria-label={`${r} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn('size-3', i <= r ? 'fill-caution-600 text-caution-600' : 'text-ink-100')} aria-hidden />
      ))}
    </span>
  )
}

/** "#2" with how far it moved since last month */
export function RankCell({ rank, prev }: { rank: number; prev?: number }) {
  const moved = prev ? prev - rank : 0
  return (
    <span className="inline-flex items-baseline gap-1 tabular-nums">
      <span className="text-sm font-semibold">#{rank}</span>
      {moved !== 0 && (
        <span className={cn('text-xs', moved > 0 ? 'text-positive-800' : 'text-negative-800')} title={`Rank ${prev} last month`}>
          {moved > 0 ? '▲' : '▼'}
          {Math.abs(moved)}
        </span>
      )}
    </span>
  )
}


/** "+12.4%" in the positive colour, "−3.1%" in the negative one */
export function SignedPct({ value, digits = 1, className, suffix = '%' }: { value: number; digits?: number; className?: string; suffix?: string }) {
  const tone = value > 0 ? 'text-positive-800' : value < 0 ? 'text-negative-800' : 'text-foreground'
  return <span className={cn('tabular-nums', tone, className)}>{`${sign(value)}${Math.abs(value).toFixed(digits)}${suffix}`}</span>
}

/** A titled block on the page: no box inside a box */
export function Block({ title, description, action, children, className, id }: { title: string; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section aria-labelledby={id} className={cn('min-w-0 rounded-xl border bg-card p-4', className)}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h2 id={id} className="text-base font-semibold">
            {title}
          </h2>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export function EmptyNote({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('rounded-lg bg-muted/50 px-3 py-6 text-center text-sm text-muted-foreground', className)}>{children}</p>
}

export function ErrorNote({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg bg-muted/50 px-3 py-8 text-center text-sm text-muted-foreground">
      Couldn’t load {what}.
      <Button size="sm" variant="outline" onClick={onRetry}>
        <RotateCw />
        Try again
      </Button>
    </div>
  )
}

export function BlocksSkeleton({ blocks = 3 }: { blocks?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: blocks }, (_, i) => (
        <Skeleton key={i} className="h-48 w-full" />
      ))}
    </div>
  )
}
