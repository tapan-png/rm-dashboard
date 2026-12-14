/**
 * Compose: templates, nudges, compliance checks, drafts and sending (mocked).
 * CONTRACT used by the inbox view: readOutbox() returns sent emails and
 * drafts as threads (folder 'sent' or 'drafts'), newest first.
 *
 * Everything the RM sends or saves is kept in localStorage under
 * `rm-dashboard:inbox-outbox`. A reply keeps the thread it answers as its
 * threadId (and its outbox thread uses that id), so the inbox can append it
 * to the conversation. Emails scheduled with "Send later" sit in Drafts until
 * their time, then show as sent.
 */
import { addDays, parseISO } from 'date-fns'
import { getProfile } from '@/api/auth'
import type { ComposeDraft, EmailLabel, EmailMessage, EmailThread } from '@/types/inbox'

export const OUTBOX_KEY = 'rm-dashboard:inbox-outbox'

const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

export interface OutboxEntry {
  id: string
  kind: 'sent' | 'draft'
  draft: ComposeDraft
  /** When it was sent or last saved, ISO */
  at: string
  /** "Send later": when it goes, ISO. Stays in Drafts until then. */
  scheduledFor?: string
  /** Remind the RM if no reply comes in this many days */
  remindAfterDays?: number
  /** Sent as part of a bulk send */
  batchId?: string
}

function readAll(): OutboxEntry[] {
  try {
    const raw = localStorage.getItem(OUTBOX_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as OutboxEntry[]) : []
  } catch {
    return []
  }
}

function writeAll(list: OutboxEntry[]) {
  try {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(list))
  } catch {
    // Storage full or blocked: the change lasts until the page is refreshed
  }
  listeners.forEach((l) => l())
}

