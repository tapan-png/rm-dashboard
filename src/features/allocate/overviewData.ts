/**
 * Numbers behind the Allocate Overview, worked out from the fake API's data.
 * Kept apart from the components so every section reads the same totals.
 */
import { actionableOf, periodReturns, resolveSlots, sleeves, type AllocateData } from '@/api/allocate'
import { HEALTH_ORDER, type AllocCategory, type EventFunnel, type FundStatus, type HealthState, type MasterModel, type ModelStats, type RebalanceEvent } from '@/types/allocate'

export interface ModelRow {
  model: MasterModel
  /** Undefined for a model with no investors yet */
  stats?: ModelStats
  returns?: ReturnType<typeof periodReturns>
  /** Share of total Allocate AUM, % */
  share: number
  mix: ReturnType<typeof sleeves>
}

export interface Totals {
  aum: number
  subscribers: number
  netInflow: number
  sipBook: number
  actionable: number
  health: Record<HealthState, number>
  /** accepted ÷ (accepted + declined + pending), % across live and closed events; null when none */
  adoption: number | null
  adoptionBase: number
}

export const isLive = (e: RebalanceEvent) => e.status === 'published' || e.status === 'closed'

/** accepted ÷ (accepted + declined + pending), % */
export function adoptionOf(f: EventFunnel | undefined): number | null {
  if (!f) return null
  const base = f.accepted + f.declined + f.pending
  return base ? (f.accepted / base) * 100 : null
}

export function modelRows(data: AllocateData): ModelRow[] {
  const total = data.stats.reduce((s, x) => s + x.aum, 0)
  return data.models
    .filter((m) => m.status !== 'retired' || data.stats.some((s) => s.modelId === m.id))
    .map((model) => {
      const stats = data.stats.find((s) => s.modelId === model.id)
      return {
        model,
        stats,
        returns: stats && stats.nav.length >= 13 ? periodReturns(stats) : undefined,
        share: stats && total ? (stats.aum / total) * 100 : 0,
        mix: sleeves(model, true),
      }
    })
}

export function totalsOf(data: AllocateData): Totals {
  const health = Object.fromEntries(HEALTH_ORDER.map((h) => [h, 0])) as Record<HealthState, number>
  for (const s of data.stats) for (const h of HEALTH_ORDER) health[h] += s.health[h]
  const funnels = data.events.filter(isLive).map((e) => e.funnel)
  let accepted = 0
  let base = 0
  for (const f of funnels) {
    if (!f) continue
    accepted += f.accepted
    base += f.accepted + f.declined + f.pending
  }
  return {
    aum: data.stats.reduce((s, x) => s + x.aum, 0),
    subscribers: data.stats.reduce((s, x) => s + x.subscribers, 0),
    netInflow: data.stats.reduce((s, x) => s + x.netInflow1m, 0),
    sipBook: data.stats.reduce((s, x) => s + x.sipBook, 0),
    actionable: actionableOf(health),
    health,
    adoption: base ? (accepted / base) * 100 : null,
    adoptionBase: base,
  }
}

export interface FundRow {
  id: string
  name: string
  amc: string
  category: AllocCategory
  status: FundStatus
  score: number
  y1: number
  benchmark1y: number
  /** ₹ in Allocate */
  aum: number
  /** Model ids using the fund */
  models: string[]
  /** Not in any model any more; investors still hold it while a rebalance moves them out */
  leaving?: { eventId: string; ref: string; toName?: string }
}

export const isBuyable = (s: FundStatus) => s === 'preferred' || s === 'approved'

/**
 * AUM by fund inside Allocate: each model's AUM × the weight of the slot the
 * engine resolves the fund into. Funds a rebalance is moving investors out of
 * are added with the money still to move (the event's AUM × share not yet done).
 */
export function fundContribution(data: AllocateData): FundRow[] {
  const byId = new Map<string, FundRow>()
  for (const m of data.models) {
    const st = data.stats.find((s) => s.modelId === m.id)
    if (!st) continue
    for (const slot of resolveSlots(m, data.universe)) {
      const f = slot.fund
      if (!f) continue
      const row = byId.get(f.id) ?? { id: f.id, name: f.name, amc: f.amc, category: f.category, status: f.status, score: f.score, y1: f.returns.y1, benchmark1y: f.benchmark1y, aum: 0, models: [] }
      row.aum += (st.aum * slot.weight) / 100
      if (!row.models.includes(m.id)) row.models.push(m.id)
      byId.set(f.id, row)
    }
  }
  for (const e of data.events.filter(isLive)) {
    if (!e.fromFundId || !e.funnel || !e.funnel.proposed) continue
    const f = data.universe.find((x) => x.id === e.fromFundId)
    if (!f || isBuyable(f.status)) continue
    const remaining = (e.preview.aum * Math.max(0, e.funnel.proposed - e.funnel.completed)) / e.funnel.proposed
    const to = data.universe.find((x) => x.id === e.toFundId)
    const row = byId.get(f.id) ?? { id: f.id, name: f.name, amc: f.amc, category: f.category, status: f.status, score: f.score, y1: f.returns.y1, benchmark1y: f.benchmark1y, aum: 0, models: [] }
    row.aum += remaining
    for (const id of e.modelIds) if (!row.models.includes(id)) row.models.push(id)
    row.leaving ??= { eventId: e.id, ref: e.ref, toName: to?.name }
    byId.set(f.id, row)
  }
  return [...byId.values()].sort((a, b) => b.aum - a.aum)
}

/** Growth of ₹100 rebased to the start of the period, one row per month */
export function growthSeries(rows: ModelRow[], months: 12 | 35, ids: string[], withBenchmark: boolean) {
  const series = rows.filter((r) => r.stats && ids.includes(r.model.id) && r.stats.nav.length > months)
  if (!series.length) return []
  const ref = series[0].stats!.nav
  return ref.slice(ref.length - 1 - months).map((p, i) => {
    const out: Record<string, number | string> = { month: p.month }
    for (const r of series) {
      const nav = r.stats!.nav
      const start = nav[nav.length - 1 - months]
      const at = nav[nav.length - 1 - months + i]
      out[r.model.id] = +((at.model / start.model) * 100).toFixed(2)
      if (withBenchmark) out[`${r.model.id}__bm`] = +((at.benchmark / start.benchmark) * 100).toFixed(2)
    }
    return out
  })
}

/** Series for the adoption chart and its legend */
export const ADOPTION_SERIES = [
  { key: 'accepted', label: 'Accepted', color: 'var(--m-green-700)' },
  { key: 'pending', label: 'Pending', color: 'var(--m-yellow-200)' },
  { key: 'declined', label: 'Declined', color: 'var(--m-red-700)' },
]
