/**
 * Fake API for Billions Allocate (MF model portfolios). Reads the fixtures in
 * src/mocks/allocate.ts; every change (new or edited models, IC decisions,
 * tactical tilts, fund statuses, rebalance events) is kept in localStorage.
 */
import { addDays, format } from 'date-fns'
import { ACTION_REASONS, ADOPTION_HISTORY, ALLOCATE_TODAY, driftByCategory, MASTER_MODELS, MODEL_STATS, REBALANCE_EVENTS, UNIVERSE } from '@/mocks/allocate'
import { seeded } from '@/mocks/products'
import {
  CATEGORY_SLEEVE,
  type AllocCategory,
  type AssetSleeve,
  type EventFunnel,
  type EventPreview,
  type FundStatus,
  type HealthState,
  type MasterModel,
  type ModelStats,
  type RebalanceEvent,
  type TacticalOverlay,
  type UniverseFund,
} from '@/types/allocate'

const KEY = 'rm-dashboard:allocate'
const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

interface Store {
  /** New models and edited copies of fixture models, by id */
  models: Record<string, MasterModel>
  events: Record<string, RebalanceEvent>
  fundStatus: Record<string, FundStatus>
  seq: number
}

function load(): Store {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { models: {}, events: {}, fundStatus: {}, seq: 1, ...(JSON.parse(raw) as Partial<Store>) }
  } catch {
    // Private mode or bad data: start clean
  }
  return { models: {}, events: {}, fundStatus: {}, seq: 1 }
}
function save(s: Store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // Storage full or unavailable: changes last for this visit only
  }
}

export const today = () => ALLOCATE_TODAY
const ymd = (d: Date) => format(d, 'yyyy-MM-dd')

/* ---------- Reads ---------- */

export function allModels(): MasterModel[] {
  const s = load()
  const fixed = MASTER_MODELS.map((m) => s.models[m.id] ?? m)
  const added = Object.values(s.models).filter((m) => !MASTER_MODELS.some((x) => x.id === m.id))
  return [...fixed, ...added].sort((a, b) => a.riskLevel - b.riskLevel || a.name.localeCompare(b.name))
}

export function universe(): UniverseFund[] {
  const s = load()
  return UNIVERSE.map((f) => (s.fundStatus[f.id] ? { ...f, status: s.fundStatus[f.id] } : f))
}

