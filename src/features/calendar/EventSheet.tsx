import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { format, formatDistanceToNowStrict, parseISO } from 'date-fns'
import { ArrowUpRight, CalendarClock, Car, CircleCheck, Info, MapPin, PhoneCall, Trash2, TriangleAlert, Users, Video } from 'lucide-react'
import { toast } from 'sonner'
import { clientFor, deleteEvent, statusOf } from '@/api/calendar'
import { useMeetingLogs } from '@/api/meetingLogs'
import { getSuggestions, type Suggestion } from '@/api/suggestions'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { formatCompactINR, formatMobile, initials } from '@/lib/format'
import { cn } from '@/lib/utils'
import { CALENDAR_LABEL, MODE_LABEL, type CalendarEvent } from '@/types/calendar'
import { RISK_PROFILE_LABEL, type Client } from '@/types/client'
import { KIND_STYLE } from './calendarUtils'
import { MeetingLogSection } from './MeetingLog'
import { prepLinks, prepPoints, readPrepNote, savePrepNote } from './prep'
import { travelClashes, travelFor } from './travel'

const MODE_ICON = { call: PhoneCall, video: Video, 'in-person': Users }
const POINT_ICON = { info: Info, warning: TriangleAlert, positive: CircleCheck }
const POINT_TONE = { info: 'text-brand-700', warning: 'text-warning', positive: 'text-success' }

/** Details for any event; client meetings also get a prep brief. */
export function EventSheet({
  event,
  now,
  dayEvents,
  onClose,
  onDeleted,
  onBookFollowUp,
}: {
  event: CalendarEvent | null
  now: Date
  /** The rest of the calendar, to spot meetings that clash with travel */
  dayEvents: CalendarEvent[]
  onClose: () => void
  onDeleted: () => void
  onBookFollowUp: (client: Client, title: string, start: Date) => void
}) {
  return (
    <Sheet open={!!event} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-md" onFocusOutside={(e) => e.preventDefault()}>
        {event && (
          <EventBody key={event.id} event={event} now={now} dayEvents={dayEvents} onDeleted={onDeleted} onBookFollowUp={onBookFollowUp} />
        )}
      </SheetContent>
    </Sheet>
  )
}

