import type { ReactNode } from 'react'
import { format, parseISO } from 'date-fns'
import { cashOf } from '@/api/cash'
import { planGoalsOf, householdOf, profileOf } from '@/api/customers'
import { customerById } from '@/api/customerStore'
import { useAuth } from '@/hooks/useAuth'
import { formatCompactINR, formatPct } from '@/lib/format'
import { byBucket, concentration, equitySplit, lagging, overlaps, taxView } from '@/features/customers/insights'
import { HOLDINGS } from '@/mocks/portfolio'
import { MOCK_ORDERS } from '@/mocks/orders'
import { defaultModelFor } from '@/api/customers'
import { PRODUCTS } from '@/mocks/products'
import type { Client } from '@/types/client'
import { ORDER_TYPE_LABEL } from '@/types/order'
import { ASSET_CLASS_LABEL, BUCKET_LABEL, BUCKET_ORDER, type PortfolioHolding } from '@/types/portfolio'
import type { PortfolioReport, ReportType } from '@/types/reports'
import { goalProgress } from '../goalMath'
import { RISK_LEVELS } from '../risk'

export const REPORT_TYPES: Record<ReportType, { label: string; when: string; sections: string[] }> = {
  'health-check': {
    label: 'Portfolio health check',
    when: 'For a new or prospective client: what’s working and what to fix, mostly in their mutual funds. Good as a pitch.',
    sections: ['summary', 'allocation', 'lagging', 'overlap', 'plans', 'concentration', 'ideas'],
  },
  'quarterly-review': {
    label: 'Quarterly review',
    when: 'To walk through on your quarterly call: value, returns, mix against their plan, goals and what changed.',
    sections: ['summary', 'allocation', 'equity', 'performance', 'goals', 'orders', 'ideas'],
  },
  'tax-planning': {
    label: 'Tax planning',
    when: 'Before March: gains so far, losses to book against them, and what to do before the year ends.',
    sections: ['summary', 'gains', 'harvest', 'ideas'],
  },
  'family-review': {
    label: 'Family review',
    when: 'For a household: the family’s money together, by person and by asset class.',
    sections: ['summary', 'family', 'allocation', 'ideas'],
  },
}

export const SECTION_LABEL: Record<string, string> = {
  summary: 'Summary',
  allocation: 'Mix against their plan',
  equity: 'Market cap and sectors',
  lagging: 'Funds lagging',
  overlap: 'Funds holding the same stocks',
  plans: 'Regular and direct plans',
  concentration: 'Concentration',
  performance: 'How each holding did',
  goals: 'Goals',
  orders: 'What changed this period',
  gains: 'Gains this year',
  harvest: 'Losses to book against gains',
  family: 'By family member',
  ideas: 'Ideas to discuss',
}

/** Holdings the report covers: chosen asset classes, with or without external assets */
export function reportHoldings(r: Pick<PortfolioReport, 'clientId' | 'classes' | 'includeExternal' | 'type'>, client: Client) {
  const ids = (r.type === 'family-review' && householdOf(client)?.members.map(([id]) => id)) || [client.id]
  return HOLDINGS.filter((h) => ids.includes(h.clientId) && r.classes.includes(h.assetClass) && (r.includeExternal || h.source === 'billions'))
}

