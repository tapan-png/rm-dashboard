/**
 * Fake API for the Home page: one snapshot of the RM's book for the day, built
 * from the same customers, orders, SIPs, proposals, calendar and reminders the
 * other screens use, plus the market overview and research reading list.
 * What the RM ticks off or reads here is kept in localStorage.
 */
import { addDays, endOfDay, isSameMonth, parseISO, startOfDay } from 'date-fns'
import { getEvents } from '@/api/calendar'
import { getCustomers, getProposals } from '@/api/customers'
import { getApplications } from '@/api/onboarding'
import { debitsInMonth, getOrders, getSips, lastDebit } from '@/api/orders'
import { getReminders } from '@/api/reminders'
import { aumHistory } from '@/mocks/portfolio'
import { HOUSE_VIEW_NOTE, MARKET, MARKET_ASOF, RESEARCH_ITEMS, type MarketQuote, type ResearchItem } from '@/mocks/research'
import type { CalendarEvent, CalendarReminder } from '@/types/calendar'
import type { Client } from '@/types/client'
import type { Proposal } from '@/types/engagement'
import type { Application } from '@/types/onboarding'
import type { Order, Sip } from '@/types/order'

const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

export interface HomeSnapshot {
  /** The RM's own customers: clients, app users and leads */
  customers: Client[]
  orders: Order[]
  sips: Sip[]
  proposals: Proposal[]
  /** Account openings and PMS investments under way or done */
  applications: Application[]
  /** Everything on today's calendar */
  events: CalendarEvent[]
  /** Client dates and market events from today through the next 7 days */
  reminders: CalendarReminder[]
}

/** Everything the Home page needs about the RM's book, in one round trip. */
export async function getHomeSnapshot(now: Date): Promise<HomeSnapshot> {
  const day = startOfDay(now)
  const [customers, orders, sips, proposals, applications, events, reminders] = await Promise.all([
    getCustomers(),
    getOrders(),
    getSips(),
    getProposals(),
    getApplications(),
    getEvents(day, endOfDay(now)),
    getReminders(day, addDays(day, 8)),
  ])
  const mine = new Set(customers.map((c) => c.id))
  return {
    customers,
    orders: orders.filter((o) => mine.has(o.clientId)),
    sips: sips.filter((s) => mine.has(s.clientId)),
    proposals: proposals.filter((p) => mine.has(p.clientId)),
    applications,
    events,
    reminders: reminders.filter((r) => !r.clientId || mine.has(r.clientId)),
  }
}

/* ---------- Book KPIs ---------- */

export interface BookStats {
  /** With Billions, across invested clients, ₹ */
  aum: number
  /** AUM change since last month end, % (null without history) */
  aumChangePct: number | null
  /** Book AUM at each of the last 12 month ends, oldest first */
  aumTrend: number[]
  /** Money in this month: completed lump sums and SIP debits that went through, ₹ */
  inflows: number
  /** Money out this month: completed redemptions, ₹ */
  outflows: number
  activeClients: number
  appUsers: number
  leads: number
  /** Running SIPs, ₹ a month */
  sipBook: number
  sipCount: number
  /** SIPs whose last debit failed */
  sipFailed: number
}

/** The headline numbers, worked out the same way as Clients, Order book and SIPs. */
export function bookStats(s: HomeSnapshot, now: Date): BookStats {
  const clients = s.customers.filter((c) => c.stage === 'client')
  const aum = clients.reduce((sum, c) => sum + c.aum, 0)
  const histories = clients.map((c) => aumHistory(c))
  const months = histories[0]?.length ?? 0
  const aumTrend = Array.from({ length: months }, (_, i) => histories.reduce((sum, h) => sum + (h[i]?.billions ?? 0), 0))
  const prev = aumTrend.length > 1 ? aumTrend[aumTrend.length - 2] : 0

  const thisMonth = (o: Order) => isSameMonth(parseISO(o.updatedAt), now) && o.status === 'completed'
  const lumpsums = s.orders.filter((o) => thisMonth(o) && o.type === 'lumpsum').reduce((sum, o) => sum + o.amount, 0)
  const debits = debitsInMonth(s.sips, now, now).filter((d) => d.status === 'success').reduce((sum, d) => sum + d.sip.amount, 0)
  const outflows = s.orders.filter((o) => thisMonth(o) && o.type === 'redeem').reduce((sum, o) => sum + o.amount, 0)

  const today = startOfDay(now)
  const running = s.sips.filter((x) => x.status === 'active' && parseISO(x.endDate) >= today)

  return {
    aum,
    aumChangePct: prev ? ((aum - prev) / prev) * 100 : null,
    aumTrend,
    inflows: lumpsums + debits,
    outflows,
    activeClients: clients.length,
    appUsers: s.customers.filter((c) => c.stage === 'app').length,
    leads: s.customers.filter((c) => c.stage === 'lead' && c.lead?.stage !== 'lost').length,
    sipBook: running.reduce((sum, x) => sum + x.amount, 0),
    sipCount: running.length,
    sipFailed: running.filter((x) => lastDebit(x, now)?.status === 'failed').length,
  }
}

