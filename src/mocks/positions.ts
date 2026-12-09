/**
 * The mutual funds each client holds through Billions (about 35% of their AUM).
 * src/mocks/portfolio.ts builds full holdings from these plus the client's other
 * Billions products, adding up exactly to their AUM.
 */
import { CLIENTS } from '@/mocks/clients'
import { PRODUCTS, seeded } from '@/mocks/products'

export interface Position {
  clientId: string
  productId: string
  /** Current value, ₹ */
  value: number
}

const FUNDS = PRODUCTS.filter((p) => p.type === 'mf')
const roundTo = (n: number, step: number) => Math.max(step, Math.round(n / step) * step)

export const POSITIONS: Position[] = CLIENTS.filter((c) => c.stage === 'client').flatMap((c) => {
  const rnd = seeded('pos-' + c.id)
  const n = 2 + Math.floor(rnd() * 4)
  const ids = new Set<string>()
  // About a third of the book holds Banyan Small Cap, which the house view has turned negative on
  if (rnd() < 0.35) ids.add('mf-banyan-smallcap')
  while (ids.size < n) ids.add(FUNDS[Math.floor(rnd() * FUNDS.length)].id)
  // Mutual funds are about 35% of each client's assets with Billions
  const weights = [...ids].map(() => 0.5 + rnd())
  const total = weights.reduce((s, w) => s + w, 0)
  return [...ids].map((productId, i) => ({ clientId: c.id, productId, value: roundTo((c.aum * 0.35 * weights[i]) / total, 1000) }))
})

export const positionsOf = (clientId: string) => POSITIONS.filter((p) => p.clientId === clientId)
export const holdingValue = (clientId: string, productId: string) =>
  POSITIONS.find((p) => p.clientId === clientId && p.productId === productId)?.value ?? 0
