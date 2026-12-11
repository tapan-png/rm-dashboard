/**
 * Billions' house view (December 2026) and the general market view shown on
 * Research › House View. Every view, IC comment and number is fictional and
 * illustrative: this demo is public on GitHub Pages.
 */
import { MARKET } from '@/mocks/research'
import { seeded } from '@/mocks/products'
import type { AssetType, ResearchAssetClass, Stance } from '@/types/research'

export type Conviction = 'high' | 'medium' | 'low'

export const HOUSE_VIEW_ASOF = '2026-12-01'
export const MARKET_VIEW_ASOF = 'Illustrative, as of 9 Dec 2026'

/** Members of the Investment Committee who sign off the house view */
export const IC_MEMBERS = {
  farah: { name: 'Farah Siddiqui', role: 'CIO, IC chair' },
  vikram: { name: 'Vikram Shenoy', role: 'Portfolio manager' },
  sandeep: { name: 'Sandeep Kulkarni', role: 'Head of fixed income' },
  ananya: { name: 'Ananya Bose', role: 'Head of equity research' },
  kavitha: { name: 'Kavitha Menon', role: 'Fund research' },
  arjun: { name: 'Arjun Mehta', role: 'Head of alternatives' },
} as const

export type IcMemberId = keyof typeof IC_MEMBERS

export interface IcComment {
  by: IcMemberId
  /** yyyy-MM-dd */
  date: string
  text: string
}

/** A security category in the research universe that a sub-view covers */
export interface UniverseRef {
  assetType: AssetType
  category: string
}

export interface SubView {
  id: string
  name: string
  stance: Stance
  /** Stance last month, when it changed */
  prevStance?: Stance
  /** One line: the research view */
  view: string
  ic: IcComment
  risks: string[]
  /** Resource ids (src/mocks/resources.ts) to read before talking to clients */
  reading: string[]
  /** Universe categories this view applies to, for picks and stance chips */
  covers: UniverseRef[]
}

export interface ClassView {
  id: ResearchAssetClass
  stance: Stance
  prevStance: Stance
  conviction: Conviction
  prevConviction: Conviction
  /** Where it sits in a moderate portfolio */
  range: string
  /** Three or four lines for the RM to use with clients */
  thesis: string[]
  subs: SubView[]
}

const mf = (...categories: string[]): UniverseRef[] => categories.map((category) => ({ assetType: 'mf', category }))
const of = (assetType: AssetType, ...categories: string[]): UniverseRef[] => categories.map((category) => ({ assetType, category }))

