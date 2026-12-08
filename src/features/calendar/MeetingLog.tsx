import { useState, type FormEvent } from 'react'
import { addDays, addWeeks, format, parseISO } from 'date-fns'
import { CalendarPlus, CircleCheck, ListTodo, Loader2, Pencil, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { saveMeetingLog, useMeetingLogs } from '@/api/meetingLogs'
import { tasksByIds } from '@/api/tasks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import { OUTCOME_LABEL, type CalendarEvent, type MeetingLog, type MeetingOutcome } from '@/types/calendar'

const OUTCOMES: MeetingOutcome[] = ['positive', 'follow-up', 'no-decision', 'not-interested', 'no-show']
const OUTCOME_TONE: Record<MeetingOutcome, string> = {
  positive: 'bg-success-muted text-positive-900',
  'follow-up': 'bg-brand-100 text-brand-900',
  'no-decision': 'bg-muted text-foreground',
  'not-interested': 'bg-caution-100 text-caution-1000',
  'no-show': 'bg-caution-100 text-caution-1000',
}
const TOGGLE_ON = 'h-auto py-1.5 text-xs data-[state=on]:border-primary data-[state=on]:bg-brand-50 data-[state=on]:text-brand-800'

const DUE = [
  { id: '1', label: 'Tomorrow', days: 1 },
  { id: '3', label: 'In 3 days', days: 3 },
  { id: '7', label: 'Next week', days: 7 },
]

interface Draft {
  title: string
  on: boolean
  due: string
}

/** Follow-ups worth suggesting, from the meeting's topic and the client. */
function suggestedTasks(event: CalendarEvent, client: Client, outcome: MeetingOutcome): Draft[] {
  const t = event.title.toLowerCase()
  if (outcome === 'no-show') return [{ title: `Call ${client.name.split(' ')[0]} to rebook`, on: true, due: '1' }]
  const list: string[] = ['Send a summary of what we discussed']
  if (client.stage === 'lead' || t.includes('intro') || t.includes('onboarding')) list.push('Collect KYC documents', 'Start demat onboarding')
  if (t.includes('sip')) list.push('Set up the SIP top-up')
  if (t.includes('pms')) list.push('Share PMS strategy factsheets')
  if (t.includes('tax')) list.push('Send the capital gains statement')
  if (t.includes('fd')) list.push('Share debt fund options for the FD money')
  if (t.includes('review') || t.includes('rebalanc') || t.includes('proposal')) list.push('Send the rebalancing proposal')
  if (client.kyc === 'expiring') list.push('Collect updated KYC documents')
  const wanted = outcome === 'positive' || outcome === 'follow-up'
  return list.map((title, i) => ({ title, on: wanted && i < 2, due: i === 0 ? '1' : '3' }))
}

/**
 * After a client meeting: outcome, notes and follow-up tasks. Saved to
 * localStorage; tasks go to the Tasks list and the log to the client's activity.
 */
export function MeetingLogSection({
  event,
  client,
  onBookFollowUp,
}: {
  event: CalendarEvent
  client: Client
  onBookFollowUp: (client: Client, title: string, start: Date) => void
}) {
  const logs = useMeetingLogs()
  const log = logs[event.id]
  const [editing, setEditing] = useState(false)

  if (log && !editing) return <LoggedSummary log={log} onEdit={() => setEditing(true)} />
  return (
    <LogForm
      key={log?.loggedAt ?? 'new'}
      event={event}
      client={client}
      log={log}
      onDone={(followUp) => {
        setEditing(false)
        if (followUp) onBookFollowUp(client, `Follow-up: ${event.title}`, addWeeks(parseISO(event.start), 1))
      }}
      onCancel={log ? () => setEditing(false) : undefined}
    />
  )
}

function LoggedSummary({ log, onEdit }: { log: MeetingLog; onEdit: () => void }) {
  const tasks = tasksByIds(log.taskIds)
  return (
    <section className="space-y-2 rounded-lg border p-3">
      <div className="flex items-center gap-2">
        <CircleCheck className="size-4 text-success" />
        <h3 className="text-sm font-medium">Meeting logged</h3>
        <Badge variant="secondary" className={cn('text-xs', OUTCOME_TONE[log.outcome])}>
          {OUTCOME_LABEL[log.outcome]}
        </Badge>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={onEdit}>
          <Pencil />
          Edit
        </Button>
      </div>
      {log.notes && <p className="text-sm whitespace-pre-line">{log.notes}</p>}
      {tasks.length > 0 && (
        <ul className="space-y-1">
          {tasks.map((t) => (
            <li key={t.id} className="flex items-center gap-2 text-sm">
              <ListTodo className="size-4 shrink-0 text-brand-700" />
              <span className="flex-1">{t.title}</span>
              <span className="text-xs text-muted-foreground tabular-nums">Due {format(parseISO(t.due), 'd MMM')}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">Logged {format(parseISO(log.loggedAt), 'd MMM, h:mm a')}. Follow-ups are in your tasks.</p>
    </section>
  )
}

function LogForm({
  event,
  client,
  log,
  onDone,
  onCancel,
}: {
  event: CalendarEvent
  client: Client
  log?: MeetingLog
  onDone: (bookFollowUp: boolean) => void
  onCancel?: () => void
}) {
  const [outcome, setOutcome] = useState<MeetingOutcome | null>(log?.outcome ?? null)
  const [notes, setNotes] = useState(log?.notes ?? '')
  const [tasks, setTasks] = useState<Draft[]>(() => {
    if (log) return tasksByIds(log.taskIds).map((t) => ({ title: t.title, on: true, due: '3' }))
    return suggestedTasks(event, client, 'follow-up').map((t) => ({ ...t, on: false }))
  })
  const [custom, setCustom] = useState('')
  const [followUp, setFollowUp] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const pickOutcome = (o: MeetingOutcome) => {
    setOutcome(o)
    setError(null)
    // Re-suggest follow-ups for the outcome, keeping anything the RM typed
    if (!log) {
      const typed = tasks.filter((t) => !suggestedTasks(event, client, 'follow-up').some((s) => s.title === t.title) && !t.title.startsWith('Call '))
      setTasks([...suggestedTasks(event, client, o), ...typed])
      setFollowUp(o === 'no-show' || o === 'follow-up')
    }
  }

  const addCustom = () => {
    const title = custom.trim()
    if (!title) return
    setTasks((ts) => [...ts, { title, on: true, due: '3' }])
    setCustom('')
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!outcome) {
      setError('Pick how the meeting went.')
      return
    }
    setSaving(true)
    try {
      const chosen = tasks.filter((t) => t.on)
      await saveMeetingLog({
        eventId: event.id,
        clientId: client.id,
        outcome,
        notes,
        metAt: event.end,
        tasks: chosen.map((t) => ({
          title: t.title,
          due: format(addDays(new Date(), DUE.find((d) => d.id === t.due)?.days ?? 3), 'yyyy-MM-dd'),
        })),
      })
      toast.success(chosen.length ? `Logged, with ${chosen.length} follow-up ${chosen.length === 1 ? 'task' : 'tasks'}.` : 'Meeting logged.')
      onDone(followUp)
    } catch {
      setError('Couldn’t save the log. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border border-brand-200 bg-brand-50/50 p-3" noValidate>
      <div>
        <h3 className="text-sm font-medium">How did it go?</h3>
        <p className="text-xs text-muted-foreground">Takes a minute while it’s fresh. It goes to {client.name.split(' ')[0]}’s activity.</p>
      </div>

      <ToggleGroup
        type="single"
        variant="outline"
        spacing={1}
        value={outcome ?? ''}
        onValueChange={(v) => v && pickOutcome(v as MeetingOutcome)}
        className="flex w-full flex-wrap justify-start"
        aria-label="Outcome"
      >
        {OUTCOMES.map((o) => (
          <ToggleGroupItem key={o} value={o} className={TOGGLE_ON}>
            {OUTCOME_LABEL[o]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <div className="space-y-1.5">
        <Label htmlFor="log-notes">Notes</Label>
        <Textarea
          id="log-notes"
          rows={3}
          className="bg-background"
          placeholder="What they said, what they decided, anything to remember next time"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      <fieldset className="min-w-0 space-y-1.5">
        <legend className="mb-1.5 text-sm font-medium">Follow-up tasks</legend>
        {tasks.map((t, i) => (
          <div key={t.title + i} className="flex items-center gap-2">
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-primary"
                checked={t.on}
                onChange={(e) => setTasks((ts) => ts.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))}
              />
              <span className={cn('truncate', !t.on && 'text-muted-foreground')}>{t.title}</span>
            </label>
            <Select value={t.due} onValueChange={(v) => setTasks((ts) => ts.map((x, j) => (j === i ? { ...x, due: v } : x)))} disabled={!t.on}>
              <SelectTrigger size="sm" className="w-28 bg-background text-xs" aria-label={`Due date for ${t.title}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DUE.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
        <div className="flex gap-2 pt-1">
          <Input
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addCustom()
              }
            }}
            placeholder="Add your own task"
            className="h-8 bg-background"
            aria-label="New follow-up task"
          />
          <Button type="button" size="sm" variant="outline" onClick={addCustom} disabled={!custom.trim()}>
            <Plus />
            Add
          </Button>
        </div>
      </fieldset>

      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-primary" checked={followUp} onChange={(e) => setFollowUp(e.target.checked)} />
        <CalendarPlus className="size-4 text-brand-700" />
        Book a follow-up meeting after saving
      </label>

      {error && <p className="text-xs text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={saving}>
          {saving && <Loader2 className="animate-spin" />}
          Save log
        </Button>
        {onCancel && (
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            <X />
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}
