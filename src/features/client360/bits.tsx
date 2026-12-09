import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** A titled card used across the 360 tabs */
export function Section({ title, action, children, className, description }: { title: string; action?: ReactNode; children: ReactNode; className?: string; description?: ReactNode }) {
  return (
    <section className={cn('min-w-0 rounded-xl border bg-card p-4', className)}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-medium">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-lg bg-muted/50 px-3 py-6 text-center text-sm text-muted-foreground">{children}</p>
}

/** Chart colours for allocation buckets, from the theme */
export const BUCKET_COLOR: Record<string, string> = {
  equity: 'var(--chart-1)',
  debt: 'var(--chart-2)',
  alternatives: 'var(--chart-3)',
  gold: 'var(--chart-4)',
  cash: 'var(--m-primary-500)',
  'real-estate': 'var(--m-primary-300)',
}
