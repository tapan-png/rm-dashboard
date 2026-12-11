/**
 * Links between the house view and the research universe: which view covers a
 * category, the picks behind a view, and where a category's full list lives.
 */
import { recommendedIn, categoriesOf } from '@/api/research'
import { CLASS_VIEWS, type SubView } from '@/mocks/houseView'
import type { AssetType, ResearchAssetClass, Security } from '@/types/research'

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** The house view that covers a universe category, if any */
export function subViewFor(assetType: AssetType, category: string): { sub: SubView; classId: ResearchAssetClass } | undefined {
  for (const cv of CLASS_VIEWS) {
    const sub = cv.subs.find((s) => s.covers.some((c) => c.assetType === assetType && norm(c.category) === norm(category)))
    if (sub) return { sub, classId: cv.id }
  }
  return undefined
}

/** Billions' picks behind a sub-view: the top recommended in each category it covers, best score first */
export function picksFor(sub: SubView, n = 3): Security[] {
  const seen = new Set<string>()
  const out: Security[] = []
  for (const ref of sub.covers) {
    // Match the universe's own spelling of the category
    const cat = categoriesOf(ref.assetType).find((c) => norm(c) === norm(ref.category))
    if (!cat) continue
    for (const s of recommendedIn(ref.assetType, cat, n)) {
      if (!seen.has(s.id)) {
        seen.add(s.id)
        out.push(s)
      }
    }
  }
  return out.sort((a, b) => a.rank - b.rank || b.score - a.score).slice(0, n)
}

/** The full category list on Research › Products */
export function productsPath(assetType: AssetType, category?: string): string {
  const q = category ? `?category=${encodeURIComponent(category)}` : ''
  switch (assetType) {
    case 'mf':
    case 'sif':
    case 'pms':
      return `/research/products/${assetType}${q}`
    case 'aif':
      return category && /long|short|absolute|cat ?iii|long only/i.test(category) ? `/research/products/cat-iii${q}` : `/research/products/private-funds${q}`
    default:
      return '/research/products'
  }
}

export const securityPath = (s: Security) => `/research/security/${encodeURIComponent(s.id)}`

const r1 = (n: number) => Math.abs(n).toFixed(1)

/** One line on why research likes it, from its numbers */
export function reasonFor(s: Security): string {
  const parts: string[] = []
  if (s.returns.y3 !== null) {
    const gap = s.returns.y3 - s.benchmarkReturns.y3
    parts.push(gap >= 0 ? `Beat its benchmark by ${r1(gap)} pts a year over 3 years` : `Trailed its benchmark by ${r1(gap)} pts a year over 3 years`)
  } else {
    const gap = s.returns.y1 - s.benchmarkReturns.y1
    parts.push(gap >= 0 ? `Ahead of its benchmark by ${r1(gap)} pts in its first year` : `Under three years old; behind its benchmark by ${r1(gap)} pts this year`)
  }
  if (s.prevRank && s.prevRank > s.rank) parts.push(`up ${s.prevRank - s.rank} in rank this month`)
  else if (s.costPct !== undefined && s.costPct > 0 && s.costPct < 0.8) parts.push(`low cost at ${s.costPct.toFixed(2)}%`)
  else if (s.risk === 'low' || s.risk === 'moderate') parts.push('with low swings')
  return parts.join('; ')
}
