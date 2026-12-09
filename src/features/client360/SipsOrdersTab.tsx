import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { Plus } from 'lucide-react'
import { getBatches, getOrders, getSips, lastDebit, nextDebit, productById } from '@/api/orders'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatCompactINR, ordinal } from '@/lib/format'
import { cn } from '@/lib/utils'
import { OrderProduct, OrderStatusBadge } from '@/features/orders/OrderBits'
import { OrderSheet } from '@/features/orders/OrderSheet'
import { DEBIT_LABEL, DEBIT_TONE } from '@/features/orders/orderMeta'
import { SipSheet } from '@/features/orders/SipSheet'
import { ORDER_TYPE_LABEL, type BulkBatch, type Order, type Sip, type SipDebit } from '@/types/order'
import type { ClientCtx } from './Client360'
import { Empty, Section } from './bits'

interface SipRow {
  sip: Sip
  next: Date | null
  last: SipDebit | null
}

export function SipsOrdersTab({ client, now }: ClientCtx) {
  const [data, setData] = useState<{ sips: SipRow[]; orders: Order[]; batches: BulkBatch[] } | null>(null)
  const [error, setError] = useState(false)
  const [reload, setReload] = useState(0)
  const [openSip, setOpenSip] = useState<SipRow | null>(null)
  const [openOrder, setOpenOrder] = useState<Order | null>(null)

  useEffect(() => {
    let live = true
    Promise.all([getSips(), getOrders(), getBatches()])
      .then(([sips, orders, batches]) => {
        if (!live) return
        setData({
          sips: sips.filter((s) => s.clientId === client.id).map((sip) => ({ sip, next: nextDebit(sip, now), last: lastDebit(sip, now) })),
          orders: orders.filter((o) => o.clientId === client.id),
          batches,
        })
        setError(false)
      })
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client.id, reload])

  if (error)
    return (
      <div className="rounded-lg border p-8 text-center text-sm">
        <p>Couldn’t load SIPs and orders.</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => setReload((r) => r + 1)}>
          Try again
        </Button>
      </div>
    )
  if (!data) return <Skeleton className="h-80" />

  // New SIPs are placed from Bulk orders, with this client already chosen
  const newSip = `/orders/bulk?clients=${client.id}&type=sip`
  const monthly = data.sips.filter((r) => r.sip.status === 'active').reduce((s, r) => s + r.sip.amount, 0)

  return (
    <div className="space-y-4">
      <Section
        title="SIPs"
        description={data.sips.length ? `${formatCompactINR(monthly)} a month across ${data.sips.filter((r) => r.sip.status === 'active').length} active SIPs` : undefined}
        action={
          <span className="flex items-center gap-3">
            <Button asChild variant="link" size="sm" className="h-auto p-0">
              <Link to="/orders/sips">All SIPs</Link>
            </Button>
            <Button asChild size="sm" disabled={client.kyc === 'pending'}>
              <Link to={newSip}>
                <Plus />
                New SIP
              </Link>
            </Button>
          </span>
        }
      >
        {data.sips.length === 0 ? (
          <div className="space-y-3 rounded-lg bg-muted/50 px-3 py-6 text-center">
            <p className="text-sm text-muted-foreground">No SIPs through Billions.</p>
            <Button asChild size="sm" variant="outline">
              <Link to={newSip}>
                <Plus />
                Start a SIP
              </Link>
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="py-2 text-left font-medium">Fund</th>
                  <th className="py-2 text-right font-medium">Monthly</th>
                  <th className="py-2 text-left font-medium">Debit date</th>
                  <th className="py-2 text-left font-medium">Next debit</th>
                  <th className="py-2 text-left font-medium">Last debit</th>
                </tr>
              </thead>
              <tbody>
                {data.sips.map((r) => (
                  <tr key={r.sip.id} className="cursor-pointer border-b border-dashed last:border-0 hover:bg-muted/40" onClick={() => setOpenSip(r)}>
                    <td className="max-w-64 py-2 pr-3">
                      <span className="block truncate">{productById(r.sip.productId)?.name}</span>
                      {r.sip.status === 'paused' && <span className="text-xs text-muted-foreground">Paused</span>}
                    </td>
                    <td className="py-2 text-right font-medium tabular-nums">{formatCompactINR(r.sip.amount)}</td>
                    <td className="py-2 pl-4">{ordinal(r.sip.day)}</td>
                    <td className="py-2">{r.next ? format(r.next, 'd MMM') : 'Ended'}</td>
                    <td className="py-2">{r.last ? <span className={cn('rounded px-1.5 py-px text-xs', DEBIT_TONE[r.last.status])}>{DEBIT_LABEL[r.last.status]}</span> : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section
        title="Orders"
        description="Every order for this client, single and bulk."
        action={
          <Button asChild variant="link" size="sm" className="h-auto p-0">
            <Link to={`/orders/book?q=${encodeURIComponent(client.name)}`}>Open in the order book</Link>
          </Button>
        }
      >
        {data.orders.length === 0 ? (
          <Empty>No orders yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="py-2 text-left font-medium">Placed</th>
                  <th className="py-2 text-left font-medium">Product</th>
                  <th className="py-2 text-left font-medium">Type</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                  <th className="py-2 pl-4 text-left font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.orders.map((o) => (
                  <tr key={o.id} className="cursor-pointer border-b border-dashed last:border-0 hover:bg-muted/40" onClick={() => setOpenOrder(o)}>
                    <td className="py-2 whitespace-nowrap tabular-nums">{format(parseISO(o.createdAt), 'd MMM yyyy')}</td>
                    <td className="max-w-64 py-2 pr-3">
                      <OrderProduct order={o} compact />
                    </td>
                    <td className="py-2">{ORDER_TYPE_LABEL[o.type]}</td>
                    <td className="py-2 text-right font-medium tabular-nums">{formatCompactINR(o.amount)}</td>
                    <td className="py-2 pl-4">
                      <OrderStatusBadge order={o} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <SipSheet row={openSip} onClose={() => setOpenSip(null)} />
      <OrderSheet
        order={openOrder}
        batch={data.batches.find((b) => b.id === openOrder?.batchId)}
        onClose={() => setOpenOrder(null)}
        onChanged={() => {
          setOpenOrder(null)
          setReload((r) => r + 1)
        }}
      />
    </div>
  )
}
