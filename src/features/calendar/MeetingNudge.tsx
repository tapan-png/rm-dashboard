import { differenceInMinutes, format, parseISO } from 'date-fns'
import { BellRing, Car, PenLine, PhoneCall } from 'lucide-react'
import { endedClientMeetingsToday, upcomingClientMeetings } from '@/api/calendar'
import { useMeetingLogs } from '@/api/meetingLogs'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { MODE_LABEL, type CalendarEvent } from '@/types/calendar'
import { NUDGE_MINUTES } from './calendarUtils'
import { travelFor } from './travel'

/**
 * Banners above the calendar: the live client call, the next one (or when to
 * leave for it), and the latest meeting today that hasn't been logged.
 */
export function MeetingNudge({ now, onOpen }: { now: Date; onOpen: (e: CalendarEvent) => void }) {
  const logs = useMeetingLogs()
  // Look further ahead for in-person meetings, so there's time to leave
  const list = upcomingClientMeetings(now, NUDGE_MINUTES + 90)
  const live = list.find((m) => m.minutes <= 0)
  const next = list.find((m) => {
    if (m.minutes <= 0) return false
    const t = travelFor(m.event)
    return t ? differenceInMinutes(t.leaveBy, now) <= NUDGE_MINUTES : m.minutes <= NUDGE_MINUTES
  })
  const unlogged = endedClientMeetingsToday(now).find((m) => !logs[m.event.id])

  const items: { key: string; tone: 'live' | 'next' | 'log'; icon: typeof PhoneCall; title: string; sub: string; action: string; event: CalendarEvent }[] = []
  if (live) {
    items.push({
      key: 'live',
      tone: 'live',
      icon: PhoneCall,
      title: `On a call with ${live.client.name} now`,
      sub: `${live.event.title} · ${MODE_LABEL[live.event.mode]} · ${format(parseISO(live.event.start), 'h:mm a')}`,
      action: 'Open brief',
      event: live.event,
    })
  }
  if (next) {
    const t = travelFor(next.event)
    const leaveIn = t ? differenceInMinutes(t.leaveBy, now) : 0
    items.push({
      key: 'next',
      tone: 'next',
      icon: t ? Car : BellRing,
      title: t
        ? leaveIn <= 0
          ? `Leave now for ${next.client.name}`
          : `Leave in ${leaveIn} min for ${next.client.name}`
        : `${next.client.name} in ${next.minutes} min`,
      sub: t
        ? `${t.minutes} min to ${t.area} · meeting at ${format(parseISO(next.event.start), 'h:mm a')}`
        : `${next.event.title} · ${MODE_LABEL[next.event.mode]} · ${format(parseISO(next.event.start), 'h:mm a')}`,
      action: 'Prepare',
      event: next.event,
    })
  }
  if (unlogged) {
    items.push({
      key: 'log',
      tone: 'log',
      icon: PenLine,
      title: `Log your meeting with ${unlogged.client.name}`,
      sub: `${unlogged.event.title} · ended ${format(parseISO(unlogged.event.end), 'h:mm a')}`,
      action: 'Log now',
      event: unlogged.event,
    })
  }
  if (items.length === 0) return null

  return (
    <div className={cn('grid gap-2 md:grid-cols-2', items.length === 3 && 'xl:grid-cols-3')}>
      {items.map((it) => {
        const Icon = it.icon
        return (
          <div
            key={it.key}
            className={cn(
              'flex items-center gap-3 rounded-lg border px-3 py-2.5',
              it.tone === 'live' && 'border-positive-700/30 bg-success-muted',
              it.tone === 'next' && 'border-brand-200 bg-brand-50',
              it.tone === 'log' && 'border-caution-600/30 bg-caution-100',
            )}
          >
            <span
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-full text-primary-foreground',
                it.tone === 'live' && 'bg-positive-700',
                it.tone === 'next' && 'bg-brand-700',
                it.tone === 'log' && 'bg-caution-800',
              )}
            >
              <Icon className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{it.title}</p>
              <p className="truncate text-xs text-muted-foreground">{it.sub}</p>
            </div>
            <Button size="sm" variant={it.tone === 'next' ? 'default' : 'outline'} className="shrink-0" onClick={() => onOpen(it.event)}>
              {it.action}
            </Button>
          </div>
        )
      })}
    </div>
  )
}
