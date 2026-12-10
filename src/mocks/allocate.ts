/**
 * Mock data for Billions Allocate: six master models (category policies), the
 * ranked fund universe they draw from, how each model has done, and rebalance
 * events. Fictional, and the numbers add up: model AUMs sum to the total,
 * health states sum to subscribers, and returns come from the NAV series.
 */
import { format, subDays, subMonths } from 'date-fns'
import { PRODUCTS, seeded } from '@/mocks/products'
import type { CategoryRow, HealthState, MasterModel, ModelStats, RebalanceEvent, UniverseFund } from '@/types/allocate'

export const ALLOCATE_TODAY = new Date(2026, 11, 9)
const ymd = (d: Date) => format(d, 'yyyy-MM-dd')

/* ---------- Fund universe ---------- */

const shelf = (id: string) => PRODUCTS.find((p) => p.id === id)!
function fromShelf(id: string, category: UniverseFund['category'], score: number, status: UniverseFund['status'], open = true): UniverseFund {
  const p = shelf(id)
  return {
    id,
    name: p.name,
    amc: p.house,
    kind: p.type === 'sif' ? 'sif' : 'mf',
    category,
    score,
    status,
    productId: id,
    returns: { y1: p.returns.y1 ?? 0, y3: p.returns.y3, y5: p.returns.y5 },
    benchmark1y: p.benchmarkReturns.y1,
    ter: p.costRegularPct ?? p.costPct,
    minLumpsum: p.minInvestment,
    minSip: p.minSip ?? 500,
    aumCr: p.aumCr,
    open,
  }
}

export const UNIVERSE: UniverseFund[] = [
  fromShelf('mf-kestrel-bluechip', 'Large cap', 94, 'preferred'),
  fromShelf('mf-banyan-largecap', 'Large cap', 91, 'approved'),
  fromShelf('mf-meru-largecap', 'Large cap', 82, 'hold-only'),
  fromShelf('mf-northbridge-flexi', 'Flexi cap', 92, 'preferred'),
  fromShelf('mf-sahyadri-flexi', 'Flexi cap', 90, 'approved'),
  fromShelf('mf-aster-flexi', 'Flexi cap', 86, 'approved'),
  fromShelf('mf-coromandel-flexi', 'Flexi cap', 78, 'hold-only'),
  fromShelf('mf-tejas-midcap', 'Mid cap', 90, 'preferred'),
  fromShelf('mf-kestrel-emerging', 'Mid cap', 87, 'approved'),
  fromShelf('mf-aster-smallcap', 'Small cap', 89, 'preferred'),
  fromShelf('mf-induspeak-smallcap', 'Small cap', 71, 'exit', false),
  fromShelf('mf-banyan-smallcap', 'Small cap', 74, 'review'),
  fromShelf('mf-meru-global', 'International equity', 90, 'preferred'),
  fromShelf('mf-kestrel-us', 'International equity', 85, 'approved', false),
  fromShelf('mf-sahyadri-corpbond', 'High-quality debt', 90, 'preferred'),
  fromShelf('mf-tejas-short', 'High-quality debt', 89, 'approved'),
  fromShelf('mf-meru-liquid', 'Liquid', 93, 'preferred'),
  fromShelf('mf-banyan-liquid', 'Liquid', 88, 'approved'),
  fromShelf('mf-banyan-gold', 'Gold FoF', 91, 'preferred'),
  fromShelf('mf-tejas-gold', 'Gold FoF', 87, 'approved'),
  fromShelf('sif-altiva-hybrid-ls', 'SIF: hybrid long-short', 86, 'preferred'),
  fromShelf('sif-kestrel-equity-ls', 'SIF: equity long-short', 88, 'preferred'),
  fromShelf('sif-northbridge-ex100', 'SIF: equity long-short', 84, 'approved'),
]

/* ---------- Master models ---------- */

const row = (category: CategoryRow['category'], target: number, slots: [number, number][], tactical: [number, number], hardMax: number): CategoryRow => ({
  category,
  target,
  slots: slots.map(([rank, weight]) => ({ rank, weight })),
  tacticalMin: tactical[0],
  tacticalMax: tactical[1],
  hardMax,
})

const base = { owner: 'Vikram Shenoy (Portfolio manager)', createdAt: '2026-06-02' }

