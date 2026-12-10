import { format } from 'date-fns'
import { formatCompactINR, formatNumber } from '@/lib/format'
import { KRA, type KraResult, type KraUnit, type PeriodInfo, type Tone } from './types'

/* ---------- Numbers ---------- */

/** A KRA value in its unit: ₹ compact, or a count */
export function formatKra(unit: KraUnit, n: number) {
  return unit === 'count' ? formatNumber(n) : formatCompactINR(n)
}

/** With a +/− sign, for gaps against pace */
export function formatSignedKra(unit: KraUnit, n: number) {
  const v = unit === 'count' ? Math.round(n) : n
  if (unit === 'count' ? v === 0 : Math.abs(v) < 500) return unit === 'count' ? '0' : formatCompactINR(0)
  const abs = formatKra(unit, Math.abs(v))
  return (v > 0 ? '+' : '−') + abs
}

export const unitSuffix = (unit: KraUnit) => (unit === 'inrMonthly' ? ' a month' : '')

/* ---------- Pace ---------- */

export type PaceTone = 'positive' | 'caution' | 'negative'

/** On or ahead of an even pace, a little behind, or well behind */
export function paceTone(r: Pick<KraResult, 'pace' | 'pct'>): PaceTone {
  if (r.pct >= 100 || r.pace >= 100) return 'positive'
  if (r.pace >= 85) return 'caution'
  return 'negative'
}

export const TONE_CHIP: Record<PaceTone, string> = {
  positive: 'bg-positive-100/60 text-positive-900',
  caution: 'bg-caution-100 text-caution-1000',
  negative: 'bg-negative-100/70 text-negative-800',
}

export const TONE_TEXT: Record<PaceTone, string> = {
  positive: 'text-positive-800',
  caution: 'text-caution-800',
  negative: 'text-negative-800',
}

export const TONE_DOT: Record<Tone, string> = {
  positive: 'bg-positive-700',
  neutral: 'bg-caution-600',
  negative: 'bg-negative-700',
}

/** "+₹1.2 Cr ahead of pace" / "−3 behind pace" / "Target met" */
export function paceText(r: KraResult) {
  const unit = KRA[r.id].unit
  if (r.pct >= 100) return 'Target met'
  const g = unit === 'count' ? Math.round(r.gap) : r.gap
  if (unit === 'count' ? g === 0 : Math.abs(g) < 500) return r.pace >= 100 ? 'On pace' : 'Just behind pace'
  return `${formatSignedKra(unit, g)} ${g > 0 ? 'ahead of' : 'behind'} pace`
}

/** What's still needed each remaining week */
export function perWeekText(r: KraResult, period: PeriodInfo) {
  const unit = KRA[r.id].unit
  const left = r.target - r.achieved
  if (r.pct >= 100) return 'Target met. Anything more counts towards your rank.'
  if (period.weeksLeft < 0.15) return `Period over: ${formatKra(unit, left)} short.`
  if (unit === 'count') {
    const more = Math.ceil(left)
    const pace = r.perWeek < 0.75 ? `one every ${Math.max(2, Math.round(1 / r.perWeek))} weeks` : `${+r.perWeek.toFixed(1)} a week`
    return `${more} more by ${format(period.end, 'd MMM')}, about ${pace}`
  }
  return `${formatCompactINR(r.perWeek)}${unitSuffix(unit)} ${KRA[r.id].kind === 'level' ? 'of growth ' : ''}a week to hit target`
}

/** "Ahead of 75% of RMs" and a short badge for where an RM stands */
export function standingBadge(rank: number, n: number, score: number): { label: string; tone: PaceTone; percentile: number } {
  const percentile = n > 1 ? Math.round(((n - rank) / (n - 1)) * 100) : 100
  if (rank === 1) return { label: 'Top of the board', tone: 'positive', percentile }
  if (score >= 100) return { label: 'On pace', tone: 'positive', percentile }
  if (score >= 85) return { label: 'Close to pace', tone: 'caution', percentile }
  return { label: 'Needs a push', tone: 'negative', percentile }
}
