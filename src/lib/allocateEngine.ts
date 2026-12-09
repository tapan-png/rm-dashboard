/**
 * The Allocate engine's pure rules, shared by the MF Portfolio dashboard and
 * the client model portfolios: effective targets (strategic plus active
 * tilts), and the fund each rank slot resolves to from the research universe.
 */
import { CATEGORY_SLEEVE, type AllocCategory, type AssetSleeve, type MasterModel, type ModelPortfolioLike, type UniverseFund } from '@/types/allocate'

/** Strategic targets with active tactical tilts applied */
export function effectiveTargets(m: MasterModel): Record<string, number> {
  const out: Record<string, number> = {}
  for (const c of m.categories) out[c.category] = c.target
  for (const o of m.overlays.filter((x) => x.status === 'active')) for (const [k, v] of Object.entries(o.deltas)) out[k] = (out[k] ?? 0) + (v ?? 0)
  return out
}

/** Equity, debt and gold, % (strategic or effective) */
export function sleeves(m: MasterModel, effective = false): Record<AssetSleeve, number> {
  const t = effective ? effectiveTargets(m) : Object.fromEntries(m.categories.map((c) => [c.category, c.target]))
  const out: Record<AssetSleeve, number> = { equity: 0, debt: 0, gold: 0 }
  for (const [k, v] of Object.entries(t)) out[CATEGORY_SLEEVE[k as AllocCategory]] += v
  return out
}

export interface ResolvedSlot {
  category: AllocCategory
  rank: number
  weight: number
  fund?: UniverseFund
  /** Why the top-ranked fund wasn't used */
  skipped: string[]
}

/** The engine's fund choice for each slot: highest-ranked eligible fund, no fund twice */
export function resolveSlots(m: MasterModel, list: UniverseFund[]): ResolvedSlot[] {
  const used = new Set<string>()
  const eff = effectiveTargets(m)
  const out: ResolvedSlot[] = []
  for (const c of m.categories) {
    // Tilts scale the category's slots
    const scale = c.target ? (eff[c.category] ?? c.target) / c.target : 1
    const ranked = list.filter((f) => f.category === c.category).sort((a, b) => b.score - a.score)
    for (const sl of [...c.slots].sort((a, b) => a.rank - b.rank)) {
      const skipped: string[] = []
      let pick: UniverseFund | undefined
      for (const f of ranked) {
        if (used.has(f.id)) {
          skipped.push(`${f.name}: already selected`)
          continue
        }
        if (f.status !== 'preferred' && f.status !== 'approved') {
          skipped.push(`${f.name}: ${f.status === 'hold-only' ? 'hold only' : f.status}`)
          continue
        }
        if (!f.open) {
          skipped.push(`${f.name}: closed to new money`)
          continue
        }
        if (f.score < 85) {
          skipped.push(`${f.name}: score ${f.score}, below 85`)
          continue
        }
        pick = f
        break
      }
      if (pick) used.add(pick.id)
      out.push({ category: c.category, rank: sl.rank, weight: +(sl.weight * scale).toFixed(1), fund: pick, skipped })
    }
  }
  return out
}


/**
 * A master model as the client side sees it: its resolved funds with whole
 * weights adding to 100, ready for proposals and the client's portfolio.
 */
export function toClientModel(m: MasterModel, list: UniverseFund[], expectedReturn: number): ModelPortfolioLike {
  const byFund = new Map<string, number>()
  for (const s of resolveSlots(m, list)) if (s.fund) byFund.set(s.fund.productId ?? s.fund.id, (byFund.get(s.fund.productId ?? s.fund.id) ?? 0) + s.weight)
  const total = [...byFund.values()].reduce((a, b) => a + b, 0) || 1
  // Whole percentages by largest remainder so they add to exactly 100
  const raw = [...byFund.entries()].map(([productId, w]) => ({ productId, exact: (w / total) * 100 }))
  const funds = raw.map((r) => ({ productId: r.productId, weight: Math.floor(r.exact) }))
  let left = 100 - funds.reduce((a, f) => a + f.weight, 0)
  for (const i of raw.map((r, i) => ({ i, rem: r.exact - Math.floor(r.exact) })).sort((a, b) => b.rem - a.rem).map((x) => x.i)) {
    if (left <= 0) break
    funds[i].weight += 1
    left -= 1
  }
  const tilt = m.overlays.find((o) => o.status === 'active')
  return {
    id: m.id,
    name: m.name,
    riskLabel: m.riskLabel,
    riskLevel: m.riskLevel,
    horizon: m.horizonMin === 0 ? 'Any horizon, money needed soon' : `${m.horizonMin} years or more`,
    expectedReturn,
    note: tilt ? `Tactical tilt until ${tilt.expiresOn}: ${Object.entries(tilt.deltas).map(([k, v]) => `${k} ${(v ?? 0) > 0 ? '+' : '−'}${Math.abs(v ?? 0)} pp`).join(', ')}.` : undefined,
    funds: funds.filter((f) => f.weight > 0).sort((a, b) => b.weight - a.weight),
  }
}

