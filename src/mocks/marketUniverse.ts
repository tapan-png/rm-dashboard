/**
 * Every security Billions Research covers, ranked and scored within its
 * category. Fictional names throughout (this demo is public); numbers are
 * illustrative but deterministic, and every Billions shelf product
 * (src/mocks/products.ts) appears here with its productId, name and returns.
 *
 * Scoring follows the Funds prototype's "How we score": four factors, each a
 * 0–100 percentile against the rest of the category, weighted 35/25/20/20.
 *   Funds (MF, SIF, PMS, AIF): consistency vs benchmark 35, downside and
 *     risk-adjusted return 25, cost 20, size and track record 20
 *   Stocks: quality 35, growth 25, valuation 20, momentum 20
 *   Bonds: yield 35, credit quality 25, liquidity 20, rate risk 20
 *   Gold and index-tracking ETFs: tracking 35, cost 25, liquidity 20, size and record 20
 * Composite = 18 + 0.8 × weighted percentile (+ the house-view tilt for shelf
 * products), so scores run roughly 20–98. Rank is by score within the
 * category; stars come from the rank quintile; the action from stars and the
 * month's change in rank.
 */
import { PRODUCTS, seeded } from '@/mocks/products'
import type { Product } from '@/types/product'
import type {
  AssetType,
  BondMetrics,
  MarketCapBand,
  ResearchAction,
  ResearchAssetClass,
  ResearchFactor,
  Security,
  StockMetrics,
} from '@/types/research'

type Risk = Security['risk']
/** m1, m6, y1, y3, y5 */
type R5 = [number, number, number, number, number]

const YEAR = 2026

/* ---------- Factor definitions ---------- */

type FactorKind = 'fund' | 'stock' | 'bond' | 'tracker'

export const FACTOR_DEFS: Record<FactorKind, { key: string; label: string; weight: number; what: string }[]> = {
  fund: [
    { key: 'consistency', label: 'Consistency', weight: 0.35, what: 'How often and by how much it beat its benchmark over 1, 3 and 5 years' },
    { key: 'downside', label: 'Downside', weight: 0.25, what: 'Return for the risk taken, and how far it fell in bad markets' },
    { key: 'cost', label: 'Cost', weight: 0.2, what: 'Expense ratio or fee against similar funds' },
    { key: 'record', label: 'Size & record', weight: 0.2, what: 'Fund size and how long it has been running' },
  ],
  stock: [
    { key: 'quality', label: 'Quality', weight: 0.35, what: 'Return on equity and how much debt it carries' },
    { key: 'growth', label: 'Growth', weight: 0.25, what: 'Revenue and profit growth over 3 years' },
    { key: 'valuation', label: 'Valuation', weight: 0.2, what: 'P/E against its sector; cheaper scores higher' },
    { key: 'momentum', label: 'Momentum', weight: 0.2, what: '6-month and 1-year return against the index' },
  ],
  bond: [
    { key: 'yield', label: 'Yield', weight: 0.35, what: 'Yield to maturity against similar bonds' },
    { key: 'credit', label: 'Credit quality', weight: 0.25, what: 'Rating and the issuer’s standing' },
    { key: 'liquidity', label: 'Liquidity', weight: 0.2, what: 'Issue size and how easily it trades' },
    { key: 'rate', label: 'Rate risk', weight: 0.2, what: 'Duration; shorter bonds swing less when rates move' },
  ],
  tracker: [
    { key: 'tracking', label: 'Tracking', weight: 0.35, what: 'How closely it follows what it tracks' },
    { key: 'cost', label: 'Cost', weight: 0.25, what: 'Expense ratio against similar products' },
    { key: 'liquidity', label: 'Liquidity', weight: 0.2, what: 'Trading volume and size' },
    { key: 'record', label: 'Size & record', weight: 0.2, what: 'Assets and how long it has been running' },
  ],
}

/* ---------- Names ---------- */

/** Fictional fund houses: the ten on the Billions shelf first, then thirty more. */
const HOUSES = [
  'Kestrel', 'Northbridge', 'Sahyadri', 'Tejas', 'Banyan', 'Aster', 'Meru', 'Coromandel', 'Altiva', 'Indus Peak',
  'Saptarishi', 'Godavari', 'Vindhya', 'Konkan', 'Pinnacle Bay', 'Deccan Crest', 'Lotus Ridge', 'Narmada', 'Monsoon', 'Peacock',
  'Kaveri', 'Malabar', 'Aravalli', 'Satpura', 'Garuda', 'Nilgiri', 'Tamarind', 'Mahua', 'Ashwa', 'Sarovar',
  'Tungabhadra', 'Chinar', 'Palash', 'Kalinga', 'Hampi', 'Varuna', 'Agastya', 'Prabhat', 'Udaya', 'Sundarvan',
]

const slug = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const round = (n: number, d = 1) => +n.toFixed(d)
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
/** Roughly normal, mean 0, sd 1 */
const gauss = (rnd: () => number) => (rnd() + rnd() + rnd() + rnd() - 2) * 1.73
const between = (rnd: () => number, lo: number, hi: number) => lo + rnd() * (hi - lo)
const logBetween = (rnd: () => number, lo: number, hi: number) => Math.exp(between(rnd, Math.log(lo), Math.log(hi)))

/* ---------- Draft securities, before scoring ---------- */

interface Draft {
  id: string
  name: string
  assetType: AssetType
  assetClass: ResearchAssetClass
  category: string
  house: string
  productId?: string
  sizeCr: number
  returns: Security['returns']
  benchmarkReturns: Security['benchmarkReturns']
  benchmark: string
  costPct?: number
  risk: Risk
  launchYear: number
  price: number
  ticker?: string
  marketCap?: MarketCapBand
  aifCategory?: 'II' | 'III'
  volatilityPct: number
  maxDrawdownPct: number
  ytmPct?: number
  creditRating?: string
  maturityYear?: number
  kind: FactorKind
  /** Raw factor inputs, higher is better, in FACTOR_DEFS order */
  raw: [number, number, number, number]
  /** One plain line per factor */
  notes: [string, string, string, string]
  /** House-view tilt for shelf products */
  tilt: number
}

