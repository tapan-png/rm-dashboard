/**
 * Fake Gmail API for the Inbox. Each thread is tagged to the customer it is
 * about (sender address, or a mobile, folio or PAN in the text, for an exact
 * match; a name in the signature for a likely one) and labelled by what it
 * asks for. Labels turn into the RM's top actions, with a time to reply by.
 * What the RM changes is kept in localStorage (keys start rm-dashboard:inbox-).
 */
import { addHours, differenceInCalendarDays, format, parseISO } from 'date-fns'
import { holdingsOf, myCustomers, proposalsOf } from '@/api/customers'
import { BULK_SENDERS, RM } from '@/mocks/inbox'
import { FAMILY_OFFICES } from '@/mocks/clients'
import { baseProfile } from '@/mocks/profiles'
import { holdingDetail } from '@/features/client360/holdingDetail'
import { formatCompactINR } from '@/lib/format'
import { baseThreads, INBOX_KEYS, patchThreads, readKey, writeKey, type BaseThread } from '@/api/inboxStore'
import type { Client } from '@/types/client'
import type { ClientMatch, EmailAction, EmailActionKind, EmailLabel, EmailMessage, EmailThread } from '@/types/inbox'
import type { PortfolioHolding } from '@/types/portfolio'

export { subscribeInbox, notifyInbox, unreadInboxCount } from '@/api/inboxStore'

const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

const INTERNAL_DOMAIN = '@billions.example'
export const isInternal = (email: string) => email.toLowerCase().endsWith(INTERNAL_DOMAIN)
export const isBulk = (email: string) => BULK_SENDERS.includes(email.toLowerCase())

const incomingOf = (t: { messages: EmailMessage[] }) => t.messages.filter((m) => !m.outgoing)
const lastMessage = (t: { messages: EmailMessage[] }) => t.messages[t.messages.length - 1]

/** Who the thread is with: the first outside sender, or the first recipient of a sent email */
export function counterpart(t: { messages: EmailMessage[] }): { name: string; email: string } {
  const inc = incomingOf(t)[0]
  if (inc) return inc.from
  return t.messages[0]?.to[0] ?? RM
}

/* ---------- Matching a thread to a customer ---------- */

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The last few lines of a message, where people sign off */
const signatureOf = (body: string) => body.split('\n').map((l) => l.trim()).filter(Boolean).slice(-3).join('\n')

let panCache: Map<string, string> | null = null
function panIndex(customers: Client[]) {
  if (!panCache || panCache.size !== customers.length) panCache = new Map(customers.map((c) => [baseProfile(c).pan, c.id]))
  return panCache
}

export function matchThread(t: BaseThread, customers: Client[]): ClientMatch {
  const mine = new Map(customers.map((c) => [c.id, c]))
  const byEmail = new Map(customers.map((c) => [c.email.toLowerCase(), c]))
  const incoming = incomingOf(t)
  const internal = incoming.length > 0 && incoming.every((m) => isInternal(m.from.email))
  if (incoming.some((m) => isBulk(m.from.email))) return { confidence: 'none', reason: 'Newsletter' }

  // 1. The address it came from (or went to, for an email the RM started)
  const addresses = incoming.length ? incoming.map((m) => m.from.email) : t.messages.flatMap((m) => m.to.map((p) => p.email))
  for (const a of addresses) {
    const c = byEmail.get(a.toLowerCase())
    if (c) return { clientId: c.id, confidence: 'exact', reason: incoming.length ? 'Sender address' : 'Recipient address' }
    const fo = FAMILY_OFFICES.find((f) => f.contact.email.toLowerCase() === a.toLowerCase())
    if (fo && mine.has(fo.members[0])) return { clientId: fo.members[0], confidence: 'exact', reason: `${fo.name} contact` }
  }

  const text = [t.subject, ...incoming.map((m) => m.body)].join('\n')

  // 2. A registered mobile, a folio or a PAN in the text
  for (const m of text.matchAll(/\b[6-9]\d{9}\b/g)) {
    const c = customers.find((x) => x.mobile === m[0])
    if (c) return { clientId: c.id, confidence: 'exact', reason: `Mobile ${m[0]}` }
  }
  for (const m of text.matchAll(/folio\s*(?:no\.?\s*)?(\d{6,8})/gi)) {
    const h = customers.flatMap((c) => holdingsOf(c.id)).find((x) => x.account === `Folio ${m[1]}`)
    if (h) return { clientId: h.clientId, confidence: 'exact', reason: `Folio ${m[1]}` }
  }
  const pans = panIndex(customers)
  for (const m of text.matchAll(/\b[A-Z]{5}\d{4}[A-Z]\b/g)) {
    const id = pans.get(m[0])
    if (id) return { clientId: id, confidence: 'exact', reason: `PAN ${m[0]}` }
  }

  // 3. A name: in the signature for outside mail, anywhere in internal mail
  const where = internal ? text : incoming.map((m) => signatureOf(m.body)).join('\n')
  const named = customers
    .filter((c) => new RegExp(`\\b${escapeRe(c.name)}\\b`, 'i').test(where))
    .sort((a, b) => b.name.length - a.name.length)[0]
  if (named) return { clientId: named.id, confidence: 'likely', reason: internal ? 'Name in the email' : 'Name in signature' }

  return { confidence: 'none', reason: internal ? 'Internal' : 'No customer found' }
}

