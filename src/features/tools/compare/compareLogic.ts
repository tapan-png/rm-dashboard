import { differenceInMonths, format, parseISO } from 'date-fns'
import { formatCompactINR, formatDate } from '@/lib/format'
import { seeded } from '@/mocks/products'
import { RISK_LABEL, type Product, type ProductType } from '@/types/product'

export const MAX_COMPARE = 3

/* ---------- Rows ---------- */

export type Better = 'high' | 'low'

export interface CompareRow {
  key: string
  label: string
  hint?: string
  /** Numeric value used for "best" highlighting; null when not applicable */
  value: (p: Product) => number | null
  /** What the cell shows */
  display: (p: Product) => string
  better?: Better
  /** Only show for these product types (default: all) */
  types?: ProductType[]
}

export interface CompareSection {
  id: string
  title: string
  rows: CompareRow[]
}

const pct = (n: number | null | undefined, digits = 1) => (n == null ? '—' : `${n.toFixed(digits)}%`)
const signedPct = (n: number | null | undefined) => (n == null ? '—' : `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}%`)
const num = (n: number | null | undefined, digits = 1) => (n == null ? '—' : n.toFixed(digits))
const cr = (n: number | null | undefined) => (n == null ? '—' : `₹${Math.round(n).toLocaleString('en-IN')} Cr`)
const LISTED: ProductType[] = ['mf', 'sif', 'pms', 'cat3']
const EQUITY_TYPES: ProductType[] = ['mf', 'sif', 'pms', 'cat3']
const FEE_TYPES: ProductType[] = ['pms', 'cat3', 'private']

const HOUSE_VIEW_LABEL = { positive: 'Positive', neutral: 'Neutral', negative: 'Negative' } as const

