/**
 * What a client has been sent and not acted on yet:
 * - rebalance updates from Billions Products › MF Portfolio (published events
 *   for the model their portfolio follows) that they haven't approved;
 * - tailored proposals they were sent and haven't accepted.
 * The RM's reminders and the demo answers are kept in localStorage.
 */
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { allEvents } from '@/api/allocate'
import { proposalsOf } from '@/api/customers'
import { read, write } from '@/api/customerStore'
import { modelPortfolioOf, type ClientModelPortfolio } from '@/api/modelPortfolio'
import { seeded } from '@/mocks/products'
import { EXTRA_MODEL_PORTFOLIOS, REBALANCE_ANSWERS, type RebalanceState } from '@/mocks/rebalance'
import type { Proposal } from '@/types/engagement'

export type { RebalanceState }

const ANSWERS_KEY = 'rm-dashboard:rebalance-answers'
const REMINDERS_KEY = 'rm-dashboard:waiting-reminders'
const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

/** The client's model portfolio, including the extra seeded ones until modelPortfolio.ts merges them */
export const portfolioForRebalance = (clientId: string): ClientModelPortfolio | undefined => modelPortfolioOf(clientId) ?? EXTRA_MODEL_PORTFOLIOS[clientId]

export interface ClientRebalance {
  clientId: string
  eventId: string
  ref: string
  title: string
  modelId: string
  /** When it reached their app (the day the event was published), yyyy-MM-dd */
  sentAt: string
  state: RebalanceState
  /** When they approved or declined */
  decidedAt?: string
  /** Days since it was sent, while still pending */
  daysPending: number
}

/** A seeded answer in line with the event funnel's shares (about a quarter still pending) */
function guess(clientId: string, eventId: string, funnel?: { proposed: number; pending: number; declined: number }): RebalanceState {
  const r = seeded(`${clientId}:${eventId}`)()
  const proposed = funnel?.proposed || 1
  const pending = funnel ? funnel.pending / proposed : 0.23
  const declined = funnel ? funnel.declined / proposed : 0.05
  return r < pending ? 'pending' : r < pending + declined ? 'declined' : 'accepted'
}

/** Every live rebalance update the client has received, newest first */
export function rebalancesOf(clientId: string, now: Date): ClientRebalance[] {
  const pf = portfolioForRebalance(clientId)
  if (!pf) return []
  const started = pf.startedAt.slice(0, 10)
  const answers = read<Record<string, { state: RebalanceState; at?: string }>>(ANSWERS_KEY, {})
  return allEvents()
    .filter((e) => e.status === 'published' && e.publishedAt && e.modelIds.includes(pf.modelId) && e.publishedAt >= started)
    .map((e) => {
      const key = `${clientId}:${e.id}`
      const a = answers[key] ?? REBALANCE_ANSWERS[key] ?? { state: guess(clientId, e.id, e.funnel) }
      return {
        clientId,
        eventId: e.id,
        ref: e.ref,
        title: e.title,
        modelId: pf.modelId,
        sentAt: e.publishedAt!,
        state: a.state,
        decidedAt: a.at,
        daysPending: a.state === 'pending' ? Math.max(0, differenceInCalendarDays(now, parseISO(e.publishedAt!))) : 0,
      }
    })
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
}

/** Rebalance updates still waiting for the client, oldest first */
export const pendingRebalancesOf = (clientId: string, now: Date) =>
  rebalancesOf(clientId, now)
    .filter((r) => r.state === 'pending')
    .sort((a, b) => a.sentAt.localeCompare(b.sentAt))

/** Demo only: the client approves (or declines) the rebalance in their app */
export async function answerRebalance(clientId: string, eventId: string, state: Exclude<RebalanceState, 'pending'>): Promise<void> {
  await delay()
  const answers = read<Record<string, { state: RebalanceState; at?: string }>>(ANSWERS_KEY, {})
  answers[`${clientId}:${eventId}`] = { state, at: format(new Date(), 'yyyy-MM-dd') }
  write(ANSWERS_KEY, answers)
}

/* ---------- Proposals sent and not acted on ---------- */

export interface PendingProposal {
  proposal: Proposal
  daysSinceSent: number
  opened: boolean
  /** They already have a model portfolio, so this changes its mix */
  isChange: boolean
}

/** The latest tailored proposal the client was sent and hasn't accepted or declined */
export function pendingProposalOf(clientId: string, now: Date): PendingProposal | undefined {
  const p = proposalsOf(clientId)
    .filter((x) => (x.status === 'sent' || x.status === 'viewed') && x.sentAt)
    .sort((a, b) => b.sentAt!.localeCompare(a.sentAt!))[0]
  if (!p) return undefined
  return { proposal: p, daysSinceSent: Math.max(0, differenceInCalendarDays(now, parseISO(p.sentAt!))), opened: p.status === 'viewed' || !!p.viewedAt, isChange: !!portfolioForRebalance(clientId) }
}

/* ---------- Reminders to act ---------- */

interface Reminder {
  clientId: string
  /** The rebalance or proposal ref */
  ref: string
  at: string
}

/** When the RM last reminded the client about this ref */
export const remindedAt = (clientId: string, ref: string): string | undefined =>
  read<Reminder[]>(REMINDERS_KEY, [])
    .filter((r) => r.clientId === clientId && r.ref === ref)
    .map((r) => r.at)
    .sort()
    .pop()

/** Sends a reminder to the client's app to approve the rebalance or review the proposal */
export async function remindToAct(clientId: string, ref: string): Promise<void> {
  await delay()
  write(REMINDERS_KEY, [...read<Reminder[]>(REMINDERS_KEY, []), { clientId, ref, at: new Date().toISOString() }])
}

export function resetWaitingOnClient() {
  try {
    localStorage.removeItem(ANSWERS_KEY)
    localStorage.removeItem(REMINDERS_KEY)
  } catch {
    // Storage unavailable: nothing to clear
  }
}
