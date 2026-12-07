import { addMinutes, isAfter, isBefore, isSameDay, parseISO, startOfDay } from 'date-fns'
import { CLIENTS } from '@/mocks/clients'
import type { Client, Meeting } from '@/types/client'

const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

export async function getClients(): Promise<Client[]> {
  await delay()
  return CLIENTS
}

export async function getClient(id: string): Promise<Client | undefined> {
  await delay()
  return CLIENTS.find((c) => c.id === id)
}

/**
 * Today's meetings. Until Calendar is built (and synced with Google Calendar),
 * the demo schedules them around the current time so one call is always live.
 */
function todaysMeetings(now: Date): Meeting[] {
  const at = (offsetMin: number, lengthMin: number) => ({
    start: addMinutes(now, offsetMin).toISOString(),
    end: addMinutes(now, offsetMin + lengthMin).toISOString(),
  })
  const day = startOfDay(now)
  return [
    { id: 'm-1', clientId: 'c-003', title: 'SIP top-up discussion', kind: 'call' as const, ...at(-150, 30) },
    { id: 'm-2', clientId: 'c-007', title: 'Portfolio review', kind: 'call' as const, ...at(-10, 40) },
    { id: 'm-3', clientId: 'c-015', title: 'Quarterly review', kind: 'video' as const, ...at(45, 45) },
    { id: 'm-4', clientId: 'c-034', title: 'Intro call: PMS options', kind: 'call' as const, ...at(150, 30) },
    { id: 'm-5', clientId: 'c-022', title: 'Meeting at the Mangaluru branch', kind: 'in-person' as const, ...at(240, 60) },
  ].filter((m) => isSameDay(parseISO(m.start), day))
}

export interface MeetingWithClient extends Meeting {
  client: Client
  status: 'now' | 'upcoming' | 'done'
}

export async function getTodaysMeetings(now = new Date()): Promise<MeetingWithClient[]> {
  await delay()
  return todaysMeetings(now)
    .map((m) => {
      const client = CLIENTS.find((c) => c.id === m.clientId)
      if (!client) return null
      const start = parseISO(m.start)
      const end = parseISO(m.end)
      const status: MeetingWithClient['status'] = isBefore(now, start) ? 'upcoming' : isAfter(now, end) ? 'done' : 'now'
      return { ...m, client, status }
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
