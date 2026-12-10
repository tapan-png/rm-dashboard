import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { MessageCircle, Pencil, Phone, Users, Video, type LucideIcon } from 'lucide-react'
import { BOOK_RM, getRmActivity, hasCustomTargets } from '@/api/leaderboard'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty } from '@/features/client360/bits'
import { formatCompactINR, formatNumber, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ORDER_TYPE_LABEL, statusLabel } from '@/types/order'
import { PRODUCT_TYPE_LABEL, type ProductType } from '@/types/product'
import { PaceChip, ProgressBar } from './bits'
import { ActivityChart } from './charts'
import { formatKra, standingBadge, TONE_CHIP, TONE_DOT, unitSuffix } from './kraFormat'
import { INTERACTION_LABEL, KRA_LIST, type InteractionKind, type PeriodInfo, type RmActivity, type RmStanding } from './types'

const KIND_ICON: Record<InteractionKind, LucideIcon> = { call: Phone, video: Video, meeting: Users, whatsapp: MessageCircle }
const SHOW = 10
const PLURAL: Record<InteractionKind, string> = { call: 'Calls', video: 'Video calls', meeting: 'Meetings', whatsapp: 'WhatsApp chats' }

/** One RM's KRAs, who they spoke to and what they sold, for admins. */
export function RmSheet({ rm, n, period, canEdit, onEditTargets, onClose }: { rm: RmStanding; n: number; period: PeriodInfo; canEdit: boolean; onEditTargets: () => void; onClose: () => void }) {
  const badge = standingBadge(rm.rank, n, rm.score)
  const custom = hasCustomTargets(rm.rmId, period.id)
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-2xl" onFocusOutside={(e) => e.preventDefault()}>
        <SheetHeader className="border-b">
          <SheetTitle className="text-base">{rm.name}</SheetTitle>
          <SheetDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{rm.city}</span>
            <span aria-hidden>·</span>
            <span className="tabular-nums">
              #{rm.rank} of {n}, score {rm.score}
            </span>
            <span className={cn('rounded px-1.5 text-xs font-medium', TONE_CHIP[badge.tone])}>{badge.label}</span>
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 px-4 pb-6">
          <section aria-labelledby="rm-kras">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <h3 id="rm-kras" className="text-sm font-medium">
                  KRAs, {period.label}
                </h3>
                {custom && <p className="text-xs text-muted-foreground">Targets set by an admin</p>}
              </div>
              {canEdit && (
                <Button variant="outline" size="sm" onClick={onEditTargets}>
                  <Pencil data-icon="inline-start" />
                  Edit targets
                </Button>
              )}
            </div>
            <ul className="divide-y">
              {KRA_LIST.map((k) => {
                const r = rm.kras[k.id]
                return (
                  <li key={k.id} className="space-y-1.5 py-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                      <span className="font-medium">{k.label}</span>
                      <span className="flex items-center gap-2">
                        <span className="tabular-nums">
                          <span className="font-semibold">{formatKra(k.unit, r.achieved)}</span>
                          <span className="text-muted-foreground">
                            {' '}
                            of {formatKra(k.unit, r.target)}
                            {unitSuffix(k.unit)}
                          </span>
                        </span>
                        <span className="w-10 text-right text-xs font-medium tabular-nums">{formatPct(r.pct, 0)}</span>
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <ProgressBar r={r} className="flex-1" />
                      <PaceChip r={r} />
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>

          <Activity rm={rm} period={period} />
        </div>
      </SheetContent>
    </Sheet>
  )
}

function Activity({ rm, period }: { rm: RmStanding; period: PeriodInfo }) {
  const [activity, setActivity] = useState<RmActivity | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [allTalks, setAllTalks] = useState(false)
  const [allOrders, setAllOrders] = useState(false)
  const [now] = useState(() => new Date())

  useEffect(() => {
    let live = true
    getRmActivity(rm.rmId, period.id)
      .then((a) => live && (setActivity(a), setError(false)))
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [rm.rmId, period.id, attempt])

  if (error)
    return (
      <div className="py-6 text-center text-sm">
        <p>Couldn’t load {rm.name.split(' ')[0]}’s activity.</p>
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => {
            setError(false)
            setActivity(null)
            setAttempt((a) => a + 1)
          }}
        >
          Try again
        </Button>
      </div>
    )

  if (!activity)
    return (
      <div className="space-y-3">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    )

  const { interactions, orders } = activity
  const counts = (Object.keys(INTERACTION_LABEL) as InteractionKind[]).map((k) => ({ kind: k, n: interactions.filter((i) => i.kind === k).length }))
  const reached = new Set(interactions.map((i) => i.clientName)).size
  const byType = (Object.keys(PRODUCT_TYPE_LABEL) as ProductType[])
    .map((t) => {
      const of = orders.filter((o) => o.productType === t)
      return { type: t, n: of.length, amount: of.filter((o) => o.status === 'completed' && o.type !== 'sip' && o.type !== 'redeem').reduce((s, o) => s + o.amount, 0) }
    })
    .filter((t) => t.n > 0)
  const talks = allTalks ? interactions : interactions.slice(0, SHOW)
  const shownOrders = allOrders ? orders : orders.slice(0, SHOW)
  const linkable = rm.rmId === BOOK_RM

  return (
    <>
      <section aria-labelledby="rm-activity" className="space-y-3">
        <div>
          <h3 id="rm-activity" className="text-sm font-medium">
            Conversations, last 30 days
          </h3>
          <p className="text-xs text-muted-foreground">Calls and meetings from their calendar, and WhatsApp chats with customers</p>
        </div>
        <dl className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {counts.map((c) => (
            <div key={c.kind}>
              <dt className="text-xs text-muted-foreground">{PLURAL[c.kind]}</dt>
              <dd className="text-base font-semibold tabular-nums">{formatNumber(c.n)}</dd>
            </div>
          ))}
          <div>
            <dt className="text-xs text-muted-foreground">Customers reached</dt>
            <dd className="text-base font-semibold tabular-nums">{formatNumber(reached)}</dd>
          </div>
        </dl>
        {interactions.length === 0 ? (
          <Empty>No calls, meetings or chats in the last 30 days.</Empty>
        ) : (
          <>
            <ActivityChart interactions={interactions} now={now} />
            <ol className="divide-y">
              {talks.map((i) => {
                const Icon = KIND_ICON[i.kind]
                return (
                  <li key={i.id} className="flex gap-3 py-2 text-sm">
                    <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label={INTERACTION_LABEL[i.kind]} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                        {i.clientId && linkable ? (
                          <Link to={`/customers/clients/${i.clientId}?tab=activity`} className="font-medium hover:underline">
                            {i.clientName}
                          </Link>
                        ) : (
                          <span className="font-medium">{i.clientName}</span>
                        )}
                        <span className="text-xs text-muted-foreground tabular-nums">{format(parseISO(i.at), 'd MMM, h:mm a')}</span>
                      </span>
                      <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                        <span>
                          {INTERACTION_LABEL[i.kind]} · {i.topic}
                        </span>
                        <span className="flex items-center gap-1">
                          <span className={cn('size-1.5 rounded-full', TONE_DOT[i.tone])} aria-hidden />
                          {i.outcome}
                        </span>
                      </span>
                    </span>
                  </li>
                )
              })}
            </ol>
            {interactions.length > SHOW && (
              <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setAllTalks((v) => !v)}>
                {allTalks ? 'Show fewer' : `Show all ${interactions.length}`}
              </Button>
            )}
          </>
        )}
      </section>

      <section aria-labelledby="rm-sales" className="space-y-3">
        <div>
          <h3 id="rm-sales" className="text-sm font-medium">
            Orders since {format(period.start, 'd MMM')}
          </h3>
          <p className="text-xs text-muted-foreground">Every order they started for a client, by product type. Amounts are completed orders, without SIPs and redemptions.</p>
        </div>
        {orders.length === 0 ? (
          <Empty>No orders this period.</Empty>
        ) : (
          <>
            <ul className="flex flex-wrap gap-2">
              {byType.map((t) => (
                <li key={t.type} className="rounded-lg bg-muted px-3 py-2">
                  <span className="block text-xs text-muted-foreground">{PRODUCT_TYPE_LABEL[t.type].short}</span>
                  <span className="text-sm font-semibold tabular-nums">{formatNumber(t.n)}</span>
                  {t.amount > 0 && <span className="ml-1.5 text-xs tabular-nums text-muted-foreground">{formatCompactINR(t.amount)}</span>}
                </li>
              ))}
            </ul>
            <div className="-mx-4 overflow-x-auto px-4">
              <table className="w-full min-w-[520px] text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th className="py-2 pr-2 text-left font-medium">Date</th>
                    <th className="px-2 py-2 text-left font-medium">Client</th>
                    <th className="px-2 py-2 text-left font-medium">Product</th>
                    <th className="px-2 py-2 text-right font-medium">Amount</th>
                    <th className="py-2 pl-2 text-left font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {shownOrders.map((o) => (
                    <tr key={o.id} className="border-b last:border-0 align-top">
                      <td className="py-2 pr-2 text-xs whitespace-nowrap text-muted-foreground tabular-nums">{format(parseISO(o.at), 'd MMM')}</td>
                      <td className="px-2 py-2">
                        {o.clientId && linkable ? (
                          <Link to={`/customers/clients/${o.clientId}?tab=orders`} className="hover:underline">
                            {o.clientName}
                          </Link>
                        ) : (
                          o.clientName
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <span className="block max-w-52 truncate" title={o.productName}>
                          {o.productName}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {PRODUCT_TYPE_LABEL[o.productType].short} · {ORDER_TYPE_LABEL[o.type]}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-right font-medium whitespace-nowrap tabular-nums">
                        {formatCompactINR(o.amount)}
                        {o.type === 'sip' && <span className="font-normal text-muted-foreground"> /mo</span>}
                      </td>
                      <td className="py-2 pl-2 text-xs whitespace-nowrap">{statusLabel(o)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {orders.length > SHOW && (
              <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setAllOrders((v) => !v)}>
                {allOrders ? 'Show fewer' : `Show all ${orders.length}`}
              </Button>
            )}
          </>
        )}
      </section>
    </>
  )
}
