/**
 * Helpers for the Model portfolios tab: labels, implementation variants by
 * ticket size, and copies of a model as a new draft.
 */
import { addMonths, format } from 'date-fns'
import { resolveSlots, sifSlot, today, type ResolvedSlot } from '@/api/allocate'
import { formatCompactINR } from '@/lib/format'
import { CATEGORY_SLEEVE, type AllocCategory, type AssetSleeve, type MasterModel, type UniverseFund } from '@/types/allocate'

export const RISK_LABELS: Record<number, string> = {
  1: 'Capital preservation',
  2: 'Conservative',
  3: 'Moderately conservative',
  4: 'Balanced',
  5: 'Growth',
  6: 'Aggressive growth',
}

export const ymd = (d: Date) => format(d, 'yyyy-MM-dd')

/** "+2 pp", "−5 pp", "0 pp" */
export const pp = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(+n.toFixed(1))} pp`

/** 12.5 -> "12.5%" */
export const pc = (n: number) => `${+n.toFixed(1)}%`

export const currentVersion = (m: MasterModel) => m.versions[m.versions.length - 1]?.version ?? '–'

export const activeTilts = (m: MasterModel) => m.overlays.filter((o) => o.status === 'active')

export const fundCount = (m: MasterModel, list: UniverseFund[]) => new Set(resolveSlots(m, list).flatMap((s) => (s.fund ? [s.fund.id] : []))).size

/** Uppercase codes, unique across every model */
export function uniqueCode(base: string, models: MasterModel[], exceptId = '') {
  const taken = new Set(models.filter((m) => m.id !== exceptId).map((m) => m.code))
  if (!taken.has(base)) return base
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`
}

/** A published model copied into a new draft; it goes through the IC before it replaces anything */
export function draftCopy(m: MasterModel, models: MasterModel[], by: string, asDuplicate: boolean): MasterModel {
  return {
    ...structuredClone(m),
    id: '',
    name: asDuplicate ? `${m.name} (copy)` : m.name,
    code: uniqueCode(asDuplicate ? `${m.code}-COPY` : `${m.code}-NEXT`, models),
    status: 'draft',
    overlays: [],
    versions: [{ version: 'v0.1', at: ymd(today()), by, note: `Draft from ${m.code} ${currentVersion(m)}` }],
    createdAt: '',
  }
}

/* ---------- Implementation variants by ticket ---------- */

export interface Variant {
  id: 'starter' | 'core' | 'diversified' | 'advanced'
  label: string
  ticket: string
  min: number
  max: number
}

export const VARIANTS: Variant[] = [
  { id: 'starter', label: 'Starter', ticket: `Under ${formatCompactINR(50000)}`, min: 1, max: 3 },
  { id: 'core', label: 'Core', ticket: `${formatCompactINR(50000)} – ${formatCompactINR(500000)}`, min: 3, max: 5 },
  { id: 'diversified', label: 'Diversified', ticket: `${formatCompactINR(500000)} – ${formatCompactINR(2500000)}`, min: 5, max: 8 },
  { id: 'advanced', label: 'Advanced', ticket: `${formatCompactINR(2500000)} and above`, min: 6, max: 10 },
]

export interface VariantLine {
  key: string
  category: AllocCategory
  rank: number
  fund?: UniverseFund
  weight: number
  sif?: boolean
}

export interface VariantPlan {
  variant: Variant
  lines: VariantLine[]
  sleeves: Record<AssetSleeve, number>
  /** Fewer slots than the variant's minimum */
  short: boolean
  sifNote?: string
}

/** The top-N slots by weight (at least one per sleeve), renormalised to 100% within each sleeve; Advanced adds the SIF sleeve where it can */
export function variantPlans(m: MasterModel, list: UniverseFund[]): VariantPlan[] {
  const slots = resolveSlots(m, list).filter((s): s is ResolvedSlot & { fund: UniverseFund } => !!s.fund)
  const byWeight = [...slots].sort((a, b) => b.weight - a.weight)
  const sif = sifSlot(m, list)
  return VARIANTS.map((v) => {
    // The largest slot of each sleeve first, so a small ticket keeps the mix; then the next largest
    const firsts = (['equity', 'debt', 'gold'] as const).flatMap((k) => byWeight.filter((s) => CATEGORY_SLEEVE[s.category] === k).slice(0, 1))
    const picked = [...firsts, ...byWeight.filter((s) => !firsts.includes(s))].slice(0, v.max).sort((a, b) => b.weight - a.weight)
    // Scale up within each sleeve, so equity, debt and gold stay at the model's mix
    const sleeveAll: Record<AssetSleeve, number> = { equity: 0, debt: 0, gold: 0 }
    const sleevePicked: Record<AssetSleeve, number> = { equity: 0, debt: 0, gold: 0 }
    for (const s of slots) sleeveAll[CATEGORY_SLEEVE[s.category]] += s.weight
    for (const s of picked) sleevePicked[CATEGORY_SLEEVE[s.category]] += s.weight
    const total = slots.reduce((a, s) => a + s.weight, 0) || 1
    let lines: VariantLine[] = picked.map((s) => {
      const k = CATEGORY_SLEEVE[s.category]
      return { key: `${s.category}-${s.rank}`, category: s.category, rank: s.rank, fund: s.fund, weight: ((s.weight / sleevePicked[k]) * sleeveAll[k] * 100) / total }
    })
    let sifNote: string | undefined
    if (v.id === 'advanced' && sif) {
      const funding = lines.filter((l) => sif.fundedFrom.includes(l.category))
      const pool = funding.reduce((s, l) => s + l.weight, 0)
      if (!sif.fund) sifNote = 'SIF sleeve left out: no eligible SIF fund'
      else if (pool < sif.pct) sifNote = 'SIF sleeve left out: not enough weight in the funding categories'
      else {
        lines = lines.map((l) => (sif.fundedFrom.includes(l.category) ? { ...l, weight: l.weight - (l.weight / pool) * sif.pct } : l))
        lines.push({ key: 'sif', category: sif.category, rank: 1, fund: sif.fund, weight: sif.pct, sif: true })
      }
    }
    const sl: Record<AssetSleeve, number> = { equity: 0, debt: 0, gold: 0 }
    for (const l of lines) sl[CATEGORY_SLEEVE[l.category]] += l.weight
    return { variant: v, lines, sleeves: sl, short: picked.length < v.min, sifNote }
  })
}

/** A starting point for a brand-new model */
export function newModelTemplate(owner: string): MasterModel {
  const row = (category: AllocCategory, target: number, slots: number[], tacticalMin: number, tacticalMax: number, hardMax: number) => ({
    category,
    target,
    slots: slots.map((weight, i) => ({ rank: i + 1, weight })),
    tacticalMin,
    tacticalMax,
    hardMax,
  })
  return {
    id: '',
    code: '',
    name: '',
    riskLevel: 4,
    riskLabel: RISK_LABELS[4],
    horizonMin: 5,
    objective: '',
    benchmark: '',
    status: 'draft',
    categories: [row('Large cap', 30, [20, 10], 25, 35, 40), row('Flexi cap', 20, [20], 15, 25, 30), row('High-quality debt', 40, [25, 15], 30, 50, 55), row('Gold FoF', 10, [10], 5, 15, 20)],
    overlays: [],
    owner,
    reviewOn: ymd(addMonths(today(), 6)),
    versions: [],
    createdAt: '',
  }
}
