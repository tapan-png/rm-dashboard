import { areIntervalsOverlapping, differenceInMinutes, isAfter, isBefore, parseISO } from 'date-fns'
import { CLIENTS } from '@/mocks/clients'
import { generateEvents } from '@/mocks/calendar'
import type { Client } from '@/types/client'
import type { CalendarEvent } from '@/types/calendar'

/**
 * Fake calendar API. Generated office and client meetings plus events the RM
 * creates here (localStorage). Swap for Google Calendar sync later.
 */
const KEY = 'rm-dashboard:events'
const delay = () => new Promise((r) => setTimeout(r, 150 + Math.random() * 150))

function readCustom(): CalendarEvent[] {
  try {
    const raw = localStorage.getItem(KEY)
    // Older saves may hold "personal" events, which the calendar no longer has
    return raw ? (JSON.parse(raw) as CalendarEvent[]).filter((e) => e.kind === 'client' || e.kind === 'office') : []
  } catch {
    return []
  }
}

function writeCustom(events: CalendarEvent[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(events))
  } catch {
    // Storage unavailable: the event lasts until refresh
  }
}

/** Synchronous read, for places that need it without a loading state (the top bar). */
export function eventsBetween(from: Date, to: Date): CalendarEvent[] {
  const custom = readCustom().filter((e) =>
    areIntervalsOverlapping({ start: parseISO(e.start), end: parseISO(e.end) }, { start: from, end: to }),
  )
  return [...generateEvents(from, to), ...custom].sort((a, b) => a.start.localeCompare(b.start))
}

export async function getEvents(from: Date, to: Date): Promise<CalendarEvent[]> {
  await delay()
  return eventsBetween(from, to)
}

export async function createEvent(input: Omit<CalendarEvent, 'id' | 'custom'>): Promise<CalendarEvent> {
  await delay()
  if (!input.title.trim()) throw new Error('Add a title.')
  if (!isBefore(parseISO(input.start), parseISO(input.end))) throw new Error('The meeting has to end after it starts.')
  if (input.kind === 'client' && !input.clientId) throw new Error('Pick the client.')
  const event: CalendarEvent = { ...input, id: crypto.randomUUID(), custom: true }
  writeCustom([...readCustom(), event])
  return event
}

export async function deleteEvent(id: string): Promise<void> {
  await delay()
  writeCustom(readCustom().filter((e) => e.id !== id))
}

export const clientFor = (e: CalendarEvent): Client | undefined =>
  e.clientId ? CLIENTS.find((c) => c.id === e.clientId) : undefined

export type MeetingStatus = 'now' | 'upcoming' | 'done'

export function statusOf(e: CalendarEvent, now = new Date()): MeetingStatus {
  if (isBefore(now, parseISO(e.start))) return 'upcoming'
  if (isAfter(now, parseISO(e.end))) return 'done'
  return 'now'
}

/** Client meetings starting within `withinMinutes` (or happening now), soonest first. */
export function upcomingClientMeetings(now = new Date(), withinMinutes = 120) {
  const to = new Date(now.getTime() + withinMinutes * 60000)
  return eventsBetween(now, to)
    .filter((e) => e.kind === 'client' && statusOf(e, now) !== 'done' && isBefore(parseISO(e.start), to))
    .map((e) => ({ event: e, client: clientFor(e), minutes: differenceInMinutes(parseISO(e.start), now) }))
    .filter((x): x is { event: CalendarEvent; client: Client; minutes: number } => !!x.client)
}

/** Today's client meetings that have ended, latest first (for the "log your meeting" nudge). */
export function endedClientMeetingsToday(now = new Date()) {
  const from = new Date(now)
  from.setHours(0, 0, 0, 0)
  return eventsBetween(from, now)
    .filter((e) => e.kind === 'client' && statusOf(e, now) === 'done')
    .map((e) => ({ event: e, client: clientFor(e) }))
    .filter((x): x is { event: CalendarEvent; client: Client } => !!x.client)
    .reverse()
}
