/**
 * Research data: every security in the market by asset type and category,
 * ranked and scored. CONTRACT: the Products agent fills in the universe and
 * scoring (src/mocks/marketUniverse.ts); other pages only use these exports.
 */
import { MARKET_UNIVERSE as UNIVERSE } from '@/mocks/marketUniverse'
import type { AssetType, Security } from '@/types/research'

export const allSecurities = (): Security[] => UNIVERSE

export const securitiesOf = (assetType: AssetType, category?: string): Security[] =>
  UNIVERSE.filter((s) => s.assetType === assetType && (!category || s.category === category)).sort((a, b) => a.rank - b.rank)

export const categoriesOf = (assetType: AssetType): string[] => [...new Set(UNIVERSE.filter((s) => s.assetType === assetType).map((s) => s.category))]

/** The few Billions actually recommends in a category, best first */
export const recommendedIn = (assetType: AssetType, category: string, n = 5): Security[] => securitiesOf(assetType, category).filter((s) => s.recommended).slice(0, n)

export const securityById = (id: string): Security | undefined => UNIVERSE.find((s) => s.id === id)
