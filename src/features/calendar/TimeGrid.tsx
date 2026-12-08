import { useEffect, useRef, useState } from 'react'
import { addMinutes, format, isSameDay, parseISO, startOfDay } from 'date-fns'
import { Car, CircleCheck, PenLine, PhoneCall, Users, Video } from 'lucide-react'
import { clientFor, statusOf } from '@/api/calendar'
import { useMeetingLogs } from '@/api/meetingLogs'
import { cn } from '@/lib/utils'
import type { CalendarEvent, CalendarReminder } from '@/types/calendar'
import { KIND_STYLE, layoutDay, REMINDER_ICON, REMINDER_STYLE, toDateParam } from './calendarUtils'
import { travelFor } from './travel'

const HOUR = 48 // px per hour
const MODE_ICON = { call: PhoneCall, video: Video, 'in-person': Users }
const ALL_DAY_SHOWN = 2

/** Google Calendar style time grid for one day (Day view) or seven (Week view). */
export function TimeGrid({
  days,
  events,
  reminders,
  now,
  onOpen,
  onOpenReminder,
  onCreateAt,
  onPickDay,
}: {
  days: Date[]
  events: CalendarEvent[]
  reminders: CalendarReminder[]
  now: Date
  onOpen: (e: CalendarEvent) => void
  onOpenReminder: (r: CalendarReminder) => void
  onCreateAt: (start: Date) => void
  onPickDay: (d: Date) => void
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const logs = useMeetingLogs()
  const [allDayOpen, setAllDayOpen] = useState(false)
  const byDay = days.map((d) => reminders.filter((r) => r.date === toDateParam(d)))
  const anyAllDay = byDay.some((l) => l.length > 0)
  const overflow = byDay.some((l) => l.length > ALL_DAY_SHOWN)

  // Open scrolled to 8 am, like Google Calendar
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = HOUR * 7.5
  }, [])

  const nowMinutes = now.getHours() * 60 + now.getMinutes()

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Day headers */}
      <div className="flex overflow-y-hidden border-b [scrollbar-gutter:stable]">
        <div className="w-14 shrink-0" />
        {days.map((d) => {
          const isToday = isSameDay(d, now)
          return (
            <button
              key={d.toISOString()}
              type="button"
              onClick={() => onPickDay(d)}
              className="flex flex-1 flex-col items-center gap-0.5 py-2 hover:bg-muted/40"
            >
              <span className={cn('text-xs font-medium uppercase', isToday ? 'text-primary' : 'text-muted-foreground')}>
                {format(d, 'EEE')}
              </span>
              <span
                className={cn(
                  'flex size-9 items-center justify-center rounded-full text-xl tabular-nums',
                  isToday ? 'bg-primary text-primary-foreground' : 'text-foreground',
                )}
              >
                {format(d, 'd')}
              </span>
            </button>
          )
        })}
      </div>

      {/* All-day row: client dates and market events */}
      {anyAllDay && (
        <div className="flex border-b [scrollbar-gutter:stable] overflow-y-hidden">
          <div className="flex w-14 shrink-0 flex-col items-end justify-between py-1 pr-2 text-xs text-muted-foreground">
            <span>All day</span>
            {overflow && (
              <button type="button" className="rounded px-1 hover:bg-muted" onClick={() => setAllDayOpen((o) => !o)}>
                {allDayOpen ? 'Less' : 'More'}
              </button>
            )}
          </div>
          {byDay.map((list, i) => {
            const shown = allDayOpen ? list : list.slice(0, ALL_DAY_SHOWN)
            return (
              <div key={i} className="min-w-0 flex-1 space-y-0.5 border-l p-0.5">
                {shown.map((r) => {
                  const Icon = REMINDER_ICON[r.kind]
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onOpenReminder(r)}
                      title={r.title}
                      className={cn('flex w-full items-center gap-1 rounded px-1.5 py-0.5 text-left text-xs hover:brightness-95', REMINDER_STYLE[r.group])}
                    >
                      <Icon className="size-3 shrink-0" />
                      <span className="truncate">{r.title}</span>
                    </button>
                  )
                })}
                {!allDayOpen && list.length > ALL_DAY_SHOWN && (
                  <button type="button" className="w-full rounded px-1.5 text-left text-xs font-medium text-muted-foreground hover:bg-muted" onClick={() => setAllDayOpen(true)}>
                    {list.length - ALL_DAY_SHOWN} more
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        <div className="relative flex" style={{ height: HOUR * 24 }}>
          {/* Hour labels */}
          <div className="relative w-14 shrink-0">
            {Array.from({ length: 23 }, (_, i) => (
              <span key={i} className="absolute right-2 -translate-y-1/2 text-xs text-muted-foreground" style={{ top: (i + 1) * HOUR }}>
                {format(new Date(2000, 0, 1, i + 1), 'h a')}
              </span>
            ))}
          </div>

          {days.map((day) => {
            const dayEvents = events.filter((e) => isSameDay(parseISO(e.start), day))
            const placed = layoutDay(dayEvents, day)
            const isToday = isSameDay(day, now)
            return (
              <div key={day.toISOString()} className="relative flex-1 border-l">
                {/* Hour lines; click an empty slot to add a meeting there */}
                {Array.from({ length: 24 }, (_, h) => (
                  <button
                    key={h}
                    type="button"
                    aria-label={`New meeting at ${format(new Date(2000, 0, 1, h), 'h a')}, ${format(day, 'd MMM')}`}
                    className="absolute inset-x-0 border-t border-border/70 hover:bg-brand-50/60"
                    style={{ top: h * HOUR, height: HOUR }}
                    onClick={(e) => {
                      const half = e.nativeEvent.offsetY > HOUR / 2 ? 30 : 0
                      onCreateAt(addMinutes(startOfDay(day), h * 60 + half))
                    }}
                  />
                ))}

                {/* Travel before in-person meetings, behind the meetings themselves */}
                {dayEvents.map((event) => {
                  const t = travelFor(event)
                  if (!t) return null
                  const top = (t.leaveBy.getTime() - startOfDay(day).getTime()) / 60000
                  return (
                    <div
                      key={`travel-${event.id}`}
                      className="pointer-events-none absolute inset-x-1 flex items-start gap-1 overflow-hidden rounded-md border border-dashed border-brand-300 bg-[repeating-linear-gradient(135deg,var(--color-brand-50)_0_6px,transparent_6px_12px)] px-1.5 py-0.5 text-xs text-brand-900"
                      style={{ top: (top / 60) * HOUR + 1, height: Math.max(16, (t.minutes / 60) * HOUR - 2) }}
                    >
                      <Car className="size-3 shrink-0" />
                      <span className="truncate">{t.minutes} min travel</span>
                    </div>
                  )
                })}

                {placed.map(({ event, top, height, col, cols }) => {
                  const client = clientFor(event)
                  const status = statusOf(event, now)
                  const Icon = MODE_ICON[event.mode]
                  const short = height < 40
                  const needsLog = event.kind === 'client' && status === 'done' && !logs[event.id]
                  const logged = event.kind === 'client' && !!logs[event.id]
                  return (
                    <button
                      key={event.id}
                      type="button"
                      onClick={() => onOpen(event)}
                      className={cn(
                        'absolute z-[1] overflow-hidden rounded-md px-1.5 py-0.5 text-left text-xs shadow-xs transition-[filter] hover:brightness-95 focus-visible:outline-2 focus-visible:outline-ring',
                        KIND_STYLE[event.kind].block,
                        status === 'done' && !needsLog && 'opacity-60',
                        needsLog && 'opacity-80',
                        status === 'now' && 'ring-2 ring-positive-700 ring-offset-1',
                      )}
                      style={{
                        top: (top / 60) * HOUR + 1,
                        height: Math.max(18, (height / 60) * HOUR - 2),
                        left: `calc(${(col / cols) * 100}% + 2px)`,
                        width: `calc(${100 / cols}% - 4px)`,
                      }}
                    >
                      <span className={cn('flex items-center gap-1 font-medium', short && 'truncate')}>
                        <Icon className="size-3 shrink-0" />
                        <span className="truncate">{client ? client.name : event.title}</span>
                        {short && <span className="shrink-0 opacity-80">{format(parseISO(event.start), 'h:mm')}</span>}
                        {needsLog && (
                          <span className="ml-auto flex shrink-0 items-center rounded-full bg-background px-1 text-brand-900" title="Not logged yet">
                            <PenLine className="size-3" />
                          </span>
                        )}
                        {logged && <CircleCheck className="ml-auto size-3 shrink-0" aria-label="Logged" />}
                      </span>
                      {!short && (
                        <>
                          <span className="block truncate opacity-90">{client ? event.title : ''}</span>
                          <span className="block truncate opacity-80">
                            {format(parseISO(event.start), 'h:mm')} – {format(parseISO(event.end), 'h:mm a')}
                          </span>
                        </>
                      )}
                    </button>
                  )
                })}

                {/* Current time */}
                {isToday && (
                  <div className="pointer-events-none absolute inset-x-0 z-10" style={{ top: (nowMinutes / 60) * HOUR }}>
                    <div className="relative h-0.5 bg-destructive">
                      <span className="absolute -top-1 -left-1.5 size-3 rounded-full bg-destructive" />
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
