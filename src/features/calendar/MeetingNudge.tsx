import { format, parseISO } from 'date-fns'
import { BellRing, PhoneCall } from 'lucide-react'
import { upcomingClientMeetings } from '@/api/calendar'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { MODE_LABEL, type CalendarEvent } from '@/types/calendar'
import { NUDGE_MINUTES } from './calendarUtils'

/** Banner above the calendar: the live client call, or the next one within the hour. */
export function MeetingNudge({ now, onPrepare }: { now: Date; onPrepare: (e: CalendarEvent) => void }) {
  const list = upcomingClientMeetings(now, NUDGE_MINUTES)
  const live = list.find((m) => m.minutes <= 0)
  const next = list.find((m) => m.minutes > 0)
  const items = [live, next].filter((x): x is NonNullable<typeof x> => !!x)
  if (items.length === 0) return null

  return (
    <div className="grid gap-2 md:grid-cols-2">
      {items.map(({ event, client, minutes }) => {
        const isLive = minutes <= 0
        return (
          <div
            key={event.id}
            className={cn(
              'flex items-center gap-3 rounded-lg border px-3 py-2.5',
              isLive ? 'border-positive-700/30 bg-success-muted' : 'border-brand-200 bg-brand-50',
            )}
          >
            <span
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-full',
                isLive ? 'bg-positive-700 text-primary-foreground' : 'bg-brand-700 text-primary-foreground',
              )}
            >
              {isLive ? <PhoneCall className="size-4" /> : <BellRing className="size-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {isLive ? `On a call with ${client.name} now` : `${client.name} in ${minutes} min`}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {event.title} · {MODE_LABEL[event.mode]} · {format(parseISO(event.start), 'h:mm a')}
              </p>
            </div>
            <Button size="sm" variant={isLive ? 'outline' : 'default'} onClick={() => onPrepare(event)}>
              {isLive ? 'Open brief' : 'Prepare'}
            </Button>
          </div>
        )
      })}
    </div>
  )
}