export const MASTER_MODELS: MasterModel[] = [
  {
    ...base,
    id: 'am-1',
    code: 'MF-PRESERVE',
    name: 'Capital Preservation',
    riskLevel: 1,
    riskLabel: 'Capital preservation',
    horizonMin: 0,
    objective: 'Keep money safe and available; beat a savings account.',
    benchmark: 'CRISIL Liquid Debt A-I 40% + CRISIL Short Duration 60%',
    status: 'published',
    categories: [row('Liquid', 40, [[1, 20], [2, 20]], [30, 60], 80), row('High-quality debt', 60, [[1, 35], [2, 25]], [40, 70], 80)],
    overlays: [],
    reviewOn: '2027-05-31',
    versions: [
      { version: 'v1.0', at: '2026-06-20', by: 'IC', note: 'Approved at launch' },
      { version: 'v1.3', at: '2026-10-04', by: 'Engine', note: 'Research v11: Meru Liquid moved to #1' },
    ],
  },
  {
    ...base,
    id: 'am-2',
    code: 'MF-CONSERV',
    name: 'Conservative',
    riskLevel: 2,
    riskLabel: 'Conservative',
    horizonMin: 1,
    objective: 'Steady income with a little equity for growth.',
    benchmark: 'CRISIL Hybrid 85+15 Conservative',
    status: 'published',
    categories: [
      row('Large cap', 15, [[1, 15]], [10, 20], 25),
      row('Flexi cap', 5, [[1, 5]], [0, 10], 12),
      row('High-quality debt', 55, [[1, 30], [2, 25]], [45, 65], 75),
      row('Liquid', 20, [[1, 20]], [10, 30], 40),
      row('Gold FoF', 5, [[1, 5]], [0, 10], 12),
    ],
    overlays: [
      // Waiting for the Investment Committee
      { id: 'ov-4', thesis: 'Rates look to have peaked after the RBI’s December pause; lock in today’s yields by moving 5 pp from liquid into high-quality debt for 6 months.', deltas: { Liquid: -5, 'High-quality debt': 5 }, startsOn: '2026-12-15', expiresOn: '2027-06-15', status: 'proposed' },
    ],
    reviewOn: '2027-05-31',
    versions: [
      { version: 'v1.0', at: '2026-06-20', by: 'IC', note: 'Approved at launch' },
      { version: 'v1.4', at: '2026-11-12', by: 'Engine', note: 'Research v12: no change to selected funds' },
    ],
  },
  {
    ...base,
    id: 'am-3',
    code: 'MF-MODCON',
    name: 'Moderately Conservative',
    riskLevel: 3,
    riskLabel: 'Moderately conservative',
    horizonMin: 3,
    objective: 'Mostly debt, with a real equity sleeve for 3–5 year goals.',
    benchmark: 'CRISIL Hybrid 65+35 + domestic gold 10%',
    status: 'published',
    categories: [
      row('Large cap', 20, [[1, 20]], [15, 25], 30),
      row('Flexi cap', 15, [[1, 15]], [10, 20], 25),
      row('High-quality debt', 45, [[1, 25], [2, 20]], [35, 55], 60),
      row('Liquid', 10, [[1, 10]], [5, 15], 25),
      row('Gold FoF', 10, [[1, 10]], [5, 15], 20),
    ],
    overlays: [],
    reviewOn: '2027-05-31',
    versions: [{ version: 'v1.0', at: '2026-06-20', by: 'IC', note: 'Approved at launch' }],
  },
  {
    ...base,
    id: 'am-4',
    code: 'MF-BALANCED',
    name: 'Balanced',
    riskLevel: 4,
    riskLabel: 'Balanced',
    horizonMin: 5,
    objective: 'Growth with a cushion: equity and debt in balance, gold as a hedge.',
    benchmark: 'CRISIL Hybrid 50+50 + domestic gold 10%',
    status: 'published',
    categories: [
      row('Large cap', 25, [[1, 15], [2, 10]], [20, 30], 35),
      row('Flexi cap', 15, [[1, 15]], [10, 20], 25),
      row('Mid cap', 10, [[1, 10]], [5, 15], 18),
      row('International equity', 5, [[1, 5]], [0, 10], 12),
      row('High-quality debt', 30, [[1, 30]], [20, 40], 45),
      row('Liquid', 5, [[1, 5]], [0, 10], 15),
      row('Gold FoF', 10, [[1, 10]], [5, 15], 20),
    ],
    overlays: [
      { id: 'ov-2', thesis: 'Small and mid-cap valuations corrected; tilt fresh money towards mid caps.', deltas: { 'Large cap': -2, 'Mid cap': 2 }, approvedBy: 'IC, 14 Nov 2026', startsOn: '2026-11-15', expiresOn: '2027-05-15', status: 'active' },
    ],
    reviewOn: '2027-05-31',
    versions: [
      { version: 'v1.0', at: '2026-06-20', by: 'IC', note: 'Approved at launch' },
      { version: 'v2.0', at: '2026-11-15', by: 'IC', note: 'Tactical v2: mid cap +2 pp from large cap' },
    ],
  },
  {
    ...base,
    id: 'am-5',
    code: 'MF-GROWTH',
    name: 'Growth',
    riskLevel: 5,
    riskLabel: 'Growth',
    horizonMin: 7,
    objective: 'Long-term growth for goals 7+ years away.',
    benchmark: 'Approved blended TRI: Nifty 500 75% + CRISIL Composite Bond 15% + gold 10%',
    status: 'published',
    categories: [
      row('Large cap', 30, [[1, 20], [2, 10]], [20, 40], 45),
      row('Flexi cap', 20, [[1, 20]], [15, 25], 30),
      row('Mid cap', 15, [[1, 15]], [10, 20], 25),
      row('Small cap', 5, [[1, 5]], [0, 10], 12),
      row('International equity', 5, [[1, 5]], [0, 10], 12),
      row('High-quality debt', 15, [[1, 15]], [10, 25], 35),
      row('Gold FoF', 10, [[1, 10]], [5, 15], 20),
    ],
    sifSleeve: { pct: 10, category: 'SIF: equity long-short', fundedFrom: ['Large cap', 'Flexi cap'] },
    overlays: [
      { id: 'ov-1', thesis: 'Small-cap valuations corrected after the autumn sell-off; add small caps, funded from large caps.', deltas: { 'Large cap': -5, 'Small cap': 5 }, approvedBy: 'IC, 14 Nov 2026', startsOn: '2026-11-15', expiresOn: '2027-05-15', status: 'active' },
    ],
    reviewOn: '2027-05-31',
    versions: [
      { version: 'v1.0', at: '2026-06-20', by: 'IC', note: 'Approved at launch' },
      { version: 'v1.8', at: '2026-10-21', by: 'Engine', note: 'Research v12: Indus Peak Small Cap to Exit; Aster Small Cap now #1' },
      { version: 'v2.0', at: '2026-11-15', by: 'IC', note: 'Tactical v2: small cap +5 pp, large cap −5 pp' },
    ],
  },
  {
    ...base,
    id: 'am-6',
    code: 'MF-AGGRESSIVE',
    name: 'Aggressive Growth',
    riskLevel: 6,
    riskLabel: 'Aggressive growth',
    horizonMin: 10,
    objective: 'Maximum long-term growth for investors who can sit through deep falls.',
    benchmark: 'Nifty 500 TRI 90% + gold 5% + CRISIL Liquid 5%',
    status: 'published',
    categories: [
      row('Large cap', 25, [[1, 15], [2, 10]], [15, 35], 40),
      row('Flexi cap', 25, [[1, 25]], [20, 30], 35),
      row('Mid cap', 20, [[1, 20]], [15, 25], 30),
      row('Small cap', 12, [[1, 12]], [5, 18], 20),
      row('International equity', 8, [[1, 8]], [5, 12], 15),
      row('Liquid', 5, [[1, 5]], [0, 10], 15),
      row('Gold FoF', 5, [[1, 5]], [0, 10], 12),
    ],
    sifSleeve: { pct: 15, category: 'SIF: equity long-short', fundedFrom: ['Large cap', 'Flexi cap', 'Mid cap'] },
    overlays: [
      { id: 'ov-3', thesis: 'Small-cap tilt, as in Growth.', deltas: { 'Large cap': -5, 'Small cap': 5 }, approvedBy: 'IC, 14 Nov 2026', startsOn: '2026-11-15', expiresOn: '2027-05-15', status: 'active' },
    ],
    reviewOn: '2027-05-31',
    versions: [
      { version: 'v1.0', at: '2026-06-20', by: 'IC', note: 'Approved at launch' },
      { version: 'v2.0', at: '2026-11-15', by: 'IC', note: 'Tactical v2: small cap +5 pp' },
    ],
  },
]