export const SECTIONS: CompareSection[] = [
  {
    id: 'overview',
    title: 'Overview',
    rows: [
      { key: 'category', label: 'Category', value: () => null, display: (p) => p.category },
      { key: 'house', label: 'Fund house / manager', value: () => null, display: (p) => p.house },
      {
        key: 'view',
        label: 'Billions house view',
        value: (p) => ({ positive: 3, neutral: 2, negative: 1 })[p.houseView],
        display: (p) => HOUSE_VIEW_LABEL[p.houseView],
        better: 'high',
      },
      { key: 'risk', label: 'Riskometer', value: () => null, display: (p) => RISK_LABEL[p.risk] },
      { key: 'aum', label: 'Fund size (AUM)', value: (p) => p.aumCr, display: (p) => cr(p.aumCr), better: 'high' },
      { key: 'launched', label: 'Launched', value: () => null, display: (p) => formatDate(p.launched) },
      {
        key: 'manager',
        label: 'Fund manager',
        value: (p) => differenceInMonths(new Date(), parseISO(p.managerSince)),
        display: (p) => `${p.manager}, since ${format(parseISO(p.managerSince), 'MMM yyyy')}`,
        better: 'high',
        hint: 'Longer tenure is highlighted',
      },
      { key: 'benchmark', label: 'Benchmark', value: () => null, display: (p) => p.benchmark, types: LISTED },
    ],
  },
  {
    id: 'returns',
    title: 'Returns (a year)',
    rows: [
      { key: 'r1', label: '1 year', value: (p) => p.returns.y1, display: (p) => signedPct(p.returns.y1), better: 'high', types: LISTED },
      { key: 'r3', label: '3 years', value: (p) => p.returns.y3, display: (p) => signedPct(p.returns.y3), better: 'high', types: LISTED },
      { key: 'r5', label: '5 years', value: (p) => p.returns.y5, display: (p) => signedPct(p.returns.y5), better: 'high', types: LISTED },
      { key: 'r10', label: '10 years', value: (p) => p.returns.y10, display: (p) => signedPct(p.returns.y10), better: 'high', types: LISTED },
      {
        key: 'rsl',
        label: 'Since launch',
        value: (p) => p.returns.sinceLaunch || null,
        display: (p) => (p.returns.sinceLaunch ? signedPct(p.returns.sinceLaunch) : '—'),
        better: 'high',
        types: LISTED,
      },
      {
        key: 'alpha3',
        label: '3 years vs benchmark',
        value: (p) => (p.returns.y3 == null ? null : p.returns.y3 - p.benchmarkReturns.y3),
        display: (p) => (p.returns.y3 == null ? '—' : signedPct(p.returns.y3 - p.benchmarkReturns.y3)),
        better: 'high',
        types: LISTED,
      },
      {
        key: 'irr',
        label: 'Net IRR so far',
        value: (p) => p.privateDetails?.irrPct ?? null,
        display: (p) => pct(p.privateDetails?.irrPct),
        better: 'high',
        types: ['private'],
      },
      {
        key: 'tvpi',
        label: 'TVPI (value / paid in)',
        value: (p) => p.privateDetails?.tvpi ?? null,
        display: (p) => (p.privateDetails?.tvpi == null ? '—' : `${p.privateDetails.tvpi.toFixed(2)}x`),
        better: 'high',
        types: ['private'],
      },
    ],
  },
  {
    id: 'risk',
    title: 'Risk (3 years)',
    rows: [
      { key: 'sd', label: 'Volatility (standard deviation)', value: (p) => p.stdDevPct || null, display: (p) => pct(p.stdDevPct || null), better: 'low', types: LISTED },
      { key: 'sharpe', label: 'Sharpe ratio', value: (p) => p.sharpe || null, display: (p) => num(p.sharpe || null, 2), better: 'high', types: LISTED },
      { key: 'dd', label: 'Worst fall', value: (p) => p.maxDrawdownPct || null, display: (p) => signedPct(p.maxDrawdownPct || null), better: 'high', types: LISTED },
    ],
  },
  {
    id: 'fundamentals',
    title: 'Portfolio fundamentals',
    rows: [
      { key: 'pe', label: 'P/E', value: (p) => p.fundamentals.pe ?? null, display: (p) => num(p.fundamentals.pe), better: 'low', types: EQUITY_TYPES, hint: 'Lower is cheaper' },
      { key: 'pb', label: 'P/B', value: (p) => p.fundamentals.pb ?? null, display: (p) => num(p.fundamentals.pb), better: 'low', types: EQUITY_TYPES },
      { key: 'roe', label: 'Return on equity', value: (p) => p.fundamentals.roe ?? null, display: (p) => pct(p.fundamentals.roe), better: 'high', types: EQUITY_TYPES },
      {
        key: 'mcap',
        label: 'Average market cap',
        value: () => null,
        display: (p) => {
          const v = p.fundamentals.avgMarketCapCr
          if (v == null) return '—'
          // ₹6.1 L Cr reads better than ₹6,10,000 Cr
          return v >= 100000 ? `₹${+(v / 100000).toFixed(1)} L Cr` : cr(v)
        },
        types: EQUITY_TYPES,
      },
      {
        key: 'capmix',
        label: 'Large / mid / small cap',
        value: () => null,
        display: (p) =>
          p.fundamentals.largeCapPct == null
            ? '—'
            : `${p.fundamentals.largeCapPct} / ${p.fundamentals.midCapPct ?? 0} / ${p.fundamentals.smallCapPct ?? 0}`,
        types: EQUITY_TYPES,
      },
      { key: 'neteq', label: 'Net equity', value: () => null, display: (p) => pct(p.fundamentals.netEquityPct, 0), types: ['mf', 'sif', 'cat3'] },
      { key: 'short', label: 'Short exposure', value: () => null, display: (p) => pct(p.fundamentals.shortPct, 0), types: ['sif', 'cat3'] },
      { key: 'ytm', label: 'Yield to maturity', value: (p) => p.fundamentals.ytmPct ?? null, display: (p) => pct(p.fundamentals.ytmPct, 2), better: 'high', types: ['mf', 'sif', 'private'] },
      { key: 'dur', label: 'Modified duration', value: () => null, display: (p) => (p.fundamentals.durationYrs == null ? '—' : `${p.fundamentals.durationYrs} yrs`), types: ['mf'] },
      { key: 'count', label: 'Number of holdings', value: () => null, display: (p) => (p.fundamentals.holdingsCount == null ? '—' : String(p.fundamentals.holdingsCount)) },
      { key: 'turnover', label: 'Portfolio turnover', value: (p) => p.fundamentals.turnoverPct ?? null, display: (p) => pct(p.fundamentals.turnoverPct, 0), better: 'low', types: ['mf', 'pms'] },
      {
        key: 'top10',
        label: 'Top 10 holdings',
        value: () => null,
        display: (p) => pct(p.holdings.reduce((s, h) => s + h.weight, 0), 0),
        hint: 'Share of the portfolio',
      },
    ],
  },
  {
    id: 'private',
    title: 'Fund terms',
    rows: [
      { key: 'vintage', label: 'Vintage', value: () => null, display: (p) => String(p.privateDetails?.vintage ?? '—'), types: ['private'] },
      { key: 'target', label: 'Target size', value: () => null, display: (p) => cr(p.privateDetails?.targetSizeCr), types: ['private'] },
      { key: 'drawn', label: 'Capital drawn so far', value: () => null, display: (p) => pct(p.privateDetails?.drawnPct, 0), types: ['private'] },
      { key: 'tenure', label: 'Tenure', value: () => null, display: (p) => (p.privateDetails ? `${p.privateDetails.tenureYrs} years` : '—'), types: ['private'] },
      {
        key: 'status',
        label: 'Status',
        value: () => null,
        display: (p) => ({ open: 'Open', 'closing-soon': 'Closing soon', closed: 'Closed' })[p.privateDetails?.status ?? 'open'],
        types: ['private'],
      },
    ],
  },
  {
    id: 'costs',
    title: 'Costs and terms',
    rows: [
      {
        key: 'ter',
        label: 'Expense ratio (regular plan)',
        value: (p) => p.costRegularPct ?? null,
        display: (p) => pct(p.costRegularPct, 2),
        better: 'low',
        types: ['mf'],
        hint: 'The plan Billions distributes',
      },
      { key: 'terd', label: 'Expense ratio (direct plan)', value: (p) => p.costPct, display: (p) => pct(p.costPct, 2), better: 'low', types: ['mf'] },
      { key: 'tersif', label: 'Expense ratio', value: (p) => p.costPct, display: (p) => pct(p.costPct, 2), better: 'low', types: ['sif'] },
      {
        key: 'fee',
        label: 'Fixed fee',
        value: (p) => p.costPct,
        display: (p) => `${p.costPct.toFixed(2)}% a year`,
        better: 'low',
        types: FEE_TYPES,
      },
      {
        key: 'perf',
        label: 'Profit share',
        value: () => null,
        display: (p) => (p.profitSharePct ? `${p.profitSharePct}% above a ${p.hurdlePct}% hurdle` : 'None'),
        types: FEE_TYPES,
      },
      {
        key: 'min',
        label: 'Minimum investment',
        value: (p) => p.minInvestment,
        display: (p) => formatCompactINR(p.minInvestment),
        better: 'low',
      },
      { key: 'minsip', label: 'Minimum SIP', value: (p) => p.minSip ?? null, display: (p) => (p.minSip ? formatCompactINR(p.minSip) : '—'), better: 'low', types: ['mf'] },
      { key: 'exit', label: 'Exit load', value: () => null, display: (p) => p.exitLoad },
      { key: 'lock', label: 'Lock-in', value: () => null, display: (p) => p.lockIn ?? 'None' },
    ],
  },
]

