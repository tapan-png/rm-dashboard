/**
 * The RM's schedule, generated per day so the demo always has a realistic week
 * around today. Until Google Calendar sync exists, this stands in for it.
 * Today is special: client calls are placed around the current time so there
 * is always one live call and a few coming up.
 */
import { addMinutes, eachDayOfInterval, format, getDay, getISOWeek, isSameDay, setHours, setMinutes, startOfDay } from 'date-fns'
import { CLIENTS, HOME_AREA } from '@/mocks/clients'
import { seeded } from '@/mocks/products'
import type { CalendarEvent, MeetingMode } from '@/types/calendar'

const at = (day: Date, h: number, m: number) => setMinutes(setHours(startOfDay(day), h), m)
const iso = (d: Date) => d.toISOString()

/** Where the RM works from; travel times are measured from here. */
export const OFFICE_LOCATION = 'Lower Parel office'

const MANAGER = 'Arjun Malhotra'
const TEAM = ['Riya Kapoor', 'Kabir Anand', 'Sneha Iyer', 'Dev Mehta', MANAGER]

function officeEvents(day: Date): CalendarEvent[] {
  const d = format(day, 'yyyy-MM-dd')
  const dow = getDay(day) // 0 Sun ... 6 Sat
  const out: CalendarEvent[] = []
  const add = (id: string, title: string, h: number, m: number, mins: number, extra: Partial<CalendarEvent> = {}) =>
    out.push({
      id: `${d}-${id}`,
      title,
      start: iso(at(day, h, m)),
      end: iso(addMinutes(at(day, h, m), mins)),
      kind: 'office',
      mode: 'video',
      attendees: TEAM,
      ...extra,
    })
  if (dow >= 1 && dow <= 5) add('huddle', 'Daily huddle', 9, 30, 15, { agenda: 'Yesterday’s closures, today’s priorities, blockers.' })
  if (dow === 1) add('pipeline', 'Weekly pipeline review', 11, 0, 60, { mode: 'in-person', location: `${OFFICE_LOCATION}, Room 4B`, agenda: 'Leads by stage, expected closures this week, PMS and AIF pipeline.' })
  if (dow === 3) add('one-on-one', `1:1 with ${MANAGER}`, 16, 0, 30, { attendees: ['Riya Kapoor', MANAGER], agenda: 'KRA progress, leaderboard, help needed on large tickets.' })
  if (dow === 4 && getISOWeek(day) % 2 === 0) add('training', 'Product training: SIF strategies', 15, 0, 60, { agenda: 'How long-short SIFs work, who they suit, the ₹10 L minimum.' })
  if (dow === 4 && getISOWeek(day) % 2 === 1) add('house-view', 'House view update with Research', 15, 0, 45, { agenda: 'Changes to the equity and debt stance this month.' })
  if (dow === 5) add('compliance', 'Compliance: weekly attestations', 17, 0, 30, { mode: 'call', agenda: 'Confirm recordings, suitability notes and disclosures for this week.' })
  return out
}

/** Mumbai clients are met at home; anyone else comes to the office. */
const locationFor = (clientId: string) => (HOME_AREA[clientId] ? `${HOME_AREA[clientId]}: client’s home` : `${OFFICE_LOCATION}, meeting room 2`)

const TITLES_CLIENT = ['Portfolio review', 'SIP top-up discussion', 'PMS options walkthrough', 'Tax harvesting before March', 'Quarterly review', 'Rebalancing proposal', 'FD maturity: what next']
const TITLES_LEAD = ['Intro call', 'Onboarding: documents', 'First proposal walkthrough']
const SLOTS: [number, number][] = [[10, 30], [12, 0], [14, 0], [15, 30], [17, 30]]
/** Meetings are only with customers the RM has spoken to */
const MET = CLIENTS.filter((c) => c.lastContact)
const MODES: MeetingMode[] = ['call', 'video', 'in-person']

function clientEvents(day: Date): CalendarEvent[] {
  const d = format(day, 'yyyy-MM-dd')
  const dow = getDay(day)
  const rnd = seeded('cal-' + d)
  const n = dow === 0 ? 0 : dow === 6 ? (rnd() < 0.5 ? 1 : 0) : 2 + Math.floor(rnd() * 2)
  const slots = [...SLOTS].sort(() => rnd() - 0.5).slice(0, n)
  return slots.map(([h, m], i) => {
    const mode = MODES[Math.floor(rnd() * MODES.length)]
    // Most in-person meetings are with Mumbai clients at home; the rest visit the office
    const local = Object.keys(HOME_AREA)
    const localId = mode === 'in-person' && rnd() < 0.6 ? local[Math.floor(rnd() * local.length)] : null
    const client = CLIENTS.find((c) => c.id === localId) ?? MET[Math.floor(rnd() * MET.length)]
    const titles = client.stage === 'lead' ? TITLES_LEAD : TITLES_CLIENT
    const mins = mode === 'in-person' ? 60 : rnd() < 0.5 ? 30 : 45
    return {
      id: `${d}-c${i}`,
      title: titles[Math.floor(rnd() * titles.length)],
      start: iso(at(day, h, m)),
      end: iso(addMinutes(at(day, h, m), mins)),
      kind: 'client' as const,
      mode,
      clientId: client.id,
      location: mode === 'in-person' ? locationFor(client.id) : undefined,
    }
  })
}

/**
 * Today's client meetings are placed around the moment the app loaded, so the
 * schedule stays put during a session and the "starts in" countdowns move.
 */
const SESSION_START = new Date()

function todaysClientEvents(): CalendarEvent[] {
  const now = SESSION_START
  const d = format(now, 'yyyy-MM-dd')
  const rel = (id: string, clientId: string, title: string, mode: MeetingMode, offset: number, mins: number, location?: string): CalendarEvent => {
    // Round to 5 minutes so blocks line up on the grid
    const start = addMinutes(now, offset)
    start.setMinutes(Math.round(start.getMinutes() / 5) * 5, 0, 0)
    return { id: `${d}-${id}`, title, kind: 'client', mode, clientId, start: iso(start), end: iso(addMinutes(start, mins)), location }
  }
  return [
    rel('t1', 'c-003', 'SIP top-up discussion', 'call', -150, 30),
    rel('t2', 'c-007', 'Portfolio review', 'call', -10, 40),
    rel('t3', 'c-015', 'Quarterly review', 'video', 45, 45),
    rel('t4', 'c-034', 'Intro call: PMS options', 'call', 150, 30),
    rel('t5', 'c-001', 'Portfolio review over coffee', 'in-person', 240, 60, locationFor('c-001')),
  ].filter((e) => isSameDay(new Date(e.start), now))
}

export function generateEvents(from: Date, to: Date): CalendarEvent[] {
  return eachDayOfInterval({ start: startOfDay(from), end: startOfDay(to) }).flatMap((day) => [
    ...officeEvents(day),
    ...(isSameDay(day, SESSION_START) ? todaysClientEvents() : clientEvents(day)),
  ])
}
