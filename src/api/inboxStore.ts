/**
 * The mailbox with the RM's changes applied (read, starred, archived, snoozed,
 * client confirmed), plus what was sent or drafted in compose. Kept light so
 * the sidebar can show the unread count without loading the tagging rules;
 * tagging and actions are in src/api/inbox.ts.
 */
import { parseISO } from 'date-fns'
import { readOutbox } from '@/api/compose'
import { MOCK_THREADS, type MockThread } from '@/mocks/inbox'
import type { ClientMatch, EmailLabel, Folder } from '@/types/inbox'

export const INBOX_KEYS = {
  state: 'rm-dashboard:inbox-state',
  actions: 'rm-dashboard:inbox-actions',
}

export function readKey<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function writeKey(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage unavailable: changes last until refresh
  }
  notifyInbox()
}

/* Screens that show mail re-render when something changes */
const listeners = new Set<() => void>()
export function subscribeInbox(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
/** Tell every screen showing mail to re-read it (after sending from compose, say) */
export function notifyInbox() {
  listeners.forEach((l) => l())
}

/** What the RM changed on a thread */
export interface ThreadState {
  unread?: boolean
  starred?: boolean
  folder?: Folder
  /** null clears a snooze from the mock data */
  snoozedUntil?: string | null
  confirmedClientId?: string
}

export const threadStates = () => readKey<Record<string, ThreadState>>(INBOX_KEYS.state, {})

export function patchThreads(ids: string[], patch: ThreadState) {
  const all = threadStates()
  for (const id of ids) all[id] = { ...all[id], ...patch }
  writeKey(INBOX_KEYS.state, all)
}

/** A thread before tagging; threads from compose may already carry a match */
export type BaseThread = MockThread & { match?: ClientMatch; labels?: EmailLabel[]; confirmedClientId?: string }

function applyState(t: BaseThread, st: ThreadState | undefined, now: Date): BaseThread {
  if (!st) st = {}
  let folder = st.folder ?? t.folder
  const snoozedUntil = st.snoozedUntil === null ? undefined : (st.snoozedUntil ?? t.snoozedUntil)
  let unread = st.unread ?? t.unread
  if (folder === 'snoozed' && (!snoozedUntil || parseISO(snoozedUntil) <= now)) {
    // The snooze is over: back in the inbox, unread, as Gmail does
    folder = 'inbox'
    if (st.unread === undefined) unread = true
  }
  return {
    ...t,
    folder,
    unread,
    starred: st.starred ?? t.starred,
    snoozedUntil: folder === 'snoozed' ? snoozedUntil : undefined,
    confirmedClientId: st.confirmedClientId ?? t.confirmedClientId,
  }
}

/**
 * Every thread, newest activity first. Replies sent from compose join the
 * thread they answer; new emails and drafts appear as threads of their own.
 */
export function baseThreads(now: Date): BaseThread[] {
  const states = threadStates()
  const byId = new Map<string, BaseThread>(MOCK_THREADS.map((t) => [t.id, { ...t, messages: [...t.messages] }]))
  const extra: BaseThread[] = []
  let outbox: BaseThread[] = []
  try {
    outbox = readOutbox()
  } catch {
    outbox = []
  }
  for (const o of outbox) {
    const parentId = o.folder === 'sent' ? [o.id, ...o.messages.map((m) => m.threadId)].find((id) => byId.has(id)) : undefined
    const parent = parentId ? byId.get(parentId) : undefined
    if (parent) {
      const seen = new Set(parent.messages.map((m) => m.id))
      parent.messages = [...parent.messages, ...o.messages.filter((m) => !seen.has(m.id))].sort((a, b) => a.at.localeCompare(b.at))
    } else extra.push(o)
  }
  return [...byId.values(), ...extra]
    .map((t) => applyState(t, states[t.id], now))
    .sort((a, b) => lastAt(b).localeCompare(lastAt(a)))
}

export const lastAt = (t: { messages: { at: string }[] }) => t.messages[t.messages.length - 1]?.at ?? ''

/** Unread threads in the Inbox folder, for the sidebar badge */
export const unreadInboxCount = (now: Date) => baseThreads(now).filter((t) => t.folder === 'inbox' && t.unread).length
