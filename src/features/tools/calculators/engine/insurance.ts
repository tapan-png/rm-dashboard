/**
 * Term and health cover maths, ported from the Billions app. These size the
 * cover a family needs; Billions doesn't sell insurance, so the RM refers the
 * client to Pluto.
 */

export interface TermInput {
  age: number
  /** Yearly income */
  income: number
  /** Monthly household spending */
  spend: number
  /** Years the family needs support */
  years: number
  /** Loans outstanding */
  loans: number
  /** Goals to fund (education, wedding) */
  goals: number
  /** Investments the family could use */
  assets: number
  /** Life cover the client already has */
  existingCover: number
  inflationPct: number
  /** Return the family earns on the payout */
  returnPct: number
}

export interface TermResult {
  /** Present value of the family's expenses over `years` */
  expensesNeed: number
  totalNeed: number
  /** Recommended cover, rounded up to the next ₹25 L */
  recommended: number
  gap: number
  /** Recommended cover as a multiple of yearly income */
  incomeMultiple: number
}

export function termCalc(c: TermInput): TermResult {
  const r = c.returnPct / 100
  const g = c.inflationPct / 100
  const E = c.spend * 12
  const N = c.years
  const pv =
    Math.abs(r - g) < 1e-6 ? E * N : ((E * (1 + g)) / (r - g)) * (1 - Math.pow((1 + g) / (1 + r), N))
  const totalNeed = pv + c.loans + c.goals
  const recommended = Math.max(0, Math.ceil((totalNeed - c.assets) / 2500000) * 2500000)
  return {
    expensesNeed: pv,
    totalNeed,
    recommended,
    gap: Math.max(0, recommended - c.existingCover),
    incomeMultiple: c.income ? recommended / c.income : 0,
  }
}

export type CityType = 'metro' | 'tier2' | 'tier3'

/** [base floater for 2 adults, super top-up, parents over 60 (pair), parents under 60 (pair)] */
export const HEALTH_DEFAULTS: Record<CityType, [number, number, number, number]> = {
  metro: [1500000, 5000000, 1500000, 1000000],
  tier2: [1000000, 2500000, 1000000, 750000],
  tier3: [750000, 2500000, 750000, 500000],
}

export interface HealthInput {
  city: CityType
  adults: number
  kids: number
  /** Parents (and in-laws) the client covers */
  parents: number
  parentsAge: 'over60' | 'under60'
  /** Anyone with a pre-existing condition */
  condition: boolean
  /** Cover the client already has (own policy) */
  ownCover: number
  /** Employer cover (not counted, it ends with the job) */
  employerCover: number
  /** Override the suggested base cover */
  baseOverride: number | null
  /** Override the suggested super top-up */
  topUpOverride: number | null
}

export interface HealthResult {
  recommended: number
  topUp: number
  parentsTotal: number
  parentPolicies: number[]
  gap: number
}

export function healthCalc(c: HealthInput): HealthResult {
  const [b0, t0, parOld, parYoung] = HEALTH_DEFAULTS[c.city]
  const base = c.baseOverride ?? b0
  const topUp = c.topUpOverride ?? t0
  let rec =
    base + Math.max(0, c.kids) * 250000 + (c.adults > 2 ? (c.adults - 2) * 500000 : 0) + (c.condition ? 500000 : 0)
  rec = Math.ceil(rec / 250000) * 250000
  // Parents get their own policy: a floater per pair, a smaller individual policy for a single parent
  const pair = c.parentsAge === 'over60' ? parOld : parYoung
  const single = Math.round((pair * 2) / 3 / 250000) * 250000
  const pairs = Math.floor(c.parents / 2)
  const singles = c.parents % 2
  const parentPolicies = [...Array<number>(pairs).fill(pair), ...Array<number>(singles).fill(single)]
  return {
    recommended: rec,
    topUp,
    parentsTotal: parentPolicies.reduce((s, v) => s + v, 0),
    parentPolicies,
    gap: Math.max(0, rec - c.ownCover),
  }
}
