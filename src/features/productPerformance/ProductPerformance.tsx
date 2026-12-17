import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { format } from 'date-fns'
import { getProductPerformance } from '@/api/productPerformance'
import { PageHeader } from '@/components/shared/PageHeader'
import { KpiCard } from '@/components/shared/KpiCard'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Sparkline } from '@/features/home/bits'
import { useAuth } from '@/hooks/useAuth'
import { useNow } from '@/hooks/useNow'
import { formatCompactINR, formatNumber, formatPct, formatSignedCompactINR } from '@/lib/format'
import { isAdmin } from '@/lib/roles'
import { cn } from '@/lib/utils'
import { PERF_PRODUCTS, SIP_PRODUCTS, type PerfKpis, type PerfProduct, type ProductPerformanceData } from '@/types/productPerformance'
import { OpenItems } from './OpenItems'
import { PerfClientTable } from './PerfClientTable'

const isProduct = (v: string | null): v is PerfProduct => PERF_PRODUCTS.some((p) => p.id === v)

/** "+1.2%" / "−0.4%", coloured; a dash when there's nothing to show */
function SignedPct({ value }: { value: number | null }) {
  if (value === null) return <>–</>
  const zero = +value.toFixed(1) === 0
  return <span className={cn(!zero && (value > 0 ? 'text-positive-800' : 'text-negative-800'))}>{zero ? '0%' : `${value > 0 ? '+' : '−'}${formatPct(Math.abs(value))}`}</span>
}

/**
 * Dashboard › Product performance: one Billions product at a time, in the RM's
 * own book (admins see the whole firm). Headline numbers, what's open, and
 * every client who holds it, with Billions or elsewhere.
 */