const pctS = (n: number, d = 1) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(round(n, d))}%`
const crS = (n: number) => `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(n))} Cr`

/** Fund-style factor inputs and notes from returns, risk, cost and size */
function fundFactors(d: Omit<Draft, 'raw' | 'notes' | 'kind' | 'tilt'>, catVol: number): Pick<Draft, 'raw' | 'notes'> {
  const r = d.returns
  const b = d.benchmarkReturns
  const ex: [number | null, number][] = [
    [r.y1 - b.y1, 0.2],
    [r.y3 === null ? null : r.y3 - b.y3, 0.4],
    [r.y5 === null ? null : r.y5 - b.y5, 0.4],
  ]
  const have = ex.filter((e): e is [number, number] => e[0] !== null)
  const wsum = have.reduce((s, e) => s + e[1], 0)
  const excess = have.reduce((s, e) => s + e[0] * e[1], 0) / (wsum || 1)
  const beats = have.filter((e) => e[0] > 0).length
  // Short records are penalised: we can't judge consistency on one year
  const consistency = excess + beats * 0.5 - (have.length < 2 ? 1.5 : 0)
  const base = r.y3 ?? r.y1
  const riskAdj = base / Math.max(0.5, d.volatilityPct) + d.maxDrawdownPct / Math.max(1, d.volatilityPct) * 0.15
  const cost = -(d.costPct ?? 1)
  const record = Math.log(Math.max(1, d.sizeCr)) + (YEAR - d.launchYear) * 0.08
  return {
    raw: [consistency, riskAdj, cost, record],
    notes: [
      `Beat its benchmark in ${beats} of ${have.length} period${have.length === 1 ? '' : 's'}; ${have.length > 1 ? `${have[1] ? '3Y' : '1Y'} excess ${pctS(have[1]?.[0] ?? have[0][0])}` : `only ${pctS(have[0][0])} over 1Y so far`}`,
      `Volatility ${round(d.volatilityPct)}% (category ${round(catVol)}%); worst fall ${pctS(d.maxDrawdownPct, 0)}`,
      d.costPct !== undefined ? `${d.costPct.toFixed(2)}% a year` : 'No stated cost',
      `${crS(d.sizeCr)}, running since ${d.launchYear}`,
    ],
  }
}

/* ---------- Mutual funds ---------- */

interface CatSpec {
  name: string
  cls: ResearchAssetClass
  risk: Risk
  n: number
  bm: string
  bmr: R5
  /** Dispersion of skill, % a year */
  spread: number
  vol: number
  cost: [number, number]
  size: [number, number]
  /** Scheme name for a house; i lets thematic funds vary */
  label: (house: string, i: number) => string
  /** Earliest launch year */
  from?: number
  kind?: FactorKind
}

const THEMES = ['Banking & Financial Services', 'Technology', 'Healthcare', 'Infrastructure', 'Consumption', 'PSU Equity', 'Manufacturing', 'Business Cycle', 'Energy Opportunities', 'Digital India']
const INTL = ['US Equity FoF', 'Global Innovation FoF', 'Nasdaq 100 FoF', 'Global Equity Opportunities FoF', 'Asia Pacific FoF', 'Global Healthcare FoF']

const MF_CATS: CatSpec[] = [
  { name: 'Large cap', cls: 'equity', risk: 'very-high', n: 32, bm: 'Nifty 100 TRI', bmr: [1.2, 4.8, 8.6, 13.8, 15.2], spread: 1.6, vol: 13.5, cost: [0.55, 1.1], size: [600, 60000], label: (h) => `${h} Large Cap Fund` },
  { name: 'Flexi cap', cls: 'equity', risk: 'very-high', n: 38, bm: 'Nifty 500 TRI', bmr: [1.4, 5.6, 9.4, 16.1, 17.6], spread: 2.2, vol: 14.5, cost: [0.6, 1.2], size: [500, 80000], label: (h) => `${h} Flexi Cap Fund` },
  { name: 'Large & mid cap', cls: 'equity', risk: 'very-high', n: 28, bm: 'Nifty LargeMidcap 250 TRI', bmr: [1.5, 6.2, 10.4, 18.6, 20.1], spread: 2.2, vol: 15.2, cost: [0.6, 1.2], size: [500, 35000], label: (h) => `${h} Large & Mid Cap Fund` },
  { name: 'Mid cap', cls: 'equity', risk: 'very-high', n: 30, bm: 'Nifty Midcap 150 TRI', bmr: [1.9, 7.4, 11.8, 22.4, 24.6], spread: 2.6, vol: 17.5, cost: [0.6, 1.25], size: [400, 70000], label: (h) => `${h} Mid Cap Fund` },
  { name: 'Small cap', cls: 'equity', risk: 'very-high', n: 28, bm: 'Nifty Smallcap 250 TRI', bmr: [2.1, 6.8, 9.1, 22.8, 27.3], spread: 3, vol: 19.5, cost: [0.65, 1.3], size: [300, 60000], label: (h) => `${h} Small Cap Fund` },
  { name: 'ELSS', cls: 'equity', risk: 'very-high', n: 34, bm: 'Nifty 500 TRI', bmr: [1.4, 5.6, 9.4, 16.1, 17.6], spread: 2, vol: 14.8, cost: [0.6, 1.25], size: [300, 30000], label: (h) => `${h} ELSS Tax Saver Fund` },
  { name: 'Value & contra', cls: 'equity', risk: 'very-high', n: 20, bm: 'Nifty 500 TRI', bmr: [1.4, 5.6, 9.4, 16.1, 17.6], spread: 2.4, vol: 14.9, cost: [0.6, 1.2], size: [400, 40000], label: (h, i) => `${h} ${i % 3 === 0 ? 'Contra' : 'Value'} Fund` },
  { name: 'Focused', cls: 'equity', risk: 'very-high', n: 24, bm: 'Nifty 500 TRI', bmr: [1.4, 5.6, 9.4, 16.1, 17.6], spread: 2.6, vol: 15.6, cost: [0.65, 1.3], size: [300, 20000], label: (h) => `${h} Focused Fund` },
  { name: 'Sectoral & thematic', cls: 'equity', risk: 'very-high', n: 40, bm: 'Nifty 500 TRI', bmr: [1.4, 5.6, 9.4, 16.1, 17.6], spread: 4.2, vol: 18.5, cost: [0.7, 1.5], size: [200, 15000], label: (h, i) => `${h} ${THEMES[i % THEMES.length]} Fund` },
  { name: 'Index funds', cls: 'equity', risk: 'very-high', n: 30, bm: 'Nifty 50 TRI', bmr: [1.1, 4.5, 8.2, 13.1, 14.6], spread: 0.12, vol: 13.2, cost: [0.1, 0.45], size: [100, 25000], label: (h, i) => `${h} ${i % 4 === 3 ? 'BSE Sensex' : 'Nifty 50'} Index Fund`, kind: 'tracker' },
  { name: 'Balanced advantage', cls: 'hybrid', risk: 'moderately-high', n: 28, bm: 'Nifty 50 Hybrid Composite 50:50', bmr: [0.8, 3.6, 8.2, 11.6, 12.4], spread: 1.4, vol: 8.4, cost: [0.55, 1.15], size: [300, 90000], label: (h) => `${h} Balanced Advantage Fund` },
  { name: 'Aggressive hybrid', cls: 'hybrid', risk: 'very-high', n: 30, bm: 'CRISIL Hybrid 35+65 Aggressive', bmr: [1, 4.2, 9, 13.4, 14.5], spread: 1.6, vol: 11, cost: [0.6, 1.2], size: [300, 40000], label: (h) => `${h} Equity Hybrid Fund` },
  { name: 'Multi-asset', cls: 'hybrid', risk: 'high', n: 18, bm: 'Nifty 200 65% + Debt 25% + Gold 10%', bmr: [1.1, 5, 11.5, 14.8, 15.6], spread: 1.6, vol: 9.2, cost: [0.5, 1.1], size: [300, 50000], label: (h) => `${h} Multi Asset Allocation Fund` },
  { name: 'Arbitrage', cls: 'hybrid', risk: 'low', n: 26, bm: 'Nifty 50 Arbitrage Index', bmr: [0.55, 3.4, 7.2, 6.9, 5.8], spread: 0.25, vol: 0.8, cost: [0.25, 0.5], size: [200, 60000], label: (h) => `${h} Arbitrage Fund` },
  { name: 'Liquid', cls: 'debt', risk: 'low', n: 36, bm: 'CRISIL Liquid Debt A-I Index', bmr: [0.55, 3.5, 7.2, 6.7, 5.7], spread: 0.12, vol: 0.3, cost: [0.12, 0.3], size: [200, 60000], label: (h) => `${h} Liquid Fund` },
  { name: 'Money market', cls: 'debt', risk: 'low', n: 22, bm: 'CRISIL Money Market A-I Index', bmr: [0.6, 3.7, 7.6, 7, 6], spread: 0.18, vol: 0.5, cost: [0.15, 0.4], size: [200, 30000], label: (h) => `${h} Money Market Fund` },
  { name: 'Short duration', cls: 'debt', risk: 'moderate', n: 22, bm: 'CRISIL Short Duration Debt A-II Index', bmr: [0.6, 3.8, 7.5, 6.9, 6.3], spread: 0.3, vol: 1.4, cost: [0.25, 0.6], size: [200, 20000], label: (h) => `${h} Short Duration Fund` },
  { name: 'Corporate bond', cls: 'debt', risk: 'moderate', n: 20, bm: 'CRISIL Corporate Debt A-II Index', bmr: [0.6, 3.9, 7.8, 7.1, 6.7], spread: 0.3, vol: 1.6, cost: [0.2, 0.55], size: [300, 30000], label: (h) => `${h} Corporate Bond Fund` },
  { name: 'Gilt', cls: 'debt', risk: 'moderate', n: 14, bm: 'CRISIL Dynamic Gilt Index', bmr: [0.7, 4.2, 8.4, 7.4, 6.6], spread: 0.45, vol: 3.2, cost: [0.3, 0.75], size: [100, 12000], label: (h) => `${h} Gilt Fund` },
  { name: 'Dynamic bond', cls: 'debt', risk: 'moderate', n: 14, bm: 'CRISIL Dynamic Bond A-III Index', bmr: [0.6, 4, 8, 7.1, 6.5], spread: 0.5, vol: 2.8, cost: [0.35, 0.8], size: [100, 8000], label: (h) => `${h} Dynamic Bond Fund` },
  { name: 'Gold FoF', cls: 'gold', risk: 'high', n: 12, bm: 'Domestic price of gold', bmr: [1.8, 9.5, 25.6, 18.9, 14.6], spread: 0.35, vol: 13, cost: [0.1, 0.5], size: [100, 5000], label: (h) => `${h} Gold ETF FoF`, kind: 'tracker' },
  { name: 'International FoF', cls: 'international', risk: 'very-high', n: 15, bm: 'S&P 500 TRI (in ₹)', bmr: [1.6, 8.1, 19, 14.6, 15], spread: 2.6, vol: 16.5, cost: [0.3, 0.9], size: [100, 8000], label: (h, i) => `${h} ${INTL[i % INTL.length]}` },
]

/** Shelf product category -> research category */
const SHELF_CATEGORY: Record<string, string> = {
  ELSS: 'ELSS',
  'International equity': 'International FoF',
  'Large and mid cap': 'Large & mid cap',
  'Small and mid cap': 'Small & mid cap',
  'Thematic: consumption': 'Thematic',
  'Growth equity': 'Private equity',
  'Late stage and pre-IPO': 'Pre-IPO & late stage',
  'Arbitrage and special situations': 'Arbitrage & special situations',
  'Special situations': 'Arbitrage & special situations',
}
const shelfCat = (p: Product) => SHELF_CATEGORY[p.category] ?? p.category

const RISK_TILT: Record<Product['houseView'], number> = { positive: 12, neutral: 3, negative: -4 }

/** Months-scale returns for a shelf product, nudged by how it did over 1 year */
function shortReturns(id: string, y1: number, bm: R5): [number, number] {
  const rnd = seeded(id + ':short')
  const edge = (y1 - bm[2]) / 4
  return [round(bm[0] + edge * 0.25 + gauss(rnd) * 0.4), round(bm[1] + edge + gauss(rnd) * 0.8)]
}

/** Funds of every kind: shelf products first, then the rest of the market from fictional houses */
function fundsFor(type: AssetType, spec: CatSpec, opts: { houseSuffix: (h: string) => string; shelf: Product[]; young?: boolean; aif?: 'II' | 'III'; priceRange?: [number, number] }): Draft[] {
  const rnd = seeded(`${type}:${spec.name}`)
  const out: Omit<Draft, 'raw' | 'notes' | 'kind' | 'tilt'>[] = []
  const tilts: number[] = []
  const shelfHouses = new Set(opts.shelf.map((p) => p.house.split(' ')[0] + (p.house.startsWith('Indus Peak') || p.house.startsWith('Pinnacle Bay') ? ' ' + p.house.split(' ')[1] : '')))

  for (const p of opts.shelf) {
    const y1 = p.returns.y1 ?? p.returns.sinceLaunch
    const bmr: R5 = [spec.bmr[0], spec.bmr[1], p.benchmarkReturns.y1 || spec.bmr[2], p.benchmarkReturns.y3 || spec.bmr[3], p.benchmarkReturns.y5 || spec.bmr[4]]
    const [m1, m6] = shortReturns(p.id, y1, bmr)
    const r = seeded(p.id + ':px')
    out.push({
      id: p.id,
      name: p.name,
      assetType: type,
      assetClass: spec.cls,
      category: spec.name,
      house: p.house,
      productId: p.id,
      sizeCr: p.aumCr,
      returns: { m1, m6, y1, y3: p.returns.y3, y5: p.returns.y5 },
      benchmarkReturns: { y1: bmr[2], y3: bmr[3], y5: bmr[4] },
      benchmark: p.benchmark && p.benchmark !== 'None' ? p.benchmark : spec.bm,
      costPct: p.costPct,
      risk: p.risk,
      launchYear: +p.launched.slice(0, 4),
      price: round(between(r, ...(opts.priceRange ?? [18, 420])), 2),
      aifCategory: opts.aif,
      volatilityPct: p.stdDevPct || spec.vol,
      maxDrawdownPct: p.maxDrawdownPct || -spec.vol * 1.4,
    })
    tilts.push(RISK_TILT[p.houseView])
  }

  const houses = [...HOUSES].sort(() => rnd() - 0.5).filter((h) => !shelfHouses.has(h))
  const need = Math.max(0, spec.n - opts.shelf.length)
  for (let i = 0; i < need; i++) {
    const h = houses[i % houses.length]
    const r = seeded(`${type}:${spec.name}:${h}:${i}`)
    const z = gauss(r)
    const launchYear = opts.young ? 2025 : Math.round(between(r, spec.from ?? 1996, 2025))
    const sizeCr = Math.round(logBetween(r, spec.size[0], spec.size[1]) * (1 + Math.max(0, z) * 0.15) * (launchYear > 2020 ? 0.5 : 1))
    const costPct = round(between(r, spec.cost[0], spec.cost[1]), 2)
    const drag = (costPct - (spec.cost[0] + spec.cost[1]) / 2) * 0.6
    const noise = () => gauss(r) * spec.spread * 0.45
    const y5 = launchYear > YEAR - 5 ? null : round(spec.bmr[4] + z * spec.spread - drag + noise())
    const y3 = launchYear > YEAR - 3 ? null : round(spec.bmr[3] + z * spec.spread * 1.1 - drag + noise())
    const y1 = round(spec.bmr[2] + z * spec.spread * 1.4 - drag + noise() * 1.6)
    const m6 = round(spec.bmr[1] + z * spec.spread * 0.45 + noise() * 0.8)
    const m1 = round(spec.bmr[0] + z * spec.spread * 0.12 + noise() * 0.3)
    const vol = round(spec.vol * between(r, 0.85, 1.2))
    const name = spec.label(h, i + (HOUSES.indexOf(h) % 7))
    out.push({
      id: `${type}-${slug(name)}`,
      name,
      assetType: type,
      assetClass: spec.cls,
      category: spec.name,
      house: opts.houseSuffix(h),
      sizeCr,
      returns: { m1, m6, y1, y3, y5 },
      benchmarkReturns: { y1: spec.bmr[2], y3: spec.bmr[3], y5: spec.bmr[4] },
      benchmark: spec.bm,
      costPct,
      risk: spec.risk,
      launchYear,
      price: round(between(r, ...(opts.priceRange ?? [11, 640])), 2),
      aifCategory: opts.aif,
      volatilityPct: vol,
      maxDrawdownPct: spec.cls === 'debt' || spec.risk === 'low' ? -round(vol * between(r, 0.3, 0.9)) : -round(vol * between(r, 1.15, 1.8), 0),
    })
    tilts.push(0)
  }

  // Unique ids (two thematic funds from one house can share a name)
  const seen = new Set<string>()
  out.forEach((d) => {
    let id = d.id
    let k = 2
    while (seen.has(id)) id = `${d.id}-${k++}`
    seen.add(id)
    d.id = id
  })

  const kind = spec.kind ?? 'fund'
  return out.map((d, i) => {
    if (kind === 'tracker') {
      const te = Math.abs(d.returns.y1 - (d.benchmarkReturns.y1 - (d.costPct ?? 0.2))) + seeded(d.id + ':te')() * 0.15
      return {
        ...d,
        kind,
        tilt: tilts[i],
        raw: [-te, -(d.costPct ?? 0), Math.log(d.sizeCr) + seeded(d.id + ':liq')(), (YEAR - d.launchYear) * 0.1 + Math.log(d.sizeCr) * 0.5],
        notes: [
          `Tracking difference ${round(te, 2)}% over 1Y`,
          `${(d.costPct ?? 0).toFixed(2)}% a year`,
          d.sizeCr > 3000 ? 'Deep liquidity; tight spreads' : 'Thinner trading; spreads can widen',
          `${crS(d.sizeCr)}, since ${d.launchYear}`,
        ],
      }
    }
    return { ...d, kind, tilt: tilts[i], ...fundFactors(d, spec.vol) }
  })
}

function mutualFunds(): Draft[] {
  const shelf = PRODUCTS.filter((p) => p.type === 'mf')
  return MF_CATS.flatMap((spec) =>
    fundsFor('mf', spec, { houseSuffix: (h) => `${h} Mutual Fund`, shelf: shelf.filter((p) => shelfCat(p) === spec.name) }),
  )
}

/* ---------- SIFs ---------- */

const SIF_CATS: CatSpec[] = [
  { name: 'Equity long-short', cls: 'alternatives', risk: 'very-high', n: 7, bm: 'Nifty 500 TRI', bmr: [1.4, 5.6, 9.4, 16.1, 17.6], spread: 2.4, vol: 11, cost: [1.1, 1.7], size: [300, 2600], label: (h) => `${h} Equity Long-Short Fund` },
  { name: 'Equity ex-top 100 long-short', cls: 'alternatives', risk: 'very-high', n: 5, bm: 'Nifty Midcap 150 TRI', bmr: [1.9, 7.4, 11.8, 22.4, 24.6], spread: 3, vol: 14, cost: [1.2, 1.8], size: [200, 1400], label: (h) => `${h} Equity Ex-Top 100 Long-Short Fund` },
  { name: 'Hybrid long-short', cls: 'alternatives', risk: 'moderately-high', n: 6, bm: 'Nifty 50 Hybrid Composite 50:50', bmr: [0.8, 3.6, 8.2, 11.6, 12.4], spread: 1.4, vol: 5.5, cost: [1, 1.5], size: [300, 2200], label: (h) => `${h} Hybrid Long-Short Fund` },
  { name: 'Active asset allocator long-short', cls: 'alternatives', risk: 'high', n: 5, bm: 'Nifty 50 Hybrid Composite 50:50', bmr: [0.8, 3.6, 8.2, 11.6, 12.4], spread: 1.8, vol: 7, cost: [1.1, 1.6], size: [300, 1800], label: (h) => `${h} Active Asset Allocator Long-Short Fund` },
]

function sifs(): Draft[] {
  const shelf = PRODUCTS.filter((p) => p.type === 'sif')
  return SIF_CATS.flatMap((spec) =>
    fundsFor('sif', spec, { houseSuffix: (h) => `${h} Mutual Fund`, shelf: shelf.filter((p) => shelfCat(p).toLowerCase() === spec.name.toLowerCase()), young: true, priceRange: [10, 11.6] }),
  )
}

/* ---------- PMS ---------- */

const PMS_STYLES: Record<string, string[]> = {
  'Large cap': ['Bluechip Leaders', 'Large Cap Core', 'Leaders Portfolio', 'Quality Large Cap'],
  'Large & mid cap': ['Focused Leaders', 'Growth Compounders', 'Emerging Leaders', 'Core Growth'],
  'Multi cap': ['Quality Growth', 'All Cap Opportunities', 'Multi Cap Core', 'India Compounders'],
  'Small & mid cap': ['Emerging Compounders', 'Rising Stars', 'Small & Midcap Opportunities', 'Hidden Gems'],
  Value: ['Value Opportunities', 'Deep Value', 'Contrarian Portfolio', 'Special Value'],
  Thematic: ['Consumption Theme', 'Manufacturing Theme', 'Financialisation Theme', 'Rural India', 'Digital India'],
}
const PMS_FIRM = ['Capital', 'Portfolio Managers', 'Investment Managers', 'Asset Managers', 'Wealth Partners']

const PMS_CATS: CatSpec[] = [
  { name: 'Large cap', cls: 'equity', risk: 'very-high', n: 8, bm: 'Nifty 100 TRI', bmr: [1.2, 4.8, 8.6, 13.8, 15.2], spread: 2.4, vol: 14, cost: [1.25, 2.25], size: [300, 9000], label: (h, i) => `${h} ${PMS_STYLES['Large cap'][i % 4]}` },
  { name: 'Large & mid cap', cls: 'equity', risk: 'very-high', n: 12, bm: 'Nifty 500 TRI', bmr: [1.4, 5.6, 9.4, 16.1, 17.6], spread: 3, vol: 16, cost: [1.25, 2.5], size: [200, 8000], label: (h, i) => `${h} ${PMS_STYLES['Large & mid cap'][i % 4]}` },
  { name: 'Multi cap', cls: 'equity', risk: 'very-high', n: 14, bm: 'Nifty 500 TRI', bmr: [1.4, 5.6, 9.4, 16.1, 17.6], spread: 3, vol: 16, cost: [1.25, 2.5], size: [200, 10000], label: (h, i) => `${h} ${PMS_STYLES['Multi cap'][i % 4]}` },
  { name: 'Small & mid cap', cls: 'equity', risk: 'very-high', n: 12, bm: 'Nifty Smallcap 250 TRI', bmr: [2.1, 6.8, 9.1, 22.8, 27.3], spread: 4, vol: 20, cost: [1.5, 2.5], size: [150, 5000], label: (h, i) => `${h} ${PMS_STYLES['Small & mid cap'][i % 4]}` },
  { name: 'Value', cls: 'equity', risk: 'very-high', n: 8, bm: 'Nifty 500 TRI', bmr: [1.4, 5.6, 9.4, 16.1, 17.6], spread: 3.2, vol: 16.5, cost: [1.25, 2.25], size: [150, 4000], label: (h, i) => `${h} ${PMS_STYLES.Value[i % 4]}` },
  { name: 'Thematic', cls: 'equity', risk: 'very-high', n: 8, bm: 'Nifty 500 TRI', bmr: [1.4, 5.6, 9.4, 16.1, 17.6], spread: 3.6, vol: 17.5, cost: [1.5, 2.5], size: [100, 3000], label: (h, i) => `${h} ${PMS_STYLES.Thematic[i % 5]}` },
]

function pms(): Draft[] {
  const shelf = PRODUCTS.filter((p) => p.type === 'pms')
  return PMS_CATS.flatMap((spec) =>
    fundsFor('pms', spec, { houseSuffix: (h) => `${h} ${PMS_FIRM[HOUSES.indexOf(h) % PMS_FIRM.length]}`, shelf: shelf.filter((p) => shelfCat(p) === spec.name), priceRange: [100, 100] }),
  )
}

/* ---------- AIFs ---------- */

const AIF2_CATS: CatSpec[] = [
  { name: 'Private credit', cls: 'alternatives', risk: 'high', n: 9, bm: 'CRISIL Composite Bond Index', bmr: [0.9, 5.8, 12.4, 12.6, 12.8], spread: 1.3, vol: 3.5, cost: [1.25, 2], size: [300, 3500], label: (h, i) => `${h} ${['Private Credit Fund', 'Performing Credit Fund', 'Structured Credit Fund'][i % 3]} ${['II', 'III', 'IV'][i % 3]}` },
  { name: 'Private equity', cls: 'alternatives', risk: 'very-high', n: 9, bm: 'Nifty 500 TRI', bmr: [1.4, 7.5, 16, 17.2, 17.6], spread: 3.5, vol: 18, cost: [1.75, 2.25], size: [400, 6000], label: (h, i) => `${h} ${['Growth Fund', 'India Opportunities Fund', 'Mid-Market Fund'][i % 3]} ${['II', 'III', 'IV'][i % 3]}` },
  { name: 'Venture capital', cls: 'alternatives', risk: 'very-high', n: 6, bm: 'Nifty 500 TRI', bmr: [1.5, 8, 18, 19, 18], spread: 5, vol: 25, cost: [2, 2.5], size: [150, 2500], label: (h, i) => `${h} ${['Ventures Fund', 'Early Stage Fund', 'Seed Fund'][i % 3]} ${['I', 'II', 'III'][i % 3]}` },
  { name: 'Real estate', cls: 'alternatives', risk: 'high', n: 6, bm: 'CRISIL Composite Bond Index', bmr: [0.9, 5.4, 12, 12.2, 12.4], spread: 1.6, vol: 6, cost: [1.5, 2], size: [200, 2500], label: (h, i) => `${h} ${['Real Estate Yield Fund', 'Housing Credit Fund', 'Commercial Realty Fund'][i % 3]}` },
  { name: 'Pre-IPO & late stage', cls: 'alternatives', risk: 'very-high', n: 5, bm: 'Nifty Midcap 150 TRI', bmr: [1.6, 8, 17, 19, 20], spread: 4, vol: 22, cost: [1.75, 2.25], size: [200, 2000], label: (h) => `${h} Pre-IPO Opportunities Fund` },
]
const AIF3_CATS: CatSpec[] = [
  { name: 'Long-short', cls: 'alternatives', risk: 'high', n: 8, bm: 'Nifty 50 Hybrid Composite 50:50', bmr: [0.7, 3.8, 7.4, 6.9, 5.9], spread: 2, vol: 7, cost: [1.5, 2], size: [200, 3500], label: (h) => `${h} Absolute Return Fund` },
  { name: 'Long only', cls: 'alternatives', risk: 'very-high', n: 8, bm: 'Nifty 500 TRI', bmr: [1.4, 5.6, 9.4, 16.1, 17.6], spread: 3.2, vol: 16, cost: [1.25, 2], size: [300, 6000], label: (h, i) => `${h} ${['India Equity Long Only Fund', 'Emerging Equity Fund', 'Concentrated Equity Fund'][i % 3]}` },
  { name: 'Arbitrage & special situations', cls: 'alternatives', risk: 'moderately-high', n: 6, bm: 'Nifty 50 Arbitrage Index', bmr: [0.6, 3.8, 7.4, 6.9, 5.9], spread: 1.6, vol: 4, cost: [1, 2], size: [200, 2500], label: (h, i) => `${h} ${['Arbitrage Plus Fund', 'Special Situations Fund', 'Event Driven Fund'][i % 3]}` },
]

function aifs(): Draft[] {
  const shelf2 = PRODUCTS.filter((p) => p.type === 'private')
  const shelf3 = PRODUCTS.filter((p) => p.type === 'cat3')
  const firm = (h: string) => `${h} ${HOUSES.indexOf(h) % 2 ? 'Alternatives' : 'Capital'}`
  return [
    ...AIF2_CATS.flatMap((spec) => fundsFor('aif', { ...spec, from: 2016 }, { houseSuffix: firm, shelf: shelf2.filter((p) => shelfCat(p) === spec.name), aif: 'II', priceRange: [100, 180] })),
    ...AIF3_CATS.flatMap((spec) => fundsFor('aif', { ...spec, from: 2014 }, { houseSuffix: firm, shelf: shelf3.filter((p) => shelfCat(p) === spec.name), aif: 'III', priceRange: [10, 32] })),
  ]
}

/* ---------- Stocks ---------- */

const PREFIXES = [
  'Sarovar', 'Navrang', 'Trivikram', 'Anvaya', 'Prakhar', 'Ushakiran', 'Rajhans', 'Suvarna', 'Vasundhara', 'Akshar',
  'Pratham', 'Shubh', 'Kesari', 'Neelkanth', 'Shrestha', 'Uttam', 'Vardhan', 'Yashas', 'Mangal', 'Ekta',
  'Lokmanya', 'Dhruva', 'Abhay', 'Arunodaya', 'Bhumi', 'Chandrika', 'Devgiri', 'Girnar', 'Hiranya', 'Indrayani',
  'Jyotirmay', 'Mahanadi', 'Nalanda', 'Omkara', 'Pavan', 'Sahyog', 'Trishul', 'Vikram', 'Yamuna', 'Avani',
  'Charaka', 'Prithvi', 'Aditya Ganga', 'Samarth', 'Nakshatra', 'Kaustubh', 'Vaibhav', 'Tejomaya', 'Srijan', 'Amrit',
]

interface SectorSpec {
  name: string
  large: number
  mid: number
  suffixes: string[]
  pe: number
  roe: number
  de: number
  growth: number
  div: number
  beta: number
  cls?: ResearchAssetClass
}

const SECTORS: SectorSpec[] = [
  { name: 'Banks', large: 12, mid: 5, suffixes: ['Bank'], pe: 14, roe: 15, de: 0, growth: 14, div: 1, beta: 1.05 },
  { name: 'Financial services', large: 11, mid: 5, suffixes: ['Finance', 'Capital', 'Life Insurance', 'Housing Finance', 'General Insurance', 'Securities', 'Asset Management'], pe: 24, roe: 17, de: 0, growth: 18, div: 0.8, beta: 1.1 },
  { name: 'IT', large: 9, mid: 5, suffixes: ['Infotech', 'Technologies', 'Systems', 'Digital', 'Software'], pe: 26, roe: 26, de: 0.05, growth: 10, div: 2.2, beta: 0.85 },
  { name: 'FMCG', large: 8, mid: 3, suffixes: ['Consumer', 'Foods', 'Beverages', 'Home Care', 'Agro'], pe: 48, roe: 30, de: 0.1, growth: 9, div: 1.6, beta: 0.65 },
  { name: 'Auto', large: 8, mid: 4, suffixes: ['Motors', 'Auto', 'Tyres', 'Auto Components', 'Tractors'], pe: 25, roe: 18, de: 0.3, growth: 13, div: 1.2, beta: 1.05 },
  { name: 'Pharma & healthcare', large: 8, mid: 5, suffixes: ['Pharma', 'Lifesciences', 'Hospitals', 'Healthcare', 'Diagnostics'], pe: 32, roe: 17, de: 0.2, growth: 12, div: 0.7, beta: 0.75 },
  { name: 'Energy', large: 9, mid: 3, suffixes: ['Petroleum', 'Power', 'Gas', 'Energy', 'Renewables', 'Oil'], pe: 12, roe: 14, de: 0.8, growth: 8, div: 3, beta: 0.95 },
  { name: 'Capital goods', large: 7, mid: 6, suffixes: ['Engineering', 'Industries', 'Electricals', 'Defence Systems', 'Heavy Industries'], pe: 42, roe: 16, de: 0.25, growth: 17, div: 0.6, beta: 1.2 },
  { name: 'Consumer', large: 7, mid: 5, suffixes: ['Retail', 'Lifestyle', 'Jewellers', 'Appliances', 'Hotels', 'Paints'], pe: 58, roe: 20, de: 0.3, growth: 16, div: 0.5, beta: 1 },
  { name: 'Metals', large: 6, mid: 3, suffixes: ['Steel', 'Metals', 'Alloys', 'Aluminium', 'Mining'], pe: 11, roe: 13, de: 0.7, growth: 7, div: 2.5, beta: 1.35 },
  { name: 'Telecom', large: 3, mid: 2, suffixes: ['Telecom', 'Networks', 'Towers'], pe: 36, roe: 12, de: 1.4, growth: 11, div: 0.4, beta: 0.9 },
  { name: 'Cement & materials', large: 5, mid: 3, suffixes: ['Cement', 'Building Materials', 'Cements'], pe: 34, roe: 12, de: 0.35, growth: 9, div: 0.6, beta: 1 },
  { name: 'Chemicals', large: 4, mid: 4, suffixes: ['Chemicals', 'Specialty Chemicals', 'Fertilisers'], pe: 38, roe: 15, de: 0.3, growth: 10, div: 0.8, beta: 1.1 },
  { name: 'Real estate', large: 3, mid: 4, suffixes: ['Realty', 'Estates', 'Developers'], pe: 38, roe: 11, de: 0.5, growth: 15, div: 0.4, beta: 1.4 },
]

const NIFTY50: R5 = [1.1, 4.5, 8.2, 13.1, 14.6]
const MIDCAP: R5 = [1.9, 7.4, 11.8, 22.4, 24.6]

interface StockSpec {
  type: AssetType
  sector: SectorSpec
  band: MarketCapBand
  bm: R5
  bmName: string
  name: string
  ticker: string
  sizeRange: [number, number]
  priceRange: [number, number]
}

const STOCK_METRICS: Record<string, StockMetrics> = {}

function stockDraft(s: StockSpec): Draft {
  const id = `${s.type}-${slug(s.name)}`
  const r = seeded(id)
  const z = gauss(r)
  const sec = s.sector
  const spread = s.band === 'Large cap' ? 7 : 10
  const beta = sec.beta * between(r, 0.85, 1.15)
  const y1 = round(s.bm[2] * beta + z * spread * 1.3 + gauss(r) * 3)
  const y3 = round(s.bm[3] * beta + z * spread * 0.8 + gauss(r) * 2.5)
  const listed = s.band === 'Large cap' ? Math.round(between(r, 1988, 2016)) : Math.round(between(r, 1995, 2022))
  const y5 = listed > YEAR - 5 ? null : round(s.bm[4] * beta + z * spread * 0.7 + gauss(r) * 2)
  const m6 = round(s.bm[1] * beta + z * spread * 0.5 + gauss(r) * 3)
  const m1 = round(s.bm[0] * beta + z * 1.5 + gauss(r) * 2.2)
  const vol = round((s.band === 'Large cap' ? 22 : 30) * beta * between(r, 0.85, 1.2))
  const roe = round(clamp(sec.roe + gauss(r) * 5 + z * 1.5, 3, 55))
  const de = round(clamp(sec.de + gauss(r) * sec.de * 0.5 + (sec.de ? 0.05 : 0), 0, 3), 2)
  const revenueGrowth = round(clamp(sec.growth + gauss(r) * 5 + z * 1.5, -8, 45))
  const profitGrowth = round(clamp(revenueGrowth * between(r, 0.8, 1.5) + gauss(r) * 4, -20, 60))
  const sectorPe = sec.pe * (s.type === 'global' ? 1.1 : 1)
  const pe = round(clamp(sectorPe * Math.exp(gauss(r) * 0.25 + z * 0.06), 5, 140))
  const metrics: StockMetrics = {
    pe,
    pb: round((pe * roe) / 100, 1),
    roe,
    debtEquity: de,
    revenueGrowth,
    profitGrowth,
    dividendYield: round(clamp(sec.div * Math.exp(gauss(r) * 0.4), 0, 7), 2),
    sectorPe: round(sectorPe),
  }
  STOCK_METRICS[id] = metrics
  const quality = roe - de * 6
  const growth = revenueGrowth * 0.4 + profitGrowth * 0.6
  const valuation = -pe / sectorPe
  const momentum = (m6 - s.bm[1]) * 0.5 + (y1 - s.bm[2]) * 0.5
  return {
    id,
    name: s.name,
    assetType: s.type,
    assetClass: s.type === 'global' ? 'international' : 'equity',
    category: sec.name,
    house: s.name,
    sizeCr: Math.round(logBetween(r, ...s.sizeRange)),
    returns: { m1, m6, y1, y3, y5 },
    benchmarkReturns: { y1: s.bm[2], y3: s.bm[3], y5: s.bm[4] },
    benchmark: s.bmName,
    risk: s.band === 'Large cap' ? 'high' : 'very-high',
    launchYear: listed,
    price: round(logBetween(r, ...s.priceRange), 2),
    ticker: s.ticker,
    marketCap: s.band,
    volatilityPct: vol,
    maxDrawdownPct: -round(vol * between(r, 1, 1.7), 0),
    kind: 'stock',
    tilt: 0,
    raw: [quality, growth, valuation, momentum],
    notes: [
      `ROE ${roe}%, debt/equity ${de.toFixed(2)}x`,
      `Revenue ${pctS(revenueGrowth)} and profit ${pctS(profitGrowth)} a year over 3Y`,
      `P/E ${pe} against a sector median of ${round(sectorPe)}`,
      `6M ${pctS(m6)}, 1Y ${pctS(y1)} against the index's ${pctS(s.bm[2])}`,
    ],
  }
}