export function sectionsFor(type: ProductType) {
  return SECTIONS.map((s) => ({ ...s, rows: s.rows.filter((r) => !r.types || r.types.includes(type)) })).filter(
    (s) => s.rows.length > 0,
  )
}

/** Index of the best product in a row, or null when there's nothing to pick. */
export function bestIndex(row: CompareRow, products: Product[]): number | null {
  if (!row.better || products.length < 2) return null
  const vals = products.map((p) => row.value(p))
  const nums = vals.filter((v): v is number => v != null)
  if (nums.length < 2 || nums.every((v) => v === nums[0])) return null
  const target = row.better === 'high' ? Math.max(...nums) : Math.min(...nums)
  const idx = vals.indexOf(target)
  return vals.filter((v) => v === target).length > 1 ? null : idx
}

export const rowDiffers = (row: CompareRow, products: Product[]) =>
  new Set(products.map((p) => row.display(p))).size > 1

/** A row with no data for any compared product (e.g. yield for equity funds) is hidden. */
export const rowHasData = (row: CompareRow, products: Product[]) => products.some((p) => row.display(p) !== '—')

/** One colour per column, from the Meridian chart tokens. */
export const COLUMN_COLORS = ['var(--chart-1)', 'var(--chart-4)', 'var(--chart-3)']

