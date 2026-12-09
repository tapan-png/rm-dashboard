/**
 * Fictional product shelf. Fund houses and products are made up (this demo is
 * public on GitHub Pages); holdings use real listed company names with made-up
 * weights. All returns, ratios and fundamentals are illustrative.
 */
import type { Holding, HouseView, Product, ProductType, RiskLevel } from '@/types/product'

/* ---------- Holdings pools ---------- */

const LARGE: [string, string][] = [
  ['HDFC Bank', 'Financials'],
  ['ICICI Bank', 'Financials'],
  ['Reliance Industries', 'Energy'],
  ['Infosys', 'IT'],
  ['Bharti Airtel', 'Telecom'],
  ['Larsen & Toubro', 'Industrials'],
  ['TCS', 'IT'],
  ['Axis Bank', 'Financials'],
  ['ITC', 'Consumer staples'],
  ['Kotak Mahindra Bank', 'Financials'],
  ['State Bank of India', 'Financials'],
  ['Bajaj Finance', 'Financials'],
  ['Mahindra & Mahindra', 'Auto'],
  ['Sun Pharma', 'Healthcare'],
  ['Maruti Suzuki', 'Auto'],
  ['HCL Technologies', 'IT'],
  ['UltraTech Cement', 'Materials'],
  ['Titan', 'Consumer discretionary'],
  ['Hindustan Unilever', 'Consumer staples'],
  ['NTPC', 'Utilities'],
]
const MID: [string, string][] = [
  ['Persistent Systems', 'IT'],
  ['Max Healthcare', 'Healthcare'],
  ['Dixon Technologies', 'Industrials'],
  ['Coforge', 'IT'],
  ['Indian Hotels', 'Consumer discretionary'],
  ['Federal Bank', 'Financials'],
  ['Cummins India', 'Industrials'],
  ['PB Fintech', 'Financials'],
  ['Trent', 'Consumer discretionary'],
  ['BSE', 'Financials'],
  ['Polycab India', 'Industrials'],
  ['Lupin', 'Healthcare'],
  ['Phoenix Mills', 'Real estate'],
  ['Solar Industries', 'Materials'],
  ['Torrent Power', 'Utilities'],
]
const SMALL: [string, string][] = [
  ['Kaynes Technology', 'Industrials'],
  ['Karur Vysya Bank', 'Financials'],
  ['Amber Enterprises', 'Consumer discretionary'],
  ['Brigade Enterprises', 'Real estate'],
  ['Narayana Hrudayalaya', 'Healthcare'],
  ['Radico Khaitan', 'Consumer staples'],
  ['Multi Commodity Exchange', 'Financials'],
  ['Zensar Technologies', 'IT'],
  ['Gravita India', 'Materials'],
  ['Cholamandalam Financial', 'Financials'],
  ['Aster DM Healthcare', 'Healthcare'],
  ['Techno Electric', 'Industrials'],
]
const GLOBAL: [string, string][] = [
  ['Microsoft', 'IT'],
  ['Apple', 'IT'],
  ['Nvidia', 'IT'],
  ['Amazon', 'Consumer discretionary'],
  ['Alphabet', 'Communication'],
  ['Meta Platforms', 'Communication'],
  ['ASML', 'IT'],
  ['Novo Nordisk', 'Healthcare'],
  ['JPMorgan Chase', 'Financials'],
  ['Nestlé', 'Consumer staples'],
  ['Visa', 'Financials'],
  ['LVMH', 'Consumer discretionary'],
]

const BONDS: [string, string][] = [
  ['7.18% GOI 2033', 'Sovereign'],
  ['7.10% GOI 2034', 'Sovereign'],
  ['NABARD 7.60% 2028', 'AAA PSU'],
  ['REC 7.50% 2029', 'AAA PSU'],
  ['PFC 7.40% 2030', 'AAA PSU'],
  ['SIDBI 7.55% 2027', 'AAA PSU'],
  ['HDFC Bank 7.90% 2028', 'AAA bank'],
  ['Bajaj Finance 8.10% 2027', 'AAA NBFC'],
  ['Kotak Mahindra Prime 8.0% 2028', 'AAA NBFC'],
  ['Tamil Nadu SDL 7.4% 2032', 'State government'],
]
const PRIVATE_COS: [string, string][] = [
  ['Kirana Cloud', 'B2B retail tech'],
  ['Saffron Health', 'Diagnostics'],
  ['Vayu Mobility', 'EV charging'],
  ['Ledgerly', 'SME fintech'],
  ['Tarang Foods', 'Packaged foods'],
  ['Neev Housing', 'Affordable housing'],
  ['Pragati Logistics', 'Warehousing'],
  ['Sutra Textiles', 'Exports'],
]

/** Small seeded RNG so the mock data is the same on every load. */
export function seeded(seed: string) {
  let h = 1779033703 ^ seed.length
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
}

/** Top-10 holdings drawn from the pools by style, weights falling from ~9% to ~3%. */
function holdingsFor(id: string, mix: { large: number; mid: number; small: number }, top10Pct: number): Holding[] {
  const rnd = seeded(id)
  const pick = (pool: [string, string][], n: number) =>
    [...pool].sort(() => rnd() - 0.5).slice(0, n)
  const nLarge = Math.round((mix.large / 100) * 10)
  const nMid = Math.round((mix.mid / 100) * 10)
  const nSmall = Math.max(0, 10 - nLarge - nMid)
  const names = [...pick(LARGE, nLarge), ...pick(MID, nMid), ...pick(SMALL, nSmall)]
  const raw = names.map((_, i) => 10 - i * 0.7 + rnd())
  const total = raw.reduce((s, v) => s + v, 0)
  return names
    .map(([name, sector], i) => ({ name, sector, weight: +((raw[i] / total) * top10Pct).toFixed(2) }))
    .sort((a, b) => b.weight - a.weight)
}

