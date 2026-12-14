import { Archive, Inbox as InboxIcon, MailOpen, Mail, Paperclip, Search, Star, X } from 'lucide-react'
import { clientIdOf, counterpart, replyDue } from '@/api/inbox'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import { EMAIL_LABEL, type EmailLabel, type EmailThread } from '@/types/inbox'
import { DueChip, LabelChip } from './bits'
import { FOLDERS, LABELS, SMART_LABEL, shortWhen, viewLabel, type SmartView, type View } from './views'

export interface ListFilters {
  query: string
  unreadOnly: boolean
}

const snippet = (t: EmailThread) => {
  const last = t.messages[t.messages.length - 1]
  return last ? last.body.replace(/\s+/g, ' ').slice(0, 140) : ''
}

/** The middle column: search, filters, bulk actions and the threads */
export function ThreadList({
  threads,
  loading,
  error,
  onRetry,
  view,
  label,
  client,
  filters,
  onFilters,
  onView,
  onLabel,
  onClearClient,
  selectedId,
  onOpen,
  checked,
  onCheck,
  onBulk,
  customers,
  now,
  className,
}: {
  threads: EmailThread[]
  loading: boolean
  error: boolean
  onRetry: () => void
  view: View
  label: EmailLabel | null
  client: Client | undefined
  filters: ListFilters
  onFilters: (f: ListFilters) => void
  onView: (v: View) => void
  onLabel: (l: EmailLabel | null) => void
  onClearClient: () => void
  selectedId: string | null
  onOpen: (id: string) => void
  checked: Set<string>
  onCheck: (ids: string[], on: boolean) => void
  onBulk: (op: 'archive' | 'inbox' | 'read' | 'unread' | 'star') => void
  customers: Map<string, Client>
  now: Date
  className?: string
}) {
  const allChecked = threads.length > 0 && threads.every((t) => checked.has(t.id))
  const someChecked = checked.size > 0

  return (
    <section aria-label={viewLabel(view)} className={cn('flex min-h-0 flex-col', className)}>
      <div className="space-y-2 border-b p-3">
        {/* Below desktop width the folder rail is hidden; pick the folder here */}
        <div className="flex gap-2 lg:hidden">
          <Select value={view} onValueChange={(v) => onView(v as View)}>
            <SelectTrigger className="w-40" aria-label="Folder">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FOLDERS.map((f) => (
                <SelectItem key={f} value={f}>
                  {viewLabel(f)}
                </SelectItem>
              ))}
              {(Object.keys(SMART_LABEL) as SmartView[]).map((s) => (
                <SelectItem key={s} value={s}>
                  {SMART_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={filters.query} onChange={(e) => onFilters({ ...filters, query: e.target.value })} placeholder="Search mail, people or clients" className="pl-8" aria-label="Search mail" />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onFilters({ ...filters, unreadOnly: !filters.unreadOnly })}
            aria-pressed={filters.unreadOnly}
            className={cn('h-7 rounded-full border px-3 text-xs', filters.unreadOnly ? 'border-brand-700 bg-brand-700 text-primary-foreground' : 'hover:bg-muted')}
          >
            Unread
          </button>
          <Select value={label ?? 'all'} onValueChange={(v) => onLabel(v === 'all' ? null : (v as EmailLabel))}>
            <SelectTrigger size="sm" className="h-7 w-auto text-xs" aria-label="Filter by label">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All labels</SelectItem>
              {LABELS.map((l) => (
                <SelectItem key={l} value={l}>
                  {EMAIL_LABEL[l]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {client && (
            <span className="inline-flex h-7 items-center gap-1 rounded-full bg-accent pr-1 pl-3 text-xs text-accent-foreground">
              {client.name}
              <button type="button" onClick={onClearClient} className="rounded-full p-0.5 hover:bg-muted" aria-label={`Stop filtering by ${client.name}`}>
                <X className="size-3" />
              </button>
            </span>
          )}
        </div>
      </div>

      {/* Bulk actions on the threads ticked */}
      <div className="flex h-10 items-center gap-1 border-b px-3">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={allChecked}
          ref={(el) => {
            if (el) el.indeterminate = someChecked && !allChecked
          }}
          onChange={() => onCheck(threads.map((t) => t.id), !allChecked)}
          aria-label="Select all"
          disabled={threads.length === 0}
        />
        {someChecked ? (
          <>
            <span className="ml-2 text-xs text-muted-foreground tabular-nums">{checked.size} selected</span>
            <div className="ml-auto flex items-center gap-0.5">
              {view === 'archived' ? (
                <Button size="icon-sm" variant="ghost" onClick={() => onBulk('inbox')} aria-label="Move to inbox" title="Move to inbox">
                  <InboxIcon />
                </Button>
              ) : (
                <Button size="icon-sm" variant="ghost" onClick={() => onBulk('archive')} aria-label="Archive" title="Archive">
                  <Archive />
                </Button>
              )}
              <Button size="icon-sm" variant="ghost" onClick={() => onBulk('read')} aria-label="Mark as read" title="Mark as read">
                <MailOpen />
              </Button>
              <Button size="icon-sm" variant="ghost" onClick={() => onBulk('unread')} aria-label="Mark as unread" title="Mark as unread">
                <Mail />
              </Button>
              <Button size="icon-sm" variant="ghost" onClick={() => onBulk('star')} aria-label="Star" title="Star">
                <Star />
              </Button>
            </div>
          </>
        ) : (
          <span className="ml-2 text-xs text-muted-foreground tabular-nums">
            {loading ? 'Loading…' : `${threads.length} ${threads.length === 1 ? 'conversation' : 'conversations'}`}
          </span>
        )}
      </div>

      <div className="min-h-0 flex-1 lg:overflow-y-auto lg:overscroll-contain">
        {error ? (
          <div className="p-6 text-center text-sm">
            <p className="text-destructive">Couldn’t load your mail.</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
              Try again
            </Button>
          </div>
        ) : loading ? (
          <div className="space-y-px" aria-busy="true" aria-label="Loading mail">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="space-y-2 px-4 py-3">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-full" />
              </div>
            ))}
          </div>
        ) : threads.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-muted-foreground">
            {filters.query || filters.unreadOnly || label || client ? 'No mail matches these filters.' : view === 'inbox' ? 'You’re all caught up.' : `Nothing in ${viewLabel(view)}.`}
          </p>
        ) : (
          <ul className="divide-y">
            {threads.map((t) => (
              <Row key={t.id} t={t} active={t.id === selectedId} checked={checked.has(t.id)} onCheck={(on) => onCheck([t.id], on)} onOpen={() => onOpen(t.id)} customers={customers} now={now} />
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function Row({ t, active, checked, onCheck, onOpen, customers, now }: { t: EmailThread; active: boolean; checked: boolean; onCheck: (on: boolean) => void; onOpen: () => void; customers: Map<string, Client>; now: Date }) {
  const last = t.messages[t.messages.length - 1]
  const who = counterpart(t)
  const cid = clientIdOf(t)
  const c = cid ? customers.get(cid) : undefined
  const due = replyDue(t, now)
  const attachments = t.messages.some((m) => m.attachments?.length)
  const sentByRm = t.messages.every((m) => m.outgoing)
  const labels = t.labels

  return (
    <li className={cn('relative flex gap-2.5 px-3 py-2.5', active ? 'bg-accent' : 'hover:bg-muted/60', t.unread && !active && 'bg-background')}>
      <div className="flex flex-col items-center gap-1.5 pt-0.5">
        <input type="checkbox" className="size-4 accent-primary" checked={checked} onChange={(e) => onCheck(e.target.checked)} aria-label={`Select “${t.subject}”`} />
        {t.starred && <Star className="size-3.5 fill-caution-600 text-caution-600" aria-label="Starred" />}
      </div>
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left" aria-current={active ? 'true' : undefined}>
        <div className="flex items-baseline gap-2">
          {t.unread && <span className="size-2 shrink-0 self-center rounded-full bg-primary" aria-label="Unread" />}
          <span className={cn('min-w-0 flex-1 truncate text-sm', t.unread ? 'font-semibold' : 'text-foreground')}>
            {t.folder === 'drafts' ? <span className="text-destructive">Draft</span> : sentByRm ? `To: ${who.name}` : who.name}
            {t.messages.length > 1 && <span className="ml-1 text-xs font-normal text-muted-foreground tabular-nums">{t.messages.length}</span>}
          </span>
          {attachments && <Paperclip className="size-3.5 shrink-0 text-muted-foreground" aria-label="Has attachments" />}
          <span className={cn('shrink-0 text-xs tabular-nums', t.unread ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{last ? shortWhen(last.at, now) : ''}</span>
        </div>
        <p className={cn('truncate text-sm', t.unread ? 'font-semibold' : '')}>{t.subject}</p>
        <p className="truncate text-xs text-muted-foreground">{snippet(t)}</p>
        {(c || labels.length > 0 || due) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {c && (
              <span className="inline-flex h-5 max-w-40 items-center truncate rounded-full border px-2 text-xs" title={t.confirmedClientId ? 'Confirmed by you' : t.match.reason}>
                {c.name}
                {!t.confirmedClientId && t.match.confidence === 'likely' && <span className="ml-0.5 text-muted-foreground">?</span>}
              </span>
            )}
            {labels.slice(0, 2).map((l) => (
              <LabelChip key={l} label={l} />
            ))}
            {labels.length > 2 && <span className="text-xs text-muted-foreground">+{labels.length - 2}</span>}
            {due && <DueChip due={due} now={now} />}
          </div>
        )}
      </button>
    </li>
  )
}
