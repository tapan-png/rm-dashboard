import { useState, type FormEvent } from 'react'
import { addMinutes, format, parse } from 'date-fns'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { createEvent } from '@/api/calendar'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { ClientPicker } from '@/features/clients/ClientPicker'
import { formatMobile } from '@/lib/format'
import type { Client } from '@/types/client'
import { CALENDAR_LABEL, MODE_LABEL, type CalendarEvent, type CalendarKind, type MeetingMode } from '@/types/calendar'

const DURATIONS = [15, 30, 45, 60, 90]
const TOGGLE_ON = 'flex-1 text-xs data-[state=on]:border-primary data-[state=on]:bg-brand-50 data-[state=on]:text-brand-800'

export interface EventDraft {
  start: Date
  /** Filled in when scheduling from a reminder, an alert or a meeting log */
  client?: Client
  title?: string
}

/** New meeting. Opened from Create, an empty slot in Day / Week view, or a "Schedule" button. */
export function CreateEventDialog({
  draft,
  onClose,
  onCreated,
}: {
  /** null = closed */
  draft: EventDraft | null
  onClose: () => void
  onCreated: (e: CalendarEvent) => void
}) {
  return (
    <Dialog open={!!draft} onOpenChange={(o) => !o && onClose()}>
      {draft && <Form key={draft.start.toISOString() + (draft.client?.id ?? '')} draft={draft} onClose={onClose} onCreated={onCreated} />}
    </Dialog>
  )
}

function Form({ draft, onClose, onCreated }: { draft: EventDraft; onClose: () => void; onCreated: (e: CalendarEvent) => void }) {
  const { start } = draft
  const [kind, setKind] = useState<CalendarKind>('client')
  const [client, setClient] = useState<Client | null>(draft.client ?? null)
  const [title, setTitle] = useState(draft.title ?? '')
  const [date, setDate] = useState(format(start, 'yyyy-MM-dd'))
  const [time, setTime] = useState(format(start, 'HH:mm'))
  const [minutes, setMinutes] = useState(30)
  const [mode, setMode] = useState<MeetingMode>('call')
  const [location, setLocation] = useState('')
  const [agenda, setAgenda] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const s = parse(`${date} ${time}`, 'yyyy-MM-dd HH:mm', new Date())
    setSaving(true)
    setError(null)
    try {
      const ev = await createEvent({
        title: title.trim() || (kind === 'client' ? 'Client meeting' : ''),
        start: s.toISOString(),
        end: addMinutes(s, minutes).toISOString(),
        kind,
        mode,
        clientId: kind === 'client' ? client?.id : undefined,
        location: location.trim() || undefined,
        agenda: agenda.trim() || undefined,
      })
      toast.success(`Added to your calendar for ${format(s, 'EEE d MMM, h:mm a')}.`)
      onCreated(ev)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t save the meeting.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <DialogContent className="sm:max-w-lg">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <DialogHeader>
          <DialogTitle>New meeting</DialogTitle>
          <DialogDescription>Saved in this dashboard. Google Calendar sync comes later.</DialogDescription>
        </DialogHeader>

        <ToggleGroup type="single" variant="outline" spacing={0} value={kind} onValueChange={(v) => v && setKind(v as CalendarKind)} className="w-full">
          {(['client', 'office', 'personal'] as CalendarKind[]).map((k) => (
            <ToggleGroupItem key={k} value={k} className={TOGGLE_ON}>
              {CALENDAR_LABEL[k]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {kind === 'client' &&
          (client ? (
            <div className="flex items-center justify-between rounded-lg border bg-brand-50 px-3 py-2 text-sm">
              <span>
                <b className="font-medium">{client.name}</b>{' '}
                <span className="text-muted-foreground tabular-nums">{formatMobile(client.mobile)}</span>
              </span>
              <Button type="button" variant="link" size="sm" onClick={() => setClient(null)}>
                Change
              </Button>
            </div>
          ) : (
            <ClientPicker onPick={setClient} />
          ))}

        <div className="space-y-1.5">
          <Label htmlFor="ev-title">Title</Label>
          <Input
            id="ev-title"
            placeholder={kind === 'client' ? 'e.g. Portfolio review' : 'e.g. Team meeting'}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="ev-date">Date</Label>
            <Input id="ev-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ev-time">Starts</Label>
            <Input id="ev-time" type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Length</Label>
            <Select value={String(minutes)} onValueChange={(v) => setMinutes(Number(v))}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DURATIONS.map((d) => (
                  <SelectItem key={d} value={String(d)}>
                    {d < 60 ? `${d} min` : d === 60 ? '1 hour' : '1.5 hours'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <ToggleGroup type="single" variant="outline" spacing={0} value={mode} onValueChange={(v) => v && setMode(v as MeetingMode)} className="w-full">
          {(['call', 'video', 'in-person'] as MeetingMode[]).map((m) => (
            <ToggleGroupItem key={m} value={m} className={TOGGLE_ON}>
              {MODE_LABEL[m]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {mode === 'in-person' && (
          <div className="space-y-1.5">
            <Label htmlFor="ev-loc">Where</Label>
            <Input id="ev-loc" placeholder="Area and address, e.g. Bandra West, Pali Hill" value={location} onChange={(e) => setLocation(e.target.value)} />
            <p className="text-xs text-muted-foreground">The area sets the travel time blocked before the meeting.</p>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="ev-agenda">Agenda (optional)</Label>
          <Textarea id="ev-agenda" rows={2} value={agenda} onChange={(e) => setAgenda(e.target.value)} />
        </div>

        {error && <p className="text-xs text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
