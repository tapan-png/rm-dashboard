/**
 * Fake US Strategies API. Reads the fixtures in src/mocks/usStrategies.ts,
 * works out returns, AUM and LRS from them, and keeps every change (IC
 * decisions on rebalances, the basket targets they change, and invest orders
 * started here) in localStorage under one key.
 *
 * Unlike MF model portfolios there is no client approval for a rebalance:
 * once the IC approves, it applies to every invested client's holdings.
 */
import { addDays, differenceInCalendarDays, format, parseISO, subDays } from 'date-fns'
import { myCustomers, customerById } from '@/api/customerStore'
import { createOrder, getOrders } from '@/api/orders'
import { FY_START, LRS_OTHER_USD, US_AS_OF, US_BASKET_SERIES, US_BASKETS, US_BENCHMARK_SERIES, US_FX_SERIES, US_INVESTMENTS, US_REBALANCES, US_SECURITIES, USD_INR } from '@/mocks/usStrategies'
import type { Client } from '@/types/client'
import type { Order } from '@/types/order'
import {
  LRS_LIMIT_USD,
  US_BENCHMARK_LABEL,
  type UsBasket,
  type UsBasketStats,
  type UsBenchmarkId,
  type UsConstituent,
  type UsDualReturn,
  type UsExecution,
  type UsFxPoint,
  type UsInvestment,
  type UsNavPoint,
  type UsRebalanceEvent,
  type UsTrade,
} from '@/types/usStrategies'

export { USD_INR, US_AS_OF, LRS_LIMIT_USD }

const KEY = 'rm-dashboard:us-rebalances'
const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

/** How long a just-approved rebalance shows as approved, then executing, before it's done (ms) */
const APPROVED_FOR = 3000
const DONE_AFTER = 12000

interface Decision {
  approve: boolean
  note: string
  by: string
  /** ISO */
  at: string
}

interface InvestRecord {
  orderId: string
  ref: string
  clientId: string
  basketId: string
  usd: number
  at: string
}

interface Store {
  decisions: Record<string, Decision>
  /** Basket targets changed by approved rebalances */
  baskets: Record<string, { constituents: UsConstituent[]; lastRebalancedOn: string }>
  invests: InvestRecord[]
}

function load(): Store {
  const empty: Store = { decisions: {}, baskets: {}, invests: [] }
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...empty, ...(JSON.parse(raw) as Partial<Store>) }
  } catch {
    // Private mode or bad data: start clean
  }
  return empty
}
function save(s: Store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // Storage unavailable: changes last until refresh
  }
}

/* ---------- Series maths ---------- */

/** The last point on or before a date, or undefined when the series starts later */
export function pointAt<T extends { date: string }>(series: T[], date: string): T | undefined {
  let lo = 0
  let hi = series.length - 1
  let found: T | undefined
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (series[mid].date <= date) {
      found = series[mid]
      lo = mid + 1
    } else hi = mid - 1
  }
  return found
}

const fxAt = (date: string) => pointAt(US_FX_SERIES, date)?.rate ?? US_FX_SERIES[0].rate

/** US$ and ₹ return between two dates, %; null when the series hadn't started */
function dual(series: UsNavPoint[], from: string, to: string, annualiseYears?: number): UsDualReturn | null {
  const a = pointAt(series, from)
  const b = pointAt(series, to)
  if (!a || !b || series[0].date > from) return null
  const usd = b.nav / a.nav
  const inr = usd * (fxAt(b.date) / fxAt(a.date))
  const ann = (x: number) => (annualiseYears ? Math.pow(x, 1 / annualiseYears) : x)
  return { usd: (ann(usd) - 1) * 100, inr: (ann(inr) - 1) * 100 }
}

export type UsPeriod = '1m' | '6m' | '1y' | '3y' | 'launch'

export const US_PERIOD_LABEL: Record<UsPeriod, string> = { '1m': '1M', '6m': '6M', '1y': '1Y', '3y': '3Y', launch: 'Since launch' }

/** First date of a period ending on the as-of date */
export function periodStart(period: UsPeriod, launchedOn: string): string {
  const end = parseISO(US_AS_OF)
  const days = { '1m': 30, '6m': 182, '1y': 365, '3y': 1095 } as const
  return period === 'launch' ? launchedOn : format(subDays(end, days[period]), 'yyyy-MM-dd')
}

