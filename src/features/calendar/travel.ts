import { addMinutes, areIntervalsOverlapping, parseISO } from 'date-fns'
import { OFFICE_LOCATION } from '@/mocks/calendar'
import type { CalendarEvent } from '@/types/calendar'

/** Rough door-to-door minutes from the Lower Parel office at working hours. */
const AREA_MINUTES: Record<string, number> = {
  colaba: 35,
  'nariman point': 30,
  'malabar hill': 25,
  worli: 15,
  'prabhadevi': 10,
  dadar: 20,
  'bandra kurla complex': 30,
  bkc: 30,
  'bandra west': 35,
  bandra: 35,
  khar: 40,
  santacruz: 45,
  juhu: 50,
  andheri: 55,
  powai: 60,
  goregaon: 65,
  thane: 75,
  'navi mumbai': 75,
  vashi: 70,
}

export interface Travel {
  minutes: number
  /** Where the meeting is, e.g. "Malabar Hill" */
  area: string
  /** No known area matched, so this is a default guess */
  estimated: boolean
  leaveBy: Date
}

const DEFAULT_MINUTES = 45

/** Travel before an in-person meeting outside the office; null when there's none. */
export function travelFor(e: CalendarEvent): Travel | null {
  if (e.mode !== 'in-person' || e.kind === 'office') return null
  const loc = (e.location ?? '').trim()
  if (!loc || loc.toLowerCase().includes(OFFICE_LOCATION.toLowerCase())) return null
  const lower = loc.toLowerCase()
  const match = Object.keys(AREA_MINUTES)
    .sort((a, b) => b.length - a.length)
    .find((k) => lower.includes(k))
  const minutes = match ? AREA_MINUTES[match] : DEFAULT_MINUTES
  const area = loc.split(/[:,]/)[0].trim()
  return { minutes, area, estimated: !match, leaveBy: addMinutes(parseISO(e.start), -minutes) }
}

/** Other events that sit inside the travel window, so the RM can't make both. */
export function travelClashes(e: CalendarEvent, t: Travel, all: CalendarEvent[]): CalendarEvent[] {
  const win = { start: t.leaveBy, end: parseISO(e.start) }
  return all.filter((o) => o.id !== e.id && areIntervalsOverlapping(win, { start: parseISO(o.start), end: parseISO(o.end) }))
}