/* ---------- How each model has done ---------- */

/** Expected yearly return and volatility by risk level */
export const PROFILE: Record<number, { ret: number; vol: number; bmGap: number }> = {
  1: { ret: 7.2, vol: 0.9, bmGap: 0.2 },
  2: { ret: 8.6, vol: 3.2, bmGap: 0.4 },
  3: { ret: 10.1, vol: 5.6, bmGap: 0.6 },
  4: { ret: 11.8, vol: 8.4, bmGap: 0.9 },
  5: { ret: 13.6, vol: 11.8, bmGap: 1.3 },
  6: { ret: 15.1, vol: 14.6, bmGap: 1.1 },
}
const SIZE: Record<number, { subs: number; ticket: number }> = {
  1: { subs: 820, ticket: 1850000 },
  2: { subs: 1460, ticket: 2200000 },
  3: { subs: 1980, ticket: 2650000 },
  4: { subs: 2940, ticket: 3100000 },
  5: { subs: 2210, ticket: 4250000 },
  6: { subs: 590, ticket: 5600000 },
}

/** Equity market's monthly moves, shared by every model so they move together */
const MARKET = (() => {
  const rnd = seeded('allocate-market')
  return Array.from({ length: 36 }, (_, i) => {
    // An autumn 2026 sell-off, a 2025 dip, otherwise ordinary months
    const shock = i === 31 ? -0.1 : i === 32 ? -0.05 : i === 18 ? -0.07 : 0
    return (rnd() - 0.45) * 0.06 + shock
  })
})()

