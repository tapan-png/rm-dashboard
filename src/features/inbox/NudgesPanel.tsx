import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { format } from 'date-fns'
import { ArrowUpRight, Loader2, MessageSquareText, Phone, TriangleAlert, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { clientIdOf, confirmClient, counterpart, isBulkThread, isInternalThread, redemptionHint, replyDue, replyDueText } from '@/api/inbox'
import { Button } from '@/components/ui/button'
import { formatCompactINR, formatMobile } from '@/lib/format'
import { cn } from '@/lib/utils'
import { RISK_PROFILE_LABEL, STAGE_LABEL, type Client } from '@/types/client'
import type { ComposeDraft, EmailThread } from '@/types/inbox'
import { openItems, soundsUnhappy, suggestReplies, summarize } from './replies'

const TONE_CLASS = {
  risk: 'bg-negative-700',
  warn: 'bg-caution-600',
  info: 'bg-brand-600',
  good: 'bg-positive-700',
}

/** Warnings worth seeing before replying: tone, time waiting, who it's from */
export function ThreadAlerts({ thread, client, now, onChangeClient, className }: { thread: EmailThread; client?: Client; now: Date; onChangeClient: () => void; className?: string }) {
  const [saving, setSaving] = useState(false)
  const due = replyDue(thread, now)
  const unhappy = soundsUnhappy(thread)
  const askConfirm = client && !thread.confirmedClientId && thread.match.confidence === 'likely'
  if (!due && !unhappy && !askConfirm) return null

  const confirm = async () => {
    if (!client) return
    setSaving(true)
    try {
      await confirmClient(thread.id, client.id)
      toast.success(`Linked to ${client.name}.`)
    } catch {
      toast.error('Couldn’t save. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={cn('space-y-2', className)}>
      {unhappy && (
        <div className="flex items-start gap-2.5 rounded-lg bg-negative-100 px-3 py-2.5 text-sm text-negative-800" role="status">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-medium">Sounds unhappy: call before replying</p>
            <p className="text-xs">A call settles this faster than an email. Write afterwards to confirm what you agreed.</p>
          </div>
          {client && (
            <Button size="sm" variant="outline" asChild className="bg-background">
              <a href={`tel:+91${client.mobile}`}>
                <Phone />
                Call
              </a>
            </Button>
          )}
        </div>
      )}
      {due && (due.days >= 1 || due.overdue || thread.labels.includes('complaint')) && (
        <p className={cn('rounded-lg px-3 py-2 text-sm', due.overdue ? 'bg-negative-100 text-negative-800' : 'bg-caution-100 text-caution-1000')} role="status">
          {due.days >= 1 ? `Unanswered for ${due.days} ${due.days === 1 ? 'day' : 'days'}. ` : ''}
          {replyDueText(due, now)}
          {thread.labels.includes('complaint') ? ' (complaints: within 4 hours)' : ''}.
        </p>
      )}
      {askConfirm && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-accent px-3 py-2.5 text-sm text-accent-foreground">
          <span className="min-w-0 flex-1">
            Is this <span className="font-medium">{client.name}</span>? <span className="text-xs">({thread.match.reason})</span>
          </span>
          <Button size="sm" onClick={confirm} disabled={saving}>
            {saving && <Loader2 className="animate-spin" />}
            Yes
          </Button>
          <Button size="sm" variant="outline" className="bg-background" onClick={onChangeClient}>
            Change
          </Button>
        </div>
      )}
    </div>
  )
}

/** The client behind the email, what's open for them, and replies to start from */
export function ClientNudges({
  thread,
  client,
  now,
  onCompose,
  onChangeClient,
  onAddLead,
  className,
}: {
  thread: EmailThread
  client?: Client
  now: Date
  onCompose: (draft: Partial<ComposeDraft>) => void
  onChangeClient: () => void
  onAddLead: () => void
  className?: string
}) {
  const summary = useMemo(() => (client && client.stage !== 'lead' ? summarize(client, now) : undefined), [client, now])
  const items = useMemo(() => (client && summary ? openItems(client, summary, now) : []), [client, summary, now])
  const replies = useMemo(() => (isBulkThread(thread) || isInternalThread(thread) || thread.folder === 'drafts' ? [] : suggestReplies(thread, client, now)), [thread, client, now])
  const hint = useMemo(() => (client && thread.labels.includes('redemption') ? redemptionHint(thread, client.id, now) : undefined), [thread, client, now])
  const who = counterpart(thread)
  const linked = clientIdOf(thread)

  return (
    <div className={cn('space-y-5 text-sm', className)}>
      {client ? (
        <section aria-label="Client">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <Link to={`/customers/clients/${client.id}`} className="font-medium hover:underline">
                {client.name}
              </Link>
              <p className="text-xs text-muted-foreground">
                {client.stage === 'client' ? `${client.segment} · ${RISK_PROFILE_LABEL[client.riskProfile]}` : STAGE_LABEL[client.stage]} · {client.city}
              </p>
            </div>
            <Button size="xs" variant="ghost" onClick={onChangeClient}>
              Change
            </Button>
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
            <div>
              <dt className="text-xs text-muted-foreground">AUM with Billions</dt>
              <dd className="font-semibold tabular-nums">{client.aum ? formatCompactINR(client.aum) : '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Last contact</dt>
              <dd className="tabular-nums">{summary?.lastContact ? format(summary.lastContact, 'd MMM') : client.lastContact ? format(new Date(client.lastContact), 'd MMM') : 'Not yet'}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-muted-foreground">Mobile</dt>
              <dd className="tabular-nums">{formatMobile(client.mobile)}</dd>
            </div>
          </dl>
          <Button size="sm" variant="outline" asChild className="mt-2.5 w-full">
            <Link to={`/customers/clients/${client.id}`}>
              Open Client 360
              <ArrowUpRight />
            </Link>
          </Button>
        </section>
      ) : (
        !isInternalThread(thread) &&
        !isBulkThread(thread) && (
          <section aria-label="Sender" className="space-y-2">
            <p className="font-medium">{who.name}</p>
            <p className="text-xs break-all text-muted-foreground">{who.email}</p>
            <p className="text-xs text-muted-foreground">Not one of your customers{thread.labels.includes('lead') ? '. Reads like a prospect.' : '.'}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={onAddLead}>
                <UserPlus />
                Add as lead
              </Button>
              <Button size="sm" variant="ghost" onClick={onChangeClient}>
                Link to a client
              </Button>
            </div>
          </section>
        )
      )}
      {!client && linked && <p className="text-xs text-muted-foreground">Linked to a customer outside your book.</p>}

      {hint && (
        <section aria-label="Redemption">
          <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">Before redeeming</h3>
          <p>
            <span className="font-medium">{hint.holding.name}</span> · {hint.holding.account}
          </p>
          <p className="text-xs text-muted-foreground">
            Holds <span className="tabular-nums">{formatCompactINR(hint.holding.value)}</span>
            {hint.amount ? (
              <>
                {' '}
                · asked for <span className="tabular-nums">{formatCompactINR(hint.amount)}</span>
              </>
            ) : null}
          </p>
          <p className="mt-1 text-xs">
            {hint.exitLoad > 0 ? `Exit load about ${formatCompactINR(hint.exitLoad)}` : 'No exit load'} · {hint.tax > 0 ? `tax about ${formatCompactINR(hint.tax)}` : 'little or no tax'}
          </p>
        </section>
      )}

      {client && summary && (
        <section aria-label="Open items">
          <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">Open for {client.name.split(' ')[0]}</h3>
          {items.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nothing else open.</p>
          ) : (
            <ul className="space-y-1.5">
              {items.map((i) => (
                <li key={i.id} className="flex items-start gap-2">
                  <span className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', TONE_CLASS[i.tone])} aria-hidden />
                  {i.to ? (
                    <Link to={i.to} className="hover:underline">
                      {i.text}
                    </Link>
                  ) : (
                    <span>{i.text}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {replies.length > 0 && (
        <section aria-label="Suggested replies">
          <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">Suggested replies</h3>
          <ul className="space-y-1.5">
            {replies.map((r) => (
              <li key={r.label}>
                <button type="button" onClick={() => onCompose(r.draft)} className="w-full rounded-lg border px-3 py-2 text-left hover:bg-muted">
                  <span className="flex items-center gap-1.5 font-medium">
                    <MessageSquareText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                    {r.label}
                  </span>
                  <span className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{r.draft.body?.split('\n\n')[1]}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