export function allEvents(): RebalanceEvent[] {
  const s = load()
  const fixed = REBALANCE_EVENTS.map((e) => s.events[e.id] ?? e)
  const added = Object.values(s.events).filter((e) => !REBALANCE_EVENTS.some((x) => x.id === e.id))
  return [...added, ...fixed].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** Stats for a model; a new model has no investors yet */
export function statsOf(modelId: string): ModelStats | undefined {
  return MODEL_STATS.find((s) => s.modelId === modelId)
}

export interface AllocateData {
  models: MasterModel[]
  stats: ModelStats[]
  universe: UniverseFund[]
  events: RebalanceEvent[]
  adoption: typeof ADOPTION_HISTORY
  reasons: typeof ACTION_REASONS
}

export async function getAllocate(): Promise<AllocateData> {
  await delay()
  const stats = MODEL_STATS
  // Scale the reasons to the investors who actually need action
  const actionable = stats.reduce((s, x) => s + x.health.p3 + x.health.p2 + x.health.p1 + x.health.p0, 0)
  const base = ACTION_REASONS.reduce((s, r) => s + r.count, 0)
  let left = actionable
  const reasons = ACTION_REASONS.map((r, i) => {
    const count = i === ACTION_REASONS.length - 1 ? left : Math.round((r.count * actionable) / base)
    left -= count
    return { ...r, count }
  })
  return { models: allModels(), stats, universe: universe(), events: allEvents(), adoption: ADOPTION_HISTORY, reasons }
}

export { driftByCategory }

/* ---------- Model maths ---------- */

/** Soft band around a target: ± min(5 pp, 20% of target) */
export const softBand = (target: number) => Math.min(5, target * 0.2)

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
export function resolveSlots(m: MasterModel, list: UniverseFund[] = universe()): ResolvedSlot[] {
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

/** The SIF sleeve for the Advanced variant (₹25 L+): its fund and where its weight comes from */
export function sifSlot(m: MasterModel, list: UniverseFund[] = universe()) {
  if (!m.sifSleeve) return null
  const fund = list.filter((f) => f.category === m.sifSleeve!.category && (f.status === 'preferred' || f.status === 'approved')).sort((a, b) => b.score - a.score)[0]
  return { ...m.sifSleeve, fund }
}

export interface Check {
  label: string
  ok: boolean
  detail: string
  hard: boolean
}

/** Every check a model must pass before it can publish */
export function validateModel(m: MasterModel, list: UniverseFund[] = universe()): Check[] {
  const total = m.categories.reduce((s, c) => s + c.target, 0)
  const eff = effectiveTargets(m)
  const effTotal = Object.values(eff).reduce((s, v) => s + v, 0)
  const slotsOk = m.categories.every((c) => Math.abs(c.slots.reduce((s, x) => s + x.weight, 0) - c.target) < 0.01)
  const inRange = m.categories.filter((c) => c.target < c.tacticalMin || c.target > c.tacticalMax)
  const tiltOut = m.categories.filter((c) => (eff[c.category] ?? 0) < c.tacticalMin || (eff[c.category] ?? 0) > c.tacticalMax)
  const overMax = m.categories.filter((c) => (eff[c.category] ?? 0) > c.hardMax)
  const slots = resolveSlots(m, list)
  const empty = slots.filter((s) => !s.fund)
  const byAmc = new Map<string, number>()
  for (const s of slots) if (s.fund) byAmc.set(s.fund.amc, (byAmc.get(s.fund.amc) ?? 0) + s.weight)
  const topAmc = [...byAmc.entries()].sort((a, b) => b[1] - a[1])[0]
  const topScheme = [...slots].sort((a, b) => b.weight - a.weight)[0]
  const sl = sleeves(m, true)
  const equityCap = m.riskLevel <= 1 ? 0 : m.riskLevel === 2 ? 25 : m.riskLevel === 3 ? 40 : m.riskLevel === 4 ? 60 : m.riskLevel === 5 ? 85 : 95
  return [
    { label: 'Category weights add to 100%', ok: Math.abs(total - 100) < 0.01, detail: `${total}%`, hard: true },
    { label: 'Tactical tilts net to zero', ok: Math.abs(effTotal - total) < 0.01, detail: `${effTotal - total >= 0 ? '+' : ''}${(effTotal - total).toFixed(1)} pp`, hard: true },
    { label: 'Rank slots add to each category', ok: slotsOk, detail: slotsOk ? 'All match' : 'Some categories don’t add up', hard: true },
    { label: 'Targets inside tactical ranges', ok: inRange.length === 0 && tiltOut.length === 0, detail: inRange.length || tiltOut.length ? [...inRange, ...tiltOut].map((c) => c.category).join(', ') : 'All inside', hard: true },
    { label: 'Below category hard maxima', ok: overMax.length === 0, detail: overMax.length ? overMax.map((c) => c.category).join(', ') : 'All below', hard: true },
    { label: `Equity within ${equityCap}% for risk level ${m.riskLevel}`, ok: sl.equity <= equityCap, detail: `${sl.equity.toFixed(0)}% equity`, hard: true },
    { label: 'Every slot has an eligible fund', ok: empty.length === 0, detail: empty.length ? empty.map((s) => `${s.category} #${s.rank}`).join(', ') : `${slots.length} funds resolved`, hard: true },
    { label: 'One AMC at most 35%', ok: !topAmc || topAmc[1] <= 35, detail: topAmc ? `${topAmc[0]} ${topAmc[1].toFixed(0)}%` : '–', hard: false },
    { label: 'One scheme at most 35%', ok: !topScheme || topScheme.weight <= 35, detail: topScheme?.fund ? `${topScheme.fund.name} ${topScheme.weight}%` : '–', hard: false },
  ]
}

/** Returns over a period from the NAV series, % (yearly for 3 years) */
export function periodReturns(s: ModelStats) {
  const n = s.nav
  const last = n[n.length - 1]
  const back = (k: number) => n[n.length - 1 - k]
  const r = (k: number, key: 'model' | 'benchmark') => (last[key] / back(k)[key] - 1) * 100
  const cagr = (key: 'model' | 'benchmark') => (Math.pow(last[key] / n[0][key], 12 / (n.length - 1)) - 1) * 100
  return {
    m1: { model: r(1, 'model'), bm: r(1, 'benchmark') },
    m3: { model: r(3, 'model'), bm: r(3, 'benchmark') },
    m6: { model: r(6, 'model'), bm: r(6, 'benchmark') },
    y1: { model: r(12, 'model'), bm: r(12, 'benchmark') },
    y3: { model: cagr('model'), bm: cagr('benchmark') },
  }
}

export const actionableOf = (h: Record<HealthState, number>) => h.p3 + h.p2 + h.p1 + h.p0

/* ---------- Model writes ---------- */

/** The next major version after the latest one: v1.8 becomes v2.0 */
function nextVersion(m: MasterModel) {
  const last = m.versions[m.versions.length - 1]?.version ?? 'v0.0'
  const major = Number(last.slice(1).split('.')[0]) || 0
  return `v${major + 1}.0`
}

function nextId(s: Store, prefix: string) {
  s.seq += 1
  return `${prefix}-${Date.now().toString(36)}-${s.seq}`
}

/** Create a draft model, or save changes to one. Published models get a new draft version through the IC. */
export async function saveModel(m: MasterModel): Promise<MasterModel> {
  await delay()
  const s = load()
  const id = m.id || nextId(s, 'am')
  const saved = { ...m, id, createdAt: m.createdAt || ymd(today()) }
  s.models[id] = saved
  save(s)
  return saved
}

export async function setModelStatus(id: string, status: MasterModel['status'], note: string, by: string): Promise<void> {
  await delay()
  const s = load()
  const m = allModels().find((x) => x.id === id)
  if (!m) return
  const versions = [...m.versions]
  if (status === 'published') versions.push({ version: nextVersion(m), at: ymd(today()), by, note })
  s.models[id] = { ...m, status, versions }
  save(s)
}

/** A tactical tilt goes to the IC first; approving makes it active */
export async function proposeOverlay(modelId: string, o: Omit<TacticalOverlay, 'id' | 'status'>): Promise<void> {
  await delay()
  const s = load()
  const m = allModels().find((x) => x.id === modelId)!
  s.models[modelId] = { ...m, overlays: [...m.overlays, { ...o, id: nextId(s, 'ov'), status: 'proposed' }] }
  save(s)
}

export async function decideOverlay(modelId: string, overlayId: string, approve: boolean): Promise<void> {
  await delay()
  const s = load()
  const m = allModels().find((x) => x.id === modelId)!
  const overlays = approve ? m.overlays.map((o) => (o.id === overlayId ? { ...o, status: 'active' as const, approvedBy: `IC, ${format(today(), 'd MMM yyyy')}` } : o)) : m.overlays.filter((o) => o.id !== overlayId)
  const versions = approve ? [...m.versions, { version: nextVersion(m), at: ymd(today()), by: 'IC', note: 'Tactical tilt approved' }] : m.versions
  s.models[modelId] = { ...m, overlays, versions }
  save(s)
}

export async function endOverlay(modelId: string, overlayId: string): Promise<void> {
  await delay()
  const s = load()
  const m = allModels().find((x) => x.id === modelId)!
  s.models[modelId] = { ...m, overlays: m.overlays.map((o) => (o.id === overlayId ? { ...o, status: 'expired' as const, expiresOn: ymd(today()) } : o)) }
  save(s)
}

/** Research changes a fund's status; models pick up the change on their next generated version */
export async function setFundStatus(fundId: string, status: FundStatus): Promise<void> {
  await delay()
  const s = load()
  s.fundStatus[fundId] = status
  save(s)
}

/* ---------- Rebalance events ---------- */

export interface NewEvent {
  type: RebalanceEvent['type']
  title: string
  reason: string
  modelIds: string[]
  fromFundId?: string
  toFundId?: string
  deltas?: RebalanceEvent['deltas']
  implementation: RebalanceEvent['implementation']
  priority: RebalanceEvent['priority']
  reviewBy: string
  expiresOn?: string
}

/** What an event would do across the chosen models, before anyone approves it */
export function previewEvent(e: NewEvent): EventPreview {
  const rnd = seeded(`${e.type}-${e.modelIds.join()}-${e.fromFundId ?? ''}-${JSON.stringify(e.deltas ?? {})}`)
  const stats = MODEL_STATS.filter((s) => e.modelIds.includes(s.modelId))
  const models = allModels().filter((m) => e.modelIds.includes(m.id))
  const subs = stats.reduce((s, x) => s + x.subscribers, 0)
  const aumAll = stats.reduce((s, x) => s + x.aum, 0)
  // Share of each model's money the event touches
  let share = 0
  if (e.fromFundId) {
    const slotShare = models.reduce((s, m) => s + resolveSlots(m).filter((x) => x.fund?.id === e.fromFundId).reduce((a, x) => a + x.weight, 0), 0) / Math.max(1, models.length)
    share = (slotShare || 6 + rnd() * 6) / 100
  } else if (e.deltas) share = Object.values(e.deltas).reduce((s, v) => s + Math.abs(v ?? 0), 0) / 200
  else share = 0.06 + rnd() * 0.05
  const affectedShare = e.type === 'drift' ? 0.12 + rnd() * 0.08 : e.fromFundId ? 0.55 + rnd() * 0.3 : 0.85
  const affected = Math.round(subs * affectedShare)
  const actionable = Math.round(affected * (e.implementation === 'contribution-first' ? 0.45 : 0.85))
  const aum = Math.round((aumAll * affectedShare * share) / 100000) * 100000
  const sells = e.implementation === 'contribution-first' || e.type === 'hold-only' ? 0 : e.implementation === 'immediate' ? 1 : 0.6
  const turnover = Math.round((aum * sells) / 100000) * 100000
  return {
    affected,
    actionable,
    aum,
    turnover,
    estTax: Math.round((turnover * 0.025) / 10000) * 10000,
    estExitLoad: Math.round((turnover * (e.implementation === 'immediate' ? 0.004 : 0.002)) / 10000) * 10000,
    blocked: Math.round(affected * 0.03),
  }
}

export async function createEvent(e: NewEvent, by: string): Promise<RebalanceEvent> {
  await delay()
  const s = load()
  const id = nextId(s, 'ev')
  const ref = `RB-26-${12 + Object.keys(s.events).filter((k) => !REBALANCE_EVENTS.some((x) => x.id === k)).length + 1}`
  const ev: RebalanceEvent = { ...e, id, ref, status: 'draft', source: 'manager', createdBy: by, createdAt: ymd(today()), preview: previewEvent(e) }
  s.events[id] = ev
  save(s)
  return ev
}

function updateEvent(id: string, fn: (e: RebalanceEvent) => RebalanceEvent) {
  const s = load()
  const e = allEvents().find((x) => x.id === id)
  if (!e) return
  s.events[id] = fn(e)
  save(s)
}

export async function submitEvent(id: string): Promise<void> {
  await delay()
  updateEvent(id, (e) => ({ ...e, status: 'ic-review' }))
}

export async function decideEvent(id: string, approve: boolean, note: string): Promise<void> {
  await delay()
  updateEvent(id, (e) => {
    if (!approve) return { ...e, status: 'rejected', icNote: note }
    const p = e.preview
    // Just published: proposals are out, a few investors have already replied
    const funnel: EventFunnel = { proposed: p.actionable, accepted: Math.round(p.actionable * 0.08), declined: Math.round(p.actionable * 0.01), pending: 0, executing: Math.round(p.actionable * 0.03), completed: Math.round(p.actionable * 0.05) }
    funnel.pending = funnel.proposed - funnel.accepted - funnel.declined
    return { ...e, status: 'published', icNote: note, publishedAt: ymd(today()), funnel }
  })
}

export async function closeEvent(id: string): Promise<void> {
  await delay()
  updateEvent(id, (e) => ({ ...e, status: 'closed', closedAt: ymd(today()) }))
}

export async function deleteDraftEvent(id: string): Promise<void> {
  await delay()
  const s = load()
  delete s.events[id]
  save(s)
}

export const defaultReviewBy = (priority: RebalanceEvent['priority']) => ymd(addDays(today(), priority === 'P0' ? 1 : priority === 'P1' ? 7 : priority === 'P2' ? 30 : 90))

/** Clears every Allocate change (used by Reset demo data) */
export function resetAllocate() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // ignore
  }
}