function tickerOf(name: string, used: Set<string>) {
  const parts = name.toUpperCase().replace(/[^A-Z ]/g, '').split(' ')
  let t = parts[0].slice(0, 6) + parts.slice(1).map((w) => w[0] ?? '').join('').slice(0, 2)
  let k = 2
  while (used.has(t)) t = t.slice(0, 7) + k++
  used.add(t)
  return t
}

function stocks(): Draft[] {
  const used = new Set<string>()
  const pairs = new Set<string>()
  const out: Draft[] = []
  const rnd = seeded('stocks:names')
  let pi = 0
  for (const sec of SECTORS) {
    const total = sec.large + sec.mid
    for (let i = 0; i < total; i++) {
      const band: MarketCapBand = i < sec.large ? 'Large cap' : 'Mid cap'
      let name = ''
      for (let tries = 0; tries < 60; tries++) {
        const prefix = PREFIXES[(pi + Math.floor(rnd() * 7)) % PREFIXES.length]
        pi += 3
        const suffix = sec.suffixes[i % sec.suffixes.length]
        const candidate = sec.name === 'Banks' && band === 'Mid cap' && i % 2 ? `${prefix} Small Finance Bank` : `${prefix} ${suffix}`
        if (!pairs.has(candidate) && !pairs.has(prefix + ':' + sec.name)) {
          name = candidate
          pairs.add(candidate)
          pairs.add(prefix + ':' + sec.name)
          break
        }
      }
      if (!name) continue
      out.push(
        stockDraft(
          {
            type: 'stocks',
            sector: sec,
            band,
            bm: band === 'Large cap' ? NIFTY50 : MIDCAP,
            bmName: band === 'Large cap' ? 'Nifty 50 TRI' : 'Nifty Midcap 150 TRI',
            name,
            ticker: tickerOf(name, used),
            sizeRange: band === 'Large cap' ? [60000, 1400000] : [15000, 60000],
            priceRange: [60, 9000],
          },
        ),
      )
    }
  }
  return out
}

