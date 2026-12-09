import { Link } from 'react-router-dom'
import { ArrowRight, ArrowRightLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatCompactINR, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Change, SourceTag } from '@/features/customers/CustomerBits'
import { byBucket, CONCENTRATED, concentration, lagging, overlaps, taxView } from '@/features/customers/insights'
import { defaultModelFor } from '@/mocks/engagement'
import { BUCKET_LABEL, BUCKET_ORDER } from '@/types/portfolio'
import type { ClientCtx } from './Client360'
import { assetClassRows, modelMixFor, type AssetClassRow, type ClassAction } from './assetClassInsights'
import { BUCKET_COLOR, Empty, Section } from './bits'

export function AnalysisTab({ client, portfolio, now, goTo }: ClientCtx) {
  const holdings = portfolio.holdings
  const lag = lagging(holdings)
  const ov = overlaps(holdings)
  const conc = concentration(holdings)
  const tax = taxView(holdings, now)
  const fin = holdings.filter((h) => h.assetClass !== 'real-estate')
  const finTotal = fin.reduce((s, h) => s + h.value, 0)
  const buckets = byBucket(fin)

  // Model mix for their risk profile, by bucket
  const model = defaultModelFor(client)
  const modelMix = modelMixFor(client)
  const classes = assetClassRows(client, holdings, now)

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="Mix against their model" description={`Financial assets, everywhere, against ${model.name} for a ${client.riskProfile} profile. Property left out.`} className="lg:col-span-2">
        {!finTotal ? (
          <Empty>Nothing to compare yet.</Empty>
        ) : (
          <ul className="space-y-2.5 text-sm">
            {BUCKET_ORDER.filter((b) => b !== 'real-estate' && ((buckets.get(b) ?? 0) > 0 || modelMix.has(b))).map((b) => {
              const now = ((buckets.get(b) ?? 0) / finTotal) * 100
              const target = modelMix.get(b) ?? 0
              return (
                <li key={b} className="grid grid-cols-[8rem_1fr_9rem] items-center gap-3">
                  <span>{BUCKET_LABEL[b]}</span>
                  <span className="relative h-2.5 rounded-full bg-muted">
                    <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, now)}%`, background: BUCKET_COLOR[b] }} />
                    {target > 0 && <span className="absolute -inset-y-1 w-0.5 bg-foreground" style={{ left: `${target}%` }} title={`Model ${target}%`} />}
                  </span>
                  <span className="text-right text-xs tabular-nums">
                    {formatPct(now, 0)} <span className="text-muted-foreground">vs {target}%</span>
                  </span>
                </li>
              )
            })}
            <li className="text-xs text-muted-foreground">The black mark is the model’s weight.</li>
          </ul>
        )}
      </Section>

      <Section title="By asset class" description={`Largest first. Share is of net worth; the model comparison is of financial assets, against ${model.name}.`} className="lg:col-span-2">
        {classes.length === 0 ? (
          <Empty>No holdings tracked yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="py-1.5 text-left font-medium">Asset class</th>
                  <th className="py-1.5 text-right font-medium">Value</th>
                  <th className="py-1.5 text-right font-medium">Share</th>
                  <th className="py-1.5 text-right font-medium">Invested</th>
                  <th className="py-1.5 text-right font-medium">Gain</th>
                  <th className="py-1.5 text-right font-medium">XIRR</th>
                  <th className="py-1.5 pl-3 text-right font-medium">Against model</th>
                </tr>
              </thead>
              {classes.map((r) => (
                <tbody key={r.bucket} className="border-b last:border-b-0">
                  <tr>
                    <td className="pt-3 pb-1">
                      <span className="flex items-center gap-2 font-medium">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ background: BUCKET_COLOR[r.bucket] }} />
                        {BUCKET_LABEL[r.bucket]}
                        <span className="text-xs font-normal text-muted-foreground">
                          {r.holdings} {r.holdings === 1 ? 'holding' : 'holdings'}
                        </span>
                      </span>
                    </td>
                    <td className="pt-3 pb-1 text-right font-semibold tabular-nums">{formatCompactINR(r.value)}</td>
                    <td className="pt-3 pb-1 text-right tabular-nums">{formatPct(r.shareOfNetWorth, 1)}</td>
                    <td className="pt-3 pb-1 text-right tabular-nums">{r.bucket === 'cash' ? '–' : formatCompactINR(r.invested)}</td>
                    <td className="pt-3 pb-1 text-right">{r.bucket === 'cash' ? <span className="text-muted-foreground">–</span> : <Signed n={r.gain} />}</td>
                    <td className="pt-3 pb-1 text-right">
                      <Change value={r.xirr} />
                    </td>
                    <td className="pt-3 pb-1 pl-3 text-right text-xs">
                      <Delta row={r} />
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={7} className="pb-3">
                      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 pl-[1.125rem]">
                        <ul className="min-w-0 flex-1 space-y-0.5 text-xs text-muted-foreground">
                          {r.insights.map((i) => (
                            <li key={i.text} className="flex gap-1.5">
                              <span className={cn('mt-1.5 size-1 shrink-0 rounded-full bg-muted-foreground', i.tone === 'warn' && 'bg-caution-1000', i.tone === 'good' && 'bg-positive-800')} />
                              <span className={cn(i.tone === 'warn' && 'text-foreground')}>{i.text}</span>
                            </li>
                          ))}
                        </ul>
                        {r.action && <ClassActionButton action={r.action} goTo={goTo} />}
                      </div>
                    </td>
                  </tr>
                </tbody>
              ))}
            </table>
          </div>
        )}
      </Section>

      <Section title="Funds lagging" description="A year behind their benchmark by 3 points or more, or on the house view’s sell list.">
        {lag.length === 0 ? (
          <Empty>All their funds are keeping up.</Empty>
        ) : (
          <ul className="divide-y text-sm">
            {lag.map(({ holding: h, product: p, gap }) => (
              <li key={h.id} className="flex flex-wrap items-center gap-3 py-2 first:pt-0">
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{p.name}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <SourceTag source={h.source} /> {formatCompactINR(h.value)} · 1Y <Change value={p.returns.y1} /> vs benchmark <Change value={p.benchmarkReturns.y1} />
                    {p.houseView === 'negative' && <span className="text-negative-800">· House view: negative</span>}
                  </span>
                </span>
                <span className="text-xs">
                  <Change value={gap} /> gap
                </span>
                {h.source === 'billions' && (
                  <Button asChild size="sm" variant="outline">
                    <Link to={`/orders/bulk?product=${p.id}&clients=${client.id}`}>
                      <ArrowRightLeft />
                      Switch
                    </Link>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Funds holding the same stocks" description="Overlap between their equity funds and SIFs, Billions and external.">
        {ov.length === 0 ? (
          <Empty>No big overlaps.</Empty>
        ) : (
          <ul className="divide-y text-sm">
            {ov.slice(0, 5).map((o) => (
              <li key={o.a.id + o.b.id} className="py-2 first:pt-0">
                <span className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">
                    {o.a.name} and {o.b.name}
                  </span>
                  <span className={cn('shrink-0 font-medium tabular-nums', o.pct >= 25 && 'text-caution-1000')}>{formatPct(o.pct, 0)}</span>
                </span>
                <span className="block truncate text-xs text-muted-foreground">Both hold {o.common.slice(0, 4).join(', ')}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Concentration" description="Largest single stock, by share of financial assets. Funds are left out as they’re already spread out.">
        {!conc.top ? (
          <Empty>No single stocks; everything is in funds.</Empty>
        ) : (
          <div className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Largest single stock</p>
              <p className="font-medium">
                {conc.top.name} · <span className={cn('tabular-nums', conc.top.share > CONCENTRATED && 'text-caution-1000')}>{formatPct(conc.top.share * 100, 0)}</span>
              </p>
              {conc.top.share > CONCENTRATED && <p className="text-xs text-muted-foreground">More than {CONCENTRATED * 100}% of their money in one stock. Talk about trimming it over time.</p>}
            </div>
            {conc.topStock && (
              <div>
                <p className="text-xs text-muted-foreground">Largest stock, as a share of their stocks</p>
                <p className="font-medium">
                  {conc.topStock.name} · <span className={cn('tabular-nums', conc.topStock.share > 0.25 && 'text-caution-1000')}>{formatPct(conc.topStock.share * 100, 0)}</span>
                </p>
              </div>
            )}
          </div>
        )}
      </Section>

      <Section title="Tax on gains" description="Unrealised, if they sold today. Equity is long term after a year, everything else after two.">
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Short-term gains</dt>
            <dd className="font-medium">
              <Signed n={tax.stcg} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Long-term gains</dt>
            <dd className="font-medium">
              <Signed n={tax.ltcg} />
            </dd>
          </div>
        </dl>
        <h3 className="mt-4 mb-1 text-sm font-medium">Losses to book against gains</h3>
        {tax.harvest.length === 0 ? (
          <p className="text-xs text-muted-foreground">No holdings at a loss.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {tax.harvest.slice(0, 5).map((h) => (
              <li key={h.id} className="flex justify-between gap-3">
                <span className="min-w-0 truncate">{h.name}</span>
                <Signed n={h.value - h.invested} />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  )
}

function Delta({ row }: { row: AssetClassRow }) {
  if (row.bucket === 'real-estate') return <span className="text-muted-foreground">Left out</span>
  if (row.delta === null) return <span className="text-muted-foreground">Not in model</span>
  const d = Math.round(row.delta)
  if (Math.abs(d) <= 2) return <span className="tabular-nums">On target ({row.target}%)</span>
  return (
    <span className={cn('tabular-nums', Math.abs(d) >= 10 && 'text-caution-1000')}>
      {d > 0 ? '+' : '−'}
      {Math.abs(d)} pts {d > 0 ? 'over' : 'under'} <span className="text-muted-foreground">({row.target}%)</span>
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
