import { useState, type FormEvent } from 'react'
import { addDays, addHours, format, nextMonday, parseISO, setHours, startOfDay } from 'date-fns'
import { Archive, ArrowLeft, Clock, FileText, Forward, Inbox as InboxIcon, ListTodo, Loader2, Mail, NotebookPen, Paperclip, Reply, ReplyAll, Star } from 'lucide-react'
import { toast } from 'sonner'
import { addNote } from '@/api/customers'
import { archiveThreads, markRead, moveToInbox, replyDue, setStarred, snoozeThreads, counterpart, clientIdOf } from '@/api/inbox'
import { addTasks } from '@/api/tasks'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils'
import { CURRENT_USER } from '@/mocks/currentUser'
import type { Client } from '@/types/client'
import type { ComposeDraft, EmailMessage, EmailThread } from '@/types/inbox'
import { LabelChip, SenderAvatar } from './bits'
import { longWhen } from './views'
import { ClientNudges, ThreadAlerts } from './NudgesPanel'

const ME = CURRENT_USER.email.toLowerCase()
const fmtSize = (kb: number) => (kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`)

function snoozeOptions(now: Date) {
  const evening = setHours(startOfDay(now), 18)
  return [
    { label: 'Later today', at: evening > addHours(now, 1) ? evening : addHours(now, 3) },
    { label: 'Tomorrow', at: setHours(startOfDay(addDays(now, 1)), 9) },
    { label: 'Next week', at: setHours(startOfDay(nextMonday(now)), 9) },
  ]
}

/** The reading pane: the conversation, what to do with it, and help replying */
export function ThreadView({
  thread,
  client,
  now,
  onBack,
  onCompose,
  onChangeClient,
  onAddLead,
  onEditDraft,
}: {
  thread: EmailThread
  client?: Client
  now: Date
  onBack: () => void
  onCompose: (draft: Partial<ComposeDraft>) => void
  onChangeClient: () => void
  onAddLead: () => void
  onEditDraft: () => void
}) {
  const [noteOpen, setNoteOpen] = useState(false)
  const last = thread.messages[thread.messages.length - 1]
  const who = counterpart(thread)
  const subjectRe = thread.subject.startsWith('Re:') ? thread.subject : `Re: ${thread.subject}`
  const linked = clientIdOf(thread)

  const reply = () => onCompose({ threadId: thread.id, to: [{ ...who, clientId: client?.id }], subject: subjectRe, body: '', attachments: [] })
  const replyAll = () => {
    const people = new Map<string, { name: string; email: string }>()
    for (const m of thread.messages) for (const p of [m.from, ...m.to, ...(m.cc ?? [])]) if (p.email.toLowerCase() !== ME) people.set(p.email.toLowerCase(), p)
    people.delete(who.email.toLowerCase())
    onCompose({ threadId: thread.id, to: [{ ...who, clientId: client?.id }], cc: [...people.values()], subject: subjectRe, body: '', attachments: [] })
  }
  const forward = () =>
    onCompose({
      to: [],
      subject: `Fwd: ${thread.subject}`,
      body: `\n\n---------- Forwarded message ----------\nFrom: ${last.from.name} <${last.from.email}>\nDate: ${format(parseISO(last.at), 'd MMM yyyy, h:mm a')}\nSubject: ${last.subject}\n\n${last.body}`,
      attachments: last.attachments ?? [],
    })

  const run = async (fn: () => Promise<void>, done: string, after?: () => void) => {
    try {
      await fn()
      toast.success(done)
      after?.()
    } catch {
      toast.error('Couldn’t do that. Try again.')
    }
  }

  const createTask = () => {
    const due = replyDue(thread, now)?.due ?? addDays(now, 1)
    addTasks([{ title: `Follow up on email: ${thread.subject}`, clientId: linked, due: format(due < now ? now : due, 'yyyy-MM-dd') }])
    toast.success('Task added. It shows on Home under follow-ups.')
  }

  const isDraft = thread.folder === 'drafts'
  const archived = thread.folder === 'archived'

  return (
    <article className="flex min-h-0 flex-1 flex-col" aria-label={thread.subject}>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1 border-b px-3 py-2">
        <Button size="icon-sm" variant="ghost" onClick={onBack} aria-label="Back to the list" className="lg:hidden">
          <ArrowLeft />
        </Button>
        {isDraft ? (
          <Button size="sm" onClick={onEditDraft}>
            <FileText />
            Edit draft
          </Button>
        ) : (
          <>
            <Button size="sm" onClick={reply}>
              <Reply />
              Reply
            </Button>
            <Button size="sm" variant="outline" onClick={replyAll}>
              <ReplyAll />
              Reply all
            </Button>
            <Button size="sm" variant="outline" onClick={forward}>
              <Forward />
              Forward
            </Button>
          </>
        )}
        <span className="mx-1 h-5 w-px bg-border" aria-hidden />
        {archived ? (
          <Button size="icon-sm" variant="ghost" onClick={() => run(() => moveToInbox([thread.id]), 'Moved to the inbox.')} aria-label="Move to inbox" title="Move to inbox">
            <InboxIcon />
          </Button>
        ) : (
          !isDraft && (
            <Button size="icon-sm" variant="ghost" onClick={() => run(() => archiveThreads([thread.id]), 'Archived.', onBack)} aria-label="Archive" title="Archive">
              <Archive />
            </Button>
          )
        )}
        {!isDraft && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon-sm" variant="ghost" aria-label="Snooze" title="Snooze">
                <Clock />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuLabel>Snooze until…</DropdownMenuLabel>
              {snoozeOptions(now).map((o) => (
                <DropdownMenuItem key={o.label} onSelect={() => run(() => snoozeThreads([thread.id], o.at), `Snoozed until ${format(o.at, 'EEE d MMM, h:mm a')}.`, onBack)}>
                  <span className="flex-1">{o.label}</span>
                  <span className="text-xs text-muted-foreground">{format(o.at, 'EEE h:mm a')}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <Button size="icon-sm" variant="ghost" onClick={() => run(() => setStarred([thread.id], !thread.starred), thread.starred ? 'Star removed.' : 'Starred.')} aria-label={thread.starred ? 'Remove star' : 'Star'} aria-pressed={thread.starred} title="Star">
          <Star className={cn(thread.starred && 'fill-caution-600 text-caution-600')} />
        </Button>
        <Button size="icon-sm" variant="ghost" onClick={() => run(() => markRead([thread.id], false), 'Marked as unread.', onBack)} aria-label="Mark as unread" title="Mark as unread">
          <Mail />
        </Button>
        <div className="ml-auto flex items-center gap-1">
          <Button size="sm" variant="ghost" onClick={createTask}>
            <ListTodo />
            Create task
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setNoteOpen(true)} disabled={!linked} title={linked ? undefined : 'Link the email to a client first'}>
            <NotebookPen />
            Log note
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 lg:overflow-y-auto lg:overscroll-contain">
        <div className="flex min-h-full">
          <div className="min-w-0 flex-1 space-y-4 p-4 lg:p-5">
            <header className="space-y-1.5">
              <h2 className="text-base font-semibold">{thread.subject}</h2>
              {(thread.labels.length > 0 || thread.snoozedUntil) && (
                <div className="flex flex-wrap items-center gap-1">
                  {thread.labels.map((l) => (
                    <LabelChip key={l} label={l} />
                  ))}
                  {thread.snoozedUntil && <span className="text-xs text-muted-foreground">Snoozed until {format(parseISO(thread.snoozedUntil), 'EEE d MMM, h:mm a')}</span>}
                </div>
              )}
              {linked && client && (
                <p className="text-xs text-muted-foreground">
                  About {client.name} · {thread.confirmedClientId ? 'confirmed by you' : `${thread.match.confidence === 'exact' ? 'matched' : 'likely'} by ${thread.match.reason.toLowerCase()}`}
                </p>
              )}
            </header>

            <ThreadAlerts thread={thread} client={client} now={now} onChangeClient={onChangeClient} className="min-[1440px]:hidden" />

            <ol className="divide-y border-y">
              {thread.messages.map((m) => (
                <MessageItem key={m.id} m={m} now={now} />
              ))}
            </ol>

            <ClientNudges thread={thread} client={client} now={now} onCompose={onCompose} onChangeClient={onChangeClient} onAddLead={onAddLead} className="min-[1440px]:hidden" />
          </div>

          {/* Beside the thread on wide screens */}
          <aside className="hidden w-72 shrink-0 space-y-4 border-l p-4 min-[1440px]:block" aria-label="Nudges">
            <ThreadAlerts thread={thread} client={client} now={now} onChangeClient={onChangeClient} />
            <ClientNudges thread={thread} client={client} now={now} onCompose={onCompose} onChangeClient={onChangeClient} onAddLead={onAddLead} />
          </aside>
        </div>
      </div>

      {linked && <LogNoteDialog open={noteOpen} onOpenChange={setNoteOpen} clientId={linked} clientName={client?.name} subject={thread.subject} />}
    </article>
  )
}

function MessageItem({ m, now }: { m: EmailMessage; now: Date }) {
  return (
    <li className="py-4">
      <div className="flex items-start gap-3">
        <SenderAvatar name={m.from.name} internal={m.outgoing} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p className="text-sm">
              <span className="font-medium">{m.outgoing ? 'You' : m.from.name}</span> <span className="text-xs text-muted-foreground">&lt;{m.from.email}&gt;</span>
            </p>
            <time dateTime={m.at} className="text-xs text-muted-foreground tabular-nums">
              {longWhen(m.at, now)}
            </time>
          </div>
          <p className="truncate text-xs text-muted-foreground">
            To {m.to.map((p) => (p.email.toLowerCase() === ME ? 'you' : p.name)).join(', ')}
            {m.cc?.length ? ` · Cc ${m.cc.map((p) => p.name).join(', ')}` : ''}
          </p>
          <div className="mt-3 space-y-3 text-sm whitespace-pre-line">
            {m.body.split(/\n\n+/).map((para, i) => (
              <p key={i}>{para}</p>
            ))}
          </div>
          {m.attachments && m.attachments.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Attachments">
              {m.attachments.map((a) => (
                <li key={a.name} className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs">
                  <Paperclip className="size-3.5 text-muted-foreground" aria-hidden />
                  <span className="max-w-48 truncate font-medium">{a.name}</span>
                  <span className="text-muted-foreground tabular-nums">{fmtSize(a.sizeKb)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </li>
  )
}

function LogNoteDialog({ open, onOpenChange, clientId, clientName, subject }: { open: boolean; onOpenChange: (o: boolean) => void; clientId: string; clientName?: string; subject: string }) {
  const { profile } = useAuth()
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const [prefilled, setPrefilled] = useState(false)
  if (open && !prefilled) {
    setPrefilled(true)
    setText(`Email “${subject}”: `)
  }
  if (!open && prefilled) setPrefilled(false)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    setSaving(true)
    try {
      await addNote(clientId, text.trim(), profile.name)
      toast.success(`Note saved to ${clientName ?? 'the client'}’s activity.`)
      onOpenChange(false)
    } catch {
      toast.error('Couldn’t save the note. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={save} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Log a note</DialogTitle>
            <DialogDescription>Saved to {clientName ?? 'the client'}’s activity on Client 360. Only you and your team see notes.</DialogDescription>
          </DialogHeader>
          <Textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} aria-label="Note" autoFocus />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!text.trim() || saving}>
              {saving && <Loader2 className="animate-spin" />}
              Save note
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
