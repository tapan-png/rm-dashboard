import { useState } from 'react'
import { Link } from 'react-router-dom'
import { differenceInMinutes, format, parseISO } from 'date-fns'
import { AlertTriangle, ArrowRight, Car, ChevronDown, Footprints, MapPin, Phone, TrainFront, Users, Video } from 'lucide-react'
import { statusOf } from '@/api/calendar'
import { customerById } from '@/api/customerStore'
import { Button } from '@/components/ui/button'
import { callRequestsOf, incompleteFlowsOf, proposalsOf } from '@/api/customers'
import { prepPoints, type PrepPoint } from '@/features/calendar/prep'
import { OFFICE_LOCATION } from '@/mocks/calendar'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import { MODE_LABEL, type CalendarEvent, type MeetingMode } from '@/types/calendar'
import { EmptyState, ErrorState, HomeSection, RowsSkeleton } from './bits'
import { TRAVEL_MODE_LABEL, type Leg, type PlannedEvent, type ScheduleIssue } from './travelPlan'

const MODE_ICON: Record<MeetingMode, typeof Phone> = { call: Phone, video: Video, 'in-person': Users }
const TRAVEL_ICON = { cab: Car, metro: TrainFront, walk: Footprints }

const t = (iso: string) => format(parseISO(iso), 'h:mm a')

/** What to raise in the meeting: open threads in the app first, then the Calendar's prep points */
function meetingPoints(client: Client, e: CalendarEvent, now: Date): PrepPoint[] {
  const out: PrepPoint[] = []
  for (const r of callRequestsOf(client.id)) out.push({ tone: 'info', text: `They asked for a call in the app: “${r.topic}”.` })
  for (const f of incompleteFlowsOf(client.id)) out.push({ tone: 'warning', text: `Stuck on ${f.title.charAt(0).toLowerCase() + f.title.slice(1)} at “${f.steps[f.at]}”: ${f.blocker}. Help them finish.` })
  const p = proposalsOf(client.id)[0]
  if (p?.status === 'viewed') out.push({ tone: 'positive', text: `They opened your tailored portfolio ${p.ref}${p.viewedAt ? ` on ${format(parseISO(p.viewedAt), 'd MMM')}` : ''} but haven’t replied. Ask what they think.` })
  if (p?.status === 'sent') out.push({ tone: 'info', text: `Your tailored portfolio ${p.ref} is waiting in their app. Walk them through it.` })
  return [...out, ...prepPoints(client, e, [], now)].slice(0, 5)
}

export function MeetingsSection({ plan, error, onRetry, now, className }: { plan: PlannedEvent[] | null; error: boolean; onRetry: () => void; now: Date; className?: string }) {
  const left = plan?.filter((p) => statusOf(p.event, now) !== 'done') ?? []
  const clientMeetings = plan?.filter((p) => p.event.kind === 'client') ?? []
  const issues = plan?.reduce((n, p) => n + p.issues.filter((i) => i.kind !== 'tight').length, 0) ?? 0
  return (
    <HomeSection
      className={className}
      id="home-meetings"
      title="Today’s meetings"
      count={plan ? plan.length : null}
      description={
        plan
          ? `${clientMeetings.length} with clients · ${left.length} still to come${issues ? ` · ${issues} ${issues === 1 ? 'clash' : 'clashes'}` : ''} · day starts at the ${OFFICE_LOCATION}`
          : format(now, 'EEEE d MMMM')
      }
      action={
        <Button variant="link" size="sm" className="h-auto p-0" asChild>
          <Link to="/calendar?view=day">Calendar</Link>
        </Button>
      }
    >
      {error && !plan ? (
        <ErrorState what="today’s calendar" onRetry={onRetry} />
      ) : !plan ? (
        <RowsSkeleton rows={4} />
      ) : plan.length === 0 ? (
        <EmptyState>Nothing on your calendar today.</EmptyState>
      ) : (
        <ol className="relative">
          {plan.map((p, i) => (
            <MeetingRow key={p.event.id} p={p} now={now} last={i === plan.length - 1} />
          ))}
        </ol>
      )}
    </HomeSection>
  )
}

