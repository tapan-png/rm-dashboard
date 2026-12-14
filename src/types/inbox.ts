/**
 * Inbox: the RM's Gmail, mocked. Shared contract between the inbox view
 * (src/features/inbox/) and compose (src/features/inbox/compose/).
 */

export type Folder = 'inbox' | 'starred' | 'sent' | 'drafts' | 'snoozed' | 'archived'

/** What an email is about, worked out from its text */
export type EmailLabel =
  | 'redemption'
  | 'kyc'
  | 'complaint'
  | 'proposal'
  | 'statement'
  | 'market-query'
  | 'meeting'
  | 'investment'
  | 'internal'
  | 'lead'

export const EMAIL_LABEL: Record<EmailLabel, string> = {
  redemption: 'Redemption',
  kyc: 'KYC & documents',
  complaint: 'Complaint',
  proposal: 'Proposal reply',
  statement: 'Statement request',
  'market-query': 'Market query',
  meeting: 'Meeting',
  investment: 'Wants to invest',
  internal: 'Internal',
  lead: 'Possible lead',
}

export interface EmailAttachment {
  name: string
  /** e.g. application/pdf */
  type: string
  sizeKb: number
}

export interface EmailMessage {
  id: string
  threadId: string
  from: { name: string; email: string }
  to: { name: string; email: string }[]
  cc?: { name: string; email: string }[]
  /** ISO date-time */
  at: string
  subject: string
  /** Plain text; paragraphs separated by blank lines */
  body: string
  attachments?: EmailAttachment[]
  /** Sent by the RM */
  outgoing: boolean
}

/** How sure the auto-tagging is about the client */
export type MatchConfidence = 'exact' | 'likely' | 'none'

export interface ClientMatch {
  clientId?: string
  confidence: MatchConfidence
  /** e.g. "Sender address", "Folio 1234567/89", "Name in signature" */
  reason: string
}

export interface EmailThread {
  id: string
  subject: string
  messages: EmailMessage[]
  folder: Folder
  unread: boolean
  starred: boolean
  /** ISO date-time the snooze ends */
  snoozedUntil?: string
  labels: EmailLabel[]
  match: ClientMatch
  /** RM confirmed or changed the client */
  confirmedClientId?: string
}

/** A thing the email asks the RM to do */
export type EmailActionKind = 'redeem' | 'update-kyc' | 'send-statement' | 'schedule' | 'reply-complaint' | 'invest' | 'proposal' | 'add-lead' | 'reply'

export interface EmailAction {
  id: string
  threadId: string
  kind: EmailActionKind
  title: string
  detail?: string
  /** Lower is more urgent */
  priority: 1 | 2 | 3
  clientId?: string
  /** Where the action button goes, when it opens another screen */
  href?: string
  dueAt?: string
}

/** A draft or an email being written in compose */
export interface ComposeDraft {
  id?: string
  /** Replying to this thread, when it's a reply */
  threadId?: string
  to: { name: string; email: string; clientId?: string }[]
  cc?: { name: string; email: string }[]
  subject: string
  body: string
  attachments: EmailAttachment[]
  /** Template it started from */
  templateId?: string
}
