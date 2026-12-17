import { useState } from 'react'
import { Link } from 'react-router-dom'
import { format, formatDistanceToNowStrict, parseISO } from 'date-fns'
import { Bell, Check, Circle, Layers, Loader2, PhoneCall, X } from 'lucide-react'
import { toast } from 'sonner'
import { cancelOrder, clientById, productById, remindClient } from '@/api/orders'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { formatINR, formatMobile, ordinal } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ORDER_TYPE_LABEL, type BulkBatch, type Order } from '@/types/order'
import { OrderProduct, OrderStatusBadge } from './OrderBits'

interface Step {
  label: string
  at?: string
  state: 'done' | 'current' | 'todo' | 'stopped'
}

/** What has happened to the order so far, and what's next. */
function timeline(o: Order): Step[] {
  const sent: Step = { label: 'Sent to the client’s app', at: o.createdAt, state: 'done' }
  const stoppedLabel: Partial<Record<Order['status'], string>> = {
    declined: o.type === 'interest' ? 'Client isn’t interested' : 'Client declined',
    expired: 'Expired without a reply',
    cancelled: 'You cancelled it',
    failed: o.failureReason ?? 'Failed',
  }
  if (o.status in stoppedLabel && o.status !== 'failed') {
    return [sent, { label: stoppedLabel[o.status]!, at: o.updatedAt, state: 'stopped' }]
  }
  if (o.type === 'interest') {
    return [
      sent,
      o.status === 'completed'
        ? { label: 'Client is interested. Start the PMS or AIF paperwork.', at: o.updatedAt, state: 'done' }
        : { label: 'Waiting for the client to reply', state: 'current' },
    ]
  }
  const approved = o.status !== 'awaiting'
  const atFund = ['processing', 'completed', 'failed'].includes(o.status)
  const steps: Step[] = [
    sent,
    { label: approved ? 'Approved by the client' : 'Waiting for the client to approve', at: approved ? o.updatedAt : undefined, state: approved ? 'done' : 'current' },
    {
      label: o.type === 'redeem' || o.type === 'stp' || o.type === 'swp' ? 'Sent to the fund house' : 'Payment received, sent to the fund house',
      state: atFund ? 'done' : approved ? 'current' : 'todo',
    },
  ]
  if (o.status === 'failed') steps.push({ label: o.failureReason ?? 'Failed', at: o.updatedAt, state: 'stopped' })
  else
    steps.push({
      label: o.type === 'redeem' ? 'Money paid to the client’s bank' : o.type === 'sip' ? 'SIP registered' : o.type === 'stp' ? 'STP registered' : o.type === 'swp' ? 'SWP registered' : 'Units allotted',
      at: o.status === 'completed' ? o.updatedAt : undefined,
      state: o.status === 'completed' ? 'done' : o.status === 'processing' ? 'current' : 'todo',
    })
  return steps
}

export function OrderSheet({
  order,
  batch,
  stayHere,
  onClose,
  onChanged,
}: {
  order: Order | null
  batch?: BulkBatch
  /** Opened from a client's profile: show the bulk order's details instead of a link to the order book */
  stayHere?: boolean
  onClose: () => void
  onChanged: () => void
}) {
  return (
    <Sheet open={!!order} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-md" onFocusOutside={(e) => e.preventDefault()}>
        {order && <Body key={order.id + order.status + order.remindedAt} order={order} batch={batch} stayHere={stayHere} onChanged={onChanged} />}
      </SheetContent>
    </Sheet>
  )
}

