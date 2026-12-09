import { eachYearOfInterval, format } from 'date-fns'
import { customerById, KEYS, read } from '@/api/customerStore'
import { generateReminders } from '@/mocks/reminders'
import type { CalendarReminder } from '@/types/calendar'

const delay = () => new Promise((r) => setTimeout(r, 120 + Math.random() * 120))

/** Anniversaries the RM added or changed on a client's profile replace the fixture's */
function withAnniversaryEdits(list: CalendarReminder[], from: Date, to: Date): CalendarReminder[] {
  const edits = read<Record<string, { fields?: { anniversary?: string | null } }>>(KEYS.profiles, {})
  const changed = Object.entries(edits).filter(([, o]) => o.fields && 'anniversary' in o.fields)
  if (!changed.length) return list
  const ids = new Set(changed.map(([id]) => id))
  const out = list.filter((r) => !(r.kind === 'anniversary' && r.clientId && ids.has(r.clientId)))
  const fromKey = format(from, 'yyyy-MM-dd')
  const toKey = format(to, 'yyyy-MM-dd')
  for (const [id, o] of changed) {
    const mmdd = o.fields!.anniversary
    const c = customerById(id)
    if (!mmdd || !c) continue
    for (const y of eachYearOfInterval({ start: from, end: to })) {
      const date = `${y.getFullYear()}-${mmdd}`
      if (date < fromKey || date > toKey) continue
      out.push({ id: `anniv-${id}-${y.getFullYear()}`, date, kind: 'anniversary', group: 'client-dates', clientId: id, title: `${c.name}’s wedding anniversary`, detail: `Send ${c.name.split(' ')[0]} and their family your wishes.` })
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** Synchronous read, for the top bar and other places without a loading state. */
export const remindersBetween = (from: Date, to: Date): CalendarReminder[] => withAnniversaryEdits(generateReminders(from, to), from, to)

export async function getReminders(from: Date, to: Date): Promise<CalendarReminder[]> {
  await delay()
  return remindersBetween(from, to)
}
