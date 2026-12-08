import { addDays, eachDayOfInterval, format, isSameDay, isSameMonth, parseISO } from 'date-fns'
import { clientFor, statusOf } from '@/api/calendar'
import { cn } from '@/lib/utils'
import type { CalendarEvent, CalendarReminder } from '@/types/calendar'
import { MODE_LABEL } from '@/types/calendar'
import { KIND_STYLE, REMINDER_ICON, REMINDER_STYLE, toDateParam } from './calendarUtils'

const MAX_IN_CELL = 3

export function MonthGrid({
  from,
  to,
  cursor,
  events,
  reminders,
  now,
  onOpen,
  onOpenReminder,
  onPickDay,
}: {
  from: Date
  to: Date
  cursor: Date
  events: CalendarEvent[]
  reminders: CalendarReminder[]
  now: Date
  onOpen: (e: CalendarEvent) => void
  onOpenReminder: (r: CalendarReminder) => void
  onPickDay: (d: Date) => void
}) {
  const days = eachDayOfInterval({ start: from, end: addDays(to, -1) })
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="grid grid-cols-7 border-b text-center text-xs font-medium text-muted-foreground uppercase">
        {days.slice(0, 7).map((d) => (
          <span key={d.toISOString()} className="py-2">
            {format(d, 'EEE')}
          </span>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 auto-rows-fr grid-cols-7">
        {days.map((d) => {
          const list = events.filter((e) => isSameDay(parseISO(e.start), d))
          // Client meetings first, so they're never hidden behind "more"
          const sorted = [...list].sort((a, b) => (a.kind === 'client' ? 0 : 1) - (b.kind === 'client' ? 0 : 1) || a.start.localeCompare(b.start))
          const dayReminders = reminders.filter((r) => r.date === toDateParam(d))
          // One reminder at most, so meetings keep their room
          const reminderShown = dayReminders.slice(0, 1)
          const shown = sorted.slice(0, MAX_IN_CELL - reminderShown.length)
          const hidden = list.length + dayReminders.length - shown.length - reminderShown.length
          const isToday = isSameDay(d, now)
          return (
            <div key={d.toISOString()} className={cn('min-h-24 overflow-hidden border-r border-b p-1', !isSameMonth(d, cursor) && 'bg-muted/40')}>
              <button
                type="button"
                onClick={() => onPickDay(d)}
                className={cn(
                  'mx-auto mb-0.5 flex size-6 items-center justify-center rounded-full text-xs tabular-nums hover:bg-muted',
                  isToday && 'bg-primary text-primary-foreground hover:bg-primary',
                  !isSameMonth(d, cursor) && !isToday && 'text-muted-foreground',
                )}
              >
                {format(d, 'd')}
              </button>
              <div className="space-y-0.5">
                {reminderShown.map((r) => {
                  const Icon = REMINDER_ICON[r.kind]
                  return (
                    <button
                      key={r.id}
                      type="button"
                      title={r.title}
                      onClick={() => onOpenReminder(r)}
                      className={cn('flex w-full items-center gap-1 truncate rounded px-1 py-px text-left text-xs hover:brightness-95', REMINDER_STYLE[r.group])}
                    >
                      <Icon className="size-3 shrink-0" />
                      <span className="truncate">{r.title}</span>
                    </button>
                  )
                })}
                {shown.map((e) => {
                  const client = clientFor(e)
                  const client_ = e.kind === 'client'
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => onOpen(e)}
                      className={cn(
                        'flex w-full items-center gap-1 truncate rounded px-1 py-px text-left text-xs hover:brightness-95',
                        client_ ? KIND_STYLE.client.chip : 'hover:bg-muted',
                        statusOf(e, now) === 'done' && 'opacity-60',
                      )}
                    >
                      {!client_ && <span className={cn('size-1.5 shrink-0 rounded-full', KIND_STYLE[e.kind].dot)} />}
                      <span className="shrink-0 tabular-nums">{format(parseISO(e.start), 'h:mma').toLowerCase()}</span>
                      <span className="truncate">{client ? client.name : e.title}</span>
                    </button>
                  )
                })}
                {hidden > 0 && (
                  <button type="button" onClick={() => onPickDay(d)} className="w-full rounded px-1 text-left text-xs font-medium text-muted-foreground hover:bg-muted">
                    {hidden} more
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Google Calendar's "Schedule" view: an agenda list grouped by day. */
export function ScheduleList({
  from,
  to,
  events,
  reminders,
  now,
  onOpen,
  onOpenReminder,
  onPickDay,
}: {
  from: Date
  to: Date
  events: CalendarEvent[]
  reminders: CalendarReminder[]
  now: Date
  onOpen: (e: CalendarEvent) => void
  onOpenReminder: (r: CalendarReminder) => void
  onPickDay: (d: Date) => void
}) {
  const days = eachDayOfInterval({ start: from, end: addDays(to, -1) }).filter(
    (d) => events.some((e) => isSameDay(parseISO(e.start), d)) || reminders.some((r) => r.date === toDateParam(d)),
  )
  if (days.length === 0) {
    return <p className="p-8 text-center text-sm text-muted-foreground">Nothing scheduled in these two weeks.</p>
  }
  return (
    <div className="h-full overflow-y-auto">
      {days.map((d) => {
        const list = events.filter((e) => isSameDay(parseISO(e.start), d))
        const dayReminders = reminders.filter((r) => r.date === toDateParam(d))
        const isToday = isSameDay(d, now)
        return (
          <div key={d.toISOString()} className="flex gap-4 border-b px-4 py-3">
            <button type="button" onClick={() => onPickDay(d)} className="flex w-24 shrink-0 items-start gap-2 text-left">
              <span
                className={cn(
                  'flex size-8 items-center justify-center rounded-full text-lg tabular-nums',
                  isToday ? 'bg-primary text-primary-foreground' : 'text-foreground',
                )}
              >
                {format(d, 'd')}
              </span>
              <span className="mt-1 text-xs text-muted-foreground uppercase">{format(d, 'MMM, EEE')}</span>
            </button>
            <div className="min-w-0 flex-1 space-y-0.5">
              {dayReminders.map((r) => {
                const Icon = REMINDER_ICON[r.kind]
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onOpenReminder(r)}
                    className="grid w-full grid-cols-[9rem_0.75rem_1fr] items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                  >
                    <span className="text-muted-foreground">All day</span>
                    <span className={cn('flex size-5 -ml-1 items-center justify-center rounded', REMINDER_STYLE[r.group])}>
                      <Icon className="size-3" />
                    </span>
                    <span className="truncate">{r.title}</span>
                  </button>
                )
              })}
              {list.map((e) => {
                const client = clientFor(e)
                const status = statusOf(e, now)
                return (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => onOpen(e)}
                    className={cn(
                      'grid w-full grid-cols-[9rem_0.75rem_1fr] items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted',
                      status === 'done' && 'opacity-60',
                      e.kind === 'client' && 'bg-brand-50',
                    )}
                  >
                    <span className="text-muted-foreground tabular-nums">
                      {format(parseISO(e.start), 'h:mm a')} – {format(parseISO(e.end), 'h:mm a')}
                    </span>
                    <span className={cn('size-2.5 rounded-full', KIND_STYLE[e.kind].dot)} />
                    <span className="truncate">
                      {client ? <b className="font-medium">{client.name}</b> : e.title}
                      {client && <span className="text-muted-foreground"> · {e.title}</span>}
                      <span className="text-muted-foreground"> · {MODE_LABEL[e.mode]}</span>
                      {status === 'now' && <span className="ml-2 rounded-full bg-success-muted px-2 py-0.5 text-xs text-positive-900">Now</span>}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}