export const CLASS_VIEWS: ClassView[] = [
  {
    id: 'equity',
    stance: 'neutral',
    prevStance: 'neutral',
    conviction: 'medium',
    prevConviction: 'medium',
    range: '50–60% of a moderate portfolio',
    thesis: [
      'Earnings are growing about 13% a year, but valuations already price most of that in.',
      'Large caps look fair against their 10-year average; mid and small caps still trade at a premium.',
      'Rate cuts and returning foreign buyers support the market, so stay invested and keep SIPs running.',
      'Add fresh money to large and flexi cap; build small and mid caps slowly, through SIPs.',
    ],
    subs: [
      {
        id: 'eq-large',
        name: 'Large cap',
        stance: 'overweight',
        view: 'Closest to fair value of the three size buckets, with the best earnings visibility.',
        ic: { by: 'ananya', date: '2026-12-01', text: 'Large caps stay the core. Use index funds where active managers have not beaten the benchmark.' },
        risks: ['A sharp fall in US markets drags the largest stocks first', 'Crowded positioning in private banks'],
        reading: ['rs-1201-hv', 'rs-1209-mkt'],
        covers: [...mf('Large cap', 'Index funds', 'Focused'), ...of('pms', 'Large cap'), ...of('stocks', 'Banks', 'Oil & gas')],
      },
      {
        id: 'eq-mid',
        name: 'Mid cap',
        stance: 'neutral',
        prevStance: 'underweight',
        view: 'The correction since September took valuations back near their long-run premium; add through SIPs.',
        ic: { by: 'vikram', date: '2026-11-14', text: 'Upgraded with the tactical tilt. SIPs over 12 months, not lump sums, for 7+ year goals.' },
        risks: ['Earnings downgrades in capital goods and defence', 'Weak liquidity in a sell-off'],
        reading: ['rs-1208-tejas', 'rp-1118-midsmall'],
        covers: [...mf('Mid cap', 'Large & mid cap'), ...of('pms', 'Mid & small cap')],
      },
      {
        id: 'eq-small',
        name: 'Small cap',
        stance: 'neutral',
        prevStance: 'underweight',
        view: 'Down 14% from the peak; quality small caps are buyable again, but only for long goals.',
        ic: { by: 'farah', date: '2026-11-14', text: 'Upgraded to Neutral. Aggressive models get +5 pp from large cap, through fresh money first.' },
        risks: ['Another 10–15% fall is possible if earnings disappoint', 'Fund size caps on the best small-cap funds'],
        reading: ['rp-1118-midsmall', 'ar-1202-smallcap'],
        covers: mf('Small cap'),
      },
      {
        id: 'eq-flexi',
        name: 'Flexi cap',
        stance: 'overweight',
        view: 'Lets the manager move between sizes as valuations shift; our default core equity fund.',
        ic: { by: 'kavitha', date: '2026-12-01', text: 'Prefer managers with a record of cutting mid caps when they ran ahead, as in 2024.' },
        risks: ['Style drift: some flexi caps behave like mid-cap funds'],
        reading: ['rs-1201-hv'],
        covers: [...mf('Flexi cap', 'ELSS'), ...of('pms', 'Multi cap', 'Flexi cap')],
      },
      {
        id: 'eq-value',
        name: 'Value / contra',
        stance: 'neutral',
        view: 'Cheaper sectors like energy and PSU banks have already re-rated; returns depend on picking well.',
        ic: { by: 'ananya', date: '2026-11-03', text: 'Keep as a diversifier next to a growth-style fund, no more than 15% of equity.' },
        risks: ['Value can lag growth for long stretches'],
        reading: ['ar-1125-style'],
        covers: [...mf('Value/Contra'), ...of('pms', 'Value')],
      },
      {
        id: 'eq-banks',
        name: 'Banks & financials',
        stance: 'overweight',
        view: 'Margins have bottomed; prefer the two largest private banks to mid-sized lenders.',
        ic: { by: 'ananya', date: '2026-12-04', text: 'Deposits are the constraint, not loans. Stick to banks with a strong current-account base.' },
        risks: ['Unsecured loan stress in mid-sized lenders', 'Deposit rates staying high'],
        reading: ['rs-1204-banks'],
        covers: [...of('stocks', 'Banks', 'Financials', 'NBFCs', 'Insurance')],
      },
      {
        id: 'eq-it',
        name: 'IT services',
        stance: 'underweight',
        view: 'US clients are still cutting discretionary spend; growth guidance has been cut twice this year.',
        ic: { by: 'ananya', date: '2026-10-20', text: 'Wait for deal wins to turn into revenue. The weaker rupee alone is not enough.' },
        risks: ['A sharp US rebound would catch us underweight'],
        reading: ['ar-1015-it'],
        covers: of('stocks', 'IT', 'Technology'),
      },
      {
        id: 'eq-consumption',
        name: 'Consumption',
        stance: 'neutral',
        view: 'Rural demand is recovering after a good monsoon; urban demand is soft and valuations are full.',
        ic: { by: 'kavitha', date: '2026-11-03', text: 'Hold existing thematic funds; do not add new consumption funds.' },
        risks: ['Food inflation eating into rural incomes'],
        reading: ['ar-1110-consumption'],
        covers: [...mf('Sectoral/thematic'), ...of('stocks', 'FMCG', 'Consumer', 'Autos')],
      },
      {
        id: 'eq-health',
        name: 'Healthcare',
        stance: 'overweight',
        view: 'US generics pricing has stabilised and new launches support two more years of upgrades.',
        ic: { by: 'ananya', date: '2026-11-20', text: 'Get it through diversified funds with a healthcare tilt, not sector funds.' },
        risks: ['US FDA plant inspections', 'Rupee strength cuts export earnings'],
        reading: ['rs-1120-pharma'],
        covers: of('stocks', 'Pharma', 'Healthcare'),
      },
    ],
  },
  {
    id: 'debt',
    stance: 'overweight',
    prevStance: 'neutral',
    conviction: 'high',
    prevConviction: 'medium',
    range: '30–40% of a moderate portfolio',
    thesis: [
      'Inflation is under the RBI’s 4% target and the next rate cut is close.',
      'Longer bonds gain most when rates fall, so we have added duration.',
      'Keep to high-quality corporate and government bonds; credit risk is not paying enough.',
    ],
    subs: [
      {
        id: 'dt-liquid',
        name: 'Liquid & money market',
        stance: 'neutral',
        view: 'For parking money under a year; yields will drift down with the repo rate.',
        ic: { by: 'sandeep', date: '2026-12-01', text: 'Fine for emergency money. Move anything parked for over a year to short duration.' },
        risks: ['Returns fall as soon as the RBI cuts'],
        reading: ['tr-1105-debt-tax'],
        covers: [...mf('Liquid', 'Money market', 'Arbitrage')],
      },
      {
        id: 'dt-short',
        name: 'Short duration',
        stance: 'neutral',
        view: 'A steady 1–3 year option with little rate risk; lags long bonds if cuts come quickly.',
        ic: { by: 'sandeep', date: '2026-11-03', text: 'Good for goals two to three years away.' },
        risks: ['Some funds reach for yield with AA paper'],
        reading: ['rp-1201-debt'],
        covers: mf('Short duration'),
      },
      {
        id: 'dt-corp',
        name: 'Corporate bond',
        stance: 'overweight',
        view: 'AAA PSU and bank bonds yield about 0.7 points over government bonds, a fair spread.',
        ic: { by: 'sandeep', date: '2026-12-01', text: 'Our default debt fund. Check the fund holds at least 80% AAA.' },
        risks: ['Spreads widen if banks raise money aggressively'],
        reading: ['rp-1201-debt', 'rs-1201-hv'],
        covers: [...mf('Corporate bond'), ...of('bonds', 'PSU', 'Corporate', 'PSU bonds', 'Corporate bonds')],
      },
      {
        id: 'dt-gilt',
        name: 'Gilt & long duration',
        stance: 'overweight',
        prevStance: 'neutral',
        view: 'The 10-year yield could fall another 0.3–0.4 points in 2027; that is a 4–5% price gain for long bonds.',
        ic: { by: 'farah', date: '2026-12-01', text: 'Upgraded. Up to a third of debt in gilt or dynamic bond funds, for clients who can sit through swings.' },
        risks: ['Government borrowing surprise in the February budget', 'Oil spike pushing inflation up'],
        reading: ['rp-1201-debt', 'rs-1209-mkt'],
        covers: [...mf('Gilt', 'Dynamic bond'), ...of('bonds', 'G-sec', 'SDL', 'G-secs', 'SDLs')],
      },
      {
        id: 'dt-credit',
        name: 'Credit risk',
        stance: 'underweight',
        prevStance: 'neutral',
        view: 'AA spreads are near their lowest in five years; the extra yield does not pay for the risk.',
        ic: { by: 'sandeep', date: '2026-12-01', text: 'Downgraded. No new money; exit on maturity or when exit loads end.' },
        risks: ['A single default can cost a year of extra yield'],
        reading: ['rp-1201-debt'],
        covers: of('bonds', 'Credit', 'High yield'),
      },
    ],
  },
  {
    id: 'hybrid',
    stance: 'neutral',
    prevStance: 'neutral',
    conviction: 'high',
    prevConviction: 'high',
    range: 'For first-time and cautious investors',
    thesis: [
      'Hybrid funds do the rebalancing for clients who will not do it themselves.',
      'Balanced advantage and multi-asset funds fell about half as much as equity in the September correction.',
      'Taxed as equity when equity stays above 65%, which suits most balanced advantage funds.',
    ],
    subs: [
      {
        id: 'hy-baf',
        name: 'Balanced advantage',
        stance: 'overweight',
        view: 'Cuts equity when markets are expensive and adds when cheap; the easiest first fund for a new investor.',
        ic: { by: 'kavitha', date: '2026-11-03', text: 'Prefer funds with a valuation-based model over ones that follow momentum.' },
        risks: ['Lags pure equity funds in strong rallies'],
        reading: ['ar-1125-hybrid'],
        covers: mf('Balanced advantage'),
      },
      {
        id: 'hy-multi',
        name: 'Multi-asset',
        stance: 'overweight',
        view: 'Equity, debt and gold in one fund; the gold sleeve has carried returns this year.',
        ic: { by: 'vikram', date: '2026-11-03', text: 'Good for clients who want gold but will not buy it separately.' },
        risks: ['Gold falling back from its record'],
        reading: ['ar-1125-hybrid', 'rs-1124-gold'],
        covers: mf('Multi-asset'),
      },
      {
        id: 'hy-aggressive',
        name: 'Aggressive hybrid',
        stance: 'neutral',
        view: 'Behaves close to a large-cap fund with a small cushion; fine to hold, little reason to add.',
        ic: { by: 'kavitha', date: '2026-10-06', text: 'Hold. For new money, a flexi cap plus a debt fund does the same job more cheaply.' },
        risks: ['65–80% equity means it still falls with the market'],
        reading: ['ar-1125-hybrid'],
        covers: mf('Aggressive hybrid'),
      },
      {
        id: 'hy-arb',
        name: 'Arbitrage',
        stance: 'neutral',
        view: 'Liquid-fund returns with equity taxation; useful for 3–12 month money in high tax brackets.',
        ic: { by: 'sandeep', date: '2026-10-06', text: 'Returns shrink in calm markets. Compare with liquid funds after tax, not before.' },
        risks: ['Arbitrage spreads narrow when volatility is low'],
        reading: ['tr-1105-debt-tax'],
        covers: mf('Arbitrage'),
      },
    ],
  },
  {
    id: 'gold',
    stance: 'neutral',
    prevStance: 'neutral',
    conviction: 'medium',
    prevConviction: 'medium',
    range: '8–10% of every portfolio',
    thesis: [
      'Gold is at a record in rupees after a 21% rise this year.',
      'Central bank buying and a weaker rupee support it, but the easy gains are behind us.',
      'Hold it as a hedge at 8–10%; rebalance back to that range rather than add after the run.',
    ],
    subs: [
      {
        id: 'gd-gold',
        name: 'Gold',
        stance: 'neutral',
        view: 'Hold, don’t chase. Gold ETFs and FoFs are cheaper than jewellery and easier than physical.',
        ic: { by: 'farah', date: '2026-10-20', text: 'Conviction cut to Medium after the run. Rebalance clients above 12% back to 10%.' },
        risks: ['A stronger rupee or faster US growth could take 10% off'],
        reading: ['rs-1124-gold'],
        covers: [...mf('Gold FoF'), ...of('gold', 'Gold ETF', 'Gold ETFs', 'Sovereign gold bonds', 'SGB', 'Digital gold')],
      },
      {
        id: 'gd-silver',
        name: 'Silver',
        stance: 'underweight',
        view: 'Swings twice as much as gold and depends on industrial demand; not a hedge.',
        ic: { by: 'vikram', date: '2026-10-20', text: 'Only for clients who ask for it, and under 3%.' },
        risks: ['30%+ falls have happened within a year'],
        reading: ['rs-1124-gold'],
        covers: of('gold', 'Silver', 'Silver ETF', 'Silver ETFs'),
      },
    ],
  },
  {
    id: 'alternatives',
    stance: 'overweight',
    prevStance: 'overweight',
    conviction: 'medium',
    prevConviction: 'medium',
    range: '10–20% for HNI and accredited clients',
    thesis: [
      'Long-short SIFs and Category III funds soften falls without giving up most of the upside.',
      'Senior secured private credit pays 12–14% with low losses, for money that can be locked for 4–5 years.',
      'Fees are high; stick to managers with a record through at least one full cycle.',
    ],
    subs: [
      {
        id: 'alt-sif',
        name: 'Long-short SIFs',
        stance: 'overweight',
        view: 'The short book cut falls by about a third in September; ₹10 L minimum makes them reachable for HNIs.',
        ic: { by: 'arjun', date: '2026-12-01', text: 'First choice over Cat III long-short for clients under ₹1 Cr in alternatives.' },
        risks: ['Under two years of history for most SIFs', 'Short books cost money in strong rallies'],
        reading: ['rs-1211-webinar', 'tr-1112-sif'],
        covers: of('sif', 'Equity long-short', 'Hybrid long-short', 'Ex-top 100 long-short', 'Active asset allocator', 'Long-short'),
      },
      {
        id: 'alt-pms',
        name: 'PMS',
        stance: 'neutral',
        view: 'Worth the fee only for concentrated strategies that have beaten the benchmark after costs.',
        ic: { by: 'kavitha', date: '2026-11-03', text: 'Pick managers, not themes. Most large-cap PMS lag an index fund after fees.' },
        risks: ['Concentration: 20–25 stocks', 'Profit share eats into good years'],
        reading: ['ar-1128-pms'],
        covers: of('pms', 'Large cap', 'Multi cap', 'Mid & small cap', 'Value', 'Thematic', 'Flexi cap'),
      },
      {
        id: 'alt-credit',
        name: 'Private credit',
        stance: 'overweight',
        view: 'Senior secured, cash-paying loans to mid-sized companies; the best risk-adjusted yield we see.',
        ic: { by: 'arjun', date: '2026-11-27', text: 'Cap any one fund at 5% of the client’s wealth and check real-estate exposure.' },
        risks: ['Illiquid for 4–5 years', 'Real-estate-linked borrowers'],
        reading: ['rs-1127-credit'],
        covers: of('aif', 'Private credit', 'Venture debt'),
      },
      {
        id: 'alt-cat3',
        name: 'Cat III long-short',
        stance: 'neutral',
        view: 'Similar job to SIFs with a ₹1 Cr minimum and fund-level tax; for clients already above ₹5 Cr.',
        ic: { by: 'arjun', date: '2026-11-03', text: 'Compare post-tax returns with SIFs before recommending.' },
        risks: ['Fund-level tax at the highest slab'],
        reading: ['tr-1112-sif'],
        covers: of('aif', 'Long-short', 'Cat III long-short', 'Absolute return', 'Long only'),
      },
      {
        id: 'alt-re',
        name: 'Real estate & pre-IPO',
        stance: 'underweight',
        view: 'Commercial real-estate yields are thin and pre-IPO prices have run ahead of listings.',
        ic: { by: 'arjun', date: '2026-10-06', text: 'No new commitments until listing gains normalise.' },
        risks: ['Long lock-ins', 'Valuation marks lag reality'],
        reading: ['rs-1127-credit'],
        covers: of('aif', 'Real estate', 'Pre-IPO', 'Private equity', 'Special situations'),
      },
    ],
  },
  {
    id: 'international',
    stance: 'neutral',
    prevStance: 'overweight',
    conviction: 'low',
    prevConviction: 'medium',
    range: '5–10% of equity, within LRS limits',
    thesis: [
      'US stocks have had three strong years and now trade at 23 times earnings.',
      'A weaker rupee has added 3–4% a year to returns in rupees; that may not repeat.',
      'Keep existing holdings for diversification; new money only through the US strategies or global FoFs.',
    ],
    subs: [
      {
        id: 'in-us',
        name: 'US equity',
        stance: 'neutral',
        prevStance: 'overweight',
        view: 'Leadership is narrow: ten stocks are a third of the S&P 500. Diversify, don’t add.',
        ic: { by: 'farah', date: '2026-11-03', text: 'Downgraded to Neutral on valuations. Keep the LRS route open for clients who want dollar assets.' },
        risks: ['A tech sell-off', 'Rupee strengthening'],
        reading: ['ar-1104-us'],
        covers: [...mf('International FoF'), ...of('global', 'Technology', 'Healthcare', 'Financials', 'Consumer', 'Index ETFs', 'ETFs')],
      },
      {
        id: 'in-global',
        name: 'Global ex-US',
        stance: 'neutral',
        view: 'Europe and Japan are cheaper but growth is slow; useful only as part of a global fund.',
        ic: { by: 'vikram', date: '2026-11-03', text: 'Prefer one global FoF to several country funds.' },
        risks: ['Currency swings in both directions'],
        reading: ['ar-1104-us'],
        covers: [],
      },
    ],
  },
]

