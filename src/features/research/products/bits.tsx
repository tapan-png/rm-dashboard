import { BadgeCheck, DoorOpen, Star } from 'lucide-react'
import { hasNoExitLoad } from './securityData'
import { cn } from '@/lib/utils'
import type { ResearchAction, Security } from '@/types/research'

const ACTION_TONE: Record<ResearchAction, string> = {
  Buy: 'bg-success-muted text-positive-900',
  Accumulate: 'bg-brand-100 text-brand-900',
  Hold: 'bg-muted text-ink-700',
  Watch: 'bg-caution-100 text-caution-1000',
  Sell: 'bg-negative-100 text-negative-800',
}

/** Research's call, as a pill */
export function ActionPill({ action, className }: { action: ResearchAction; className?: string }) {
  return <span className={cn('inline-flex h-5 items-center rounded-full px-2 text-xs font-medium whitespace-nowrap', ACTION_TONE[action], className)}>{action}</span>
}

/** 1–5 stars, with the number for screen readers */
export function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-px', className)} role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} aria-hidden className={cn('size-3', i <= rating ? 'fill-current text-caution-600' : 'text-ink-100')} />
      ))}
    </span>
  )
}

/** Composite score as a number and a thin bar */
export function ScoreBar({ score, className }: { score: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span className="w-6 text-right text-sm font-semibold tabular-nums">{score}</span>
      <span className="h-1.5 w-14 overflow-hidden rounded-full bg-muted" aria-hidden>
        <span className={cn('block h-full rounded-full', score >= 75 ? 'bg-brand-700' : score >= 55 ? 'bg-brand-400' : 'bg-ink-300')} style={{ width: `${score}%` }} />
      </span>
    </span>
  )
}

/** Change in rank since last month: ▲ moved up, ▼ moved down */
export function RankMove({ rank, prevRank, className }: { rank: number; prevRank?: number; className?: string }) {
  if (prevRank === undefined || prevRank === rank) return <span className={cn('text-xs text-muted-foreground', className)} aria-label="No change in rank">–</span>
  const up = prevRank > rank
  const by = Math.abs(prevRank - rank)
  return (
    <span className={cn('text-xs tabular-nums', up ? 'text-positive-800' : 'text-negative-800', className)} aria-label={`${up ? 'Up' : 'Down'} ${by} from rank ${prevRank} last month`}>
      {up ? '▲' : '▼'}
      {by}
    </span>
  )
}

/** A return with its sign and colour; colour is never the only signal */
export function Signed({ value, digits = 1, className }: { value: number | null | undefined; digits?: number; className?: string }) {
  if (value === null || value === undefined) return <span className={cn('text-muted-foreground', className)}>–</span>
  const zero = +value.toFixed(digits) === 0
  return (
    <span className={cn('tabular-nums', !zero && (value > 0 ? 'text-positive-800' : 'text-negative-800'), className)}>
      {zero ? '' : value > 0 ? '+' : '−'}
      {Math.abs(value).toFixed(digits)}%
    </span>
  )
}

/** Return with its excess over the benchmark underneath */
export function ReturnCell({ value, benchmark }: { value: number | null; benchmark?: number }) {
  return (
    <span className="flex flex-col items-end leading-tight">
      <Signed value={value} className="text-sm" />
      {benchmark !== undefined && value !== null && (
        <span className="text-xs text-muted-foreground tabular-nums">
          {value - benchmark >= 0 ? '+' : '−'}
          {Math.abs(value - benchmark).toFixed(1)} vs BM
        </span>
      )}
    </span>
  )
}

/** The "Billions pick" and "No exit load" markers */
export function BillionsBadges({ s, compact }: { s: Security; compact?: boolean }) {
  const free = hasNoExitLoad(s)
  if (!s.recommended && !free) return null
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {s.recommended && (
        <span className="inline-flex items-center gap-1 rounded-full bg-brand-1000 px-2 py-px text-xs font-medium text-primary-foreground" title="On Billions’ recommended list for this category">
          <BadgeCheck className="size-3" aria-hidden />
          {compact ? 'Pick' : 'Billions pick'}
        </span>
      )}
      {free && (
        <span className="inline-flex items-center gap-1 rounded-full bg-positive-100 px-2 py-px text-xs font-medium text-positive-900" title="Can be redeemed any time with no exit load">
          <DoorOpen className="size-3" aria-hidden />
          No exit load
        </span>
      )}
    </span>
  )
}
