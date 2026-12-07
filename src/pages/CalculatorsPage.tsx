import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/shared/PageHeader'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { CALCULATORS, TONE_CLASSES } from '@/features/tools/calculators/registry'

/** Flat grid: one click to any calculator, since RMs often open them mid-call. */
export function CalculatorsPage() {
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Calculators"
        description="The Billions app’s calculators with the same numbers, plus goal, delay and tax tools for RMs."
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {CALCULATORS.map((c) => {
          const Icon = c.icon
          return (
            <Link
              key={c.id}
              to={`/tools/calculators/${c.id}`}
              className="group flex flex-col gap-3 rounded-lg border bg-card p-4 transition-colors hover:border-brand-300 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <div className="flex items-start justify-between gap-2">
                <span className={cn('flex size-10 items-center justify-center rounded-lg', TONE_CLASSES[c.tone])}>
                  <Icon className="size-5" />
                </span>
                {c.rmOnly && (
                  <Badge variant="secondary" className="text-xs">
                    RM only
                  </Badge>
                )}
              </div>
              <div>
                <p className="text-base font-medium group-hover:text-brand-800">{c.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{c.description}</p>
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
