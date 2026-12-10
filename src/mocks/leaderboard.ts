/**
 * KRA targets and the other RMs' numbers for the Leaderboard. Riya Kapoor's
 * (rm-001) achievements come from her real book in the API; everyone else is
 * generated here from a seed, so the numbers are the same on every load.
 * Fictional throughout; the demo is public.
 */
import { addMinutes, eachDayOfInterval, getDay, setHours, setMinutes, startOfDay } from 'date-fns'
import { PRODUCTS, seeded } from '@/mocks/products'
import { ORG_CUSTOMERS } from '@/mocks/team'
import type { Interaction, InteractionKind, KraId, Period, SoldOrder, Targets, Tone } from '@/features/leaderboard/types'
import type { OrderStatus, OrderType } from '@/types/order'

/** FY 2026–27 and its third quarter */
export const FY_START = new Date(2026, 3, 1)
export const FY_END = new Date(2027, 2, 31, 23, 59, 59)
export const QUARTER_START = new Date(2026, 9, 1)
export const QUARTER_END = new Date(2026, 11, 31, 23, 59, 59)

/** Trail commission Billions earns on AUM, a year */
export const TRAIL_RATE = 0.0085

/** Riya's targets, set by her manager at the start of the year */
export const MY_TARGETS: Record<Period, Targets> = {
  quarter: { aum: 292e7, inflows: 3.5e7, newClients: 5, leadsAdded: 15, leadsConverted: 4, appUsers: 12, sipBook: 75e5, revenue: 62e5 },
  fy: { aum: 310e7, inflows: 15e7, newClients: 16, leadsAdded: 50, leadsConverted: 14, appUsers: 40, sipBook: 85e5, revenue: 2.4e7 },
}

/** Riya's closed quarters (Apr–Sep), which the order list and her current book no longer show */
export const MY_EARLIER = { inflows: 4.2e7, newClients: 5, leadsAdded: 14, leadsConverted: 4, appUsers: 13 }
/** First investments this quarter (Oct–Dec) */
export const MY_NEW_CLIENTS_THIS_QUARTER = 3

/** The other RMs: today's AUM, invested clients, open leads, and how well their year is going */
export const RM_SHAPE: Record<string, { aum: number; clients: number; leads: number; form: number; growth: number }> = {
  'rm-002': { aum: 262e7, clients: 52, leads: 7, form: 1.04, growth: 0.019 },
  'rm-003': { aum: 219e7, clients: 44, leads: 12, form: 1.16, growth: 0.024 },
  'rm-004': { aum: 334e7, clients: 66, leads: 4, form: 0.7, growth: 0.012 },
  'rm-005': { aum: 146e7, clients: 31, leads: 9, form: 0.97, growth: 0.021 },
}

/** Month-end AUM for Jan–Dec 2026, ending at today's AUM */
export function otherRmHistory(rmId: string): { month: string; aum: number }[] {
  const shape = RM_SHAPE[rmId]
  const rnd = seeded('lb-hist-' + rmId)
  const out: { month: string; aum: number }[] = []
  let aum = shape.aum
  for (let m = 11; m >= 0; m--) {
    out.unshift({ month: `2026-${String(m + 1).padStart(2, '0')}`, aum: Math.round(aum) })
    aum = aum / (1 + shape.growth * (0.4 + rnd() * 1.2))
  }
  return out
}

/**
 * Another RM's target and achievement for one KRA. Targets scale with book
 * size from Riya's; achievement follows the RM's form with some noise.
 */
export function otherRmKra(rmId: string, period: Period, kra: KraId, elapsed: number, start: number): { target: number; achieved: number } {
  const shape = RM_SHAPE[rmId]
  const rnd = seeded(`lb-kra-${rmId}-${period}-${kra}`)
  const scale = shape.aum / 2805e6
  const noise = 0.78 + rnd() * 0.44
  const round = (n: number, step: number) => Math.max(step, Math.round(n / step) * step)
  const mine = MY_TARGETS[period][kra]
  switch (kra) {
    case 'aum': {
      // Aim for 9–12% growth in the quarter, 30–38% over the year
      const lift = period === 'quarter' ? 0.09 + rnd() * 0.03 : 0.3 + rnd() * 0.08
      return { target: round(start * (1 + lift), 1e6), achieved: shape.aum }
    }
    case 'sipBook': {
      const target = round(mine * scale * (0.9 + rnd() * 0.2), 10000)
      const from = start || target * 0.86
      return { target, achieved: round(from + (target - from) * elapsed * shape.form * noise, 1000) }
    }
    case 'newClients':
    case 'leadsAdded':
    case 'leadsConverted':
    case 'appUsers': {
      // People targets don't scale with AUM as much as money ones
      const target = Math.max(2, Math.round(mine * (0.75 + scale * 0.25) * (0.9 + rnd() * 0.25)))
      return { target, achieved: Math.round(target * elapsed * shape.form * noise) }
    }
    default: {
      const target = round(mine * scale * (0.9 + rnd() * 0.2), 1e5)
      return { target, achieved: round(target * elapsed * shape.form * noise, 10000) }
    }
  }
}

