/**
 * Compose: templates, nudges, compliance checks, drafts and sending (mocked).
 * CONTRACT used by the inbox view: readOutbox() returns sent emails and
 * drafts as threads (folder 'sent' or 'drafts'), newest first.
 */
import type { EmailThread } from '@/types/inbox'

export function readOutbox(): EmailThread[] {
  return []
}
