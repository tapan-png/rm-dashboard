/**
 * Each client has at most one model portfolio (Billions Allocate). It holds all
 * their goals; the RM adds goals, sets up or changes the SIP, adds lump sums
 * and withdraws (for a goal, or evenly across funds). Every money movement is
 * an order the client approves in the app. Kept in localStorage.
 */
import { EXTRA_MODEL_PORTFOLIOS } from '@/mocks/rebalance'
import { addMonths, format, parseISO } from 'date-fns'
import { createOrder } from '@/api/orders'
import { KEYS, read, write } from '@/api/customerStore'
import { GOALS, MOCK_PROPOSALS } from '@/mocks/engagement'
import type { Proposal, ProposalLine } from '@/types/engagement'

const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

export type PortfolioEventKind = 'started' | 'lumpsum' | 'sip-start' | 'sip-change' | 'sip-stop' | 'withdraw' | 'swp-start' | 'goal-added' | 'goal-removed' | 'rebalance'

export interface PortfolioEvent {
  at: string
  kind: PortfolioEventKind
  amount?: number
  goalId?: string
  text: string
}

/** A systematic withdrawal plan: a set amount paid out each month from some of the funds */
export interface PortfolioSwp {
  id: string
  /** ₹ a month, across the funds it comes from */
  monthly: number
  /** Day of the month it pays out, 1–28 */
  day: number
  /** First payout, yyyy-MM-dd */
  startDate: string
  instalments: number
  /** Last payout, yyyy-MM-dd */
  endDate: string
  productIds: string[]
  goalId?: string
  createdAt: string
}

export interface ClientModelPortfolio {
  clientId: string
  modelId: string
  /** The client's own weights (tailored or the model's) */
  lines: ProposalLine[]
  goalIds: string[]
  /** Monthly SIP into the whole portfolio, split by weight; 0 when none */
  sip: number
  sipDay: number
  /** Money put in so far, ₹ */
  invested: number
  /** Value today, ₹ */
  value: number
  startedAt: string
  events: PortfolioEvent[]
  /** SWPs set up from the portfolio (older saves don't have this) */
  swps?: PortfolioSwp[]
}

/** Clients whose accepted proposal already became their model portfolio */
function seeded(): Record<string, ClientModelPortfolio> {
  const out: Record<string, ClientModelPortfolio> = {}
  for (const p of MOCK_PROPOSALS.filter((x) => x.status === 'accepted')) {
    const months = 1
    const invested = p.lumpsum + p.sip * months
    out[p.clientId] = {
      clientId: p.clientId,
      modelId: p.modelId,
      lines: p.lines.filter((l) => l.weight > 0),
      goalIds: GOALS.filter((g) => g.clientId === p.clientId && g.kind !== 'emergency' && g.kind !== 'cash-reserve').map((g) => g.id),
      sip: p.sip,
      sipDay: 5,
      invested,
      value: Math.round(invested * 1.028),
      startedAt: p.updatedAt,
      events: [
        { at: p.updatedAt, kind: 'started', amount: p.lumpsum, text: `Started with ${p.ref}` },
        { at: p.updatedAt, kind: 'sip-start', amount: p.sip, text: 'Monthly SIP set up' },
      ],
    }
  }
  return out
}

// Extra demo portfolios give a few clients a rebalance waiting on them
const all = (): Record<string, ClientModelPortfolio> => ({ ...EXTRA_MODEL_PORTFOLIOS, ...seeded(), ...read<Record<string, ClientModelPortfolio>>(KEYS.modelPortfolios, {}) })

export const modelPortfolioOf = (clientId: string): ClientModelPortfolio | undefined => all()[clientId]

function save(p: ClientModelPortfolio) {
  const stored = read<Record<string, ClientModelPortfolio>>(KEYS.modelPortfolios, {})
  stored[p.clientId] = p
  write(KEYS.modelPortfolios, stored)
}

