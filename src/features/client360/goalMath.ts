import { differenceInMonths, parseISO } from 'date-fns'
import type { Goal } from '@/types/engagement'

/** Inflation used to turn today's target into the amount needed on the date, % a year */
export const INFLATION = 6

/** Where a goal will land if nothing changes, and the SIP that would close any gap. */
export function goalProgress(g: Goal, now: Date) {
  const months = Math.max(1, differenceInMonths(parseISO(g.targetDate), now))
  const years = months / 12
  const needed = g.target * Math.pow(1 + (g.inflation ?? INFLATION) / 100, years)
  const r = g.expectedReturn / 100 / 12
  // Monthly SIP compounding, paid at the start of each month
  const annuity = r ? ((Math.pow(1 + r, months) - 1) / r) * (1 + r) : months
  const projected = g.current * Math.pow(1 + g.expectedReturn / 100, years) + g.monthlySip * annuity
  const shortfall = Math.max(0, needed - projected)
  return {
    months,
    needed,
    projected,
    shortfall,
    onTrack: projected >= needed * 0.95,
    fundedPct: (projected / needed) * 100,
    /** Monthly SIP needed in total to reach the goal */
    sipNeeded: g.monthlySip + shortfall / annuity,
  }
}
