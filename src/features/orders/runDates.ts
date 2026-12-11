import { addDays, addMonths, setDate, startOfDay, startOfMonth } from 'date-fns'

/** Days the client needs to approve and the fund house needs to register a SIP, STP or SWP */
const SETUP_DAYS = 7

/** The first run on `day` that leaves time for approval and registration. */
export function firstRunDate(day: number, now = new Date()): Date {
  const earliest = addDays(startOfDay(now), SETUP_DAYS)
  const thisMonth = setDate(startOfMonth(earliest), day)
  return thisMonth >= earliest ? thisMonth : addMonths(thisMonth, 1)
}

/** The date of the last of `n` monthly runs. */
export const lastRunDate = (day: number, n: number, now = new Date()) => addMonths(firstRunDate(day, now), Math.max(0, n - 1))
