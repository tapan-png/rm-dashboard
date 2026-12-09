import { useState, type ComponentType, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowRightLeft, CircleCheck, Hourglass, Loader2, MessageSquareQuote, Plus, Repeat, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { createOrder } from '@/api/orders'
import { Button } from '@/components/ui/button'
import { Change, SourceTag } from '@/features/customers/CustomerBits'
import { CAP_LABEL, equitySplit, type CapBucket } from '@/features/customers/insights'
import { formatCompactINR, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import type { AssetClass } from '@/types/portfolio'
import type { ClientCtx } from './Client360'
import type { AssetView } from './assetInsights'
import { Empty, Section } from './bits'
import { FUND_ACTION_LABEL, FUND_ACTION_ORDER, fundActionFor, type FundAction, type FundActionKind } from './fundActions'

const ACTION_META: Record<FundActionKind, { icon: ComponentType<{ className?: string }>; pill: string; tile: string; bar: string; hint: string }> = {
  switch: { icon: ArrowRightLeft, pill: 'bg-caution-600 text-primary-foreground', tile: 'bg-caution-100 text-caution-1000', bar: 'border-l-caution-600', hint: 'Lagging or on research’s sell list' },
  redeem: { icon: Undo2, pill: 'bg-negative-700 text-primary-foreground', tile: 'bg-negative-100 text-negative-800', bar: 'border-l-negative-700', hint: 'Book a loss or exit a weak fund' },
  wait: { icon: Hourglass, pill: 'bg-caution-200 text-caution-1000', tile: 'bg-caution-100 text-caution-1000', bar: 'border-l-caution-200', hint: 'Switch once the exit load ends' },
  move: { icon: Repeat, pill: 'bg-brand-700 text-primary-foreground', tile: 'bg-brand-100 text-brand-800', bar: 'border-l-brand-700', hint: 'Regular plans with other distributors' },
  add: { icon: Plus, pill: 'bg-positive-700 text-primary-foreground', tile: 'bg-positive-100 text-positive-900', bar: 'border-l-positive-700', hint: 'Strong funds worth adding to' },
  hold: { icon: CircleCheck, pill: 'bg-muted text-foreground', tile: 'bg-muted text-foreground', bar: 'border-l-border', hint: 'Doing their job' },
}

const FUNDS: AssetClass[] = ['mf', 'sif']

/**
 * One tab per asset they hold (mutual funds, stocks, FDs, gold…). Each shows
 * how it's doing, what we see in it, lines to use with the client, and every
 * holding with what to do.
 */
export function AssetAnalysis({ views, now, plan }: { views: AssetView[]; now: Date; plan: string[] }) {
  const [picked, setPicked] = useState<AssetClass | null>(null)
  // Starts on the largest financial asset: property rarely needs action
  const v = views.find((x) => x.assetClass === picked) ?? views.find((x) => x.assetClass !== 'real-estate') ?? views[0]
  if (!v)
    return (
      <Section title="By asset" className="lg:col-span-2">
        <Empty>No holdings tracked yet.</Empty>
      </Section>
    )
  const split = v.assetClass === 'mf' || v.assetClass === 'equity' ? equitySplit(v.holdings) : null
  const cash = v.assetClass === 'cash'

  return (
    <Section title="By asset" description="Pick an asset to see how it’s doing, what we see in it, and what to say about it." className="lg:col-span-2">
      <div role="tablist" aria-label="Assets" className="-mx-1 mb-4 flex flex-wrap gap-1.5">
        {views.map((x) => (
          <button
            key={x.assetClass}
            type="button"
            role="tab"
            aria-selected={x.assetClass === v.assetClass}
            onClick={() => setPicked(x.assetClass)}
            className={cn('flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors', x.assetClass === v.assetClass ? 'border-foreground bg-foreground text-background' : 'hover:bg-muted')}
          >
            {x.label}
            <span className={cn('text-xs tabular-nums', x.assetClass === v.assetClass ? 'opacity-80' : 'text-muted-foreground')}>{formatCompactINR(x.value)}</span>
          </button>
        ))}
      </div>

      <div role="tabpanel" aria-label={v.label} className="space-y-5">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Value" value={<span className="text-lg">{formatCompactINR(v.value)}</span>} />
          <Stat label="Share of net worth" value={formatPct(v.shareOfNetWorth, 1)} />
          <Stat label="Invested" value={cash ? '–' : formatCompactINR(v.invested)} />
          <Stat label="Gain" value={cash ? '–' : <Signed n={v.gain} />} />
          <Stat label="XIRR" value={<Change value={v.xirr} />} />
          <Stat label="With Billions" value={formatPct((v.withBillions / (v.value || 1)) * 100, 0)} />
        </dl>

        <div className="grid gap-5 lg:grid-cols-2">
          <div>
            <h3 className="mb-2 text-sm font-medium">What we see</h3>
            <ul className="space-y-1.5 text-sm">
              {v.insights.map((i) => (
                <li key={i.text} className="flex gap-2">
                  <span className={cn('mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground', i.tone === 'warn' && 'bg-caution-600', i.tone === 'good' && 'bg-positive-700')} />
                  <span>{i.text}</span>
                </li>
              ))}
            </ul>
            {split && split.total > 0 && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <h4 className="mb-1.5 text-xs text-muted-foreground">By market cap</h4>
                  <Bars rows={(['large', 'mid', 'small', 'us'] as CapBucket[]).filter((k) => split.caps.get(k)).map((k) => [CAP_LABEL[k], ((split.caps.get(k) ?? 0) / split.total) * 100])} />
                </div>
                <div>
                  <h4 className="mb-1.5 text-xs text-muted-foreground">Top sectors</h4>
                  <Bars rows={split.sectors.slice(0, 4).map(([k, n]) => [k, (n / split.total) * 100])} />
                </div>
              </div>
            )}
          </div>
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-medium">
              <MessageSquareQuote className="size-4 text-brand-700" />
              What to say
            </h3>
            {v.talk.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing in particular to raise.</p>
            ) : (
              <ul className="space-y-2">
                {v.talk.map((t) => (
                  <li key={t} className="border-l-2 border-brand-300 pl-3 text-sm">
                    {t}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div>
          <h3 className="mb-1 text-sm font-medium">Holdings ({v.holdings.length})</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="py-1.5 text-left font-medium">Holding</th>
                  <th className="py-1.5 text-right font-medium">Value</th>
                  <th className="py-1.5 text-right font-medium">Share</th>
                  <th className="py-1.5 text-right font-medium">Gain</th>
                  <th className="py-1.5 text-right font-medium">XIRR</th>
                  {FUNDS.includes(v.assetClass) && <th className="py-1.5 pl-4 text-left font-medium">What to do</th>}
                </tr>
              </thead>
              <tbody>
                {v.holdings.map((h) => {
                  const fa = FUNDS.includes(h.assetClass) ? fundActionFor(h, now, plan) : null
                  return (
                    <tr key={h.id} className="border-b border-dashed align-top last:border-0">
                      <td className="max-w-80 py-2 pr-3">
                        <span className="block truncate">{h.name}</span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <SourceTag source={h.source} />
                          <span className="truncate">{h.institution}</span>
                        </span>
                      </td>
                      <td className="py-2 text-right font-medium tabular-nums">{formatCompactINR(h.value)}</td>
                      <td className="py-2 text-right tabular-nums">{formatPct((h.value / (v.value || 1)) * 100, 0)}</td>
                      <td className="py-2 text-right">{cash ? <span className="text-muted-foreground">–</span> : <Signed n={h.value - h.invested} />}</td>
                      <td className="py-2 text-right">
                        <Change value={cash ? null : h.xirr} />
                      </td>
                      {fa && (
                        <td className="py-2 pl-4">
                          <ActionPill kind={fa.kind} />
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Section>
  )
}

function ActionPill({ kind, className }: { kind: FundActionKind; className?: string }) {
  const M = ACTION_META[kind]
  const Icon = M.icon
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', M.pill, className)}>
      <Icon className="size-3" />
      {FUND_ACTION_LABEL[kind]}
    </span>
  )
}

/**
 * Every mutual fund and SIF they hold, by what to do with it. Tiles at the top
 * count each action and filter the list.
 */
export function FundActionsSection({ client, actions, goTo }: { client: Client; actions: FundAction[]; goTo: ClientCtx['goTo'] }) {
  const [filter, setFilter] = useState<FundActionKind | 'all'>('all')
  const groups = FUND_ACTION_ORDER.map((k) => ({ kind: k, items: actions.filter((a) => a.kind === k) })).filter((g) => g.items.length)
  const shown = filter === 'all' ? actions : actions.filter((a) => a.kind === filter)
  const toAct = actions.filter((a) => a.kind !== 'hold')

  return (
    <Section
      title="Fund actions"
      description={toAct.length ? `${toAct.length} of their ${actions.length} funds need something done, worth ${formatCompactINR(toAct.reduce((s, a) => s + a.holding.value, 0))}.` : 'Every fund is doing its job.'}
      className="lg:col-span-2"
    >
      {groups.length === 0 ? (
        <Empty>No mutual funds or SIFs yet.</Empty>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {groups.map((g) => {
              const M = ACTION_META[g.kind]
              const Icon = M.icon
              const on = filter === g.kind
              return (
                <button
                  key={g.kind}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setFilter(on ? 'all' : g.kind)}
                  className={cn('rounded-lg p-3 text-left transition-shadow', M.tile, on ? 'ring-2 ring-foreground' : 'hover:ring-1 hover:ring-foreground/30')}
                >
                  <span className="flex items-center gap-1.5 text-xs font-medium">
                    <Icon className="size-3.5" />
                    {FUND_ACTION_LABEL[g.kind]}
                  </span>
                  <span className="mt-1 block text-xl font-semibold tabular-nums">{g.items.length}</span>
                  <span className="block text-xs tabular-nums opacity-80">{formatCompactINR(g.items.reduce((s, a) => s + a.holding.value, 0))}</span>
                </button>
              )
            })}
          </div>
          {filter !== 'all' && (
            <p className="text-xs text-muted-foreground">
              {ACTION_META[filter].hint}.{' '}
              <button type="button" className="text-brand-800 hover:underline" onClick={() => setFilter('all')}>
                Show all
              </button>
            </p>
          )}
          <ul className="space-y-2">
            {shown.map((a) => (
              <FundActionRow key={a.holding.id} a={a} client={client} goTo={goTo} />
            ))}
          </ul>
        </div>
      )}
    </Section>
  )
}

function FundActionRow({ a, client, goTo }: { a: FundAction; client: Client; goTo: ClientCtx['goTo'] }) {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const h = a.holding
  const p = a.product
  const first = client.name.split(' ')[0]
  const redeem = async () => {
    setBusy(true)
    try {
      await createOrder({ clientId: client.id, productId: h.productId!, type: 'redeem', amount: h.value, note: a.reason })
      toast.success(`Redemption of ${formatCompactINR(h.value)} sent to ${first}’s app to approve. It’s in the order book.`)
      setDone(true)
    } catch {
      toast.error('Couldn’t send the redemption. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <li className={cn('grid gap-3 border-l-4 py-2 pl-3 sm:grid-cols-[1fr_auto] sm:items-center', ACTION_META[a.kind].bar, a.kind === 'hold' && 'opacity-80')}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <ActionPill kind={a.kind} />
          <span className="text-sm font-medium">
            {h.name}
            {a.to && (
              <>
                <ArrowRight className="mx-1 inline size-3.5 text-muted-foreground" />
                {a.to.name}
              </>
            )}
          </span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{a.reason}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <SourceTag source={h.source} />
          <span className="font-medium text-foreground tabular-nums">{formatCompactINR(h.value)}</span>
          {p && (
            <span className="inline-flex items-center gap-1">
              1Y <Change value={p.returns.y1} /> vs <Change value={p.benchmarkReturns.y1} />
            </span>
          )}
          {a.exitLoad > 0 && <span className="text-caution-1000">Exit load {formatCompactINR(a.exitLoad)}</span>}
          {a.tax > 0 && <span>Tax if sold {formatCompactINR(a.tax)}</span>}
        </p>
      </div>
      <span className="flex gap-1.5 sm:justify-end">
        {a.kind === 'switch' && a.to && (
          <Button asChild size="sm">
            <Link to={`/orders/bulk?clients=${client.id}&product=${h.productId}&type=switch`}>
              <ArrowRightLeft />
              Switch
            </Link>
          </Button>
        )}
        {a.kind === 'redeem' && h.productId && (
          <Button size="sm" variant={done ? 'outline' : 'destructive'} disabled={busy || done} onClick={redeem}>
            {busy ? <Loader2 className="animate-spin" /> : <Undo2 />}
            {done ? 'Sent to app' : 'Redeem'}
          </Button>
        )}
        {a.kind === 'add' && (
          <Button asChild size="sm">
            <Link to={`/orders/bulk?clients=${client.id}&product=${h.productId}&type=lumpsum`}>
              <Plus />
              Invest more
            </Link>
          </Button>
        )}
        {a.kind === 'move' && (
          <Button size="sm" onClick={() => goTo('products')}>
            <Repeat />
            Change ARN
          </Button>
        )}
      </span>
    </li>
  )
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold tabular-nums">{value}</dd>
    </div>
  )
}

function Bars({ rows }: { rows: [string, number][] }) {
  return (
    <ul className="space-y-1.5 text-xs">
      {rows.map(([label, n]) => (
        <li key={label} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-2">
          <span className="truncate">{label}</span>
          <span className="h-1.5 rounded-full bg-muted">
            <span className="block h-full rounded-full bg-brand-600" style={{ width: `${Math.min(100, n)}%` }} />
          </span>
          <span className="text-right tabular-nums">{formatPct(n, 0)}</span>
        </li>
      ))}
    </ul>
  )
}

function Signed({ n }: { n: number }) {
  return (
    <span className={cn('tabular-nums', n > 0 ? 'text-positive-800' : n < 0 ? 'text-negative-800' : '')}>
      {n > 0 ? '+' : n < 0 ? '−' : ''}
      {formatCompactINR(Math.abs(n))}
    </span>
  )
}