function EventBody({
  event,
  now,
  dayEvents,
  onDeleted,
  onBookFollowUp,
}: {
  event: CalendarEvent
  now: Date
  dayEvents: CalendarEvent[]
  onDeleted: () => void
  onBookFollowUp: (client: Client, title: string, start: Date) => void
}) {
  const client = clientFor(event)
  const status = statusOf(event, now)
  // Re-render when a log is saved, so "last spoke" in the brief updates
  useMeetingLogs()
  const travel = travelFor(event)
  const clashes = travel ? travelClashes(event, travel, dayEvents) : []
  const Icon = MODE_ICON[event.mode]
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null)
  const [note, setNote] = useState(() => readPrepNote(event.id))

  useEffect(() => {
    if (!client) return
    let live = true
    getSuggestions(client.id).then((s) => live && setSuggestions(s))
    return () => {
      live = false
    }
  }, [client])

  const start = parseISO(event.start)
  const when =
    status === 'now'
      ? 'Happening now'
      : status === 'upcoming'
        ? `Starts in ${formatDistanceToNowStrict(start)}`
        : `Ended ${formatDistanceToNowStrict(parseISO(event.end))} ago`

  return (
    <div className="flex flex-col gap-5 px-4 pb-6">
      <SheetHeader className="px-0">
        <div className="flex items-center gap-2">
          <span className={cn('size-3 rounded-sm', KIND_STYLE[event.kind].dot)} />
          <span className="text-xs text-muted-foreground">{CALENDAR_LABEL[event.kind]}</span>
          <Badge
            variant="secondary"
            className={cn('mr-8 ml-auto text-xs', status === 'now' && 'bg-success-muted text-positive-900', status === 'upcoming' && 'bg-brand-100 text-brand-900')}
          >
            {when}
          </Badge>
        </div>
        <SheetTitle className="text-lg">{client ? `${client.name}: ${event.title}` : event.title}</SheetTitle>
        <SheetDescription className="flex flex-col gap-1">
          <span className="flex items-center gap-2">
            <CalendarClock className="size-4" />
            {format(start, 'EEEE, d MMMM')} · {format(start, 'h:mm')} – {format(parseISO(event.end), 'h:mm a')}
          </span>
          <span className="flex items-center gap-2">
            <Icon className="size-4" />
            {MODE_LABEL[event.mode]}
          </span>
          {event.location && (
            <span className="flex items-center gap-2">
              <MapPin className="size-4" />
              {event.location}
            </span>
          )}
        </SheetDescription>
      </SheetHeader>

      {travel && status === 'upcoming' && (
        <div className={cn('flex gap-2 rounded-lg border p-3 text-sm', clashes.length ? 'border-caution-600/40 bg-caution-100' : 'bg-brand-50')}>
          <Car className="mt-0.5 size-4 shrink-0 text-brand-700" />
          <div className="space-y-1">
            <p>
              <b className="font-medium">Leave by {format(travel.leaveBy, 'h:mm a')}.</b> About {travel.minutes} min from the Lower Parel office to{' '}
              {travel.area}
              {travel.estimated ? ' (a rough guess; the area isn’t one we know)' : ''}.
            </p>
            {clashes.map((c) => (
              <p key={c.id} className="flex items-center gap-1.5 text-caution-1000">
                <TriangleAlert className="size-3.5 shrink-0" />
                Clashes with {clientFor(c)?.name ?? c.title} at {format(parseISO(c.start), 'h:mm a')}
              </p>
            ))}
          </div>
        </div>
      )}

      {client && status !== 'upcoming' && <MeetingLogSection event={event} client={client} onBookFollowUp={onBookFollowUp} />}

      {client && (
        <>
          <div className="flex items-center gap-3 rounded-lg border bg-brand-50 p-3">
            <Avatar className="size-10">
              <AvatarFallback className="bg-brand-100 text-sm text-brand-900">{initials(client.name)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-medium">
                {client.name}
                {client.stage === 'lead' && (
                  <Badge variant="outline" className="text-xs">
                    Lead
                  </Badge>
                )}
              </p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {formatMobile(client.mobile)} · {client.city}
              </p>
              <p className="text-xs text-muted-foreground">
                {client.segment} · {RISK_PROFILE_LABEL[client.riskProfile]} risk profile
                {client.aum ? ` · ${formatCompactINR(client.aum)} with Billions` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {event.mode === 'call' && (
              <Button asChild size="sm">
                <a href={`tel:+91${client.mobile}`}>
                  <PhoneCall />
                  Call {client.name.split(' ')[0]}
                </a>
              </Button>
            )}
            {event.mode === 'video' && (
              <Button size="sm" onClick={() => toast('Video calls open in Google Meet once Calendar is connected.')}>
                <Video />
                Join video call
              </Button>
            )}
            <Button asChild size="sm" variant="outline">
              <Link to="/customers/clients">
                Open client
                <ArrowUpRight />
              </Link>
            </Button>
          </div>

          <section className="space-y-2">
            <h3 className="text-sm font-medium">{status === 'done' ? 'Your brief for this meeting' : 'Prepare for this meeting'}</h3>
            {suggestions === null ? (
              <Skeleton className="h-24" />
            ) : (
              <ul className="space-y-2">
                {prepPoints(client, event, suggestions, now).map((p) => {
                  const PIcon = POINT_ICON[p.tone]
                  return (
                    <li key={p.text} className="flex gap-2 text-sm">
                      <PIcon className={cn('mt-0.5 size-4 shrink-0', POINT_TONE[p.tone])} />
                      <span>{p.text}</span>
                    </li>
                  )
                })}
              </ul>
            )}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {prepLinks(event).map((l) => (
                <Button key={l.to} asChild size="sm" variant="secondary">
                  <Link to={l.to}>
                    {l.label}
                    <ArrowUpRight />
                  </Link>
                </Button>
              ))}
            </div>
          </section>

          <section className="space-y-1.5">
            <Label htmlFor="prep-note">Your notes for this meeting</Label>
            <Textarea
              id="prep-note"
              rows={4}
              placeholder="What you want to cover, questions to ask…"
              value={note}
              onChange={(e) => {
                setNote(e.target.value)
                savePrepNote(event.id, e.target.value)
              }}
            />
            <p className="text-xs text-muted-foreground">Saved as you type. Only you can see these.</p>
          </section>
        </>
      )}

      {!client && event.attendees && (
        <section className="space-y-1.5">
          <h3 className="text-sm font-medium">{event.attendees.length} people</h3>
          <ul className="space-y-1 text-sm">
            {event.attendees.map((a) => (
              <li key={a} className="flex items-center gap-2">
                <Avatar className="size-6">
                  <AvatarFallback className="text-xs">{initials(a)}</AvatarFallback>
                </Avatar>
                {a}
              </li>
            ))}
          </ul>
        </section>
      )}
      {!client && event.agenda && (
        <section className="space-y-1">
          <h3 className="text-sm font-medium">Agenda</h3>
          <p className="text-sm text-muted-foreground">{event.agenda}</p>
        </section>
      )}

      {event.custom && (
        <Button
          variant="outline"
          className="self-start text-destructive"
          onClick={async () => {
            await deleteEvent(event.id)
            toast.success('Meeting deleted.')
            onDeleted()
          }}
        >
          <Trash2 />
          Delete meeting
        </Button>
      )}
    </div>
  )
}
