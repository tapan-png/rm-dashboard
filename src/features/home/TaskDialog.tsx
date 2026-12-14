import { useMemo, useState, type FormEvent } from 'react'
import { format, isBefore, isSameDay, parseISO, startOfDay } from 'date-fns'
import { Check, ChevronsUpDown, Loader2, X } from 'lucide-react'
import { toast } from 'sonner'
import { myCustomers } from '@/api/customers'
import { saveManualTask, type ManualTask, type ManualTaskPriority } from '@/api/home'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { manualDue } from './homeTasks'
import { TITLE_MAX, titleError } from './quickTask'

const NOTE_MAX = 500

const PRIORITIES: { value: ManualTaskPriority; label: string }[] = [
  { value: 'high', label: 'High' },
  { value: 'normal', label: 'Normal' },
  { value: 'low', label: 'Low' },
]

/** Add a task by hand, or edit one added before. */
export function TaskDialog({ task, now, onClose, onSaved }: { task?: ManualTask; now: Date; onClose: () => void; onSaved: () => void }) {
  const customers = useMemo(() => [...myCustomers()].sort((a, b) => a.name.localeCompare(b.name)), [])
  const today = format(now, 'yyyy-MM-dd')

  const [title, setTitle] = useState(task?.title ?? '')
  const [clientId, setClientId] = useState<string | undefined>(task?.clientId)
  const [due, setDue] = useState(task?.due ?? today)
  const [time, setTime] = useState(task?.time ?? '')
  const [priority, setPriority] = useState<ManualTaskPriority>(task?.priority ?? 'normal')
  const [note, setNote] = useState(task?.note ?? '')
  const [remind, setRemind] = useState(task?.remind ?? false)
  const [pickOpen, setPickOpen] = useState(false)
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState(false)

  const client = clientId ? customers.find((c) => c.id === clientId) : undefined
  // An existing task may keep the day and time it already had, even if that has passed
  const unchanged = !!task && task.due === due && (task.time ?? '') === time

  const errors = {
    title: titleError(title),
    due: !due || Number.isNaN(parseISO(due).getTime()) ? 'Pick a date.' : !unchanged && isBefore(parseISO(due), startOfDay(now)) ? 'Pick today or a later date.' : null,
    time: due && time && !unchanged && isSameDay(parseISO(due), now) && manualDue({ due, time }) < now ? 'That time has passed. Pick a later one or leave it empty.' : null,
    note: note.length > NOTE_MAX ? `Keep the note to ${NOTE_MAX} characters.` : null,
  }
  const valid = !errors.title && !errors.due && !errors.time && !errors.note
  const err = (k: keyof typeof errors) =>
    touched &&
    errors[k] && (
      <p id={`task-${k}-error`} className="text-xs text-destructive">
        {errors[k]}
      </p>
    )

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!valid) return
    setSaving(true)
    try {
      saveManualTask({ title: title.trim(), clientId, due, time: time || undefined, priority, note: note.trim() || undefined, remind }, task?.id)
      toast.success(task ? 'Task updated.' : 'Task added.')
      onSaved()
      onClose()
    } catch {
      toast.error('Couldn’t save the task. Try again.')
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{task ? 'Edit task' : 'Add a task'}</DialogTitle>
          <DialogDescription>It shows in Your tasks with everything else, marked as added by you.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="task-title">What needs doing</Label>
            <Input
              id="task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Send Ravi the debt fund factsheet"
              maxLength={TITLE_MAX + 20}
              autoFocus
              aria-invalid={touched && !!errors.title}
              aria-describedby={touched && errors.title ? 'task-title-error' : undefined}
            />
            {err('title')}
          </div>

          <div className="space-y-1.5">
            <Label>
              Client <span className="text-muted-foreground">(optional)</span>
            </Label>
            <div className="flex gap-2">
              <Popover open={pickOpen} onOpenChange={setPickOpen}>
                <PopoverTrigger asChild>
                  <Button type="button" variant="outline" className="min-w-0 flex-1 justify-between font-normal" aria-label="Choose a client">
                    <span className={cn('truncate', !client && 'text-muted-foreground')}>{client ? client.name : 'No client'}</span>
                    <ChevronsUpDown className="opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Search your clients" />
                    <CommandList className="max-h-60">
                      <CommandEmpty>No client of yours matches.</CommandEmpty>
                      <CommandItem
                        value="No client"
                        onSelect={() => {
                          setClientId(undefined)
                          setPickOpen(false)
                        }}
                      >
                        <Check className={cn('size-4', !clientId ? 'opacity-100' : 'opacity-0')} />
                        <span className="text-muted-foreground">No client</span>
                      </CommandItem>
                      {customers.map((c) => (
                        <CommandItem
                          key={c.id}
                          value={`${c.name} ${c.mobile} ${c.city} ${c.id}`}
                          onSelect={() => {
                            setClientId(c.id)
                            setPickOpen(false)
                          }}
                        >
                          <Check className={cn('size-4', clientId === c.id ? 'opacity-100' : 'opacity-0')} />
                          <span className="min-w-0 flex-1 truncate">{c.name}</span>
                          <span className="text-xs text-muted-foreground">{c.stage === 'lead' ? 'Lead' : c.city}</span>
                        </CommandItem>
                      ))}
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              {clientId && (
                <Button type="button" variant="ghost" size="icon" onClick={() => setClientId(undefined)} aria-label="Clear client">
                  <X />
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="task-due">Due</Label>
              <Input
                id="task-due"
                type="date"
                min={unchanged ? undefined : today}
                value={due}
                onChange={(e) => setDue(e.target.value)}
                aria-invalid={touched && !!errors.due}
                aria-describedby={touched && errors.due ? 'task-due-error' : undefined}
              />
              {err('due')}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-time">
                Time <span className="text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id="task-time"
                type="time"
                step={300}
                value={time}
                onChange={(e) => setTime(e.target.value)}
                aria-invalid={touched && !!errors.time}
                aria-describedby={touched && errors.time ? 'task-time-error' : undefined}
              />
              {err('time')}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label id="task-priority">Priority</Label>
            <ToggleGroup type="single" variant="outline" spacing={0} value={priority} onValueChange={(v) => v && setPriority(v as ManualTaskPriority)} className="w-full" aria-labelledby="task-priority">
              {PRIORITIES.map((p) => (
                <ToggleGroupItem key={p.value} value={p.value} className="flex-1 text-xs data-[state=on]:border-primary data-[state=on]:bg-brand-50 data-[state=on]:text-brand-800">
                  {p.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-note">
              Note <span className="text-muted-foreground">(optional)</span>
            </Label>
            <Textarea id="task-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} aria-invalid={touched && !!errors.note} />
            {err('note')}
          </div>

          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="task-remind" className="font-normal">
              Remind me when it’s due
            </Label>
            <Switch id="task-remind" checked={remind} onCheckedChange={setRemind} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              {task ? 'Save' : 'Add task'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
