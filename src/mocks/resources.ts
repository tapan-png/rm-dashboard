/**
 * Research › Resources: reading, webinars, news, factsheets, research reports
 * and training for RMs. Authors, titles, outlets and circulars are fictional;
 * the research team's notes on Home are reused here.
 */
import { PRODUCTS } from '@/mocks/products'
import { RESEARCH_ITEMS, type ResearchItem } from '@/mocks/research'

export type ResourceType = 'article' | 'webinar' | 'news' | 'factsheet' | 'report' | 'training'

export const RESOURCE_TYPE_LABEL: Record<ResourceType, string> = {
  article: 'Reading',
  webinar: 'Webinar',
  news: 'News',
  factsheet: 'Factsheet',
  report: 'Research report',
  training: 'Training',
}

export interface Resource {
  id: string
  title: string
  type: ResourceType
  author: string
  /** yyyy-MM-dd: published, or the webinar's date */
  date: string
  /** Minutes to read or watch */
  minutes: number
  tags: string[]
  summary: string
  /** Points the RM can use with clients */
  points?: string[]
  mustRead?: boolean
  /** Written for clients, so the RM can share it */
  shareable: boolean
  /** News: the outlet */
  source?: string
  /** Webinars: start time (ISO, IST) and whether it has happened */
  webinar?: { startsAt: string; status: 'upcoming' | 'recorded' }
  /** Factsheets: the shelf product it describes */
  productId?: string
  /** Where it lives in the dashboard, when it has a page */
  to?: string
}

const fromResearch = (r: ResearchItem): Resource => ({
  id: r.id,
  title: r.title,
  type: r.type === 'webinar' ? 'webinar' : r.type === 'market-note' ? 'article' : 'report',
  author: r.author,
  date: r.date,
  minutes: r.minutes,
  tags: r.tags,
  summary: r.summary,
  points: r.points,
  mustRead: r.type === 'house-view',
  shareable: r.type !== 'fund-review',
  webinar: r.type === 'webinar' ? { startsAt: `${r.date}T16:00:00+05:30`, status: 'upcoming' } : undefined,
  to: r.to,
})

