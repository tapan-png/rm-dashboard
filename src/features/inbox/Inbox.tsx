import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { MailOpen, SquarePen } from 'lucide-react'
import { toast } from 'sonner'
import { myCustomers, subscribeCustomers } from '@/api/customers'
import { archiveThreads, clientIdOf, confirmClient, counterpart, emailActions, getThreads, inboxThreads, markRead, moveToInbox, notifyInbox, replyDue, setStarred, subscribeInbox } from '@/api/inbox'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AddLeadDialog } from '@/features/customers/AddLeadDialog'
import { ClientPicker } from '@/features/clients/ClientPicker'
import { ComposeDialog } from '@/features/inbox/compose/ComposeDialog'
import { useNow } from '@/hooks/useNow'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import { EMAIL_LABEL, type ComposeDraft, type EmailLabel, type EmailThread } from '@/types/inbox'
import { isView, LABELS, type View } from './views'
import { FolderRail, type RailCounts } from './FolderRail'
import { ThreadList, type ListFilters } from './ThreadList'
import { ThreadView } from './ThreadView'
import { TopActions } from './TopActions'
import { suggestReplies } from './replies'

interface ComposeState {
  open: boolean
  draft?: Partial<ComposeDraft>
  clientId?: string
}

function inView(t: EmailThread, view: View, now: Date): boolean {
  switch (view) {
    case 'inbox':
      return t.folder === 'inbox'
    case 'starred':
      return t.starred && t.folder !== 'drafts'
    case 'sent':
      return t.folder !== 'drafts' && t.messages.some((m) => m.outgoing)
    case 'needs-reply':
      return !!replyDue(t, now)
    case 'overdue':
      return !!replyDue(t, now)?.overdue
    default:
      return t.folder === view
  }
}

function matchesQuery(t: EmailThread, q: string, customers: Map<string, Client>) {
  if (!q) return true
  const needle = q.toLowerCase()
  const cid = clientIdOf(t)
  const hay = [t.subject, cid ? customers.get(cid)?.name : '', ...t.messages.flatMap((m) => [m.from.name, m.from.email, m.body, ...m.to.map((p) => p.name)])].join(' ').toLowerCase()
  return hay.includes(needle)
}