/* ---------- US stocks and ETFs ---------- */

const US_STOCKS: [string, string][] = [
  ['Technology', 'Redwood Semiconductor'], ['Technology', 'Cobalt Cloud Systems'], ['Technology', 'Harborline Software'], ['Technology', 'Bluepeak Networks'],
  ['Technology', 'Quarry Data Corp'], ['Technology', 'Lumen Arc Devices'], ['Technology', 'Northwind Search'], ['Technology', 'Vantage Social'],
  ['Technology', 'Brightforge AI'], ['Technology', 'Stonebridge Payments'],
  ['Healthcare', 'Summit Biologics'], ['Healthcare', 'Larkspur Therapeutics'], ['Healthcare', 'Clearwater Medical'], ['Healthcare', 'Ridgeline Health'],
  ['Healthcare', 'Evergreen Diagnostics'], ['Healthcare', 'Maple Genomics'],
  ['Financials', 'Granite Trust Bancorp'], ['Financials', 'Hudson Card Networks'], ['Financials', 'Atlas Insurance Group'], ['Financials', 'Liberty Point Capital'],
  ['Financials', 'Westgate Exchange'], ['Financials', 'Copperfield Asset Management'],
  ['Consumer', 'Orchard Retail'], ['Consumer', 'Fairway Footwear'], ['Consumer', 'Saltmarsh Beverages'], ['Consumer', 'Prairie Home Stores'],
  ['Consumer', 'Kite Streaming'], ['Consumer', 'Willow Cosmetics'], ['Consumer', 'Ember Electric Vehicles'],
  ['Industrials & energy', 'Ironclad Aerospace'], ['Industrials & energy', 'Pioneer Rail Freight'], ['Industrials & energy', 'Crestline Energy'],
  ['Industrials & energy', 'Bayside Utilities'], ['Industrials & energy', 'Tallgrass Machinery'], ['Industrials & energy', 'Sunfield Solar'],
]
const US_ETFS: [string, string][] = [
  ['Broad-market ETFs', 'Harborview S&P 500 ETF'], ['Broad-market ETFs', 'Keystone Total US Market ETF'], ['Broad-market ETFs', 'Lighthouse Nasdaq 100 ETF'],
  ['Broad-market ETFs', 'Cedar Point S&P 500 ETF'], ['Broad-market ETFs', 'Keystone Dow Industrials ETF'], ['Broad-market ETFs', 'Harborview Russell 2000 ETF'],
  ['Broad-market ETFs', 'Lighthouse Developed Markets ETF'], ['Broad-market ETFs', 'Cedar Point Dividend Growers ETF'],
  ['Sector & thematic ETFs', 'Harborview Semiconductor ETF'], ['Sector & thematic ETFs', 'Keystone Healthcare ETF'], ['Sector & thematic ETFs', 'Lighthouse Clean Energy ETF'],
  ['Sector & thematic ETFs', 'Cedar Point Cybersecurity ETF'], ['Sector & thematic ETFs', 'Harborview Financials ETF'], ['Sector & thematic ETFs', 'Keystone Robotics & AI ETF'],
  ['Sector & thematic ETFs', 'Lighthouse Treasury Bond ETF'],
]
const SP500: R5 = [1.6, 8.1, 19, 14.6, 15]

