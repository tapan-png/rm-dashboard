import { addDays, addMinutes, areIntervalsOverlapping, differenceInCalendarDays, getDay, parseISO, setHours, setMinutes, startOfDay } from 'date-fns'
import { eventsBetween } from '@/api/calendar'
import { lastContactOf } from '@/api/meetingLogs'
import { CLIENTS } from '@/mocks/clients'
import type { Client } from '@/types/client'
import type { CalendarEvent, MeetingLog } from '@/types/calendar'

/** How long a client can go without contact before the RM is reminded. UHNI clients get more attention. */
export const NO_CONTACT_DAYS: Record<Client['segment'], number> = { UHNI: 30, HNI: 45, Emerging: 60 }

export interface Overdue {
  client: Client
  days: number
  /** Already booked in the next two weeks */
  booked?: CalendarEvent
  /** First free half hour in working hours */
  slot: Date
}

const SLOT_MINUTES = 30
const DAY_START = 10 * 60
const DAY_END = 18 * 60 + 30
const LUNCH = [13 * 60, 14 * 60]

/** Free half-hour slots on weekdays, avoiding lunch and anything already on the calendar. */
function* freeSlots(now: Date, busy: CalendarEvent[]): Generator<Date> {
  let day = startOfDay(now)
  for (let i = 0; i < 14; i++, day = addDays(day, 1)) {
    const dow = getDay(day)
    if (dow === 0 || dow === 6) continue
    for (let m = DAY_START; m + SLOT_MINUTES <= DAY_END; m += SLOT_MINUTES) {
      if (m >= LUNCH[0] && m < LUNCH[1]) continue
      const start = setMinutes(setHours(day, 0), m)
      if (start < addMinutes(now, 30)) continue
      const slot = { start, end: addMinutes(start, SLOT_MINUTES) }
      if (busy.some((e) => areIntervalsOverlapping(slot, { start: parseISO(e.start), end: parseISO(e.end) }))) continue
      yield start
    }
  }
}

/** Clients nobody has spoken to for too long, most overdue first, each with a suggested call slot. */
export function overdueClients(now: Date, logs: Record<string, MeetingLog>): Overdue[] {
  const upcoming = eventsBetween(now, addDays(now, 14))
  const slots = freeSlots(now, upcoming)
  return CLIENTS.filter((c) => c.stage === 'client')
    .map((client) => ({ client, days: differenceInCalendarDays(now, lastContactOf(client, logs) ?? parseISO(client.assignedAt)) }))
    .filter(({ client, days }) => days > NO_CONTACT_DAYS[client.segment])
    .sort((a, b) => b.days - NO_CONTACT_DAYS[b.client.segment] - (a.days - NO_CONTACT_DAYS[a.client.segment]))
    .map(({ client, days }) => {
      const booked = upcoming.find((e) => e.clientId === client.id && parseISO(e.start) > now)
      // Each client gets a different slot, so scheduling them all doesn't double-book
      const slot = booked ? now : (slots.next().value ?? addDays(now, 1))
      return { client, days, booked, slot }
    })
}
