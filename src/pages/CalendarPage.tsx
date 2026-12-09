import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { customerById } from '@/api/customerStore'
import { addDays, addHours, eachDayOfInterval, format, isValid, max, parseISO, setHours, setMinutes, startOfDay, startOfHour } from 'date-fns'
import { ChevronLeft, ChevronRight, Keyboard, Plus } from 'lucide-react'
import { getEvents } from '@/api/calendar'
import { getReminders } from '@/api/reminders'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CreateEventDialog, type EventDraft } from '@/features/calendar/CreateEventDialog'
import { EventSheet } from '@/features/calendar/EventSheet'
import { MeetingNudge } from '@/features/calendar/MeetingNudge'
import { MiniMonth } from '@/features/calendar/MiniMonth'
import { MonthGrid, ScheduleList } from '@/features/calendar/MonthAndSchedule'
import { ReminderSheet } from '@/features/calendar/ReminderSheet'
import { DayPlan, ReachOutList } from '@/features/calendar/SidePanels'
import { TimeGrid } from '@/features/calendar/TimeGrid'
import { KIND_STYLE, rangeFor, REMINDER_DOT, step, titleFor, toDateParam, VIEWS, type CalendarView } from '@/features/calendar/calendarUtils'
import { useNow } from '@/hooks/useNow'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import { LAYER_LABEL, type CalendarEvent, type CalendarLayer, type CalendarReminder } from '@/types/calendar'

const LAYERS: CalendarLayer[] = ['client', 'office', 'client-dates', 'market']
const LAYER_DOT: Record<CalendarLayer, string> = {
  client: KIND_STYLE.client.dot,
  office: KIND_STYLE.office.dot,
  ...REMINDER_DOT,
}

/**
 * Google Calendar style: Day / Week / Month / Schedule, a mini month, calendar
 * toggles, and keyboard shortcuts (d w m a, t for today, j / k to move).
 * View, date and the open event live in the URL.
 */
