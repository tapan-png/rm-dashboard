import {
  ArrowLeftRight,
  BookOpen,
  BriefcaseBusiness,
  Calculator,
  CalendarDays,
  LayoutDashboard,
  Mail,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import type { NavNode, NavSection } from '@/types/navigation'
import { CALCULATORS } from '@/features/tools/calculators/registry'

/** Investment products the RM can research and transact in. */
const PRODUCTS = [
  { id: 'mf', title: 'Mutual Funds', short: 'MF', noun: 'mutual funds' },
  { id: 'sif', title: 'Specialised Investment Funds', short: 'SIF', noun: 'SIF strategies' },
  { id: 'pms', title: 'Portfolio Management Services', short: 'PMS', noun: 'PMS strategies' },
  { id: 'private-funds', title: 'Private Funds', short: 'Private Funds', noun: 'private funds' },
  { id: 'cat-iii', title: 'Category III AIFs', short: 'Cat III Funds', noun: 'Category III AIFs' },
] as const

const RESEARCH_PRODUCT_DETAILS: Record<(typeof PRODUCTS)[number]['id'], string[]> = {
  mf: [
    'Scheme list by category with 1Y, 3Y and 5Y returns, risk and expense ratio',
    'House view stance on each category',
    'Fund detail: holdings, manager, ratios and rolling returns',
  ],
  sif: [
    'SIF strategies with ₹10 L minimum investment',
    'Strategy type, AMC, risk band and returns',
    'How each strategy differs from comparable MFs',
  ],
  pms: [
    'PMS strategies by manager with ₹50 L minimum investment',
    'Returns against benchmark, AUM and fee structure',
    'Top holdings and portfolio concentration',
  ],
  'private-funds': [
    'Category I and II AIFs with ₹1 Cr minimum commitment',
    'Vintage, target size, drawdown schedule and tenure',
    'Open, closing soon and closed funds',
  ],
  'cat-iii': [
    'Long-short and other Category III strategies with ₹1 Cr minimum',
    'Returns, volatility and drawdowns against benchmark',
    'Fees, lock-in and exit load',
  ],
}

const TRANSACTION_DETAILS: Record<(typeof PRODUCTS)[number]['id'], string[]> = {
  mf: [
    'Lumpsum purchase, SIP, redemption, switch, STP and SWP',
    'Pick a customer, scheme and amount, then send for client approval',
    'Order status and history',
  ],
  sif: [
    'Subscription and redemption in SIF strategies',
    'Minimum investment check across the customer’s SIF holdings',
    'Order status and history',
  ],
  pms: [
    'New PMS account, top-up and partial withdrawal',
    'Documents and agreements needed for each action',
    'Request status and history',
  ],
  'private-funds': [
    'New commitment and contribution agreement',
    'Drawdown notices and payment tracking',
    'Commitment status and history',
  ],
  'cat-iii': [
    'Subscription and redemption requests',
    'Lock-in and exit load shown before a redemption',
    'Request status and history',
  ],
}

const ONBOARDING_STEPS = 'Track each application: draft, submitted, under review, approved or rejected'

export const NAV_SECTIONS: NavSection[] = [
  {
    id: 'main',
    items: [
      {
        id: 'dashboard',
        title: 'Dashboard',
        path: '/dashboard',
        icon: LayoutDashboard,
        description: 'Your book and your performance at a glance.',
        children: [
          {
            id: 'home',
            title: 'Home',
            path: '/',
            description: 'Your book at a glance, with what needs attention today.',
            planned: [
              'Book KPIs: total AUM, net inflows this month, active clients and SIP book',
              'AUM trend over the last 12 months',
              'Top movers in your book',
              'Today’s tasks, alerts and meetings',
            ],
          },
          {
            id: 'leaderboard',
            title: 'Leaderboard',
            path: '/dashboard/leaderboard',
            description: 'Your KRA targets and where you stand against other RMs.',
            planned: [
              'KRA targets against achievement: AUM, net inflows, new clients and revenue',
              'Your rank among RMs, overall and within your branch',
              'Month-by-month trend of your standing',
              'Insights on what is driving your performance',
            ],
          },
        ],
      },
      {
        id: 'calendar',
        title: 'Calendar',
        path: '/calendar',
        icon: CalendarDays,
        description: 'Your Google Calendar, with client meetings linked to customers.',
        planned: [
          'Google Calendar sync',
          'Day, week and month views',
          'Meetings linked to the customer’s profile',
          'Schedule a meeting with a customer',
        ],
      },
      {
        id: 'inbox',
        title: 'Inbox',
        path: '/inbox',
        icon: Mail,
        description: 'Your Gmail, with threads linked to customers.',
        planned: [
          'Gmail sync',
          'Threads tagged to the customer or lead they are about',
          'Read, reply and compose',
          'Filters for unread, clients and leads',
        ],
      },
      {
        id: 'customers',
        title: 'Customers',
        path: '/customers',
        icon: Users,
        description: 'Everyone you manage, from leads to invested clients.',
        children: [
          {
            id: 'all-customers',
            title: 'All Customers',
            path: '/customers/all',
            description: 'Every client and lead in one searchable list.',
            planned: [
              'Search by name, PAN, mobile or email',
              'Filter by type (client or lead), segment and risk profile',
              'AUM, last contact and KYC status for each customer',
            ],
          },
          {
            id: 'clients',
            title: 'Clients',
            path: '/customers/clients',
            description: 'Customers with investments on Billions.',
            planned: [
              'Sortable table: name, AUM, 1Y return, risk profile, last contact and KYC status',
              'Filters by segment and risk profile',
              'Open a client’s 360 view: portfolio, SIPs, goals, activity and notes',
            ],
          },
          {
            id: 'leads',
            title: 'Leads',
            path: '/customers/leads',
            description: 'Prospects you are working to bring on board.',
            planned: [
              'Pipeline by stage: new, contacted, meeting set, onboarding',
              'Lead source, expected ticket size and next action',
              'Start onboarding to convert a lead into a client',
            ],
          },
        ],
      },
      {
        id: 'research',
        title: 'Research',
        path: '/research',
        icon: BookOpen,
        description: 'Billions’ house view and product research.',
        children: [
          {
            id: 'house-view',
            title: 'House View',
            path: '/research/house-view',
            description: 'Billions’ stance on each asset class and what to recommend.',
            planned: [
              'Stance and conviction by asset class: equity, debt, hybrid, commodities and private markets',
              'Thesis for customers and internal rationale for RMs',
              'Sub-category views, e.g. aggressive vs conservative hybrid',
              'Version history with publish date and owner',
            ],
          },
          {
            id: 'research-products',
            title: 'Products',
            path: '/research/products',
            overview: true,
            description: 'Research on every product you can offer.',
            planned: ['Product catalog across MF, SIF, PMS, private funds and Cat III funds'],
            children: PRODUCTS.map((p) => ({
              id: `research-${p.id}`,
              title: p.short,
              pageTitle: p.title,
              path: `/research/products/${p.id}`,
              description: `Research on the ${p.noun} you can offer.`,
              planned: RESEARCH_PRODUCT_DETAILS[p.id],
            })),
          },
        ],
      },
      {
        id: 'billions-products',
        title: 'Billions Products',
        path: '/billions-products',
        icon: BriefcaseBusiness,
        description: 'Portfolios and strategies built by Billions.',
        children: [
          {
            id: 'mf-portfolio',
            title: 'MF Portfolio',
            path: '/billions-products/mf-portfolio',
            description: 'Billions’ model mutual fund portfolios.',
            planned: [
              'Model portfolios by risk profile, with allocation and funds',
              'Performance against benchmark',
              'Recommend a portfolio to a client',
            ],
          },
          {
            id: 'us-strategies',
            title: 'US Strategies',
            path: '/billions-products/us-strategies',
            description: 'US equity strategies offered by Billions.',
            planned: [
              'Strategy list with holdings and allocation',
              'Returns in USD and INR',
              'LRS limits and how a client invests',
            ],
          },
        ],
      },
      {
        id: 'onboarding',
        title: 'Onboarding',
        path: '/onboarding',
        icon: UserPlus,
        description: 'Open accounts for new and existing customers.',
        children: [
          {
            id: 'individual-demat',
            title: 'Individual Demat',
            path: '/onboarding/individual-demat',
            description: 'Open a demat account for a resident individual.',
            planned: [
              'PAN, Aadhaar and KYC check',
              'Bank account, nominee and e-sign',
              ONBOARDING_STEPS,
            ],
          },
          {
            id: 'minor-demat',
            title: 'Minor Demat',
            path: '/onboarding/minor-demat',
            description: 'Open a demat account for a minor, operated by a guardian.',
            planned: [
              'Minor’s birth certificate and guardian’s KYC',
              'Guardian relationship proof and bank account',
              ONBOARDING_STEPS,
            ],
          },
          {
            id: 'huf-demat',
            title: 'HUF Demat',
            path: '/onboarding/huf-demat',
            description: 'Open a demat account for a Hindu Undivided Family.',
            planned: [
              'HUF PAN, Karta’s KYC and HUF declaration',
              'List of coparceners and HUF bank account',
              ONBOARDING_STEPS,
            ],
          },
          {
            id: 'nri-demat',
            title: 'NRI Demat',
            path: '/onboarding/nri-demat',
            description: 'Open a demat account for a non-resident Indian.',
            planned: [
              'NRE or NRO account choice and PIS permission',
              'Passport, visa and overseas address proof',
              ONBOARDING_STEPS,
            ],
          },
          {
            id: 'aif',
            title: 'AIF',
            path: '/onboarding/aif',
            description: 'Onboard a customer to invest in alternative investment funds.',
            planned: [
              'Investor KYC and contribution agreement',
              'Minimum ₹1 Cr commitment check',
              ONBOARDING_STEPS,
            ],
          },
          {
            id: 'accreditation',
            title: 'Accreditation',
            path: '/onboarding/accreditation',
            description: 'Get a customer certified as an accredited investor.',
            planned: [
              'Net worth or income proof for eligibility',
              'Application to the accreditation agency',
              'Certificate validity and renewal reminders',
            ],
          },
        ],
      },
      {
        id: 'transactions',
        title: 'Transactions',
        path: '/transactions',
        icon: ArrowLeftRight,
        description: 'Place and track transactions for your customers.',
        children: PRODUCTS.map((p) => ({
          id: `transactions-${p.id}`,
          title: p.short,
          pageTitle: `${p.title} transactions`,
          path: `/transactions/${p.id}`,
          description: `Place and track ${p.noun} transactions for your customers.`,
          planned: TRANSACTION_DETAILS[p.id],
        })),
      },
      {
        id: 'tools',
        title: 'Tools',
        path: '/tools',
        icon: Calculator,
        description: 'Calculators and comparisons for client conversations.',
        children: [
          {
            id: 'calculators',
            title: 'Calculators',
            path: '/tools/calculators',
            description: 'The Billions app’s calculators, plus goal, delay and tax tools for RMs.',
          },
          {
            id: 'compare',
            title: 'Compare',
            path: '/tools/compare',
            description: 'Compare products side by side.',
            planned: [
              'Compare up to 4 funds or strategies',
              'Returns, risk, costs and holdings overlap',
              'Share the comparison with a client',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'admin',
    label: 'Admin',
    items: [
      {
        id: 'user-management',
        title: 'User Management',
        path: '/user-management',
        icon: ShieldCheck,
        adminOnly: true,
        description: 'Manage who can use the platform and what they can do.',
        planned: [
          'Users with their role: Admin, Team lead, RM or Research',
          'Invite, deactivate and change roles',
          'Assign customers to RMs',
        ],
      },
    ],
  },
]

/** Pages outside the sidebar that still need breadcrumbs and titles. */
export const PROFILE_NODE: NavNode = {
  id: 'profile',
  title: 'My Profile',
  path: '/profile',
  description: 'Your details on the platform.',
}

/** Every node in the sidebar, depth first, with its chain of ancestors. */
export function flattenNav(sections: NavSection[] = NAV_SECTIONS) {
  const out: { node: NavNode; trail: NavNode[] }[] = []
  const walk = (node: NavNode, trail: NavNode[]) => {
    out.push({ node, trail })
    node.children?.forEach((child) => walk(child, [...trail, node]))
  }
  sections.forEach((s) => s.items.forEach((n) => walk(n, [])))
  return out
}

export interface NavEntry {
  node: NavNode
  trail: NavNode[]
  /** Title of a page below `node` that isn't in the sidebar, e.g. one calculator */
  leaf?: string
}

/** Pages below a sidebar node, keyed by the node's path: path segment -> title. */
const SUB_PAGES: Record<string, (segment: string) => string | undefined> = {
  '/tools/calculators': (id) => CALCULATORS.find((c) => c.id === id)?.title,
}

/** Finds the node for a route path, with its ancestors (module first). */
export function findNavEntry(pathname: string): NavEntry | undefined {
  if (pathname === PROFILE_NODE.path) return { node: PROFILE_NODE, trail: [] }
  const all = flattenNav()
  const exact = all.find((e) => e.node.path === pathname)
  if (exact) return exact
  const parent = all.find((e) => pathname.startsWith(e.node.path + '/') && SUB_PAGES[e.node.path])
  if (!parent) return undefined
  const leaf = SUB_PAGES[parent.node.path](pathname.slice(parent.node.path.length + 1))
  return leaf ? { ...parent, leaf } : undefined
}

/** True when `pathname` is this node or one of its descendants. */
export function isNodeActive(node: NavNode, pathname: string): boolean {
  if (node.path === pathname) return true
  // A page's own sub-pages (e.g. one calculator under Calculators) keep it active
  if (!node.children && node.path !== '/' && pathname.startsWith(node.path + '/')) return true
  return node.children?.some((c) => isNodeActive(c, pathname)) ?? false
}
