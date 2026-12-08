/**
 * The RM's order history: single orders over the last ~75 days and three bulk
 * orders. Dates sit relative to when the app loads, so statuses look current.
 */
import { addDays, addHours, addMinutes } from 'date-fns'
import { CLIENTS } from '@/mocks/clients'
import { holdingValue, POSITIONS } from '@/mocks/positions'
import { PRODUCTS, seeded } from '@/mocks/products'
import type { Client } from '@/types/client'
import type { Product } from '@/types/product'
import { APPROVAL_DAYS, type BulkBatch, type Order, type OrderStatus, type OrderType } from '@/types/order'

const NOW = new Date()
const roundTo = (n: number, step: number) => Math.max(step, Math.round(n / step) * step)

let seq = 4100
const nextRef = () => `BIL-26-${String(++seq).padStart(6, '0')}`

const FAILURES = ['Payment didn’t arrive within the cut-off', 'The bank rejected the debit', 'Fund house rejected it: PAN and bank name don’t match']

const MF = PRODUCTS.filter((p) => p.type === 'mf')
const SIF = PRODUCTS.filter((p) => p.type === 'sif')
const ALTS = PRODUCTS.filter((p) => p.type === 'pms' || p.type === 'private' || p.type === 'cat3')
const INVESTED = CLIENTS.filter((c) => c.stage === 'client')

/** Status by how old the order is: recent ones are still moving, old ones have settled. */
function statusFor(rnd: () => number, ageDays: number, type: OrderType): OrderStatus {
  const r = rnd()
  if (ageDays <= 1) return r < 0.6 ? 'awaiting' : r < 0.8 ? 'approved' : 'processing'
  if (ageDays <= APPROVAL_DAYS) {
    if (r < 0.45) return 'awaiting'
    if (r < 0.55) return type === 'interest' ? 'awaiting' : 'processing'
    if (r < 0.88) return 'completed'
    return 'declined'
  }
  if (r < 0.7) return 'completed'
  if (r < 0.78) return type === 'interest' ? 'declined' : 'failed'
  if (r < 0.86) return 'declined'
  if (r < 0.96) return 'expired'
  return 'cancelled'
}

function build(
  rnd: () => number,
  client: Client,
  product: Product,
  type: OrderType,
  amount: number,
  createdAt: Date,
  extra: Partial<Order> = {},
  forced?: OrderStatus,
): Order {
  const ageDays = (NOW.getTime() - createdAt.getTime()) / 86400000
  const status = forced ?? statusFor(rnd, ageDays, type)
  const settledAfter = status === 'awaiting' ? 0 : Math.min(ageDays * 24, 6 + rnd() * 60)
  const updatedAt = addHours(createdAt, settledAfter)
  const nav = 15 + rnd() * 600
  const buys = type === 'lumpsum' || type === 'sip' || type === 'switch'
  return {
    id: `o-${seq + 1}`,
    ref: nextRef(),
    clientId: client.id,
    productId: product.id,
    type,
    amount,
    sipDay: type === 'sip' ? [1, 5, 10, 15, 20, 25][Math.floor(rnd() * 6)] : undefined,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    status,
    nav: status === 'completed' && buys ? +nav.toFixed(4) : undefined,
    units: status === 'completed' && buys ? +(amount / nav).toFixed(3) : undefined,
    failureReason: status === 'failed' ? FAILURES[Math.floor(rnd() * FAILURES.length)] : undefined,
    expiresAt: addDays(createdAt, APPROVAL_DAYS).toISOString(),
    ...extra,
  }
}