export function ProductPerformance() {
  const { profile } = useAuth()
  const firm = isAdmin(profile.role)
  const [params, setParams] = useSearchParams()
  const raw = params.get('product')
  const product: PerfProduct = isProduct(raw) ? raw : 'mf'
  const meta = PERF_PRODUCTS.find((p) => p.id === product)!

  const [version, setVersion] = useState(0)
  // Each answer is kept with the request it belongs to, so switching product shows the loading state
  const key = `${product}:${firm}:${version}`
  const [result, setResult] = useState<{ key: string; data?: ProductPerformanceData; error?: boolean } | null>(null)
  const data = result?.key === key ? (result.data ?? null) : null
  const error = result?.key === key && !!result.error

  useEffect(() => {
    let live = true
    getProductPerformance(product, firm)
      .then((d) => live && setResult({ key, data: d }))
      .catch(() => live && setResult({ key, error: true }))
    return () => {
      live = false
    }
  }, [product, firm, key])

  const pick = (p: PerfProduct) => {
    const next = new URLSearchParams(params)
    if (p === 'mf') next.delete('product')
    else next.set('product', p)
    setParams(next, { replace: true })
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Product performance"
        description={firm ? 'How each Billions product is doing across the firm: every RM’s clients.' : 'How each Billions product is doing in your book.'}
      />

      <div className="-mt-2 flex gap-1 overflow-x-auto border-b" role="tablist" aria-label="Product">
        {PERF_PRODUCTS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={product === p.id}
            title={p.long}
            onClick={() => pick(p.id)}
            className={cn(
              '-mb-px shrink-0 border-b-2 px-3 py-2 text-sm transition-colors',
              product === p.id ? 'border-brand-700 font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      {error ? (
        <div className="rounded-xl border bg-card p-8 text-center text-sm">
          <p>Couldn’t load {meta.noun}.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => setVersion((v) => v + 1)}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          <Kpis product={product} kpis={data?.kpis ?? null} />
          <OpenItems items={data?.openItems ?? null} productLabel={meta.noun} />
          {data ? (
            <PerfClientTable key={product} product={product} rows={data.rows} />
          ) : (
            <div className="space-y-2 rounded-xl border bg-card p-4" aria-busy="true" aria-label="Loading clients">
              <Skeleton className="mb-3 h-5 w-32" />
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Kpis({ product, kpis: k }: { product: PerfProduct; kpis: PerfKpis | null }) {
  const loading = !k
  const now = useNow()
  const sips = SIP_PRODUCTS.includes(product)
  const penetration = k && k.investedClients ? (k.clients / k.investedClients) * 100 : 0
  const consolidated = product === 'mf' || product === 'sif'
  const billionsShare = k && k.aum + k.external > 0 ? (k.aum / (k.aum + k.external)) * 100 : null

  return (
    <div className={cn('grid grid-cols-2 gap-3', consolidated ? 'lg:grid-cols-4' : 'lg:grid-cols-3 2xl:grid-cols-6')}>
      <AumCard product={product} kpis={k} />

      <KpiCard
        label={product === 'mf-portfolio' ? 'Clients on a model portfolio' : 'Clients holding it'}
        loading={loading}
        value={k && formatNumber(k.clients)}
        sub={k && `${formatPct(penetration, 0)} of ${formatNumber(k.investedClients)} invested clients`}
      />

      {sips && (
        <KpiCard
          label="Active SIPs, monthly"
          to={product === 'mf-portfolio' ? undefined : '/orders/sips'}
          loading={loading}
          value={k && formatCompactINR(k.sipMonthly)}
          sub={k && (k.sipCount ? `${formatNumber(k.sipCount)} running ${k.sipCount === 1 ? 'SIP' : 'SIPs'}` : 'No SIPs running')}
        />
      )}
      {product === 'pms' && (
        <KpiCard
          label="Average ticket"
          loading={loading}
          value={k && formatCompactINR(k.avgTicket ?? 0)}
          sub={k && `${formatNumber(k.strategies ?? 0)} ${k.strategies === 1 ? 'strategy' : 'strategies'} held · ₹50 L minimum`}
        />
      )}
      {product === 'aif' && (
        <KpiCard
          label="Commitments"
          loading={loading}
          value={k && formatCompactINR(k.committed ?? 0)}
          sub={
            k && (
              <span className="tabular-nums">
                {formatCompactINR(k.drawn ?? 0)} drawn{k.committed ? ` (${formatPct(((k.drawn ?? 0) / k.committed) * 100, 0)})` : ''} · {formatCompactINR((k.committed ?? 0) - (k.drawn ?? 0))} to call
              </span>
            )
          }
        />
      )}

      <KpiCard
        label={`Net inflows, ${format(now, 'MMMM')}`}
        to={product === 'mf-portfolio' ? undefined : '/orders/book'}
        loading={loading}
        value={k && <span className={k.netInflow > 0 ? 'text-positive-800' : k.netInflow < 0 ? 'text-negative-800' : undefined}>{formatSignedCompactINR(k.netInflow)}</span>}
        sub={k && (k.inflow || k.outflow ? <span className="tabular-nums">{formatCompactINR(k.inflow)} in · {formatCompactINR(k.outflow)} out</span> : 'No money moved yet this month')}
      />

      <KpiCard label="Average XIRR" loading={loading} value={k && <SignedPct value={k.xirr} />} sub={k && (k.xirr === null ? 'Too new to annualise' : 'Weighted by value held')} />

      <div className={cn('grid min-w-0', consolidated && 'col-span-2')}>
      <KpiCard
        label={product === 'mf-portfolio' ? 'MF held elsewhere' : 'Held elsewhere'}
        loading={loading}
        value={k && formatCompactINR(k.external)}
        sub={
          k &&
          (k.external > 0 ? (
            <span className="tabular-nums">
              {formatNumber(k.externalClients)} tracked {k.externalClients === 1 ? 'client' : 'clients'}
              {product === 'mf-portfolio' ? ' · could move into the plan' : billionsShare !== null ? ` · Billions has ${formatPct(billionsShare, 0)}` : ''}
            </span>
          ) : (
            'None seen in tracked data'
          ))
        }
      />
      </div>
    </div>
  )
}

/**
 * AUM with Billions, with its 12-month trend. On MF and SIF it also shows the
 * consolidated figure: direct holdings plus that product's part of clients'
 * model portfolios (MF Portfolio), which is counted on its own tab.
 */
function AumCard({ product, kpis: k }: { product: PerfProduct; kpis: PerfKpis | null }) {
  const consolidated = product === 'mf' || product === 'sif'
  const aum = (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <span className="text-xs text-muted-foreground">AUM with Billions</span>
      {!k ? (
        <Skeleton className="h-7 w-24" />
      ) : (
        <>
          <span className="flex items-end gap-3 text-2xl font-semibold tabular-nums">
            {formatCompactINR(k.aum)}
            <Sparkline values={k.aumTrend} className="mb-1 text-brand-700" label="AUM over the last 12 months" />
          </span>
          <span className="text-xs text-muted-foreground">
            {k.aumChangePct !== null ? (
              <>
                <span className="tabular-nums">
                  <SignedPct value={k.aumChangePct} />
                </span>{' '}
                since last month end
              </>
            ) : (
              'No history yet'
            )}
          </span>
        </>
      )}
    </div>
  )
  if (!consolidated) return <div className="flex min-w-0 flex-col rounded-lg border bg-card p-4">{aum}</div>
  const c = k?.consolidated
  return (
    <div className="col-span-2 grid min-w-0 grid-cols-2 gap-4 rounded-lg border bg-card p-4">
      {aum}
      <div className="flex min-w-0 flex-col items-start gap-1 border-l pl-4">
        <span className="text-xs text-muted-foreground">{product === 'mf' ? 'Consolidated MF AUM' : 'Consolidated SIF AUM'}</span>
        {!c ? (
          <Skeleton className="h-7 w-24" />
        ) : (
          <>
            <span className="text-2xl font-semibold tabular-nums">{formatCompactINR(c.total)}</span>
            <span className="text-xs text-muted-foreground">
              {c.viaPortfolio > 0 ? (
                <>
                  incl. <span className="tabular-nums">{formatCompactINR(c.viaPortfolio)}</span> via{' '}
                  <Link to="/dashboard/products?product=mf-portfolio" className="text-brand-800 hover:underline">
                    MF Portfolio
                  </Link>
                </>
              ) : product === 'sif' ? (
                <>
                  <Link to="/dashboard/products?product=mf-portfolio" className="text-brand-800 hover:underline">
                    MF Portfolio
                  </Link>{' '}
                  models hold no SIFs today
                </>
              ) : (
                'No MF Portfolio investors yet'
              )}
            </span>
          </>
        )}
      </div>
    </div>
  )
}