/** Dated changes to the house view, newest first */
export interface HouseViewChange {
  date: string
  classId: ResearchAssetClass
  text: string
  direction: 'up' | 'down' | 'same'
  by: IcMemberId
}

export const HOUSE_VIEW_HISTORY: HouseViewChange[] = [
  { date: '2026-12-01', classId: 'debt', text: 'Debt upgraded to Overweight; gilt and long duration upgraded to Overweight', direction: 'up', by: 'farah' },
  { date: '2026-12-01', classId: 'debt', text: 'Credit risk downgraded to Underweight', direction: 'down', by: 'sandeep' },
  { date: '2026-11-14', classId: 'equity', text: 'Small cap upgraded to Neutral, with a +5 pp tilt in aggressive models', direction: 'up', by: 'farah' },
  { date: '2026-11-14', classId: 'equity', text: 'Mid cap upgraded to Neutral', direction: 'up', by: 'vikram' },
  { date: '2026-11-03', classId: 'international', text: 'International cut to Neutral; US equity downgraded on valuations', direction: 'down', by: 'farah' },
  { date: '2026-10-20', classId: 'gold', text: 'Gold conviction cut from High to Medium after the record run', direction: 'down', by: 'farah' },
  { date: '2026-10-20', classId: 'equity', text: 'IT services downgraded to Underweight', direction: 'down', by: 'ananya' },
  { date: '2026-10-06', classId: 'alternatives', text: 'Private credit upgraded to Overweight for accredited investors', direction: 'up', by: 'arjun' },
  { date: '2026-10-01', classId: 'equity', text: 'Banks & financials upgraded to Overweight', direction: 'up', by: 'ananya' },
]

