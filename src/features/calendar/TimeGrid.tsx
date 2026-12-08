import { useEffect, useRef } from 'react'
import { addMinutes, format, isSameDay, parseISO, startOfDay } from 'date-fns'
import { PhoneCall, Users, Video } from 'lucide-react'
import { clientFor, statusOf } from '@/api/calendar'
import { cn } from '@/lib/utils'
import type { CalendarEvent } from '@/types/calendar'
import { KIND_STYLE, layoutDay } from './calendarUtils'

const HOUR = 48 // px per hour
const MODE_ICON = { call: PhoneCall, video: Video, 'in-person': Users }

/** Google Calendar style time grid for one day (Day view) or seven (Week view). */
export function TimeGrid({
  days,
  events,
  now,
  onOpen,
  onCreateAt,
  onPickDay,
}: {
  days: Date[]
  events: CalendarEvent[]
  now: Date
  onOpen: (e: CalendarEvent) => void
  onCreateAt: (start: Date) => void
  onPickDay: (d: Date) => void
}) {
  const scroller = useRef<HTMLDivElement>(null)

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

                {placed.map(({ event, top, height, col, cols }) => {
                  const client = clientFor(event)
                  const status = statusOf(event, now)
                  const Icon = MODE_ICON[event.mode]
                  const short = height < 40
                  return (
                    <button
                      key={event.id}
                      type="button"
                      onClick={() => onOpen(event)}
                      className={cn(
                        'absolute overflow-hidden rounded-md px-1.5 py-0.5 text-left text-xs shadow-xs transition-[filter] hover:brightness-95 focus-visible:outline-2 focus-visible:outline-ring',
                        KIND_STYLE[event.kind].block,
                        status === 'done' && 'opacity-60',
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