function singleOrders(): Order[] {
  const rnd = seeded('orders-v1')
  const out: Order[] = []
  for (let i = 0; i < 72; i++) {
    const createdAt = addMinutes(NOW, -Math.floor(Math.pow(rnd(), 1.4) * 75 * 24 * 60))
    // Keep orders inside working hours
    createdAt.setHours(9 + Math.floor(rnd() * 9), Math.floor(rnd() * 12) * 5, 0, 0)
    if (createdAt > NOW) createdAt.setTime(addHours(NOW, -1).getTime())
    const t = rnd()
    const type: OrderType = t < 0.42 ? 'lumpsum' : t < 0.66 ? 'sip' : t < 0.76 ? 'switch' : t < 0.88 ? 'redeem' : 'interest'
    const client = INVESTED[Math.floor(rnd() * INVESTED.length)]
    if (type === 'interest') {
      const product = ALTS[Math.floor(rnd() * ALTS.length)]
      out.push(build(rnd, client, product, type, product.minInvestment * (1 + Math.floor(rnd() * 3)), createdAt))
      continue
    }
    if (type === 'switch' || type === 'redeem') {
      const held = POSITIONS.filter((p) => p.clientId === client.id)
      const pos = held[Math.floor(rnd() * held.length)]
      const product = PRODUCTS.find((p) => p.id === pos.productId)!
      const amount = roundTo(pos.value * (0.2 + rnd() * 0.8), 1000)
      if (type === 'redeem') {
        out.push(build(rnd, client, product, type, amount, createdAt))
      } else {
        const sameHouse = MF.filter((p) => p.house === product.house && p.id !== product.id)
        const to = (sameHouse.length ? sameHouse : MF.filter((p) => p.id !== product.id))[0]
        out.push(build(rnd, client, product, type, amount, createdAt, { toProductId: to.id }))
      }
      continue
    }
    const pool = rnd() < 0.15 && client.aum > 20000000 ? SIF : MF
    const product = pool[Math.floor(rnd() * pool.length)]
    const amount =
      type === 'sip'
        ? roundTo(5000 + rnd() * 45000, 1000)
        : Math.max(product.minInvestment, roundTo(client.aum * (0.005 + rnd() * 0.04), 10000))
    out.push(build(rnd, client, product, type === 'sip' && pool === SIF ? 'lumpsum' : type, amount, createdAt))
  }
  return out
}

interface BatchSpec {
  id: string
  title: string
  productId: string
  toProductId?: string
  type: OrderType
  daysAgo: number
  clients: Client[]
  amount: (c: Client) => number
  note: string
}

function bulkOrders(): { batches: BulkBatch[]; orders: Order[] } {
  const rnd = seeded('bulk-v1')
  const product = (id: string) => PRODUCTS.find((p) => p.id === id)!
  const specs: BatchSpec[] = [
    {
      id: 'b-switch-banyan',
      title: 'Switch out of Banyan Small Cap',
      productId: 'mf-banyan-smallcap',
      toProductId: 'mf-banyan-largecap',
      type: 'switch',
      daysAgo: 19,
      clients: INVESTED.filter((c) => holdingValue(c.id, 'mf-banyan-smallcap') > 0).slice(0, 12),
      amount: (c) => holdingValue(c.id, 'mf-banyan-smallcap'),
      note: 'Research has turned negative on small caps. Moving this to the same fund house’s large cap fund.',
    },
    {
      id: 'b-altiva-baf',
      title: 'Altiva Balanced Advantage for cautious clients',
      productId: 'mf-altiva-baf',
      type: 'lumpsum',
      daysAgo: 3,
      clients: INVESTED.filter((c) => c.riskProfile !== 'aggressive' && c.kyc === 'verified').slice(0, 10),
      amount: (c) => roundTo(c.aum * 0.02, 50000),
      note: 'A steadier way to stay in equities while valuations are high.',
    },
    {
      id: 'b-induspeak-credit',
      title: 'Indus Peak Private Credit Fund II: interest',
      productId: 'pf-induspeak-credit-2',
      type: 'interest',
      daysAgo: 5,
      clients: INVESTED.filter((c) => c.accredited || c.aum >= 100000000),
      amount: () => 10000000,
      note: 'Senior secured private credit, targeting 12–13% a year. Final close is coming up.',
    },
  ]
  const batches: BulkBatch[] = []
  const orders: Order[] = []
  for (const s of specs) {
    const createdAt = addDays(NOW, -s.daysAgo)
    createdAt.setHours(11, 30, 0, 0)
    const list = s.clients.map((c) =>
      build(rnd, c, product(s.productId), s.type, s.amount(c), addMinutes(createdAt, Math.floor(rnd() * 3)), {
        toProductId: s.toProductId,
        batchId: s.id,
        note: s.note,
      }),
    )
    orders.push(...list)
    batches.push({ id: s.id, title: s.title, productId: s.productId, toProductId: s.toProductId, type: s.type, createdAt: createdAt.toISOString(), orderIds: list.map((o) => o.id), note: s.note })
  }
  return { batches, orders }
}

const bulk = bulkOrders()
export const MOCK_ORDERS: Order[] = [...singleOrders(), ...bulk.orders]
export const MOCK_BATCHES: BulkBatch[] = bulk.batches
