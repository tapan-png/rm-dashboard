import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, parseISO, setHours, startOfDay } from 'date-fns'
import { Check, ChevronDown, Clock, X } from 'lucide-react'
import { toast } from 'sonner'
import { setActionState, replyDue } from '@/api/inbox'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { EmailAction, EmailActionKind, EmailThread } from '@/types/inbox'
import { DueChip } from './bits'

const BUTTON: Record<EmailActionKind, string> = {
  redeem: 'Start redemption',
  'update-kyc': 'Update KYC',
  'send-statement': 'Send statement',
  schedule: 'Schedule',
  'reply-complaint': 'Reply',
  invest: 'Invest',
  proposal: 'Open proposal',
  'add-lead': 'Add as lead',
  reply: 'Reply',
}

const PRIORITY_DOT: Record<1 | 2 | 3, string> = { 1: 'bg-negative-700', 2: 'bg-caution-600', 3: 'bg-ink-300' }
const PRIORITY_TEXT: Record<1 | 2 | 3, string> = { 1: 'Urgent', 2: 'Soon', 3: 'When you can' }

const COLLAPSED = 3

/** The RM's to-dos worked out from email, with done, snooze and dismiss */
export function TopActions({
  actions,
  threads,
  now,
  onOpen,
  onReply,
  onAddLead,
}: {
  actions: EmailAction[]
  threads: Map<string, EmailThread>
  now: Date
  onOpen: (threadId: string) => void
  onReply: (thread: EmailThread) => void
  onAddLead: (thread: EmailThread) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const listRef = useRef<HTMLElement>(null)
  const pinRef = useRef<HTMLDivElement>(null)
  // Pinned once the action rows have scrolled up under the title line
  const [pinned, setPinned] = useState(false)
  useEffect(() => {
    const check = () => {
      const pin = pinRef.current?.getBoundingClientRect()
      const list = listRef.current?.getBoundingClientRect()
      setPinned(!!pin && !!list && list.top < pin.bottom - 1)
    }
    check()
    window.addEventListener('scroll', check, { passive: true })
    window.addEventListener('resize', check)
    return () => {
      window.removeEventListener('scroll', check)
      window.removeEventListener('resize', check)
    }
  }, [])
  if (actions.length === 0)
    return (
      <section className="shrink-0 rounded-xl border px-4 py-3 text-sm text-muted-foreground" aria-label="Top actions from email">
        <span className="font-medium text-foreground">Top actions from email</span> · Nothing waiting on you. Every client email has an answer.
      </section>
    )
  const shown = expanded ? actions : actions.slice(0, COLLAPSED)

  const settle = (a: EmailAction, status: 'done' | 'dismissed' | 'snoozed') => {
    const until = status === 'snoozed' ? setHours(startOfDay(addDays(now, 1)), 9) : undefined
    setActionState(a.id, status, until)
    toast.success(status === 'done' ? 'Marked as done.' : status === 'snoozed' ? 'Snoozed until 9 am tomorrow.' : 'Dismissed.', {
      action: { label: 'Undo', onClick: () => setActionState(a.id, 'snoozed', now) },
    })
  }

  return (
    <>
      {/* Only this title line stays pinned under the top bar; the actions below scroll with the page */}
      <div ref={pinRef} className="sticky top-16 z-20 -mx-1 bg-background px-1 pt-2">
      <div className={cn('flex items-center justify-between gap-3 border bg-card px-4 py-2.5', pinned ? 'rounded-xl shadow-sm' : 'rounded-t-xl')}>
        <h2 className="text-base font-medium">
          Top actions from email <span className="font-normal text-muted-foreground tabular-nums">· {actions.length}</span>
        </h2>
        {actions.length > COLLAPSED && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setExpanded((e) => !e)
              // From the pinned line, bring the list back into view
              requestAnimationFrame(() => listRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
            }}
            aria-expanded={expanded}
          >
            {expanded ? 'Show fewer' : `Show all ${actions.length}`}
            <ChevronDown className={cn('transition-transform', expanded && 'rotate-180')} />
          </Button>
        )}
      </div>
      </div>
    <section ref={listRef} className="-mt-4 shrink-0 scroll-mt-32 rounded-b-xl border border-t-0" aria-label="Top actions from email">
      <ul className={cn('divide-y', expanded && 'max-h-72 overflow-y-auto')}>
        {shown.map((a) => {
          const t = threads.get(a.threadId)
          const due = t ? replyDue(t, now) : undefined
          const button = BUTTON[a.kind]
          return (
            <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5">
              <span className={cn('size-2 shrink-0 rounded-full', PRIORITY_DOT[a.priority])} title={PRIORITY_TEXT[a.priority]} aria-label={PRIORITY_TEXT[a.priority]} />
              <button type="button" onClick={() => onOpen(a.threadId)} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-sm font-medium hover:underline">{a.title}</span>
                {a.detail && <span className="block truncate text-xs text-muted-foreground">{a.detail}</span>}
              </button>
              {due && <DueChip due={due} now={now} />}
              <div className="flex items-center gap-1">
                {a.kind === 'add-lead' ? (
                  <Button size="sm" variant="outline" onClick={() => t && onAddLead(t)}>
                    {button}
                  </Button>
                ) : a.href ? (
                  <Button size="sm" variant="outline" asChild>
                    <Link to={a.href}>{button}</Link>
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => t && onReply(t)}>
                    {button}
                  </Button>
                )}
                <Button size="icon-sm" variant="ghost" onClick={() => settle(a, 'done')} aria-label="Mark as done" title="Done">
                  <Check />
                </Button>
                <Button size="icon-sm" variant="ghost" onClick={() => settle(a, 'snoozed')} aria-label="Snooze until tomorrow" title="Snooze until tomorrow">
                  <Clock />
                </Button>
                <Button size="icon-sm" variant="ghost" onClick={() => settle(a, 'dismissed')} aria-label="Dismiss" title="Dismiss">
                  <X />
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
      {a11yDue(actions, now)}
    </section>
    </>
  )
}

/** Screen readers hear how many are overdue */
function a11yDue(actions: EmailAction[], now: Date) {
  const overdue = actions.filter((a) => a.dueAt && parseISO(a.dueAt) < now).length
  return overdue ? <p className="sr-only">{overdue} overdue</p> : null
}