const listeners = new Set<() => void>()
/** Re-render when the outbox changes (sends, drafts) */
export function subscribeOutbox(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** A scheduled email whose time has come counts as sent */
const isSent = (e: OutboxEntry, now: Date) => e.kind === 'sent' && (!e.scheduledFor || parseISO(e.scheduledFor) <= now)
const sentAt = (e: OutboxEntry) => e.scheduledFor ?? e.at

const LABEL_BY_TEMPLATE: Record<string, EmailLabel> = {
  'proposal-follow-up': 'proposal',
  'kyc-reminder': 'kyc',
  'meeting-confirmation': 'meeting',
  'statement-enclosed': 'statement',
  'quarterly-review': 'meeting',
  'market-update': 'market-query',
  'fd-maturing': 'investment',
}

function toMessage(e: OutboxEntry, threadId: string, at: string): EmailMessage {
  const me = getProfile()
  return {
    id: e.id,
    threadId,
    from: { name: me.name, email: me.email },
    to: e.draft.to.map((r) => ({ name: r.name, email: r.email })),
    cc: e.draft.cc?.length ? e.draft.cc : undefined,
    at,
    subject: e.draft.subject,
    body: e.draft.body,
    attachments: e.draft.attachments.length ? e.draft.attachments : undefined,
    outgoing: true,
  }
}

/** Sent emails and drafts as threads, newest first */
export function readOutbox(): EmailThread[] {
  const now = new Date()
  const all = readAll()
  const threads = new Map<string, EmailThread>()
  for (const e of [...all].sort((a, b) => sentAt(a).localeCompare(sentAt(b)))) {
    const sent = isSent(e, now)
    const clientId = e.draft.to.find((r) => r.clientId)?.clientId
    const label = e.draft.templateId ? LABEL_BY_TEMPLATE[e.draft.templateId] : undefined
    // Sent replies share the thread they answer; drafts and new emails get their own
    const threadId = sent ? (e.draft.threadId ?? e.id) : e.id
    const msg = toMessage(e, e.draft.threadId ?? threadId, sent ? sentAt(e) : e.at)
    const existing = threads.get(threadId)
    if (existing) {
      existing.messages.push(msg)
      continue
    }
    threads.set(threadId, {
      id: threadId,
      subject: e.draft.subject || '(no subject)',
      messages: [msg],
      folder: sent ? 'sent' : 'drafts',
      unread: false,
      starred: false,
      labels: label ? [label] : [],
      match: clientId ? { clientId, confidence: 'exact', reason: 'Recipient address' } : { confidence: 'none', reason: 'No client among the recipients' },
      confirmedClientId: clientId,
    })
  }
  const last = (t: EmailThread) => t.messages[t.messages.length - 1].at
  return [...threads.values()].sort((a, b) => last(b).localeCompare(last(a)))
}

/** The stored entry behind an outbox thread or message, for "Send later" notes and reminders */
export function outboxEntry(id: string): OutboxEntry | undefined {
  return readAll().find((e) => e.id === id)
}

/** A plain-language note for a draft or sent email: "Scheduled for …", "Reminder on …" */
export function outboxNote(id: string): string | undefined {
  const e = outboxEntry(id)
  if (!e) return undefined
  const fmt = (iso: string) => parseISO(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  if (e.kind === 'sent' && e.scheduledFor && parseISO(e.scheduledFor) > new Date()) return `Scheduled to send ${fmt(e.scheduledFor)}`
  if (e.kind === 'sent' && e.remindAfterDays) return `Reminder ${fmt(addDays(parseISO(sentAt(e)), e.remindAfterDays).toISOString())} if no reply`
  return undefined
}

/** A saved draft, to reopen in compose */
export function readDraft(id: string): (ComposeDraft & { scheduledFor?: string; remindAfterDays?: number }) | undefined {
  const e = outboxEntry(id)
  return e ? { ...e.draft, id: e.id, scheduledFor: e.scheduledFor, remindAfterDays: e.remindAfterDays } : undefined
}

/** Sent emails with "remind me" set whose time has come; the inbox can drop any that got a reply */
export function followUpsDue(now = new Date()): { id: string; threadId: string; subject: string; dueAt: string; to: ComposeDraft['to'] }[] {
  return readAll()
    .filter((e) => isSent(e, now) && e.remindAfterDays)
    .map((e) => ({ id: e.id, threadId: e.draft.threadId ?? e.id, subject: e.draft.subject, dueAt: addDays(parseISO(sentAt(e)), e.remindAfterDays!).toISOString(), to: e.draft.to }))
    .filter((f) => parseISO(f.dueAt) <= now)
}

export interface SendOptions {
  /** ISO; "Send later" */
  scheduledFor?: string
  remindAfterDays?: number
  batchId?: string
}

const newId = () => `out-${crypto.randomUUID().slice(0, 8)}`

function upsert(entry: OutboxEntry) {
  writeAll([...readAll().filter((e) => e.id !== entry.id), entry])
}

/** Sends the email (mock). A draft it came from is replaced. */
export async function sendEmail(draft: ComposeDraft, opts: SendOptions = {}): Promise<OutboxEntry> {
  await delay()
  const entry: OutboxEntry = { id: draft.id ?? newId(), kind: 'sent', draft: { ...draft, id: undefined }, at: new Date().toISOString(), ...opts }
  upsert(entry)
  return entry
}

/** Sends one email per draft (bulk send); each becomes its own thread */
export async function sendMany(drafts: ComposeDraft[], opts: Omit<SendOptions, 'batchId'> = {}): Promise<OutboxEntry[]> {
  await delay()
  const batchId = `batch-${crypto.randomUUID().slice(0, 6)}`
  const at = new Date().toISOString()
  const entries = drafts.map((d): OutboxEntry => ({ id: newId(), kind: 'sent', draft: { ...d, id: undefined, threadId: undefined }, at, batchId, ...opts }))
  writeAll([...readAll(), ...entries])
  return entries
}

/** Saves (or updates) a draft; returns its id */
export async function saveDraft(draft: ComposeDraft, opts: Pick<SendOptions, 'remindAfterDays'> = {}): Promise<OutboxEntry> {
  await delay()
  const entry: OutboxEntry = { id: draft.id ?? newId(), kind: 'draft', draft: { ...draft, id: undefined }, at: new Date().toISOString(), ...opts }
  upsert(entry)
  return entry
}

export async function deleteDraft(id: string): Promise<void> {
  await delay()
  writeAll(readAll().filter((e) => !(e.id === id && (e.kind === 'draft' || (e.scheduledFor && parseISO(e.scheduledFor) > new Date())))))
}

/** For "Reset demo data" */
export function resetOutbox() {
  try {
    localStorage.removeItem(OUTBOX_KEY)
  } catch {
    // Storage unavailable: nothing to clear
  }
  listeners.forEach((l) => l())
}
