import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/shared/PageHeader'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { CALC_GROUPS, CALCULATORS, TONE_CLASSES, type CalcGroup } from '@/features/tools/calculators/registry'

type Filter = 'all' | 'rm' | CalcGroup

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  ...CALC_GROUPS.map((g) => ({ id: g.id as Filter, label: g.label })),
  { id: 'rm', label: 'RM only' },
]

const matches = (f: Filter) => (c: (typeof CALCULATORS)[number]) =>
  f === 'all' ? true : f === 'rm' ? !!c.rmOnly : c.group === f

/** Flat grid: one click to any calculator, since RMs often open them mid-call. */
export function CalculatorsPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('group')
  const filter: Filter = FILTERS.some((f) => f.id === raw) ? (raw as Filter) : 'all'
  const shown = CALCULATORS.filter(matches(filter))

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Calculators"
        description="The Billions app’s calculators with the same numbers, plus goal, delay and tax tools for RMs."
      />

      {/* The filter lives in the URL so it survives a refresh and the back button */}
      <div role="tablist" aria-label="Filter calculators" className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const count = CALCULATORS.filter(matches(f.id)).length
          const active = f.id === filter
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setParams(f.id === 'all' ? {} : { group: f.id }, { replace: true })}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-foreground hover:border-brand-300 hover:bg-brand-50',
              )}
            >
              {f.label}
              <span
                className={cn(
                  'rounded-full px-1.5 text-xs tabular-nums',
                  active ? 'bg-primary-foreground/20' : 'bg-muted text-muted-foreground',
                )}
              >
                {count}
              </span>
            </button>
          )
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {shown.map((c) => {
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
