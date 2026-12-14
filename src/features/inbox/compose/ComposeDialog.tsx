import type { ComposeDraft } from '@/types/inbox'

/**
 * CONTRACT: the compose window. Open it for a new email (no draft), a reply
 * (draft.threadId + to + subject "Re: …"), or with a client preselected.
 * onSent is called after the email is sent or saved as a draft.
 */
export interface ComposeProps {
  open: boolean
  draft?: Partial<ComposeDraft>
  /** Preselect a client as the recipient */
  clientId?: string
  onClose: () => void
  onSent?: (kind: 'sent' | 'draft') => void
}

export function ComposeDialog(_: ComposeProps) {
  return null
}
