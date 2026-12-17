import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ArrowDownToLine, CalendarClock, Link2, Plus, PlusCircle, Target, Unlink, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import { planGoalsOf, modelById, preferencesOf, proposalsOf } from '@/api/customers'
import { activeSwps, modelPortfolioOf, removeGoalFromPortfolio, type ClientModelPortfolio } from '@/api/modelPortfolio'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatCompactINR, ordinal } from '@/lib/format'
import { cn } from '@/lib/utils'
import { productName } from '@/mocks/engagement'
import { PRODUCTS } from '@/mocks/products'
import type { Goal } from '@/types/engagement'
import type { ClientCtx } from '../Client360'
import { GoalDialog } from '../GoalDialog'
import { goalProgress } from '../goalMath'
import { preferenceChips, preferenceConflicts } from '../preferences'
import { TailorDialog } from '../TailorDialog'
import { Section } from '../bits'
import { AddGoalDialog, MoneyDialog, type MoneyMode } from './PortfolioDialogs'
import { ProposalRow } from './ProposalRow'
import { RebalanceBanner } from './RebalanceBanner'
import { SetupSteps } from './SetupSteps'

/**
 * Goals as the portfolio funds them: each gets a share of its value and SIP in
 * proportion to its target (or what was already set aside, if more).
 */
export function fundedGoals(goals: Goal[], pf: Pick<ClientModelPortfolio, 'value' | 'sip'>): Goal[] {
  const total = goals.reduce((s, g) => s + g.target, 0) || 1
  return goals.map((g) => ({ ...g, current: Math.max(g.current, (pf.value * g.target) / total), monthlySip: (pf.sip * g.target) / total }))
}

/** The monthly SIP all the portfolio's goals need together, on top of what the portfolio already holds for each */
export function sipNeededFor(goals: Goal[], now: Date) {
  return Math.ceil(goals.reduce((s, g) => s + goalProgress({ ...g, monthlySip: 0 }, now).sipNeeded, 0) / 1000) * 1000
}

/**
 * The client's one model portfolio. Before they have it, the setup steps;
 * after, its goals, SIP, lump sums and withdrawals.
 */
export function ModelPortfolioSection({ ctx }: { ctx: ClientCtx }) {
  const [, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const pf = modelPortfolioOf(ctx.client.id)
  const proposals = proposalsOf(ctx.client.id)
  return (
    <Section title="Model portfolio" description="Billions Allocate: one portfolio for all their goals, built from mutual funds and SIFs. Every change goes to their app to approve.">
      {pf ? <Manage ctx={ctx} pf={pf} onChange={refresh} /> : <SetupSteps {...ctx} />}
      {proposals.length > (pf ? 0 : 1) && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-medium">Proposals ({proposals.length})</summary>
          <ul className="mt-2 space-y-2">
            {proposals.map((p) => (
              <ProposalRow key={p.id} p={p} onChange={refresh} />
            ))}
          </ul>
        </details>
      )}
    </Section>
  )
}

