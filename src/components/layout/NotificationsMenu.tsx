import { Link } from 'react-router-dom'
import { addDays, format, parseISO, startOfDay } from 'date-fns'
import { Bell, PenLine, PhoneCall } from 'lucide-react'
import { endedClientMeetingsToday, upcomingClientMeetings } from '@/api/calendar'
import { useMeetingLogs } from '@/api/meetingLogs'
import { remindersBetween } from '@/api/reminders'
import { REMINDER_ICON, REMINDER_STYLE } from '@/features/calendar/calendarUtils'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useNow } from '@/hooks/useNow'
import { cn } from '@/lib/utils'
import { MODE_LABEL } from '@/types/calendar'

/**
 * Bell in the top bar: client meetings live now or in the next two hours,
 * today's meetings still to log, and today's client dates.
 */
export function NotificationsMenu() {
  const now = useNow()
  const logs = useMeetingLogs()
  const meetings = upcomingClientMeetings(now, 120)
  const toLog = endedClientMeetingsToday(now).filter((m) => !logs[m.event.id])
  const dates = remindersBetween(startOfDay(now), addDays(startOfDay(now), 1)).filter((r) => r.group === 'client-dates')
  const soon = meetings.filter((m) => m.minutes <= 60).length + toLog.length

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Notifications${soon ? `: ${soon} need attention` : ''}`} className="relative">
          <Bell />
          {soon > 0 && (
            <span className="absolute -top-1 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[0.625rem] font-semibold text-primary-foreground ring-2 ring-background">
              {soon}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="max-h-[min(32rem,calc(100svh-6rem))] overflow-y-auto">
          <p className="border-b px-4 py-2.5 text-sm font-medium">Coming up</p>
          {meetings.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">No client meetings in the next two hours.</p>
          ) : (
            <ul className="py-1">
              {meetings.map(({ event, client, minutes }) => {
                const live = minutes <= 0
                return (
                  <li key={event.id} className="flex items-start gap-3 px-4 py-2.5">
                    <span
                      className={cn(
                        'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full',
                        live ? 'bg-success-muted text-success' : 'bg-brand-100 text-brand-800',
                      )}
                    >
                      <PhoneCall className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{client.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {live ? 'Now' : `In ${minutes} min, ${format(parseISO(event.start), 'h:mm a')}`} · {event.title} · {MODE_LABEL[event.mode]}
                      </p>
                    </div>
                    <Button asChild size="sm" variant={live ? 'outline' : 'default'}>
                      <Link to={`/calendar?view=day&event=${encodeURIComponent(event.id)}`}>{live ? 'Brief' : 'Prepare'}</Link>
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
          {toLog.length > 0 && (
            <>
              <p className="border-y px-4 py-2.5 text-sm font-medium">To log</p>
              <ul className="py-1">
                {toLog.map(({ event, client }) => (
                  <li key={event.id} className="flex items-center gap-3 px-4 py-2">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-caution-100 text-caution-1000">
                      <PenLine className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{client.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {event.title} · ended {format(parseISO(event.end), 'h:mm a')}
                      </p>
                    </div>
                    <Button asChild size="sm" variant="outline">
                      <Link to={`/calendar?view=day&event=${encodeURIComponent(event.id)}`}>Log</Link>
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {dates.length > 0 && (
            <>
              <p className="border-y px-4 py-2.5 text-sm font-medium">Today</p>
              <ul className="py-1">
                {dates.map((r) => {
                  const Icon = REMINDER_ICON[r.kind]
                  return (
                    <li key={r.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full', REMINDER_STYLE[r.group])}>
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{r.title}</span>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </div>
        <Link to="/calendar" className="block border-t px-4 py-2.5 text-center text-sm text-brand-800 hover:bg-muted">
          Open calendar
        </Link>
      </PopoverContent>
    </Popover>
  )
}