export function CalendarPage() {
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const view = (VIEWS.find((v) => v.id === params.get('view'))?.id ?? 'week') as CalendarView
  const dateParam = params.get('date')
  const parsed = dateParam ? parseISO(dateParam) : null
  const cursor = parsed && isValid(parsed) ? parsed : startOfDay(now)
  const openId = params.get('event')

  const [loaded, setLoaded] = useState<{ key: string; events: CalendarEvent[] } | null>(null)
  const [reminders, setReminders] = useState<CalendarReminder[]>([])
  const [openReminder, setOpenReminder] = useState<CalendarReminder | null>(null)
  const [error, setError] = useState(false)
  const [reload, setReload] = useState(0)
  const [shown, setShown] = useState<Record<CalendarLayer, boolean>>({ client: true, office: true, 'client-dates': true, market: true })
  // Linked from a client's 360 view: open New meeting with the client filled in
  const [draft, setDraft] = useState<EventDraft | null>(() => {
    const client = params.get('with') ? customerById(params.get('with')!) : undefined
    const at = params.get('at') ? parseISO(params.get('at')!) : null
    return client ? { client, title: params.get('title') ?? 'Catch-up call', start: at && isValid(at) ? at : startOfHour(addHours(new Date(), 2)) } : null
  })
  useEffect(() => {
    if (!params.get('with')) return
    const next = new URLSearchParams(params)
    next.delete('with')
    next.delete('title')
    next.delete('at')
    setParams(next, { replace: true })
  }, [params, setParams])
  const [opened, setOpened] = useState<CalendarEvent | null>(null)

  const { from, to } = rangeFor(view, cursor)
  const fromKey = from.toISOString()
  const toKey = to.toISOString()

  useEffect(() => {
    let live = true
    Promise.all([getEvents(new Date(fromKey), new Date(toKey)), getReminders(new Date(fromKey), new Date(toKey))])
      .then(([e, r]) => {
        if (live) {
          setLoaded({ key: fromKey + toKey, events: e })
          setReminders(r)
          setError(false)
        }
      })
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [fromKey, toKey, reload])

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v === null ? next.delete(k) : next.set(k, v)))
    setParams(next, { replace: true })
  }

  const go = (d: Date, v: CalendarView = view) => update({ date: toDateParam(d), view: v })
  // Show the loading state while a new range loads, rather than the last range's events
  const events = loaded && loaded.key === fromKey + toKey ? loaded.events : null

  const openEvent = (e: CalendarEvent) => {
    setOpened(e)
    update({ event: e.id })
  }
  const closeEvent = () => {
    setOpened(null)
    update({ event: null })
  }
  const createAt = (start: Date) => setDraft({ start })
  /** From a log, a reminder or Reach out: New meeting with the client filled in */
  const scheduleWith = (client: Client, title: string, start?: Date) => {
    setOpened(null)
    setOpenReminder(null)
    update({ event: null })
    setDraft({ client, title, start: start ?? max([startOfHour(addHours(new Date(), 1)), setHours(startOfDay(cursor), 11)]) })
  }

  // An event linked from elsewhere (the bell's "Prepare") opens once the events load
  const linked = !opened && openId && events ? (events.find((e) => e.id === openId) ?? null) : null
  const sheetEvent = opened ?? linked

  // Keyboard shortcuts, as in Google Calendar. The listener is added once and
  // always calls the latest handler, so it sees the current view and date.
  const onKey = useRef<(e: KeyboardEvent) => void>(() => {})
  useEffect(() => {
    onKey.current = (e: KeyboardEvent) => {
      const t = e.target instanceof Element ? e.target : null
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest('input, textarea, select, [role=dialog], [contenteditable=true]')) return
      const k = e.key.toLowerCase()
      const v = VIEWS.find((x) => x.key.toLowerCase() === k)
      if (v) go(cursor, v.id)
      else if (k === 't') go(startOfDay(new Date()))
      else if (k === 'j' || k === 'n') go(step(view, cursor, 1))
      else if (k === 'k' || k === 'p') go(step(view, cursor, -1))
      else if (k === 'c') createAt(setMinutes(setHours(startOfDay(cursor), 10), 0))
      else return
      e.preventDefault()
    }
  })
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey.current(e)
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const visible = useMemo(() => (events ?? []).filter((e) => shown[e.kind]), [events, shown])
  const visibleReminders = useMemo(() => reminders.filter((r) => shown[r.group]), [reminders, shown])
  const busyDays = useMemo(
    () => new Set((events ?? []).filter((e) => e.kind === 'client').map((e) => format(parseISO(e.start), 'yyyy-MM-dd'))),
    [events],
  )
  const counts = useMemo(() => {
    const c: Record<CalendarLayer, number> = { client: 0, office: 0, 'client-dates': 0, market: 0 }
    ;(events ?? []).forEach((e) => c[e.kind]++)
    reminders.forEach((r) => c[r.group]++)
    return c
  }, [events, reminders])

  const days = view === 'day' ? [startOfDay(cursor)] : eachDayOfInterval({ start: from, end: addDays(to, -1) })

  return (
    <div className="flex h-[calc(100svh-7rem)] min-h-[36rem] flex-col gap-3 lg:h-[calc(100svh-8rem)]">
      <MeetingNudge now={now} onOpen={openEvent} />

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => go(startOfDay(new Date()))}>
          Today
        </Button>
        <div className="flex">
          <Button variant="ghost" size="icon" aria-label="Previous" onClick={() => go(step(view, cursor, -1))}>
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Next" onClick={() => go(step(view, cursor, 1))}>
            <ChevronRight />
          </Button>
        </div>
        <h1 className="text-xl font-medium">{titleFor(view, cursor)}</h1>
        <div className="ml-auto flex items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="hidden items-center gap-1 text-xs text-muted-foreground md:flex">
                <Keyboard className="size-4" /> Shortcuts
              </span>
            </TooltipTrigger>
            <TooltipContent>D, W, M, A to switch view · T for today · J / K to move · C to create</TooltipContent>
          </Tooltip>
          <Select value={view} onValueChange={(v) => go(cursor, v as CalendarView)}>
            <SelectTrigger className="w-32" aria-label="View">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {VIEWS.map((v) => (
                <SelectItem key={v.id} value={v.id}>
                  <span className="flex w-full justify-between gap-6">
                    {v.label}
                    <span className="text-muted-foreground">{v.key}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 gap-4">
        {/* Left panel */}
        <aside className="hidden w-60 shrink-0 flex-col gap-7 overflow-y-auto pr-1 pb-4 xl:flex">
          <Button className="h-11 w-fit rounded-2xl px-5 shadow-sm" onClick={() => createAt(setMinutes(setHours(startOfDay(cursor), 10), 0))}>
            <Plus />
            Create
          </Button>
          <MiniMonth selected={cursor} today={now} onPick={(d) => go(d)} busyDays={busyDays} />
          <div>
            <p className="mb-1.5 px-1 text-sm font-medium">My calendars</p>
            {LAYERS.map((k) => (
              <label key={k} className="flex cursor-pointer items-center gap-2.5 rounded-md px-1 py-1.5 text-sm hover:bg-muted">
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={shown[k]}
                  onChange={(e) => setShown((s) => ({ ...s, [k]: e.target.checked }))}
                />
                <span
                  aria-hidden
                  className={cn(
                    'flex size-4 items-center justify-center rounded-[3px] border-2 text-xs text-primary-foreground',
                    shown[k] ? cn(LAYER_DOT[k], 'border-transparent') : 'border-ink-300',
                  )}
                >
                  {shown[k] ? '✓' : ''}
                </span>
                <span className="flex-1">{LAYER_LABEL[k]}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{counts[k]}</span>
              </label>
            ))}
            <p className="mt-2 px-1 text-xs text-muted-foreground">Client meetings are highlighted in teal.</p>
          </div>
          <DayPlan day={cursor} events={events ?? []} onOpen={openEvent} />
          <ReachOutList now={now} onSchedule={scheduleWith} />
        </aside>

        {/* Main view */}
        <div className="min-w-0 flex-1 overflow-hidden rounded-lg border bg-card">
          {error ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-sm text-muted-foreground">
              Couldn’t load your calendar.
              <Button variant="outline" onClick={() => setReload((n) => n + 1)}>
                Try again
              </Button>
            </div>
          ) : !events ? (
            <div className="space-y-2 p-4" aria-busy="true">
              <Skeleton className="h-10" />
              <Skeleton className="h-[28rem]" />
            </div>
          ) : view === 'month' ? (
            <MonthGrid
              from={from}
              to={to}
              cursor={cursor}
              events={visible}
              reminders={visibleReminders}
              now={now}
              onOpen={openEvent}
              onOpenReminder={setOpenReminder}
              onPickDay={(d) => go(d, 'day')}
            />
          ) : view === 'schedule' ? (
            <ScheduleList
              from={from}
              to={to}
              events={visible}
              reminders={visibleReminders}
              now={now}
              onOpen={openEvent}
              onOpenReminder={setOpenReminder}
              onPickDay={(d) => go(d, 'day')}
            />
          ) : (
            <TimeGrid
              days={days}
              events={visible}
              reminders={visibleReminders}
              now={now}
              onOpen={openEvent}
              onOpenReminder={setOpenReminder}
              onCreateAt={createAt}
              onPickDay={(d) => go(d, 'day')}
            />
          )}
        </div>
      </div>

      <EventSheet
        event={sheetEvent}
        now={now}
        dayEvents={events ?? []}
        onClose={closeEvent}
        onBookFollowUp={scheduleWith}
        onDeleted={() => {
          closeEvent()
          setReload((n) => n + 1)
        }}
      />
      <ReminderSheet reminder={openReminder} onClose={() => setOpenReminder(null)} onSchedule={(c, t) => scheduleWith(c, t)} />
      <CreateEventDialog
        draft={draft}
        onClose={() => setDraft(null)}
        onCreated={(e) => {
          setDraft(null)
          setReload((n) => n + 1)
          go(parseISO(e.start))
        }}
      />
    </div>
  )
}