function usStocks(): Draft[] {
  const used = new Set<string>()
  const sectors: Record<string, SectorSpec> = {
    Technology: { name: 'Technology', large: 0, mid: 0, suffixes: [], pe: 32, roe: 28, de: 0.3, growth: 14, div: 0.6, beta: 1.25 },
    Healthcare: { name: 'Healthcare', large: 0, mid: 0, suffixes: [], pe: 24, roe: 20, de: 0.5, growth: 8, div: 1.4, beta: 0.8 },
    Financials: { name: 'Financials', large: 0, mid: 0, suffixes: [], pe: 16, roe: 14, de: 0, growth: 7, div: 2.2, beta: 1.05 },
    Consumer: { name: 'Consumer', large: 0, mid: 0, suffixes: [], pe: 27, roe: 22, de: 0.6, growth: 9, div: 1.2, beta: 1 },
    'Industrials & energy': { name: 'Industrials & energy', large: 0, mid: 0, suffixes: [], pe: 19, roe: 16, de: 0.7, growth: 6, div: 2.4, beta: 1 },
  }
  const st = US_STOCKS.map(([sec, name]) =>
    stockDraft({
        type: 'global',
        sector: sectors[sec],
        band: 'Large cap',
        bm: SP500,
        bmName: 'S&P 500 TR (in ₹)',
        name,
        ticker: tickerOf(name, used).slice(0, 4),
        sizeRange: [800000, 30000000],
        priceRange: [40, 900],
      }),
  )
  const etfs = US_ETFS.map(([cat, name]): Draft => {
    const id = `global-${slug(name)}`
    const r = seeded(id)
    const broad = cat === 'Broad-market ETFs'
    const costPct = round(between(r, broad ? 0.03 : 0.08, broad ? 0.2 : 0.6), 2)
    const z = gauss(r)
    const spread = broad ? 2.5 : 7
    const launchYear = Math.round(between(r, 1998, 2021))
    const y1 = round(SP500[2] + z * spread + gauss(r))
    const sizeCr = Math.round(logBetween(r, broad ? 40000 : 3000, broad ? 4500000 : 120000))
    const te = broad ? round(between(r, 0.02, 0.2), 2) : round(between(r, 0.1, 0.6), 2)
    return {
      id,
      name,
      assetType: 'global',
      assetClass: 'international',
      category: cat,
      house: name.split(' ').slice(0, name.startsWith('Cedar Point') ? 2 : 1).join(' ') + ' Funds',
      sizeCr,
      returns: { m1: round(SP500[0] + z * 0.8 + gauss(r) * 0.6), m6: round(SP500[1] + z * spread * 0.4), y1, y3: round(SP500[3] + z * spread * 0.7), y5: launchYear > YEAR - 5 ? null : round(SP500[4] + z * spread * 0.6) },
      benchmarkReturns: { y1: SP500[2], y3: SP500[3], y5: SP500[4] },
      benchmark: 'S&P 500 TR (in ₹)',
      costPct,
      risk: broad ? 'high' : 'very-high',
      launchYear,
      price: round(between(r, 40, 620), 2),
      ticker: tickerOf(name.replace(/ ETF$/, ''), used).slice(0, 4),
      volatilityPct: round(broad ? between(r, 15, 19) : between(r, 18, 30)),
      maxDrawdownPct: -round(between(r, 18, 34), 0),
      kind: 'tracker',
      tilt: 0,
      raw: [-te, -costPct, Math.log(sizeCr) + r(), (YEAR - launchYear) * 0.1 + Math.log(sizeCr) * 0.5],
      notes: [`Tracking difference ${te}% a year`, `${costPct.toFixed(2)}% a year`, sizeCr > 200000 ? 'Among the most traded US ETFs' : 'Lighter volumes; use limit orders', `${crS(sizeCr)}, since ${launchYear}`],
    }
  })
  return [...st, ...etfs]
}

