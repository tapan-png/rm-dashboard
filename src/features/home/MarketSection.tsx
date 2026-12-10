import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { Button } from '@/components/ui/button'
import type { MarketOverview } from '@/api/home'
import { cn } from '@/lib/utils'
import type { MarketQuote } from '@/mocks/research'
import { ErrorState, HomeSection, RowsSkeleton, Sparkline } from './bits'

const dec2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const dec0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const sign = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '')

function levelText(q: MarketQuote) {
  if (q.unit === 'percent') return `${q.level.toFixed(2)}%`
  if (q.unit === 'inr') return q.level >= 1000 ? `₹${dec0.format(q.level)}` : `₹${dec2.format(q.level)}`
  return dec2.format(q.level)
}

function changeText(q: MarketQuote) {
  const n = q.change
  if (q.unit === 'percent') return `${sign(n)}${Math.round(Math.abs(n) * 100)} bps`
  const pct = (n / (q.level - n)) * 100
  const abs = q.unit === 'inr' && q.level >= 1000 ? `₹${dec0.format(Math.abs(n))}` : dec2.format(Math.abs(n))
  return `${sign(n)}${abs} (${sign(pct)}${Math.abs(pct).toFixed(2)}%)`
}

const toneOf = (q: MarketQuote) => (!q.colourBySign || q.change === 0 ? 'text-foreground' : q.change > 0 ? 'text-positive-800' : 'text-negative-800')

export function MarketSection({ market, error, onRetry, className }: { market: MarketOverview | null; error: boolean; onRetry: () => void; className?: string }) {
  return (
    <HomeSection
      className={className}
      id="home-market"
      title="Market overview"
      description={market ? `${market.asOf} · illustrative levels, not live prices` : 'Indices, rates, the rupee and gold'}
    >
      {error && !market ? (
        <ErrorState what="market data" onRetry={onRetry} />
      ) : !market ? (
        <RowsSkeleton rows={5} />
      ) : (
        <>
          <ul className="divide-y">
            {market.quotes.map((q) => (
              <li key={q.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 py-2 first:pt-0">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{q.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{q.note}</span>
                </span>
                <Sparkline values={q.spark} className={cn('hidden sm:block', toneOf(q) === 'text-foreground' ? 'text-ink-500' : toneOf(q))} label={`${q.name} over the last 20 sessions`} />
                <span className="text-right">
                  <span className="block text-sm font-semibold tabular-nums">{levelText(q)}</span>
                  <span className={cn('block text-xs tabular-nums', toneOf(q))}>{changeText(q)}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-3 border-t pt-3">
            <p className="text-xs font-medium text-muted-foreground">House view · updated {format(parseISO(market.houseView.updated), 'd MMM')}</p>
            <p className="mt-1 text-sm">{market.houseView.text}</p>
            <Button variant="link" size="sm" className="mt-1 h-auto p-0" asChild>
              <Link to="/research/house-view">Read the house view</Link>
            </Button>
          </div>
        </>
      )}
    </HomeSection>
  )
}