export function statsOf(series: UsNavPoint[]): UsBasketStats {
  const first = series[0].date
  const years = differenceInCalendarDays(parseISO(US_AS_OF), parseISO(first)) / 365.25
  const weekly = series.slice(-53).map((p, i, a) => (i ? p.nav / a[i - 1].nav - 1 : 0)).slice(1)
  const mean = weekly.reduce((s, r) => s + r, 0) / Math.max(1, weekly.length)
  const sd = Math.sqrt(weekly.reduce((s, r) => s + (r - mean) ** 2, 0) / Math.max(1, weekly.length - 1))
  let peak = series[0].nav
  let dd = 0
  for (const p of series) {
    peak = Math.max(peak, p.nav)
    dd = Math.min(dd, p.nav / peak - 1)
  }
  return {
    m1: dual(series, periodStart('1m', first), US_AS_OF),
    m6: dual(series, periodStart('6m', first), US_AS_OF),
    y1: dual(series, periodStart('1y', first), US_AS_OF),
    y3: dual(series, periodStart('3y', first), US_AS_OF, 3),
    sinceLaunch: dual(series, first, US_AS_OF, years >= 1 ? years : undefined) ?? { usd: 0, inr: 0 },
    sinceLaunchAnnualised: years >= 1,
    volatility: sd * Math.sqrt(52) * 100,
    maxDrawdown: dd * 100,
  }
}

/* ---------- Baskets, holdings, events ---------- */

/** Baskets with any targets the IC has since changed */
export function allBaskets(): UsBasket[] {
  const s = load()
  return US_BASKETS.map((b) => (s.baskets[b.id] ? { ...b, ...s.baskets[b.id] } : b))
}

const navNow = (basketId: string) => US_BASKET_SERIES[basketId].at(-1)?.nav ?? 100
const navOn = (basketId: string, date: string) => pointAt(US_BASKET_SERIES[basketId], date)?.nav ?? 100

export interface UsHoldingRow {
  investment: UsInvestment
  client?: Client
  units: number
  valueUsd: number
  gainUsd: number
  /** % on money put in, US$ */
  gainPct: number
}

function holdingRow(i: UsInvestment): UsHoldingRow {
  const units = i.investedUsd / navOn(i.basketId, i.since)
  const valueUsd = units * navNow(i.basketId)
  return { investment: i, client: customerById(i.clientId), units, valueUsd, gainUsd: valueUsd - i.investedUsd, gainPct: (valueUsd / i.investedUsd - 1) * 100 }
}

/** One client's trades for a set of weight changes, on a date */
function tradesFor(e: Pick<UsRebalanceEvent, 'basketId' | 'changes'>, i: UsInvestment, date: string): { sold: UsTrade[]; bought: UsTrade[] } {
  const value = (i.investedUsd / navOn(e.basketId, i.since)) * navOn(e.basketId, date)
  // Prices then: today's price scaled by how the basket has moved since
  const scale = navOn(e.basketId, date) / navNow(e.basketId)
  const sold: UsTrade[] = []
  const bought: UsTrade[] = []
  for (const c of e.changes) {
    const usd = ((c.to - c.from) / 100) * value
    if (Math.abs(usd) < 1) continue
    const price = (US_SECURITIES[c.ticker]?.price ?? 100) * scale
    const t = { ticker: c.ticker, usd: Math.abs(usd), units: Math.abs(usd) / price }
    ;(usd < 0 ? sold : bought).push(t)
  }
  return { sold, bought }
}

