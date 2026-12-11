import { allSecurities } from '@/api/research'
import type { AssetType, Security } from '@/types/research'

/** One Research › Products page: which slice of the universe it lists */
export interface ResearchPage {
  /** URL slug under /research/products */
  slug: string
  /** Nav node id in src/lib/navigation.ts */
  navId: string
  title: string
  assetType: AssetType
  /** AIF pages split the AIF universe by SEBI category */
  aif?: 'II' | 'III'
  /** One line under the title */
  blurb: string
  /** Plural noun for counts, e.g. "funds" */
  noun: string
  /** What the "house" column means here */
  houseLabel: string
  /** Size column label */
  sizeLabel: string
  /** Cost column label, or null when the type has no cost */
  costLabel: string | null
  /** Returns are IRRs (private funds) rather than point-to-point */
  irr?: boolean
}

export const RESEARCH_PAGES: ResearchPage[] = [
  { slug: 'mf', navId: 'research-mf', title: 'Mutual funds', assetType: 'mf', blurb: 'Every scheme in the market by SEBI category, scored on consistency, downside, cost and record.', noun: 'funds', houseLabel: 'AMC', sizeLabel: 'AUM', costLabel: 'Expense' },
  { slug: 'sif', navId: 'research-sif', title: 'SIFs', assetType: 'sif', blurb: 'Specialised Investment Funds: long-short strategies from ₹10 L. Short records, so scores lean on risk and cost.', noun: 'SIFs', houseLabel: 'AMC', sizeLabel: 'AUM', costLabel: 'Expense' },
  { slug: 'stocks', navId: 'research-stocks', title: 'Stocks', assetType: 'stocks', blurb: 'Nifty 100 names and a mid cap sample by sector, scored on quality, growth, valuation and momentum.', noun: 'stocks', houseLabel: 'Ticker', sizeLabel: 'Market cap', costLabel: null },
  { slug: 'pms', navId: 'research-pms', title: 'PMS', assetType: 'pms', blurb: 'Portfolio management strategies from ₹50 L, ranked against their benchmark after fees.', noun: 'strategies', houseLabel: 'Manager', sizeLabel: 'AUM', costLabel: 'Fee' },
  { slug: 'private-funds', navId: 'research-private-funds', title: 'Private funds', assetType: 'aif', aif: 'II', blurb: 'Category II AIFs from ₹1 Cr: private credit, private equity, venture and real estate. Returns are net IRRs.', noun: 'funds', houseLabel: 'Manager', sizeLabel: 'Fund size', costLabel: 'Fee', irr: true },
  { slug: 'cat-iii', navId: 'research-cat-iii', title: 'Cat III AIFs', assetType: 'aif', aif: 'III', blurb: 'Category III AIFs from ₹1 Cr: long-short, long only and special situations.', noun: 'funds', houseLabel: 'Manager', sizeLabel: 'AUM', costLabel: 'Fee' },
  { slug: 'bonds', navId: 'research-bonds', title: 'Bonds', assetType: 'bonds', blurb: 'G-secs, state loans, PSU and corporate bonds, ranked on yield, credit quality, liquidity and rate risk.', noun: 'bonds', houseLabel: 'Issuer', sizeLabel: 'Issue size', costLabel: null },
  { slug: 'gold', navId: 'research-gold', title: 'Gold & silver', assetType: 'gold', blurb: 'Sovereign gold bonds and gold and silver ETFs, ranked on tracking, cost and liquidity.', noun: 'products', houseLabel: 'Issuer', sizeLabel: 'Size', costLabel: 'Expense' },
  { slug: 'us-stocks', navId: 'research-us-stocks', title: 'US stocks & ETFs', assetType: 'global', blurb: 'US stocks and ETFs through GIFT City. Returns in rupees against the S&P 500.', noun: 'stocks and ETFs', houseLabel: 'Ticker', sizeLabel: 'Size', costLabel: 'Expense' },
]

export const pageBySlug = (slug: string) => RESEARCH_PAGES.find((p) => p.slug === slug)

/** The page a security is listed on */
export const pageFor = (s: Security): ResearchPage =>
  RESEARCH_PAGES.find((p) => p.assetType === s.assetType && (!p.aif || p.aif === s.aifCategory)) ?? RESEARCH_PAGES[0]

export const inPage = (page: ResearchPage) => (s: Security) => s.assetType === page.assetType && (!page.aif || s.aifCategory === page.aif)

/** Categories on a page, in the order research lists them */
export function categoriesForPage(page: ResearchPage): { name: string; count: number }[] {
  const counts = new Map<string, number>()
  allSecurities()
    .filter(inPage(page))
    .forEach((s) => counts.set(s.category, (counts.get(s.category) ?? 0) + 1))
  return [...counts].map(([name, count]) => ({ name, count }))
}
