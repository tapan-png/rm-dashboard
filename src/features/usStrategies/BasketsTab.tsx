import { useState } from 'react'
import { Search } from 'lucide-react'
import type { UsBasketRow } from '@/api/usStrategies'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatCompactINR, formatDate, formatNumber } from '@/lib/format'
import { basketColor, formatCompactUSD, formatUSD, MixBar, RiskScale, Segmented, SignedPct } from './bits'
import { BasketDetail } from './BasketDetail'
import { InvestDialog } from './InvestDialog'
import type { UsCtx } from './UsStrategies'

type Kind = 'all' | 'stocks' | 'etfs' | 'mixed'

const kindOf = (r: UsBasketRow): Exclude<Kind, 'all'> => (r.stockPct === 100 ? 'stocks' : r.etfPct === 100 ? 'etfs' : 'mixed')

/** The baskets as cards, or one basket in detail (URL param `basket`) */
export function BasketsTab(ctx: UsCtx) {
  const id = ctx.params.get('basket')
  const row = id ? ctx.data.baskets.find((b) => b.basket.id === id) : undefined
  const [investIn, setInvestIn] = useState<UsBasketRow | null>(null)

  return (
    <>
      {id ? (
        row ? (
          <BasketDetail key={row.basket.id} ctx={ctx} row={row} onInvest={() => setInvestIn(row)} />
        ) : (
          <div className="rounded-xl border bg-card p-10 text-center text-sm">
            <p>We couldn’t find that basket.</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => ctx.goTo('baskets')}>
              See all baskets
            </Button>
          </div>
        )
      ) : (
        <BasketGrid ctx={ctx} />
      )}
      <InvestDialog row={investIn} data={ctx.data} onClose={() => setInvestIn(null)} onDone={ctx.reload} />
    </>
  )
}

function BasketGrid({ ctx }: { ctx: UsCtx }) {
  const { data, goTo } = ctx
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<Kind>('all')
  const term = q.trim().toLowerCase()
  const shown = data.baskets.filter(
    (r) =>
      (kind === 'all' || kindOf(r) === kind) &&
      (!term || [r.basket.name, r.basket.code, r.basket.theme, ...r.basket.constituents.map((c) => c.ticker)].join(' ').toLowerCase().includes(term)),
  )
  const count = (k: Kind) => (k === 'all' ? data.baskets.length : data.baskets.filter((r) => kindOf(r) === k).length)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Basket, theme or ticker (e.g. NVDA)" className="pl-8" aria-label="Search baskets" />
        </div>
        <Segmented
          label="Basket type"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'all', label: `All ${count('all')}` },
            { value: 'stocks', label: `All stocks ${count('stocks')}` },
            { value: 'mixed', label: `Mixed ${count('mixed')}` },
            { value: 'etfs', label: `All ETFs ${count('etfs')}` },
          ]}
        />
      </div>

      {shown.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
          No baskets match these filters.
          <Button variant="outline" size="sm" onClick={() => (setQ(''), setKind('all'))}>
            Clear filters
          </Button>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((r) => {
            const b = r.basket
            const stocks = b.constituents.filter((c) => c.type === 'stock').length
            const clients = new Set(r.holdings.map((h) => h.investment.clientId)).size
            return (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={() => goTo('baskets', { basket: b.id })}
                  className="flex h-full w-full flex-col rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary hover:bg-muted/30"
                >
                  <span className="flex w-full items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ background: basketColor(b.id) }} aria-hidden />
                        <span className="truncate text-base font-medium">{b.name}</span>
                      </span>
                      <span className="mt-0.5 block font-mono text-xs text-muted-foreground">{b.code}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      {r.stats.y1 ? <SignedPct value={r.stats.y1.usd} className="block text-lg font-semibold" /> : <span className="block text-lg text-muted-foreground">–</span>}
                      <span className="block text-xs text-muted-foreground">1Y, US$</span>
                    </span>
                  </span>
                  <span className="mt-2 line-clamp-2 text-sm text-muted-foreground">{b.theme}</span>
                  <span className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <RiskScale level={b.riskLevel} label={b.riskLabel} />
                    <span className="tabular-nums">{b.constituents.length} holdings</span>
                  </span>
                  <span className="mt-3 block w-full">
                    <MixBar stockPct={r.stockPct} />
                    <span className="mt-1 block text-xs tabular-nums text-muted-foreground">
                      {r.stockPct === 100 ? `All stocks · ${stocks} names` : r.etfPct === 100 ? `All ETFs · ${b.constituents.length} funds` : `${stocks} stocks ${r.stockPct}% · ${b.constituents.length - stocks} ETFs ${r.etfPct}%`}
                    </span>
                  </span>
                  <span className="mt-auto grid w-full grid-cols-3 gap-2 border-t pt-3 text-xs">
                    <span>
                      <span className="block text-muted-foreground">Minimum</span>
                      <span className="block font-medium tabular-nums">{formatUSD(b.minUsd)}</span>
                      <span className="block tabular-nums text-muted-foreground">{formatCompactINR(b.minUsd * data.usdInr)}</span>
                    </span>
                    <span>
                      <span className="block text-muted-foreground">AUM</span>
                      <span className="block font-medium tabular-nums">{r.aumUsd ? formatCompactUSD(r.aumUsd) : '–'}</span>
                      <span className="block tabular-nums text-muted-foreground">{formatNumber(clients)} clients</span>
                    </span>
                    <span>
                      <span className="block text-muted-foreground">Rebalanced</span>
                      <span className="block font-medium tabular-nums">{formatDate(b.lastRebalancedOn)}</span>
                      <span className="block text-muted-foreground">{b.reviewEvery} review</span>
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