/* ---------- Holdings overlap ---------- */

export function overlap(a: Product, b: Product) {
  const common = a.holdings
    .map((h) => ({ h, o: b.holdings.find((x) => x.name === h.name) }))
    .filter((x): x is { h: Product['holdings'][number]; o: Product['holdings'][number] } => !!x.o)
  return {
    pct: common.reduce((s, x) => s + Math.min(x.h.weight, x.o.weight), 0),
    names: common.map((x) => x.h.name),
  }
}

/* ---------- Fee impact ---------- */

/** Yearly cost in %, including an estimate of the profit share on the assumed gross return. */
export function effectiveCostPct(p: Product, grossPct: number) {
  const base = p.type === 'mf' ? (p.costRegularPct ?? p.costPct) : p.costPct
  if (!p.profitSharePct || p.hurdlePct == null) return base
  const afterFixed = grossPct - base
  return base + (Math.max(0, afterFixed - p.hurdlePct) * p.profitSharePct) / 100
}

export function feeImpact(p: Product, amount: number, years: number, grossPct: number) {
  const cost = effectiveCostPct(p, grossPct)
  const gross = amount * Math.pow(1 + grossPct / 100, years)
  const net = amount * Math.pow(1 + (grossPct - cost) / 100, years)
  return { costPct: cost, value: net, fees: gross - net }
}

/* ---------- Growth of an investment ---------- */

/**
 * Monthly value path for ₹1, built to hit the product's 1/3/5/10-year returns
 * with some made-up month-to-month noise. Demo data, not a real NAV history.
 */
export function navPath(p: Product, months: number): number[] | null {
  const target = (yrs: number, r: number | null) => (r == null ? null : Math.pow(1 + r / 100, yrs))
  const anchors: [number, number | null][] = [
    [0, 1],
    [12, target(1, p.returns.y1)],
    [36, target(3, p.returns.y3)],
    [60, target(5, p.returns.y5)],
    [120, target(10, p.returns.y10)],
  ]
  // Values are "growth from that many months ago to today": convert to a forward path ending at today
  const needed = anchors.filter(([m]) => m <= months)
  if (needed.some(([, v]) => v == null)) return null
  const rnd = seeded(p.id + months)
  const vol = (p.stdDevPct || 5) / 100 / Math.sqrt(12)
  // value at "m months ago" relative to today = 1 / growth(m)
  const pointAgo = new Map(needed.map(([m, g]) => [m, 1 / (g as number)]))
  const path: number[] = []
  const agoKeys = [...pointAgo.keys()].sort((a, b) => b - a)
  for (let i = 0; i < agoKeys.length - 1; i++) {
    const fromAgo = agoKeys[i]
    const toAgo = agoKeys[i + 1]
    const start = pointAgo.get(fromAgo) as number
    const end = pointAgo.get(toAgo) as number
    const n = fromAgo - toAgo
    const steps = Array.from({ length: n }, () => (rnd() - 0.5) * 2 * vol)
    const drift = (Math.log(end / start) - steps.reduce((s, v) => s + v, 0)) / n
    let v = start
    if (path.length === 0) path.push(v)
    for (let k = 0; k < n; k++) {
      v *= Math.exp(drift + steps[k])
      path.push(v)
    }
  }
  const base = path[0]
  return path.map((v) => v / base)
}
