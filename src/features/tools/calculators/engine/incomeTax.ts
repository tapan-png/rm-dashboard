/**
 * Income tax for an Indian resident individual, FY 2026-27 (tax year 2026-27).
 * Budget 2026 left slabs, rebate and standard deduction unchanged from FY 2025-26.
 *
 * Covers: both regimes, standard deduction, common Chapter VI-A deductions,
 * section 87A rebate (with marginal relief in the new regime), equity capital
 * gains at special rates (20% short term, 12.5% long term above ₹1.25 L),
 * unused basic exemption against those gains, surcharge with the 15% cap on
 * capital gains, marginal relief on surcharge, and 4% cess.
 * Not covered: non-residents, other special-rate income, AMT, losses carried forward.
 */

export const TAX_YEAR_LABEL = 'FY 2026-27'

export type Regime = 'old' | 'new'
export type AgeGroup = 'below60' | '60to80' | 'above80'

interface Slab {
  upTo: number
  ratePct: number
}

export const NEW_SLABS: Slab[] = [
  { upTo: 400000, ratePct: 0 },
  { upTo: 800000, ratePct: 5 },
  { upTo: 1200000, ratePct: 10 },
  { upTo: 1600000, ratePct: 15 },
  { upTo: 2000000, ratePct: 20 },
  { upTo: 2400000, ratePct: 25 },
  { upTo: Infinity, ratePct: 30 },
]

const OLD_EXEMPTION: Record<AgeGroup, number> = { below60: 250000, '60to80': 300000, above80: 500000 }

export function oldSlabs(age: AgeGroup): Slab[] {
  const ex = OLD_EXEMPTION[age]
  return [
    { upTo: ex, ratePct: 0 },
    ...(ex < 500000 ? [{ upTo: 500000, ratePct: 5 }] : []),
    { upTo: 1000000, ratePct: 20 },
    { upTo: Infinity, ratePct: 30 },
  ]
}

export const LIMITS = {
  standardDeductionNew: 75000,
  standardDeductionOld: 50000,
  sec80C: 150000,
  sec80D: 100000,
  sec80CCD1B: 50000,
  sec80TTA: 10000,
  sec80TTB: 50000,
  homeLoanInterestSelf: 200000,
  /** Employer NPS, 80CCD(2): % of salary */
  employerNpsNewPct: 14,
  employerNpsOldPct: 10,
  rebateNewIncome: 1200000,
  rebateNewMax: 60000,
  rebateOldIncome: 500000,
  rebateOldMax: 12500,
  ltcgEquityExemption: 125000,
  stcgEquityPct: 20,
  ltcgPct: 12.5,
  cessPct: 4,
  /** Surcharge on capital gains taxed at special rates is capped at 15% */
  capitalGainsSurchargeCapPct: 15,
}

const SURCHARGE: { above: number; ratePct: number; newRatePct: number }[] = [
  { above: 50000000, ratePct: 37, newRatePct: 25 },
  { above: 20000000, ratePct: 25, newRatePct: 25 },
  { above: 10000000, ratePct: 15, newRatePct: 15 },
  { above: 5000000, ratePct: 10, newRatePct: 10 },
]

export interface IncomeTaxInput {
  ageGroup: AgeGroup
  /** Gross salary for the year, including bonus */
  salary: number
  /** HRA, LTA and other exempt allowances (old regime only) */
  exemptAllowances: number
  /** Interest from savings, FDs and bonds */
  interest: number
  /** Rent received for the year from a let-out property */
  rent: number
  /** Business, professional or other income */
  otherIncome: number
  /** Short-term gains on listed equity and equity funds (section 111A) */
  stcgEquity: number
  /** Long-term gains on listed equity and equity funds, before the ₹1.25 L exemption (section 112A) */
  ltcgEquity: number
  /* Old regime deductions */
  d80C: number
  d80D: number
  /** Interest on a home loan for a self-occupied home, 24(b) */
  homeLoanInterest: number
  /** Own NPS contribution, 80CCD(1B) */
  d80CCD1B: number
  /** Savings interest deduction, 80TTA (or 80TTB for seniors) */
  d80TTA: number
  /** 80E, 80G and other deductions */
  otherDeductions: number
  /* Both regimes */
  /** Employer's NPS contribution, 80CCD(2) */
  employerNps: number
}

export interface SlabRow {
  from: number
  to: number
  ratePct: number
  taxable: number
  tax: number
}

export interface RegimeResult {
  regime: Regime
  /** Income before exemptions and deductions, excluding equity gains */
  grossIncome: number
  /** Equity gains taxed at special rates */
  gains: number
  standardDeduction: number
  exemptions: number
  deductions: number
  /** Income taxed at slab rates */
  taxableNormal: number
  totalIncome: number
  slabTax: number
  slabRows: SlabRow[]
  stcgTax: number
  ltcgTax: number
  ltcgExempt: number
  rebate: number
  surcharge: number
  surchargeRatePct: number
  cess: number
  total: number
  effectiveRatePct: number
}