function Manage({ ctx, pf, onChange }: { ctx: ClientCtx; pf: ClientModelPortfolio; onChange: () => void }) {
  const { client, now } = ctx
  const [money, setMoney] = useState<{ mode: MoneyMode; amount?: number; goalId?: string } | null>(null)
  const [addingGoal, setAddingGoal] = useState(false)
  const [newGoal, setNewGoal] = useState(false)
  const [tailoring, setTailoring] = useState(false)
  const model = modelById(pf.modelId)
  const allGoals = planGoalsOf(client.id)
  const goals = fundedGoals(
    allGoals.filter((g) => pf.goalIds.includes(g.id)),
    pf,
  )
  const needed = sipNeededFor(goals, now)
  const gain = pf.value - pf.invested
  const prefs = preferencesOf(client.id)
  const chips = preferenceChips(prefs)
  const first = client.name.split(' ')[0]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-baseline gap-2 text-lg font-semibold">
            {model?.name}
            <Link to={`/billions-products/mf-portfolio?tab=models&model=${pf.modelId}`} className="text-xs font-normal text-brand-800 hover:underline">
              View model
            </Link>
          </p>
          <p className="text-xs text-muted-foreground">
            {model?.riskLevel ? `Risk ${model.riskLevel} of 6 · ` : ''}{model?.horizon} · started {format(parseISO(pf.startedAt), 'd MMM yyyy')} · {pf.lines.length} funds
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setMoney({ mode: 'lumpsum' })}>
            <PlusCircle />
            Add lump sum
          </Button>
          <Button size="sm" variant="outline" onClick={() => setMoney({ mode: 'sip' })}>
            <CalendarClock />
            {pf.sip ? 'Change SIP' : 'Set up SIP'}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setMoney({ mode: 'withdraw' })}>
            <ArrowDownToLine />
            Withdraw
          </Button>
          <Button size="sm" variant="outline" onClick={() => setTailoring(true)}>
            <Wand2 />
            Change the mix
          </Button>
        </div>
      </div>

      <RebalanceBanner clientId={client.id} first={first} now={now} onChange={onChange} />

      <dl className="grid grid-cols-2 gap-3 rounded-lg bg-brand-50 p-4 sm:grid-cols-4">
        <Stat label="Value" value={formatCompactINR(pf.value)} />
        <Stat label="Invested" value={formatCompactINR(pf.invested)} />
        <Stat label="Gain" value={gain === 0 ? '₹0' : <span className={gain > 0 ? 'text-positive-800' : 'text-negative-800'}>{`${gain > 0 ? '+' : '−'}${formatCompactINR(Math.abs(gain))}`}</span>} />
        <Stat label="Monthly SIP" value={pf.sip ? `${formatCompactINR(pf.sip)} · ${ordinal(pf.sipDay)}` : 'None'} />
        {activeSwps(pf, now).map((w) => (
          <div key={w.id} className="col-span-full flex items-center gap-2 text-xs text-muted-foreground">
            <ArrowDownToLine className="size-3.5 text-brand-700" />
            <span>
              <span className="font-medium text-foreground tabular-nums">SWP {formatCompactINR(w.monthly)} a month</span> on the {ordinal(w.day)}, {format(parseISO(w.startDate), 'MMM yyyy')} till {format(parseISO(w.endDate), 'MMM yyyy')}
              {w.goalId ? ` · for ${allGoals.find((g) => g.id === w.goalId)?.name ?? 'a goal'}` : ''}
            </span>
          </div>
        ))}
      </dl>

      {chips.length > 0 && (
        <p className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">Their preferences:</span>
          {chips.map((c) => (
            <Badge key={c} variant="secondary" className="font-normal">
              {c}
            </Badge>
          ))}
          <button type="button" onClick={() => ctx.goTo('profile')} className="text-brand-800 hover:underline">
            Edit
          </button>
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 text-sm font-medium">Funds</h3>
          <ul className="divide-y rounded-lg border text-sm">
            {pf.lines.map((l) => {
              const p = PRODUCTS.find((x) => x.id === l.productId)
              const against = p ? preferenceConflicts(p, prefs) : []
              return (
                <li key={l.productId} className="flex items-center gap-3 px-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{productName(l.productId)}</span>
                    {against.length > 0 && <span className="text-xs text-negative-800">Against their preferences: {against.join(', ')}</span>}
                  </span>
                  <span className="tabular-nums">{l.weight}%</span>
                  <span className="w-20 text-right text-muted-foreground tabular-nums">{formatCompactINR((pf.value * l.weight) / 100)}</span>
                </li>
              )
            })}
          </ul>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium">Goals in this portfolio</h3>
            <Button size="sm" variant="ghost" onClick={() => setAddingGoal(true)}>
              <Plus />
              Add a goal
            </Button>
          </div>
          {goals.length === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">No goals linked yet. Add one so the plan knows what it’s for.</p>
          ) : (
            <ul className="space-y-2">
              {goals.map((g) => {
                const p = goalProgress(g, now)
                return (
                  <li key={g.id} className="rounded-lg border p-3 text-sm">
                    <div className="flex items-start gap-2">
                      <Target className="mt-0.5 size-4 shrink-0 text-brand-700" />
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{g.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          {formatCompactINR(g.target)} in today’s money by {format(parseISO(g.targetDate), 'MMM yyyy')} · needs {formatCompactINR(p.needed)} then
                        </span>
                      </span>
                      <span className={cn('shrink-0 text-xs', p.onTrack ? 'text-positive-800' : 'text-caution-1000')}>{p.onTrack ? 'On track' : `Short by ${formatCompactINR(p.shortfall)}`}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      <Button size="sm" variant="ghost" className="h-7" onClick={() => setMoney({ mode: 'withdraw', goalId: g.id })}>
                        <ArrowDownToLine />
                        Withdraw for it
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-muted-foreground"
                        onClick={async () => {
                          await removeGoalFromPortfolio(client.id, g)
                          toast.success(`${g.name} taken out of the portfolio. The goal itself stays.`)
                          onChange()
                        }}
                      >
                        <Unlink />
                        Take out
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          {goals.length > 0 && (
            <div className={cn('mt-2 rounded-lg px-3 py-2 text-xs', needed > pf.sip * 1.05 ? 'bg-caution-100 text-caution-1000' : 'bg-positive-100 text-positive-900')}>
              {needed > pf.sip * 1.05 ? (
                <span className="flex flex-wrap items-center gap-2">
                  To reach {goals.length === 1 ? 'this goal' : `all ${goals.length} goals`} they need about {formatCompactINR(needed)} a month; the SIP is {pf.sip ? formatCompactINR(pf.sip) : 'not set up'}.
                  <Button size="sm" variant="outline" className="h-7 bg-card" onClick={() => setMoney({ mode: 'sip', amount: needed })}>
                    {pf.sip ? `Raise SIP to ${formatCompactINR(needed)}` : `Set up ${formatCompactINR(needed)} SIP`}
                  </Button>
                </span>
              ) : (
                `The current SIP covers ${goals.length === 1 ? 'this goal' : `all ${goals.length} goals`}.`
              )}
            </div>
          )}
        </div>
      </div>

      <details>
        <summary className="cursor-pointer text-sm font-medium">History ({pf.events.length})</summary>
        <ul className="mt-2 space-y-1 text-xs">
          {[...pf.events].reverse().map((e, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span>
                {e.text}
                {e.amount ? ` · ${formatCompactINR(e.amount)}` : ''}
              </span>
              <span className="text-muted-foreground">{format(parseISO(e.at), 'd MMM yyyy')}</span>
            </li>
          ))}
        </ul>
        <Link to="/orders/book" className="mt-2 inline-flex items-center gap-1 text-xs text-brand-800 hover:underline">
          <Link2 className="size-3" />
          Orders for this portfolio are in the order book
        </Link>
      </details>

      {money && (
        <MoneyDialog
          ctx={ctx}
          pf={pf}
          goals={goals}
          mode={money.mode}
          initialAmount={money.amount}
          initialGoalId={money.goalId}
          onClose={() => {
            setMoney(null)
            onChange()
          }}
        />
      )}
      {addingGoal && (
        <AddGoalDialog
          client={client}
          available={allGoals.filter((g) => !pf.goalIds.includes(g.id))}
          onNew={() => {
            setAddingGoal(false)
            setNewGoal(true)
          }}
          onClose={() => {
            setAddingGoal(false)
            onChange()
          }}
        />
      )}
      {newGoal && (
        <GoalDialog
          client={client}
          now={now}
          linkToPortfolio
          onClose={() => {
            setNewGoal(false)
            onChange()
          }}
        />
      )}
      {tailoring && (
        <TailorDialog
          ctx={ctx}
          initialLumpsum={0}
          initialSip={pf.sip}
          onClose={() => {
            setTailoring(false)
            onChange()
          }}
        />
      )}
      <p className="text-xs text-muted-foreground">Everything here goes to {first}’s app to approve with an OTP. Value and invested change once those orders complete; the SIP shown is the one you last set.</p>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-base font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
