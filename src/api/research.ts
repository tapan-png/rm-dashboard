/**
 * Research data: every security in the market by asset type and category,
 * ranked and scored. CONTRACT: the Products agent fills in the universe and
 * scoring (src/mocks/marketUniverse.ts); other pages only use these exports.
 */
import { FACTOR_DEFS, MARKET_BOND_METRICS, MARKET_STOCK_METRICS, MARKET_UNIVERSE as UNIVERSE } from '@/mocks/marketUniverse'
import { catalogProduct } from '@/mocks/catalog'
import type { Product } from '@/types/product'
import type { AssetType, BondMetrics, Security, StockMetrics } from '@/types/research'

export const allSecurities = (): Security[] => UNIVERSE

export const securitiesOf = (assetType: AssetType, category?: string): Security[] =>
  UNIVERSE.filter((s) => s.assetType === assetType && (!category || s.category === category)).sort((a, b) => a.rank - b.rank)

export const categoriesOf = (assetType: AssetType): string[] => [...new Set(UNIVERSE.filter((s) => s.assetType === assetType).map((s) => s.category))]

/** The few Billions actually recommends in a category, best first */
export const recommendedIn = (assetType: AssetType, category: string, n = 5): Security[] => securitiesOf(assetType, category).filter((s) => s.recommended).slice(0, n)

export const securityById = (id: string): Security | undefined => UNIVERSE.find((s) => s.id === id)

/* ---------- Additions from the Products build ---------- */

export { FACTOR_DEFS }

const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

/** Async list for pages that show loading states: one asset type, or everything */
export async function getSecurities(assetType?: AssetType): Promise<Security[]> {
  await delay()
  return assetType ? UNIVERSE.filter((s) => s.assetType === assetType) : UNIVERSE
}

/** Async single security; undefined when the id isn't covered */
export async function getSecurity(id: string): Promise<Security | undefined> {
  await delay()
  return securityById(id)
}

/** Everything else in the security's category, best first */
export const peersOf = (s: Security): Security[] => securitiesOf(s.assetType, s.category)

/** The security on the research list that matches a Billions shelf product */
export const securityForProduct = (productId: string): Security | undefined => UNIVERSE.find((s) => s.productId === productId)

export const stockMetricsOf = (id: string): StockMetrics | undefined => MARKET_STOCK_METRICS[id]
export const bondMetricsOf = (id: string): BondMetrics | undefined => MARKET_BOND_METRICS[id]

/**
 * The product to invest in for a security: every mutual fund in the market,
 * plus the SIFs, PMS and AIFs Billions distributes.
 */
export const shelfProductOf = (s: Pick<Security, 'productId'> & Partial<Pick<Security, 'id' | 'assetType'>>): Product | undefined => catalogProduct(s.productId ?? (s.assetType === 'mf' ? s.id : undefined))