/** The RM's Gmail, with every thread tied to the customer it is about */
export function Inbox() {
  const now = useNow()
  // Height of the pinned top actions, so the mail panes fit exactly below them when scrolled up
  const pinRef = useRef<HTMLDivElement>(null)
  const [pinH, setPinH] = useState(0)
  useEffect(() => {
    const el = pinRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setPinH(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  })
  const [params, setParams] = useSearchParams()
  const view: View = isView(params.get('folder')) ? (params.get('folder') as View) : 'inbox'
  const labelParam = params.get('label')
  const label = labelParam && (LABELS as string[]).includes(labelParam) ? (labelParam as EmailLabel) : null
  const clientFilter = params.get('client')
  const threadId = params.get('thread')

  const [threads, setThreads] = useState<EmailThread[] | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [customers, setCustomers] = useState(() => new Map(myCustomers().map((c) => [c.id, c])))
  const [filters, setFilters] = useState<ListFilters>({ query: '', unreadOnly: false })
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [compose, setCompose] = useState<ComposeState>({ open: false })
  const [leadOpen, setLeadOpen] = useState(false)
  const [pickFor, setPickFor] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    getThreads()
      .then((t) => {
        if (!live) return
        setThreads(t)
        setError(false)
      })
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [attempt])

  // Changes made here, in compose or elsewhere re-read the mailbox straight away
  useEffect(() => subscribeInbox(() => setThreads(inboxThreads(new Date()))), [])
  useEffect(
    () =>
      subscribeCustomers(() => {
        setCustomers(new Map(myCustomers().map((c) => [c.id, c])))
        setThreads(inboxThreads(new Date()))
      }),
    [],
  )

  const setParam = useCallback(
    (patch: Record<string, string | null>) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [k, v] of Object.entries(patch)) {
            if (v === null) next.delete(k)
            else next.set(k, v)
          }
          return next
        },
        { replace: false },
      )
    },
    [setParams],
  )

  const byId = useMemo(() => new Map((threads ?? []).map((t) => [t.id, t])), [threads])
  const selected = threadId ? byId.get(threadId) : undefined
  const selectedClientId = selected ? clientIdOf(selected) : undefined
  const selectedClient = selectedClientId ? customers.get(selectedClientId) : undefined

  // Opening a thread marks it read
  useEffect(() => {
    if (selected?.unread) void markRead([selected.id])
  }, [selected])

  const visible = useMemo(
    () =>
      (threads ?? []).filter(
        (t) =>
          // A label or client shows all their mail, as a Gmail label does
          (label || clientFilter ? t.folder !== 'drafts' : inView(t, view, now)) &&
          (!label || t.labels.includes(label)) &&
          (!clientFilter || clientIdOf(t) === clientFilter) &&
          (!filters.unreadOnly || t.unread) &&
          matchesQuery(t, filters.query.trim(), customers),
      ),
    [threads, view, label, clientFilter, filters, customers, now],
  )

  const counts: RailCounts = useMemo(() => {
    const all = threads ?? []
    const inbox = all.filter((t) => t.folder === 'inbox')
    const labels: RailCounts['labels'] = {}
    for (const l of LABELS) {
      const n = inbox.filter((t) => t.labels.includes(l)).length
      if (n) labels[l] = n
    }
    const unreadBy = new Map<string, number>()
    for (const t of inbox) {
      const cid = clientIdOf(t)
      if (t.unread && cid && customers.has(cid)) unreadBy.set(cid, (unreadBy.get(cid) ?? 0) + 1)
    }
    return {
      folders: {
        inbox: inbox.filter((t) => t.unread).length,
        starred: all.filter((t) => t.starred && t.folder !== 'drafts').length,
        snoozed: all.filter((t) => t.folder === 'snoozed').length,
        drafts: all.filter((t) => t.folder === 'drafts').length,
      },
      smart: { 'needs-reply': all.filter((t) => replyDue(t, now)).length, overdue: all.filter((t) => replyDue(t, now)?.overdue).length },
      labels,
      clients: [...unreadBy.entries()]
        .map(([id, unread]) => ({ id, name: customers.get(id)!.name, unread }))
        .sort((a, b) => b.unread - a.unread || a.name.localeCompare(b.name))
        .slice(0, 8),
    }
  }, [threads, customers, now])

  const actions = useMemo(() => (threads ? emailActions(threads, now) : []), [threads, now])

  const openThread = (id: string) => setParam({ thread: id })
  const changeView = (v: View) => {
    setChecked(new Set())
    setParam({ folder: v === 'inbox' ? null : v, label: null, client: null, thread: null })
  }

  const openCompose = (draft?: Partial<ComposeDraft>, clientId?: string) => setCompose({ open: true, draft, clientId })
  const replyWithSuggestion = (t: EmailThread) => {
    const cid = clientIdOf(t)
    const s = suggestReplies(t, cid ? customers.get(cid) : undefined, now)[0]
    openThread(t.id)
    openCompose(s?.draft)
  }
  const addLeadFrom = (t: EmailThread) => {
    openThread(t.id)
    const p = counterpart(t)
    toast.info(`Adding ${p.name} as a lead. Their email: ${p.email}`)
    setLeadOpen(true)
  }

  const bulk = async (op: 'archive' | 'inbox' | 'read' | 'unread' | 'star') => {
    const ids = [...checked]
    if (!ids.length) return
    try {
      if (op === 'archive') await archiveThreads(ids)
      if (op === 'inbox') await moveToInbox(ids)
      if (op === 'read') await markRead(ids, true)
      if (op === 'unread') await markRead(ids, false)
      if (op === 'star') await setStarred(ids, true)
      const n = `${ids.length} ${ids.length === 1 ? 'conversation' : 'conversations'}`
      toast.success(op === 'archive' ? `Archived ${n}.` : op === 'inbox' ? `Moved ${n} to the inbox.` : op === 'star' ? `Starred ${n}.` : `Marked ${n} as ${op}.`)
      setChecked(new Set())
    } catch {
      toast.error('Couldn’t update those emails. Try again.')
    }
  }

  const pickClient = async (c: Client) => {
    if (!pickFor) return
    try {
      await confirmClient(pickFor, c.id)
      toast.success(`Linked to ${c.name}.`)
      setPickFor(null)
    } catch {
      toast.error('Couldn’t save. Try again.')
    }
  }

  const editDraft = (t: EmailThread) => {
    const m = t.messages[t.messages.length - 1]
    openCompose({ id: t.id, to: m?.to ?? [], cc: m?.cc, subject: t.subject, body: m?.body ?? '', attachments: m?.attachments ?? [] })
  }

  return (
    <div className="mx-auto flex max-w-[1680px] flex-col gap-4">
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Inbox</h1>
          <p className="mt-1 text-sm text-muted-foreground">Your Gmail, with each email tied to the customer it’s about and what it asks you to do.</p>
        </div>
        <Button onClick={() => openCompose()} className="lg:hidden">
          <SquarePen />
          Compose
        </Button>
      </div>

      {/* Only the top actions stay pinned under the top bar; the mail panes scroll with the page and each pane scrolls on its own */}
      {threads && (
        <div ref={pinRef} className="sticky top-16 z-20 -mx-1 bg-background px-1 py-2">
          <TopActions actions={actions} threads={byId} now={now} onOpen={openThread} onReply={replyWithSuggestion} onAddLead={addLeadFrom} />
        </div>
      )}

      <div className="flex min-h-[32rem] overflow-hidden rounded-xl border bg-card lg:h-(--panes-h) lg:min-h-[22rem]" style={{ ['--panes-h' as string]: `calc(100svh - 4rem - ${pinH}px - 2rem)` }}>
        <FolderRail
          className="hidden w-52 shrink-0 border-r lg:flex"
          view={view}
          label={label}
          clientId={clientFilter}
          counts={counts}
          onView={changeView}
          onLabel={(l) => setParam({ label: l, thread: null })}
          onClient={(id) => setParam({ client: id, thread: null })}
          onCompose={() => openCompose()}
        />
        <ThreadList
          className={cn('w-full shrink-0 lg:w-80 lg:border-r xl:w-96', selected && 'hidden lg:flex')}
          threads={visible}
          loading={!threads && !error}
          error={error}
          onRetry={() => {
            setError(false)
            setAttempt((a) => a + 1)
          }}
          view={view}
          label={label}
          client={clientFilter ? customers.get(clientFilter) : undefined}
          filters={filters}
          onFilters={setFilters}
          onView={changeView}
          onLabel={(l) => setParam({ label: l, thread: null })}
          onClearClient={() => setParam({ client: null })}
          selectedId={threadId}
          onOpen={openThread}
          checked={checked}
          onCheck={(ids, on) =>
            setChecked((prev) => {
              const next = new Set(prev)
              for (const id of ids) {
                if (on) next.add(id)
                else next.delete(id)
              }
              return next
            })
          }
          onBulk={bulk}
          customers={customers}
          now={now}
        />
        <div className={cn('min-w-0 flex-1 flex-col', selected ? 'flex' : 'hidden lg:flex')}>
          {selected ? (
            <ThreadView
              key={selected.id}
              thread={selected}
              client={selectedClient}
              now={now}
              onBack={() => setParam({ thread: null })}
              onCompose={(d) => openCompose(d, selectedClientId)}
              onChangeClient={() => setPickFor(selected.id)}
              onAddLead={() => addLeadFrom(selected)}
              onEditDraft={() => editDraft(selected)}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-sm text-muted-foreground">
              <MailOpen className="size-8" aria-hidden />
              {threadId && threads ? <p>That email isn’t here any more. It may have been deleted.</p> : <p>Pick an email to read it.{label ? ` Showing ${EMAIL_LABEL[label].toLowerCase()}.` : ''}</p>}
            </div>
          )}
        </div>
      </div>

      <ComposeDialog
        open={compose.open}
        draft={compose.draft}
        clientId={compose.clientId}
        onClose={() => setCompose({ open: false })}
        onSent={() => notifyInbox()}
      />
      <AddLeadDialog open={leadOpen} onOpenChange={setLeadOpen} />
      <Dialog open={!!pickFor} onOpenChange={(o) => !o && setPickFor(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Which client is this email about?</DialogTitle>
            <DialogDescription>The email, its actions and nudges will be linked to the client you pick.</DialogDescription>
          </DialogHeader>
          {pickFor && <ClientPicker onPick={pickClient} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}
