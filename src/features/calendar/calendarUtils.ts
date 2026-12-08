import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import {
  Building2,
  Cake,
  Compass,
  Globe,
  Heart,
  IdCard,
  Landmark,
  Lock,
  Receipt,
  Repeat,
  ScrollText,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import type { CalendarEvent, CalendarKind, ReminderGroup, ReminderKind } from '@/types/calendar'

export type CalendarView = 'day' | 'week' | 'month' | 'schedule'

export const VIEWS: { id: CalendarView; label: string; key: string }[] = [
  { id: 'day', label: 'Day', key: 'D' },
  { id: 'week', label: 'Week', key: 'W' },
  { id: 'month', label: 'Month', key: 'M' },
  { id: 'schedule', label: 'Schedule', key: 'A' },
]

/** Weeks start on Monday, as is usual in India. */
export const WEEK_OPTS = { weekStartsOn: 1 as const }

export const SCHEDULE_DAYS = 14

/** Within this many minutes of a client meeting, nudge the RM to prepare. */
export const NUDGE_MINUTES = 60

export function rangeFor(view: CalendarView, cursor: Date): { from: Date; to: Date } {
  switch (view) {
    case 'day':
      return { from: startOfDay(cursor), to: addDays(startOfDay(cursor), 1) }
    case 'week':
      return { from: startOfWeek(cursor, WEEK_OPTS), to: addDays(startOfWeek(cursor, WEEK_OPTS), 7) }
    case 'month':
      return {
        from: startOfWeek(startOfMonth(cursor), WEEK_OPTS),
        to: addDays(endOfWeek(endOfMonth(cursor), WEEK_OPTS), 1),
      }
    case 'schedule':
      return { from: startOfDay(cursor), to: addDays(startOfDay(cursor), SCHEDULE_DAYS) }
  }
}

export function step(view: CalendarView, cursor: Date, dir: 1 | -1): Date {
  switch (view) {
    case 'day':
      return addDays(cursor, dir)
    case 'week':
      return addWeeks(cursor, dir)
    case 'month':
      return addMonths(cursor, dir)
    case 'schedule':
      return addDays(cursor, dir * SCHEDULE_DAYS)
  }
}

export function titleFor(view: CalendarView, cursor: Date): string {
  if (view === 'day') return format(cursor, 'EEEE, d MMMM yyyy')
  if (view === 'month') return format(cursor, 'MMMM yyyy')
  const { from, to } = rangeFor(view, cursor)
  const last = addDays(to, -1)
  if (isSameMonth(from, last)) return `${format(from, 'd')} – ${format(last, 'd MMMM yyyy')}`
  return `${format(from, 'd MMM')} – ${format(last, 'd MMM yyyy')}`
}

/* ---------- Event colours (Meridian tokens) ---------- */

/** Client meetings are solid teal so they stand out; office and personal ones are quiet. */
export const KIND_STYLE: Record<CalendarKind, { block: string; dot: string; chip: string }> = {
  client: {
    block: 'bg-brand-700 text-primary-foreground border-l-4 border-brand-1000',
    dot: 'bg-brand-700',
    chip: 'bg-brand-700 text-primary-foreground',
  },
  office: {
    block: 'bg-muted text-foreground border-l-4 border-ink-300',
    dot: 'bg-ink-500',
    chip: 'text-foreground',
  },
  personal: {
    block: 'bg-caution-100 text-caution-1000 border-l-4 border-caution-600',
    dot: 'bg-caution-600',
    chip: 'text-caution-1000',
  },
}

/** All-day reminders: client dates in green, market and product events in a teal outline. */
export const REMINDER_STYLE: Record<ReminderGroup, string> = {
  'client-dates': 'bg-positive-100 text-positive-900',
  market: 'bg-background text-brand-900 ring-1 ring-inset ring-brand-300',
}

export const REMINDER_DOT: Record<ReminderGroup, string> = {
  'client-dates': 'bg-positive-700',
  market: 'bg-brand-400',
}

export const REMINDER_ICON: Record<ReminderKind, LucideIcon> = {
  birthday: Cake,
  anniversary: Heart,
  'sip-end': Repeat,
  maturity: Landmark,
  kyc: IdCard,
  insurance: ShieldCheck,
  rbi: Building2,
  fed: Globe,
  tax: Receipt,
  budget: ScrollText,
  nfo: Sparkles,
  'fund-close': Lock,
  'house-view': Compass,
}

/* ---------- Overlap layout for the time grid ---------- */

export interface Positioned {
  event: CalendarEvent
  /** Minutes from midnight */
  top: number
  height: number
  col: number
  cols: number
}

/** Side-by-side columns for overlapping events, like Google Calendar. */
export function layoutDay(events: CalendarEvent[], day: Date): Positioned[] {
  const dayStart = startOfDay(day).getTime()
  const items = events
    .map((event) => {
      const s = Math.max(0, (parseISO(event.start).getTime() - dayStart) / 60000)
      const e = Math.min(24 * 60, (parseISO(event.end).getTime() - dayStart) / 60000)
      return { event, s, e: Math.max(e, s + 15) }
    })
    .sort((a, b) => a.s - b.s || b.e - a.e)

  const out: Positioned[] = []
  let cluster: { item: (typeof items)[number]; col: number }[] = []
  let clusterEnd = -1
  const flush = () => {
    const cols = Math.max(1, ...cluster.map((c) => c.col + 1))
    cluster.forEach(({ item, col }) => out.push({ event: item.event, top: item.s, height: item.e - item.s, col, cols }))
    cluster = []
  }
  for (const item of items) {
    if (item.s >= clusterEnd && cluster.length) flush()
    const used = new Set(cluster.filter((c) => c.item.e > item.s).map((c) => c.col))
    let col = 0
    while (used.has(col)) col++
    cluster.push({ item, col })
    clusterEnd = Math.max(clusterEnd, item.e)
  }
  if (cluster.length) flush()
  return out
}

export const toDateParam = (d: Date) => format(d, 'yyyy-MM-dd')