/** Where another RM's level KRAs started a period */
export function otherRmSipStart(rmId: string, period: Period): number {
  const rnd = seeded(`lb-sipstart-${rmId}-${period}`)
  const scale = RM_SHAPE[rmId].aum / 2805e6
  return Math.round((MY_TARGETS[period].sipBook * scale * (period === 'quarter' ? 0.86 : 0.76) * (0.95 + rnd() * 0.1)) / 1000) * 1000
}

/* ---------- Activity ---------- */

/** Customers of the other RMs beyond the few in ORG_CUSTOMERS. Made-up names. */
const NAME_POOL = [
  'Akash Mehrotra', 'Bhavna Sood', 'Chetan Parekh', 'Divya Ramesh', 'Eshan Gupta', 'Gayatri Bhide', 'Hemant Oberoi', 'Ira Banerjee',
  'Jatin Khurana', 'Kritika Vora', 'Lokesh Pandey', 'Madhavi Rao', 'Naresh Chandra', 'Ojas Mistry', 'Parul Dhawan', 'Qasim Ansari',
  'Rashmi Hegde', 'Sahil Wadhwa', 'Tanya Bajaj', 'Uday Shenoy', 'Vandana Kaul', 'Waseem Akhtar', 'Yamini Rathi', 'Zubin Engineer',
  'Arnav Sharma', 'Bindu Thomas', 'Cyrus Daruwala', 'Deepak Lal', 'Ekta Chopra', 'Farida Lokhandwala', 'Girish Kamath', 'Hina Merchant',
]

function peopleOf(rmId: string): { id?: string; name: string }[] {
  const rnd = seeded('lb-people-' + rmId)
  const own = ORG_CUSTOMERS.filter((c) => c.rmId === rmId).map((c) => ({ name: c.name }))
  return [...own, ...[...NAME_POOL].sort(() => rnd() - 0.5).slice(0, 18).map((name) => ({ name }))]
}

const TOPICS: Record<InteractionKind, string[]> = {
  call: ['SIP top-up', 'FD maturing next month', 'Market fall: reassurance', 'KYC renewal', 'Tax harvesting before March', 'Follow-up on proposal'],
  video: ['Quarterly portfolio review', 'PMS options walkthrough', 'Model portfolio proposal', 'Goal planning: child’s education'],
  meeting: ['Annual review at home', 'Family office review', 'Private credit fund pitch', 'Onboarding: documents'],
  whatsapp: ['Shared the monthly statement', 'Sent the SIF factsheet', 'Reminder to approve an order', 'Birthday wishes', 'Shared house view note'],
}

const OUTCOMES: [string, Tone][] = [
  ['Went well', 'positive'],
  ['Went well', 'positive'],
  ['Needs follow-up', 'neutral'],
  ['Undecided', 'neutral'],
  ['Not interested', 'negative'],
]
const CHAT_OUTCOMES: [string, Tone][] = [
  ['Replied', 'positive'],
  ['Replied', 'positive'],
  ['Read, no reply', 'neutral'],
]

/** Outcomes for calls and meetings that weren't logged in the dashboard */
export function outcomeFor(seed: string): [string, Tone] {
  const rnd = seeded('lb-outcome-' + seed)
  return OUTCOMES[Math.floor(rnd() * OUTCOMES.length)]
}

/**
 * Calls, meetings and WhatsApp chats between two dates, a few each weekday.
 * `kinds` limits which kinds are made (Riya's calls and meetings come from her calendar).
 */