const roundTo10 = (n: number) => Math.round(n / 10) * 10

function slabTax(income: number, slabs: Slab[]) {
  let prev = 0
  let tax = 0
  const rows: SlabRow[] = []
  for (const s of slabs) {
    const taxable = Math.max(0, Math.min(income, s.upTo) - prev)
    const t = (taxable * s.ratePct) / 100
    rows.push({ from: prev, to: s.upTo, ratePct: s.ratePct, taxable, tax: t })
    tax += t
    prev = s.upTo
    if (income <= s.upTo) break
  }
  return { tax, rows }
}

interface Core {
  slabTax: number
  slabRows: SlabRow[]
  stcgTax: number
  ltcgTax: number
  ltcgExempt: number
  rebate: number
  normalTax: number
  specialTax: number
}

/** Tax before surcharge and cess, for a split of income. */
function core(regime: Regime, age: AgeGroup, normal: number, stcg: number, ltcg: number): Core {
  const slabs = regime === 'new' ? NEW_SLABS : oldSlabs(age)
  const exemption = regime === 'new' ? NEW_SLABS[0].upTo : OLD_EXEMPTION[age]
  // A resident can use unused basic exemption against special-rate gains
  let unused = Math.max(0, exemption - normal)
  const stcgTaxable = Math.max(0, stcg - unused)
  unused = Math.max(0, unused - stcg)
  const ltcgExempt = Math.min(ltcg, LIMITS.ltcgEquityExemption)
  const ltcgTaxable = Math.max(0, ltcg - ltcgExempt - unused)

  const s = slabTax(normal, slabs)
  const stcgTax = (stcgTaxable * LIMITS.stcgEquityPct) / 100
  const ltcgTax = (ltcgTaxable * LIMITS.ltcgPct) / 100
  const total = normal + stcg + ltcg

  let rebateSlab = 0
  let rebateStcg = 0
  if (regime === 'new') {
    // 87A applies to slab-rate income only; marginal relief just above ₹12 L
    if (total <= LIMITS.rebateNewIncome) rebateSlab = Math.min(s.tax, LIMITS.rebateNewMax)
    else if (stcg + ltcg === 0) rebateSlab = Math.max(0, s.tax - (total - LIMITS.rebateNewIncome))
  } else if (total <= LIMITS.rebateOldIncome) {
    rebateSlab = Math.min(s.tax, LIMITS.rebateOldMax)
    rebateStcg = Math.min(stcgTax, LIMITS.rebateOldMax - rebateSlab)
  }
  return {
    slabTax: s.tax,
    slabRows: s.rows,
    stcgTax,
    ltcgTax,
    ltcgExempt,
    rebate: rebateSlab + rebateStcg,
    normalTax: s.tax - rebateSlab,
    specialTax: stcgTax - rebateStcg + ltcgTax,
  }
}

function surchargeRate(regime: Regime, total: number) {
  const band = SURCHARGE.find((b) => total > b.above)
  return { band, ratePct: band ? (regime === 'new' ? band.newRatePct : band.ratePct) : 0 }
}

function surchargeOn(c: Core, ratePct: number) {
  const cg = Math.min(ratePct, LIMITS.capitalGainsSurchargeCapPct)
  return (c.normalTax * ratePct) / 100 + (c.specialTax * cg) / 100
}