const event = (kind: PortfolioEventKind, text: string, amount?: number, goalId?: string): PortfolioEvent => ({ at: new Date().toISOString(), kind, text, amount, goalId })

/** Split an amount across the portfolio's funds (or some of them) by weight, in whole rupees, adding up exactly */
export function splitByWeight(p: Pick<ClientModelPortfolio, 'lines'>, amount: number, productIds?: string[]) {
  const lines = p.lines.filter((l) => l.weight > 0 && (!productIds || productIds.includes(l.productId)))
  const total = lines.reduce((s, l) => s + l.weight, 0) || 1
  const parts = lines.map((l) => Math.floor((amount * l.weight) / total))
  parts[parts.length - 1] += amount - parts.reduce((s, x) => s + x, 0)
  return lines.map((l, i) => ({ productId: l.productId, amount: parts[i] }))
}

/** Starts the portfolio when the client accepts a plan (demo: no real acceptance in the app) */
export async function startPortfolio(input: { clientId: string; modelId: string; lines: ProposalLine[]; lumpsum: number; sip: number; goalId?: string; ref: string }): Promise<ClientModelPortfolio> {
  await delay()
  const existing = modelPortfolioOf(input.clientId)
  const now = new Date().toISOString()
  const p: ClientModelPortfolio = existing
    ? { ...existing, lines: input.lines.filter((l) => l.weight > 0), modelId: input.modelId, events: [...existing.events, event('rebalance', `Moved to the new mix in ${input.ref}`)] }
    : {
        clientId: input.clientId,
        modelId: input.modelId,
        lines: input.lines.filter((l) => l.weight > 0),
        goalIds: input.goalId ? [input.goalId] : [],
        sip: input.sip,
        sipDay: 5,
        invested: input.lumpsum,
        value: input.lumpsum,
        startedAt: now,
        events: [event('started', `Started with ${input.ref}`, input.lumpsum), ...(input.sip ? [event('sip-start', 'Monthly SIP set up', input.sip)] : [])],
      }
  save(p)
  return p
}

/** A lump sum into the portfolio: one order per fund, by weight */
export async function addLumpsum(clientId: string, amount: number, note: string): Promise<number> {
  const p = modelPortfolioOf(clientId)!
  const parts = splitByWeight(p, amount)
  for (const x of parts) await createOrder({ clientId, productId: x.productId, type: 'lumpsum', amount: x.amount, note })
  save({ ...p, events: [...p.events, event('lumpsum', 'Lump sum sent for approval', amount)] })
  return parts.length
}

/** Sets up, changes or stops the portfolio's monthly SIP */
export async function setSip(clientId: string, amount: number, day: number, note: string): Promise<number> {
  const p = modelPortfolioOf(clientId)!
  const parts = amount > 0 ? splitByWeight(p, amount) : []
  for (const x of parts) await createOrder({ clientId, productId: x.productId, type: 'sip', amount: x.amount, sipDay: day, note })
  const kind: PortfolioEventKind = amount === 0 ? 'sip-stop' : p.sip > 0 ? 'sip-change' : 'sip-start'
  save({ ...p, sip: amount, sipDay: day, events: [...p.events, event(kind, amount === 0 ? 'SIP stopped' : p.sip > 0 ? `SIP changed from ₹${p.sip.toLocaleString('en-IN')}` : 'SIP set up', amount)] })
  return parts.length
}

/**
 * Withdraws from the portfolio, taking from every fund by its weight so the
 * mix stays the same. For a goal, the goal is marked as paid out.
 */
export async function withdraw(clientId: string, amount: number, goal: { id: string; name: string } | undefined, note: string): Promise<number> {
  const p = modelPortfolioOf(clientId)!
  const parts = splitByWeight(p, amount)
  for (const x of parts) await createOrder({ clientId, productId: x.productId, type: 'redeem', amount: x.amount, note })
  save({
    ...p,
    goalIds: goal ? p.goalIds.filter((g) => g !== goal.id) : p.goalIds,
    events: [...p.events, event('withdraw', goal ? `Withdrawal for ${goal.name}` : 'Withdrawal, evenly across funds', amount, goal?.id)],
  })
  return parts.length
}

