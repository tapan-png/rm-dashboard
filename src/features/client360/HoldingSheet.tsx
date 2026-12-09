import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ArrowRightLeft, Info, Lock, PlusCircle, TriangleAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { formatCompactINR, formatINR, formatNumber, formatPct, ordinal } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Change, SourceTag } from '@/features/customers/CustomerBits'
import { ASSET_CLASS_LABEL, SOURCE_LABEL, type PortfolioHolding } from '@/types/portfolio'
import { RISK_LABEL } from '@/types/product'
import { hasFullDetail, holdingDetail, type HoldingDetail } from './holdingDetail'

/**
 * One holding, in a sheet that rises from the bottom, centred on the page.
 * Mutual funds and anything held through Billions also show their lots,
 * long and short-term gains, tax if sold today, exit load and lock-in.
 */
export function HoldingSheet({ holding, clientId, now, onClose }: { holding: PortfolioHolding | null; clientId: string; now: Date; onClose: () => void }) {
  return (
    <Sheet open={!!holding} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[88svh] w-full max-w-3xl overflow-y-auto rounded-t-2xl data-[side=bottom]:inset-x-0"
        onFocusOutside={(e) => e.preventDefault()}
      >
        {holding && <Body key={holding.id} h={holding} clientId={clientId} now={now} />}
      </SheetContent>
    </Sheet>
  )
}