/* ---------- Labels ---------- */

const RULES: [EmailLabel, RegExp][] = [
  ['redemption', /\bredeem(ed)?\b|redemption (request|still)|withdraw|encash/],
  ['kyc', /\bkyc\b|pan card|aadhaar|address proof|address change|cancelled cheque|nominee|\bnri\b|residential status|documents do you need/],
  ['complaint', /complain|failed|bounced?\b|not credited|still not|disappointed|unhappy|frustrat|escalat|move my money|moving my money|close my account/],
  ['proposal', /\btp-\d{2}-\d{4}\b|proposal/],
  ['statement', /statement|capital gains|consolidated report|tax report|\bcas\b/],
  ['market-query', /market|nifty|sensex|small caps are down|correction|rate cut|\brbi\b|record high|\blrs\b|\btcs\b|should i (worry|sell)|book profits/],
  ['meeting', /\bmeet\b|meeting|catch up|sit down|call me|a call\b|video call|walkthrough|coffee|can we (talk|speak)/],
  ['investment', /bonus|want to invest|like to invest|to invest\b|invest it|start a (new )?sip|surplus|fresh money|allocation|open an account/],
]

export function labelThread(t: BaseThread, match: ClientMatch): EmailLabel[] {
  const incoming = incomingOf(t)
  if (incoming.length === 0) return []
  if (incoming.some((m) => isBulk(m.from.email))) return []
  if (incoming.every((m) => isInternal(m.from.email))) {
    const text = [t.subject, ...incoming.map((m) => m.body)].join('\n').toLowerCase()
    return RULES[3][1].test(text) ? ['internal', 'proposal'] : ['internal']
  }
  const text = [t.subject, ...incoming.map((m) => m.body)].join('\n').toLowerCase()
  const labels = RULES.filter(([, re]) => re.test(text)).map(([l]) => l)
  if (match.confidence === 'none' && /interested|referred|suggested i|enquiry|looking for|to invest|minimum/.test(text)) labels.push('lead')
  return labels
}

/* ---------- Threads ---------- */

function tag(t: BaseThread, customers: Client[]): EmailThread {
  const match = t.match?.clientId ? t.match : matchThread(t, customers)
  return { ...t, match, labels: t.labels?.length ? t.labels : labelThread(t, match) }
}

/** Every thread, tagged, newest first. Synchronous, for badges and other screens. */
export function inboxThreads(now = new Date()): EmailThread[] {
  const customers = myCustomers()
  return baseThreads(now).map((t) => tag(t, customers))
}

export async function getThreads(now = new Date()): Promise<EmailThread[]> {
  await delay()
  return inboxThreads(now)
}

/** The customer a thread is about: what the RM confirmed, else the auto match */
export const clientIdOf = (t: EmailThread) => t.confirmedClientId ?? t.match.clientId

export const threadsOfClient = (clientId: string, now = new Date()) => inboxThreads(now).filter((t) => clientIdOf(t) === clientId && t.folder !== 'drafts')

export const isBulkThread = (t: EmailThread) => incomingOf(t).some((m) => isBulk(m.from.email))
export const isInternalThread = (t: EmailThread) => t.labels.includes('internal')

/* ---------- Replies due ---------- */

/** Complaints get a reply within 4 hours, other customer emails within a day */
export const REPLY_HOURS = { complaint: 4, other: 24 }

export interface ReplyDue {
  /** When the first unanswered email arrived */
  since: Date
  due: Date
  overdue: boolean
  /** Whole days it has waited */
  days: number
}

/** When a customer or prospect email is waiting on the RM, and by when to answer */
export function replyDue(t: EmailThread, now: Date): ReplyDue | undefined {
  if (t.folder !== 'inbox' && t.folder !== 'starred') return undefined
  const last = lastMessage(t)
  if (!last || last.outgoing || isBulkThread(t) || isInternalThread(t)) return undefined
  // The first email since the RM last wrote
  let i = t.messages.length - 1
  while (i > 0 && !t.messages[i - 1].outgoing) i--
  const since = parseISO(t.messages[i].at)
  const due = addHours(since, t.labels.includes('complaint') ? REPLY_HOURS.complaint : REPLY_HOURS.other)
  return { since, due, overdue: due < now, days: differenceInCalendarDays(now, since) }
}