const OWN: Resource[] = [
  /* ---------- Research reports ---------- */
  {
    id: 'rp-1210-outlook',
    title: 'Outlook 2027: earnings over multiples',
    type: 'report',
    author: 'Research desk',
    date: '2026-12-10',
    minutes: 18,
    tags: ['Asset allocation', 'Equity', 'Debt'],
    summary: 'Our view for next year: returns from Indian equity should track earnings growth of 12–14%, with little help from valuations. Debt should beat FDs as rates fall.',
    points: ['Expect equity returns close to earnings growth, not more', 'Bond funds should beat FDs as rates fall', 'Keep 8–10% in gold; no more'],
    mustRead: true,
    shareable: true,
    to: '/research/house-view',
  },
  {
    id: 'rp-1201-debt',
    title: 'Debt strategy: adding duration before the cuts',
    type: 'report',
    author: 'Sandeep Kulkarni',
    date: '2026-12-02',
    minutes: 14,
    tags: ['Debt', 'Rates'],
    summary: 'Why we moved to Overweight on duration: inflation under target, a likely cut on 12 December and government borrowing within plan.',
    points: ['A 0.3–0.4 point fall in yields means 4–5% gains for long bonds', 'Corporate bond funds remain the default', 'Avoid credit risk funds for new money'],
    mustRead: true,
    shareable: true,
  },
  {
    id: 'rp-1118-midsmall',
    title: 'Mid and small caps after the correction',
    type: 'report',
    author: 'Ananya Bose',
    date: '2026-11-18',
    minutes: 15,
    tags: ['Mid cap', 'Small cap', 'Equity'],
    summary: 'Valuations are back near their long-run premium to large caps. Earnings quality is mixed; we prefer managers who own profitable, low-debt businesses.',
    points: ['Small caps are 14% off their peak', 'Premium to large caps is back to its 10-year average', 'Build positions through SIPs over 12 months'],
    shareable: false,
  },
  {
    id: 'rp-1105-earnings',
    title: 'September quarter earnings: banks and pharma carry the season',
    type: 'report',
    author: 'Rohit Bhandari',
    date: '2026-11-05',
    minutes: 12,
    tags: ['Equity', 'Earnings', 'Banks', 'Healthcare'],
    summary: 'Nifty earnings grew 11% on the year. Banks and pharma beat estimates; IT and cement missed.',
    shareable: false,
  },
  /* ---------- Reading ---------- */
  {
    id: 'ar-1202-smallcap',
    title: 'How to talk to clients about small caps right now',
    type: 'article',
    author: 'Neha Saxena',
    date: '2026-12-02',
    minutes: 5,
    tags: ['Small cap', 'Client conversations'],
    summary: 'A short script for clients who either want to sell after the fall or pile in: what to say, and what limits to suggest.',
    points: ['Only for goals seven or more years away', 'Start SIPs, avoid lump sums', 'Cap small caps at 15–20% of equity'],
    shareable: false,
  },
  {
    id: 'ar-1125-style',
    title: 'Value or growth? Why we hold both',
    type: 'article',
    author: 'Kavitha Menon',
    date: '2026-11-25',
    minutes: 6,
    tags: ['Equity', 'Mutual funds'],
    summary: 'Value and growth funds lead in turns. Pairing one of each smooths the ride without giving up returns.',
    shareable: true,
  },
  {
    id: 'ar-1125-hybrid',
    title: 'Balanced advantage, multi-asset or aggressive hybrid: which one when',
    type: 'article',
    author: 'Kavitha Menon',
    date: '2026-11-25',
    minutes: 7,
    tags: ['Hybrid', 'Mutual funds'],
    summary: 'The three hybrid categories do different jobs. A side-by-side on how they fell in September and how they are taxed.',
    points: ['Balanced advantage fell about half as much as equity', 'Multi-asset funds hold gold too', 'Aggressive hybrid behaves close to a large-cap fund'],
    shareable: true,
  },
  {
    id: 'ar-1128-pms',
    title: 'Is a PMS worth the fee? A checklist',
    type: 'article',
    author: 'Kavitha Menon',
    date: '2026-11-28',
    minutes: 6,
    tags: ['PMS', 'Client conversations'],
    summary: 'Five questions to ask before recommending a PMS over a mutual fund: record after fees, concentration, tax, minimums and exit.',
    shareable: true,
  },
  {
    id: 'ar-1110-consumption',
    title: 'Rural recovery, urban slowdown: reading consumption',
    type: 'article',
    author: 'Rohit Bhandari',
    date: '2026-11-10',
    minutes: 8,
    tags: ['Consumption', 'Equity'],
    summary: 'A good monsoon lifted rural demand while city spending slowed. What it means for consumption funds.',
    shareable: false,
  },
  {
    id: 'ar-1104-us',
    title: 'US stocks: diversify, don’t chase',
    type: 'article',
    author: 'Farah Siddiqui',
    date: '2026-11-04',
    minutes: 6,
    tags: ['US stocks', 'International'],
    summary: 'Why we moved international to Neutral, and how much of a portfolio should sit in dollar assets.',
    points: ['Ten stocks are a third of the S&P 500', 'A weaker rupee added 3–4% a year; it may not repeat', 'Keep 5–10% of equity abroad'],
    shareable: true,
  },
  {
    id: 'ar-1015-it',
    title: 'Why we are underweight IT services',
    type: 'article',
    author: 'Ananya Bose',
    date: '2026-10-15',
    minutes: 7,
    tags: ['IT', 'Equity'],
    summary: 'Deal wins are not yet turning into revenue and margins are under pressure. What would make us change our mind.',
    shareable: false,
  },
  /* ---------- Webinars ---------- */
  {
    id: 'wb-1216-debt',
    title: 'Webinar: debt funds after the rate cut',
    type: 'webinar',
    author: 'Sandeep Kulkarni',
    date: '2026-12-16',
    minutes: 45,
    tags: ['Debt', 'Rates', 'Training'],
    summary: 'What the 12 December policy means for client portfolios: which debt funds to use, and how to move FD money.',
    shareable: false,
    webinar: { startsAt: '2026-12-16T16:30:00+05:30', status: 'upcoming' },
  },
  {
    id: 'wb-1218-tax',
    title: 'Webinar: year-end tax harvesting for clients',
    type: 'webinar',
    author: 'Priya Natarajan',
    date: '2026-12-18',
    minutes: 40,
    tags: ['Tax', 'Training'],
    summary: 'Booking long-term gains up to ₹1.25 L tax-free, offsetting losses, and what to finish before 31 March.',
    shareable: false,
    webinar: { startsAt: '2026-12-18T17:00:00+05:30', status: 'upcoming' },
  },
  {
    id: 'wb-1127-rbi',
    title: 'Recorded: RBI policy preview',
    type: 'webinar',
    author: 'Sandeep Kulkarni',
    date: '2026-11-27',
    minutes: 52,
    tags: ['Rates', 'Debt'],
    summary: 'The research desk on inflation, the rupee and how many cuts are left in this cycle.',
    shareable: false,
    webinar: { startsAt: '2026-11-27T16:00:00+05:30', status: 'recorded' },
  },
  {
    id: 'wb-1113-small',
    title: 'Recorded: small caps after the correction',
    type: 'webinar',
    author: 'Ananya Bose',
    date: '2026-11-13',
    minutes: 48,
    tags: ['Small cap', 'Equity'],
    summary: 'The case for the 14 November upgrade, with the funds we prefer and the ones to avoid.',
    shareable: false,
    webinar: { startsAt: '2026-11-13T16:00:00+05:30', status: 'recorded' },
  },
  {
    id: 'wb-1023-pms',
    title: 'Recorded: talking to clients about PMS and AIF fees',
    type: 'webinar',
    author: 'Arjun Mehta',
    date: '2026-10-23',
    minutes: 40,
    tags: ['PMS', 'AIF', 'Training'],
    summary: 'Fixed fees, profit share and hurdles explained, with worked examples RMs can reuse.',
    shareable: false,
    webinar: { startsAt: '2026-10-23T16:00:00+05:30', status: 'recorded' },
  },
  /* ---------- News ---------- */
  {
    id: 'nw-1209-fii',
    title: 'Foreign investors return as bond yields ease',
    type: 'news',
    author: 'Staff reporter',
    source: 'Dalal Street Wire',
    date: '2026-12-09',
    minutes: 3,
    tags: ['Equity', 'Flows'],
    summary: 'Foreign portfolio investors bought a net ₹6,200 Cr of Indian shares in December so far, reversing three months of selling.',
    shareable: true,
  },
  {
    id: 'nw-1208-sif',
    title: 'SIF industry assets cross ₹25,000 Cr in its first year',
    type: 'news',
    author: 'Markets desk',
    source: 'The Fund Ledger',
    date: '2026-12-08',
    minutes: 3,
    tags: ['SIF'],
    summary: 'Specialised investment funds have drawn steady money from HNI investors, led by equity long-short strategies.',
    shareable: true,
  },
  {
    id: 'nw-1203-gdp',
    title: 'GDP grows 7.1% in the September quarter',
    type: 'news',
    author: 'Economy desk',
    source: 'Dalal Street Wire',
    date: '2026-12-03',
    minutes: 4,
    tags: ['Economy'],
    summary: 'Rural consumption and government spending drove growth ahead of estimates; manufacturing slowed.',
    shareable: true,
  },
  {
    id: 'nw-1121-nomination',
    title: 'SEBI eases nomination rules for demat and MF folios',
    type: 'news',
    author: 'Regulation desk',
    source: 'The Fund Ledger',
    date: '2026-11-21',
    minutes: 3,
    tags: ['Regulation'],
    summary: 'Investors can now add up to ten nominees and set their shares online, with no paper forms.',
    shareable: true,
  },
  /* ---------- Training ---------- */
  {
    id: 'tr-1112-sif',
    title: 'SIF primer: what they are, who they suit, how they are taxed',
    type: 'training',
    author: 'Neha Saxena',
    date: '2026-11-12',
    minutes: 20,
    tags: ['SIF', 'Training'],
    summary: 'The rules behind SIFs, how long-short strategies work, the ₹10 L minimum and tax, with a short quiz at the end.',
    points: ['Up to 25% of the fund can be short through derivatives', '₹10 L minimum across a fund house’s SIFs', 'Taxed like mutual funds of the same type'],
    mustRead: true,
    shareable: true,
  },
  {
    id: 'tr-1105-debt-tax',
    title: 'Tax on mutual funds in FY27: a one-page guide',
    type: 'training',
    author: 'Priya Natarajan',
    date: '2026-11-05',
    minutes: 10,
    tags: ['Tax', 'Training', 'Debt'],
    summary: 'Equity, debt, hybrid, gold and international funds: holding periods, rates and the ₹1.25 L exemption, on one page.',
    mustRead: true,
    shareable: true,
  },
  {
    id: 'tr-1128-circular',
    title: 'SEBI circulars explained: November 2026',
    type: 'training',
    author: 'Compliance team',
    date: '2026-11-28',
    minutes: 12,
    tags: ['Regulation', 'Training'],
    summary: 'This month’s circulars in plain English: nomination changes, new risk-o-meter rules and what RMs must tell clients.',
    shareable: false,
  },
  {
    id: 'tr-1020-suitability',
    title: 'Suitability and risk profiling: what we must document',
    type: 'training',
    author: 'Compliance team',
    date: '2026-10-20',
    minutes: 15,
    tags: ['Regulation', 'Training'],
    summary: 'When a product is unsuitable for a client’s risk profile, what to record, and when to stop the order.',
    shareable: false,
  },
  {
    id: 'tr-1009-accredited',
    title: 'Accredited investors: eligibility and what it unlocks',
    type: 'training',
    author: 'Arjun Mehta',
    date: '2026-10-09',
    minutes: 12,
    tags: ['AIF', 'Accredited', 'Training'],
    summary: 'Net worth and income tests, how the certificate works, and the lower minimums it allows in AIFs and PMS.',
    shareable: true,
  },
]

