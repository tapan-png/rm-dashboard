import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ArrowRight, Bell, CalendarPlus, Check, Loader2, Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { deleteManualTask, readDoneTasks, saveManualTask, setTaskDone, type ManualTask } from '@/api/home'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { EmptyState, ErrorState, FilterChips, HomeSection, RowsSkeleton } from './bits'
import { parseQuickTask, titleError } from './quickTask'
import { TaskDialog } from './TaskDialog'
import { TASK_GROUP, TASK_GROUP_LABEL, TASK_KIND_LABEL, type HomeTask, type TaskAction, type TaskGroup, type Urgency } from './homeTasks'

const GROUPS = Object.keys(TASK_GROUP_LABEL) as TaskGroup[]

const URGENCY_STYLE: Record<Urgency, string> = {
  overdue: 'text-negative-800 font-medium',
  today: 'text-caution-1000 font-medium',
  week: 'text-foreground',
  later: 'text-muted-foreground',
}

const KIND_DOT: Record<HomeTask['kind'], string> = {
  'call-request': 'bg-positive-700',
  'failed-sip': 'bg-negative-700',
  onboard: 'bg-brand-600',
  proposal: 'bg-brand-800',
  rebalance: 'bg-caution-800',
  kyc: 'bg-caution-600',
  'follow-up': 'bg-ink-500',
  lead: 'bg-brand-300',
  overdue: 'bg-caution-600',
  manual: 'bg-brand-500',
}

/** How many rows show before "Show all" */
const FIRST_ROWS = 8

