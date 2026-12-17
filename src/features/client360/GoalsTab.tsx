import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { useState } from 'react'
import { Calculator, Lock, Pencil, Plus } from 'lucide-react'
import { goalsOf, modelById } from '@/api/customers'
import { Button } from '@/components/ui/button'
import { formatCompactINR, formatYearsMonths } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { ReserveStatus } from '@/types/cash'
import { GOAL_LABEL, isCashReserve, type Goal } from '@/types/engagement'
import { GoalDialog } from './GoalDialog'
import type { ClientCtx } from './Client360'
import { Empty, Section } from './bits'
import { goalProgress, INFLATION } from './goalMath'

export function GoalsTab({ client, summary, now, goTo }: ClientCtx) {
  const goals = goalsOf(client.id)
  const [editing, setEditing] = useState<Goal | 'new' | null>(null)
  const dialog = editing && <GoalDialog client={client} goal={editing === 'new' ? undefined : editing} now={now} onClose={() => setEditing(null)} />
  if (goals.length === 0)
    return (
      <Section title="Goals">
        <Empty>{client.name.split(' ')[0]} hasn’t set any goals. Goals make proposals easier to explain: add one with them on your next call.</Empty>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setEditing('new')}>
            <Plus />
            Add a goal
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link to="/tools/calculators/goal">
              <Calculator />
              Goal planner
            </Link>
          </Button>
        </div>
        {dialog}
      </Section>
    )
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Goals the client set in the app, and ones you set up with them. Targets grow with inflation ({INFLATION}% unless set) to the date.</p>
        <Button size="sm" onClick={() => setEditing('new')}>
          <Plus />
          Add a goal
        </Button>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {summary.cash.reserves.map((r) => (
          <ReserveCard key={r.goal.id} r={r} onEdit={() => setEditing(r.goal)} onSeeCash={() => goTo('cash')} />
        ))}
        {goals.filter((g) => !isCashReserve(g)).map((g) => {
          const p = goalProgress(g, now)
          const model = g.modelId ? modelById(g.modelId) : undefined
          return (
            <Section
              key={g.id}
              title={g.name}
              description={`${GOAL_LABEL[g.kind]} · by ${format(parseISO(g.targetDate), 'MMM yyyy')} (${formatYearsMonths(p.months)}) · ${g.setBy === 'rm' ? 'set up by you' : 'set by the client'}`}
              action={
                <Button size="sm" variant="ghost" onClick={() => setEditing(g)}>
                  <Pencil />
                  Edit
                </Button>
              }
            >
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
      {dialog}
    </div>
  )
}

/** A Cash Reserve: how much to keep liquid, and whether their cash covers it. There's nothing to grow or invest. */
function ReserveCard({ r, onEdit, onSeeCash }: { r: ReserveStatus; onEdit: () => void; onSeeCash: () => void }) {
  const { goal: g, covered, short } = r
  return (
    <Section
      title={g.name}
      description={`${g.name === GOAL_LABEL[g.kind] ? 'Review by' : `${GOAL_LABEL[g.kind]} · review by`} ${format(parseISO(g.targetDate), 'd MMM yyyy')} · ${g.setBy === 'rm' ? 'set up by you' : 'set by the client'}`}
      action={
        <Button size="sm" variant="ghost" onClick={onEdit}>
          <Pencil />
          Edit
        </Button>
      }
    >
      <div className="space-y-3 text-sm">
        <div>
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{formatCompactINR(covered)} covered by their cash</span>
            <span>Keep {formatCompactINR(g.target)}</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
            <div className={cn('h-full rounded-full', short > 0 ? 'bg-caution-600' : 'bg-positive-700')} style={{ width: `${Math.min(100, (covered / (g.target || 1)) * 100)}%` }} />
          </div>
        </div>
        {g.purpose && (
          <div>
            <p className="text-xs text-muted-foreground">What it’s for</p>
            <p className="font-medium">{g.purpose}</p>
          </div>
        )}
        {short > 0 ? (
          <p className="rounded-md bg-caution-100 px-3 py-2 text-xs text-caution-1000">Short by {formatCompactINR(short)}. Keep new money in cash or a liquid fund until it’s covered.</p>
        ) : (
          <p className="flex items-start gap-1.5 rounded-md bg-positive-100 px-3 py-2 text-xs text-positive-900">
            <Lock className="mt-px size-3.5 shrink-0" aria-hidden />
            Covered. Don’t withdraw or invest this part of their cash.
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">Left out of model portfolios and SIP plans</span>
          <Button size="sm" variant="outline" onClick={onSeeCash}>
            See their cash
          </Button>
        </div>
      </div>
    </Section>
  )
}