export function generateInteractions(
  rmId: string,
  from: Date,
  to: Date,
  opts: { people?: { id?: string; name: string }[]; kinds?: InteractionKind[]; perDay?: [number, number] } = {},
): Interaction[] {
  const people = opts.people ?? peopleOf(rmId)
  const kinds = opts.kinds ?? (['call', 'call', 'video', 'meeting', 'whatsapp', 'whatsapp'] as InteractionKind[])
  const [lo, hi] = opts.perDay ?? [2, 6]
  const form = RM_SHAPE[rmId]?.form ?? 1
  const out: Interaction[] = []
  for (const day of eachDayOfInterval({ start: startOfDay(from), end: startOfDay(to) })) {
    const dow = getDay(day)
    if (dow === 0) continue
    const rnd = seeded(`lb-int-${rmId}-${day.toDateString()}`)
    const n = dow === 6 ? Math.floor(rnd() * 2) : Math.round((lo + rnd() * (hi - lo)) * form)
    for (let i = 0; i < n; i++) {
      const kind = kinds[Math.floor(rnd() * kinds.length)]
      const person = people[Math.floor(rnd() * people.length)]
      const at = addMinutes(setMinutes(setHours(day, 9 + Math.floor(rnd() * 9)), 0), Math.floor(rnd() * 12) * 5)
      if (at > to) continue
      const [outcome, tone] = kind === 'whatsapp' ? CHAT_OUTCOMES[Math.floor(rnd() * CHAT_OUTCOMES.length)] : OUTCOMES[Math.floor(rnd() * OUTCOMES.length)]
      out.push({
        id: `${rmId}-${day.toDateString()}-${i}`,
        rmId,
        at: at.toISOString(),
        kind,
        clientName: person.name,
        clientId: person.id,
        topic: TOPICS[kind][Math.floor(rnd() * TOPICS[kind].length)],
        outcome,
        tone,
      })
    }
  }
  return out
}

/** Orders another RM placed for their clients between two dates */
export function generateOrders(rmId: string, from: Date, to: Date): SoldOrder[] {
  const people = peopleOf(rmId)
  const form = RM_SHAPE[rmId]?.form ?? 1
  const scale = (RM_SHAPE[rmId]?.aum ?? 2805e6) / 2805e6
  const mf = PRODUCTS.filter((p) => p.type === 'mf')
  const out: SoldOrder[] = []
  for (const day of eachDayOfInterval({ start: startOfDay(from), end: startOfDay(to) })) {
    if (getDay(day) === 0) continue
    const rnd = seeded(`lb-ord-${rmId}-${day.toDateString()}`)
    const n = rnd() < 0.8 * form * (0.7 + scale * 0.3) ? 1 + Math.floor(rnd() * 2.6) : 0
    for (let i = 0; i < n; i++) {
      const t = rnd()
      const product = t < 0.6 ? mf[Math.floor(rnd() * mf.length)] : PRODUCTS[Math.floor(rnd() * PRODUCTS.length)]
      const alt = product.type === 'pms' || product.type === 'private' || product.type === 'cat3'
      const type: OrderType = alt ? 'interest' : product.type === 'sif' ? 'lumpsum' : rnd() < 0.45 ? 'sip' : rnd() < 0.85 ? 'lumpsum' : 'switch'
      const amount =
        type === 'sip' ? Math.round((5000 + rnd() * 45000) / 1000) * 1000 : alt ? product.minInvestment * (1 + Math.floor(rnd() * 3)) : Math.max(product.minInvestment, Math.round((1e5 + rnd() * 1.9e6) / 10000) * 10000)
      const at = addMinutes(setHours(day, 10 + Math.floor(rnd() * 7)), Math.floor(rnd() * 12) * 5)
      if (at > to) continue
      const ageDays = (to.getTime() - at.getTime()) / 86400000
      const r = rnd()
      const status: OrderStatus = ageDays < 3 ? (r < 0.6 ? 'awaiting' : 'processing') : r < 0.74 ? 'completed' : r < 0.84 ? 'declined' : r < 0.94 ? 'expired' : 'failed'
      out.push({
        id: `${rmId}-o-${day.toDateString()}-${i}`,
        at: at.toISOString(),
        clientName: people[Math.floor(rnd() * people.length)].name,
        productName: product.name,
        productType: product.type,
        type,
        amount,
        status: type === 'interest' && status === 'failed' ? 'declined' : status,
      })
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at))
}