export function TasksSection({ tasks, now, error, onRetry, onChanged }: { tasks: HomeTask[] | null; now: Date; error: boolean; onRetry: () => void; onChanged: () => void }) {
  const [done, setDone] = useState(readDoneTasks)
  // The add/edit dialog: a task to edit, or 'new'
  const [editing, setEditing] = useState<ManualTask | 'new' | null>(null)
  const [deleting, setDeleting] = useState<ManualTask | null>(null)
  const [group, setGroup] = useState<TaskGroup | 'all'>('all')
  const [showAll, setShowAll] = useState(false)
  const [showDone, setShowDone] = useState(false)

  const open = (tasks ?? []).filter((t) => !done[t.id])
  const finished = (tasks ?? []).filter((t) => done[t.id])
  const filtered = open.filter((t) => group === 'all' || TASK_GROUP[t.kind] === group)
  const shown = showAll ? filtered : filtered.slice(0, FIRST_ROWS)
  const urgent = open.filter((t) => t.urgency === 'overdue' || t.urgency === 'today').length

  const toggle = (t: HomeTask, isDone: boolean) => {
    setTaskDone(t.id, isDone)
    setDone(readDoneTasks())
    onChanged()
    if (isDone)
      toast.success('Marked done.', {
        action: {
          label: 'Undo',
          onClick: () => {
            setTaskDone(t.id, false)
            setDone(readDoneTasks())
            onChanged()
          },
        },
      })
  }

  const remove = (m: ManualTask) => {
    deleteManualTask(m.id)
    setTaskDone(`manual-${m.id}`, false)
    setDone(readDoneTasks())
    setDeleting(null)
    onChanged()
    toast.success('Task deleted.')
  }

  return (
    <HomeSection
      id="home-tasks"
      title="Your tasks"
      count={tasks ? open.length : null}
      description={tasks ? (urgent ? `${urgent} due today or overdue, most urgent first` : 'Nothing due today. Most urgent first.') : 'Gathered from your book, calendar and the app'}
      action={
        <Button size="sm" variant="outline" onClick={() => setEditing('new')}>
          <Plus />
          Add task
        </Button>
      }
    >
      <QuickAdd now={now} onAdded={onChanged} />
      {error && !tasks ? (
        <ErrorState what="your tasks" onRetry={onRetry} />
      ) : !tasks ? (
        <RowsSkeleton rows={5} />
      ) : (
        <>
          {open.length > 0 && (
            <div className="mb-2">
              <FilterChips label="Filter tasks" value={group} onChange={(g) => { setGroup(g); setShowAll(false) }} allCount={open.length} options={GROUPS.map((g) => ({ id: g, label: TASK_GROUP_LABEL[g], count: open.filter((t) => TASK_GROUP[t.kind] === g).length }))} />
            </div>
          )}
          {filtered.length === 0 ? (
            <EmptyState>{open.length === 0 ? 'You’re all caught up. Nothing needs you right now.' : 'Nothing of this kind left to do.'}</EmptyState>
          ) : (
            <ul className="divide-y">
              {shown.map((t) => (
                <TaskRow key={t.id} task={t} onDone={() => toggle(t, true)} onChanged={onChanged} onEdit={setEditing} onDelete={setDeleting} />
              ))}
            </ul>
          )}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            {filtered.length > FIRST_ROWS ? (
              <Button variant="link" size="sm" className="h-auto px-0" onClick={() => setShowAll((v) => !v)}>
                {showAll ? 'Show fewer' : `Show all ${filtered.length}`}
              </Button>
            ) : (
              <span />
            )}
            {finished.length > 0 && (
              <Button variant="link" size="sm" className="h-auto px-0 text-muted-foreground" onClick={() => setShowDone((v) => !v)}>
                {showDone ? 'Hide done' : `Done (${finished.length})`}
              </Button>
            )}
          </div>
          {showDone && finished.length > 0 && (
            <ul className="mt-1 divide-y border-t">
              {finished.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2 text-sm text-muted-foreground">
                  <Check className="size-4 shrink-0 text-positive-800" aria-hidden />
                  <span className="min-w-0 flex-1 truncate line-through">{t.title}</span>
                  <Button size="sm" variant="ghost" onClick={() => toggle(t, false)}>
                    Undo
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {editing && <TaskDialog task={editing === 'new' ? undefined : editing} now={now} onClose={() => setEditing(null)} onSaved={onChanged} />}
      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete this task?</DialogTitle>
            <DialogDescription>“{deleting?.title}” will be removed from your list. This can’t be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Keep it
            </Button>
            <Button variant="destructive" onClick={() => deleting && remove(deleting)}>
              <Trash2 />
              Delete task
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </HomeSection>
  )
}

/** Type a task and press Enter: due today (or the day named at the end), normal priority */
function QuickAdd({ now, onAdded }: { now: Date; onAdded: () => void }) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const parsed = parseQuickTask(text, now)
  const today = format(now, 'yyyy-MM-dd')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    const problem = titleError(parsed.title)
    if (problem) {
      setError(problem)
      return
    }
    try {
      saveManualTask({ title: parsed.title.trim(), due: parsed.due, priority: 'normal', remind: false })
      setText('')
      setError(null)
      onAdded()
      toast.success(parsed.due === today ? 'Task added for today.' : `Task added for ${format(parseISO(parsed.due), 'EEE d MMM')}.`)
    } catch {
      setError('Couldn’t save the task. Try again.')
    }
  }

  return (
    <form onSubmit={submit} className="mb-3" noValidate>
      <div className="relative">
        <Plus className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            if (error) setError(null)
          }}
          placeholder="Add a task… (press Enter; try “tomorrow” or “fri” at the end)"
          aria-label="Quick add a task"
          aria-invalid={!!error}
          aria-describedby={error ? 'quick-task-error' : undefined}
          className="pl-8"
        />
      </div>
      {error ? (
        <p id="quick-task-error" className="mt-1 text-xs text-destructive">
          {error}
        </p>
      ) : (
        text.trim() &&
        parsed.due !== today && <p className="mt-1 text-xs text-muted-foreground">Due {format(parseISO(parsed.due), 'EEEE d MMM')}</p>
      )}
    </form>
  )
}

function TaskRow({ task: t, onDone, onChanged, onEdit, onDelete }: { task: HomeTask; onDone: () => void; onChanged: () => void; onEdit: (m: ManualTask) => void; onDelete: (m: ManualTask) => void }) {
  const m = t.manual
  return (
    <li className="flex gap-3 py-3 first:pt-1 last:pb-1">
      <button
        type="button"
        onClick={onDone}
        aria-label={`Mark “${t.title}” done`}
        title="Mark done"
        className="group mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-input text-transparent transition-colors hover:border-positive-800 hover:text-positive-800 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <Check className="size-3" />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <p className="min-w-0 text-sm font-medium">{t.title}</p>
          <span className={cn('shrink-0 text-xs tabular-nums', URGENCY_STYLE[t.urgency])}>{t.when}</span>
        </div>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className={cn('size-1.5 rounded-full', KIND_DOT[t.kind])} aria-hidden />
            {TASK_KIND_LABEL[t.kind]}
          </span>
          {t.client && (
            <>
              <span aria-hidden>·</span>
              <Link to={`/customers/clients/${t.client.id}`} className="font-medium text-brand-800 hover:underline">
                {t.client.name}
              </Link>
            </>
          )}
          <span aria-hidden>·</span>
          <span className="min-w-0">{t.why}</span>
        </p>
        {t.steps && (
          <ol className="mt-2 flex flex-wrap gap-1 text-xs" aria-label="Onboarding steps">
            {t.steps.map((s, i) => {
              const next = !s.done && t.steps!.findIndex((x) => !x.done) === i
              return (
                <li key={s.label}>
                  <Link
                    to={s.to}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2 py-0.5 hover:underline',
                      s.done && 'bg-positive-100 text-positive-900',
                      next && 'bg-caution-100 font-medium text-caution-1000 ring-1 ring-caution-600',
                      !s.done && !next && 'bg-muted text-muted-foreground',
                    )}
                  >
                    {s.done && <Check className="size-3" aria-hidden />}
                    <span className="sr-only">{s.done ? 'Done: ' : next ? 'Next: ' : 'To do: '}</span>
                    {s.label}
                  </Link>
                </li>
              )
            })}
          </ol>
        )}
        {(t.actions.length > 0 || m) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {t.actions.map((a) => (
              <ActionButton key={a.label} action={a} onChanged={onChanged} />
            ))}
            {m && (
              <>
                <Button size="sm" variant="ghost" onClick={() => onEdit(m)} aria-label={`Edit “${t.title}”`}>
                  <Pencil />
                  Edit
                </Button>
                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => onDelete(m)} aria-label={`Delete “${t.title}”`}>
                  <Trash2 />
                  Delete
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </li>
  )
}

const ICON = { call: Phone, schedule: CalendarPlus, open: ArrowRight, nudge: Bell }

function ActionButton({ action: a, onChanged }: { action: TaskAction; onChanged: () => void }) {
  const [busy, setBusy] = useState(false)
  const Icon = ICON[a.icon]
  if (a.doneLabel) return <span className="inline-flex h-7 items-center px-1 text-xs text-muted-foreground">{a.doneLabel}</span>
  const variant = a.primary ? 'default' : 'outline'
  if (a.href)
    return (
      <Button size="sm" variant={variant} asChild>
        <a href={a.href}>
          <Icon />
          {a.label}
        </a>
      </Button>
    )
  if (a.to)
    return (
      <Button size="sm" variant={variant} asChild>
        <Link to={a.to} onClick={() => void a.run?.()}>
          {a.icon !== 'open' && <Icon />}
          {a.label}
          {a.icon === 'open' && <Icon />}
        </Link>
      </Button>
    )
  return (
    <Button
      size="sm"
      variant={variant}
      disabled={busy}
      onClick={async () => {
        if (!a.run) return
        setBusy(true)
        try {
          await a.run()
          if (a.toast) toast.success(a.toast)
          onChanged()
        } catch {
          toast.error('Couldn’t send that. Try again.')
        } finally {
          setBusy(false)
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Icon />}
      {a.label}
    </Button>
  )
}