/* ---------- General market view ---------- */

export interface IndexQuote {
  id: string
  name: string
  group: 'broad' | 'sector'
  level: number
  /** % changes */
  d1: number
  m1: number
  y1: number
  /** P/E now and its 10-year average */
  pe?: number
  pe10y?: number
}

const fromMarket = (id: string) => MARKET.find((q) => q.id === id)
const pctOf = (id: string) => {
  const q = fromMarket(id)
  return q ? +((q.change / (q.level - q.change)) * 100).toFixed(2) : 0
}

export const INDICES: IndexQuote[] = [
  { id: 'nifty', name: 'Nifty 50', group: 'broad', level: fromMarket('nifty')?.level ?? 26842.35, d1: pctOf('nifty'), m1: 2.4, y1: 11.8, pe: 21.8, pe10y: 20.4 },
  { id: 'sensex', name: 'Sensex', group: 'broad', level: fromMarket('sensex')?.level ?? 88416.2, d1: pctOf('sensex'), m1: 2.2, y1: 10.9, pe: 22.6, pe10y: 21.9 },
  { id: 'mid150', name: 'Nifty Midcap 150', group: 'broad', level: fromMarket('mid150')?.level ?? 22318.5, d1: pctOf('mid150'), m1: -1.1, y1: 6.2, pe: 32.4, pe10y: 27.1 },
  { id: 'small250', name: 'Nifty Smallcap 250', group: 'broad', level: fromMarket('small250')?.level ?? 17624.8, d1: pctOf('small250'), m1: -3.4, y1: -2.8, pe: 28.9, pe10y: 25.6 },
  { id: 'banknifty', name: 'Nifty Bank', group: 'sector', level: 61284.4, d1: 0.82, m1: 4.1, y1: 14.6 },
  { id: 'it', name: 'Nifty IT', group: 'sector', level: 38912.6, d1: -0.44, m1: -2.7, y1: -6.3 },
  { id: 'fmcg', name: 'Nifty FMCG', group: 'sector', level: 57406.1, d1: 0.18, m1: 0.6, y1: 3.1 },
  { id: 'pharma', name: 'Nifty Pharma', group: 'sector', level: 24118.9, d1: 0.36, m1: 3.3, y1: 18.4 },
  { id: 'auto', name: 'Nifty Auto', group: 'sector', level: 26705.3, d1: 0.21, m1: 1.9, y1: 12.2 },
  { id: 'metal', name: 'Nifty Metal', group: 'sector', level: 9864.7, d1: -0.95, m1: -1.8, y1: 4.5 },
  { id: 'realty', name: 'Nifty Realty', group: 'sector', level: 1012.4, d1: -1.32, m1: -5.6, y1: -9.7 },
]

