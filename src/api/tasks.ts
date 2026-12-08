import type { FollowUpTask } from '@/types/calendar'

/**
 * Follow-up tasks, created when the RM logs a meeting. Kept in localStorage
 * until the Tasks module reads them.
 */
const KEY = 'rm-dashboard:tasks'

export function readTasks(): FollowUpTask[] {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as FollowUpTask[]) : []
  } catch {
    return []
  }
}

function writeTasks(tasks: FollowUpTask[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(tasks))
  } catch {
    // Storage unavailable: tasks last until refresh
  }
}

export function addTasks(input: Omit<FollowUpTask, 'id' | 'done' | 'createdAt'>[]): FollowUpTask[] {
  const created = input.map((t) => ({ ...t, id: crypto.randomUUID(), done: false, createdAt: new Date().toISOString() }))
  writeTasks([...readTasks(), ...created])
  return created
}

export function removeTasks(ids: string[]) {
  writeTasks(readTasks().filter((t) => !ids.includes(t.id)))
}

export const tasksByIds = (ids: string[]) => readTasks().filter((t) => ids.includes(t.id))
