import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ChevronDown, ChevronUp, Plus } from 'lucide-react'
import { getBatches, getOrders, getSips, lastDebit, nextDebit, productById } from '@/api/orders'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatCompactINR, ordinal } from '@/lib/format'
import { cn } from '@/lib/utils'
import { DEBIT_LABEL, DEBIT_TONE, MANDATE_LABEL } from '@/features/orders/orderMeta'
import { SipSheet } from '@/features/orders/SipSheet'
import type { BulkBatch, Order, Sip, SipDebit } from '@/types/order'
import type { ClientCtx } from './Client360'
import { Section } from './bits'
import { ClientOrders } from './ClientOrders'

const FEW_SIPS = 5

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
  const [allSips, setAllSips] = useState(false)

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
  const active = data.sips.filter((r) => r.sip.status === 'active').length
  const monthly = data.sips.filter((r) => r.sip.status === 'active').reduce((s, r) => s + r.sip.amount, 0)

  return (
    <div className="space-y-4">
      <Section
        title="SIPs"
        description={data.sips.length ? `${formatCompactINR(monthly)} a month across ${active} active ${active === 1 ? 'SIP' : 'SIPs'}` : undefined}
        action={
          <Button asChild size="sm" disabled={client.kyc === 'pending'}>
            <Link to={newSip}>
              <Plus />
              New SIP
            </Link>
          </Button>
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
            <table className="w-full min-w-[820px] text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="py-2 text-left font-medium">Fund</th>
                  <th className="py-2 text-right font-medium">Monthly</th>
                  <th className="py-2 pl-4 text-left font-medium">Debit date</th>
                  <th className="py-2 text-left font-medium">Next debit</th>
                  <th className="py-2 text-left font-medium">Last debit</th>
                  <th className="py-2 text-left font-medium">Mandate</th>
                  <th className="py-2 text-left font-medium">Runs till</th>
                  <th className="py-2">
                    <span className="sr-only">Details</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {(allSips ? data.sips : data.sips.slice(0, FEW_SIPS)).map((r) => (
                  <tr key={r.sip.id} className="cursor-pointer border-b border-dashed last:border-0 hover:bg-muted/40" onClick={() => setOpenSip(r)}>
                    <td className="max-w-64 py-2 pr-3">
                      <span className="block truncate">{productById(r.sip.productId)?.name}</span>
                      {r.sip.status === 'paused' && <span className="text-xs text-muted-foreground">Paused</span>}
                    </td>
                    <td className="py-2 text-right font-medium tabular-nums">{formatCompactINR(r.sip.amount)}</td>
                    <td className="py-2 pl-4">{ordinal(r.sip.day)}</td>
                    <td className="py-2">{r.next ? format(r.next, 'd MMM') : 'Ended'}</td>
                    <td className="py-2">{r.last ? <span className={cn('rounded px-1.5 py-px text-xs', DEBIT_TONE[r.last.status])}>{DEBIT_LABEL[r.last.status]}</span> : '–'}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {r.sip.mandate.bank} ••{r.sip.mandate.last4}
                      <span className={cn('block text-xs text-muted-foreground', r.sip.mandate.status === 'expiring' && 'text-caution-1000')}>{MANDATE_LABEL[r.sip.mandate.status]}</span>
                    </td>
                    <td className="py-2 whitespace-nowrap tabular-nums">{format(parseISO(r.sip.endDate), 'MMM yyyy')}</td>
                    <td className="py-2 pl-2 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Details of the SIP in ${productById(r.sip.productId)?.name}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          setOpenSip(r)
                        }}
                      >
                        Details
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.sips.length > FEW_SIPS && (
              <Button size="sm" variant="outline" className="mt-3" aria-expanded={allSips} onClick={() => setAllSips((v) => !v)}>
                {allSips ? <ChevronUp /> : <ChevronDown />}
                {allSips ? 'View less' : `View more (${data.sips.length - FEW_SIPS})`}
              </Button>
            )}
          </div>
        )}
      </Section>

      <ClientOrders orders={data.orders} batches={data.batches} now={now} onChanged={() => setReload((r) => r + 1)} />

      <SipSheet row={openSip} onClose={() => setOpenSip(null)} />
    </div>
  )
}
