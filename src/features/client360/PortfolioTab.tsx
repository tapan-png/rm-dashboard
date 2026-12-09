import { useState, type ReactNode } from 'react'
import { format, parseISO } from 'date-fns'
import { ArrowDown, ArrowUp, ArrowUpDown, BadgeCheck, Bell, ChevronDown, Link2, Loader2, PencilLine, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { nudgesOf, sendNudge, NUDGE_TEXT, type NudgeKind } from '@/api/customers'
import { Button } from '@/components/ui/button'
import { formatCompactINR, formatINR, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Change, SourceTag } from '@/features/customers/CustomerBits'
import { byBucket, CAP_LABEL, equitySplit, type CapBucket } from '@/features/customers/insights'
import { ASSET_CLASS_LABEL, ASSET_CLASS_ORDER, BUCKET_LABEL, BUCKET_ORDER, type LinkedAccount, type PortfolioHolding } from '@/types/portfolio'
import type { ClientCtx } from './Client360'
import { BUCKET_COLOR, Empty, Section } from './bits'
import { HoldingSheet } from './HoldingSheet'

type Scope = 'all' | 'billions' | 'external'

export function PortfolioTab(ctx: ClientCtx) {
  const { portfolio, summary } = ctx
  const [scope, setScope] = useState<Scope>(summary.billions ? 'all' : 'external')
  const [openHolding, setOpenHolding] = useState<PortfolioHolding | null>(null)
  const holdings = portfolio.holdings.filter((h) => scope === 'all' || (scope === 'billions' ? h.source === 'billions' : h.source !== 'billions'))
  const total = holdings.reduce((s, h) => s + h.value, 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-lg border p-0.5" role="tablist" aria-label="Which holdings">
          {(
            [
              ['all', 'All assets'],
              ['billions', 'Billions'],
              ['external', 'External assets'],
            ] as [Scope, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={scope === id}
              onClick={() => setScope(id)}
              className={cn('h-8 rounded-md px-3 text-sm', scope === id ? 'bg-brand-700 text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Billions sees external assets through Account Aggregator, MF Central and what the client adds in the app.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Section title={scope === 'all' ? 'Net worth tracked' : scope === 'billions' ? 'With Billions' : 'External assets'} className="lg:col-span-2">
          <p className="text-3xl font-semibold tabular-nums">{formatCompactINR(total)}</p>
          {scope === 'all' && summary.netWorth > 0 && (
            <div className="mt-3 grid grid-cols-2 border-y border-dashed">
              <div className="py-3 pr-4">
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <BadgeCheck className="size-3.5 text-brand-700" />
                  Billions
                </span>
                <span className="block text-base font-medium tabular-nums">{formatCompactINR(summary.billions)}</span>
                <span className="text-xs text-muted-foreground">{formatPct(summary.share * 100, 0)} of their assets</span>
              </div>
              <div className="border-l border-dashed py-3 pl-4">
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Link2 className="size-3.5" />
                  External
                </span>
                <span className="block text-base font-medium tabular-nums">{formatCompactINR(summary.external)}</span>
                <span className="text-xs text-muted-foreground">{formatPct((1 - summary.share) * 100, 0)} of their assets</span>
              </div>
            </div>
          )}
          <Allocation holdings={holdings} total={total} />
          <EquitySplit holdings={holdings} />
        </Section>

        <div className="space-y-4">{scope !== 'billions' ? <Tracking ctx={ctx} /> : <BillionsNote ctx={ctx} />}</div>
      </div>

      <Section title="Holdings" description={`${holdings.length} holdings, grouped by asset class, largest first. Click an amount to sort within that class, or a holding for its details.`}>
        {holdings.length === 0 ? (
          <Empty>{scope === 'billions' ? 'Nothing invested through Billions yet.' : 'No external assets tracked yet.'}</Empty>
        ) : (
          <HoldingsTable holdings={holdings} total={total} onOpen={setOpenHolding} />
        )}
      </Section>
      <HoldingSheet holding={openHolding} clientId={ctx.client.id} now={ctx.now} onClose={() => setOpenHolding(null)} />
    </div>
  )
}

function Allocation({ holdings, total }: { holdings: PortfolioHolding[]; total: number }) {
  const buckets = byBucket(holdings)
  const rows = BUCKET_ORDER.filter((b) => (buckets.get(b) ?? 0) > 0)
  if (!total) return null
  return (
    <div className="mt-4 space-y-3">
      <h3 className="text-sm font-medium">Asset class allocation</h3>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-sm" aria-hidden>
        {rows.map((b) => (
          <span key={b} style={{ width: `${((buckets.get(b) ?? 0) / total) * 100}%`, background: BUCKET_COLOR[b] }} />
        ))}
      </div>
      <ul className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
        {rows.map((b) => (
          <li key={b} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: BUCKET_COLOR[b] }} />
            <span className="min-w-0 flex-1 truncate">{BUCKET_LABEL[b]}</span>
            <span className="text-muted-foreground tabular-nums">{formatPct(((buckets.get(b) ?? 0) / total) * 100, 1)}</span>
            <span className="w-20 text-right font-medium tabular-nums">{formatCompactINR(buckets.get(b) ?? 0)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

type SortKey = 'invested' | 'value' | 'gain' | 'xirr'
type Sort = { key: SortKey; dir: 'asc' | 'desc' }

const sortValue = (h: PortfolioHolding, key: SortKey) =>
  key === 'invested' ? h.invested : key === 'value' ? h.value : key === 'gain' ? h.value - h.invested : (h.xirr ?? -999)

function SortBtn({ k, sort, label, onSort, children }: { k: SortKey; sort: Sort; label: string; onSort: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onSort()
      }}
      className={cn('inline-flex items-center gap-1 rounded px-1 tabular-nums hover:bg-background', sort.key === k ? 'text-foreground' : 'text-muted-foreground')}
      aria-label={`Sort ${label} by ${k}, ${sort.key === k && sort.dir === 'desc' ? 'lowest' : 'highest'} first`}
    >
      {children}
      {sort.key === k ? sort.dir === 'desc' ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" /> : <ArrowUpDown className="size-3 opacity-50" />}
    </button>
  )
}

/**
 * Holdings grouped by asset class, largest allocation first. Each amount in a
 * group's header row sorts that group only, highest or lowest first.
 */
function HoldingsTable({ holdings, total, onOpen }: { holdings: PortfolioHolding[]; total: number; onOpen: (h: PortfolioHolding) => void }) {
  const [open, setOpen] = useState<Set<string>>(new Set(ASSET_CLASS_ORDER))
  const [sorts, setSorts] = useState<Record<string, Sort>>({})
  const groups = ASSET_CLASS_ORDER.map((cls) => {
    const items = holdings.filter((h) => h.assetClass === cls)
    const sort = sorts[cls] ?? { key: 'value', dir: 'desc' }
    const sorted = [...items].sort((a, b) => (sortValue(a, sort.key) - sortValue(b, sort.key)) * (sort.dir === 'asc' ? 1 : -1))
    return { cls, items: sorted, sort, sum: items.reduce((s, h) => s + h.value, 0) }
  })
    .filter((g) => g.items.length)
    .sort((a, b) => b.sum - a.sum)
  const toggle = (cls: string) => {
    const next = new Set(open)
    if (next.has(cls)) next.delete(cls)
    else next.add(cls)
    setOpen(next)
  }
  const sortBy = (cls: string, key: SortKey) =>
    setSorts((all) => {
      const cur = all[cls] ?? { key: 'value', dir: 'desc' }
      return { ...all, [cls]: { key, dir: cur.key === key && cur.dir === 'desc' ? 'asc' : 'desc' } }
    })
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b">
            <th className="py-2 text-left font-medium">Holding</th>
            <th className="py-2 text-left font-medium">Source</th>
            <th className="py-2 text-right font-medium">Invested</th>
            <th className="py-2 text-right font-medium">Value</th>
            <th className="py-2 text-right font-medium">Gain</th>
            <th className="py-2 text-right font-medium">XIRR</th>
          </tr>
        </thead>
        {groups.map(({ cls, items, sort, sum }) => {
          const isOpen = open.has(cls)
          const invested = items.reduce((s, h) => s + h.invested, 0)
          return (
            <tbody key={cls}>
              <tr className="cursor-pointer bg-muted/40 hover:bg-muted" onClick={() => toggle(cls)}>
                <td colSpan={2} className="px-2 py-2 font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <ChevronDown className={cn('size-4 transition-transform', !isOpen && '-rotate-90')} />
                    {ASSET_CLASS_LABEL[cls]}
                    <span className="text-xs font-normal text-muted-foreground">
                      {items.length} · {formatPct((sum / total) * 100, 1)}
                    </span>
                  </span>
                </td>
                <td className="py-2 text-right text-xs">
                  <SortBtn k="invested" sort={sort} label={ASSET_CLASS_LABEL[cls]} onSort={() => sortBy(cls, 'invested')}>{cls === 'cash' ? '–' : formatCompactINR(invested)}</SortBtn>
                </td>
                <td className="py-2 text-right font-semibold">
                  <SortBtn k="value" sort={sort} label={ASSET_CLASS_LABEL[cls]} onSort={() => sortBy(cls, 'value')}>{formatCompactINR(sum)}</SortBtn>
                </td>
                <td className="py-2 text-right text-xs">
                  <SortBtn k="gain" sort={sort} label={ASSET_CLASS_LABEL[cls]} onSort={() => sortBy(cls, 'gain')}>Gain</SortBtn>
                </td>
                <td className="py-2 text-right text-xs">
                  <SortBtn k="xirr" sort={sort} label={ASSET_CLASS_LABEL[cls]} onSort={() => sortBy(cls, 'xirr')}>XIRR</SortBtn>
                </td>
              </tr>
              {isOpen &&
                items.map((h) => {
                  const gain = h.value - h.invested
                  const noCost = h.assetClass === 'cash' || h.source === 'manual'
                  return (
                    <tr
                      key={h.id}
                      className="cursor-pointer border-b border-dashed last:border-0 hover:bg-muted/40"
                      onClick={() => onOpen(h)}
                      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen(h))}
                      tabIndex={0}
                      aria-label={`${h.name}: open details`}
                    >
                      <td className="max-w-72 py-2 pr-3 pl-7">
                        <span className="flex items-center gap-2">
                          <span className="truncate">{h.name}</span>
                          {h.distributor && h.source !== 'billions' && <span className="shrink-0 rounded bg-caution-100 px-1.5 py-px text-xs text-caution-1000">Regular elsewhere</span>}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">{detailOf(h)}</span>
                      </td>
                      <td className="py-2 pr-3">
                        <SourceTag source={h.source} detail={h.source === 'aa' ? h.institution : undefined} />
                      </td>
                      <td className="py-2 text-right text-muted-foreground tabular-nums">{noCost ? '–' : formatCompactINR(h.invested)}</td>
                      <td className="py-2 text-right font-medium tabular-nums">{formatCompactINR(h.value)}</td>
                      <td className="py-2 text-right">
                        {noCost ? (
                          <span className="text-muted-foreground">–</span>
                        ) : (
                          <span className="flex flex-col items-end">
                            <span className={cn('tabular-nums', gain >= 0 ? 'text-positive-800' : 'text-negative-800')}>
                              {gain >= 0 ? '+' : '−'}
                              {formatCompactINR(Math.abs(gain))}
                            </span>
                            <Change value={h.invested ? (gain / h.invested) * 100 : null} className="text-xs" />
                          </span>
                        )}
                      </td>
                      <td className="py-2 text-right">{h.xirr !== undefined && !noCost ? <Change value={h.xirr} /> : <span className="text-muted-foreground">–</span>}</td>
                    </tr>
                  )
                })}
            </tbody>
          )
        })}
      </table>
    </div>
  )
}

function detailOf(h: PortfolioHolding) {
  const bits: string[] = []
  if (h.source !== 'manual') bits.push(h.institution)
  if (h.plan) bits.push(h.plan === 'direct' ? 'Direct plan' : h.distributor ? `Regular plan via ${h.distributor.name} (${h.distributor.arn})` : 'Regular plan')
  if (h.ratePct) bits.push(`${h.ratePct}% a year`)
  if (h.maturity) bits.push(`matures ${format(parseISO(h.maturity), 'd MMM yyyy')}`)
  if (h.account && h.assetClass !== 'equity') bits.push(h.account)
  if (h.assetClass !== 'cash' && h.source !== 'manual') bits.push(`since ${format(parseISO(h.since), 'MMM yyyy')}`)
  return bits.join(' · ')
}

const ACCOUNT_STATUS: Record<LinkedAccount['status'], { label: string; cls: string }> = {
  active: { label: 'Active', cls: 'bg-positive-100 text-positive-900' },
  updating: { label: 'Updating', cls: 'bg-brand-100 text-brand-800' },
  expired: { label: 'Consent expired', cls: 'bg-negative-100 text-negative-800' },
}

function NudgeButton({ ctx, kind, label }: { ctx: ClientCtx; kind: NudgeKind; label: string }) {
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(() => nudgesOf(ctx.client.id).some((n) => n.kind === kind))
  if (sent) return <p className="text-xs text-muted-foreground">Nudge sent to their app.</p>
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          await sendNudge(ctx.client.id, kind)
          setSent(true)
          toast.success(`Sent “${NUDGE_TEXT[kind]}” to ${ctx.client.name.split(' ')[0]}’s app.`)
        } catch {
          toast.error('Couldn’t send that. Try again.')
        } finally {
          setBusy(false)
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Bell />}
      {label}
    </Button>
  )
}

/** "Track all assets" (AA + MF Central) and "Individual assets" (added by hand), as in the app's Portfolio */
function Tracking({ ctx }: { ctx: ClientCtx }) {
  const { portfolio, summary } = ctx
  const accounts = portfolio.accounts
  const manual = portfolio.holdings.filter((h) => h.source === 'manual')
  const hasAa = accounts.some((a) => a.source === 'aa')
  const expired = accounts.some((a) => a.status === 'expired')
  return (
    <>
      <Section title="Track all assets" description="Linked through Account Aggregator and MF Central.">
        {accounts.length === 0 ? (
          <div className="space-y-3">
            <Empty>{ctx.client.name.split(' ')[0]} hasn’t linked any accounts.</Empty>
            <NudgeButton ctx={ctx} kind="track-assets" label="Nudge to track all assets" />
          </div>
        ) : (
          <div className="space-y-3">
            <ul className="divide-y text-sm">
              {accounts.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-3 py-2 first:pt-0">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{a.institution}</span>
                    <span className="block text-xs text-muted-foreground">
                      {a.kind} · {a.account} · {a.source === 'aa' ? 'AA' : 'MF Central'}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {a.status === 'expired'
                        ? `Consent ended ${format(parseISO(a.consentUntil!), 'd MMM')}. Values are old.`
                        : a.consentUntil
                          ? `Consent valid till ${format(parseISO(a.consentUntil), 'MMM yyyy')}`
                          : `Synced ${format(parseISO(a.lastSyncAt), 'd MMM')}`}
                    </span>
                  </span>
                  <span className={cn('shrink-0 rounded px-1.5 py-px text-xs', ACCOUNT_STATUS[a.status].cls)}>{ACCOUNT_STATUS[a.status].label}</span>
                </li>
              ))}
            </ul>
            {expired && <NudgeButton ctx={ctx} kind="renew-consent" label="Nudge to renew consent" />}
            {!hasAa && (
              <>
                <p className="text-xs text-muted-foreground">Only MF Central is linked. Banks, demats and NPS need Account Aggregator.</p>
                <NudgeButton ctx={ctx} kind="track-assets" label="Nudge to link the rest" />
              </>
            )}
          </div>
        )}
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5" />
          Powered by MF Central and RBI-regulated Account Aggregator Finvu
        </p>
      </Section>

      <Section title="Individual assets" description="Added by the client in the app.">
        {manual.length === 0 ? (
          <Empty>Nothing added by hand. In the app they can add property, gold, EPF and unlisted shares.</Empty>
        ) : (
          <ul className="divide-y text-sm">
            {manual.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 py-2 first:pt-0">
                <span className="flex min-w-0 items-center gap-2">
                  <PencilLine className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0">
                    <span className="block truncate">{h.name}</span>
                    <span className="text-xs text-muted-foreground">{ASSET_CLASS_LABEL[h.assetClass]}</span>
                  </span>
                </span>
                <span className="font-medium tabular-nums">{formatCompactINR(h.value)}</span>
              </li>
            ))}
          </ul>
        )}
        {summary.tracking !== 'none' && <p className="mt-3 text-xs text-muted-foreground">Values are the client’s own estimates.</p>}
      </Section>
    </>
  )
}