function statsFor(m: MasterModel): ModelStats {
  const rnd = seeded('allocate-' + m.id)
  const p = PROFILE[m.riskLevel]
  const equity = m.categories.filter((c) => !['High-quality debt', 'Liquid', 'Gold FoF'].includes(c.category)).reduce((s, c) => s + c.target, 0) / 100
  let model = 100
  let bm = 100
  const nav: ModelStats['nav'] = []
  for (let i = 0; i < 36; i++) {
    const month = format(subMonths(ALLOCATE_TODAY, 35 - i), 'yyyy-MM')
    const drift = p.ret / 1200
    const mkt = MARKET[i] * equity
    const own = (rnd() - 0.5) * 0.004
    model *= 1 + drift + mkt + own
    bm *= 1 + drift - p.bmGap / 1200 + mkt * 1.02
    nav.push({ month, model: +model.toFixed(2), benchmark: +bm.toFixed(2) })
  }
  const s = SIZE[m.riskLevel]
  const subscribers = s.subs
  const aum = Math.round((subscribers * s.ticket) / 100000) * 100000
  // AUM grew over the year from new investors and markets
  const aumHistory = Array.from({ length: 12 }, (_, i) => {
    const t = (i + 1) / 12
    const growth = 0.42 + 0.58 * Math.pow(t, 1.15)
    const navNow = nav[nav.length - 12 + i].model / nav[nav.length - 1].model
    return { month: format(subMonths(ALLOCATE_TODAY, 11 - i), 'yyyy-MM'), aum: Math.round((aum * growth * navNow) / 100000) * 100000 }
  })
  aumHistory[11].aum = aum
  // Health: most are on track; growth models drift more after the sell-off
  const spread = m.riskLevel >= 5 ? 1.6 : m.riskLevel >= 3 ? 1.1 : 0.7
  const share: Record<HealthState, number> = { 'on-track': 0, deviation: 0.17 * spread, p3: 0.08 * spread, p2: 0.05 * spread, p1: 0.012 * spread, p0: 0.004 * (m.riskLevel >= 5 ? 1 : 0), stale: 0.02 }
  const health = {} as Record<HealthState, number>
  let used = 0
  for (const k of ['deviation', 'p3', 'p2', 'p1', 'p0', 'stale'] as HealthState[]) {
    health[k] = Math.round(subscribers * share[k])
    used += health[k]
  }
  health['on-track'] = subscribers - used
  const monthly = nav.slice(-12).map((x, i, a) => (i ? x.model / a[i - 1].model - 1 : 0)).slice(1)
  const mean = monthly.reduce((a, b) => a + b, 0) / monthly.length
  const sd = Math.sqrt(monthly.reduce((a, b) => a + (b - mean) ** 2, 0) / monthly.length)
  let peak = 0
  let dd = 0
  for (const x of nav) {
    peak = Math.max(peak, x.model)
    dd = Math.min(dd, x.model / peak - 1)
  }
  return {
    modelId: m.id,
    subscribers,
    aum,
    sipBook: Math.round((subscribers * (0.55 + rnd() * 0.2) * (12000 + m.riskLevel * 4000)) / 1000) * 1000,
    netInflow1m: Math.round(aum * (0.012 + rnd() * 0.02) / 100000) * 100000,
    aumHistory,
    nav,
    volatility: +(sd * Math.sqrt(12) * 100).toFixed(1),
    maxDrawdown: +(dd * 100).toFixed(1),
    health,
  }
}

