import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { formatCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { OpenItem } from '@/types/productPerformance'

const TONE: Record<OpenItem['tone'], string> = {
  risk: 'bg-negative-700',
  warn: 'bg-caution-600',
  info: 'bg-brand-600',
}

/** What's waiting on the RM or the client for this product, each linked to where it's acted on */
export function OpenItems({ items, productLabel }: { items: OpenItem[] | null; productLabel: string }) {
  const total = items?.reduce((s, i) => s + i.count, 0) ?? 0
  return (
    <section className="min-w-0 rounded-xl border bg-card" aria-label="Open items">
      <div className="flex items-baseline gap-2 px-4 pt-4 pb-3">
        <h2 className="text-base font-medium">Open items</h2>
        {items && items.length > 0 && <span className="text-xs text-muted-foreground tabular-nums">{total} to follow up</span>}
      </div>
      {!items ? (
        <div className="grid gap-px border-t sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading open items">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="space-y-2 p-4">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-56" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="border-t px-4 py-5 text-sm text-muted-foreground">Nothing open on {productLabel}: no orders in flight, failed debits or replies pending.</p>
      ) : (
        <div className="overflow-hidden rounded-b-xl border-t">
        <ul className="-mr-px -mb-px grid sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <li key={item.id} className="flex min-w-0 flex-col gap-1 border-b p-4 sm:border-r">
              <div className="flex items-center gap-2">
                <span className={cn('size-2 shrink-0 rounded-full', TONE[item.tone])} aria-hidden />
                <span className="min-w-0 truncate text-sm font-medium">{item.label}</span>
                <span className="ml-auto text-base font-semibold tabular-nums">{item.count}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                {item.amount ? <span className="text-foreground tabular-nums">{formatCompactINR(item.amount)} · </span> : null}
                {item.hint}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-x-1 text-xs">
                {item.clients.map((c, i) => (
                  <span key={c.id} className="text-muted-foreground">
                    <Link to={`/customers/clients/${c.id}`} className="text-foreground hover:underline">
                      {c.name}
                    </Link>
                    {i < item.clients.length - 1 ? ',' : ''}
                  </span>
                ))}
                {item.clientCount > item.clients.length && <span className="text-muted-foreground">and more</span>}
                <Link to={item.to} className="ml-auto inline-flex shrink-0 items-center gap-1 font-medium text-brand-800 hover:underline">
                  {item.action}
                  <ArrowRight className="size-3" aria-hidden />
                </Link>
              </div>
            </li>
          ))}
        </ul>
        </div>
      )}
    </section>
  )
}