function Body({ h, clientId, now }: { h: PortfolioHolding; clientId: string; now: Date }) {
  const full = hasFullDetail(h)
  const d = holdingDetail(h, now)
  const p = d.product
  const gain = h.value - h.invested
  const noCost = h.assetClass === 'cash' || h.source === 'manual'
  const canTrade = h.source === 'billions' && p && (p.type === 'mf' || p.type === 'sif')

  const rows: [string, ReactNode][] = []
  if (h.account) rows.push([h.assetClass === 'mf' || h.assetClass === 'sif' ? 'Folio' : 'Account', h.account.replace('Folio ', '')])
  if (h.plan) rows.push(['Plan', h.plan === 'direct' ? 'Direct' : h.distributor ? `Regular, via ${h.distributor.name} (${h.distributor.arn})` : 'Regular, via Billions'])
  if (d.units && d.nav) rows.push(['Units', `${formatNumber(d.units)} at NAV ₹${d.nav.toFixed(2)}`])
  if (h.assetClass !== 'cash' && h.source !== 'manual') rows.push(['First invested', format(parseISO(h.since), 'd MMM yyyy')])
  if (d.sip) rows.push(['SIP', `${formatINR(d.sip.amount)} a month on the ${ordinal(d.sip.day)}`])
  if (h.ratePct) rows.push(['Rate', `${h.ratePct}% a year`])
  if (h.maturity) rows.push(['Matures', format(parseISO(h.maturity), 'd MMM yyyy')])
  if (p) rows.push(['Category', `${p.category} · ${RISK_LABEL[p.risk]} risk`])
  if (p) rows.push(['Exit load', p.exitLoad])
  if (d.lockText) rows.push(['Lock-in', d.lockText])
  rows.push(['Source', `${SOURCE_LABEL[h.source]}${h.source === 'aa' ? ` · ${h.institution}` : ''}`])

  return (
    <div className="flex flex-col gap-5 px-5 pb-6">
      <SheetHeader className="px-0 pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <SourceTag source={h.source} detail={h.source === 'aa' ? h.institution : undefined} />
          <Badge variant="outline" className="font-normal">
            {ASSET_CLASS_LABEL[h.assetClass]}
          </Badge>
          {h.distributor && h.source !== 'billions' && (
            <Badge variant="secondary" className="bg-caution-100 font-normal text-caution-1000">
              Regular elsewhere
            </Badge>
          )}
        </div>
        <SheetTitle className="text-lg">{h.name}</SheetTitle>
        <SheetDescription>{h.source === 'manual' ? 'Added by the client; values are their own estimate.' : h.institution}</SheetDescription>
      </SheetHeader>

      <dl className="grid grid-cols-2 gap-3 rounded-lg bg-brand-50 p-4 sm:grid-cols-4">
        <Stat label="Value today" value={formatCompactINR(h.value)} />
        <Stat label="Invested" value={noCost ? '–' : formatCompactINR(h.invested)} />
        <Stat
          label="Gain"
          value={
            noCost ? (
              '–'
            ) : (
              <span className={gain >= 0 ? 'text-positive-800' : 'text-negative-800'}>
                {gain >= 0 ? '+' : '−'}
                {formatCompactINR(Math.abs(gain))} <span className="text-xs font-normal">({formatPct(Math.abs((gain / (h.invested || 1)) * 100), 1)})</span>
              </span>
            )
          }
        />
        <Stat label="XIRR" value={h.xirr !== undefined && !noCost ? <Change value={h.xirr} /> : '–'} />
      </dl>

      {p && p.returns.y1 !== null && (
        <div>
          <h3 className="mb-2 text-sm font-medium">Returns, a year</h3>
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="py-1 text-left font-medium" />
                {['1Y', '3Y', '5Y'].map((x) => (
                  <th key={x} className="py-1 text-right font-medium">
                    {x}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-t">
                <td className="py-1.5">This fund</td>
                {[p.returns.y1, p.returns.y3, p.returns.y5].map((v, i) => (
                  <td key={i} className="py-1.5 text-right">
                    <Change value={v} />
                  </td>
                ))}
              </tr>
              <tr className="border-t text-muted-foreground">
                <td className="py-1.5">Benchmark</td>
                {[p.benchmarkReturns.y1, p.benchmarkReturns.y3, p.benchmarkReturns.y5].map((v, i) => (
                  <td key={i} className="py-1.5 text-right tabular-nums">
                    {v ? formatPct(v) : '–'}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {full && d.rule !== 'none' && <TaxBlock d={d} h={h} />}

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-right">{v}</dd>
          </div>
        ))}
      </dl>

      {full && d.lots.length > 1 && (
        <details>
          <summary className="cursor-pointer text-sm font-medium">Purchases ({d.lots.length})</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="py-1.5 text-left font-medium">Bought</th>
                  <th className="py-1.5 text-left font-medium">How</th>
                  <th className="py-1.5 text-right font-medium">Invested</th>
                  <th className="py-1.5 text-right font-medium">Value</th>
                  <th className="py-1.5 pl-3 text-left font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {d.lots.map((l, i) => (
                  <tr key={i} className="border-b border-dashed last:border-0">
                    <td className="py-1.5 tabular-nums">{format(parseISO(l.date), 'd MMM yyyy')}</td>
                    <td className="py-1.5 first-letter:uppercase">{l.source}</td>
                    <td className="py-1.5 text-right tabular-nums">{formatCompactINR(l.invested)}</td>
                    <td className="py-1.5 text-right tabular-nums">{formatCompactINR(l.value)}</td>
                    <td className="py-1.5 pl-3">
                      <span className="flex flex-wrap gap-1">
                        {d.rule === 'equity' || d.rule === 'unlisted' ? (
                          <span className={cn('rounded px-1.5 py-px text-xs', l.long ? 'bg-positive-100 text-positive-900' : 'bg-caution-100 text-caution-1000')}>{l.long ? 'Long term' : 'Short term'}</span>
                        ) : null}
                        {l.exitLoad && <span className="rounded bg-negative-100 px-1.5 py-px text-xs text-negative-800">Exit load</span>}
                        {l.locked && <span className="rounded bg-muted px-1.5 py-px text-xs">Locked</span>}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      {!full && <p className="text-xs text-muted-foreground">Tax and exit load details are shown for mutual funds and holdings with Billions.</p>}

      {canTrade && (
        <div className="flex flex-wrap gap-2 border-t pt-4">
          <Button asChild size="sm">
            <Link to={`/orders/bulk?product=${p!.id}&clients=${clientId}&type=lumpsum`}>
              <PlusCircle />
              Invest more
            </Link>
          </Button>
          {p!.type === 'mf' && (
            <Button asChild size="sm" variant="outline">
              <Link to={`/orders/bulk?product=${p!.id}&clients=${clientId}&type=switch`}>
                <ArrowRightLeft />
                Switch
              </Link>
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

/** Long and short-term split, tax if sold today, exit load and lock-in */
function TaxBlock({ d, h }: { d: HoldingDetail; h: PortfolioHolding }) {
  const ltValue = d.lots.filter((l) => l.long).reduce((s, l) => s + l.value, 0)
  const stValue = h.value - ltValue
  const signed = (n: number) => (
    <span className={cn('tabular-nums', n > 0 ? 'text-positive-800' : n < 0 ? 'text-negative-800' : '')}>
      {n > 0 ? '+' : n < 0 ? '−' : ''}
      {formatCompactINR(Math.abs(n))}
    </span>
  )
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium">If they sold it all today</h3>
      {d.rule === 'equity' || d.rule === 'unlisted' ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Long term · held {d.longAfter} months or more</p>
              <p className="mt-1 text-sm">
                {formatCompactINR(ltValue)} of value · gain {signed(d.ltcg)}
              </p>
              <p className="text-xs text-muted-foreground">{d.rule === 'equity' ? 'LTCG at 12.5% above ₹1.25 L a year' : 'LTCG at 12.5%'}</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Short term · held under {d.longAfter} months</p>
              <p className="mt-1 text-sm">
                {formatCompactINR(stValue)} of value · gain {signed(d.stcg)}
              </p>
              <p className="text-xs text-muted-foreground">{d.rule === 'equity' ? 'STCG at 20%' : 'STCG at their slab rate'}</p>
            </div>
          </div>
          <p className="text-sm">
            Estimated tax: <b className="font-semibold tabular-nums">{formatINR(d.taxEstimate)}</b>
            {d.rule === 'equity' && <span className="text-xs text-muted-foreground"> (assumes none of this year’s ₹1.25 L exemption is used elsewhere)</span>}
          </p>
        </>
      ) : d.rule === 'debt' ? (
        <p className="text-sm">
          Gain {signed(d.ltcg + d.stcg)}, taxed at their slab rate however long they’ve held it. At 30%, about <b className="font-semibold tabular-nums">{formatINR(d.taxEstimate)}</b>.
        </p>
      ) : (
        <p className="flex gap-1.5 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          Category III AIFs pay tax inside the fund; what they get back is after tax.
        </p>
      )}

      {d.exit && (
        <p className={cn('flex gap-1.5 rounded-md px-3 py-2 text-xs', d.exit.load > 0 ? 'bg-negative-100 text-negative-800' : 'bg-muted text-muted-foreground')}>
          <TriangleAlert className="mt-px size-3.5 shrink-0" />
          {d.exit.amount > 0
            ? `Exit load: ${d.exit.text}. ${formatCompactINR(d.exit.amount)} was bought in that window${d.exit.freePct ? ` (${d.exit.freePct}% goes free)` : ''}, so selling all now costs about ${formatINR(d.exit.load)}.`
            : `Exit load: ${d.exit.text}. Nothing is in that window now, so there’s no load to pay.`}
        </p>
      )}
      {d.lockedValue > 0 && (
        <p className="flex gap-1.5 rounded-md bg-muted px-3 py-2 text-xs">
          <Lock className="mt-px size-3.5 shrink-0" />
          {formatCompactINR(d.lockedValue)} is still locked in ({d.lockText}) and can’t be sold yet.
        </p>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-base font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
