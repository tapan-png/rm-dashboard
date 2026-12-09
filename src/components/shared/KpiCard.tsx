import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

/** A headline number with a label and a line of context. Clickable when it filters or links somewhere. */
export function KpiCard({
  label,
  value,
  sub,
  onClick,
  to,
  loading,
  tone,
  active,
}: {
  label: string
  value: ReactNode
  sub?: ReactNode
  onClick?: () => void
  to?: string
  loading?: boolean
  tone?: 'warn' | 'good'
  active?: boolean
}) {
  const body = (
    <>
      <span className="text-xs text-muted-foreground">{label}</span>
      {loading ? (
        <Skeleton className="h-7 w-20" />
      ) : (
        <span className={cn('text-2xl font-semibold tabular-nums', tone === 'warn' && 'text-destructive', tone === 'good' && 'text-positive-800')}>{value}</span>
      )}
      {sub && !loading && <span className="text-xs text-muted-foreground">{sub}</span>}
    </>
  )
  const cls = cn(
    'flex min-w-0 flex-col items-start gap-1 rounded-lg border bg-card p-4 text-left',
    (to || onClick) && 'transition-colors hover:bg-muted/50',
    active && 'border-brand-600 ring-1 ring-brand-600',
  )
  if (to)
    return (
      <Link to={to} className={cls}>
        {body}
      </Link>
    )
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls}>
        {body}
      </button>
    )
  return <div className={cls}>{body}</div>
}
