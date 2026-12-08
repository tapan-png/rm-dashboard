import { endOfDay, startOfDay } from 'date-fns'
import { clientFor, getEvents, statusOf, type MeetingStatus } from '@/api/calendar'
import { CLIENTS } from '@/mocks/clients'
import type { Client } from '@/types/client'
import type { CalendarEvent } from '@/types/calendar'

const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

export async function getClients(): Promise<Client[]> {
  await delay()
  return CLIENTS
}

export async function getClient(id: string): Promise<Client | undefined> {
  await delay()
  return CLIENTS.find((c) => c.id === id)
}

export interface MeetingWithClient extends CalendarEvent {
  client: Client
  status: MeetingStatus
}

/** Today's client meetings from the calendar, with their client and live status. */
export async function getTodaysMeetings(now = new Date()): Promise<MeetingWithClient[]> {
  const events = await getEvents(startOfDay(now), endOfDay(now))
  return events
    .filter((e) => e.kind === 'client')
    .map((e) => {
      const client = clientFor(e)
      return client ? { ...e, client, status: statusOf(e, now) } : null
    })
    .filter((m): m is MeetingWithClient => m !== null)
}

/** Match by name, or by any run of digits in the mobile number. */
export function matchesClient(c: Client, q: string) {
  const query = q.trim().toLowerCase()
  if (!query) return true
  const digits = query.replace(/\D/g, '')
  if (digits.length >= 3 && c.mobile.includes(digits)) return true
  return c.name.toLowerCase().includes(query) || c.city.toLowerCase().includes(query)
}
