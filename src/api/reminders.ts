import { generateReminders } from '@/mocks/reminders'
import type { CalendarReminder } from '@/types/calendar'

const delay = () => new Promise((r) => setTimeout(r, 120 + Math.random() * 120))

/** Synchronous read, for the top bar and other places without a loading state. */
export const remindersBetween = (from: Date, to: Date): CalendarReminder[] => generateReminders(from, to)

export async function getReminders(from: Date, to: Date): Promise<CalendarReminder[]> {
  await delay()
  return remindersBetween(from, to)
}
