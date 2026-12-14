import { Clock } from 'lucide-react'
import { replyDueText, type ReplyDue } from '@/api/inbox'
import { initials } from '@/lib/format'
import { cn } from '@/lib/utils'
import { EMAIL_LABEL, type EmailLabel } from '@/types/inbox'

const LABEL_TONE: Record<EmailLabel, string> = {
  redemption: 'bg-caution-100 text-caution-1000',
  kyc: 'bg-brand-100 text-brand-900',
  complaint: 'bg-negative-100 text-negative-800',
  proposal: 'bg-secondary text-secondary-foreground',
  statement: 'bg-muted text-foreground',
  'market-query': 'bg-muted text-foreground',
  meeting: 'bg-brand-100 text-brand-900',
  investment: 'bg-positive-100 text-positive-900',
  internal: 'bg-muted text-muted-foreground',
  lead: 'bg-positive-100 text-positive-900',
}

export function LabelChip({ label, className }: { label: EmailLabel; className?: string }) {
  return <span className={cn('inline-flex h-5 shrink-0 items-center rounded-full px-2 text-xs whitespace-nowrap', LABEL_TONE[label], className)}>{EMAIL_LABEL[label]}</span>
}

export function DueChip({ due, now, className }: { due: ReplyDue; now: Date; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-2 text-xs whitespace-nowrap',
        due.overdue ? 'bg-negative-100 text-negative-800' : 'bg-caution-100 text-caution-1000',
        className,
      )}
    >
      <Clock className="size-3" aria-hidden />
      {replyDueText(due, now)}
    </span>
  )
}

export function SenderAvatar({ name, internal }: { name: string; internal?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn('flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-medium', internal ? 'bg-muted text-muted-foreground' : 'bg-brand-100 text-brand-900')}
    >
      {initials(name)}
    </span>
  )
}
