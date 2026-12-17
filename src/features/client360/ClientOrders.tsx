import { useState } from 'react'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ChevronDown, ChevronUp, Layers } from 'lucide-react'
import { productById } from '@/api/orders'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { OrderAmount, OrderProduct, OrderStatusBadge, usBasketName } from '@/features/orders/OrderBits'
import { OrderSheet } from '@/features/orders/OrderSheet'
import { OPEN_STATUSES } from '@/features/orders/orderMeta'
import { ORDER_STATUS_LABEL, ORDER_TYPE_LABEL, type BulkBatch, type Order, type OrderStatus, type OrderType } from '@/types/order'
import { Empty, Section } from './bits'

const FEW = 5

/**
 * Every order for this client with the same details as the order book. The
 * latest few show first; "View more" opens the rest right here, with filters.
 */
export function ClientOrders({ orders, batches, now, onChanged }: { orders: Order[]; batches: BulkBatch[]; now: Date; onChanged: () => void }) {
  const [all, setAll] = useState(false)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<OrderStatus | 'open' | 'all'>('all')
  const [type, setType] = useState<OrderType | 'all'>('all')
  const [open, setOpen] = useState<Order | null>(null)

  const waiting = orders.filter((o) => o.status === 'awaiting').length
  const name = (o: Order) => [productById(o.productId)?.name ?? usBasketName(o.productId) ?? '', o.toProductId ? productById(o.toProductId)?.name : ''].join(' ')
  const needle = q.trim().toLowerCase()
  const filtered = orders.filter(
    (o) =>
      (status === 'all' || (status === 'open' ? OPEN_STATUSES.includes(o.status) : o.status === status)) &&
      (type === 'all' || o.type === type) &&
      (!needle || `${name(o)} ${o.ref}`.toLowerCase().includes(needle)),
  )
  const list = all ? filtered : orders.slice(0, FEW)
  const statuses = (Object.keys(ORDER_STATUS_LABEL) as OrderStatus[]).filter((s) => orders.some((o) => o.status === s))
  const types = (Object.keys(ORDER_TYPE_LABEL) as OrderType[]).filter((t) => orders.some((o) => o.type === t))
  const less = () => {
    setAll(false)
    setQ('')
    setStatus('all')
    setType('all')
  }

  return (
    <Section title="Orders" description={orders.length ? `${orders.length} ${orders.length === 1 ? 'order' : 'orders'}, single and bulk${waiting ? ` · ${waiting} waiting for approval` : ''}` : undefined}>
      {orders.length === 0 ? (
        <Empty>No orders yet.</Empty>
      ) : (
        <div className="space-y-3">
          {all && (
            <div className="flex flex-wrap items-center gap-2">
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Product or reference" aria-label="Search this client’s orders" className="w-full sm:w-64" />
              <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
                <SelectTrigger className="w-44" aria-label="Status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="open">In progress</SelectItem>
                  {statuses.map((s) => (
                    <SelectItem key={s} value={s}>
                      {ORDER_STATUS_LABEL[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
                <SelectTrigger className="w-40" aria-label="Type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {types.map((t) => (
                    <SelectItem key={t} value={t}>
                      {ORDER_TYPE_LABEL[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {list.length === 0 ? (
            <Empty>No orders match these filters.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th className="py-2 text-left font-medium">Placed</th>
                    <th className="py-2 text-left font-medium">Product</th>
                    <th className="py-2 text-left font-medium">Type</th>
                    <th className="py-2 text-right font-medium">Amount</th>
                    <th className="py-2 pl-4 text-left font-medium">Status</th>
                    <th className="py-2 pl-4 text-left font-medium">Updated</th>
                    <th className="py-2">
                      <span className="sr-only">Details</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((o) => {
                    const left = differenceInCalendarDays(parseISO(o.expiresAt), now)
                    return (
                      <tr key={o.id} className="cursor-pointer border-b border-dashed last:border-0 hover:bg-muted/40" onClick={() => setOpen(o)}>
                        <td className="py-2 pr-3 whitespace-nowrap tabular-nums">
                          {format(parseISO(o.createdAt), 'd MMM yyyy')}
                          <span className="block text-xs text-muted-foreground">{format(parseISO(o.createdAt), 'h:mm a')}</span>
                        </td>
                        <td className="max-w-64 py-2 pr-3">
                          <OrderProduct order={o} compact />
                          <span className="block font-mono text-xs text-muted-foreground">{o.ref}</span>
                        </td>
                        <td className="py-2 pr-3 whitespace-nowrap">
                          {ORDER_TYPE_LABEL[o.type]}
                          {o.batchId && (
                            <span className="flex items-center gap-1 text-xs text-brand-800">
                              <Layers className="size-3" aria-hidden />
                              Bulk
                            </span>
                          )}
                        </td>
                        <td className="py-2 text-right font-medium whitespace-nowrap tabular-nums">
                          <OrderAmount order={o} />
                        </td>
                        <td className="py-2 pl-4">
                          <OrderStatusBadge order={o} />
                          {o.status === 'awaiting' && <span className="block text-xs whitespace-nowrap text-muted-foreground">{left <= 0 ? 'Expires today' : `Expires in ${left}d`}</span>}
                        </td>
                        <td className="py-2 pl-4 text-xs whitespace-nowrap text-muted-foreground tabular-nums">{format(parseISO(o.updatedAt), 'd MMM, h:mm a')}</td>
                        <td className="py-2 pl-2 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Details of ${o.ref}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              setOpen(o)
                            }}
                          >
                            Details
                          </Button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          {orders.length > FEW && (
            <Button size="sm" variant="outline" aria-expanded={all} onClick={() => (all ? less() : setAll(true))}>
              {all ? <ChevronUp /> : <ChevronDown />}
              {all ? 'View less' : `View more (${orders.length - FEW})`}
            </Button>
          )}
        </div>
      )}
      <OrderSheet
        order={open}
        batch={batches.find((b) => b.id === open?.batchId)}
        stayHere
        onClose={() => setOpen(null)}
        onChanged={() => {
          setOpen(null)
          onChanged()
        }}
      />
    </Section>
  )
}
