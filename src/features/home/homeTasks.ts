/**
 * The RM's to-do list for the day, gathered from across the dashboard: new
 * users to onboard, calls asked for in the app, follow-ups from meeting logs,
 * clients overdue for a call, proposals waiting, KYC and failed SIP debits.
 * Each task says what, who, why, when, and the quickest way to act on it.
 * Tasks the RM adds by hand (`manual`) sit in the same list.
 */
import { addDays, differenceInCalendarDays, endOfDay, format, isSameDay, parseISO, set } from 'date-fns'
import { callRequestsOf, markCallBooked, nudgesOf, profileOf, sendNudge } from '@/api/customers'
import { customerById } from '@/api/customerStore'
import { lastContactOf } from '@/api/meetingLogs'
import { lastDebit, nextDebit, productById, sendSipReminder } from '@/api/orders'
import { pendingRebalancesOf, remindedAt, remindToAct } from '@/api/rebalanceStatus'
import { remindersBetween } from '@/api/reminders'
import { readTasks } from '@/api/tasks'
import { emailTasks } from './emailTasks'
import { readManualTasks, type HomeSnapshot, type ManualTask, type ManualTaskPriority } from '@/api/home'
import { NO_CONTACT_DAYS, overdueClients } from '@/features/calendar/outreach'
import { formatCompactINR } from '@/lib/format'
import { trackingLevel } from '@/mocks/portfolio'
import type { MeetingLog } from '@/types/calendar'
import type { Client } from '@/types/client'

export type TaskKind = 'call-request' | 'onboard' | 'follow-up' | 'overdue' | 'proposal' | 'rebalance' | 'kyc' | 'failed-sip' | 'lead' | 'manual'

/** Filter groups shown as chips */
export type TaskGroup = 'mine' | 'onboarding' | 'calls' | 'follow-ups' | 'proposals' | 'service'

export const TASK_GROUP: Record<TaskKind, TaskGroup> = {
  onboard: 'onboarding',
  'call-request': 'calls',
  overdue: 'calls',
  lead: 'calls',
  'follow-up': 'follow-ups',
  proposal: 'proposals',
  rebalance: 'proposals',
  kyc: 'service',
  'failed-sip': 'service',
  manual: 'mine',
}

export const TASK_GROUP_LABEL: Record<TaskGroup, string> = {
  mine: 'Mine',
  onboarding: 'Onboarding',
  calls: 'Calls',
  'follow-ups': 'Follow-ups',
  proposals: 'Proposals and rebalances',
  service: 'KYC and SIPs',
}

export const TASK_KIND_LABEL: Record<TaskKind, string> = {
  'call-request': 'Call asked for',
  onboard: 'New to you',
  'follow-up': 'Follow-up',
  overdue: 'Overdue for a call',
  proposal: 'Proposal',
  rebalance: 'Rebalance not done',
  kyc: 'KYC',
  'failed-sip': 'SIP debit failed',
  lead: 'Lead',
  manual: 'Added by you',
}

export type Urgency = 'overdue' | 'today' | 'week' | 'later'

export interface TaskAction {
  icon: 'call' | 'schedule' | 'open' | 'nudge'
  label: string
  /** In-app route */
  to?: string
  /** tel: link */
  href?: string
  /** Something to do first: book the call, send a nudge or reminder */
  run?: () => Promise<void>
  /** Shown after `run` succeeds */
  toast?: string
  /** Already done, shown as plain text instead of a button */
  doneLabel?: string
  primary?: boolean
}

export interface OnboardingStep {
  label: string
  done: boolean
  to: string
}

export interface HomeTask {
  id: string
  kind: TaskKind
  title: string
  client?: Client
  why: string
  due?: Date
  /** "Today, 11:00 am", "Overdue by 2 days", "Fri 12 Dec" */
  when: string
  urgency: Urgency
  score: number
  steps?: OnboardingStep[]
  actions: TaskAction[]
  /** Set on tasks the RM added by hand, so they can be edited and deleted */
  manual?: ManualTask
}