/** Splits the inputs into slab income, deductions and gains for one regime. */
function incomeFor(input: IncomeTaxInput, regime: Regime, extraOldDeductions = 0) {
  const old = regime === 'old'
  const standardDeduction =
    input.salary > 0
      ? Math.min(input.salary, old ? LIMITS.standardDeductionOld : LIMITS.standardDeductionNew)
      : 0
  const exemptions = old ? Math.min(input.exemptAllowances, input.salary) : 0
  const salaryIncome = Math.max(0, input.salary - exemptions - standardDeduction)
  // House property: 30% standard deduction on rent; self-occupied loan interest only in the old regime
  const homeLoan = old ? Math.min(input.homeLoanInterest, LIMITS.homeLoanInterestSelf) : 0
  const houseProperty = input.rent * 0.7 - homeLoan
  const grossIncome = Math.max(0, salaryIncome + houseProperty + input.interest + input.otherIncome)
  // For display: income before exemptions and deductions (rent after its 30% deduction)
  const grossBefore = input.salary + input.rent * 0.7 + input.interest + input.otherIncome
  const npsCap = (input.salary * (old ? LIMITS.employerNpsOldPct : LIMITS.employerNpsNewPct)) / 100
  const ttaCap = input.ageGroup === 'below60' ? LIMITS.sec80TTA : LIMITS.sec80TTB
  const deductionsRaw = old
    ? Math.min(input.d80C, LIMITS.sec80C) +
      Math.min(input.d80D, LIMITS.sec80D) +
      Math.min(input.d80CCD1B, LIMITS.sec80CCD1B) +
      Math.min(input.d80TTA, ttaCap) +
      input.otherDeductions +
      Math.min(input.employerNps, npsCap) +
      extraOldDeductions
    : Math.min(input.employerNps, npsCap)
  const deductions = Math.min(deductionsRaw, grossIncome)
  return {
    standardDeduction,
    exemptions,
    grossIncome: grossBefore,
    gains: Math.max(0, input.stcgEquity) + Math.max(0, input.ltcgEquity),
    /** Chapter VI-A deductions plus home loan interest, as shown to the RM */
    deductions: deductions + Math.min(homeLoan, Math.max(0, input.rent * 0.7 + salaryIncome + input.interest + input.otherIncome)),
    normal: roundTo10(Math.max(0, grossIncome - deductions)),
    stcg: Math.max(0, input.stcgEquity),
    ltcg: Math.max(0, input.ltcgEquity),
  }
}

export function computeRegime(input: IncomeTaxInput, regime: Regime, extraOldDeductions = 0): RegimeResult {
  const inc = incomeFor(input, regime, extraOldDeductions)
  const total = inc.normal + inc.stcg + inc.ltcg
  const c = core(regime, input.ageGroup, inc.normal, inc.stcg, inc.ltcg)
  const tax = c.normalTax + c.specialTax
  const { band, ratePct } = surchargeRate(regime, total)
  let surcharge = surchargeOn(c, ratePct)

  // Marginal relief: crossing a surcharge threshold can't cost more than the income above it
  if (band && surcharge > 0) {
    const over = total - band.above
    const cutNormal = Math.min(inc.normal, over)
    const cutStcg = Math.min(inc.stcg, over - cutNormal)
    const cutLtcg = Math.min(inc.ltcg, over - cutNormal - cutStcg)
    const atT = core(regime, input.ageGroup, inc.normal - cutNormal, inc.stcg - cutStcg, inc.ltcg - cutLtcg)
    const lower = surchargeRate(regime, band.above).ratePct
    const payableAtT = atT.normalTax + atT.specialTax + surchargeOn(atT, lower)
    const relief = Math.max(0, tax + surcharge - payableAtT - over)
    surcharge = Math.max(0, surcharge - relief)
  }

  const cess = ((tax + surcharge) * LIMITS.cessPct) / 100
  const totalTax = Math.round(tax + surcharge + cess)
  return {
    regime,
    grossIncome: inc.grossIncome,
    gains: inc.gains,
    standardDeduction: inc.standardDeduction,
    exemptions: inc.exemptions,
    deductions: inc.deductions,
    taxableNormal: inc.normal,
    totalIncome: total,
    slabTax: c.slabTax,
    slabRows: c.slabRows,
    stcgTax: c.stcgTax,
    ltcgTax: c.ltcgTax,
    ltcgExempt: c.ltcgExempt,
    rebate: c.rebate,
    surcharge,
    surchargeRatePct: ratePct,
    cess,
    total: totalTax,
    effectiveRatePct: inc.grossIncome + inc.gains ? (totalTax / (inc.grossIncome + inc.gains)) * 100 : 0,
  }
}

export interface RegimeComparison {
  old: RegimeResult
  new: RegimeResult
  better: Regime
  saving: number
  /**
   * Extra old-regime deductions needed for the old regime to match the new one.
   * 0 when the old regime is already cheaper; null when no amount would do it.
   */
  oldBreakEvenExtra: number | null
}

export function compareRegimes(input: IncomeTaxInput): RegimeComparison {
  const o = computeRegime(input, 'old')
  const n = computeRegime(input, 'new')
  const better: Regime = o.total < n.total ? 'old' : 'new'
  let oldBreakEvenExtra: number | null = 0
  if (o.total > n.total) {
    const room = o.taxableNormal
    if (computeRegime(input, 'old', room).total > n.total) oldBreakEvenExtra = null
    else {
      let lo = 0
      let hi = room
      for (let i = 0; i < 40; i++) {
        const m = (lo + hi) / 2
        if (computeRegime(input, 'old', m).total > n.total) lo = m
        else hi = m
      }
      oldBreakEvenExtra = Math.ceil(hi / 1000) * 1000
    }
  }
  return { old: o, new: n, better, saving: Math.abs(o.total - n.total), oldBreakEvenExtra }
}
