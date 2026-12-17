/**
 * Goal-based portfolio blending, from the Allocate strategy deck: each goal is
 * modelled on its own, then the goal portfolios are capital-weighted.
 *
 * 1. Each goal gets an equity ceiling from its remaining horizon, and uses the
 *    highest-risk published model at or below both the investor's risk level
 *    and that ceiling (model equity ≤ cap, goal horizon ≥ model's minimum).
 * 2. Goals are weighted by priority factor ÷ the sum of factors, and the
 *    combined mix is Σ(goal weight × goal model's weights).
 *
 * Pure: no storage, no clock (the caller passes `now`).
 */
import { differenceInMonths, parseISO } from 'date-fns'
import { sleeves, toClientModel } from '@/lib/allocateEngine'
import type { AssetSleeve, MasterModel, UniverseFund } from '@/types/allocate'
import type { Goal, GoalKind } from '@/types/engagement'

/** Max equity by years to the goal: [up to and including this many years, cap %] */
export const HORIZON_EQUITY_CAPS: [number, number][] = [
  [1, 0], // under 1 year (see equityCapFor)
  [3, 20],
  [5, 50],
  [7, 70],
  [10, 85],
  [Infinity, 90],
]

/** How much each kind of goal counts in the blend */
export const GOAL_FACTOR: Record<GoalKind, number> = {
  retirement: 1.5,
  education: 1.5,
  home: 1.25,
  wealth: 1,
  wedding: 1,
  emergency: 0.75,
  // Kept in cash, never invested through a model
  'cash-reserve': 0,
}

export function equityCapFor(years: number): number {
  if (years < 1) return 0
  for (const [upTo, cap] of HORIZON_EQUITY_CAPS.slice(1)) if (years <= upTo) return cap
  return 90
}

export interface GoalBlendLine {
  goalId: string
  goal: Goal
  /** Months and years left to the target date */
  months: number
  years: number
  /** Max equity for this horizon, % */
  equityCap: number
  model: MasterModel
  /** The model's equity, % */
  modelEquity: number
  factor: number
  /** Share of the plan, 0–1 */
  weight: number
}

export interface GoalBlend {
  /** Per goal; empty when no goal is selected (the risk-profile model is used) */
  goals: GoalBlendLine[]
  /** Combined fund weights, whole % adding to 100, largest first */
  funds: { productId: string; weight: number }[]
  /** Combined equity / debt / gold, %, one decimal */
  mix: Record<AssetSleeve, number>
  /** Model of the highest-weight goal, or the risk-profile model with no goals */
  primaryModelId: string
}

const r1 = (n: number) => Math.round(n * 10) / 10

/** Whole percentages by largest remainder, so they add to exactly 100 */
function wholePercents(raw: Map<string, number>): { productId: string; weight: number }[] {
  const total = [...raw.values()].reduce((a, b) => a + b, 0) || 1
  const exact = [...raw.entries()].map(([productId, w]) => ({ productId, exact: (w / total) * 100 }))
  const out = exact.map((e) => ({ productId: e.productId, weight: Math.floor(e.exact) }))
  let left = 100 - out.reduce((a, f) => a + f.weight, 0)
  for (const i of exact.map((e, i) => ({ i, rem: e.exact - Math.floor(e.exact) })).sort((a, b) => b.rem - a.rem).map((x) => x.i)) {
    if (left <= 0) break
    out[i].weight += 1
    left -= 1
  }
  return out.filter((f) => f.weight > 0).sort((a, b) => b.weight - a.weight)
}

/** Highest-risk model allowed for an investor level and an equity ceiling and horizon */
export function modelForGoal(models: MasterModel[], investorLevel: number, equityCap: number, years: number): MasterModel {
  const ok = models
    .filter((m) => m.riskLevel <= investorLevel && sleeves(m).equity <= equityCap && m.horizonMin <= years)
    .sort((a, b) => b.riskLevel - a.riskLevel)
  return ok[0] ?? [...models].sort((a, b) => a.riskLevel - b.riskLevel)[0]
}

/**
 * Blends a portfolio across goals.
 * @param riskLevel the client's risk level, 1–5 (maps to model levels 2–6)
 * @param models published master models
 * @param fallback the risk-profile model's id, used when no goal is selected
 */
export function blendForGoals(opts: { riskLevel: number; goals: Goal[]; models: MasterModel[]; universe: UniverseFund[]; now: Date; fallbackModelId: string }): GoalBlend {
  const { riskLevel, goals, models, universe, now, fallbackModelId } = opts
  const investorLevel = Math.min(6, Math.max(1, riskLevel + 1))
  const resolve = (m: MasterModel) => toClientModel(m, universe, 0).funds

  if (!goals.length || !models.length) {
    const m = models.find((x) => x.id === fallbackModelId)
    const s = m ? sleeves(m, true) : { equity: 0, debt: 0, gold: 0 }
    return { goals: [], funds: m ? resolve(m) : [], mix: { equity: r1(s.equity), debt: r1(s.debt), gold: r1(s.gold) }, primaryModelId: fallbackModelId }
  }

  const base = goals.map((g) => {
    const months = Math.max(0, differenceInMonths(parseISO(g.targetDate), now))
    const years = months / 12
    const equityCap = equityCapFor(years)
    const model = modelForGoal(models, investorLevel, equityCap, years)
    return { goalId: g.id, goal: g, months, years, equityCap, model, modelEquity: sleeves(model).equity, factor: GOAL_FACTOR[g.kind] ?? 1 }
  })
  const factorSum = base.reduce((s, b) => s + b.factor, 0) || 1
  const lines: GoalBlendLine[] = base.map((b) => ({ ...b, weight: b.factor / factorSum }))

  const byFund = new Map<string, number>()
  const mix: Record<AssetSleeve, number> = { equity: 0, debt: 0, gold: 0 }
  for (const l of lines) {
    for (const f of resolve(l.model)) byFund.set(f.productId, (byFund.get(f.productId) ?? 0) + l.weight * f.weight)
    const s = sleeves(l.model, true)
    for (const k of Object.keys(mix) as AssetSleeve[]) mix[k] += l.weight * s[k]
  }
  const primary = [...lines].sort((a, b) => b.weight - a.weight || b.model.riskLevel - a.model.riskLevel)[0]
  return {
    goals: lines,
    funds: wholePercents(byFund),
    mix: { equity: r1(mix.equity), debt: r1(mix.debt), gold: r1(mix.gold) },
    primaryModelId: primary.model.id,
  }
}

/** "Retirement 40% Growth, Buy a home 33% Conservative" */
export function describeBlend(blend: { goalId: string; modelId: string; weight: number }[], goalName: (id: string) => string, modelName: (id: string) => string): string {
  return [...blend]
    .sort((a, b) => b.weight - a.weight)
    .map((b) => `${goalName(b.goalId)} ${Math.round(b.weight * 100)}% ${modelName(b.modelId)}`)
    .join(', ')
}
