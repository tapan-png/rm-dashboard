import { addDays, endOfMonth, format, isAfter, parseISO, setDate, startOfDay, startOfMonth } from 'date-fns'
import { CLIENTS } from '@/mocks/clients'
import { MOCK_BATCHES, MOCK_ORDERS } from '@/mocks/orders'
import { holdingValue } from '@/mocks/positions'
import { PRODUCTS } from '@/mocks/products'
import { SIPS } from '@/mocks/sips'
import type { Client } from '@/types/client'
import type { Product } from '@/types/product'
import { APPROVAL_DAYS, type BulkBatch, type Order, type OrderType, type Sip, type SipDebit } from '@/types/order'

/**
 * Fake orders API. Generated history plus orders the RM creates here, which are
 * kept in localStorage along with changes (reminders, cancellations).
 */
const ORDERS_KEY = 'rm-dashboard:orders'
const BATCHES_KEY = 'rm-dashboard:batches'
const PATCH_KEY = 'rm-dashboard:order-changes'
const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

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
    // Storage unavailable: changes last until refresh
  }
}

/** Requests nobody approved in time show as expired. */
function settle(o: Order, now: Date): Order {
  return o.status === 'awaiting' && isAfter(now, parseISO(o.expiresAt)) ? { ...o, status: 'expired', updatedAt: o.expiresAt } : o
}