const KIND_WEIGHT: Record<TaskKind, number> = {
  'call-request': 60,
  'failed-sip': 50,
  onboard: 40,
  proposal: 35,
  rebalance: 33,
  kyc: 32,
  'follow-up': 30,
  lead: 20,
  overdue: 10,
  manual: 30,
}
/** A hand-added task's priority stands in for its kind */
const PRIORITY_WEIGHT: Record<ManualTaskPriority, number> = { high: 55, normal: 30, low: 5 }
const URGENCY_WEIGHT: Record<Urgency, number> = { overdue: 300, today: 200, week: 100, later: 0 }

function urgencyOf(due: Date | undefined, now: Date): Urgency {
  if (!due) return 'later'
  if (due < now) return 'overdue'
  if (isSameDay(due, now)) return 'today'
  return differenceInCalendarDays(due, now) <= 7 ? 'week' : 'later'
}

/** When a task is due, in words. `timed` tasks show the time of day. */
function whenText(due: Date | undefined, now: Date, timed: boolean): string {
  if (!due) return 'No date'
  const days = differenceInCalendarDays(now, due)
  if (due < now) {
    if (days <= 0) return timed ? `Was due ${format(due, 'h:mm a')}` : 'Due today'
    return `Overdue by ${days} ${days === 1 ? 'day' : 'days'}`
  }
  if (isSameDay(due, now)) return timed ? `Today, ${format(due, 'h:mm a')}` : 'Due today'
  if (days === -1) return timed ? `Tomorrow, ${format(due, 'h:mm a')}` : 'Tomorrow'
  return format(due, -days <= 6 ? 'EEE d MMM' : 'd MMM')
}

const first = (c: Client) => c.name.split(' ')[0]
const c360 = (c: Client, tab?: string) => `/customers/clients/${c.id}${tab ? `?tab=${tab}` : ''}`
const schedule = (c: Client, title: string, at?: string) => `/calendar?with=${c.id}&title=${encodeURIComponent(title)}${at ? `&at=${encodeURIComponent(at)}` : ''}`
const call = (c: Client): TaskAction => ({ icon: 'call', label: 'Call', href: `tel:+91${c.mobile}` })

/** Remind the client in their app to act on a rebalance or proposal; shown as done once sent */
function remindAction(c: Client, ref: string, what: string): TaskAction {
  return remindedAt(c.id, ref) ? { icon: 'nudge', label: 'Remind', doneLabel: 'Reminder sent' } : { icon: 'nudge', label: 'Remind in the app', run: () => remindToAct(c.id, ref), toast: `Reminded ${first(c)} to ${what}.`, primary: true }
}

function task(t: Omit<HomeTask, 'urgency' | 'score' | 'when'> & { timed?: boolean; weight?: number }, now: Date): HomeTask {
  const urgency = urgencyOf(t.due, now)
  const { timed, weight, ...rest } = t
  return { ...rest, urgency, when: whenText(t.due, now, !!timed), score: URGENCY_WEIGHT[urgency] + (weight ?? KIND_WEIGHT[t.kind]) }
}

/** When a hand-added task is due: at its time, or by the end of its day */
export function manualDue(m: Pick<ManualTask, 'due' | 'time'>): Date {
  const day = parseISO(m.due)
  if (!m.time) return endOfDay(day)
  const [hours, minutes] = m.time.split(':').map(Number)
  return set(day, { hours, minutes, seconds: 0, milliseconds: 0 })
}

/** Tasks the RM added on Home, with the client looked up among their own customers */
function manualTasks(mine: Map<string, Client>, now: Date): HomeTask[] {
  return readManualTasks().map((m) => {
    const c = m.clientId ? (mine.get(m.clientId) ?? customerById(m.clientId)) : undefined
    const bits = [m.priority === 'high' ? 'High priority' : m.priority === 'low' ? 'Low priority' : '', m.note ?? '', m.remind ? 'Reminder on' : ''].filter(Boolean)
    return task(
      {
        id: `manual-${m.id}`,
        kind: 'manual',
        title: m.title,
        client: c,
        why: bits.join(' · ') || `Added ${format(parseISO(m.createdAt), 'd MMM')}`,
        due: manualDue(m),
        timed: !!m.time,
        weight: PRIORITY_WEIGHT[m.priority],
        actions: c ? [{ icon: 'open', label: 'Open', to: c360(c), primary: m.priority === 'high' }, call(c)] : [],
        manual: m,
      },
      now,
    )
  })
}

