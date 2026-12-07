/**
 * EMI and home affordability maths, ported from the Billions app.
 */

export const emiOf = (principal: number, ratePct: number, years: number) => {
  const r = ratePct / 1200
  const n = years * 12
  if (!principal) return 0
  return r ? (principal * r) / (1 - Math.pow(1 + r, -n)) : principal / n
}

export const loanOf = (emi: number, ratePct: number, years: number) => {
  const r = ratePct / 1200
  const n = years * 12
  return r ? (emi * (1 - Math.pow(1 + r, -n))) / r : emi * n
}

/** RBI loan-to-value caps for home loans */
export const ltvFor = (loan: number) => (loan > 7500000 ? 0.75 : loan > 3000000 ? 0.8 : 0.9)

export interface HomeInput {
  /** Monthly take-home pay */
  income: number
  /** EMIs already being paid */
  existingEmis: number
  /** Savings set aside for the home */
  savings: number
  ratePct: number
  years: number
  /** Max share of income for all EMIs (FOIR), % */
  foirPct: number
  /** Stamp duty, registration and other costs, % of price */
  costsPct: number
  /** For "Check a price" mode */
  price: number
}

export interface HomeAffordResult {
  price: number
  costs: number
  downPayment: number
  loan: number
  emi: number
  /** All EMIs as % of take-home pay */
  share: number
  /** What limits the price: the EMI the income supports, or the down payment */
  limitedBy: 'income' | 'down'
  ltv: number
}

export function homeAfford(c: HomeInput): HomeAffordResult {
  const emiMax = Math.max(0, (c.income * c.foirPct) / 100 - c.existingEmis)
  const loanMax = loanOf(emiMax, c.ratePct, c.years)
  const cst = c.costsPct / 100
  let P = (c.savings + loanMax) / (1 + cst)
  let lim: 'income' | 'down' = 'income'
  for (let i = 0; i < 6; i++) {
    const loan = P - (c.savings - cst * P)
    const Pd = c.savings / (1 - ltvFor(loan) + cst)
    const Pi = (c.savings + loanMax) / (1 + cst)
    if (Pd < Pi) {
      P = Pd
      lim = 'down'
    } else {
      P = Pi
      lim = 'income'
    }
  }
  const costs = P * cst
  const down = c.savings - costs
  const loan = Math.max(0, P - down)
  const emi = emiOf(loan, c.ratePct, c.years)
  return {
    price: P,
    costs,
    downPayment: down,
    loan,
    emi,
    share: c.income ? ((emi + c.existingEmis) / c.income) * 100 : 0,
    limitedBy: lim,
    ltv: ltvFor(loan),
  }
}

export interface HomeCheckResult {
  price: number
  costs: number
  loan: number
  downNeeded: number
  cashNeeded: number
  shortfall: number
  emi: number
  share: number
  /** The loan is capped by income rather than by the LTV limit */
  cappedByIncome: boolean
}

export function homeCheck(c: HomeInput): HomeCheckResult {
  const P = c.price
  const cst = c.costsPct / 100
  const costs = P * cst
  const emiMax = Math.max(0, (c.income * c.foirPct) / 100 - c.existingEmis)
  const loanMax = loanOf(emiMax, c.ratePct, c.years)
  const loan = Math.min(P * ltvFor(P * 0.8), loanMax)
  const downNeeded = P - loan
  const cashNeeded = downNeeded + costs
  const emi = emiOf(loan, c.ratePct, c.years)
  return {
    price: P,
    costs,
    loan,
    downNeeded,
    cashNeeded,
    shortfall: Math.max(0, cashNeeded - c.savings),
    emi,
    share: c.income ? ((emi + c.existingEmis) / c.income) * 100 : 0,
    cappedByIncome: loan >= loanMax - 1,
  }
}

export type EmiComfort = 'comfortable' | 'manageable' | 'stretched'
export const emiComfort = (share: number): EmiComfort =>
  share <= 30 ? 'comfortable' : share <= 40 ? 'manageable' : 'stretched'

/* ---------- EMI ---------- */

export const LOAN_TYPES = {
  home: { label: 'Home loan', ratePct: 8.5, years: 20, quick: [3000000, 5000000, 10000000] },
  car: { label: 'Car loan', ratePct: 9, years: 5, quick: [500000, 1000000, 2000000] },
  personal: { label: 'Personal loan', ratePct: 12, years: 3, quick: [200000, 500000, 1000000] },
  education: { label: 'Education loan', ratePct: 10, years: 7, quick: [1000000, 2500000, 5000000] },
} as const
export type LoanType = keyof typeof LOAN_TYPES

export interface EmiInput {
  loanType: LoanType
  amount: number
  ratePct: number
  years: number
  prepayOn: boolean
  prepayFrequency: 'monthly' | 'yearly' | 'once'
  prepayAmount: number
  /** For a one-time prepayment: at the end of this year */
  prepayYear: number
  /** Prepaying shortens the tenure (bank default) or lowers the EMI */
  prepayEffect: 'tenure' | 'emi'
}

export interface EmiResult {
  emi: number
  /** EMI at the end (lower than emi when prepayments lower the EMI) */
  lastEmi: number
  interest: number
  months: number
  total: number
  years: { year: number; principal: number; interest: number; balance: number }[]
}

export function emiCalc(c: EmiInput, withPrepay: boolean): EmiResult {
  const r = c.ratePct / 1200
  const n = c.years * 12
  const E0 = emiOf(c.amount, c.ratePct, c.years)
  let E = E0
  let bal = c.amount
  let interest = 0
  let m = 0
  let yP = 0
  let yI = 0
  const years: EmiResult['years'] = []
  while (bal > 0.5 && m < n) {
    const i = bal * r
    const p = Math.min(bal, E - i)
    bal -= p
    interest += i
    yP += p
    yI += i
    m++
    if (withPrepay && c.prepayOn && bal > 0.5) {
      const y = m / 12
      const due =
        c.prepayFrequency === 'monthly' ||
        (m % 12 === 0 && (c.prepayFrequency === 'yearly' || (c.prepayFrequency === 'once' && y === c.prepayYear)))
      if (due) {
        const x = Math.min(bal, c.prepayAmount)
        bal -= x
        yP += x
        if (c.prepayEffect === 'emi' && bal > 0.5 && n - m > 0) {
          E = r ? (bal * r) / (1 - Math.pow(1 + r, -(n - m))) : bal / (n - m)
        }
      }
    }
    if (m % 12 === 0 || bal <= 0.5) {
      years.push({ year: Math.ceil(m / 12), principal: yP, interest: yI, balance: Math.max(0, bal) })
      yP = 0
      yI = 0
    }
  }
  return { emi: E0, lastEmi: E, interest, months: m, total: c.amount + interest, years }
}
