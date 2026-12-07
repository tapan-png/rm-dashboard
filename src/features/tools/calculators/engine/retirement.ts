/**
 * Withdrawal (SWP) and retirement maths, ported from the Billions app.
 */

export const WITHDRAWAL_MAX_YEARS = 50

export interface WithdrawalInput {
  corpus: number
  /** Monthly withdrawal in year 1 */
  monthly: number
  returnPct: number
  /** Raise the withdrawal with inflation every year */
  inflationOn: boolean
  inflationPct: number
  /** Keep a SIP running for the first few years */
  sipOn: boolean
  sip: number
  sipYears: number
}

export interface WithdrawalResult {
  /** Month the money runs out (1-based), or null if it lasts 50+ years */
  runsOutMonth: number | null
  totalWithdrawn: number
  balance: number
  rows: { year: number; balance: number }[]
  lastMonthly: number
}

export function withdrawalCalc(c: WithdrawalInput, monthly = c.monthly): WithdrawalResult {
  const r = c.returnPct / 1200
  let bal = c.corpus
  let w = monthly
  let out = 0
  let end: number | null = null
  const rows: { year: number; balance: number }[] = []
  for (let mo = 0; mo < WITHDRAWAL_MAX_YEARS * 12; mo++) {
    if (mo > 0 && mo % 12 === 0 && c.inflationOn) w *= 1 + c.inflationPct / 100
    bal = bal * (1 + r) + (c.sipOn && mo < c.sipYears * 12 ? c.sip : 0) - w
    out += w
    if (bal <= 0) {
      out += bal
      bal = 0
      end = mo + 1
    }
    if ((mo + 1) % 12 === 0 || end) rows.push({ year: Math.ceil((mo + 1) / 12), balance: bal })
    if (end) break
  }
  return { runsOutMonth: end, totalWithdrawn: out, balance: bal, rows, lastMonthly: w }
}

/** Biggest monthly withdrawal that still lasts the given number of years. */
export function maxMonthlyWithdrawal(c: WithdrawalInput, years: number) {
  let lo = 0
  let hi = c.corpus
  const ok = (d: number) => {
    const x = withdrawalCalc(c, d)
    return x.runsOutMonth === null || x.runsOutMonth >= years * 12
  }
  for (let i = 0; i < 50; i++) {
    const m = (lo + hi) / 2
    if (ok(m)) lo = m
    else hi = m
  }
  return lo
}

/* ---------- Retirement ---------- */

export type GoalCategory = 'edu' | 'wed' | 'home' | 'car' | 'other'

export interface LifeEvent {
  id: string
  name: string
  /** Age at which it happens */
  age: number
  /** Amount in today's money */
  amount: number
  direction: 'in' | 'out'
  category: GoalCategory
}

export interface RetirementInput {
  age: number
  retireAge: number
  /** Plan until this age */
  lifeAge: number
  /** Monthly household spending today */
  spend: number
  /** Monthly spending after retirement, in today's money */
  retireSpend: number
  /** Investments today (leave out the home and bank balance) */
  invested: number
  /** Invests every month */
  monthlySave: number
  /** Raises the monthly saving by this % every year */
  saveStepUpPct: number
  returnPrePct: number
  returnPostPct: number
  inflationPct: number
  /** Use separate inflation for education, weddings, homes and cars */
  goalInflationOn: boolean
  inflationEduPct: number
  inflationWedPct: number
  inflationHomePct: number
  inflationCarPct: number
  events: LifeEvent[]
}

export type EventPreset = Omit<LifeEvent, 'id' | 'age'> & { inYears: number }

export const EVENT_PRESETS: EventPreset[] = [
  { name: 'Child’s education', amount: 5000000, inYears: 10, direction: 'out', category: 'edu' },
  { name: 'Child’s wedding', amount: 3000000, inYears: 18, direction: 'out', category: 'wed' },
  { name: 'A new home', amount: 10000000, inYears: 5, direction: 'out', category: 'home' },
  { name: 'A new car', amount: 1500000, inYears: 3, direction: 'out', category: 'car' },
  { name: 'ESOP or bonus payout', amount: 5000000, inYears: 4, direction: 'in', category: 'other' },
  { name: 'Inheritance', amount: 10000000, inYears: 15, direction: 'in', category: 'other' },
]

function eventRate(c: RetirementInput, e: LifeEvent) {
  if (!c.goalInflationOn) return c.inflationPct
  switch (e.category) {
    case 'edu':
      return c.inflationEduPct
    case 'wed':
      return c.inflationWedPct
    case 'home':
      return c.inflationHomePct
    case 'car':
      return c.inflationCarPct
    default:
      return c.inflationPct
  }
}

function eventsAt(c: RetirementInput, a: number) {
  return c.events
    .filter((e) => e.age === a)
    .reduce(
      (s, e) => s + (e.direction === 'in' ? 1 : -1) * e.amount * Math.pow(1 + eventRate(c, e) / 100, a - c.age),
      0,
    )
}

export interface RetirementResult {
  points: { age: number; value: number }[]
  /** Age the money runs out, or null if it lasts to lifeAge */
  runsOutAt: number | null
  atRetirement: number
  end: number
}

export function retirementSim(
  c: RetirementInput,
  o: { retireAge?: number; monthlySave?: number } = {},
): RetirementResult {
  const retireAge = o.retireAge ?? c.retireAge
  let corpus = c.invested
  let save = (o.monthlySave ?? c.monthlySave) * 12
  let atRet: number | null = null
  let runOut: number | null = null
  const points: { age: number; value: number }[] = []
  for (let a = c.age; a <= c.lifeAge; a++) {
    const inf = Math.pow(1 + c.inflationPct / 100, a - c.age)
    const ev = eventsAt(c, a)
    if (a < retireAge) {
      corpus = corpus * (1 + c.returnPrePct / 100) + save + ev
      save *= 1 + c.saveStepUpPct / 100
    } else {
      if (atRet === null) atRet = corpus
      corpus = corpus * (1 + c.returnPostPct / 100) - c.retireSpend * 12 * inf + ev
    }
    points.push({ age: a, value: corpus })
    if (corpus < 0 && runOut === null) runOut = a
  }
  return { points, runsOutAt: runOut, atRetirement: atRet ?? corpus, end: corpus }
}

/** Smallest corpus at retirement that lasts to lifeAge. */
export function corpusNeeded(c: RetirementInput) {
  let lo = 0
  let hi = 1e11
  const lasts = (start: number) => {
    let v = start
    for (let a = c.retireAge; a <= c.lifeAge; a++) {
      const inf = Math.pow(1 + c.inflationPct / 100, a - c.age)
      v = v * (1 + c.returnPostPct / 100) - c.retireSpend * 12 * inf + eventsAt(c, a)
      if (v < 0) return false
    }
    return true
  }
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2
    if (lasts(m)) hi = m
    else lo = m
  }
  return hi
}

export function earliestRetireAge(c: RetirementInput) {
  for (let r = c.age + 1; r <= 75; r++) if (retirementSim(c, { retireAge: r }).runsOutAt === null) return r
  return null
}

/** Monthly saving needed to retire at retireAge, or null if no amount up to ₹5 Cr a month works. */
export function monthlySaveNeeded(c: RetirementInput) {
  let lo = 0
  let hi = 5e7
  if (retirementSim(c, { monthlySave: hi }).runsOutAt !== null) return null
  for (let i = 0; i < 50; i++) {
    const m = (lo + hi) / 2
    if (retirementSim(c, { monthlySave: m }).runsOutAt === null) hi = m
    else lo = m
  }
  return hi
}