/** The last payout of an SWP that starts on `startDate` and runs `instalments` months */
export const swpEndDate = (startDate: string, instalments: number) => addMonths(parseISO(startDate), Math.max(1, instalments) - 1)

/** SWPs still paying out on or after `now` */
export const activeSwps = (p: ClientModelPortfolio, now = new Date()): PortfolioSwp[] => (p.swps ?? []).filter((s) => s.endDate >= format(now, 'yyyy-MM-dd'))

/**
 * Sets up an SWP: a monthly payout from the chosen funds (split by their
 * weights), one SWP order per fund for the client to approve in the app.
 */
export async function setupSwp(
  clientId: string,
  input: { monthly: number; startDate: string; instalments: number; productIds: string[]; goal?: { id: string; name: string }; note: string },
): Promise<number> {
  const p = modelPortfolioOf(clientId)!
  const day = parseISO(input.startDate).getDate()
  if (input.monthly <= 0 || day > 28 || input.instalments < 1 || input.instalments > 360) throw new Error('Invalid SWP')
  if (input.monthly * input.instalments > p.value) throw new Error('More than the portfolio is worth')
  const parts = splitByWeight(p, input.monthly, input.productIds)
  if (parts.length === 0) throw new Error('Pick at least one fund')
  for (const x of parts) await createOrder({ clientId, productId: x.productId, type: 'swp', amount: x.amount, sipDay: day, note: input.note })
  const end = swpEndDate(input.startDate, input.instalments)
  const swp: PortfolioSwp = {
    id: crypto.randomUUID(),
    monthly: input.monthly,
    day,
    startDate: input.startDate,
    instalments: input.instalments,
    endDate: format(end, 'yyyy-MM-dd'),
    productIds: parts.map((x) => x.productId),
    goalId: input.goal?.id,
    createdAt: new Date().toISOString(),
  }
  const text = `SWP of ₹${input.monthly.toLocaleString('en-IN')} a month${input.goal ? ` for ${input.goal.name}` : ''}, ${format(parseISO(input.startDate), 'MMM yyyy')} to ${format(end, 'MMM yyyy')}`
  save({ ...p, swps: [...(p.swps ?? []), swp], events: [...p.events, event('swp-start', text, input.monthly, input.goal?.id)] })
  return parts.length
}

export async function addGoalToPortfolio(clientId: string, goal: { id: string; name: string }): Promise<void> {
  await delay()
  const p = modelPortfolioOf(clientId)!
  if (p.goalIds.includes(goal.id)) return
  save({ ...p, goalIds: [...p.goalIds, goal.id], events: [...p.events, event('goal-added', `Added ${goal.name}`, undefined, goal.id)] })
}

export async function removeGoalFromPortfolio(clientId: string, goal: { id: string; name: string }): Promise<void> {
  await delay()
  const p = modelPortfolioOf(clientId)!
  save({ ...p, goalIds: p.goalIds.filter((g) => g !== goal.id), events: [...p.events, event('goal-removed', `Took out ${goal.name}`, undefined, goal.id)] })
}

/** Demo only: the client accepts a plan in the app; their model portfolio starts (or moves to the new mix) */
export async function acceptProposal(p: Proposal): Promise<void> {
  const changes = read<Record<string, Partial<Proposal>>>(KEYS.proposals + '-changes', {})
  changes[p.id] = { status: 'accepted', updatedAt: new Date().toISOString(), viewedAt: p.viewedAt ?? new Date().toISOString() }
  write(KEYS.proposals + '-changes', changes)
  await startPortfolio({ clientId: p.clientId, modelId: p.modelId, lines: p.lines, lumpsum: p.lumpsum, sip: p.sip, goalId: p.goalId, ref: p.ref })
}