/** Every rebalance with decisions applied, timing worked out and each client's execution */
export function allUsEvents(now = new Date()): UsRebalanceEvent[] {
  const s = load()
  return US_REBALANCES.map((fixture) => {
    const d = s.decisions[fixture.id]
    let e: UsRebalanceEvent = { ...fixture }
    let phase = 1 // share of clients done
    if (d && fixture.status === 'suggested') {
      e = { ...e, decidedAt: d.at, decidedBy: d.by, icNote: d.note }
      if (!d.approve) e.status = 'rejected'
      else {
        const ms = now.getTime() - parseISO(d.at).getTime()
        if (ms < APPROVED_FOR) {
          e.status = 'approved'
          phase = 0
        } else if (ms < DONE_AFTER) {
          e.status = 'executing'
          phase = (ms - APPROVED_FOR) / (DONE_AFTER - APPROVED_FOR)
        } else {
          e.status = 'done'
          e.completedAt = new Date(parseISO(d.at).getTime() + DONE_AFTER).toISOString()
        }
      }
    }
    if (e.status === 'approved' || e.status === 'executing' || e.status === 'done') {
      const on = (e.decidedAt ?? e.createdAt).slice(0, 10)
      const invested = US_INVESTMENTS.filter((i) => i.basketId === e.basketId && i.since <= on)
      const seededExecuting = fixture.status === 'executing'
      e.executions = invested.map((i, idx): UsExecution => {
        const done = e.status === 'done' || (seededExecuting ? idx % 3 !== 2 : idx < Math.floor(phase * invested.length))
        const at = e.status === 'done' ? (e.completedAt ?? e.decidedAt) : e.decidedAt ? addDays(parseISO(e.decidedAt), 1).toISOString() : undefined
        return { clientId: i.clientId, ...tradesFor(e, i, on), status: done ? 'done' : 'pending', at: done ? (seededExecuting || e.status === 'done' ? at : now.toISOString()) : undefined }
      })
    }
    return e
  })
}

/** Suggested rebalances waiting for the IC (for the IC queue) */
export const pendingUsRebalances = () => allUsEvents().filter((e) => e.status === 'suggested')

export const usBasketById = (id: string) => allBaskets().find((b) => b.id === id)

/** Weights after a set of changes: removes, re-weights and adds */
export function applyChanges(constituents: UsConstituent[], changes: UsRebalanceEvent['changes']): UsConstituent[] {
  const out = constituents.map((c) => ({ ...c }))
  for (const ch of changes) {
    const at = out.findIndex((c) => c.ticker === ch.ticker)
    if (ch.to <= 0) {
      if (at >= 0) out.splice(at, 1)
    } else if (at >= 0) out[at].weight = ch.to
    else out.push({ ticker: ch.ticker, name: ch.name, type: ch.type, category: ch.category, weight: ch.to })
  }
  return out.sort((a, b) => (a.type === b.type ? b.weight - a.weight : a.type === 'stock' ? -1 : 1))
}

/* ---------- Page data ---------- */

export interface UsBasketRow {
  basket: UsBasket
  series: UsNavPoint[]
  stats: UsBasketStats
  aumUsd: number
  holdings: UsHoldingRow[]
  /** Weight in single stocks and in ETFs, % */
  stockPct: number
  etfPct: number
}

export interface UsBenchmarkRow {
  id: UsBenchmarkId
  label: string
  series: UsNavPoint[]
  stats: UsBasketStats
}

export interface UsLrsRow {
  client: Client
  /** Sent this financial year through Billions' baskets, US$ */
  basketsUsd: number
  /** Invest orders started here, not yet done or cancelled */
  pendingUsd: number
  /** Declared outside Billions */
  otherUsd: number
  usedUsd: number
  remainingUsd: number
  /** Used, % of the limit */
  pct: number
}

export interface UsStrategiesData {
  asOf: string
  usdInr: number
  fyStart: string
  baskets: UsBasketRow[]
  benchmarks: UsBenchmarkRow[]
  fx: UsFxPoint[]
  events: UsRebalanceEvent[]
  /** Every client who can invest (resident individuals), with LRS used, most used first */
  lrs: UsLrsRow[]
}

/** LRS is for resident individuals: no HUFs, trusts, LLPs or companies, and not leads */
export const lrsEligible = (c: Client) => c.stage !== 'lead' && !c.entity && c.relation !== 'huf'

const OPEN: Order['status'][] = ['awaiting', 'approved', 'processing']

function lrsRows(orders: Order[]): UsLrsRow[] {
  const s = load()
  const status = new Map(orders.map((o) => [o.id, o.status]))
  return myCustomers()
    .filter(lrsEligible)
    .map((client) => {
      const basketsUsd = US_INVESTMENTS.filter((i) => i.clientId === client.id).reduce((t, i) => t + i.thisFyUsd, 0)
      const pendingUsd = s.invests.filter((r) => r.clientId === client.id && OPEN.includes(status.get(r.orderId) ?? 'cancelled')).reduce((t, r) => t + r.usd, 0)
      const otherUsd = LRS_OTHER_USD[client.id] ?? 0
      const usedUsd = basketsUsd + pendingUsd + otherUsd
      return { client, basketsUsd, pendingUsd, otherUsd, usedUsd, remainingUsd: Math.max(0, LRS_LIMIT_USD - usedUsd), pct: (usedUsd / LRS_LIMIT_USD) * 100 }
    })
    .sort((a, b) => b.usedUsd - a.usedUsd || a.client.name.localeCompare(b.client.name))
}