function BillionsNote({ ctx }: { ctx: ClientCtx }) {
  const bil = ctx.portfolio.holdings.filter((h) => h.source === 'billions')
  const invested = bil.reduce((s, h) => s + h.invested, 0)
  const value = bil.reduce((s, h) => s + h.value, 0)
  return (
    <Section title="Through Billions">
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Invested</dt>
          <dd className="font-medium tabular-nums">{formatINR(invested)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Gain</dt>
          <dd className="font-medium">
            <span className={cn('tabular-nums', value >= invested ? 'text-positive-800' : 'text-negative-800')}>
              {value >= invested ? '+' : '−'}
              {formatCompactINR(Math.abs(value - invested))}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">XIRR</dt>
          <dd className="font-medium">
            <Change value={ctx.summary.xirr} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Holdings</dt>
          <dd className="font-medium tabular-nums">{bil.length}</dd>
        </div>
      </dl>
    </Section>
  )
}

const CAP_COLOR: Record<CapBucket, string> = { large: 'var(--chart-1)', mid: 'var(--chart-2)', small: 'var(--chart-4)', us: 'var(--chart-3)' }

/** Market cap and sector split of the equity part, inside the net worth box; funds counted by what they hold */
function EquitySplit({ holdings }: { holdings: PortfolioHolding[] }) {
  const { caps, total, sectors } = equitySplit(holdings)
  if (!total) return null
  const pct = (v: number) => (v / total) * 100
  const caps4 = (['large', 'mid', 'small', 'us'] as CapBucket[]).filter((k) => (caps.get(k) ?? 0) > 0)
  const top = sectors[0]
  const smallMid = pct((caps.get('small') ?? 0) + (caps.get('mid') ?? 0))
  return (
    <div className="mt-5 grid gap-6 border-t pt-4 md:grid-cols-2">
      <div className="min-w-0 space-y-3">
        <div>
          <h3 className="text-sm font-medium">Market cap split</h3>
          <p className="text-xs text-muted-foreground">Across stocks, baskets, equity funds and PMS ({formatCompactINR(total)}). US stocks left out.</p>
        </div>
        <div className="flex h-3 gap-0.5 overflow-hidden rounded-sm" aria-hidden>
          {caps4.map((k) => (
            <span key={k} style={{ width: `${pct(caps.get(k)!)}%`, background: CAP_COLOR[k] }} />
          ))}
        </div>
        <ul className="space-y-1.5 text-sm">
          {caps4.map((k) => (
            <li key={k} className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm" style={{ background: CAP_COLOR[k] }} />
              <span className="flex-1">{CAP_LABEL[k]}</span>
              <span className="text-muted-foreground tabular-nums">{formatPct(pct(caps.get(k)!), 1)}</span>
              <span className="w-20 text-right font-medium tabular-nums">{formatCompactINR(caps.get(k)!)}</span>
            </li>
          ))}
        </ul>
        {smallMid >= 40 && <p className="rounded-md bg-caution-100 px-3 py-2 text-xs text-caution-1000">{formatPct(smallMid, 0)} of their equity is in mid and small caps, which swing more in a fall.</p>}
      </div>
      <div className="min-w-0 space-y-3">
        <div>
          <h3 className="text-sm font-medium">Sector concentration</h3>
          <p className="text-xs text-muted-foreground">Same assets, by sector.</p>
        </div>
        <ul className="space-y-2 text-sm">
          {sectors.slice(0, 6).map(([name, v]) => (
            <li key={name}>
              <span className="flex justify-between gap-3">
                <span className="truncate">{name}</span>
                <span className="tabular-nums text-muted-foreground">{formatPct(pct(v), 1)}</span>
              </span>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-brand-600" style={{ width: `${pct(v)}%` }} />
              </span>
            </li>
          ))}
        </ul>
        {top && pct(top[1]) >= 30 && (
          <p className="rounded-md bg-caution-100 px-3 py-2 text-xs text-caution-1000">
            {formatPct(pct(top[1]), 0)} of their equity is in {top[0].toLowerCase()} companies.
          </p>
        )}
      </div>
    </div>
  )
}
