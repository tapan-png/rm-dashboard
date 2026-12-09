import { useSyncExternalStore } from 'react'
import { parseISO } from 'date-fns'
import { addTasks, removeTasks } from '@/api/tasks'
import type { Client } from '@/types/client'
import type { FollowUpTask, MeetingLog, MeetingOutcome } from '@/types/calendar'

/**
 * What happened in each client meeting, logged by the RM afterwards. Kept in
 * localStorage; later it feeds the client's Activity tab in Client 360.
 */
const KEY = 'rm-dashboard:meeting-logs'
const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 150))

type Logs = Record<string, MeetingLog>

function read(): Logs {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Logs) : {}
  } catch {
    return {}
  }
}

let cache: Logs = read()
const listeners = new Set<() => void>()

function write(next: Logs) {
  cache = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Storage unavailable: logs last until refresh
  }
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Every log, keyed by event id; re-renders when one is saved. */
export const useMeetingLogs = (): Logs => useSyncExternalStore(subscribe, () => cache)

export const logFor = (eventId: string): MeetingLog | undefined => cache[eventId]

export interface LogInput {
  eventId: string
  clientId: string
  outcome: MeetingOutcome
  notes: string
  metAt: string
  tasks: Omit<FollowUpTask, 'id' | 'done' | 'createdAt' | 'clientId' | 'eventId'>[]
}

export async function saveMeetingLog(input: LogInput): Promise<MeetingLog> {
  await delay()
  const previous = cache[input.eventId]
  // Editing a log replaces the tasks it created
  if (previous) removeTasks(previous.taskIds)
  const tasks = addTasks(input.tasks.map((t) => ({ ...t, clientId: input.clientId, eventId: input.eventId })))
  const log: MeetingLog = {
    eventId: input.eventId,
    clientId: input.clientId,
    outcome: input.outcome,
    notes: input.notes.trim(),
    metAt: input.metAt,
    loggedAt: new Date().toISOString(),
    taskIds: tasks.map((t) => t.id),
  }
  write({ ...cache, [log.eventId]: log })
  return log
}

/** The later of the fixture's last contact and the last logged meeting that took place; null if never contacted. */
export function lastContactOf(client: Client, logs: Logs = cache): Date | null {
  let last: Date | null = client.lastContact ? parseISO(client.lastContact) : null
  for (const l of Object.values(logs)) {
    if (l.clientId === client.id && l.outcome !== 'no-show') {
      const met = parseISO(l.metAt)
      if (!last || met > last) last = met
    }
  }
  return last
}
