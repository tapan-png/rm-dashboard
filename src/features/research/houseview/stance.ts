import type { Conviction } from '@/mocks/houseView'
import type { Stance } from '@/types/research'

export const STANCE_LABEL: Record<Stance, string> = { overweight: 'Overweight', neutral: 'Neutral', underweight: 'Underweight' }
export const CONVICTION_LABEL: Record<Conviction, string> = { high: 'High', medium: 'Medium', low: 'Low' }
export const STANCE_RANK: Record<Stance, number> = { underweight: 0, neutral: 1, overweight: 2 }
export const CONVICTION_RANK: Record<Conviction, number> = { low: 0, medium: 1, high: 2 }

export const sign = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '')

/** "+12.4%" / "−3.1%" as text */
export const signedText = (value: number, digits = 1, suffix = '%') => `${sign(value)}${Math.abs(value).toFixed(digits)}${suffix}`

export function convictionChange(now: Conviction, prev: Conviction) {
  if (now === prev) return null
  return CONVICTION_RANK[now] > CONVICTION_RANK[prev] ? `raised from ${CONVICTION_LABEL[prev]}` : `cut from ${CONVICTION_LABEL[prev]}`
}