/* ---------- Bonds ---------- */

const BOND_METRICS: Record<string, BondMetrics> = {}

const STATES = ['Maharashtra', 'Tamil Nadu', 'Karnataka', 'Gujarat', 'Uttar Pradesh', 'West Bengal', 'Rajasthan', 'Telangana', 'Kerala', 'Andhra Pradesh', 'Madhya Pradesh', 'Haryana']
const PSUS = ['Gramin Infra Finance', 'Bharat Urja Finance', 'Desh Housing Finance Bank', 'Setu Infrastructure Corp', 'Rajpath Highways Authority', 'Tatrekha Ports Finance', 'Krishi Refinance Bank', 'Rail Infra Funding Corp', 'Jal Shakti Finance', 'Udyog Development Bank', 'Navratna Power Grid Finance', 'Bharat Export Credit Bank', 'Shakti Gas Pipelines', 'Kisan Warehousing Corp']
const AAA_CORP = ['Navrang Finance', 'Suvarna Housing Finance', 'Prakhar Capital', 'Kesari Bank', 'Shubh Finance', 'Vardhan Motors Finance', 'Anvaya Infotech', 'Mangal Power', 'Ekta Life Insurance', 'Uttam Steel', 'Trivikram Petroleum', 'Rajhans Telecom']
const AA_CORP = ['Sarovar Housing Finance', 'Lokmanya Microfinance', 'Devgiri Realty', 'Girnar Gold Loans', 'Hiranya Vehicle Finance', 'Indrayani Small Finance Bank', 'Pavan Infra Projects', 'Samarth MSME Finance', 'Nakshatra Hotels', 'Kaustubh Engineering']