/**
 * A weekly closing series for the last year, ending at today's level and
 * passing through the 1-month and 1-year changes, so the chart matches the table.
 */
export function indexTrend(q: IndexQuote): number[] {
  const weeks = 52
  const start = q.level / (1 + q.y1 / 100)
  const monthAgo = q.level / (1 + q.m1 / 100)
  const rnd = seeded('trend-' + q.id)
  // A random walk per segment, pinned to zero at both ends (a Brownian bridge)
  const bridge = (n: number) => {
    const w = [0]
    for (let k = 1; k <= n; k++) w.push(w[k - 1] + (rnd() - 0.5) * 0.028)
    return w.map((v, k) => v - (k / n) * w[n])
  }
  const first = bridge(48)
  const last = bridge(4)
  const pts: number[] = []
  for (let wk = 0; wk <= weeks; wk++) {
    const [a, b, from, to, noise] = wk <= 48 ? [start, monthAgo, 0, 48, first[wk]] : [monthAgo, q.level, 48, 52, last[wk - 48]]
    const base = a + ((b - a) * (wk - from)) / (to - from)
    pts.push(+(base * (1 + noise)).toFixed(2))
  }
  return pts
}

export interface MacroPoint {
  /** yyyy-MM */
  month: string
  value: number
}

/** 10-year G-sec yield, month-end, ending at today's level */
export const GSEC_TREND: MacroPoint[] = [
  ['2026-01', 6.71], ['2026-02', 6.74], ['2026-03', 6.68], ['2026-04', 6.62], ['2026-05', 6.58], ['2026-06', 6.61],
  ['2026-07', 6.57], ['2026-08', 6.55], ['2026-09', 6.52], ['2026-10', 6.49], ['2026-11', 6.45], ['2026-12', fromMarket('gsec')?.level ?? 6.42],
].map(([month, value]) => ({ month: String(month), value: Number(value) }))