function MeetingRow({ p, now, last }: { p: PlannedEvent; now: Date; last: boolean }) {
  const { event: e, leg, issues } = p
  const status = statusOf(e, now)
  const client = e.clientId ? customerById(e.clientId) : undefined
  const Icon = MODE_ICON[e.mode]
  const mins = differenceInMinutes(parseISO(e.start), now)
  const [open, setOpen] = useState(false)
  const points = open && client ? meetingPoints(client, e, now) : []

  return (
    <li className="relative grid grid-cols-[4.5rem_1fr] gap-x-3">
      {/* Time column and the line joining the day */}
      <div className={cn('pt-0.5 text-right text-xs tabular-nums', status === 'done' ? 'text-muted-foreground' : 'text-foreground')}>
        <span className="block font-medium">{t(e.start)}</span>
        <span className="block text-muted-foreground">{t(e.end)}</span>
      </div>
      <div className={cn('relative min-w-0 border-l pb-4 pl-4', last && 'pb-0', status === 'now' ? 'border-brand-600' : 'border-border')}>
        <span
          className={cn(
            'absolute top-1.5 -left-[5px] size-2.5 rounded-full ring-2 ring-card',
            status === 'now' ? 'bg-brand-600' : status === 'done' ? 'bg-ink-300' : e.kind === 'client' ? 'bg-brand-800' : 'bg-ink-500',
          )}
          aria-hidden
        />
        {leg && <TravelLine leg={leg} done={status === 'done'} />}
        <div className={cn(status === 'done' && 'text-muted-foreground')}>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
            <span className="font-medium">{client ? client.name : e.title}</span>
            {status === 'now' && <span className="rounded bg-brand-800 px-1.5 py-px text-xs font-medium text-primary-foreground">Now</span>}
            {status === 'upcoming' && mins <= 120 && <span className="text-xs text-brand-800">in {mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60 ? `${mins % 60} min` : ''}`}</span>}
            {status === 'done' && <span className="text-xs">Done</span>}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
            {client && <span>{e.title}</span>}
            <span className="inline-flex items-center gap-1">
              <Icon className="size-3.5" aria-hidden />
              {MODE_LABEL[e.mode]}
            </span>
            {e.mode === 'in-person' && e.location && (
              <span className="inline-flex min-w-0 items-center gap-1">
                <MapPin className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate">{e.location}</span>
              </span>
            )}
            {e.kind === 'office' && e.attendees && <span>{e.attendees.length} people</span>}
          </p>
        </div>
        {issues.length > 0 && status !== 'done' && (
          <ul className="mt-1 space-y-0.5">
            {issues.map((iss, i) => (
              <IssueLine key={i} issue={iss} />
            ))}
          </ul>
        )}
        {client && status !== 'done' && (
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium">
            <Link to={`/customers/clients/${client.id}`} className="inline-flex items-center gap-1 text-brand-800 hover:underline">
              Prep in Client 360
              <ArrowRight className="size-3" />
            </Link>
            <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-1 text-brand-800 hover:underline">
              Talking points
              <ChevronDown className={cn('size-3 transition-transform', open && 'rotate-180')} />
            </button>
          </div>
        )}
        {points.length > 0 && (
          <ul className="mt-2 space-y-1 border-l-2 border-brand-200 pl-3 text-xs">
            {points.map((pt) => (
              <li key={pt.text} className={cn(pt.tone === 'warning' ? 'text-caution-1000' : pt.tone === 'positive' ? 'text-positive-900' : 'text-foreground')}>
                {pt.text}
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  )
}

function TravelLine({ leg, done }: { leg: Leg; done: boolean }) {
  const Icon = TRAVEL_ICON[leg.mode]
  return (
    <p className={cn('mb-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-md bg-brand-50 px-2 py-1 text-xs', done ? 'text-muted-foreground' : 'text-brand-900')}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span className="font-medium tabular-nums">Leave by {format(leg.leaveBy, 'h:mm a')}</span>
      <span>
        from {leg.from} · {TRAVEL_MODE_LABEL[leg.mode].toLowerCase()}, about {leg.minutes} min · {leg.estimated ? '~' : ''}
        {leg.km} km
      </span>
    </p>
  )
}

function IssueLine({ issue }: { issue: ScheduleIssue }) {
  const other = (e: CalendarEvent) => (e.clientId ? (customerById(e.clientId)?.name ?? e.title) : e.title)
  const text =
    issue.kind === 'overlap'
      ? `Overlaps ${other(issue.with)} (${t(issue.with.start)}–${t(issue.with.end)})`
      : issue.kind === 'cant-make-it'
        ? `You’d be about ${issue.lateBy} min late: ${other(issue.with)} ends at ${t(issue.with.end)}. Move one or join by video.`
        : `Tight: only ${issue.gap} min after ${other(issue.with)}`
  return (
    <li className={cn('flex items-start gap-1 text-xs', issue.kind === 'tight' ? 'text-caution-1000' : 'font-medium text-negative-800')}>
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      {text}
    </li>
  )
}