export async function getUsStrategies(): Promise<UsStrategiesData> {
  const [orders] = await Promise.all([getOrders(), delay()])
  const baskets = allBaskets().map((basket): UsBasketRow => {
    const series = US_BASKET_SERIES[basket.id]
    const holdings = US_INVESTMENTS.filter((i) => i.basketId === basket.id)
      .map(holdingRow)
      .sort((a, b) => b.valueUsd - a.valueUsd)
    const stockPct = basket.constituents.filter((c) => c.type === 'stock').reduce((s, c) => s + c.weight, 0)
    return { basket, series, stats: statsOf(series), aumUsd: holdings.reduce((s, h) => s + h.valueUsd, 0), holdings, stockPct, etfPct: 100 - stockPct }
  })
  const benchmarks = (['sp500', 'ndx'] as const).map((id) => ({ id, label: US_BENCHMARK_LABEL[id], series: US_BENCHMARK_SERIES[id], stats: statsOf(US_BENCHMARK_SERIES[id]) }))
  return { asOf: US_AS_OF, usdInr: USD_INR, fyStart: FY_START, baskets, benchmarks, fx: US_FX_SERIES, events: allUsEvents(), lrs: lrsRows(orders) }
}

/* ---------- Writes ---------- */

/** IC approves or rejects a suggested rebalance. Approval changes the basket's targets for every client straight away. */
export async function decideUsRebalance(id: string, approve: boolean, note: string, by: string): Promise<UsRebalanceEvent> {
  await delay()
  const e = allUsEvents().find((x) => x.id === id)
  if (!e) throw new Error('We couldn’t find that rebalance.')
  if (e.status !== 'suggested') throw new Error('This rebalance has already been decided.')
  const text = note.trim()
  if (!approve && text.length < 10) throw new Error('Say why, in at least 10 characters.')
  const s = load()
  const at = new Date().toISOString()
  s.decisions[id] = { approve, note: text || 'Approved as proposed.', by, at }
  if (approve) {
    const basket = allBaskets().find((b) => b.id === e.basketId)
    if (basket) s.baskets[basket.id] = { constituents: applyChanges(basket.constituents, e.changes), lastRebalancedOn: at.slice(0, 10) }
  }
  save(s)
  return allUsEvents().find((x) => x.id === id) ?? e
}

export interface UsInvestInput {
  clientId: string
  basketId: string
  usd: number
}

/** Starts a lump-sum order for one client; it goes to their app for approval and counts against their LRS while open */
export async function investInBasket(input: UsInvestInput): Promise<Order> {
  const basket = usBasketById(input.basketId)
  const client = customerById(input.clientId)
  if (!basket || !client) throw new Error('Pick a client and a basket.')
  if (!lrsEligible(client)) throw new Error(`${client.name} can’t invest under LRS.`)
  if (input.usd < basket.minUsd) throw new Error(`The minimum for ${basket.name} is US$${basket.minUsd.toLocaleString('en-IN')}.`)
  const row = lrsRows(await getOrders()).find((r) => r.client.id === client.id)
  if (row && input.usd > row.remainingUsd) throw new Error(`That’s over ${client.name.split(' ')[0]}’s LRS left this year.`)
  const order = await createOrder({
    clientId: client.id,
    productId: `us-basket:${basket.id}`,
    type: 'lumpsum',
    amount: Math.round(input.usd * USD_INR),
    note: `US Strategies · ${basket.name} (${basket.code}) · US$${input.usd.toLocaleString('en-IN')} at ₹${USD_INR} a dollar, under LRS`,
  })
  const s = load()
  s.invests.push({ orderId: order.id, ref: order.ref, clientId: client.id, basketId: basket.id, usd: input.usd, at: order.createdAt })
  save(s)
  return order
}

/** Clears every US Strategies change (for Reset demo data) */
export function resetUsStrategies() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // ignore
  }
}