export const MODEL_STATS: ModelStats[] = MASTER_MODELS.map(statsFor)

/** Investors outside the soft band, by model and category: share of the model's investors, % */
export function driftByCategory(m: MasterModel): { category: CategoryRow['category']; over: number; under: number }[] {
  const rnd = seeded('drift-' + m.id)
  return m.categories.map((c) => {
    const eq = !['High-quality debt', 'Liquid'].includes(c.category)
    const scale = m.riskLevel >= 5 ? 1.5 : 1
    const over = eq && c.category !== 'Small cap' ? +(rnd() * 6 * scale).toFixed(1) : +(rnd() * 2).toFixed(1)
    const under = c.category === 'Small cap' || !eq ? +(rnd() * 9 * scale).toFixed(1) : +(rnd() * 2.5).toFixed(1)
    return { category: c.category, over, under }
  })
}

/* ---------- Rebalance events ---------- */

const d = (n: number) => ymd(subDays(ALLOCATE_TODAY, n))

export const REBALANCE_EVENTS: RebalanceEvent[] = [
  {
    id: 'ev-2611',
    ref: 'RB-26-11',
    type: 'fund-replacement',
    title: 'Replace Indus Peak Small Cap with Aster Small Cap',
    reason: 'Persistent deterioration: score 71, below the 75 retain line for two research cycles; manager change in August.',
    modelIds: ['am-5', 'am-6'],
    fromFundId: 'mf-induspeak-smallcap',
    toFundId: 'mf-aster-smallcap',
    implementation: 'staged-sale',
    priority: 'P2',
    reviewBy: d(-16),
    status: 'published',
    source: 'manager',
    createdBy: 'Vikram Shenoy',
    createdAt: d(30),
    publishedAt: d(23),
    icNote: 'Approved. Stage sales over two months where exit load or short-term gains apply.',
    preview: { affected: 1184, actionable: 1041, aum: 412000000, turnover: 388000000, estTax: 9100000, estExitLoad: 1200000, blocked: 37 },
    funnel: { proposed: 1041, accepted: 664, declined: 58, pending: 241, executing: 46, completed: 618 },
  },
  {
    id: 'ev-2610',
    ref: 'RB-26-10',
    type: 'tactical',
    title: 'Small-cap tilt: +5 pp from large cap',
    reason: 'IC tactical view after the valuation correction; fresh money and SIPs first, expires 15 May 2027.',
    modelIds: ['am-4', 'am-5', 'am-6'],
    deltas: { 'Large cap': -5, 'Small cap': 5 },
    implementation: 'contribution-first',
    priority: 'P3',
    reviewBy: d(-60),
    expiresOn: '2027-05-15',
    status: 'published',
    source: 'manager',
    createdBy: 'Vikram Shenoy',
    createdAt: d(28),
    publishedAt: d(24),
    icNote: 'Approved for Balanced (+2 pp), Growth and Aggressive (+5 pp); goals 7+ years only.',
    preview: { affected: 5740, actionable: 2310, aum: 2016000000, turnover: 0, estTax: 0, estExitLoad: 0, blocked: 64 },
    funnel: { proposed: 2310, accepted: 1652, declined: 121, pending: 512, executing: 25, completed: 1627 },
  },
  {
    id: 'ev-2609',
    ref: 'RB-26-09',
    type: 'drift',
    title: 'Weekly drift sweep: equity overweight after the rally',
    reason: 'Two weekly observations outside the soft band; contributions can’t fix it within 90 days.',
    modelIds: ['am-3', 'am-4', 'am-5'],
    implementation: 'staged-sale',
    priority: 'P2',
    reviewBy: d(20),
    status: 'closed',
    source: 'system',
    createdBy: 'Engine',
    createdAt: d(64),
    publishedAt: d(63),
    closedAt: d(18),
    preview: { affected: 702, actionable: 486, aum: 196000000, turnover: 22400000, estTax: 1400000, estExitLoad: 90000, blocked: 12 },
    funnel: { proposed: 486, accepted: 402, declined: 51, pending: 0, executing: 0, completed: 402 },
  },
  {
    id: 'ev-2608',
    ref: 'RB-26-08',
    type: 'hold-only',
    title: 'Coromandel Flexi Cap to hold only: redirect SIPs',
    reason: 'Research moved it to hold only (score 78); keep units, send new SIPs to Northbridge Flexi Cap.',
    modelIds: ['am-2', 'am-3', 'am-4'],
    fromFundId: 'mf-coromandel-flexi',
    toFundId: 'mf-northbridge-flexi',
    implementation: 'contribution-first',
    priority: 'P3',
    reviewBy: d(-80),
    status: 'closed',
    source: 'system',
    createdBy: 'Engine',
    createdAt: d(96),
    publishedAt: d(95),
    closedAt: d(35),
    preview: { affected: 318, actionable: 318, aum: 61000000, turnover: 0, estTax: 0, estExitLoad: 0, blocked: 4 },
    funnel: { proposed: 318, accepted: 271, declined: 33, pending: 0, executing: 0, completed: 271 },
  },
  {
    id: 'ev-2612',
    ref: 'RB-26-12',
    type: 'fund-replacement',
    title: 'Replace Banyan Small Cap (under review) in Aggressive Growth',
    reason: 'Score fell to 74; research review due 20 Dec. Draft prepared in case the IC approves replacement.',
    modelIds: ['am-6'],
    fromFundId: 'mf-banyan-smallcap',
    toFundId: 'mf-aster-smallcap',
    implementation: 'staged-sale',
    priority: 'P2',
    reviewBy: d(-30),
    status: 'draft',
    source: 'manager',
    createdBy: 'Vikram Shenoy',
    createdAt: d(2),
    preview: { affected: 214, actionable: 188, aum: 71000000, turnover: 66000000, estTax: 2100000, estExitLoad: 310000, blocked: 9 },
  },
  // Waiting for the Investment Committee
  {
    id: 'ev-2613',
    ref: 'RB-26-13',
    type: 'strategic',
    title: 'Strategic review: gold 10% → 12% in Balanced and Growth',
    reason: 'Annual strategic review: central-bank buying and a softer rupee outlook make a slightly larger gold hedge worth it; funded from high-quality debt. Fresh money and SIPs first, no sales.',
    modelIds: ['am-4', 'am-5'],
    deltas: { 'Gold FoF': 2, 'High-quality debt': -2 },
    implementation: 'contribution-first',
    priority: 'P2',
    reviewBy: d(-12),
    status: 'ic-review',
    source: 'manager',
    createdBy: 'Vikram Shenoy',
    createdAt: d(4),
    preview: { affected: 4378, actionable: 1970, aum: 314600000, turnover: 0, estTax: 0, estExitLoad: 0, blocked: 131 },
  },
  {
    id: 'ev-2614',
    ref: 'RB-26-14',
    type: 'drift',
    title: 'Weekly drift sweep: debt underweight in Conservative portfolios',
    reason: 'Two weekly observations below the soft band on high-quality debt after the equity rally; SIPs alone can’t close the gap within 90 days.',
    modelIds: ['am-2', 'am-3'],
    implementation: 'staged-sale',
    priority: 'P1',
    reviewBy: d(-5),
    status: 'ic-review',
    source: 'system',
    createdBy: 'Engine',
    createdAt: d(1),
    preview: { affected: 535, actionable: 455, aum: 135200000, turnover: 81100000, estTax: 2030000, estExitLoad: 160000, blocked: 16 },
  },
]

/** Rebalance proposals investors accepted, by month: adoption over time */
export const ADOPTION_HISTORY = Array.from({ length: 6 }, (_, i) => {
  const rnd = seeded('adopt-' + i)
  const proposed = Math.round(380 + rnd() * 900 + (i >= 4 ? 1600 : 0))
  const accepted = Math.round(proposed * (0.62 + rnd() * 0.14))
  const declined = Math.round(proposed * (0.05 + rnd() * 0.04))
  return { month: format(subMonths(ALLOCATE_TODAY, 5 - i), 'yyyy-MM'), proposed, accepted, declined, pending: proposed - accepted - declined }
})

/** Why investors need action, by primary reason */
export const ACTION_REASONS: { reason: string; count: number }[] = [
  { reason: 'Allocation drift', count: 620 },
  { reason: 'Fund deterioration', count: 380 },
  { reason: 'Tactical update', count: 250 },
  { reason: 'Risk profile change', count: 180 },
  { reason: 'Goal change', count: 120 },
  { reason: 'External holding change', count: 50 },
]
