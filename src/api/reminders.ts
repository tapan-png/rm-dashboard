import { eachYearOfInterval, format } from 'date-fns'
import { customerById, KEYS, read } from '@/api/customerStore'
import { generateReminders } from '@/mocks/reminders'
import { ordinal } from '@/lib/format'
import type { CalendarReminder } from '@/types/calendar'

const delay = () => new Promise((r) => setTimeout(r, 120 + Math.random() * 120))

/** Wedding anniversaries worth more than a message */
const MILESTONES: Record<number, string> = { 10: 'tenth', 25: 'silver', 40: 'ruby', 50: 'golden', 60: 'diamond', 75: 'platinum' }

/**
 * Title and note for a wedding anniversary in a given year: "Riya Kapoor’s 25th
 * wedding anniversary" when the year they married is known, and a nudge to do
 * something personal on milestone years.
 */
export function anniversaryText(name: string, onYear: number, marriedIn?: number): { title: string; detail: string; years?: number; milestone?: string } {
  const first = name.split(' ')[0]
  const years = marriedIn && onYear > marriedIn ? onYear - marriedIn : undefined
  const milestone = years ? MILESTONES[years] : undefined
  return {
    title: years ? `${name}’s ${ordinal(years)} wedding anniversary${milestone && milestone !== 'tenth' ? ` (${milestone})` : ''}` : `${name}’s wedding anniversary`,
    detail: milestone
      ? `A milestone: ${years} years married. Worth a call and something personal for ${first} and their family, not just a message.`
      : `Send ${first} and their family your wishes.`,
    years,
    milestone,
  }
}

/** Anniversaries the RM added or changed on a client's profile replace the fixture's */
function withAnniversaryEdits(list: CalendarReminder[], from: Date, to: Date): CalendarReminder[] {
  const edits = read<Record<string, { fields?: { anniversary?: string | null; anniversaryYear?: number | null } }>>(KEYS.profiles, {})
  const changed = Object.entries(edits).filter(([, o]) => o.fields && 'anniversary' in o.fields)
  if (!changed.length) return list
  const ids = new Set(changed.map(([id]) => id))
  const out = list.filter((r) => !(r.kind === 'anniversary' && r.clientId && ids.has(r.clientId)))
  const fromKey = format(from, 'yyyy-MM-dd')
  const toKey = format(to, 'yyyy-MM-dd')
  for (const [id, o] of changed) {
    const mmdd = o.fields!.anniversary
    const marriedIn = o.fields!.anniversaryYear ?? undefined
    const c = customerById(id)
    if (!mmdd || !c) continue
    for (const y of eachYearOfInterval({ start: from, end: to })) {
      const date = `${y.getFullYear()}-${mmdd}`
      if (date < fromKey || date > toKey) continue
      if (marriedIn && y.getFullYear() <= marriedIn) continue
      const { title, detail } = anniversaryText(c.name, y.getFullYear(), marriedIn)
      out.push({ id: `anniv-${id}-${y.getFullYear()}`, date, kind: 'anniversary', group: 'client-dates', clientId: id, title, detail })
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
