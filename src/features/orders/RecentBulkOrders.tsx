import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ArrowRight } from 'lucide-react'
import { getBatches, getOrders, productById } from '@/api/orders'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatCompactINR } from '@/lib/format'
import { ORDER_TYPE_LABEL, type BulkBatch, type Order } from '@/types/order'

/** Past bulk orders with how far each has got. */
export function RecentBulkOrders() {
  const [data, setData] = useState<{ batches: BulkBatch[]; orders: Order[] } | null>(null)
  const [error, setError] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let live = true
    Promise.all([getBatches(), getOrders()])
      .then(([batches, orders]) => live && setData({ batches, orders }))
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [reload])

  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">Past bulk orders</h2>
      {error ? (
        <div className="space-y-2 rounded-lg border p-4 text-sm text-muted-foreground">
          Couldn’t load bulk orders.
          <Button size="sm" variant="outline" onClick={() => { setError(false); setReload((n) => n + 1) }}>
            Try again
          </Button>
        </div>
      ) : !data ? (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : data.batches.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No bulk orders yet. Your first one will show here.</p>
      ) : (
        <ul className="space-y-2">
          {data.batches.map((b) => {
            const list = data.orders.filter((o) => o.batchId === b.id)
            const count = (s: Order['status'][]) => list.filter((o) => s.includes(o.status)).length
            const done = count(['completed'])
            const moving = count(['approved', 'processing'])
            const waiting = count(['awaiting'])
            const lost = list.length - done - moving - waiting
            const pct = (n: number) => `${(n / Math.max(1, list.length)) * 100}%`
            const total = list.reduce((s, o) => s + o.amount, 0)
            return (
              <li key={b.id}>
                <Link to={`/orders/book?batch=${b.id}`} className="group block space-y-2 rounded-lg border bg-card p-3 hover:bg-muted/40">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{b.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {ORDER_TYPE_LABEL[b.type]} · {productById(b.productId)?.name}
                        {b.toProductId ? ` → ${productById(b.toProductId)?.name}` : ''}
                      </p>
                    </div>
                    <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </div>
                  <div className="flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                    <span className="bg-positive-700" style={{ width: pct(done) }} />
                    <span className="bg-brand-500" style={{ width: pct(moving) }} />
                    <span className="bg-caution-600" style={{ width: pct(waiting) }} />
                  </div>
                  <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground tabular-nums">
                    <span>{format(parseISO(b.createdAt), 'd MMM')}</span>
                    <span>{list.length} clients</span>
                    {b.type !== 'interest' && <span>{formatCompactINR(total)}</span>}
                  </p>
                  <p className="flex flex-wrap gap-x-3 text-xs tabular-nums">
                    <Legend className="bg-positive-700" label={`${done} ${b.type === 'interest' ? 'interested' : 'done'}`} />
                    {moving > 0 && <Legend className="bg-brand-500" label={`${moving} in progress`} />}
                    {waiting > 0 && <Legend className="bg-caution-600" label={`${waiting} waiting`} />}
                    {lost > 0 && <Legend className="bg-muted-foreground/40" label={`${lost} didn’t go ahead`} />}
                  </p>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`size-2 rounded-full ${className}`} />
      {label}
    </span>
  )
}