/** The six steps from a new user to an invested client, and how far they've got */
export function onboardingSteps(c: Client, s: HomeSnapshot): OnboardingStep[] {
  const proposals = s.proposals.filter((p) => p.clientId === c.id)
  const risk = profileOf(c).risk
  return [
    { label: 'Intro call', done: !!lastContactOf(c), to: schedule(c, 'Intro call') },
    { label: 'KYC', done: c.kyc === 'verified', to: c360(c, 'profile') },
    { label: 'Link accounts', done: trackingLevel(c) !== 'none', to: c360(c, 'portfolio') },
    { label: 'Risk profile', done: risk.by === 'rm' || risk.assessedAt >= c.assignedAt, to: c360(c, 'profile') },
    { label: 'Model portfolio', done: proposals.some((p) => ['ic-review', 'sent', 'viewed', 'accepted'].includes(p.status)), to: c360(c, 'products') },
    { label: 'First investment', done: c.stage === 'client', to: c360(c, 'products') },
  ]
}

export function buildTasks(s: HomeSnapshot, now: Date, logs: Record<string, MeetingLog>): HomeTask[] {
  const out: HomeTask[] = []
  const mine = new Map(s.customers.map((c) => [c.id, c]))

  // Calls customers asked for in the app
  for (const c of s.customers) {
    for (const r of callRequestsOf(c.id)) {
      out.push(
        task(
          {
            id: `call-${r.id}`,
            kind: 'call-request',
            title: `Confirm the ${r.channel === 'video' ? 'video call' : 'call'} ${first(c)} asked for`,
            client: c,
            why: `“${r.topic}” · asked ${format(parseISO(r.requestedAt), 'd MMM, h:mm a')}`,
            due: parseISO(r.preferred),
            timed: true,
            actions: [{ icon: 'schedule', label: 'Confirm and invite', to: schedule(c, r.topic, r.preferred), run: () => markCallBooked(r.id), primary: true }, call(c)],
          },
          now,
        ),
      )
    }
  }

  // New users to onboard: assigned in the last 30 days and not invested yet
  for (const c of s.customers) {
    if (c.stage !== 'app' || differenceInCalendarDays(now, parseISO(c.assignedAt)) > 30) continue
    const steps = onboardingSteps(c, s)
    const next = steps.find((x) => !x.done)
    if (!next) continue
    const introDone = steps[0].done
    const done = steps.filter((x) => x.done).length
    out.push(
      task(
        {
          id: `onboard-${c.id}-${next.label}`,
          kind: 'onboard',
          title: introDone ? `Onboard ${first(c)}: ${next.label.toLowerCase()} next` : `Introduce yourself to ${first(c)}`,
          client: c,
          why: `Assigned ${differenceInCalendarDays(now, parseISO(c.assignedAt)) === 0 ? 'today' : format(parseISO(c.assignedAt), 'd MMM')}${c.assignedBy === 'auto' ? ' automatically' : c.assignedBy === 'admin' ? ' by an admin' : ''} · ${done} of ${steps.length} steps done`,
          // An intro call within two days of assignment; the rest within three weeks
          due: endOfDay(addDays(parseISO(c.assignedAt), introDone ? 21 : 2)),
          steps,
          actions: introDone
            ? [{ icon: 'open', label: next.label === 'Model portfolio' || next.label === 'First investment' ? 'Set up their plan' : 'Open', to: next.to, primary: true }, call(c)]
            : [{ icon: 'schedule', label: 'Schedule intro call', to: schedule(c, 'Intro call'), primary: true }, call(c)],
        },
        now,
      ),
    )
  }

  // Follow-ups from meeting logs
  for (const t of readTasks()) {
    if (t.done) continue
    const c = t.clientId ? (mine.get(t.clientId) ?? customerById(t.clientId)) : undefined
    out.push(
      task(
        {
          id: `followup-${t.id}`,
          kind: 'follow-up',
          title: t.title,
          client: c,
          why: `From your meeting log, ${format(parseISO(t.createdAt), 'd MMM')}`,
          due: endOfDay(parseISO(t.due)),
          actions: c ? [{ icon: 'open', label: 'Open', to: c360(c, 'activity'), primary: true }, call(c)] : [],
        },
        now,
      ),
    )
  }

  // Proposals that need the RM: sent back by the IC, opened but not answered, or waiting too long
  const latest = new Map<string, (typeof s.proposals)[number]>()
  for (const p of s.proposals) if (!latest.has(p.clientId)) latest.set(p.clientId, p)
  for (const p of latest.values()) {
    const c = mine.get(p.clientId)
    if (!c) continue
    const expires = p.expiresAt ? parseISO(p.expiresAt) : undefined
    if (p.status === 'ic-returned') {
      out.push(task({ id: `proposal-${p.id}-ic`, kind: 'proposal', title: `Revise ${first(c)}’s plan the IC sent back`, client: c, why: p.icNote ? `IC: “${p.icNote}”` : `${p.ref} needs changes before it goes to the client`, due: endOfDay(parseISO(p.updatedAt)), actions: [{ icon: 'open', label: 'Revise plan', to: c360(c, 'products'), primary: true }] }, now))
    } else if (p.status === 'viewed') {
      out.push(task({ id: `proposal-${p.id}-viewed`, kind: 'proposal', title: `Follow up: ${first(c)} opened your proposal`, client: c, why: `${p.ref} viewed ${p.viewedAt ? format(parseISO(p.viewedAt), 'd MMM') : 'recently'}, no reply yet${expires ? ` · expires ${format(expires, 'd MMM')}` : ''}`, due: endOfDay(now), actions: [{ ...call(c), primary: true }, { icon: 'open', label: 'See proposal', to: c360(c, 'products') }] }, now))
    } else if (p.status === 'sent' && p.sentAt && differenceInCalendarDays(now, parseISO(p.sentAt)) >= 2) {
      const days = differenceInCalendarDays(now, parseISO(p.sentAt))
      out.push(task({ id: `proposal-${p.id}-sent`, kind: 'proposal', title: `${first(c)} hasn’t opened your proposal`, client: c, why: `${p.ref} sent ${days} days ago${expires ? ` · expires ${format(expires, 'd MMM')}` : ''}`, due: expires && differenceInCalendarDays(expires, now) <= 3 ? expires : endOfDay(addDays(parseISO(p.sentAt), 3)), actions: [remindAction(c, p.ref, 'review the proposal'), call(c)] }, now))
    }
  }

  // Rebalances from MF Portfolio that reached the client's app and aren't approved (a week to act on them)
  for (const c of s.customers) {
    for (const r of pendingRebalancesOf(c.id, now)) {
      out.push(
        task(
          {
            id: `rebalance-${c.id}-${r.eventId}`,
            kind: 'rebalance',
            title: `${first(c)} hasn’t approved rebalance ${r.ref}`,
            client: c,
            why: `${r.title} · sent ${r.daysPending === 0 ? 'today' : r.daysPending === 1 ? 'yesterday' : `${r.daysPending} days ago`}`,
            due: endOfDay(addDays(parseISO(r.sentAt), 7)),
            actions: [remindAction(c, r.ref, 'approve the rebalance'), call(c), { icon: 'open', label: 'Open', to: c360(c, 'products') }],
          },
          now,
        ),
      )
    }
  }

  // KYC expiring or unfinished for invested clients (app users' KYC is part of onboarding)
  const kycDates = new Map(remindersBetween(addDays(now, -30), addDays(now, 90)).filter((r) => r.kind === 'kyc' && r.clientId).map((r) => [r.clientId!, r.date]))
  for (const c of s.customers) {
    if (!(c.kyc === 'expiring' || (c.kyc === 'pending' && c.stage === 'client'))) continue
    const date = kycDates.get(c.id)
    const nudged = nudgesOf(c.id).some((n) => n.kind === 'finish-kyc')
    out.push(
      task(
        {
          id: `kyc-${c.id}-${c.kyc}`,
          kind: 'kyc',
          title: c.kyc === 'expiring' ? `Renew ${first(c)}’s KYC` : `Help ${first(c)} finish KYC`,
          client: c,
          why: c.kyc === 'expiring' ? `Expires ${date ? format(parseISO(date), 'd MMM') : 'soon'}; after that they can’t invest more` : 'KYC is incomplete, so nothing new can be invested',
          due: date ? endOfDay(addDays(parseISO(date), -3)) : endOfDay(addDays(now, 7)),
          actions: [nudged ? { icon: 'nudge', label: 'Nudge', doneLabel: 'Nudge sent' } : { icon: 'nudge', label: 'Nudge in the app', run: () => sendNudge(c.id, 'finish-kyc'), toast: `Asked ${first(c)} to update their KYC in the app.`, primary: true }, call(c)],
        },
        now,
      ),
    )
  }

  // SIPs whose last debit failed
  for (const sip of s.sips) {
    if (sip.status !== 'active') continue
    const last = lastDebit(sip, now)
    if (last?.status !== 'failed') continue
    const c = mine.get(sip.clientId)
    if (!c) continue
    const next = nextDebit(sip, now)
    const mandate = /mandate/i.test(last.failureReason ?? '')
    out.push(
      task(
        {
          id: `sip-${sip.id}-${last.date}`,
          kind: 'failed-sip',
          title: `${formatCompactINR(sip.amount)} SIP in ${productById(sip.productId)?.name ?? 'a fund'} failed`,
          client: c,
          why: `${last.failureReason ?? 'Debit failed'} on ${format(parseISO(last.date), 'd MMM')}${sip.failedInRow > 1 ? ` · ${sip.failedInRow} in a row` : ''}${next ? ` · next debit ${format(next, 'd MMM')}` : ''}`,
          // Sort it out before the next debit runs
          due: endOfDay(next ?? now),
          actions: [
            { icon: 'nudge', label: mandate ? 'Remind to renew mandate' : 'Remind to keep balance', run: () => sendSipReminder(sip.id, mandate ? 'mandate' : 'balance'), toast: `Sent ${first(c)} a reminder about the ${format(next ?? now, 'd MMM')} debit.`, primary: true },
            call(c),
          ],
        },
        now,
      ),
    )
  }

  // Leads whose next step is due
  for (const c of s.customers) {
    const l = c.lead
    if (c.stage !== 'lead' || !l || l.stage === 'lost' || !l.nextActionDate) continue
    const due = endOfDay(parseISO(l.nextActionDate))
    if (differenceInCalendarDays(due, now) > 1) continue
    out.push(task({ id: `lead-${c.id}-${l.nextActionDate}`, kind: 'lead', title: `${l.nextAction ?? 'Next step'} with ${first(c)}`, client: c, why: `Lead${c.approxNetWorth ? ` · about ${formatCompactINR(c.approxNetWorth)} net worth` : ''}${c.referredBy ? ` · referred by ${customerById(c.referredBy)?.name ?? 'a client'}` : ''}`, due, actions: [{ ...call(c), primary: true }, { icon: 'open', label: 'Open lead', to: '/customers/leads' }] }, now))
  }

  // Clients nobody has spoken to for too long, with a free slot to call them
  // (most overdue first, a handful at a time so they don't bury everything else)
  for (const o of overdueClients(now, logs).filter((x) => !x.booked && mine.has(x.client.id)).slice(0, 6)) {
    const c = mine.get(o.client.id)!
    out.push(task({ id: `overdue-${c.id}`, kind: 'overdue', title: `Catch up with ${first(c)}`, client: c, why: `No contact for ${o.days} days · ${c.segment} clients get a call at least every ${NO_CONTACT_DAYS[c.segment]} days`, due: o.slot, timed: true, actions: [{ icon: 'schedule', label: `Schedule ${format(o.slot, isSameDay(o.slot, now) ? 'h:mm a' : 'EEE h:mm a')}`, to: schedule(c, 'Catch-up call', o.slot.toISOString()), primary: true }, call(c)] }, now))
  }

  // Tasks the RM added by hand
  out.push(...manualTasks(mine, now))
  // Client emails waiting on a reply, most urgent first (capped so email doesn't crowd the day)
  out.push(...emailTasks(mine, now))

  return out.sort((a, b) => b.score - a.score || (a.due?.getTime() ?? Infinity) - (b.due?.getTime() ?? Infinity))
}