function Body({ order: o, batch, stayHere, onChanged }: { order: Order; batch?: BulkBatch; stayHere?: boolean; onChanged: () => void }) {
  const client = clientById(o.clientId)
  const product = productById(o.productId)
  const [busy, setBusy] = useState<'remind' | 'cancel' | null>(null)
  const buys = o.type === 'lumpsum' || o.type === 'switch'

  const act = async (kind: 'remind' | 'cancel') => {
    setBusy(kind)
    try {
      if (kind === 'remind') {
        await remindClient(o.id)
        toast.success(`Reminder sent to ${client?.name.split(' ')[0]}’s app.`)
      } else {
        await cancelOrder(o.id)
        toast.success('Order cancelled. The request is withdrawn from the client’s app.')
      }
      onChanged()
    } catch {
      toast.error('That didn’t go through. Try again.')
    } finally {
      setBusy(null)
    }
  }

  const rows: [string, string][] = [
    ['Type', ORDER_TYPE_LABEL[o.type]],
    [o.type === 'sip' || o.type === 'stp' || o.type === 'swp' ? 'Monthly amount' : o.type === 'interest' ? 'Proposed ticket' : 'Amount', formatINR(o.amount)],
  ]
  if (o.instalments) rows.push(['Instalments', `${formatINR(o.amount)} a month × ${o.instalments}`], ['Total', formatINR(o.amount * o.instalments)])
  if (o.sipDay) rows.push([o.type === 'swp' ? 'Payout date' : o.type === 'stp' ? 'Transfer date' : 'Debit date', `${ordinal(o.sipDay)} of each month`])
  if (o.nav) rows.push(['NAV', `₹${o.nav.toFixed(4)}`])
  if (o.units) rows.push(['Units', o.units.toFixed(3)])
  rows.push(['Placed', format(parseISO(o.createdAt), 'd MMM yyyy, h:mm a')])
  if (o.status === 'awaiting') rows.push(['Approval link expires', format(parseISO(o.expiresAt), 'd MMM, h:mm a')])
  else rows.push(['Last update', format(parseISO(o.updatedAt), 'd MMM yyyy, h:mm a')])
  if (o.remindedAt) rows.push(['Reminder sent', formatDistanceToNowStrict(parseISO(o.remindedAt), { addSuffix: true })])

  return (
    <div className="flex flex-col gap-5 px-4 pb-6">
      <SheetHeader className="px-0">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground">{o.ref}</span>
          <OrderStatusBadge order={o} className="mr-8 ml-auto" />
        </div>
        <SheetTitle className="text-lg">{client?.name ?? 'Unknown client'}</SheetTitle>
        <SheetDescription asChild>
          <div>
            <OrderProduct order={o} />
          </div>
        </SheetDescription>
      </SheetHeader>

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-lg border p-3 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-right font-medium tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {buys && o.status === 'completed' && product && (
        <p className="-mt-3 text-xs text-muted-foreground">Regular plan via Billions (ARN). NAV as on the allotment date.</p>
      )}

      <section className="space-y-2">
        <h3 className="text-sm font-medium">Progress</h3>
        <ol className="space-y-0">
          {timeline(o).map((s, i, all) => (
            <li key={s.label} className="relative flex gap-3 pb-4 last:pb-0">
              {i < all.length - 1 && <span aria-hidden className="absolute top-5 bottom-0 left-[9px] w-px bg-border" />}
              <span
                className={cn(
                  'relative flex size-5 shrink-0 items-center justify-center rounded-full',
                  s.state === 'done' && 'bg-positive-700 text-primary-foreground',
                  s.state === 'current' && 'bg-brand-100 text-brand-800 ring-2 ring-brand-300',
                  s.state === 'todo' && 'border bg-background text-muted-foreground',
                  s.state === 'stopped' && 'bg-destructive text-primary-foreground',
                )}
              >
                {s.state === 'done' ? <Check className="size-3" /> : s.state === 'stopped' ? <X className="size-3" /> : <Circle className="size-2 fill-current" />}
              </span>
              <div className="min-w-0 text-sm">
                <p className={cn(s.state === 'todo' && 'text-muted-foreground')}>{s.label}</p>
                {s.at && <p className="text-xs text-muted-foreground">{format(parseISO(s.at), 'd MMM, h:mm a')}</p>}
              </div>
            </li>
          ))}
        </ol>
      </section>

      {o.note && (
        <section className="space-y-1">
          <h3 className="text-sm font-medium">Message to the client</h3>
          <p className="rounded-lg bg-muted/60 p-3 text-sm">{o.note}</p>
        </section>
      )}

      {batch && stayHere && (
        <div className="flex items-start gap-2 rounded-lg border p-3 text-sm">
          <Layers className="mt-0.5 size-4 shrink-0 text-brand-700" />
          <span className="min-w-0 flex-1">
            Part of the bulk order <b className="font-medium">{batch.title}</b>
            <span className="block text-xs text-muted-foreground">Sent {format(parseISO(batch.createdAt), 'd MMM yyyy')}</span>
          </span>
        </div>
      )}
      {batch && !stayHere && (
        <Link to={`/orders/book?batch=${batch.id}`} className="flex items-center gap-2 rounded-lg border p-3 text-sm hover:bg-muted/50">
          <Layers className="size-4 text-brand-700" />
          <span className="min-w-0 flex-1">
            Part of the bulk order <b className="font-medium">{batch.title}</b>
          </span>
        </Link>
      )}

      <div className="flex flex-wrap gap-2">
        {o.status === 'awaiting' && (
          <>
            <Button size="sm" onClick={() => act('remind')} disabled={!!busy}>
              {busy === 'remind' ? <Loader2 className="animate-spin" /> : <Bell />}
              Remind to approve
            </Button>
            <Button size="sm" variant="outline" className="text-destructive" onClick={() => act('cancel')} disabled={!!busy}>
              {busy === 'cancel' ? <Loader2 className="animate-spin" /> : <X />}
              Cancel order
            </Button>
          </>
        )}
        {client && (
          <Button asChild size="sm" variant="outline">
            <a href={`tel:+91${client.mobile}`}>
              <PhoneCall />
              Call {formatMobile(client.mobile)}
            </a>
          </Button>
        )}
      </div>
    </div>
  )
}
