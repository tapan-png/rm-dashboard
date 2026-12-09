import { useState } from 'react'
import { addDays, format, isAfter, parseISO, subDays } from 'date-fns'
import { Check, FileText, Loader2, MessageCircle, Plus, Smartphone, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { eventsBetween } from '@/api/calendar'
import { meetingNotesOf, reportsOf, saveMeetingNote, setActionItemDone } from '@/api/customers'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import type { ClientCtx } from './Client360'
import { Empty, Section } from './bits'
import { FEATURE_ORDER, FEATURES, itemLabel, itemPath, type ActionItem, type Feature, type MeetingNote } from './meetings'

const MODE_LABEL = { call: 'Phone call', video: 'Video call', 'in-person': 'In person' } as const

/**
 * Meetings with the summary and to-dos the client sees on the RM page in their
 * app, beside a preview of that page.
 */
export function MeetingNotesSection({ client, now }: ClientCtx) {
  const [editing, setEditing] = useState<MeetingNote | null>(null)
  const [, setVersion] = useState(0)
  const notes = meetingNotesOf(client.id)
  const events = eventsBetween(subDays(now, 90), addDays(now, 30)).filter((e) => e.clientId === client.id)
  const past = events.filter((e) => !isAfter(parseISO(e.start), now))
  const next = events.filter((e) => isAfter(parseISO(e.start), now)).sort((a, b) => a.start.localeCompare(b.start))[0]
  const first = client.name.split(' ')[0]

  // Every past meeting, with its notes if written, plus calls logged without a calendar entry
  const rows: MeetingNote[] = [
    ...past.map(
      (e) =>
        notes.find((n) => n.eventId === e.id) ?? {
          id: `mn-${e.id}`,
          clientId: client.id,
          eventId: e.id,
          title: e.title,
          at: e.start,
          mode: e.mode ?? 'call',
          summary: '',
          items: [],
          updatedAt: '',
        },
    ),
    ...notes.filter((n) => !n.eventId),
  ].sort((a, b) => b.at.localeCompare(a.at))

  const newCall = (): MeetingNote => ({ id: `mn-${crypto.randomUUID().slice(0, 8)}`, clientId: client.id, title: 'Phone call', at: new Date().toISOString(), mode: 'call', summary: '', items: [], updatedAt: '' })

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <Section
        title="Meeting notes for the app"
        description={`After each meeting, write a short summary and the to-dos. Once shared, ${first} sees them on your page in the Billions app.`}
        action={
          <Button size="sm" variant="outline" onClick={() => setEditing(newCall())}>
            <Plus />
            Notes for a call
          </Button>
        }
      >
        {rows.length === 0 ? (
          <Empty>No meetings in the last 90 days. Use “Notes for a call” after you speak.</Empty>
        ) : (
          <ul className="divide-y">
            {rows.map((m) => {
              const open = m.items.filter((i) => i.status === 'open' && i.owner === 'client').length
              return (
                <li key={m.id} className="flex flex-wrap items-center gap-3 py-2.5 first:pt-0">
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="font-medium">{m.title}</span>
                    <span className="block text-xs text-muted-foreground">
                      {format(parseISO(m.at), 'd MMM yyyy, h:mm a')} · {MODE_LABEL[m.mode]}
                    </span>
                  </span>
                  {m.sharedAt ? (
                    <Badge variant="secondary" className="bg-positive-100 font-normal text-positive-900">
                      In their app{open ? ` · ${open} open` : ''}
                    </Badge>
                  ) : m.summary || m.items.length ? (
                    <Badge variant="secondary" className="font-normal">
                      Draft
                    </Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">No notes yet</span>
                  )}
                  <Button size="sm" variant={m.summary || m.items.length ? 'ghost' : 'outline'} onClick={() => setEditing(m)}>
                    {m.summary || m.items.length ? 'Edit notes' : 'Write notes'}
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
      </Section>

      <AppPreview client={client} notes={notes.filter((n) => n.sharedAt)} next={next ? { at: next.start, mode: next.mode ?? 'call', title: next.title } : undefined} onToggle={() => setVersion((v) => v + 1)} />

      {editing && (
        <NotesDialog
          client={client}
          note={editing}
          onClose={() => {
            setEditing(null)
            setVersion((v) => v + 1)
          }}
        />
      )}
    </div>
  )
}

/** The RM page in the client's app, as they'd see it */
function AppPreview({ client, notes, next, onToggle }: { client: Client; notes: MeetingNote[]; next?: { at: string; mode: string; title: string }; onToggle: () => void }) {
  const { profile: rm } = useAuth()
  const [tab, setTab] = useState<'meetings' | 'documents'>('meetings')
  const docs = reportsOf(client.id).filter((r) => r.sharedAt)
  const rmFirst = rm.name.split(' ')[0]
  return (
    <section className="h-fit rounded-[1.5rem] border-4 border-ink-900/80 bg-card p-4 text-sm shadow-sm" aria-label="Preview of the client's app">
      <p className="mb-3 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Smartphone className="size-3.5" />
        {client.name.split(' ')[0]}’s app · your page
      </p>
      <div className="flex items-center gap-3">
        <span className="flex size-12 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-800">{rm.name.split(' ').map((p) => p[0]).join('')}</span>
        <span className="min-w-0">
          <span className="block font-medium">{rm.name}</span>
          <span className="block text-xs text-muted-foreground">{rm.designation}</span>
        </span>
      </div>
      <div className="mt-3 flex gap-2">
        <span className="inline-flex h-7 items-center gap-1 rounded-full border px-3 text-xs">
          <MessageCircle className="size-3.5" />
          WhatsApp
        </span>
        <span className="inline-flex h-7 items-center rounded-full border px-3 text-xs">Email</span>
      </div>
      <div className="mt-3 rounded-lg bg-muted/60 p-3 text-xs">
        {next ? (
          <>
            <p className="font-medium">Next meeting</p>
            <p>
              {format(parseISO(next.at), 'EEE d MMM, h:mm a')} · {next.mode === 'video' ? 'Video call' : next.mode === 'in-person' ? 'In person' : 'Phone call'}
            </p>
            <p className="text-muted-foreground">To discuss: {next.title}</p>
          </>
        ) : (
          <>
            <p className="font-medium">No meeting booked</p>
            <p className="text-muted-foreground">Book a time to catch up with {rmFirst}.</p>
          </>
        )}
      </div>
      <div className="mt-3 flex border-b text-xs">
        {(['meetings', 'documents'] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={cn('-mb-px border-b-2 px-2 py-1.5', tab === t ? 'border-brand-700 font-medium' : 'border-transparent text-muted-foreground')}>
            {t === 'meetings' ? `Meetings (${notes.length})` : `Documents (${docs.length})`}
          </button>
        ))}
      </div>
      {tab === 'meetings' ? (
        notes.length === 0 ? (
          <p className="py-4 text-xs text-muted-foreground">No meetings yet. After each meeting, {rmFirst} adds a short summary and the action items here.</p>
        ) : (
          <ul className="mt-2 space-y-3">
            {notes.map((n) => (
              <li key={n.id} className="rounded-lg border p-2.5">
                <p className="text-xs font-medium">
                  {n.title} · {format(parseISO(n.at), 'd MMM')}
                </p>
                {n.summary && <p className="mt-1 text-xs whitespace-pre-line">{n.summary}</p>}
                {n.items.length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {n.items.map((i) => (
                      <li key={i.id} className="flex items-start gap-2 text-xs">
                        <button
                          type="button"
                          title={i.owner === 'client' ? 'Demo: tick it as the client would' : undefined}
                          disabled={i.owner !== 'client'}
                          onClick={async () => {
                            await setActionItemDone(n.id, i.id, i.status !== 'done')
                            onToggle()
                          }}
                          className={cn('mt-0.5 flex size-3.5 shrink-0 items-center justify-center rounded-sm border', i.status === 'done' && 'border-positive-700 bg-positive-700 text-primary-foreground')}
                          aria-label={i.status === 'done' ? 'Mark as open' : 'Mark as done'}
                        >
                          {i.status === 'done' && <Check className="size-2.5" />}
                        </button>
                        <span className={cn('min-w-0 flex-1', i.status === 'done' && 'text-muted-foreground line-through')}>{itemLabel(i)}</span>
                        <span className={cn('rounded px-1 text-xs', i.owner === 'client' ? 'bg-brand-100 text-brand-800' : 'bg-muted')}>{i.owner === 'client' ? 'You' : rmFirst}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )
      ) : docs.length === 0 ? (
        <p className="py-4 text-xs text-muted-foreground">{rmFirst} shares reports and reading here.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center gap-2 text-xs">
              <FileText className="size-4 text-negative-700" />
              <span className="min-w-0 flex-1">
                {d.title}
                <span className="block text-muted-foreground">Report · {format(parseISO(d.sharedAt!), 'd MMM')}</span>
              </span>
              <span className="rounded bg-brand-100 px-1 text-xs text-brand-800">New</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function NotesDialog({ client, note, onClose }: { client: Client; note: MeetingNote; onClose: () => void }) {
  const [summary, setSummary] = useState(note.summary)
  const [items, setItems] = useState<ActionItem[]>(note.items)
  const [title, setTitle] = useState(note.title)
  const [saving, setSaving] = useState<'draft' | 'share' | null>(null)
  const first = client.name.split(' ')[0]

  const add = (owner: ActionItem['owner']) =>
    setItems((l) => [...l, { id: crypto.randomUUID().slice(0, 8), owner, feature: owner === 'client' ? 'invest' : undefined, action: owner === 'client' ? 'interest' : undefined, text: '', status: 'open' }])
  const set = (id: string, patch: Partial<ActionItem>) => setItems((l) => l.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  const incomplete = items.some((i) => (i.owner === 'rm' ? !i.text.trim() : !i.action || (FEATURES[i.feature!].actions.find((a) => a.id === i.action)?.products && !i.product)))
  const valid = (summary.trim() || items.length) && !incomplete

  const save = async (share: boolean) => {
    setSaving(share ? 'share' : 'draft')
    try {
      await saveMeetingNote({ ...note, title: title.trim() || note.title, summary: summary.trim(), items, sharedAt: share ? new Date().toISOString() : note.sharedAt })
      toast.success(share ? `Shared. ${first} sees the summary and to-dos on your page in the app.` : 'Saved as a draft. Only you can see it.')
      onClose()
    } catch {
      toast.error('Couldn’t save. Try again.')
      setSaving(null)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl" onFocusOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Notes for {first}’s app</DialogTitle>
          <DialogDescription>
            {format(parseISO(note.at), 'EEE d MMM yyyy, h:mm a')} · {MODE_LABEL[note.mode]}. Everything here is visible to {first} once shared.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {!note.eventId && (
            <div className="space-y-1.5">
              <Label htmlFor="mn-title">Title</Label>
              <Input id="mn-title" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="mn-summary">Message to {first}</Label>
            <Textarea id="mn-summary" rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder={`Here’s what we spoke about. Go through it when you have a minute.`} />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium">To-do list</h3>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => add('client')}>
                  <Plus />
                  For {first}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => add('rm')}>
                  <Plus />
                  For you
                </Button>
              </div>
            </div>
            {items.length === 0 ? (
              <p className="rounded-lg bg-muted/50 px-3 py-4 text-center text-xs text-muted-foreground">
                Add what {first} should do in the app (pick a feature, an action and a product), and what you’ll do.
              </p>
            ) : (
              <ul className="space-y-2">
                {items.map((i) => {
                  const actions = i.feature ? FEATURES[i.feature].actions : []
                  const action = actions.find((a) => a.id === i.action)
                  const products = action?.products?.() ?? []
                  return (
                    <li key={i.id} className="space-y-2 rounded-lg border p-2.5">
                      <div className="flex items-center gap-2">
                        <span className={cn('rounded px-1.5 py-px text-xs', i.owner === 'client' ? 'bg-brand-100 text-brand-800' : 'bg-muted')}>{i.owner === 'client' ? first : 'You'}</span>
                        {i.owner === 'client' && <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{itemPath(i)}</span>}
                        {i.owner === 'rm' && <span className="flex-1" />}
                        <Button size="icon-sm" variant="ghost" onClick={() => setItems((l) => l.filter((x) => x.id !== i.id))} aria-label="Remove to-do">
                          <Trash2 />
                        </Button>
                      </div>
                      {i.owner === 'client' ? (
                        <div className="grid gap-2 sm:grid-cols-3">
                          <Select value={i.feature} onValueChange={(v) => set(i.id, { feature: v as Feature, action: FEATURES[v as Feature].actions[0].id, product: undefined })}>
                            <SelectTrigger className="w-full" aria-label="Feature">
                              <SelectValue placeholder="Feature" />
                            </SelectTrigger>
                            <SelectContent>
                              {FEATURE_ORDER.map((f) => (
                                <SelectItem key={f} value={f}>
                                  {FEATURES[f].label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Select value={i.action} onValueChange={(v) => set(i.id, { action: v, product: undefined })}>
                            <SelectTrigger className="w-full" aria-label="Action">
                              <SelectValue placeholder="Action" />
                            </SelectTrigger>
                            <SelectContent>
                              {actions.map((a) => (
                                <SelectItem key={a.id} value={a.id}>
                                  {a.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {products.length > 0 ? (
                            <Select value={i.product} onValueChange={(v) => set(i.id, { product: v })}>
                              <SelectTrigger className="w-full" aria-label="Product">
                                <SelectValue placeholder="Product" />
                              </SelectTrigger>
                              <SelectContent>
                                {products.map((p) => (
                                  <SelectItem key={p.id} value={p.id}>
                                    {p.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <span className="self-center text-xs text-muted-foreground">No product needed</span>
                          )}
                          <Input className="sm:col-span-3" value={i.text} onChange={(e) => set(i.id, { text: e.target.value })} placeholder="Add a detail (optional), e.g. before 15 Dec" />
                        </div>
                      ) : (
                        <Input value={i.text} onChange={(e) => set(i.id, { text: e.target.value })} placeholder={`What you’ll do, e.g. Send the PMS deck`} />
                      )}
                      {i.owner === 'client' && i.action && <p className="text-xs">In the app: “{itemLabel(i)}”</p>}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => save(false)} disabled={!valid || !!saving}>
            {saving === 'draft' && <Loader2 className="animate-spin" />}
            Save draft
          </Button>
          <Button onClick={() => save(true)} disabled={!valid || !!saving}>
            {saving === 'share' ? <Loader2 className="animate-spin" /> : <Smartphone />}
            {note.sharedAt ? 'Update in their app' : 'Share to their app'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

