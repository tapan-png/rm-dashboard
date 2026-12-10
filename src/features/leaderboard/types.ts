import type { OrderStatus, OrderType } from '@/types/order'
import type { ProductType } from '@/types/product'

/** The KRAs every RM is measured on. */
export type KraId = 'aum' | 'inflows' | 'newClients' | 'leadsAdded' | 'leadsConverted' | 'appUsers' | 'sipBook' | 'revenue'

/** ₹ amounts, ₹ a month, or a count of people */
export type KraUnit = 'inr' | 'inrMonthly' | 'count'

/**
 * Level KRAs are a balance at a point in time (AUM, SIP book): the target is the
 * level to reach by the period's end. Flow KRAs add up over the period.
 */
export type KraKind = 'level' | 'flow'

export interface KraMeta {
  id: KraId
  label: string
  /** For table headers and chips */
  short: string
  unit: KraUnit
  kind: KraKind
  description: string
}

export const KRA_LIST: KraMeta[] = [
  { id: 'aum', label: 'AUM', short: 'AUM', unit: 'inr', kind: 'level', description: 'Assets with Billions across your clients' },
  { id: 'inflows', label: 'Net inflows', short: 'Inflows', unit: 'inr', kind: 'flow', description: 'Lump sums and SIP instalments, less redemptions' },
  { id: 'newClients', label: 'New clients', short: 'New', unit: 'count', kind: 'flow', description: 'Customers who made their first investment' },
  { id: 'leadsAdded', label: 'Leads added', short: 'Leads', unit: 'count', kind: 'flow', description: 'Leads you added, including referrals' },
  { id: 'leadsConverted', label: 'Leads converted', short: 'Conv.', unit: 'count', kind: 'flow', description: 'Your leads who verified their mobile and joined the app' },
  { id: 'appUsers', label: 'App users onboarded', short: 'App', unit: 'count', kind: 'flow', description: 'Customers who joined the app and are assigned to you' },
  { id: 'sipBook', label: 'SIP book', short: 'SIP', unit: 'inrMonthly', kind: 'level', description: 'Running SIPs across your clients, a month' },
  { id: 'revenue', label: 'Revenue', short: 'Revenue', unit: 'inr', kind: 'flow', description: 'Trail commission earned on your book' },
]

export const KRA: Record<KraId, KraMeta> = Object.fromEntries(KRA_LIST.map((k) => [k.id, k])) as Record<KraId, KraMeta>

export type Period = 'quarter' | 'fy'

export interface PeriodInfo {
  id: Period
  /** "Q3 FY27" */
  label: string
  /** "Oct–Dec 2026" */
  range: string
  start: Date
  end: Date
  /** Share of the period gone, 0 to 1 */
  elapsed: number
  daysLeft: number
  weeksLeft: number
}

export type Targets = Record<KraId, number>

export interface KraValue {
  target: number
  achieved: number
  /** Level KRAs: where the RM was when the period began. Flow KRAs: 0. */
  start: number
}

export interface KraResult extends KraValue {
  id: KraId
  /** Achieved as % of target */
  pct: number
  /** Where the RM should be by now if they move evenly to the target */
  expected: number
  /** achieved − expected; above zero is ahead */
  gap: number
  /** Progress against even pace, % (100 = exactly on pace) */
  pace: number
  /** Still to do, spread over the weeks left; 0 when the target is met */
  perWeek: number
  /** Among RMs by % of target, 1 = best */
  rank: number
}

export interface MonthPoint {
  /** yyyy-MM */
  month: string
  aum: number
  /** Rank among RMs on AUM at that month end */
  rank: number
}

export interface RmStanding {
  rmId: string
  name: string
  city: string
  kras: Record<KraId, KraResult>
  /** Average pace across KRAs (each capped at 150), the leaderboard score */
  score: number
  /** Leaderboard rank by score */
  rank: number
  /** Rank by AUM in ₹ */
  aumRank: number
  /** Invested clients */
  clients: number
  /** Open leads */
  leads: number
  history: MonthPoint[]
}

export interface LeaderboardData {
  period: PeriodInfo
  rms: RmStanding[]
  /** The team's totals against the sum of RM targets */
  team: Record<KraId, KraResult>
}

/* ---------- Activity, for the admin's RM detail ---------- */

export type InteractionKind = 'call' | 'video' | 'meeting' | 'whatsapp'

export const INTERACTION_LABEL: Record<InteractionKind, string> = {
  call: 'Call',
  video: 'Video call',
  meeting: 'Meeting',
  whatsapp: 'WhatsApp',
}

export type Tone = 'positive' | 'neutral' | 'negative'

export interface Interaction {
  id: string
  rmId: string
  /** ISO date-time */
  at: string
  kind: InteractionKind
  clientName: string
  /** Set only for customers in this demo's own book, so the name can link to Client 360 */
  clientId?: string
  topic: string
  outcome: string
  tone: Tone
}

export interface SoldOrder {
  id: string
  at: string
  clientName: string
  clientId?: string
  productName: string
  productType: ProductType
  type: OrderType
  amount: number
  status: OrderStatus
}

export interface RmActivity {
  interactions: Interaction[]
  orders: SoldOrder[]
}

/* ---------- Nudges ---------- */

export interface Nudge {
  id: string
  kra: KraId
  title: string
  detail: string
  /** Clients or pages to open */
  links: { label: string; to: string }[]
  action: { label: string; to: string }
}
