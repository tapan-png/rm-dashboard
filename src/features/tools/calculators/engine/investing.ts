/**
 * SIP, lumpsum, goal and cost-of-delay maths.
 * Ported from the Billions app (Home prototype › Financial calculators) so the
 * RM and the client see the same numbers: monthly compounding at return / 12,
 * SIP paid at the start of each month, step-up applied once a year.
 */

export interface SipInput {
  /** Monthly SIP in year 1 */
  amount: number
  years: number
  /** Expected yearly return, % */
  returnPct: number
  /** Money already invested (the app's "head start") */
  start: number
  stepUpOn: boolean
  stepUpMode: 'pct' | 'amount'
  /** Yearly step-up, % (when stepUpMode is 'pct') */
  stepUpPct: number
  /** Yearly step-up, ₹ a month (when stepUpMode is 'amount') */
  stepUpAmount: number
}

export interface YearRow {
  year: number
  /** Head start (constant) */
  start: number
  /** Total paid in so far, excluding the head start */
  invested: number
  gains: number
  value: number
}

export interface SipResult {
  value: number
  invested: number
  start: number
  /** What the head start alone grows to */
  startValue: number
  gains: number
  rows: YearRow[]
  /** Value with no step-up, for the "stepping up adds" comparison */
  valueWithoutStepUp: number
  /** The monthly SIP in the final year */
  lastMonthly: number
}

export function sipCalc(c: SipInput, amount = c.amount, years = c.years): SipResult {
  const r = c.returnPct / 1200
  let st = c.start
  let invested = 0
  let sipValue = 0
  let flat = 0
  let m = amount
  const rows: YearRow[] = []
  for (let y = 0; y < years; y++) {
    m = !c.stepUpOn
      ? amount
      : c.stepUpMode === 'pct'
        ? amount * Math.pow(1 + c.stepUpPct / 100, y)
        : amount + c.stepUpAmount * y
    for (let k = 0; k < 12; k++) {
      st *= 1 + r
      sipValue = (sipValue + m) * (1 + r)
      flat = (flat + amount) * (1 + r)
      invested += m
    }
    const value = st + sipValue
    rows.push({ year: y + 1, start: c.start, invested, gains: value - c.start - invested, value })
  }
  const value = st + sipValue
  return {
    value,
    invested,
    start: c.start,
    startValue: st,
    gains: value - c.start - invested,
    rows,
    valueWithoutStepUp: st + flat,
    lastMonthly: m,
  }
}

/** Monthly SIP (year-1 amount) needed to reach `target`. The result is linear in the amount. */
export function sipNeeded(c: SipInput, target: number, years = c.years) {
  const f0 = sipCalc(c, 0, years).value
  const f1 = sipCalc(c, 1000, years).value
  if (f1 - f0 <= 0) return 0
  return Math.max(0, (target - f0) / ((f1 - f0) / 1000))
}

export interface LumpsumInput {
  amount: number
  years: number
  returnPct: number
  /** Add a fixed amount at the start of every year after the first (like a bonus) */
  topUpOn: boolean
  topUp: number
}

export interface LumpsumResult {
  value: number
  invested: number
  gains: number
  rows: YearRow[]
}

export function lumpCalc(c: LumpsumInput): LumpsumResult {
  const R = Math.pow(1 + c.returnPct / 1200, 12)
  let v = c.amount
  let inv = c.amount
  const rows: YearRow[] = []
  for (let y = 0; y < c.years; y++) {
    if (y > 0 && c.topUpOn) {
      v += c.topUp
      inv += c.topUp
    }
    v *= R
    rows.push({ year: y + 1, start: 0, invested: inv, gains: v - inv, value: v })
  }
  return { value: v, invested: inv, gains: v - inv, rows }
}

/** Divide by this to show a future amount in today's money. */
export const inflationFactor = (inflationPct: number, years: number) =>
  Math.pow(1 + inflationPct / 100, years)

/* ---------- Goal planner ---------- */

export interface GoalInput {
  /** What the goal costs in today's money */
  costToday: number
  years: number
  /** How fast this goal's cost rises, % a year */
  goalInflationPct: number
  returnPct: number
  /** Already set aside for this goal */
  saved: number
  /** Raise the SIP every year by, % */
  stepUpPct: number
}

export interface GoalResult {
  futureCost: number
  savedValue: number
  /** Monthly SIP needed (year-1 amount, rising by stepUpPct) */
  monthlySip: number
  /** One-time investment needed today instead of a SIP */
  lumpsumToday: number
  /** The SIP needed with no step-up, for comparison */
  monthlySipFlat: number
  rows: YearRow[]
}

export function goalPlan(c: GoalInput): GoalResult {
  const futureCost = c.costToday * inflationFactor(c.goalInflationPct, c.years)
  const base: SipInput = {
    amount: 0,
    years: c.years,
    returnPct: c.returnPct,
    start: c.saved,
    stepUpOn: c.stepUpPct > 0,
    stepUpMode: 'pct',
    stepUpPct: c.stepUpPct,
    stepUpAmount: 0,
  }
  const monthlySip = sipNeeded(base, futureCost)
  const monthlySipFlat = sipNeeded({ ...base, stepUpOn: false }, futureCost)
  const growth = Math.pow(1 + c.returnPct / 1200, 12 * c.years)
  const savedValue = c.saved * growth
  const lumpsumToday = Math.max(0, (futureCost - savedValue) / growth)
  const rows = sipCalc(base, monthlySip).rows
  return { futureCost, savedValue, monthlySip, lumpsumToday, monthlySipFlat, rows }
}

/* ---------- Cost of delay ---------- */

export interface DelayInput {
  monthly: number
  /** Years from today until the money is needed */
  years: number
  returnPct: number
}

export interface DelayRow {
  delayYears: number
  value: number
  invested: number
  /** What waiting costs compared with starting today */
  loss: number
  /** Monthly SIP needed after the delay to end up with the same amount */
  sipToCatchUp: number
}

export function costOfDelay(c: DelayInput, delays: number[]) {
  const base: SipInput = {
    amount: c.monthly,
    years: c.years,
    returnPct: c.returnPct,
    start: 0,
    stepUpOn: false,
    stepUpMode: 'pct',
    stepUpPct: 0,
    stepUpAmount: 0,
  }
  const now = sipCalc(base)
  const rows: DelayRow[] = delays
    .filter((d) => d < c.years)
    .map((d) => {
      const later = sipCalc(base, c.monthly, c.years - d)
      return {
        delayYears: d,
        value: later.value,
        invested: later.invested,
        loss: now.value - later.value,
        sipToCatchUp: sipNeeded(base, now.value, c.years - d),
      }
    })
  return { now, rows }
}