function fixedHoldings(pool: [string, string][], id: string, n: number, top10Pct: number): Holding[] {
  const rnd = seeded(id)
  const names = [...pool].sort(() => rnd() - 0.5).slice(0, n)
  const raw = names.map((_, i) => n - i + rnd())
  const total = raw.reduce((s, v) => s + v, 0)
  return names.map(([name, sector], i) => ({ name, sector, weight: +((raw[i] / total) * top10Pct).toFixed(2) }))
}

/* ---------- Builder ---------- */

interface Spec {
  id: string
  type: ProductType
  name: string
  house: string
  category: string
  benchmark: string
  risk: RiskLevel
  view: HouseView
  aumCr: number
  launched: string
  manager: string
  managerSince: string
  min: number
  minSip?: number
  cost: number
  costRegular?: number
  profitShare?: number
  hurdle?: number
  exitLoad: string
  lockIn?: string
  r: [number | null, number | null, number | null, number | null, number]
  b: [number, number, number]
  sd: number
  sharpe: number
  dd: number
  f: Product['fundamentals']
  holdings: Holding[]
  privateDetails?: Product['privateDetails']
}

const mk = (s: Spec): Product => ({
  id: s.id,
  type: s.type,
  name: s.name,
  house: s.house,
  category: s.category,
  benchmark: s.benchmark,
  risk: s.risk,
  houseView: s.view,
  aumCr: s.aumCr,
  launched: s.launched,
  manager: s.manager,
  managerSince: s.managerSince,
  minInvestment: s.min,
  minSip: s.minSip,
  costPct: s.cost,
  costRegularPct: s.costRegular,
  profitSharePct: s.profitShare,
  hurdlePct: s.hurdle,
  exitLoad: s.exitLoad,
  lockIn: s.lockIn,
  returns: { y1: s.r[0], y3: s.r[1], y5: s.r[2], y10: s.r[3], sinceLaunch: s.r[4] },
  benchmarkReturns: { y1: s.b[0], y3: s.b[1], y5: s.b[2] },
  stdDevPct: s.sd,
  sharpe: s.sharpe,
  maxDrawdownPct: s.dd,
  fundamentals: s.f,
  holdings: s.holdings,
  privateDetails: s.privateDetails,
})

const NIFTY100: [number, number, number] = [8.6, 13.8, 15.2]
const NIFTY500: [number, number, number] = [9.4, 16.1, 17.6]
const MIDCAP150: [number, number, number] = [11.8, 22.4, 24.6]
const SMALLCAP250: [number, number, number] = [9.1, 22.8, 27.3]
const CRISIL_BOND: [number, number, number] = [7.8, 7.1, 6.7]
const HYBRID_BM: [number, number, number] = [8.2, 11.6, 12.4]
const EQ_EXIT = '1% if redeemed within 1 year'