/** CPI inflation, % a year */
export const CPI_TREND: MacroPoint[] = [
  ['2026-01', 4.3], ['2026-02', 4.1], ['2026-03', 3.8], ['2026-04', 3.6], ['2026-05', 3.4], ['2026-06', 3.2],
  ['2026-07', 3.5], ['2026-08', 3.3], ['2026-09', 3.0], ['2026-10', 2.8], ['2026-11', 2.9],
].map(([month, value]) => ({ month: String(month), value: Number(value) }))

export const MACRO = {
  repo: { rate: 5.5, lastChange: -0.25, lastChangeOn: '2026-10-08', nextPolicy: '2026-12-12', expectation: 'A 0.25-point cut to 5.25% is largely expected' },
  cpi: { latest: 2.9, month: 'Nov 2026', target: 4 },
  vix: { level: 12.8, d1: -3.6, avg1y: 14.2 },
  usdinr: { level: fromMarket('usdinr')?.level ?? 88.94, m1: 0.6, y1: 3.4 },
  crude: { level: 68.4, unit: 'US$ a barrel, Brent', m1: -4.2, y1: -9.1 },
  gold: { level: fromMarket('gold')?.level ?? 131480, unit: '₹ per 10 g, MCX', m1: 2.1, y1: 21.4 },
  breadth: { advances: 1412, declines: 1486, unchanged: 92, above200dma: 54, newHighs: 48, newLows: 61 },
  /** ₹ Cr, net buying (+) or selling (−) */
  flows: [
    { month: 'Sep', fii: -18400, dii: 38200 },
    { month: 'Oct', fii: -9600, dii: 34100 },
    { month: 'Nov', fii: -4100, dii: 31500 },
    { month: 'Dec (to 9th)', fii: 6200, dii: 14800 },
  ],
}