/** "Reply by 2:30 pm", "Reply overdue by 2 days" */
export function replyDueText(r: ReplyDue, now: Date): string {
  if (r.overdue) {
    const d = differenceInCalendarDays(now, r.due)
    return d >= 1 ? `Reply overdue by ${d} ${d === 1 ? 'day' : 'days'}` : 'Reply overdue'
  }
  return differenceInCalendarDays(r.due, now) === 0 ? `Reply by ${format(r.due, 'h:mm a')}` : `Reply by ${format(r.due, 'EEE h:mm a')}`
}

/* ---------- Redemptions ---------- */

/** The first rupee figure in the text: ₹15 lakh, ₹10 L, ₹1,04,000, ₹4.4 crore */
export function amountIn(text: string): number | undefined {
  const m = text.match(/₹\s?([\d,]+(?:\.\d+)?)\s*(lakh|l\b|crore|cr\b)?/i)
  if (!m) return undefined
  const n = Number(m[1].replace(/,/g, ''))
  const unit = m[2]?.toLowerCase()
  return unit === 'lakh' || unit === 'l' ? n * 100000 : unit === 'crore' || unit === 'cr' ? n * 10000000 : n
}

export interface RedemptionHint {
  holding: PortfolioHolding
  amount?: number
  exitLoad: number
  tax: number
  text: string
}

/** The fund a redemption email names, if the client holds it with Billions, with exit load and tax on the amount asked for */
export function redemptionHint(t: EmailThread, clientId: string, now: Date): RedemptionHint | undefined {
  const text = incomingOf(t).map((m) => m.body).join('\n')
  const held = holdingsOf(clientId).filter((h) => h.source === 'billions' && (h.assetClass === 'mf' || h.assetClass === 'sif'))
  const holding = held.find((h) => text.toLowerCase().includes(h.name.toLowerCase()) || (h.account && text.includes(h.account.replace('Folio ', ''))))
  if (!holding) return undefined
  const amount = amountIn(text)
  const d = holdingDetail(holding, now)
  const share = amount ? Math.min(1, amount / holding.value) : 1
  const exitLoad = Math.round((d.exit?.load ?? 0) * share)
  const tax = Math.round(d.taxEstimate * share)
  const parts = [
    `Holds ${formatCompactINR(holding.value)} in ${holding.name}`,
    exitLoad > 0 ? `exit load about ${formatCompactINR(exitLoad)} (${d.exit?.text})` : 'no exit load',
    tax > 0 ? `tax about ${formatCompactINR(tax)}` : 'little or no tax',
  ]
  return { holding, amount, exitLoad, tax, text: parts.join(' · ') }
}

/* ---------- Top actions ---------- */

interface ActionState {
  status: 'done' | 'dismissed' | 'snoozed'
  until?: string
}

const actionStates = () => readKey<Record<string, ActionState>>(INBOX_KEYS.actions, {})

export function setActionState(id: string, status: ActionState['status'], until?: Date) {
  const all = actionStates()
  all[id] = { status, until: until?.toISOString() }
  writeKey(INBOX_KEYS.actions, all)
}

/** Which label decides the action, most pressing first */
const PRECEDENCE: [EmailLabel, EmailActionKind][] = [
  ['complaint', 'reply-complaint'],
  ['redemption', 'redeem'],
  ['investment', 'invest'],
  ['proposal', 'proposal'],
  ['kyc', 'update-kyc'],
  ['statement', 'send-statement'],
  ['meeting', 'schedule'],
  ['lead', 'add-lead'],
]

const PRIORITY: Record<EmailActionKind, 1 | 2 | 3> = {
  'reply-complaint': 1,
  redeem: 1,
  invest: 1,
  proposal: 2,
  'update-kyc': 2,
  'send-statement': 2,
  schedule: 2,
  reply: 2,
  'add-lead': 3,
}

/** First name for people; the full name for trusts, LLPs and companies */
export const shortName = (c: Pick<Client, 'name' | 'entity'>) => (c.entity ? c.name : c.name.split(' ')[0])
const first = (name: string) => name.split(' ')[0]
const c360 = (id: string, tab?: string) => `/customers/clients/${id}${tab ? `?tab=${tab}` : ''}`

