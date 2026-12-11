import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Bell, CalendarPlus, Check, Loader2, Phone } from 'lucide-react'
import { toast } from 'sonner'
import { readDoneTasks, setTaskDone } from '@/api/home'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { EmptyState, ErrorState, FilterChips, HomeSection, RowsSkeleton } from './bits'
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
}

/** How many rows show before "Show all" */
const FIRST_ROWS = 8

export function TasksSection({ tasks, error, onRetry, onChanged }: { tasks: HomeTask[] | null; error: boolean; onRetry: () => void; onChanged: () => void }) {
  const [done, setDone] = useState(readDoneTasks)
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
    if (isDone)
      toast.success('Marked done.', {
        action: {
          label: 'Undo',
          onClick: () => {
            setTaskDone(t.id, false)
            setDone(readDoneTasks())
          },
        },
      })
  }

  return (
    <HomeSection
      id="home-tasks"
      title="Your tasks"
      count={tasks ? open.length : null}
      description={tasks ? (urgent ? `${urgent} due today or overdue, most urgent first` : 'Nothing due today. Most urgent first.') : 'Gathered from your book, calendar and the app'}
    >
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
                <TaskRow key={t.id} task={t} onDone={() => toggle(t, true)} onChanged={onChanged} />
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
    </HomeSection>
  )
}

function TaskRow({ task: t, onDone, onChanged }: { task: HomeTask; onDone: () => void; onChanged: () => void }) {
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
        {t.actions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {t.actions.map((a) => (
              <ActionButton key={a.label} action={a} onChanged={onChanged} />
            ))}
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