export interface Happening {
  date: string
  text: string
}

export const WHATS_HAPPENING: Happening[] = [
  { date: '2026-12-09', text: 'Nifty 50 closed at a three-month high as bond yields eased ahead of Friday’s RBI policy; private banks led.' },
  { date: '2026-12-08', text: 'Small caps fell for a third straight week; the Smallcap 250 is now 14% below its September peak.' },
  { date: '2026-12-05', text: 'Foreign investors turned net buyers for December so far (₹6,200 Cr), the first monthly inflow since August.' },
  { date: '2026-12-03', text: 'GDP grew 7.1% in the September quarter, ahead of estimates, helped by rural consumption and government capex.' },
  { date: '2026-12-01', text: 'Billions’ December house view: neutral equity with a large-cap tilt; debt upgraded to Overweight on duration.' },
  { date: '2026-11-28', text: 'Brent crude slipped under US$70 as OPEC+ delayed output cuts, easing pressure on the rupee and inflation.' },
]

export const CLIENT_TALKING_POINTS: string[] = [
  'Markets are close to fair value, not cheap: keep SIPs running and invest lump sums in large and flexi cap funds over three to six months.',
  'Small and mid caps have corrected; for goals seven or more years away, this is a reasonable time to start or step up SIPs there.',
  'Rate cuts help bond funds: clients holding FDs for over three years can consider corporate bond or gilt funds instead.',
  'Gold has had a big year. Rebalance back to 8–10% rather than adding more.',
  'For HNI clients worried about a fall, long-short SIFs soften drops with a ₹10 L minimum.',
]