function allOrders(): Order[] {
  const patches = read<Record<string, Partial<Order>>>(PATCH_KEY, {})
  const now = new Date()
  return [...MOCK_ORDERS, ...read<Order[]>(ORDERS_KEY, [])]
    .map((o) => settle({ ...o, ...patches[o.id] }, now))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function getOrders(): Promise<Order[]> {
  await delay()
  return allOrders()
}

export async function getBatches(): Promise<BulkBatch[]> {
  await delay()
  return [...MOCK_BATCHES, ...read<BulkBatch[]>(BATCHES_KEY, [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** Synchronous, for the order sheet */
export const ordersOfBatch = (batchId: string) => allOrders().filter((o) => o.batchId === batchId)

let refSeq = Number(localStorage.getItem('rm-dashboard:order-seq') ?? 8000)
const nextRef = () => {
  refSeq += 1
  try {
    localStorage.setItem('rm-dashboard:order-seq', String(refSeq))
  } catch {
    // ignore
  }
  return `BIL-26-${String(refSeq).padStart(6, '0')}`
}

export interface NewOrder {
  clientId: string
  productId: string
  toProductId?: string
  type: OrderType
  amount: number
  sipDay?: number
  note?: string
}

function makeOrder(input: NewOrder, now: Date, batchId?: string): Order {
  return {
    ...input,
    id: crypto.randomUUID(),
    ref: nextRef(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    status: 'awaiting',
    batchId,
    expiresAt: addDays(now, APPROVAL_DAYS).toISOString(),
  }
}

/** One order for one client: goes to their app for approval. */
export async function createOrder(input: NewOrder): Promise<Order> {
  await delay()
  const order = makeOrder(input, new Date())
  write(ORDERS_KEY, [...read<Order[]>(ORDERS_KEY, []), order])
  return order
}

/** The same product to many clients, grouped as one bulk order. */
export async function createBulkOrder(batch: Pick<BulkBatch, 'title' | 'productId' | 'toProductId' | 'type' | 'note'>, items: NewOrder[]): Promise<BulkBatch> {
  await delay()
  if (items.length === 0) throw new Error('Pick at least one client.')
  const now = new Date()
  const id = crypto.randomUUID()
  const orders = items.map((i) => makeOrder(i, now, id))
  const created: BulkBatch = { ...batch, id, createdAt: now.toISOString(), orderIds: orders.map((o) => o.id) }
  write(ORDERS_KEY, [...read<Order[]>(ORDERS_KEY, []), ...orders])
  write(BATCHES_KEY, [...read<BulkBatch[]>(BATCHES_KEY, []), created])
  return created
}

function patch(id: string, change: Partial<Order>) {
  const all = read<Record<string, Partial<Order>>>(PATCH_KEY, {})
  all[id] = { ...all[id], ...change }
  write(PATCH_KEY, all)
}

export async function remindClient(id: string): Promise<void> {
  await delay()
  patch(id, { remindedAt: new Date().toISOString() })
}

export async function cancelOrder(id: string): Promise<void> {
  await delay()
  const now = new Date().toISOString()
  patch(id, { status: 'cancelled', updatedAt: now })
}

/* ---------- Lookups ---------- */

export const clientById = (id: string): Client | undefined => CLIENTS.find((c) => c.id === id)
export const productById = (id: string): Product | undefined => PRODUCTS.find((p) => p.id === id)

/* ---------- SIPs ---------- */

const SIP_FAILURES = ['Not enough balance in the account', 'Above the mandate limit', 'Mandate not yet approved by the bank']

export async function getSips(): Promise<Sip[]> {
  await delay()
  return SIPS
}

/** The debit date of a SIP in a given month (days past the month's end move to its last day). */
const debitDate = (sip: Sip, month: Date) => {
  const last = endOfMonth(month).getDate()
  return setDate(startOfMonth(month), Math.min(sip.day, last))
}

/** Every SIP debit in a month, with what happened or will happen. */
export function debitsInMonth(sips: Sip[], month: Date, now = new Date()): SipDebit[] {
  const today = startOfDay(now)
  const out: SipDebit[] = []
  for (const sip of sips) {
    const date = debitDate(sip, month)
    if (date < parseISO(sip.startDate) || date > parseISO(sip.endDate)) continue
    const key = format(date, 'yyyy-MM-dd')
    if (sip.status === 'paused' && sip.pausedUntil && date < parseISO(sip.pausedUntil) && date >= startOfMonth(today)) {
      out.push({ sip, date: key, status: 'skipped' })
      continue
    }
    if (date >= today) {
      out.push({ sip, date: key, status: 'due' })
      continue
    }
    // Failures: the most recent `failedInRow` past debits failed
    const monthsBack = (today.getFullYear() - date.getFullYear()) * 12 + today.getMonth() - date.getMonth() - (debitDate(sip, today) > today ? 1 : 0)
    const failed = monthsBack < sip.failedInRow
    out.push({
      sip,
      date: key,
      status: failed ? 'failed' : 'success',
      failureReason: failed ? SIP_FAILURES[(sip.amount + sip.day) % SIP_FAILURES.length] : undefined,
    })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** The next debit on or after today, or null when the SIP has ended. */
export function nextDebit(sip: Sip, now = new Date()): Date | null {
  const today = startOfDay(now)
  for (let i = 0; i < 4; i++) {
    const d = debitDate(sip, new Date(today.getFullYear(), today.getMonth() + i, 1))
    if (d < today || d < parseISO(sip.startDate)) continue
    if (sip.status === 'paused' && sip.pausedUntil && d < parseISO(sip.pausedUntil)) continue
    return d <= parseISO(sip.endDate) ? d : null
  }
  return null
}

/** The latest debit before today. */
export function lastDebit(sip: Sip, now = new Date()): SipDebit | null {
  const today = startOfDay(now)
  for (let i = 0; i < 3; i++) {
    const month = new Date(today.getFullYear(), today.getMonth() - i, 1)
    const d = debitsInMonth([sip], month, now).find((x) => x.status === 'success' || x.status === 'failed')
    if (d) return d
  }
  return null
}

export async function sendSipReminder(sipId: string, kind: 'balance' | 'mandate'): Promise<void> {
  await delay()
  const all = read<Record<string, { kind: string; at: string }[]>>('rm-dashboard:sip-reminders', {})
  all[sipId] = [...(all[sipId] ?? []), { kind, at: new Date().toISOString() }]
  write('rm-dashboard:sip-reminders', all)
}

/* ---------- Holdings (mutual funds and SIFs held through Billions) ---------- */

/** Holdings change as completed orders settle: switches and redemptions take money out, buys add it. */
const settled = new Map<string, number>()
for (const o of MOCK_ORDERS) {
  if (o.status !== 'completed') continue
  const add = (productId: string, v: number) => settled.set(`${o.clientId}|${productId}`, (settled.get(`${o.clientId}|${productId}`) ?? 0) + v)
  if (o.type === 'switch' || o.type === 'redeem') add(o.productId, -o.amount)
  if (o.type === 'switch' && o.toProductId) add(o.toProductId, o.amount)
  if (o.type === 'lumpsum') add(o.productId, o.amount)
}

/** What a client holds in a fund through Billions today, ₹. */
export const holdingOf = (clientId: string, productId: string): number =>
  Math.max(0, holdingValue(clientId, productId) + (settled.get(`${clientId}|${productId}`) ?? 0))
