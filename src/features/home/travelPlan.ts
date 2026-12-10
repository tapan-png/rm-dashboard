/**
 * The day's route between in-person meetings: where the RM is coming from,
 * how far it is, how long it takes, the better way to get there and when to
 * leave. Mocked from the location text, so the same place always gives the
 * same answer. From the office it uses the Calendar's own travel times.
 */
import { addMinutes, areIntervalsOverlapping, differenceInMinutes, parseISO } from 'date-fns'
import { travelFor } from '@/features/calendar/travel'
import { OFFICE_LOCATION } from '@/mocks/calendar'
import type { CalendarEvent } from '@/types/calendar'

/** Rough position of Mumbai areas, km east and north of the Lower Parel office */
const AREA_POS: Record<string, [number, number]> = {
  'lower parel': [0, 0],
  colaba: [-2, -9],
  'nariman point': [-2.5, -7.5],
  'malabar hill': [-3.5, -4],
  worli: [-1.5, 1.5],
  prabhadevi: [-0.5, 2],
  dadar: [1, 3.5],
  'bandra kurla complex': [3, 7],
  bkc: [3, 7],
  'bandra west': [0.5, 8.5],
  bandra: [0.5, 8.5],
  khar: [0.5, 10],
  santacruz: [1.5, 12],
  juhu: [0, 13.5],
  andheri: [2, 16.5],
  powai: [9, 16],
  goregaon: [2.5, 21],
  thane: [14, 22],
  'navi mumbai': [14, 6],
  vashi: [14, 6],
}

/** Areas close to a metro or suburban station, where the train beats a cab at rush hour */
const ON_METRO = new Set(['lower parel', 'worli', 'dadar', 'bandra kurla complex', 'bkc', 'andheri', 'goregaon', 'santacruz', 'thane', 'vashi', 'navi mumbai'])

export type TravelMode = 'cab' | 'metro' | 'walk'

export const TRAVEL_MODE_LABEL: Record<TravelMode, string> = { cab: 'Cab', metro: 'Metro', walk: 'Walk' }

export interface Leg {
  /** Where the RM sets off from */
  from: string
  to: string
  km: number
  minutes: number
  mode: TravelMode
  leaveBy: Date
  /** The place wasn't recognised, so distance and time are a guess */
  estimated: boolean
}

const keyOf = (loc: string) => {
  const lower = loc.toLowerCase()
  if (lower.includes(OFFICE_LOCATION.toLowerCase())) return 'lower parel'
  return Object.keys(AREA_POS)
    .sort((a, b) => b.length - a.length)
    .find((k) => lower.includes(k))
}

/** "Malabar Hill: client’s home" -> "Malabar Hill" */
export const placeName = (loc: string) => loc.split(/[:,]/)[0].trim()

/** A steady pseudo-distance for places we don't know, from the text itself */
function guessKm(a: string, b: string) {
  let h = 0
  for (const ch of a + '|' + b) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return 6 + (h % 120) / 10
}

const isRush = (d: Date) => {
  const m = d.getHours() * 60 + d.getMinutes()
  return (m >= 8 * 60 + 30 && m <= 11 * 60) || (m >= 17 * 60 && m <= 20 * 60 + 30)
}

/** How to get from one place to another, arriving by `arriveBy` */
export function legBetween(from: string, to: string, arriveBy: Date): Leg {
  const a = keyOf(from)
  const b = keyOf(to)
  const known = !!a && !!b
  const km = known ? +(Math.hypot(AREA_POS[a][0] - AREA_POS[b][0], AREA_POS[a][1] - AREA_POS[b][1]) * 1.35).toFixed(1) : +guessKm(from, to).toFixed(1)
  let mode: TravelMode = km < 1.2 ? 'walk' : 'cab'
  let minutes = mode === 'walk' ? Math.round(km * 14) : Math.round((km / (isRush(arriveBy) ? 17 : 24)) * 60) + 8
  if (mode === 'cab' && km >= 9 && a && b && ON_METRO.has(a) && ON_METRO.has(b) && isRush(arriveBy)) {
    mode = 'metro'
    minutes = Math.round((km / 32) * 60) + 18
  }
  // From the office, keep to the Calendar's travel times so both pages agree
  if (a === 'lower parel' && mode === 'cab') {
    const cal = travelFor({ id: 'x', title: '', kind: 'client', mode: 'in-person', start: arriveBy.toISOString(), end: arriveBy.toISOString(), location: to })
    if (cal) minutes = cal.minutes
  }
  return { from: placeName(from), to: placeName(to), km, minutes, mode, leaveBy: addMinutes(arriveBy, -minutes), estimated: !known }
}

export type ScheduleIssue =
  | { kind: 'overlap'; with: CalendarEvent }
  | { kind: 'cant-make-it'; with: CalendarEvent; lateBy: number }
  | { kind: 'tight'; with: CalendarEvent; gap: number }

export interface PlannedEvent {
  event: CalendarEvent
  /** In-person meetings away from where the RM will be */
  leg?: Leg
  issues: ScheduleIssue[]
}

/** Gaps under this many minutes between meetings are flagged */
export const TIGHT_GAP = 10

/**
 * Walks the day in order. The RM starts at the office and stays wherever their
 * last in-person meeting was; calls and video calls don't move them.
 */
export function planDay(events: CalendarEvent[]): PlannedEvent[] {
  const sorted = [...events].sort((a, b) => a.start.localeCompare(b.start))
  let here = OFFICE_LOCATION
  return sorted.map((event, i) => {
    const issues: ScheduleIssue[] = []
    const start = parseISO(event.start)
    const end = parseISO(event.end)
    for (const other of sorted) {
      if (other.id === event.id) continue
      if (other.start < event.start && areIntervalsOverlapping({ start, end }, { start: parseISO(other.start), end: parseISO(other.end) })) issues.push({ kind: 'overlap', with: other })
    }
    const prev = sorted
      .slice(0, i)
      .filter((p) => p.end <= event.start)
      .at(-1)
    let leg: Leg | undefined
    const place = event.mode === 'in-person' ? (event.location ?? OFFICE_LOCATION) : null
    if (place && keyOf(place) !== keyOf(here)) {
      leg = legBetween(here, place, start)
      if (prev) {
        const prevEnd = parseISO(prev.end)
        const late = differenceInMinutes(prevEnd, leg.leaveBy)
        if (late > 0) issues.push({ kind: 'cant-make-it', with: prev, lateBy: late })
        else if (-late < TIGHT_GAP) issues.push({ kind: 'tight', with: prev, gap: -late })
      }
    } else if (prev) {
      const gap = differenceInMinutes(start, parseISO(prev.end))
      if (gap >= 0 && gap < TIGHT_GAP && !issues.length) issues.push({ kind: 'tight', with: prev, gap })
    }
    if (place) here = place
    return { event, leg, issues }
  })
}