/** What one thread asks the RM to do, ignoring what the RM has already dealt with */
export function actionFor(t: EmailThread, now: Date, customers: Map<string, Client>): EmailAction | undefined {
  const due = replyDue(t, now)
  if (!due) return undefined
  const clientId = clientIdOf(t)
  const c = clientId ? customers.get(clientId) : undefined
  const who = c ? shortName(c) : first(counterpart(t).name)
  const kind = PRECEDENCE.find(([l]) => t.labels.includes(l))?.[1] ?? (c ? 'reply' : undefined)
  if (!kind) return undefined
  // Without a customer, only adding them as a lead or replying makes sense
  const k: EmailActionKind = !c && kind !== 'add-lead' && kind !== 'schedule' ? 'reply' : kind
  const text = incomingOf(t).map((m) => m.body).join('\n')
  const amount = amountIn(text)
  const base = { id: `${t.id}:${k}`, threadId: t.id, kind: k, priority: PRIORITY[k], clientId: c?.id, dueAt: due.due.toISOString() }
  switch (k) {
    case 'reply-complaint':
      return { ...base, title: `Reply to ${who}’s complaint within ${REPLY_HOURS.complaint}h`, detail: t.subject }
    case 'redeem': {
      const hint = redemptionHint(t, c!.id, now)
      return { ...base, title: `Start a redemption for ${who}${amount ? ` · ${formatCompactINR(amount)}` : ''}`, detail: hint?.text ?? t.subject, href: c360(c!.id, 'portfolio') }
    }
    case 'invest': {
      const sip = /\bsip\b/i.test(text) && !/bonus|surplus/i.test(text)
      return { ...base, title: `Invest for ${who}${amount ? ` · ${formatCompactINR(amount)}` : ''}`, detail: t.subject, href: `/orders/bulk?clients=${c!.id}&type=${sip ? 'sip' : 'lumpsum'}` }
    }
    case 'proposal': {
      const ref = text.match(/TP-\d{2}-\d{4}/)?.[0]
      const p = ref ? proposalsOf(c!.id).find((x) => x.ref === ref) : undefined
      return { ...base, title: `Answer ${who} on proposal${ref ? ` ${ref}` : ''}`, detail: p ? `${p.status === 'expired' ? 'Expired: send a fresh one' : `Status: ${p.status}`}` : t.subject, href: c360(c!.id, 'products') }
    }
    case 'update-kyc':
      return { ...base, title: `Update ${who}’s KYC details`, detail: t.messages.some((m) => m.attachments?.length) ? 'Documents attached' : t.subject, href: c360(c!.id, 'profile') }
    case 'send-statement':
      return { ...base, title: `Send ${who} a statement`, detail: t.subject, href: c360(c!.id, 'reports') }
    case 'schedule':
      return { ...base, title: `Schedule a meeting with ${who}`, detail: t.subject, href: c ? `/calendar?with=${c.id}&title=${encodeURIComponent(t.subject)}` : '/calendar' }
    case 'add-lead': {
      const p = counterpart(t)
      return { ...base, title: `Add ${p.name} as a lead`, detail: p.email, href: '/customers/leads' }
    }
    default:
      return { ...base, title: `Reply to ${who}`, detail: t.subject }
  }
}

/** The RM's to-dos from email, most urgent first; done, dismissed and snoozed ones left out */
export function emailActions(threads: EmailThread[], now: Date): EmailAction[] {
  const customers = new Map(myCustomers().map((c) => [c.id, c]))
  const states = actionStates()
  return threads
    .map((t) => actionFor(t, now, customers))
    .filter((a): a is EmailAction => !!a)
    .filter((a) => {
      const s = states[a.id]
      if (!s) return true
      return s.status === 'snoozed' && !!s.until && parseISO(s.until) <= now
    })
    .sort((a, b) => a.priority - b.priority || (a.dueAt ?? '').localeCompare(b.dueAt ?? ''))
}

/* ---------- Changes ---------- */

export async function markRead(ids: string[], read = true) {
  patchThreads(ids, { unread: !read })
}
export async function setStarred(ids: string[], starred: boolean) {
  patchThreads(ids, { starred })
}
export async function archiveThreads(ids: string[]) {
  patchThreads(ids, { folder: 'archived', snoozedUntil: null })
}
export async function moveToInbox(ids: string[]) {
  patchThreads(ids, { folder: 'inbox', snoozedUntil: null })
}
export async function snoozeThreads(ids: string[], until: Date) {
  patchThreads(ids, { folder: 'snoozed', snoozedUntil: until.toISOString(), unread: false })
}
export async function confirmClient(id: string, clientId: string) {
  await delay()
  patchThreads([id], { confirmedClientId: clientId })
}

/** Clears every inbox change (for Reset demo data) */
export function resetInbox() {
  try {
    Object.values(INBOX_KEYS).forEach((k) => localStorage.removeItem(k))
  } catch {
    // Nothing stored
  }
}