/** The report as the client sees it: printable, so "Download" saves it as a PDF */
export function ReportDocument({ report: r, client }: { report: PortfolioReport; client: Client }) {
  const { profile: rm } = useAuth()
  const holdings = reportHoldings(r, client)
  const total = holdings.reduce((s, h) => s + h.value, 0)
  const invested = holdings.reduce((s, h) => s + h.invested, 0)
  const has = (s: string) => r.sections.includes(s)
  const profile = profileOf(client)
  const model = defaultModelFor(client)
  const now = parseISO(r.createdAt)
  const goalRows = [
    ...planGoalsOf(client.id).map((g) => {
      const p = goalProgress(g, now)
      return [g.name, format(parseISO(g.targetDate), 'MMM yyyy'), p.onTrack ? 'On track' : `Short by ${formatCompactINR(p.shortfall)}`]
    }),
    ...cashOf(client).reserves.map(({ goal, short }) => [`${goal.name}: ${formatCompactINR(goal.target)} in cash`, 'Always', short ? `Short by ${formatCompactINR(short)}` : 'In place']),
  ]

  return (
    <article data-report className="space-y-6 bg-card p-8 text-sm leading-relaxed text-foreground">
      <header className="border-b pb-4">
        <p className="text-xs font-semibold tracking-widest text-brand-800">BILLIONS</p>
        <h1 className="mt-1 text-xl font-semibold">{r.title}</h1>
        <p className="text-muted-foreground">
          {client.name} · {r.period.label} · prepared by {rm.name}, your relationship manager · {format(parseISO(r.createdAt), 'd MMM yyyy')}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Covers {r.classes.map((c) => ASSET_CLASS_LABEL[c]).join(', ')}
          {r.includeExternal ? ', including assets held outside Billions' : ', held through Billions'}.
        </p>
      </header>

      {r.note && <p className="rounded-md bg-brand-50 p-3 whitespace-pre-line">{r.note}</p>}

      {holdings.length === 0 ? (
        <p className="text-muted-foreground">Nothing held in these asset classes.</p>
      ) : (
        <>
          {has('summary') && (
            <Block title="Summary">
              <div className="grid grid-cols-3 gap-4">
                <Stat label="Value" value={formatCompactINR(total)} />
                <Stat label="Invested" value={formatCompactINR(invested)} />
                <Stat label="Gain" value={`${total >= invested ? '+' : '−'}${formatCompactINR(Math.abs(total - invested))}`} />
              </div>
              <p className="mt-2 text-muted-foreground">Risk profile: {RISK_LEVELS[profile.risk.level].label}.</p>
            </Block>
          )}

          {has('family') && (
            <Block title="By family member">
              <Table
                head={['Member', 'Value']}
                rows={[...new Set(holdings.map((h) => h.clientId))].map((id) => [customerById(id)?.name ?? id, formatCompactINR(holdings.filter((h) => h.clientId === id).reduce((s, h) => s + h.value, 0))])}
              />
            </Block>
          )}

          {has('allocation') && (
            <Block title={`Mix against their plan (${model.name})`}>
              <Table
                head={['Asset class', 'Now', 'Share']}
                rows={BUCKET_ORDER.filter((b) => (byBucket(holdings).get(b) ?? 0) > 0).map((b) => [BUCKET_LABEL[b], formatCompactINR(byBucket(holdings).get(b)!), formatPct((byBucket(holdings).get(b)! / total) * 100, 0)])}
              />
            </Block>
          )}

          {has('equity') && <EquityBlock holdings={holdings} />}

          {has('lagging') && (
            <Block title="Funds lagging">
              {lagging(holdings).length ? (
                <Table head={['Fund', '1Y', 'Benchmark']} rows={lagging(holdings).map((l) => [l.product.name, formatPct(l.product.returns.y1 ?? 0), formatPct(l.product.benchmarkReturns.y1)])} />
              ) : (
                <p>Every fund is keeping up with its benchmark.</p>
              )}
            </Block>
          )}

          {has('overlap') && (
            <Block title="Funds holding the same stocks">
              {overlaps(holdings).length ? overlaps(holdings).slice(0, 4).map((o) => <p key={o.a.id + o.b.id}>{o.a.name} and {o.b.name} share {formatPct(o.pct, 0)} of their stocks.</p>) : <p>No large overlaps.</p>}
            </Block>
          )}

          {has('plans') && (
            <Block title="Regular and direct plans">
              {(() => {
                const mf = holdings.filter((h) => h.assetClass === 'mf')
                const reg = mf.filter((h) => h.plan === 'regular').reduce((s, h) => s + h.value, 0)
                const dir = mf.filter((h) => h.plan === 'direct').reduce((s, h) => s + h.value, 0)
                return (
                  <p>
                    {formatCompactINR(reg)} in regular plans and {formatCompactINR(dir)} in direct plans across {mf.length} funds.
                  </p>
                )
              })()}
            </Block>
          )}

          {has('concentration') && (
            <Block title="Concentration">
              {concentration(holdings).top ? (
                <p>
                  Largest single stock: {concentration(holdings).top!.name}, {formatPct(concentration(holdings).top!.share * 100, 0)} of financial assets.
                </p>
              ) : (
                <p>No single stocks; everything is in funds.</p>
              )}
            </Block>
          )}

          {has('performance') && (
            <Block title="How each holding did">
              <Table head={['Holding', 'Value', 'XIRR']} rows={[...holdings].sort((a, b) => b.value - a.value).slice(0, 12).map((h) => [h.name, formatCompactINR(h.value), h.xirr !== undefined ? `${h.xirr >= 0 ? '+' : '−'}${formatPct(Math.abs(h.xirr))}` : '–'])} />
            </Block>
          )}

          {has('goals') && (
            <Block title="Goals">
              {goalRows.length ? (
                <Table
                  head={['Goal', 'By', 'Status']}
                  rows={goalRows}
                />
              ) : (
                <p>No goals set yet.</p>
              )}
            </Block>
          )}

          {has('orders') && (
            <Block title="What changed this period">
              {(() => {
                const list = MOCK_ORDERS.filter((o) => o.clientId === client.id && o.status === 'completed' && o.createdAt.slice(0, 10) >= r.period.from && o.createdAt.slice(0, 10) <= r.period.to)
                return list.length ? <Table head={['Date', 'Order', 'Amount']} rows={list.map((o) => [format(parseISO(o.createdAt), 'd MMM'), `${ORDER_TYPE_LABEL[o.type]}: ${PRODUCTS.find((p) => p.id === o.productId)?.name}`, formatCompactINR(o.amount)])} /> : <p>No orders completed in this period.</p>
              })()}
            </Block>
          )}

          {(has('gains') || has('harvest')) && (
            <Block title={has('gains') ? 'Gains this year' : 'Losses to book against gains'}>
              {(() => {
                const t = taxView(holdings, now)
                return (
                  <>
                    {has('gains') && (
                      <p>
                        Short-term gains {formatCompactINR(t.stcg)}; long-term gains {formatCompactINR(t.ltcg)} (unrealised).
                      </p>
                    )}
                    {has('harvest') && (t.harvest.length ? <Table head={['Holding', 'Loss']} rows={t.harvest.slice(0, 6).map((h) => [h.name, formatCompactINR(h.value - h.invested)])} /> : <p>No holdings at a loss.</p>)}
                  </>
                )
              })()}
            </Block>
          )}

          {has('ideas') && (
            <Block title="Ideas to discuss">
              <ul className="list-disc space-y-1 pl-5">
                {lagging(holdings).length > 0 && <li>Move out of {lagging(holdings)[0].product.name}, which is on the house view’s sell list or behind its benchmark.</li>}
                {overlaps(holdings).length > 0 && <li>Fewer funds that hold the same stocks.</li>}
                <li>Line the mix up with {model.name} for a {RISK_LEVELS[profile.risk.level].label.toLowerCase()} profile.</li>
              </ul>
            </Block>
          )}
        </>
      )}

      <footer className="border-t pt-3 text-xs text-muted-foreground">
        Prepared by {rm.name} ({rm.arn}), Billions. Mutual fund investments are subject to market risks; read all scheme related documents carefully. Past returns don’t guarantee future returns.
      </footer>
    </article>
  )
}

function EquityBlock({ holdings }: { holdings: PortfolioHolding[] }) {
  const { caps, total, sectors } = equitySplit(holdings)
  if (!total) return null
  return (
    <Block title="Market cap and sectors">
      <p>
        Large {formatPct(((caps.get('large') ?? 0) / total) * 100, 0)} · Mid {formatPct(((caps.get('mid') ?? 0) / total) * 100, 0)} · Small {formatPct(((caps.get('small') ?? 0) / total) * 100, 0)}
      </p>
      <p className="text-muted-foreground">Top sectors: {sectors.slice(0, 3).map(([n, v]) => `${n} ${formatPct((v / total) * 100, 0)}`).join(', ')}</p>
    </Block>
  )
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
    </div>
  )
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b text-left text-xs text-muted-foreground">
          {head.map((h, i) => (
            <th key={h} className={i > 0 ? 'py-1 text-right font-medium' : 'py-1 font-medium'}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-b border-dashed last:border-0">
            {r.map((c, j) => (
              <td key={j} className={j > 0 ? 'py-1 text-right tabular-nums' : 'py-1'}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
