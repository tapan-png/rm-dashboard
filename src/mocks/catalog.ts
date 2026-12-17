/**
 * Everything an RM can invest a client in. Every mutual fund in the market is
 * investable (research covers 561 schemes); Billions' role is to pick the best,
 * which research marks as "Billions pick". SIFs, PMS and AIFs stay limited to
 * the products Billions distributes (src/mocks/products.ts), as those need
 * empanelment.
 */
import { MARKET_UNIVERSE } from '@/mocks/marketUniverse'
import { PRODUCTS } from '@/mocks/products'
import type { Security } from '@/types/research'
import type { Fundamentals, HouseView, Product } from '@/types/product'

const EQUITY_EXIT = '1% if redeemed within 1 year'
const DEBT = new Set(['Liquid', 'Money market', 'Short duration', 'Corporate bond', 'Gilt', 'Dynamic bond'])

/** Typical market-cap mix by category, for look-through splits */
const CAPS: Record<string, [number, number, number]> = {
  'Large cap': [88, 10, 2],
  'Index funds': [95, 5, 0],
  'Flexi cap': [62, 24, 14],
  'Large & mid cap': [52, 40, 8],
  'Mid cap': [8, 72, 20],
  'Small cap': [3, 20, 77],
  ELSS: [64, 24, 12],
  'Value & contra': [66, 22, 12],
  Focused: [70, 20, 10],
  'Sectoral & thematic': [60, 25, 15],
  'Balanced advantage': [80, 14, 6],
  'Aggressive hybrid': [72, 20, 8],
  'Multi-asset': [78, 16, 6],
}

const houseViewOf = (s: Security): HouseView => (s.action === 'Buy' || s.action === 'Accumulate' ? 'positive' : s.action === 'Hold' ? 'neutral' : 'negative')

function fundamentalsOf(s: Security): Fundamentals {
  const caps = CAPS[s.category]
  if (caps) return { largeCapPct: caps[0], midCapPct: caps[1], smallCapPct: caps[2], ...(s.category === 'Balanced advantage' ? { netEquityPct: 60 } : s.category === 'Multi-asset' ? { netEquityPct: 55 } : {}) }
  if (DEBT.has(s.category)) return { ytmPct: s.ytmPct ?? 7, durationYrs: s.category === 'Liquid' || s.category === 'Money market' ? 0.2 : s.category === 'Gilt' ? 9 : 3 }
  return {}
}

function toProduct(s: Security): Product {
  const debt = DEBT.has(s.category) || s.category === 'Arbitrage'
  return {
    id: s.id,
    type: 'mf',
    name: s.name,
    house: s.house,
    category: s.category,
    benchmark: s.benchmark ?? '',
    risk: s.risk,
    houseView: houseViewOf(s),
    aumCr: s.sizeCr,
    launched: `${s.launchYear ?? 2015}-01-01`,
    manager: '',
    managerSince: `${s.launchYear ?? 2015}-01-01`,
    minInvestment: 1000,
    minSip: 500,
    costPct: s.costPct ?? 0.8,
    costRegularPct: s.costPct,
    exitLoad:
      s.category === 'Liquid' ? 'Graded, up to 0.007% within 7 days'
      : debt || s.category === 'Index funds' ? 'None'
      : s.category === 'Arbitrage' ? '0.25% within 30 days'
      : s.category === 'ELSS' ? 'Nil · 3-year lock-in'
      : s.category === 'Gold FoF' ? '1% if redeemed within 15 days'
      : EQUITY_EXIT,
    lockIn: s.category === 'ELSS' ? '3 years' : undefined,
    returns: { y1: s.returns.y1, y3: s.returns.y3, y5: s.returns.y5, y10: null, sinceLaunch: s.returns.y3 ?? s.returns.y1 },
    benchmarkReturns: s.benchmarkReturns,
    stdDevPct: s.volatilityPct ?? 0,
    sharpe: 0,
    maxDrawdownPct: s.maxDrawdownPct ?? 0,
    fundamentals: fundamentalsOf(s),
    holdings: [],
  }
}

/** Every product an RM can invest in: Billions' own products, plus every mutual fund in the market */
export const CATALOG: Product[] = [...PRODUCTS, ...MARKET_UNIVERSE.filter((s) => s.assetType === 'mf' && !s.productId).map(toProduct)]

const byId = new Map(CATALOG.map((p) => [p.id, p]))
export const catalogProduct = (id: string | undefined): Product | undefined => (id ? byId.get(id) : undefined)

/** Research's view on a product, when research covers it */
const researchById = new Map(MARKET_UNIVERSE.map((s) => [s.productId ?? s.id, s]))
export const researchOf = (productId: string): Security | undefined => researchById.get(productId)