/* ---------- Market overview ---------- */

export interface MarketOverview {
  asOf: string
  quotes: MarketQuote[]
  houseView: { updated: string; text: string }
}

export async function getMarketOverview(): Promise<MarketOverview> {
  await delay()
  return { asOf: MARKET_ASOF, quotes: MARKET, houseView: HOUSE_VIEW_NOTE }
}

/* ---------- Research reading list ---------- */

const READ_KEY = 'rm-dashboard:home-research-read'
const DONE_KEY = 'rm-dashboard:home-tasks-done'

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage unavailable: lasts until refresh
  }
}

export async function getResearch(): Promise<ResearchItem[]> {
  await delay()
  return [...RESEARCH_ITEMS].sort((a, b) => b.date.localeCompare(a.date))
}

/** Ids of research items the RM has opened */
export const readResearchIds = (): string[] => read<string[]>(READ_KEY, [])

export function markResearchRead(id: string, isRead = true) {
  const ids = readResearchIds().filter((x) => x !== id)
  write(READ_KEY, isRead ? [...ids, id] : ids)
}

/** A link the RM can send a client; client-facing copies live on the public site */
export const researchShareLink = (item: ResearchItem) => `https://billions.example/research/${item.id}`

/* ---------- Home tasks ticked off ---------- */

/** Task id → when it was ticked off, ISO */
export const readDoneTasks = (): Record<string, string> => read<Record<string, string>>(DONE_KEY, {})

export function setTaskDone(id: string, done: boolean) {
  const all = readDoneTasks()
  if (done) all[id] = new Date().toISOString()
  else delete all[id]
  write(DONE_KEY, all)
}

/* ---------- Tasks the RM adds by hand ---------- */

const MANUAL_KEY = 'rm-dashboard:home-manual-tasks'

export type ManualTaskPriority = 'high' | 'normal' | 'low'

export interface ManualTask {
  id: string
  title: string
  /** One of the RM's own customers, if the task is about someone */
  clientId?: string
  /** Due day, yyyy-MM-dd */
  due: string
  /** Time of day, HH:mm; without it the task is due by the end of the day */
  time?: string
  priority: ManualTaskPriority
  note?: string
  /** Remind the RM when it's due (stored only for now) */
  remind: boolean
  createdAt: string
  updatedAt: string
}

export type ManualTaskInput = Omit<ManualTask, 'id' | 'createdAt' | 'updatedAt'>

/** Newest first */
export const readManualTasks = (): ManualTask[] => read<ManualTask[]>(MANUAL_KEY, [])

export function saveManualTask(input: ManualTaskInput, id?: string): ManualTask {
  const all = readManualTasks()
  const at = new Date().toISOString()
  const existing = id ? all.find((t) => t.id === id) : undefined
  const saved: ManualTask = existing
    ? { ...existing, ...input, updatedAt: at }
    : { ...input, id: `mt-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, createdAt: at, updatedAt: at }
  write(MANUAL_KEY, existing ? all.map((t) => (t.id === saved.id ? saved : t)) : [saved, ...all])
  return saved
}

export function deleteManualTask(id: string) {
  write(MANUAL_KEY, readManualTasks().filter((t) => t.id !== id))
}
