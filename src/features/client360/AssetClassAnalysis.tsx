import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowRightLeft, Loader2, Plus, Repeat, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { createOrder } from '@/api/orders'
import { Button } from '@/components/ui/button'
import { Change, SourceTag } from '@/features/customers/CustomerBits'
import { CAP_LABEL, equitySplit, type CapBucket } from '@/features/customers/insights'
import { formatCompactINR, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import { BUCKET_LABEL, type AssetBucket, type PortfolioHolding } from '@/types/portfolio'
import type { ClientCtx } from './Client360'
import type { AssetClassRow, ClassAction } from './assetClassInsights'
import { BUCKET_COLOR, Empty, Section } from './bits'
import { FUND_ACTION_LABEL, FUND_ACTION_ORDER, fundActionFor, type FundAction, type FundActionKind } from './fundActions'

const ACTION_STYLE: Record<FundActionKind, string> = {
  switch: 'bg-caution-100 text-caution-1000',
  redeem: 'bg-negative-100 text-negative-800',
  wait: 'bg-muted text-foreground',
  move: 'bg-brand-100 text-brand-800',
  add: 'bg-positive-100 text-positive-900',
  hold: 'bg-muted text-muted-foreground',
}

/**
 * One tab per asset class they hold. Each shows how it's doing, how it sits
 * against their model, our points on it, and every holding in it with what to do.
 */
export function AssetClassAnalysis({ holdings, now, goTo, classes, plan }: { holdings: PortfolioHolding[]; now: Date; goTo: ClientCtx['goTo']; classes: AssetClassRow[]; plan: string[] }) {
  const [picked, setPicked] = useState<AssetBucket | null>(null)
  // Starts on the largest financial asset class: property rarely needs action
  const row = classes.find((r) => r.bucket === picked) ?? classes.find((r) => r.bucket !== 'real-estate') ?? classes[0]
  if (!row)
    return (
      <Section title="By asset class" className="lg:col-span-2">
        <Empty>No holdings tracked yet.</Empty>
      </Section>
    )
  const list = holdings.filter((h) => h.bucket === row.bucket).sort((a, b) => b.value - a.value)
  const split = row.bucket === 'equity' ? equitySplit(list) : null

  return (
    <Section title="By asset class" description="Pick an asset class to see how it’s doing, our view on it, and what to do with each holding." className="lg:col-span-2">
      <div role="tablist" aria-label="Asset classes" className="-mx-1 mb-4 flex flex-wrap gap-1.5">
        {classes.map((r) => (
          <button
            key={r.bucket}
            type="button"
            role="tab"
            aria-selected={r.bucket === row.bucket}
            onClick={() => setPicked(r.bucket)}
            className={cn('flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors', r.bucket === row.bucket ? 'border-foreground bg-foreground text-background' : 'hover:bg-muted')}
          >
            <span className="size-2 rounded-full" style={{ background: BUCKET_COLOR[r.bucket] }} />
            {BUCKET_LABEL[r.bucket]}
            <span className={cn('text-xs tabular-nums', r.bucket === row.bucket ? 'opacity-80' : 'text-muted-foreground')}>{formatPct(r.shareOfNetWorth, 0)}</span>
          </button>
        ))}
      </div>

      <div role="tabpanel" aria-label={BUCKET_LABEL[row.bucket]} className="space-y-5">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Value" value={<span className="text-lg">{formatCompactINR(row.value)}</span>} />
          <Stat label="Share of net worth" value={formatPct(row.shareOfNetWorth, 1)} />
          <Stat label="Invested" value={row.bucket === 'cash' ? '–' : formatCompactINR(row.invested)} />
          <Stat label="Gain" value={row.bucket === 'cash' ? '–' : <Signed n={row.gain} />} />
          <Stat label="XIRR" value={<Change value={row.xirr} />} />
          <Stat label="Against their model" value={<Delta row={row} />} />
        </dl>

        <div className="grid gap-5 lg:grid-cols-[1fr_18rem]">
          <div>
            <h3 className="mb-2 text-sm font-medium">Our view</h3>
            {row.insights.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing to flag.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {row.insights.map((i) => (
                  <li key={i.text} className="flex gap-2">
                    <span className={cn('mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground', i.tone === 'warn' && 'bg-caution-1000', i.tone === 'good' && 'bg-positive-800')} />
                    <span>{i.text}</span>
                  </li>
                ))}
              </ul>
            )}
            {row.action && (
              <div className="mt-3">
                <ClassActionButton action={row.action} goTo={goTo} />
              </div>
            )}
          </div>
          {split && split.total > 0 && (
            <div className="space-y-3">
              <div>
                <h3 className="mb-2 text-sm font-medium">By market cap</h3>
                <Bars rows={(['large', 'mid', 'small', 'us'] as CapBucket[]).filter((k) => split.caps.get(k)).map((k) => [CAP_LABEL[k], ((split.caps.get(k) ?? 0) / split.total) * 100])} />
              </div>
              <div>
                <h3 className="mb-2 text-sm font-medium">Top sectors</h3>
                <Bars rows={split.sectors.slice(0, 5).map(([k, v]) => [k, (v / split.total) * 100])} />
              </div>
            </div>
          )}
        </div>

        <div>
          <h3 className="mb-1 text-sm font-medium">Holdings ({list.length})</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="py-1.5 text-left font-medium">Holding</th>
                  <th className="py-1.5 text-right font-medium">Value</th>
                  <th className="py-1.5 text-right font-medium">Of class</th>
                  <th className="py-1.5 text-right font-medium">Gain</th>
                  <th className="py-1.5 text-right font-medium">XIRR</th>
                  <th className="py-1.5 pl-4 text-left font-medium">What to do</th>
                </tr>
              </thead>
              <tbody>
                {list.map((h) => {
                  const fund = h.assetClass === 'mf' || h.assetClass === 'sif'
                  const fa = fund ? fundActionFor(h, now, plan) : null
                  return (
                    <tr key={h.id} className="border-b border-dashed align-top last:border-0">
                      <td className="max-w-72 py-2 pr-3">
                        <span className="block truncate">{h.name}</span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <SourceTag source={h.source} />
                          <span className="truncate">{h.institution}</span>
                        </span>
                      </td>
                      <td className="py-2 text-right font-medium tabular-nums">{formatCompactINR(h.value)}</td>
                      <td className="py-2 text-right tabular-nums">{formatPct((h.value / (row.value || 1)) * 100, 0)}</td>
                      <td className="py-2 text-right">{row.bucket === 'cash' ? <span className="text-muted-foreground">–</span> : <Signed n={h.value - h.invested} />}</td>
                      <td className="py-2 text-right">
                        <Change value={h.xirr} />
                      </td>
                      <td className="py-2 pl-4">
                        {fa ? (
                          <span className={cn('inline-block rounded px-1.5 py-px text-xs', ACTION_STYLE[fa.kind])}>
                            {FUND_ACTION_LABEL[fa.kind]}
                            {fa.to ? ` to ${fa.to.name.replace(/ Fund$/, '')}` : ''}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">–</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {list.some((h) => h.assetClass === 'mf' || h.assetClass === 'sif') && <p className="mt-1 text-xs text-muted-foreground">Why each fund gets its action, and the buttons to act, are in Fund actions below.</p>}
        </div>
      </div>
    </Section>
  )
}

/**
 * Every mutual fund and SIF they hold, grouped by what to do with it:
 * switch, redeem, wait for the exit load, move to Billions, add more, hold.
 */
export function FundActionsSection({ client, actions, goTo }: { client: Client; actions: FundAction[]; goTo: ClientCtx['goTo'] }) {
  const groups = FUND_ACTION_ORDER.map((k) => ({ kind: k, items: actions.filter((a) => a.kind === k) })).filter((g) => g.items.length)
  return (
    <Section title="Fund actions" description="Every fund they hold, against its benchmark, our research and their model portfolio. Most urgent first." className="lg:col-span-2">
      {groups.length === 0 ? (
        <Empty>No mutual funds or SIFs yet.</Empty>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => (
            <div key={g.kind}>
              <h3 className="flex items-center gap-2 border-b pb-1.5 text-sm font-medium">
                <span className={cn('rounded px-1.5 py-px text-xs', ACTION_STYLE[g.kind])}>{FUND_ACTION_LABEL[g.kind]}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {g.items.length} {g.items.length === 1 ? 'fund' : 'funds'} · {formatCompactINR(g.items.reduce((s, a) => s + a.holding.value, 0))}
                </span>
              </h3>
              <ul className="divide-y divide-dashed">
                {g.items.map((a) => (
                  <FundActionRow key={a.holding.id} a={a} client={client} goTo={goTo} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Section>
  )
}

function FundActionRow({ a, client, goTo }: { a: FundAction; client: Client; goTo: ClientCtx['goTo'] }) {
  const [busy, setBusy] = useState(false)
  const h = a.holding
  const p = a.product
  const first = client.name.split(' ')[0]
  const redeem = async () => {
    setBusy(true)
    try {
      await createOrder({ clientId: client.id, productId: h.productId!, type: 'redeem', amount: h.value, note: a.reason })
      toast.success(`Redemption of ${formatCompactINR(h.value)} sent to ${first}’s app to approve. It’s in the order book.`)
    } catch {
      toast.error('Couldn’t send the redemption. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <li className="grid gap-2 py-2.5 sm:grid-cols-[1fr_7rem_auto] sm:items-start">
      <div className="min-w-0">
        <p className="text-sm">
          {h.name}
          {a.to && (
            <>
              <ArrowRight className="mx-1 inline size-3.5 text-muted-foreground" />
              {a.to.name}
            </>
          )}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <SourceTag source={h.source} />
          {p && (
            <>
              1Y <Change value={p.returns.y1} /> vs benchmark <Change value={p.benchmarkReturns.y1} />
            </>
          )}
          {a.exitLoad > 0 && <span className="text-caution-1000">· exit load {formatCompactINR(a.exitLoad)}</span>}
          {a.tax > 0 && <span>· tax if sold {formatCompactINR(a.tax)}</span>}
        </p>
        <p className="mt-1 text-xs">{a.reason}</p>
      </div>
      <span className="text-sm font-semibold tabular-nums sm:text-right">{formatCompactINR(h.value)}</span>
      <span className="flex gap-1.5 sm:justify-end">
        {a.kind === 'switch' && a.to && (
          <Button asChild size="sm" variant="outline">
            <Link to={`/orders/bulk?clients=${client.id}&product=${h.productId}&type=switch`}>
              <ArrowRightLeft />
              Switch
            </Link>
          </Button>
        )}
        {a.kind === 'redeem' && h.productId && (
          <Button size="sm" variant="outline" disabled={busy} onClick={redeem}>
            {busy ? <Loader2 className="animate-spin" /> : <Undo2 />}
            Redeem
          </Button>
        )}
        {a.kind === 'add' && (
          <Button asChild size="sm" variant="outline">
            <Link to={`/orders/bulk?clients=${client.id}&product=${h.productId}&type=lumpsum`}>
              <Plus />
              Invest more
            </Link>
          </Button>
        )}
        {a.kind === 'move' && (
          <Button size="sm" variant="outline" onClick={() => goTo('products')}>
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
      {rows.map(([label, v]) => (
        <li key={label} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-2">
          <span className="truncate">{label}</span>
          <span className="h-1.5 rounded-full bg-muted">
            <span className="block h-full rounded-full bg-brand-600" style={{ width: `${Math.min(100, v)}%` }} />
          </span>
          <span className="text-right tabular-nums">{formatPct(v, 0)}</span>
        </li>
      ))}
    </ul>
  )
}

function Delta({ row }: { row: AssetClassRow }) {
  if (row.bucket === 'real-estate') return <span className="font-normal text-muted-foreground">Left out</span>
  if (row.delta === null) return <span className="font-normal text-muted-foreground">Not in model</span>
  const d = Math.round(row.delta)
  if (Math.abs(d) <= 2) return <span>On target ({row.target}%)</span>
  return (
    <span className={cn(Math.abs(d) >= 10 && 'text-caution-1000')}>
      {d > 0 ? '+' : '−'}
      {Math.abs(d)} pts {d > 0 ? 'over' : 'under'} <span className="font-normal text-muted-foreground">({row.target}%)</span>
    </span>
  )
}

function ClassActionButton({ action, goTo }: { action: ClassAction; goTo: ClientCtx['goTo'] }) {
  if (action.tab) {
    const tab = action.tab
    return (
      <Button size="sm" variant="outline" onClick={() => goTo(tab)}>
        {action.label}
        <ArrowRight />
      </Button>
    )
  }
  return (
    <Button asChild size="sm" variant="outline">
      <Link to={action.to ?? '/'}>
        {action.label}
        <ArrowRight />
      </Link>
    </Button>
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
