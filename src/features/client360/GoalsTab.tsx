import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { Calculator } from 'lucide-react'
import { goalsOf, modelById } from '@/api/customers'
import { Button } from '@/components/ui/button'
import { formatCompactINR, formatYearsMonths } from '@/lib/format'
import { cn } from '@/lib/utils'
import { GOAL_LABEL } from '@/types/engagement'
import type { ClientCtx } from './Client360'
import { Empty, Section } from './bits'
import { goalProgress, INFLATION } from './goalMath'

export function GoalsTab({ client, now, goTo }: ClientCtx) {
  const goals = goalsOf(client.id)
  if (goals.length === 0)
    return (
      <Section title="Goals">
        <Empty>{client.name.split(' ')[0]} hasn’t set any goals in the app. Goals make proposals easier to explain: try the goal planner on your next call.</Empty>
        <Button asChild size="sm" variant="outline" className="mt-3">
          <Link to="/tools/calculators/goal">
            <Calculator />
            Goal planner
          </Link>
        </Button>
      </Section>
    )
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Set by the client in the app. Targets grow at {INFLATION}% inflation to the target date.</p>
      <div className="grid gap-4 md:grid-cols-2">
        {goals.map((g) => {
          const p = goalProgress(g, now)
          const model = g.modelId ? modelById(g.modelId) : undefined
          return (
            <Section key={g.id} title={g.name} description={`${GOAL_LABEL[g.kind]} · by ${format(parseISO(g.targetDate), 'MMM yyyy')} (${formatYearsMonths(p.months)})`}>
              <div className="space-y-3 text-sm">
                <div>
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>On course for {formatCompactINR(p.projected)}</span>
                    <span>Needs {formatCompactINR(p.needed)}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                    <div className={cn('h-full rounded-full', p.onTrack ? 'bg-positive-700' : 'bg-caution-600')} style={{ width: `${Math.min(100, p.fundedPct)}%` }} />
                  </div>
                </div>
                <dl className="grid grid-cols-3 gap-2">
                  <div>
                    <dt className="text-xs text-muted-foreground">Set aside</dt>
                    <dd className="font-medium tabular-nums">{formatCompactINR(g.current)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">SIP now</dt>
                    <dd className="font-medium tabular-nums">{g.monthlySip ? formatCompactINR(g.monthlySip) : '–'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Target today</dt>
                    <dd className="font-medium tabular-nums">{formatCompactINR(g.target)}</dd>
                  </div>
                </dl>
                {p.onTrack ? (
                  <p className="rounded-md bg-positive-100 px-3 py-2 text-xs text-positive-900">On track at {g.expectedReturn}% a year.</p>
                ) : (
                  <p className="rounded-md bg-caution-100 px-3 py-2 text-xs text-caution-1000">
                    Short by {formatCompactINR(p.shortfall)}. A SIP of about {formatCompactINR(Math.ceil(p.sipNeeded / 1000) * 1000)} a month would close the gap.
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">{model ? `Follows ${model.name}` : 'No model attached'}</span>
                  <Button size="sm" variant="outline" onClick={() => goTo('products')}>
                    Send a plan for it
                  </Button>
                </div>
              </div>
            </Section>
          )
        })}
      </div>
    </div>
  )
}