const FACTSHEET_TYPE: Record<string, string> = { mf: 'Mutual fund', sif: 'SIF', pms: 'PMS', private: 'AIF', cat3: 'Cat III AIF' }

/** Monthly factsheets for every shelf product research is positive or neutral on */
const FACTSHEETS: Resource[] = PRODUCTS.filter((p) => p.houseView !== 'negative').map((p) => ({
  id: `fs-${p.id}`,
  title: `${p.name}: factsheet, November 2026`,
  type: 'factsheet' as const,
  author: p.house,
  date: p.type === 'mf' || p.type === 'sif' ? '2026-12-05' : '2026-12-08',
  minutes: 2,
  tags: [FACTSHEET_TYPE[p.type] ?? 'Fund', p.category],
  summary: `${p.category} ${FACTSHEET_TYPE[p.type]?.toLowerCase() ?? 'fund'} from ${p.house}, managed by ${p.manager}. Returns, holdings, costs and risk as at 30 November.`,
  shareable: true,
  productId: p.id,
}))

export const RESOURCES: Resource[] = [...RESEARCH_ITEMS.map(fromResearch), ...OWN, ...FACTSHEETS].sort((a, b) => b.date.localeCompare(a.date))

export const resourceById = (id: string) => RESOURCES.find((r) => r.id === id)
