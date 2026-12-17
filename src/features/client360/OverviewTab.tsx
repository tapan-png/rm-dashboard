import { useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, format, formatDistanceToNowStrict, parseISO } from 'date-fns'
import { ArrowRight, Bell, Copy, Loader2, Lock } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { activityOf, callRequestsOf, planGoalsOf, proposalsOf, incompleteFlowsOf, markCallBooked, nudgesOf, sendNudge, NUDGE_TEXT, type NudgeKind } from '@/api/customers'
import type { CallRequest, IncompleteFlow } from '@/mocks/appFlows'
import { pendingProposalOf, pendingRebalancesOf, type ClientRebalance } from '@/api/rebalanceStatus'
import { applicationsOf, linkExpired } from '@/api/onboarding'
import { productById } from '@/api/orders'
import { remindersBetween } from '@/api/reminders'
import { Button } from '@/components/ui/button'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { formatCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { StateBadge } from '@/features/onboarding/OnboardingBits'
import { APPLICATION_LABEL, APPLICATION_STEPS, stateOf } from '@/types/onboarding'
import { FLAG_STYLE } from '@/features/customers/CustomerBits'
import { FLAG_LABEL, FLAG_TONE, FAMILY, nudgesFor, regularElsewhere, type FlagId } from '@/features/customers/insights'
import type { ClientCtx, TabId } from './Client360'
import { Empty, Section } from './bits'
import { RemindButton } from './RemindButton'
import { goalProgress } from './goalMath'
import { talkingPoints, type TalkingTopic } from './talkingPoints'

/** What each flag means for this client, and the quickest way to act on it */
function flagAction(flag: FlagId, ctx: ClientCtx): { text: string; tab?: TabId; nudge?: NudgeKind; schedule?: boolean } {
  const s = ctx.summary
  const first = ctx.client.name.split(' ')[0]
  switch (flag) {
    case 'call-request':
    case 'stuck':
    case 'rebalance-pending':
    case 'proposal-pending':
      return { text: '' }
    case 'regular-funds': {
      const r = regularElsewhere(ctx.portfolio.holdings)
      return { text: `${r.length} regular-plan ${r.length === 1 ? 'fund' : 'funds'} (${formatCompactINR(r.reduce((x, h) => x + h.value, 0))}) through other distributors. Move them to Billions’ ARN.`, tab: 'products' }
    }
    case 'new':
      return { text: `Assigned to you ${formatDistanceToNowStrict(parseISO(ctx.client.assignedAt), { addSuffix: true })}. Introduce yourself.`, schedule: true }
    case 'overdue':
      return { text: `No contact for ${s.daysSinceContact} days.`, schedule: true }
    case 'not-tracking':
      return { text: `${first} hasn’t linked their accounts, so you only see what’s with Billions.`, nudge: 'track-assets' }
    case 'consent':
      return { text: 'An Account Aggregator consent expired; those values are out of date.', nudge: 'renew-consent' }
    case 'failed-sip':
      return { text: 'A SIP debit failed. Check the balance or the mandate.', tab: 'orders' }
    case 'idle-cash':
      return { text: `${formatCompactINR(s.idleCash)} is sitting in savings accounts${s.reservedInBank ? `, on top of the ${formatCompactINR(s.reservedInBank)} kept as a Cash Reserve` : ''}.`, tab: 'cash' }
    case 'fd-maturing':
      return { text: `${formatCompactINR(s.maturingSoon)} in FDs matures in the next 30 days.`, tab: 'products' }
    case 'concentrated':
      return { text: 'One holding is a large share of their money.', tab: 'analysis' }
    case 'lagging':
      return { text: 'Some funds trail their benchmark or are on the house view’s sell list.', tab: 'analysis' }
    case 'kyc':
      return { text: ctx.client.kyc === 'pending' ? 'KYC isn’t complete; nothing can be invested.' : 'KYC expires soon.', nudge: 'finish-kyc' }
    case 'redeem':
      return { text: `${first} looked at redeeming. Call before the money leaves.`, tab: 'activity' }
    case 'interest':
      return { text: 'Showing interest in the app.', tab: 'activity' }
  }
}

export function OverviewTab(ctx: ClientCtx) {
  const { client, portfolio, summary, now, goTo } = ctx
  const nudges = nudgesFor(summary, portfolio.holdings)
  const activity = activityOf(client.id).slice(0, 5)
  const goals = planGoalsOf(client.id)
  // Account openings and PMS investments under way; ones stuck in the app are already a flag
  const flows = new Set(incompleteFlowsOf(client.id).map((f) => f.id))
  const applications = applicationsOf(client.id).filter((a) => !flows.has(a.id) && !['done', 'withdrawn'].includes(stateOf(a)))
  const dates = remindersBetween(now, addDays(now, 60)).filter((r) => r.clientId === client.id)

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {client.stage === 'app' && (
          <button type="button" onClick={() => goTo('products')} className="flex w-full items-center gap-3 rounded-xl border border-brand-200 bg-brand-50 p-4 text-left hover:bg-brand-100">
            <span className="min-w-0 flex-1">
              <span className="block font-medium">Get {client.name.split(' ')[0]} started</span>
              <span className="block text-sm text-muted-foreground">Set up their model portfolio: move their regular funds to Billions, risk profile, goals, how much to invest, then the plan.</span>
            </span>
            <ArrowRight className="size-5 text-brand-700" />
          </button>
        )}
        <Section title="To act on" description="Worked out from their holdings, SIPs and what they do in the app.">
          {summary.flags.length === 0 && applications.length === 0 ? (
            <Empty>Nothing needs you right now.</Empty>
          ) : (
            <ul className="divide-y">
              {applications.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <StateBadge application={a} />
                  <span className="min-w-0 flex-1 text-sm">
                    {a.productId ? `${formatCompactINR(a.amount ?? 0)} in ${productById(a.productId)?.name}` : `${APPLICATION_LABEL[a.type]}${a.holder ? ` for ${a.holder}` : ''}`}
                    <span className={cn('block text-xs', a.blocker || linkExpired(a, now) ? 'text-destructive' : 'text-muted-foreground')}>
                      {a.blocker || (linkExpired(a, now) ? 'The link expired before they finished. ' : '')}
                      {!a.blocker && `Now: ${APPLICATION_STEPS[a.type][a.step].label}`}
                    </span>
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => ctx.openApp(a.id)}>
                    See status
                    <ArrowRight />
                  </Button>
                </li>
              ))}
              {summary.flags.map((f) =>
                f === 'stuck' ? (
                  incompleteFlowsOf(client.id).map((fl) => <FlowRow key={fl.id} flow={fl} ctx={ctx} />)
                ) : f === 'call-request' ? (
                  callRequestsOf(client.id).map((r) => <CallRequestRow key={r.id} req={r} ctx={ctx} />)
                ) : f === 'rebalance-pending' ? (
                  pendingRebalancesOf(client.id, now).map((r) => <RebalanceWaitingRow key={r.eventId} r={r} ctx={ctx} />)
                ) : f === 'proposal-pending' ? (
                  <ProposalWaitingRow key={f} ctx={ctx} />
                ) : (
                  <FlagRow key={f} flag={f} ctx={ctx} />
                ),
              )}
            </ul>
          )}
        </Section>

        <TalkingPoints ctx={ctx} goals={goals} dates={dates} />

        <Section title="Value over 12 months" description="With Billions and external assets, at each month end.">
          {portfolio.history.length && (summary.billions || summary.external) ? <TrendChart ctx={ctx} /> : <Empty>No history yet.</Empty>}
        </Section>
      </div>

      <div className="space-y-4">
        <Section title="Suggest next" action={<Button variant="link" size="sm" className="h-auto p-0" onClick={() => goTo('products')}>All products</Button>}>
          {nudges.length === 0 ? (
            <Empty>{client.kyc === 'pending' ? 'Nothing can be suggested until their KYC is complete.' : 'They hold everything that suits them.'}</Empty>
          ) : (
            <ul className="space-y-2">
              {nudges.map((n) => (
                <li key={n.family}>
                  <button type="button" onClick={() => goTo('products')} className="w-full rounded-lg border p-3 text-left hover:bg-muted/50">
                    <span className="flex items-center justify-between gap-2 text-sm font-medium">
                      {n.title}
                      <span className="rounded bg-muted px-1.5 py-px text-xs font-normal">{FAMILY[n.family].short}</span>
                    </span>
                    <span className="mt-1 block text-xs text-muted-foreground">{n.why}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="In the app" action={<Button variant="link" size="sm" className="h-auto p-0" onClick={() => goTo('activity')}>All activity</Button>}>
          {activity.length === 0 ? (
            <Empty>No recent activity.</Empty>
          ) : (
            <ul className="space-y-2.5">
              {activity.map((a) => (
                <li key={a.id} className="flex gap-2 text-sm">
                  <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', a.signal === 'risk' ? 'bg-negative-700' : a.signal === 'interest' ? 'bg-positive-700' : 'bg-muted-foreground/40')} />
                  <span className="min-w-0">
                    {a.text}
                    <span className="block text-xs text-muted-foreground">{formatDistanceToNowStrict(parseISO(a.at), { addSuffix: true })}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Goals" action={<Button variant="link" size="sm" className="h-auto p-0" onClick={() => goTo('goals')}>Details</Button>}>
          {goals.length === 0 && summary.cash.reserves.length === 0 ? (
            <Empty>No goals set in the app.</Empty>
          ) : (
            <ul className="space-y-3">
              {summary.cash.reserves.map((r) => (
                <li key={r.goal.id} className="text-sm">
                  <span className="flex justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Lock className="size-3.5 shrink-0 text-caution-1000" aria-hidden />
                      <span className="truncate">{r.goal.name}</span>
                    </span>
                    <span className={cn('shrink-0 text-xs', r.short ? 'text-negative-800' : 'text-positive-800')}>{r.short ? `Short by ${formatCompactINR(r.short)}` : 'Covered'}</span>
                  </span>
                  <span className="block text-xs text-muted-foreground">Keep {formatCompactINR(r.goal.target)} in cash</span>
                </li>
              ))}
              {goals.map((g) => {
                const p = goalProgress(g, now)
                return (
                  <li key={g.id} className="text-sm">
                    <span className="flex justify-between gap-2">
                      <span className="truncate">{g.name}</span>
                      <span className={cn('shrink-0 text-xs', p.onTrack ? 'text-positive-800' : 'text-negative-800')}>{p.onTrack ? 'On track' : `Short by ${formatCompactINR(p.shortfall)}`}</span>
                    </span>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted">
                      <span className={cn('block h-full rounded-full', p.onTrack ? 'bg-positive-700' : 'bg-caution-600')} style={{ width: `${Math.min(100, p.fundedPct)}%` }} />
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </Section>

        <Section title="Coming up">
          {dates.length === 0 ? (
            <Empty>No dates in the next 60 days.</Empty>
          ) : (
            <ul className="space-y-2 text-sm">
              {dates.slice(0, 5).map((r) => (
                <li key={r.id} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">{r.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{format(parseISO(r.date), 'd MMM')}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  )
}

function FlagRow({ flag, ctx }: { flag: FlagId; ctx: ClientCtx }) {
  const a = flagAction(flag, ctx)
  const [busy, setBusy] = useState(false)
  const sent = a.nudge && nudgesOf(ctx.client.id).some((n) => n.kind === a.nudge)
  const nudge = async () => {
    setBusy(true)
    try {
      await sendNudge(ctx.client.id, a.nudge!)
      toast.success(`Sent “${NUDGE_TEXT[a.nudge!]}” to ${ctx.client.name.split(' ')[0]}’s app.`)
    } catch {
      toast.error('Couldn’t send that. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <li className="flex flex-wrap items-center gap-3 py-2.5 first:pt-0 last:pb-0">
      <span className={cn('rounded px-1.5 py-px text-xs', FLAG_STYLE[FLAG_TONE[flag]])}>{FLAG_LABEL[flag]}</span>
      <span className="min-w-0 flex-1 text-sm">{a.text}</span>
      {a.nudge &&
        (sent ? (
          <span className="text-xs text-muted-foreground">Nudge sent</span>
        ) : (
          <Button size="sm" variant="outline" onClick={nudge} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Bell />}
            Nudge in the app
          </Button>
        ))}
      {a.schedule && (
        <Button size="sm" variant="outline" asChild>
          <Link to={`/calendar?with=${ctx.client.id}&title=${encodeURIComponent(flag === 'new' ? 'Intro call' : 'Catch-up call')}`}>Schedule a call</Link>
        </Button>
      )}
      {a.tab && (
        <Button size="sm" variant="ghost" onClick={() => ctx.goTo(a.tab!)}>
          See
          <ArrowRight />
        </Button>
      )}
    </li>
  )
}

const daysText = (n: number) => (n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`)

/** A rebalance from Billions Products › MF Portfolio that reached their app and isn't approved yet */
function RebalanceWaitingRow({ r, ctx }: { r: ClientRebalance; ctx: ClientCtx }) {
  return (
    <li className="flex flex-wrap items-center gap-3 py-2.5 first:pt-0 last:pb-0">
      <span className={cn('rounded px-1.5 py-px text-xs', FLAG_STYLE[FLAG_TONE['rebalance-pending']])}>{FLAG_LABEL['rebalance-pending']}</span>
      <span className="min-w-0 flex-1 text-sm">
        Rebalance <span className="font-mono text-xs">{r.ref}</span> sent {daysText(r.daysPending)}, not approved yet.
        <span className="block text-xs text-muted-foreground">{r.title}</span>
      </span>
      <RemindButton clientId={ctx.client.id} refId={r.ref} first={ctx.client.name.split(' ')[0]} what="approve the rebalance" />
      <Button size="sm" variant="ghost" onClick={() => ctx.goTo('products')}>
        See
        <ArrowRight />
      </Button>
    </li>
  )
}

/** A tailored proposal they were sent and haven't accepted */
function ProposalWaitingRow({ ctx }: { ctx: ClientCtx }) {
  const w = pendingProposalOf(ctx.client.id, ctx.now)
  if (!w) return null
  const p = w.proposal
  return (
    <li className="flex flex-wrap items-center gap-3 py-2.5 first:pt-0 last:pb-0">
      <span className={cn('rounded px-1.5 py-px text-xs', FLAG_STYLE[FLAG_TONE['proposal-pending']])}>{FLAG_LABEL['proposal-pending']}</span>
      <span className="min-w-0 flex-1 text-sm">
        {w.isChange ? 'Change to their model portfolio' : 'Tailored proposal'} <span className="font-mono text-xs">{p.ref}</span> sent {daysText(w.daysSinceSent)}
        {w.opened ? `, opened${p.viewedAt ? ` ${format(parseISO(p.viewedAt), 'd MMM')}` : ''} but not accepted.` : ', not opened yet.'}
        {p.expiresAt && <span className="block text-xs text-muted-foreground">Expires {format(parseISO(p.expiresAt), 'd MMM')}</span>}
      </span>
      <RemindButton clientId={ctx.client.id} refId={p.ref} first={ctx.client.name.split(' ')[0]} what="review the proposal" />
      <Button size="sm" variant="ghost" onClick={() => ctx.goTo('products')}>
        See
        <ArrowRight />
      </Button>
    </li>
  )
}

/** Something they started in the app and stopped partway, with the steps */
function FlowRow({ flow, ctx }: { flow: IncompleteFlow; ctx: ClientCtx }) {
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(() => nudgesOf(ctx.client.id).some((n) => n.kind === 'finish-flow'))
  return (
    <li className="space-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-3">
        <span className={cn('rounded px-1.5 py-px text-xs', FLAG_STYLE.warn)}>Stuck in the app</span>
        <span className="min-w-0 flex-1 text-sm">
          <b className="font-medium">{flow.title}</b>
          {flow.amount ? ` · ${formatCompactINR(flow.amount)}` : ''}
          <span className="block text-xs text-muted-foreground">
            {flow.blocker} · since {formatDistanceToNowStrict(parseISO(flow.since), { addSuffix: true })}
          </span>
        </span>
        {sent ? (
          <span className="text-xs text-muted-foreground">Nudge sent</span>
        ) : (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              await sendNudge(ctx.client.id, 'finish-flow')
              setSent(true)
              setBusy(false)
              toast.success(`Reminded ${ctx.client.name.split(' ')[0]} to pick up where they left off.`)
            }}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Bell />}
            Nudge to finish
          </Button>
        )}
        <Button size="sm" variant="outline" asChild>
          <a href={`tel:+91${ctx.client.mobile}`}>Call to help</a>
        </Button>
      </div>
      <ol className="flex flex-wrap items-center gap-1 text-xs" aria-label="Steps">
        {flow.steps.map((st, i) => (
          <li key={st} className="flex items-center gap-1">
            <span
              className={cn(
                'rounded-full px-2 py-0.5',
                i < flow.at && 'bg-positive-100 text-positive-900',
                i === flow.at && 'bg-caution-100 font-medium text-caution-1000 ring-1 ring-caution-600',
                i > flow.at && 'bg-muted text-muted-foreground',
              )}
            >
              {st}
            </span>
            {i < flow.steps.length - 1 && <span className="text-muted-foreground">›</span>}
          </li>
        ))}
      </ol>
    </li>
  )
}

/** A call the customer asked for in the app */
function CallRequestRow({ req, ctx }: { req: CallRequest; ctx: ClientCtx }) {
  const at = parseISO(req.preferred)
  return (
    <li className="flex flex-wrap items-center gap-3 py-2.5 first:pt-0 last:pb-0">
      <span className={cn('rounded px-1.5 py-px text-xs', FLAG_STYLE.good)}>Booked a call in the app</span>
      <span className="min-w-0 flex-1 text-sm">
        {req.topic}
        <span className="block text-xs text-muted-foreground">
          Booked {formatDistanceToNowStrict(parseISO(req.requestedAt), { addSuffix: true })} for {format(at, 'EEE d MMM, h:mm a')} · 30-minute {req.channel === 'video' ? 'video call' : 'phone call'} · waiting for your invite
        </span>
      </span>
      <Button size="sm" asChild>
        <Link to={`/calendar?with=${ctx.client.id}&title=${encodeURIComponent(req.topic)}&at=${encodeURIComponent(req.preferred)}`} onClick={() => markCallBooked(req.id)}>
          Confirm and send invite
        </Link>
      </Button>
    </li>
  )
}

const chartConfig: ChartConfig = {
  billions: { label: 'With Billions', color: 'var(--chart-1)' },
  external: { label: 'External', color: 'var(--chart-2)' },
}

function TrendChart({ ctx }: { ctx: ClientCtx }) {
  const data = ctx.portfolio.history.map((p) => ({ ...p, label: format(parseISO(p.month + '-01'), 'MMM yy') }))
  return (
    <ChartContainer config={chartConfig} className="h-56 w-full">
      <AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} fontSize={12} />
        <YAxis tickLine={false} axisLine={false} width={56} fontSize={12} tickFormatter={(v: number) => formatCompactINR(v).replace('₹', '')} />
        <ChartTooltip
          content={
            <ChartTooltipContent
              formatter={(value, name, item) => (
                <div className="flex w-full items-center justify-between gap-4">
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <span className="size-2.5 rounded-[2px]" style={{ background: item.color }} />
                    {chartConfig[String(name)]?.label}
                  </span>
                  <span className="font-medium tabular-nums text-foreground">{formatCompactINR(Number(value))}</span>
                </div>
              )}
            />
          }
        />
        <Area dataKey="external" stackId="a" type="monotone" fill="var(--color-external)" stroke="var(--color-external)" fillOpacity={0.35} />
        <Area dataKey="billions" stackId="a" type="monotone" fill="var(--color-billions)" stroke="var(--color-billions)" fillOpacity={0.5} />
      </AreaChart>
    </ChartContainer>
  )
}

const TOPIC_STYLE: Record<TalkingTopic, string> = {
  Personal: 'bg-brand-100 text-brand-800',
  Portfolio: 'bg-muted text-foreground',
  Tax: 'bg-positive-100 text-positive-900',
  Goals: 'bg-caution-100 text-caution-1000',
  'Market view': 'bg-muted text-foreground',
  'In the app': 'bg-brand-100 text-brand-800',
  Cash: 'bg-caution-100 text-caution-1000',
  Proposal: 'bg-brand-100 text-brand-800',
}

/** What to bring up on the next call, written from their data */
function TalkingPoints({ ctx, goals, dates }: { ctx: ClientCtx; goals: ReturnType<typeof planGoalsOf>; dates: ReturnType<typeof remindersBetween> }) {
  const points = talkingPoints(ctx, { goals, activity: activityOf(ctx.client.id), dates, proposals: proposalsOf(ctx.client.id) })
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(points.map((p) => `• ${p.topic}: ${p.text}`).join('\n'))
      toast.success('Talking points copied.')
    } catch {
      toast.error('Couldn’t copy. Select the text instead.')
    }
  }
  return (
    <Section
      title="Talking points"
      description="For your next call, from their portfolio, goals, app activity and dates."
      action={
        points.length > 0 && (
          <Button variant="ghost" size="sm" onClick={copy}>
            <Copy />
            Copy
          </Button>
        )
      }
    >
      {points.length === 0 ? (
        <Empty>Nothing in particular. Ask how they are and what’s coming up for them.</Empty>
      ) : (
        <ul className="divide-y">
          {points.map((p, i) => (
            <li key={i} className="flex items-start gap-3 py-2.5 text-sm">
              <span className={cn('mt-0.5 w-24 shrink-0 rounded px-1.5 py-px text-center text-xs', TOPIC_STYLE[p.topic])}>{p.topic}</span>
              <span className="min-w-0 flex-1">{p.text}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}
