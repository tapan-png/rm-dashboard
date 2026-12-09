/**
 * What a client wants kept out of their portfolio: market caps, sectors,
 * companies they can't hold (executives under trading restrictions), fund
 * houses, and ethical screens. Products and plans are checked against these.
 */
import { AMC_CONFIG } from '@/mocks/arnConfig'
import type { Product } from '@/types/product'

export interface InvestmentPreferences {
  avoidSmallCaps: boolean
  avoidMidCaps: boolean
  /** Most in small caps any one fund may hold, % (blank for no limit) */
  maxSmallCapPct?: number
  sectorsToAvoid: string[]
  /** Companies they can't hold, e.g. their employer, with the reason */
  restrictedCompanies: { name: string; reason: string }[]
  /** Up to three fund houses to leave out */
  excludedAmcs: string[]
  ethical: Ethical[]
  /** Only switches that don't trigger capital gains tax */
  taxFreeSwitchesOnly: boolean
  /** Their family office signs off every trade */
  familyOfficeApproves: boolean
  notes: string
}

export type Ethical = 'tobacco' | 'alcohol' | 'gambling'

export const ETHICAL_LABEL: Record<Ethical, string> = { tobacco: 'Tobacco', alcohol: 'Alcohol', gambling: 'Gambling' }

/** Listed companies in each ethical screen */
const ETHICAL_COMPANIES: Record<Ethical, string[]> = {
  tobacco: ['ITC', 'Godfrey Phillips', 'VST Industries'],
  alcohol: ['Radico Khaitan', 'United Spirits', 'United Breweries'],
  gambling: ['Delta Corp', 'Nazara Technologies'],
}

export const SECTORS = ['Financials', 'IT', 'Energy', 'Healthcare', 'Industrials', 'Consumer staples', 'Consumer discretionary', 'Materials', 'Telecom', 'Utilities', 'Real estate', 'Auto']

export const AMC_NAMES = Object.values(AMC_CONFIG).map((a) => a.amc.replace(/ Mutual Fund$/, ''))

export const EMPTY_PREFERENCES: InvestmentPreferences = {
  avoidSmallCaps: false,
  avoidMidCaps: false,
  sectorsToAvoid: [],
  restrictedCompanies: [],
  excludedAmcs: [],
  ethical: [],
  taxFreeSwitchesOnly: false,
  familyOfficeApproves: false,
  notes: '',
}

/** A few clients start with preferences, so the demo has something to show */
export const SEEDED_PREFERENCES: Record<string, Partial<InvestmentPreferences>> = {
  'c-005': { restrictedCompanies: [{ name: 'HDFC Bank', reason: 'Senior executive; under its trading window rules' }], familyOfficeApproves: true },
  'c-011': { restrictedCompanies: [{ name: 'Bharti Airtel', reason: 'Board member' }], excludedAmcs: ['Banyan'], taxFreeSwitchesOnly: true },
  'c-030': { avoidSmallCaps: true, ethical: ['tobacco', 'alcohol'] },
  'c-015': { maxSmallCapPct: 15, sectorsToAvoid: ['Real estate'] },
}

export const hasPreferences = (p: InvestmentPreferences) =>
  p.avoidSmallCaps || p.avoidMidCaps || p.maxSmallCapPct !== undefined || p.sectorsToAvoid.length > 0 || p.restrictedCompanies.length > 0 || p.excludedAmcs.length > 0 || p.ethical.length > 0 || p.taxFreeSwitchesOnly || p.familyOfficeApproves

/** Short chips describing the preferences */
export function preferenceChips(p: InvestmentPreferences): string[] {
  const out: string[] = []
  if (p.avoidSmallCaps) out.push('No small caps')
  if (p.avoidMidCaps) out.push('No mid caps')
  if (p.maxSmallCapPct !== undefined) out.push(`Small caps under ${p.maxSmallCapPct}% a fund`)
  for (const s of p.sectorsToAvoid) out.push(`No ${s.toLowerCase()}`)
  for (const c of p.restrictedCompanies) out.push(`Can’t hold ${c.name}`)
  if (p.excludedAmcs.length) out.push(`Not ${p.excludedAmcs.join(', ')}`)
  for (const e of p.ethical) out.push(`No ${ETHICAL_LABEL[e].toLowerCase()}`)
  if (p.taxFreeSwitchesOnly) out.push('Tax-free switches only')
  if (p.familyOfficeApproves) out.push('Family office approves trades')
  return out
}

/** Why a product goes against the client's preferences; empty when it doesn't */
export function preferenceConflicts(product: Product, p: InvestmentPreferences): string[] {
  const out: string[] = []
  const f = product.fundamentals
  if (p.avoidSmallCaps && (product.category === 'Small cap' || (f.smallCapPct ?? 0) >= 25)) out.push('Small caps')
  if (p.avoidMidCaps && (product.category === 'Mid cap' || (f.midCapPct ?? 0) >= 35)) out.push('Mid caps')
  if (p.maxSmallCapPct !== undefined && (f.smallCapPct ?? 0) > p.maxSmallCapPct) out.push(`${f.smallCapPct}% small caps`)
  if (p.excludedAmcs.some((a) => product.house.startsWith(a))) out.push(`${product.house} is left out`)
  for (const c of p.restrictedCompanies) if (product.holdings.some((h) => h.name === c.name)) out.push(`Holds ${c.name}`)
  const total = product.holdings.reduce((s, h) => s + h.weight, 0) || 1
  for (const sector of p.sectorsToAvoid) {
    const w = (product.holdings.filter((h) => h.sector === sector).reduce((s, h) => s + h.weight, 0) / total) * 100
    if (w >= 10) out.push(`${Math.round(w)}% ${sector.toLowerCase()}`)
  }
  for (const e of p.ethical) {
    const hit = product.holdings.find((h) => ETHICAL_COMPANIES[e].includes(h.name))
    if (hit) out.push(`Holds ${hit.name} (${ETHICAL_LABEL[e].toLowerCase()})`)
  }
  return out
}