interface BondCat {
  name: string
  issuers: string[]
  n: number
  rating: (r: () => number) => string
  spread: number
  risk: Risk
  size: [number, number]
  label: (issuer: string, coupon: number, year: number) => string
}

const BOND_CATS: BondCat[] = [
  { name: 'G-secs', issuers: ['Government of India'], n: 14, rating: () => 'Sovereign', spread: 0, risk: 'low', size: [20000, 160000], label: (_, c, y) => `${c.toFixed(2)}% GOI ${y}` },
  { name: 'SDLs', issuers: STATES, n: 12, rating: () => 'Sovereign', spread: 0.35, risk: 'low', size: [1000, 4000], label: (s, c, y) => `${s} SDL ${c.toFixed(2)}% ${y}` },
  { name: 'PSU bonds', issuers: PSUS, n: 14, rating: () => 'AAA', spread: 0.55, risk: 'moderate', size: [800, 8000], label: (s, c, y) => `${s} ${c.toFixed(2)}% ${y}` },
  { name: 'Corporate AAA', issuers: AAA_CORP, n: 12, rating: () => 'AAA', spread: 0.8, risk: 'moderate', size: [300, 4000], label: (s, c, y) => `${s} ${c.toFixed(2)}% NCD ${y}` },
  { name: 'Corporate AA', issuers: AA_CORP, n: 10, rating: (r) => (r() < 0.5 ? 'AA+' : r() < 0.6 ? 'AA' : 'AA−'), spread: 1.9, risk: 'moderately-high', size: [100, 1200], label: (s, c, y) => `${s} ${c.toFixed(2)}% NCD ${y}` },
]
const RATING_SCORE: Record<string, number> = { Sovereign: 10, AAA: 8, 'AA+': 6, AA: 5, 'AA−': 4 }
const GSEC_BM: R5 = [0.7, 4.2, 8.4, 7.4, 6.6]

function bonds(): Draft[] {
  return BOND_CATS.flatMap((cat) =>
    Array.from({ length: cat.n }, (_, i): Draft => {
      const r = seeded(`bond:${cat.name}:${i}`)
      const issuer = cat.issuers[i % cat.issuers.length]
      const maturityYear = YEAR + 1 + Math.floor(between(r, 0, cat.name === 'G-secs' ? 28 : cat.name.startsWith('Corporate') ? 8 : 14))
      const tenor = maturityYear - YEAR
      const curve = 6.35 + Math.min(tenor, 15) * 0.055
      const rating = cat.rating(r)
      const ytm = round(curve + cat.spread + gauss(r) * 0.12 + (rating === 'AA−' ? 0.6 : rating === 'AA' ? 0.3 : 0), 2)
      const issued = maturityYear - Math.round(between(r, Math.max(3, tenor), tenor + 10))
      const coupon = round(Math.round((ytm + gauss(r) * 0.4) * 20) / 20, 2)
      const duration = round(Math.min(tenor, (1 - Math.pow(1 + ytm / 200, -tenor * 2)) / (ytm / 100) * 0.98), 2)
      const price = round(100 + (coupon - ytm) * duration * 0.95, 2)
      const name = cat.label(issuer, coupon, maturityYear)
      const id = `bonds-${slug(name)}`
      const carry = ytm
      const y1 = round(carry + gauss(r) * 0.35 * Math.sqrt(duration) + 0.15 * duration)
      const sizeCr = Math.round(logBetween(r, ...cat.size))
      BOND_METRICS[id] = { couponPct: coupon, durationYrs: duration, issueSizeCr: sizeCr, frequency: cat.name === 'G-secs' || cat.name === 'SDLs' ? 'Half-yearly' : 'Yearly' }
      const vol = round(Math.max(0.4, duration * 0.75))
      return {
        id,
        name,
        assetType: 'bonds',
        assetClass: 'debt',
        category: cat.name,
        house: issuer,
        sizeCr,
        returns: { m1: round(ytm / 12 + gauss(r) * 0.1 * Math.sqrt(duration)), m6: round(ytm / 2 + gauss(r) * 0.3 * Math.sqrt(duration)), y1, y3: issued <= YEAR - 3 ? round(ytm - 0.3 + gauss(r) * 0.3) : null, y5: issued <= YEAR - 5 ? round(ytm - 0.6 + gauss(r) * 0.3) : null },
        benchmarkReturns: { y1: GSEC_BM[2], y3: GSEC_BM[3], y5: GSEC_BM[4] },
        benchmark: 'CCIL All Sovereign Bond Index',
        risk: cat.risk,
        launchYear: issued,
        price,
        volatilityPct: vol,
        maxDrawdownPct: -round(vol * 0.9),
        ytmPct: ytm,
        creditRating: rating,
        maturityYear,
        kind: 'bond',
        tilt: 0,
        raw: [ytm, RATING_SCORE[rating] ?? 5, Math.log(sizeCr), -duration],
        notes: [`YTM ${ytm.toFixed(2)}% against ${round(curve, 2)}% on a G-sec of similar tenor`, `Rated ${rating}`, `${crS(sizeCr)} outstanding`, `Duration ${duration} years; a 1% rate rise costs about ${round(duration, 1)}%`],
      }
    }),
  )
}

/* ---------- Gold and silver ---------- */

const GOLD_BM: R5 = [1.8, 9.5, 25.6, 18.9, 14.6]
const SILVER_BM: R5 = [2.6, 12.4, 31.2, 19.6, 15.1]

