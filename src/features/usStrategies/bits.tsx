import type { ReactNode } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { US_REBALANCE_STATUS_LABEL, type UsBenchmarkId, type UsCategory, type UsChangeAction, type UsDualReturn, type UsRebalanceChange, type UsRebalanceStatus } from '@/types/usStrategies'

export { Kpi, Pct, RiskScale } from '@/features/allocate/bits'

const usd = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** 12500 -> "US$12,500" (dollars use US grouping) */
export function formatUSD(n: number) {
  const s = 'US$' + usd.format(Math.round(Math.abs(n)))
  return n < 0 && Math.round(n) !== 0 ? '−' + s : s
}

/** 1250000 -> "US$1.25M", 48200 -> "US$48.2K" */
export function formatCompactUSD(n: number) {
  const v = Math.abs(n)
  const s = v >= 1e6 ? `US$${+(v / 1e6).toFixed(2)}M` : v >= 1e4 ? `US$${+(v / 1e3).toFixed(1)}K` : formatUSD(v)
  return n < 0 && Math.round(n) !== 0 ? '−' + s : s
}

/** "+US$1.2K" / "−US$400" */
export const formatSignedCompactUSD = (n: number) => (Math.round(n) === 0 ? formatCompactUSD(0) : (n > 0 ? '+' : '') + formatCompactUSD(n))

/** One colour per basket, for every chart on these pages */
const BASKET_COLOR: Record<string, string> = {
  'usb-core-growth': 'var(--chart-1)',
  'usb-ai-semis': 'var(--chart-5)',
  'usb-dividend': 'var(--chart-3)',
  'usb-all-weather': 'var(--chart-4)',
  'usb-healthcare': 'var(--m-secondary-500)',
  'usb-global-tech': 'var(--m-secondary-300)',
  'usb-financials': 'var(--m-green-900)',
  'usb-bond-income': 'var(--m-yellow-800)',
}
export const basketColor = (id: string) => BASKET_COLOR[id] ?? 'var(--muted-foreground)'

export const BENCHMARK_COLOR: Record<UsBenchmarkId, string> = { sp500: 'var(--m-primary-900)', ndx: 'var(--m-primary-500)' }

export const CATEGORY_COLOR: Record<UsCategory, string> = {
  Technology: 'var(--chart-1)',
  Healthcare: 'var(--m-secondary-500)',
  Financials: 'var(--m-green-900)',
  Consumer: 'var(--chart-3)',
  Energy: 'var(--m-yellow-800)',
  'Broad market ETF': 'var(--m-primary-300)',
  'Sector ETF': 'var(--m-secondary-700)',
  'Bond ETF': 'var(--m-secondary-200)',
  'Gold ETF': 'var(--chart-4)',
  'Commodity ETF': 'var(--m-red-200)',
  International: 'var(--chart-5)',
}

export const actionOf = (c: Pick<UsRebalanceChange, 'from' | 'to'>): UsChangeAction => (c.from === 0 ? 'add' : c.to === 0 ? 'remove' : 'reweight')

function Pill({ className, children }: { className: string; children: ReactNode }) {
  return <span className={cn('inline-flex items-center rounded px-1.5 py-px text-xs font-medium whitespace-nowrap', className)}>{children}</span>
}

const STATUS_STYLE: Record<UsRebalanceStatus, string> = {
  suggested: 'bg-caution-100 text-caution-1000',
  approved: 'bg-brand-100 text-brand-800',
  executing: 'bg-brand-100 text-brand-800',
  done: 'bg-positive-100 text-positive-900',
  rejected: 'bg-negative-100 text-negative-800',
}
export const RebalanceStatusBadge = ({ status }: { status: UsRebalanceStatus }) => <Pill className={STATUS_STYLE[status]}>{US_REBALANCE_STATUS_LABEL[status]}</Pill>

const ACTION_STYLE: Record<UsChangeAction, string> = {
  add: 'bg-positive-100 text-positive-900',
  remove: 'bg-negative-100 text-negative-800',
  reweight: 'bg-muted text-foreground',
}
const ACTION_SHORT: Record<UsChangeAction, string> = { add: 'Add', remove: 'Remove', reweight: 'Re-weight' }
export const ActionPill = ({ action }: { action: UsChangeAction }) => <Pill className={ACTION_STYLE[action]}>{ACTION_SHORT[action]}</Pill>

export const TypePill = ({ type }: { type: 'stock' | 'etf' }) => <Pill className={type === 'etf' ? 'bg-brand-100 text-brand-800' : 'bg-muted text-foreground'}>{type === 'etf' ? 'ETF' : 'Stock'}</Pill>

/** A return in US$ with the ₹ return under it */
export function DualPct({ value, className }: { value: UsDualReturn | null; className?: string }) {
  if (!value) return <span className="text-muted-foreground">–</span>
  return (
    <span className={cn('inline-flex flex-col items-end', className)}>
      <SignedPct value={value.usd} className="font-semibold" />
      <span className="text-xs text-muted-foreground">
        ₹ <SignedPct value={value.inr} />
      </span>
    </span>
  )
}

/** A % with sign and colour; local copy so the INR line can sit inline */
export function SignedPct({ value, digits = 1, className }: { value: number; digits?: number; className?: string }) {
  const zero = +value.toFixed(digits) === 0
  return <span className={cn('tabular-nums', !zero && (value > 0 ? 'text-positive-800' : 'text-negative-800'), className)}>{zero ? '0.0' : `${value > 0 ? '+' : '−'}${Math.abs(value).toFixed(digits)}`}%</span>
}

/** Stocks vs ETFs by weight, as one thin bar */
export function MixBar({ stockPct, className }: { stockPct: number; className?: string }) {
  return (
    <span className={cn('flex h-2 w-full overflow-hidden rounded-full bg-muted', className)} aria-label={`Stocks ${stockPct}%, ETFs ${100 - stockPct}%`}>
      <span style={{ width: `${stockPct}%`, background: 'var(--chart-1)' }} />
      <span style={{ width: `${100 - stockPct}%`, background: 'var(--chart-2)' }} />
    </span>
  )
}

export function Legend({ items }: { items: { key: string; label: ReactNode; color: string; dashed?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((i) => (
        <li key={i.key} className="flex items-center gap-1.5">
          {i.dashed ? <span className="w-3 border-t-2 border-dashed" style={{ borderColor: i.color }} aria-hidden /> : <span className="size-2.5 rounded-[2px]" style={{ background: i.color }} aria-hidden />}
          {i.label}
        </li>
      ))}
    </ul>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string; disabled?: boolean; title?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <ToggleGroup type="single" variant="outline" size="sm" spacing={0} value={value} onValueChange={(v) => v && onChange(v as T)} aria-label={label}>
      {options.map((o) => (
        <ToggleGroupItem key={o.value} value={o.value} disabled={o.disabled} title={o.title} className="px-3 text-xs data-[state=on]:border-primary data-[state=on]:bg-brand-50 data-[state=on]:text-brand-800">
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