export const PRODUCTS: Product[] = [
  /* ---------- Mutual funds ---------- */
  mk({
    id: 'mf-kestrel-bluechip', type: 'mf', name: 'Kestrel Bluechip Fund', house: 'Kestrel Mutual Fund', category: 'Large cap',
    benchmark: 'Nifty 100 TRI', risk: 'very-high', view: 'positive', aumCr: 38420, launched: '2008-02-12',
    manager: 'Anjali Rao', managerSince: '2019-06-01', min: 1000, minSip: 500, cost: 0.62, costRegular: 1.55,
    exitLoad: EQ_EXIT, r: [9.8, 15.2, 16.1, 13.4, 12.9], b: NIFTY100, sd: 12.4, sharpe: 0.86, dd: -14.8,
    f: { pe: 22.4, pb: 3.6, roe: 16.2, avgMarketCapCr: 610000, largeCapPct: 92, midCapPct: 6, smallCapPct: 2, holdingsCount: 48, turnoverPct: 22 },
    holdings: holdingsFor('mf-kestrel-bluechip', { large: 100, mid: 0, small: 0 }, 54),
  }),
  mk({
    id: 'mf-banyan-largecap', type: 'mf', name: 'Banyan Large Cap Fund', house: 'Banyan Mutual Fund', category: 'Large cap',
    benchmark: 'Nifty 100 TRI', risk: 'very-high', view: 'positive', aumCr: 21300, launched: '2006-09-04',
    manager: 'Rohit Menon', managerSince: '2021-01-15', min: 5000, minSip: 1000, cost: 0.85, costRegular: 1.7,
    exitLoad: EQ_EXIT, r: [8.1, 13.9, 15.0, 12.6, 13.1], b: NIFTY100, sd: 12.9, sharpe: 0.74, dd: -15.6,
    f: { pe: 23.8, pb: 3.9, roe: 15.4, avgMarketCapCr: 575000, largeCapPct: 89, midCapPct: 9, smallCapPct: 2, holdingsCount: 56, turnoverPct: 31 },
    holdings: holdingsFor('mf-banyan-largecap', { large: 90, mid: 10, small: 0 }, 51),
  }),
  mk({
    id: 'mf-northbridge-flexi', type: 'mf', name: 'Northbridge Flexi Cap Fund', house: 'Northbridge Mutual Fund', category: 'Flexi cap',
    benchmark: 'Nifty 500 TRI', risk: 'very-high', view: 'positive', aumCr: 54800, launched: '2013-05-28',
    manager: 'Karan Shah', managerSince: '2013-05-28', min: 1000, minSip: 1000, cost: 0.7, costRegular: 1.62,
    exitLoad: EQ_EXIT, r: [12.6, 18.4, 19.8, 15.1, 17.9], b: NIFTY500, sd: 13.6, sharpe: 1.04, dd: -16.2,
    f: { pe: 24.9, pb: 4.1, roe: 17.0, avgMarketCapCr: 420000, largeCapPct: 64, midCapPct: 24, smallCapPct: 12, holdingsCount: 41, turnoverPct: 18 },
    holdings: holdingsFor('mf-northbridge-flexi', { large: 60, mid: 30, small: 10 }, 49),
  }),
  mk({
    id: 'mf-sahyadri-flexi', type: 'mf', name: 'Sahyadri Flexi Cap Fund', house: 'Sahyadri Mutual Fund', category: 'Flexi cap',
    benchmark: 'Nifty 500 TRI', risk: 'very-high', view: 'neutral', aumCr: 12950, launched: '2015-11-02',
    manager: 'Meera Kulkarni', managerSince: '2022-04-01', min: 500, minSip: 500, cost: 0.78, costRegular: 1.82,
    exitLoad: EQ_EXIT, r: [10.2, 16.9, 18.2, 14.0, 14.6], b: NIFTY500, sd: 14.1, sharpe: 0.92, dd: -17.9,
    f: { pe: 27.3, pb: 4.5, roe: 16.1, avgMarketCapCr: 310000, largeCapPct: 55, midCapPct: 28, smallCapPct: 17, holdingsCount: 62, turnoverPct: 41 },
    holdings: holdingsFor('mf-sahyadri-flexi', { large: 50, mid: 30, small: 20 }, 38),
  }),
  mk({
    id: 'mf-tejas-midcap', type: 'mf', name: 'Tejas Midcap Opportunities Fund', house: 'Tejas Mutual Fund', category: 'Mid cap',
    benchmark: 'Nifty Midcap 150 TRI', risk: 'very-high', view: 'neutral', aumCr: 29700, launched: '2007-06-25',
    manager: 'Vikram Iyer', managerSince: '2016-08-01', min: 1000, minSip: 500, cost: 0.74, costRegular: 1.68,
    exitLoad: EQ_EXIT, r: [15.4, 24.6, 26.1, 18.2, 19.4], b: MIDCAP150, sd: 16.2, sharpe: 1.18, dd: -21.4,
    f: { pe: 33.5, pb: 5.8, roe: 18.4, avgMarketCapCr: 68000, largeCapPct: 8, midCapPct: 70, smallCapPct: 22, holdingsCount: 74, turnoverPct: 27 },
    holdings: holdingsFor('mf-tejas-midcap', { large: 10, mid: 70, small: 20 }, 33),
  }),
  mk({
    id: 'mf-kestrel-emerging', type: 'mf', name: 'Kestrel Emerging Equities Fund', house: 'Kestrel Mutual Fund', category: 'Mid cap',
    benchmark: 'Nifty Midcap 150 TRI', risk: 'very-high', view: 'neutral', aumCr: 17600, launched: '2010-03-15',
    manager: 'Sana Qureshi', managerSince: '2020-10-01', min: 1000, minSip: 500, cost: 0.81, costRegular: 1.74,
    exitLoad: EQ_EXIT, r: [11.9, 22.1, 24.0, 17.1, 16.8], b: MIDCAP150, sd: 16.8, sharpe: 1.02, dd: -23.1,
    f: { pe: 36.1, pb: 6.2, roe: 17.2, avgMarketCapCr: 61000, largeCapPct: 6, midCapPct: 72, smallCapPct: 22, holdingsCount: 68, turnoverPct: 35 },
    holdings: holdingsFor('mf-kestrel-emerging', { large: 0, mid: 80, small: 20 }, 31),
  }),
  mk({
    id: 'mf-induspeak-smallcap', type: 'mf', name: 'Indus Peak Small Cap Fund', house: 'Indus Peak Mutual Fund', category: 'Small cap',
    benchmark: 'Nifty Smallcap 250 TRI', risk: 'very-high', view: 'negative', aumCr: 24100, launched: '2014-09-16',
    manager: 'Arvind Nair', managerSince: '2014-09-16', min: 5000, minSip: 1000, cost: 0.69, costRegular: 1.64,
    exitLoad: EQ_EXIT, r: [13.7, 26.9, 31.2, 20.4, 22.1], b: SMALLCAP250, sd: 18.9, sharpe: 1.16, dd: -26.5,
    f: { pe: 31.0, pb: 5.1, roe: 17.6, avgMarketCapCr: 18500, largeCapPct: 3, midCapPct: 22, smallCapPct: 75, holdingsCount: 92, turnoverPct: 24 },
    holdings: holdingsFor('mf-induspeak-smallcap', { large: 0, mid: 20, small: 80 }, 24),
  }),
  mk({
    id: 'mf-banyan-smallcap', type: 'mf', name: 'Banyan Small Cap Fund', house: 'Banyan Mutual Fund', category: 'Small cap',
    benchmark: 'Nifty Smallcap 250 TRI', risk: 'very-high', view: 'negative', aumCr: 8900, launched: '2018-11-26',
    manager: 'Priya Das', managerSince: '2018-11-26', min: 1000, minSip: 500, cost: 0.88, costRegular: 1.92,
    exitLoad: EQ_EXIT, r: [8.9, 23.4, 28.5, null, 23.6], b: SMALLCAP250, sd: 19.6, sharpe: 0.98, dd: -28.7,
    f: { pe: 29.4, pb: 4.4, roe: 15.8, avgMarketCapCr: 16200, largeCapPct: 0, midCapPct: 18, smallCapPct: 82, holdingsCount: 104, turnoverPct: 38 },
    holdings: holdingsFor('mf-banyan-smallcap', { large: 0, mid: 20, small: 80 }, 22),
  }),
  mk({
    id: 'mf-northbridge-elss', type: 'mf', name: 'Northbridge ELSS Tax Saver Fund', house: 'Northbridge Mutual Fund', category: 'ELSS',
    benchmark: 'Nifty 500 TRI', risk: 'very-high', view: 'positive', aumCr: 15200, launched: '2009-01-05',
    manager: 'Karan Shah', managerSince: '2017-04-01', min: 500, minSip: 500, cost: 0.74, costRegular: 1.71,
    exitLoad: 'None', lockIn: '3 years per instalment', r: [11.2, 17.8, 18.9, 14.6, 15.8], b: NIFTY500, sd: 13.9, sharpe: 0.98, dd: -17.0,
    f: { pe: 25.6, pb: 4.2, roe: 16.6, avgMarketCapCr: 380000, largeCapPct: 62, midCapPct: 25, smallCapPct: 13, holdingsCount: 52, turnoverPct: 20 },
    holdings: holdingsFor('mf-northbridge-elss', { large: 60, mid: 30, small: 10 }, 46),
  }),
  mk({
    id: 'mf-altiva-baf', type: 'mf', name: 'Altiva Balanced Advantage Fund', house: 'Altiva Mutual Fund', category: 'Balanced advantage',
    benchmark: 'CRISIL Hybrid 50+50 Moderate', risk: 'moderately-high', view: 'positive', aumCr: 41200, launched: '2012-08-20',
    manager: 'Nikhil Bhat', managerSince: '2018-02-01', min: 1000, minSip: 500, cost: 0.71, costRegular: 1.56,
    exitLoad: '1% on units above 10% redeemed within 1 year', r: [8.4, 12.1, 12.9, 10.8, 10.9], b: HYBRID_BM, sd: 7.8, sharpe: 0.84, dd: -8.9,
    f: { pe: 21.9, pb: 3.4, roe: 15.9, avgMarketCapCr: 540000, largeCapPct: 85, midCapPct: 11, smallCapPct: 4, holdingsCount: 88, turnoverPct: 210, netEquityPct: 58, ytmPct: 7.1, durationYrs: 2.6 },
    holdings: holdingsFor('mf-altiva-baf', { large: 80, mid: 20, small: 0 }, 34),
  }),
  mk({
    id: 'mf-sahyadri-corpbond', type: 'mf', name: 'Sahyadri Corporate Bond Fund', house: 'Sahyadri Mutual Fund', category: 'Corporate bond',
    benchmark: 'CRISIL Corporate Bond Index', risk: 'moderate', view: 'positive', aumCr: 22800, launched: '2011-02-14',
    manager: 'Ritu Agarwal', managerSince: '2019-09-01', min: 1000, minSip: 1000, cost: 0.33, costRegular: 0.72,
    exitLoad: 'None', r: [7.9, 7.2, 6.8, 7.6, 7.8], b: CRISIL_BOND, sd: 1.4, sharpe: 0.62, dd: -1.6,
    f: { ytmPct: 7.35, durationYrs: 3.1, holdingsCount: 118 },
    holdings: fixedHoldings(BONDS, 'mf-sahyadri-corpbond', 10, 52),
  }),
  mk({
    id: 'mf-tejas-short', type: 'mf', name: 'Tejas Short Duration Fund', house: 'Tejas Mutual Fund', category: 'Short duration',
    benchmark: 'CRISIL Short Duration Index', risk: 'moderate', view: 'neutral', aumCr: 9600, launched: '2010-06-01',
    manager: 'Ajay Pillai', managerSince: '2021-07-01', min: 1000, minSip: 1000, cost: 0.38, costRegular: 1.02,
    exitLoad: 'None', r: [7.6, 7.0, 6.5, 7.2, 7.5], b: [7.5, 6.9, 6.3], sd: 1.1, sharpe: 0.55, dd: -1.2,
    f: { ytmPct: 7.2, durationYrs: 2.2, holdingsCount: 84 },
    holdings: fixedHoldings(BONDS, 'mf-tejas-short', 10, 48),
  }),

  /* ---------- Funds the Allocate models also use ---------- */
  mk({
    id: 'mf-meru-largecap', type: 'mf', name: 'Meru Large Cap Fund', house: 'Meru Mutual Fund', category: 'Large cap',
    benchmark: 'Nifty 100 TRI', risk: 'very-high', view: 'neutral', aumCr: 18400, launched: '2007-03-19',
    manager: 'Sameer Kulkarni', managerSince: '2018-04-01', min: 1000, minSip: 500, cost: 0.92, costRegular: 1.62,
    exitLoad: EQ_EXIT, r: [8.1, 12.4, 13.0, 12.2, 13.4], b: NIFTY100, sd: 12.9, sharpe: 0.58, dd: -13.8,
    f: { pe: 23.1, pb: 3.7, roe: 15.6, avgMarketCapCr: 590000, largeCapPct: 90, midCapPct: 8, smallCapPct: 2, holdingsCount: 52, turnoverPct: 28 },
    holdings: holdingsFor('mf-meru-largecap', { large: 90, mid: 8, small: 2 }, 50),
  }),
  mk({
    id: 'mf-aster-flexi', type: 'mf', name: 'Aster Flexi Cap Fund', house: 'Aster Mutual Fund', category: 'Flexi cap',
    benchmark: 'Nifty 500 TRI', risk: 'very-high', view: 'neutral', aumCr: 22800, launched: '2012-08-20',
    manager: 'Kavita Menon', managerSince: '2020-01-06', min: 1000, minSip: 500, cost: 0.81, costRegular: 1.71,
    exitLoad: EQ_EXIT, r: [12.0, 15.8, 16.1, 14.9, 15.6], b: NIFTY500, sd: 13.6, sharpe: 0.79, dd: -15.2,
    f: { pe: 26.0, pb: 4.3, roe: 16.4, avgMarketCapCr: 360000, largeCapPct: 60, midCapPct: 26, smallCapPct: 14, holdingsCount: 58, turnoverPct: 33 },
    holdings: holdingsFor('mf-aster-flexi', { large: 60, mid: 26, small: 14 }, 46),
  }),
  mk({
    id: 'mf-coromandel-flexi', type: 'mf', name: 'Coromandel Flexi Cap Fund', house: 'Coromandel Mutual Fund', category: 'Flexi cap',
    benchmark: 'Nifty 500 TRI', risk: 'very-high', view: 'neutral', aumCr: 15600, launched: '2009-11-02',
    manager: 'Harish Iyer', managerSince: '2016-05-01', min: 1000, minSip: 500, cost: 0.88, costRegular: 1.69,
    exitLoad: EQ_EXIT, r: [7.9, 13.1, 14.2, 13.6, 14.8], b: NIFTY500, sd: 13.9, sharpe: 0.61, dd: -16.4,
    f: { pe: 24.4, pb: 3.9, roe: 15.1, avgMarketCapCr: 400000, largeCapPct: 64, midCapPct: 24, smallCapPct: 12, holdingsCount: 61, turnoverPct: 37 },
    holdings: holdingsFor('mf-coromandel-flexi', { large: 64, mid: 24, small: 12 }, 44),
  }),
  mk({
    id: 'mf-aster-smallcap', type: 'mf', name: 'Aster Small Cap Fund', house: 'Aster Mutual Fund', category: 'Small cap',
    benchmark: 'Nifty Smallcap 250 TRI', risk: 'very-high', view: 'positive', aumCr: 21300, launched: '2013-01-21',
    manager: 'Rohit Sawant', managerSince: '2019-03-01', min: 1000, minSip: 500, cost: 0.74, costRegular: 1.74,
    exitLoad: EQ_EXIT, r: [14.6, 22.8, 26.1, 21.4, 22.9], b: SMALLCAP250, sd: 17.8, sharpe: 0.98, dd: -22.1,
    f: { pe: 30.2, pb: 4.6, roe: 16.8, avgMarketCapCr: 17400, largeCapPct: 2, midCapPct: 20, smallCapPct: 78, holdingsCount: 96, turnoverPct: 22 },
    holdings: holdingsFor('mf-aster-smallcap', { large: 2, mid: 20, small: 78 }, 28),
  }),
  mk({
    id: 'mf-meru-global', type: 'mf', name: 'Meru Global Equity FoF', house: 'Meru Mutual Fund', category: 'International equity',
    benchmark: 'MSCI World Index (INR)', risk: 'very-high', view: 'positive', aumCr: 6200, launched: '2014-09-15',
    manager: 'Anand Rao', managerSince: '2021-02-01', min: 1000, minSip: 500, cost: 0.62, costRegular: 1.12,
    exitLoad: EQ_EXIT, r: [18.2, 14.1, 15.3, 13.1, 12.8], b: [19.0, 14.6, 15.0], sd: 14.8, sharpe: 0.71, dd: -18.2,
    f: { holdingsCount: 1 },
    holdings: fixedHoldings(GLOBAL, 'mf-meru-global', 10, 42),
  }),
  mk({
    id: 'mf-kestrel-us', type: 'mf', name: 'Kestrel US Opportunities FoF', house: 'Kestrel Mutual Fund', category: 'International equity',
    benchmark: 'S&P 500 TRI (INR)', risk: 'very-high', view: 'neutral', aumCr: 3900, launched: '2021-06-01',
    manager: 'Anita Desai', managerSince: '2021-06-01', min: 1000, minSip: 500, cost: 0.71, costRegular: 1.28,
    exitLoad: EQ_EXIT, r: [21.4, 12.8, null, null, 13.6], b: [22.6, 14.9, 16.1], sd: 16.2, sharpe: 0.55, dd: -21.4,
    f: { holdingsCount: 1 },
    holdings: fixedHoldings(GLOBAL, 'mf-kestrel-us', 10, 48),
  }),
  mk({
    id: 'mf-meru-liquid', type: 'mf', name: 'Meru Liquid Fund', house: 'Meru Mutual Fund', category: 'Liquid',
    benchmark: 'CRISIL Liquid Debt A-I Index', risk: 'low', view: 'neutral', aumCr: 41200, launched: '2003-07-01',
    manager: 'Ajay Pillai', managerSince: '2017-01-01', min: 500, minSip: 500, cost: 0.2, costRegular: 0.32,
    exitLoad: 'Graded, up to 0.007% within 7 days', r: [7.1, 6.6, 5.6, 6.4, 6.9], b: [7.2, 6.7, 5.7], sd: 0.3, sharpe: 0.4, dd: 0,
    f: { ytmPct: 7.05, durationYrs: 0.1, holdingsCount: 64 },
    holdings: fixedHoldings(BONDS, 'mf-meru-liquid', 10, 55),
  }),
  mk({
    id: 'mf-banyan-liquid', type: 'mf', name: 'Banyan Liquid Fund', house: 'Banyan Mutual Fund', category: 'Liquid',
    benchmark: 'CRISIL Liquid Debt A-I Index', risk: 'low', view: 'neutral', aumCr: 28700, launched: '2005-02-14',
    manager: 'Deepa Nair', managerSince: '2019-10-01', min: 500, minSip: 500, cost: 0.19, costRegular: 0.3,
    exitLoad: 'Graded, up to 0.007% within 7 days', r: [7.0, 6.5, 5.5, 6.3, 6.8], b: [7.2, 6.7, 5.7], sd: 0.3, sharpe: 0.38, dd: 0,
    f: { ytmPct: 7.0, durationYrs: 0.1, holdingsCount: 58 },
    holdings: fixedHoldings(BONDS, 'mf-banyan-liquid', 10, 52),
  }),
  mk({
    id: 'mf-banyan-gold', type: 'mf', name: 'Banyan Gold FoF', house: 'Banyan Mutual Fund', category: 'Gold FoF',
    benchmark: 'Domestic price of gold', risk: 'high', view: 'positive', aumCr: 3100, launched: '2012-03-01',
    manager: 'Deepa Nair', managerSince: '2019-10-01', min: 1000, minSip: 500, cost: 0.18, costRegular: 0.52,
    exitLoad: '1% if redeemed within 15 days', r: [24.8, 18.2, 14.1, 11.2, 9.8], b: [25.6, 18.9, 14.6], sd: 13.1, sharpe: 0.92, dd: -9.4,
    f: { holdingsCount: 1 },
    holdings: [{ name: 'Banyan Gold ETF', sector: 'Gold', weight: 99.5 }],
  }),
  mk({
    id: 'mf-tejas-gold', type: 'mf', name: 'Tejas Gold ETF FoF', house: 'Tejas Mutual Fund', category: 'Gold FoF',
    benchmark: 'Domestic price of gold', risk: 'high', view: 'neutral', aumCr: 1900, launched: '2013-08-12',
    manager: 'Ajay Pillai', managerSince: '2020-04-01', min: 1000, minSip: 500, cost: 0.16, costRegular: 0.48,
    exitLoad: '1% if redeemed within 15 days', r: [24.1, 17.9, 13.8, 10.9, 9.2], b: [25.6, 18.9, 14.6], sd: 13.2, sharpe: 0.88, dd: -9.6,
    f: { holdingsCount: 1 },
    holdings: [{ name: 'Tejas Gold ETF', sector: 'Gold', weight: 99.6 }],
  }),

  /* ---------- SIF (launched 2025-26) ---------- */
  mk({
    id: 'sif-altiva-hybrid-ls', type: 'sif', name: 'Altiva Hybrid Long-Short Fund', house: 'Altiva Mutual Fund', category: 'Hybrid long-short',
    benchmark: 'CRISIL Hybrid 50+50 Moderate', risk: 'moderately-high', view: 'positive', aumCr: 1840, launched: '2025-10-15',
    manager: 'Nikhil Bhat', managerSince: '2025-10-15', min: 1000000, cost: 1.15, exitLoad: '0.5% within 3 months',
    r: [null, null, null, null, 9.6], b: HYBRID_BM, sd: 5.9, sharpe: 0.9, dd: -4.1,
    f: { pe: 20.8, pb: 3.2, holdingsCount: 64, netEquityPct: 45, shortPct: 18, ytmPct: 7.0 },
    holdings: holdingsFor('sif-altiva-hybrid-ls', { large: 90, mid: 10, small: 0 }, 32),
  }),
  mk({
    id: 'sif-kestrel-equity-ls', type: 'sif', name: 'Kestrel Equity Long-Short Fund', house: 'Kestrel Mutual Fund', category: 'Equity long-short',
    benchmark: 'Nifty 500 TRI', risk: 'very-high', view: 'neutral', aumCr: 2310, launched: '2025-09-01',
    manager: 'Anjali Rao', managerSince: '2025-09-01', min: 1000000, cost: 1.32, exitLoad: '1% within 6 months',
    r: [null, null, null, null, 12.4], b: NIFTY500, sd: 11.8, sharpe: 0.8, dd: -9.6,
    f: { pe: 24.1, pb: 3.9, holdingsCount: 46, netEquityPct: 82, shortPct: 22 },
    holdings: holdingsFor('sif-kestrel-equity-ls', { large: 70, mid: 30, small: 0 }, 44),
  }),
  mk({
    id: 'sif-northbridge-ex100', type: 'sif', name: 'Northbridge Equity Ex-Top 100 Long-Short Fund', house: 'Northbridge Mutual Fund', category: 'Equity ex-top 100 long-short',
    benchmark: 'Nifty Midcap 150 TRI', risk: 'very-high', view: 'neutral', aumCr: 980, launched: '2026-01-20',
    manager: 'Karan Shah', managerSince: '2026-01-20', min: 1000000, cost: 1.4, exitLoad: '1% within 6 months',
    r: [null, null, null, null, 7.8], b: MIDCAP150, sd: 14.6, sharpe: 0.6, dd: -11.2,
    f: { pe: 31.2, pb: 5.0, holdingsCount: 52, netEquityPct: 85, shortPct: 15 },
    holdings: holdingsFor('sif-northbridge-ex100', { large: 0, mid: 70, small: 30 }, 36),
  }),
  mk({
    id: 'sif-banyan-aa-ls', type: 'sif', name: 'Banyan Active Asset Allocator Long-Short Fund', house: 'Banyan Mutual Fund', category: 'Active asset allocator long-short',
    benchmark: 'CRISIL Hybrid 50+50 Moderate', risk: 'high', view: 'positive', aumCr: 1420, launched: '2025-12-08',
    manager: 'Rohit Menon', managerSince: '2025-12-08', min: 1000000, cost: 1.22, exitLoad: '0.5% within 3 months',
    r: [null, null, null, null, 8.9], b: HYBRID_BM, sd: 7.2, sharpe: 0.85, dd: -5.4,
    f: { pe: 22.0, pb: 3.5, holdingsCount: 71, netEquityPct: 50, shortPct: 20, ytmPct: 7.1 },
    holdings: holdingsFor('sif-banyan-aa-ls', { large: 80, mid: 20, small: 0 }, 30),
  }),

  /* ---------- PMS ---------- */
  mk({
    id: 'pms-induspeak-leaders', type: 'pms', name: 'Indus Peak Focused Leaders', house: 'Indus Peak Capital', category: 'Large and mid cap',
    benchmark: 'Nifty 500 TRI', risk: 'very-high', view: 'positive', aumCr: 6800, launched: '2012-04-02',
    manager: 'Arvind Nair', managerSince: '2012-04-02', min: 5000000, cost: 1.5, profitShare: 15, hurdle: 10,
    exitLoad: '2% within 1 year', r: [14.2, 21.5, 22.8, 16.9, 18.1], b: NIFTY500, sd: 15.1, sharpe: 1.12, dd: -18.6,
    f: { pe: 28.4, pb: 5.2, roe: 19.8, avgMarketCapCr: 290000, largeCapPct: 58, midCapPct: 34, smallCapPct: 8, holdingsCount: 22, turnoverPct: 18 },
    holdings: holdingsFor('pms-induspeak-leaders', { large: 60, mid: 40, small: 0 }, 68),
  }),
  mk({
    id: 'pms-sahyadri-compounders', type: 'pms', name: 'Sahyadri Emerging Compounders', house: 'Sahyadri Asset Managers', category: 'Small and mid cap',
    benchmark: 'Nifty Smallcap 250 TRI', risk: 'very-high', view: 'neutral', aumCr: 3200, launched: '2017-07-10',
    manager: 'Meera Kulkarni', managerSince: '2017-07-10', min: 5000000, cost: 2.5,
    exitLoad: '3% within 1 year', r: [9.6, 27.4, 30.1, null, 21.3], b: SMALLCAP250, sd: 20.4, sharpe: 1.05, dd: -29.8,
    f: { pe: 34.8, pb: 6.4, roe: 18.9, avgMarketCapCr: 21000, largeCapPct: 0, midCapPct: 38, smallCapPct: 62, holdingsCount: 25, turnoverPct: 26 },
    holdings: holdingsFor('pms-sahyadri-compounders', { large: 0, mid: 40, small: 60 }, 61),
  }),
  mk({
    id: 'pms-northbridge-quality', type: 'pms', name: 'Northbridge Quality Growth', house: 'Northbridge Investment Managers', category: 'Multi cap',
    benchmark: 'Nifty 500 TRI', risk: 'very-high', view: 'positive', aumCr: 9100, launched: '2010-01-18',
    manager: 'Karan Shah', managerSince: '2010-01-18', min: 5000000, cost: 2.0,
    exitLoad: '2% within 1 year', r: [11.8, 18.6, 20.4, 17.2, 18.8], b: NIFTY500, sd: 13.2, sharpe: 1.08, dd: -15.9,
    f: { pe: 38.6, pb: 8.1, roe: 23.4, avgMarketCapCr: 340000, largeCapPct: 62, midCapPct: 30, smallCapPct: 8, holdingsCount: 19, turnoverPct: 9 },
    holdings: holdingsFor('pms-northbridge-quality', { large: 60, mid: 30, small: 10 }, 72),
  }),
  mk({
    id: 'pms-kestrel-value', type: 'pms', name: 'Kestrel Value Opportunities', house: 'Kestrel Portfolio Managers', category: 'Value',
    benchmark: 'Nifty 500 TRI', risk: 'very-high', view: 'neutral', aumCr: 2450, launched: '2014-03-03',
    manager: 'Sana Qureshi', managerSince: '2019-05-01', min: 5000000, cost: 1.75, profitShare: 15, hurdle: 10,
    exitLoad: '2% within 1 year', r: [16.3, 23.9, 21.6, 15.0, 16.2], b: NIFTY500, sd: 16.4, sharpe: 1.1, dd: -22.3,
    f: { pe: 16.2, pb: 2.3, roe: 14.6, avgMarketCapCr: 190000, largeCapPct: 48, midCapPct: 30, smallCapPct: 22, holdingsCount: 27, turnoverPct: 34 },
    holdings: holdingsFor('pms-kestrel-value', { large: 50, mid: 30, small: 20 }, 63),
  }),
  mk({
    id: 'pms-tejas-consumption', type: 'pms', name: 'Tejas Consumption Theme', house: 'Tejas Wealth Partners', category: 'Thematic: consumption',
    benchmark: 'Nifty India Consumption TRI', risk: 'very-high', view: 'negative', aumCr: 1180, launched: '2015-09-21',
    manager: 'Vikram Iyer', managerSince: '2015-09-21', min: 5000000, cost: 2.25,
    exitLoad: '1% within 1 year', r: [6.9, 15.8, 17.1, 14.3, 15.0], b: [7.8, 16.4, 17.9], sd: 14.0, sharpe: 0.78, dd: -19.4,
    f: { pe: 41.2, pb: 9.0, roe: 21.1, avgMarketCapCr: 260000, largeCapPct: 55, midCapPct: 35, smallCapPct: 10, holdingsCount: 24, turnoverPct: 15 },
    holdings: holdingsFor('pms-tejas-consumption', { large: 50, mid: 40, small: 10 }, 66),
  }),

  /* ---------- Category III AIFs ---------- */
  mk({
    id: 'cat3-altiva-absolute', type: 'cat3', name: 'Altiva Absolute Return Fund', house: 'Altiva Alternatives', category: 'Long-short',
    benchmark: 'Nifty 50 Arbitrage Index', risk: 'high', view: 'positive', aumCr: 2650, launched: '2019-02-11',
    manager: 'Nikhil Bhat', managerSince: '2019-02-11', min: 10000000, cost: 2.0, profitShare: 20, hurdle: 10,
    exitLoad: '2% within 1 year', lockIn: '1 year', r: [10.4, 12.8, 13.5, null, 12.9], b: [7.4, 6.9, 5.9], sd: 6.1, sharpe: 1.21, dd: -6.8,
    f: { pe: 21.4, pb: 3.3, holdingsCount: 58, netEquityPct: 30, shortPct: 40 },
    holdings: holdingsFor('cat3-altiva-absolute', { large: 90, mid: 10, small: 0 }, 41),
  }),
  mk({
    id: 'cat3-kestrel-longonly', type: 'cat3', name: 'Kestrel India Equity Long Only Fund', house: 'Kestrel Alternatives', category: 'Long only',
    benchmark: 'Nifty 500 TRI', risk: 'very-high', view: 'neutral', aumCr: 3900, launched: '2018-06-04',
    manager: 'Anjali Rao', managerSince: '2018-06-04', min: 10000000, cost: 1.5, profitShare: 20, hurdle: 10,
    exitLoad: '3% within 1 year', lockIn: '1 year', r: [14.9, 22.6, 24.3, null, 19.8], b: NIFTY500, sd: 15.8, sharpe: 1.15, dd: -19.9,
    f: { pe: 29.8, pb: 5.4, roe: 18.7, avgMarketCapCr: 230000, largeCapPct: 52, midCapPct: 33, smallCapPct: 15, holdingsCount: 26, netEquityPct: 98 },
    holdings: holdingsFor('cat3-kestrel-longonly', { large: 50, mid: 40, small: 10 }, 64),
  }),
  mk({
    id: 'cat3-northbridge-arbitrage', type: 'cat3', name: 'Northbridge Arbitrage Plus Fund', house: 'Northbridge Alternatives', category: 'Arbitrage and special situations',
    benchmark: 'Nifty 50 Arbitrage Index', risk: 'moderate', view: 'positive', aumCr: 1500, launched: '2020-08-17',
    manager: 'Ajay Pillai', managerSince: '2020-08-17', min: 10000000, cost: 1.0, profitShare: 10, hurdle: 7,
    exitLoad: '1% within 6 months', lockIn: '6 months', r: [8.6, 8.1, 7.9, null, 7.8], b: [7.4, 6.9, 5.9], sd: 1.9, sharpe: 1.4, dd: -1.1,
    f: { pe: 22.6, pb: 3.5, holdingsCount: 140, netEquityPct: 4, shortPct: 66 },
    holdings: holdingsFor('cat3-northbridge-arbitrage', { large: 100, mid: 0, small: 0 }, 38),
  }),
  mk({
    id: 'cat3-banyan-special', type: 'cat3', name: 'Banyan Special Situations Fund', house: 'Banyan Alternatives', category: 'Special situations',
    benchmark: 'Nifty 500 TRI', risk: 'very-high', view: 'neutral', aumCr: 860, launched: '2022-03-28',
    manager: 'Priya Das', managerSince: '2022-03-28', min: 10000000, cost: 2.0, profitShare: 20, hurdle: 12,
    exitLoad: '2% within 2 years', lockIn: '2 years', r: [12.1, 19.3, null, null, 18.4], b: NIFTY500, sd: 17.3, sharpe: 0.96, dd: -21.5,
    f: { pe: 18.9, pb: 2.7, roe: 13.8, avgMarketCapCr: 95000, largeCapPct: 30, midCapPct: 40, smallCapPct: 30, holdingsCount: 18, netEquityPct: 92 },
    holdings: holdingsFor('cat3-banyan-special', { large: 30, mid: 40, small: 30 }, 74),
  }),

  /* ---------- Private funds (Cat I / II AIFs) ---------- */
  mk({
    id: 'pf-sahyadri-growth-3', type: 'private', name: 'Sahyadri Growth Fund III', house: 'Sahyadri Private Equity', category: 'Growth equity',
    benchmark: 'None', risk: 'very-high', view: 'positive', aumCr: 1200, launched: '2022-05-01',
    manager: 'Devika Menon', managerSince: '2022-05-01', min: 10000000, cost: 2.0, profitShare: 20, hurdle: 10,
    exitLoad: 'Closed-ended', lockIn: '8 years (+2 extension)', r: [null, null, null, null, 18.4], b: [0, 0, 0], sd: 0, sharpe: 0, dd: 0,
    f: { holdingsCount: 14 },
    holdings: fixedHoldings(PRIVATE_COS, 'pf-sahyadri-growth-3', 6, 68),
    privateDetails: { vintage: 2022, targetSizeCr: 1200, drawnPct: 62, tenureYrs: 8, status: 'closed', irrPct: 18.4, tvpi: 1.42 },
  }),
  mk({
    id: 'pf-induspeak-credit-2', type: 'private', name: 'Indus Peak Private Credit Fund II', house: 'Indus Peak Capital', category: 'Private credit',
    benchmark: 'None', risk: 'high', view: 'positive', aumCr: 800, launched: '2024-07-15',
    manager: 'Arvind Nair', managerSince: '2024-07-15', min: 10000000, cost: 1.5, profitShare: 15, hurdle: 9,
    exitLoad: 'Closed-ended', lockIn: '5 years', r: [null, null, null, null, 13.2], b: [0, 0, 0], sd: 0, sharpe: 0, dd: 0,
    f: { holdingsCount: 11, ytmPct: 14.5 },
    holdings: fixedHoldings(PRIVATE_COS, 'pf-induspeak-credit-2', 6, 61),
    privateDetails: { vintage: 2024, targetSizeCr: 800, drawnPct: 45, tenureYrs: 5, status: 'open', irrPct: 13.2, tvpi: 1.08 },
  }),
  mk({
    id: 'pf-northbridge-reyield', type: 'private', name: 'Northbridge Real Estate Yield Fund', house: 'Northbridge Alternatives', category: 'Real estate',
    benchmark: 'None', risk: 'high', view: 'neutral', aumCr: 600, launched: '2023-02-20',
    manager: 'Ritu Agarwal', managerSince: '2023-02-20', min: 10000000, cost: 1.75, profitShare: 20, hurdle: 11,
    exitLoad: 'Closed-ended', lockIn: '6 years', r: [null, null, null, null, 12.6], b: [0, 0, 0], sd: 0, sharpe: 0, dd: 0,
    f: { holdingsCount: 7 },
    holdings: fixedHoldings(PRIVATE_COS, 'pf-northbridge-reyield', 5, 82),
    privateDetails: { vintage: 2023, targetSizeCr: 600, drawnPct: 80, tenureYrs: 6, status: 'closing-soon', irrPct: 12.6, tvpi: 1.19 },
  }),
  mk({
    id: 'pf-kestrel-preipo', type: 'private', name: 'Kestrel Pre-IPO Opportunities Fund', house: 'Kestrel Alternatives', category: 'Late stage and pre-IPO',
    benchmark: 'None', risk: 'very-high', view: 'neutral', aumCr: 500, launched: '2025-09-10',
    manager: 'Sana Qureshi', managerSince: '2025-09-10', min: 10000000, cost: 2.0, profitShare: 20, hurdle: 10,
    exitLoad: 'Closed-ended', lockIn: '6 years', r: [null, null, null, null, 0], b: [0, 0, 0], sd: 0, sharpe: 0, dd: 0,
    f: { holdingsCount: 4 },
    holdings: fixedHoldings(PRIVATE_COS, 'pf-kestrel-preipo', 4, 72),
    privateDetails: { vintage: 2025, targetSizeCr: 500, drawnPct: 20, tenureYrs: 6, status: 'open', irrPct: null, tvpi: null },
  }),
]
