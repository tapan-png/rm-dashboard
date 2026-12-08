import { format, isSameDay, parseISO } from 'date-fns'
import { Car, PhoneOutgoing } from 'lucide-react'
import { clientFor } from '@/api/calendar'
import { useMeetingLogs } from '@/api/meetingLogs'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import type { CalendarEvent } from '@/types/calendar'
import { NO_CONTACT_DAYS, overdueClients } from './outreach'
import { travelFor, type Travel } from './travel'

const SHOWN = 5

/** Clients with no contact for too long, each with a suggested free slot to call them. */
export function ReachOutList({ now, onSchedule }: { now: Date; onSchedule: (client: Client, title: string, start: Date) => void }) {
  const logs = useMeetingLogs()
  const list = overdueClients(now, logs)

  return (
    <section>
      <div className="mb-1.5 flex items-baseline justify-between px-1">
        <p className="text-sm font-medium">Reach out</p>
        {list.length > 0 && <span className="text-xs text-muted-foreground tabular-nums">{list.length}</span>}
      </div>
      {list.length === 0 ? (
        <p className="px-1 text-xs text-muted-foreground">You’ve been in touch with every client recently.</p>
      ) : (
        <ul className="space-y-1">
          {list.slice(0, SHOWN).map(({ client, days, booked, slot }) => (
            <li key={client.id} className="rounded-md px-1 py-1.5 hover:bg-muted/60">
              <p className="truncate text-sm">{client.name}</p>
              <p className="text-xs text-muted-foreground">
                No contact in {days} days{client.segment === 'UHNI' ? ' · UHNI' : ''}
              </p>
              {booked ? (
                <p className="mt-0.5 text-xs text-success">Booked {format(parseISO(booked.start), 'EEE d MMM, h:mm a')}</p>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-1 h-7 w-full justify-start text-xs"
                  onClick={() => onSchedule(client, 'Check-in call', slot)}
                >
                  <PhoneOutgoing />
                  Schedule {isSameDay(slot, now) ? 'today' : format(slot, 'EEE')}, {format(slot, 'h:mm a')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {list.length > SHOWN && <p className="mt-1 px-1 text-xs text-muted-foreground">And {list.length - SHOWN} more.</p>}
      <p className="mt-2 px-1 text-xs text-muted-foreground">
        Flags clients after {NO_CONTACT_DAYS.UHNI} days (UHNI), {NO_CONTACT_DAYS.HNI} (HNI) or {NO_CONTACT_DAYS.Emerging} (Emerging).
      </p>
    </section>
  )
}

/** In-person meetings out of the office on the chosen day, grouped by area, with when to leave. */
export function DayPlan({ day, events, onOpen }: { day: Date; events: CalendarEvent[]; onOpen: (e: CalendarEvent) => void }) {
  const trips = events
    .filter((e) => isSameDay(parseISO(e.start), day))
    .map((e) => ({ event: e, travel: travelFor(e) }))
    .filter((x): x is { event: CalendarEvent; travel: Travel } => !!x.travel)
    .sort((a, b) => a.event.start.localeCompare(b.event.start))

  const areas = new Map<string, typeof trips>()
  trips.forEach((t) => areas.set(t.travel.area, [...(areas.get(t.travel.area) ?? []), t]))

  return (
    <section>
      <p className="mb-1.5 px-1 text-sm font-medium">Day plan · {format(day, 'EEE d MMM')}</p>
      {trips.length === 0 ? (
        <p className="px-1 text-xs text-muted-foreground">No in-person meetings out of the office.</p>
      ) : (
        <ul className="space-y-2">
          {[...areas.entries()].map(([area, list]) => (
            <li key={area} className="rounded-md border px-2 py-1.5">
              <p className="flex items-center gap-1.5 text-xs font-medium text-brand-900">
                <Car className="size-3.5" />
                {area} · {list[0].travel.minutes} min away
              </p>
              <ul className="mt-1 space-y-1">
                {list.map(({ event, travel }) => (
                  <li key={event.id}>
                    <button type="button" onClick={() => onOpen(event)} className="w-full rounded text-left text-xs hover:bg-muted">
                      <span className="block truncate text-sm">{clientFor(event)?.name ?? event.title}</span>
                      <span className={cn('text-muted-foreground tabular-nums')}>
                        Leave {format(travel.leaveBy, 'h:mm a')} · meet {format(parseISO(event.start), 'h:mm a')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {list.length > 1 && <p className="mt-1 text-xs text-muted-foreground">Same area: plan these back to back to save a trip.</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
