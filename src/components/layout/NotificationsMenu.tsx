import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { Bell, PhoneCall } from 'lucide-react'
import { upcomingClientMeetings } from '@/api/calendar'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useNow } from '@/hooks/useNow'
import { cn } from '@/lib/utils'
import { MODE_LABEL } from '@/types/calendar'

/** Bell in the top bar: client meetings live now or in the next two hours, with a link to prepare. */
export function NotificationsMenu() {
  const now = useNow()
  const meetings = upcomingClientMeetings(now, 120)
  const soon = meetings.filter((m) => m.minutes <= 60).length

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Notifications${soon ? `: ${soon} meetings soon` : ''}`} className="relative">
          <Bell />
          {soon > 0 && (
            <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-destructive text-[0.625rem] font-semibold text-primary-foreground">
              {soon}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <p className="border-b px-4 py-2.5 text-sm font-medium">Coming up</p>
        {meetings.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">No client meetings in the next two hours.</p>
        ) : (
          <ul className="max-h-80 overflow-y-auto py-1">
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
        <Link to="/calendar" className="block border-t px-4 py-2.5 text-center text-sm text-brand-800 hover:bg-muted">
          Open calendar
        </Link>
      </PopoverContent>
    </Popover>
  )
}