function gold(): Draft[] {
  const out: Draft[] = []
  // Sovereign gold bonds: gold price plus 2.5% interest, held to maturity tax free
  const SGB = ['2016-17 Series II', '2017-18 Series IV', '2018-19 Series V', '2019-20 Series VI', '2020-21 Series I', '2020-21 Series VII', '2021-22 Series III', '2021-22 Series VIII', '2022-23 Series II', '2023-24 Series III']
  SGB.forEach((s) => {
    const id = `gold-sgb-${slug(s)}`
    const r = seeded(id)
    const issued = +s.slice(0, 4)
    const discount = round(between(r, 0.5, 6), 1)
    const traded = Math.round(logBetween(r, 5, 400))
    const y1 = round(GOLD_BM[2] + 2.5 - discount * 0.3 + gauss(r) * 0.6)
    out.push({
      id,
      name: `Sovereign Gold Bond ${s}`,
      assetType: 'gold',
      assetClass: 'gold',
      category: 'Sovereign gold bonds',
      house: 'Reserve Bank of India',
      sizeCr: Math.round(logBetween(r, 900, 6000)),
      returns: { m1: round(GOLD_BM[0] + gauss(r) * 0.4), m6: round(GOLD_BM[1] + 1.2 + gauss(r) * 0.8), y1, y3: issued <= YEAR - 3 ? round(GOLD_BM[3] + 2.5 + gauss(r) * 0.5) : null, y5: issued <= YEAR - 5 ? round(GOLD_BM[4] + 2.5 + gauss(r) * 0.5) : null },
      benchmarkReturns: { y1: GOLD_BM[2], y3: GOLD_BM[3], y5: GOLD_BM[4] },
      benchmark: 'Domestic price of gold',
      costPct: 0,
      risk: 'high',
      launchYear: issued,
      price: round(12400 * (1 - discount / 100), 0),
      maturityYear: issued + 8,
      volatilityPct: round(between(r, 12, 15)),
      maxDrawdownPct: -round(between(r, 8, 14), 0),
      kind: 'tracker',
      tilt: 0,
      raw: [-discount, 2.5, Math.log(traded), (issued - 2015) * 0.2],
      notes: [`Trades ${discount}% below the gold price`, 'No expense ratio; pays 2.5% a year interest', traded > 60 ? `About ₹${traded} Cr traded a month` : `Thin trading, about ₹${traded} Cr a month`, `Matures in ${issued + 8}; early exit from year 5`],
    })
  })
  const etf = (cat: string, metal: 'Gold' | 'Silver', bm: R5, houses: string[]) =>
    houses.forEach((h) => {
      const name = `${h} ${metal} ETF`
      const id = `gold-${slug(name)}`
      const r = seeded(id)
      const costPct = round(between(r, 0.3, 0.8), 2)
      const te = round(between(r, 0.05, 0.6), 2)
      const launchYear = metal === 'Silver' ? Math.round(between(r, 2022, 2024)) : Math.round(between(r, 2007, 2021))
      const sizeCr = Math.round(logBetween(r, metal === 'Gold' ? 300 : 100, metal === 'Gold' ? 18000 : 6000))
      out.push({
        id,
        name,
        assetType: 'gold',
        assetClass: 'gold',
        category: cat,
        house: `${h} Mutual Fund`,
        sizeCr,
        returns: { m1: round(bm[0] + gauss(r) * 0.2), m6: round(bm[1] - costPct / 2 + gauss(r) * 0.3), y1: round(bm[2] - costPct - te / 2), y3: launchYear <= YEAR - 3 ? round(bm[3] - costPct - te / 3) : null, y5: launchYear <= YEAR - 5 ? round(bm[4] - costPct - te / 3) : null },
        benchmarkReturns: { y1: bm[2], y3: bm[3], y5: bm[4] },
        benchmark: `Domestic price of ${metal.toLowerCase()}`,
        costPct,
        risk: metal === 'Gold' ? 'high' : 'very-high',
        launchYear,
        price: round(metal === 'Gold' ? between(r, 85, 140) : between(r, 120, 180), 2),
        ticker: tickerOf(`${h} ${metal === 'Gold' ? 'GOLDBEES' : 'SILVBEES'}`, new Set()).slice(0, 8),
        volatilityPct: round(metal === 'Gold' ? between(r, 12, 15) : between(r, 22, 28)),
        maxDrawdownPct: -round(metal === 'Gold' ? between(r, 8, 14) : between(r, 18, 26), 0),
        kind: 'tracker',
        tilt: 0,
        raw: [-te, -costPct, Math.log(sizeCr) + r() * 0.5, (YEAR - launchYear) * 0.1 + Math.log(sizeCr) * 0.5],
        notes: [`Tracking difference ${te}% over 1Y`, `${costPct.toFixed(2)}% a year`, sizeCr > 3000 ? 'Deep liquidity; tight spreads' : 'Thinner trading; spreads can widen', `${crS(sizeCr)}, since ${launchYear}`],
      })
    })
  etf('Gold ETFs', 'Gold', GOLD_BM, ['Kestrel', 'Northbridge', 'Banyan', 'Tejas', 'Saptarishi', 'Godavari', 'Monsoon', 'Kaveri', 'Nilgiri', 'Udaya'])
  etf('Silver ETFs', 'Silver', SILVER_BM, ['Kestrel', 'Northbridge', 'Saptarishi', 'Godavari', 'Monsoon', 'Varuna'])
  return out
}

/* ---------- Scoring ---------- */

/** 0–100 percentile of each value within its list (higher value, higher percentile) */
function percentiles(values: number[]): number[] {
  if (values.length === 1) return [60]
  const sorted = [...values].sort((a, b) => a - b)
  return values.map((v) => {
    const lo = sorted.indexOf(v)
    const hi = sorted.lastIndexOf(v)
    return ((lo + hi) / 2 / (values.length - 1)) * 100
  })
}

function ratingFor(rank: number, n: number) {
  const q = (rank - 1) / n
  return q < 0.2 ? 5 : q < 0.4 ? 4 : q < 0.6 ? 3 : q < 0.8 ? 2 : 1
}

function actionFor(rating: number, trend: number): ResearchAction {
  if (rating === 5) return trend <= -4 ? 'Accumulate' : 'Buy'
  if (rating === 4) return trend >= 4 ? 'Buy' : 'Accumulate'
  if (rating === 3) return trend <= -5 ? 'Watch' : 'Hold'
  if (rating === 2) return trend >= 5 ? 'Hold' : 'Watch'
  return 'Sell'
}

function scoreCategory(drafts: Draft[]): Security[] {
  const defs = FACTOR_DEFS[drafts[0].kind]
  const pct = [0, 1, 2, 3].map((k) => percentiles(drafts.map((d) => d.raw[k])))
  const avg = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x !== null)
    return v.length ? round(v.reduce((s, x) => s + x, 0) / v.length) : null
  }
  const categoryAvg = {
    y1: avg(drafts.map((d) => d.returns.y1)) ?? 0,
    y3: avg(drafts.map((d) => d.returns.y3)),
    y5: avg(drafts.map((d) => d.returns.y5)),
  }

  const scored = drafts.map((d, i) => {
    const factors: ResearchFactor[] = defs.map((f, k) => ({ key: f.key, label: f.label, weight: f.weight, score: Math.round(clamp(pct[k][i] * 0.9 + 8, 5, 99)), note: d.notes[k] }))
    const weighted = factors.reduce((s, f) => s + f.score * f.weight, 0)
    const jitter = (seeded(d.id + ':score')() - 0.5) * 4
    const score = Math.round(clamp(18 + weighted * 0.8 + d.tilt + jitter, 12, 98))
    // Last month's score, for movement: most move a little, a few a lot
    const r = seeded(d.id + ':prev')
    const swing = r() < 0.2 ? gauss(r) * 9 : gauss(r) * 2.5
    return { d, factors, score, prevScore: score - swing }
  })

  const byScore = [...scored].sort((a, b) => b.score - a.score || a.d.id.localeCompare(b.d.id))
  const byPrev = [...scored].sort((a, b) => b.prevScore - a.prevScore || a.d.id.localeCompare(b.d.id))
  const n = scored.length
  const keep = clamp(Math.round(n / 8), 3, 5)
  let picked = 0

  return byScore.map((s, idx) => {
    const rank = idx + 1
    const prevRank = byPrev.indexOf(s) + 1
    const rating = ratingFor(rank, n)
    const action = actionFor(rating, prevRank - rank)
    const goodCall = action === 'Buy' || action === 'Accumulate'
    const shelfPositive = s.d.productId !== undefined && s.d.tilt === RISK_TILT.positive
    const recommended = goodCall && (picked < keep || shelfPositive)
    if (recommended) picked++
    const d = s.d
    return {
      id: d.id,
      name: d.name,
      assetType: d.assetType,
      assetClass: d.assetClass,
      category: d.category,
      house: d.house,
      productId: d.productId,
      sizeCr: d.sizeCr,
      returns: d.returns,
      benchmarkReturns: d.benchmarkReturns,
      costPct: d.costPct,
      risk: d.risk,
      rank,
      prevRank,
      score: s.score,
      rating,
      action,
      recommended,
      benchmark: d.benchmark,
      marketCap: d.marketCap,
      aifCategory: d.aifCategory,
      launchYear: d.launchYear,
      price: d.price,
      ticker: d.ticker,
      volatilityPct: d.volatilityPct,
      maxDrawdownPct: d.maxDrawdownPct,
      factors: s.factors,
      categoryAvg,
      ytmPct: d.ytmPct,
      creditRating: d.creditRating,
      maturityYear: d.maturityYear,
    }
  })
}

function build(): Security[] {
  const drafts = [...mutualFunds(), ...sifs(), ...stocks(), ...pms(), ...aifs(), ...bonds(), ...gold(), ...usStocks()]
  const groups = new Map<string, Draft[]>()
  drafts.forEach((d) => {
    const key = `${d.assetType}|${d.category}`
    const g = groups.get(key)
    if (g) g.push(d)
    else groups.set(key, [d])
  })
  return [...groups.values()].flatMap(scoreCategory)
}

/** Every security research covers, ranked within its category. */
export const MARKET_UNIVERSE: Security[] = build()

/** Stock fundamentals by security id (stocks and US stocks) */
export const MARKET_STOCK_METRICS: Readonly<Record<string, StockMetrics>> = STOCK_METRICS

/** Bond terms by security id */
export const MARKET_BOND_METRICS: Readonly<Record<string, BondMetrics>> = BOND_METRICS
