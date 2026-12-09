/**
 * App activity the Billions app shares with the RM, customers' goals, the
 * Allocate model portfolios and tailored-portfolio proposals. Fictional.
 */
import { addDays, addYears, format, subDays, subHours } from 'date-fns'
import { CLIENTS } from '@/mocks/clients'
import { PRODUCTS, seeded } from '@/mocks/products'
import type { Client, RiskProfile } from '@/types/client'
import { toClientModel } from '@/lib/allocateEngine'
import { MASTER_MODELS, PROFILE, UNIVERSE } from '@/mocks/allocate'
import type { AppActivity, Goal, GoalKind, ModelPortfolio, Proposal } from '@/types/engagement'

const TODAY = new Date(2026, 11, 9, 9, 30)
const ymd = (d: Date) => format(d, 'yyyy-MM-dd')
const iso = (d: Date) => d.toISOString()
const roundTo = (n: number, step: number) => Math.round(n / step) * step
const name = (id: string) => PRODUCTS.find((p) => p.id === id)?.name ?? id

/* ---------- Model portfolios ---------- */

/**
 * The client-side model portfolios are the published Allocate master models
 * (Billions Products › MF Portfolio), each resolved to its funds.
 */
export const MODELS: ModelPortfolio[] = MASTER_MODELS.filter((m) => m.status === 'published').map((m) => toClientModel(m, UNIVERSE, PROFILE[m.riskLevel]?.ret ?? 10))

/** The five models before Allocate; kept only so older saved proposals still show a name */
export const LEGACY_MODELS: ModelPortfolio[] = [
  {
    id: 'mp-01',
    name: 'Conservative Income',
    riskLabel: 'Conservative',
    horizon: 'Under 3 years',
    expectedReturn: 7.5,
    funds: [
      { productId: 'mf-sahyadri-corpbond', weight: 40 },
      { productId: 'mf-tejas-short', weight: 30 },
      { productId: 'mf-altiva-baf', weight: 20 },
      { productId: 'mf-kestrel-bluechip', weight: 10 },
    ],
  },
  {
    id: 'mp-02',
    name: 'Balanced Builder',
    riskLabel: 'Moderate',
    horizon: '3 to 5 years',
    expectedReturn: 10,
    funds: [
      { productId: 'mf-kestrel-bluechip', weight: 20 },
      { productId: 'mf-northbridge-flexi', weight: 20 },
      { productId: 'mf-altiva-baf', weight: 20 },
      { productId: 'mf-sahyadri-corpbond', weight: 25 },
      { productId: 'sif-altiva-hybrid-ls', weight: 15 },
    ],
  },
  {
    id: 'mp-03',
    name: 'Growth Compounder',
    riskLabel: 'Moderately aggressive',
    horizon: '5 to 7 years',
    expectedReturn: 12,
    note: 'Tactical tilt until 31 Jan 2027: 4% less equity.',
    funds: [
      { productId: 'mf-northbridge-flexi', weight: 25 },
      { productId: 'mf-kestrel-bluechip', weight: 20 },
      { productId: 'mf-tejas-midcap', weight: 20 },
      { productId: 'mf-sahyadri-flexi', weight: 10 },
      { productId: 'sif-kestrel-equity-ls', weight: 10 },
      { productId: 'mf-sahyadri-corpbond', weight: 15 },
    ],
  },
  {
    id: 'mp-04',
    name: 'Long Horizon Wealth',
    riskLabel: 'Aggressive',
    horizon: '7 years or more',
    expectedReturn: 13.5,
    funds: [
      { productId: 'mf-sahyadri-flexi', weight: 25 },
      { productId: 'mf-kestrel-emerging', weight: 20 },
      { productId: 'mf-tejas-midcap', weight: 20 },
      { productId: 'mf-kestrel-bluechip', weight: 15 },
      { productId: 'sif-northbridge-ex100', weight: 10 },
      { productId: 'mf-tejas-short', weight: 10 },
    ],
  },
  {
    id: 'mp-05',
    name: 'Education Glide',
    riskLabel: 'Moderately aggressive',
    horizon: '7 years or more, moving to debt near the date',
    expectedReturn: 11.5,
    funds: [
      { productId: 'mf-northbridge-flexi', weight: 30 },
      { productId: 'mf-kestrel-bluechip', weight: 25 },
      { productId: 'mf-tejas-midcap', weight: 15 },
      { productId: 'mf-sahyadri-corpbond', weight: 20 },
      { productId: 'mf-tejas-short', weight: 10 },
    ],
  },
]

/** The model each risk profile starts from */
export const MODEL_FOR_RISK: Record<RiskProfile, string> = { conservative: 'am-2', moderate: 'am-4', aggressive: 'am-5' }


/* ---------- Goals ---------- */

const GOAL_SETS: [GoalKind, string, number, number][] = [
  // kind, name, target as a multiple of AUM, years away
  ['retirement', 'Retire at 55', 2.6, 14],
  ['education', 'Daughter’s master’s abroad', 0.35, 6],
  ['home', 'Bigger home in the city', 0.6, 4],
  ['wedding', 'Son’s wedding', 0.2, 8],
  ['wealth', 'Grow wealth', 1.5, 10],
  ['emergency', 'Emergency fund', 0.05, 0],
]

export const GOALS: Goal[] = CLIENTS.filter((c) => c.stage === 'client').flatMap((c) => {
  const rnd = seeded('goal-' + c.id)
  if (rnd() < 0.15) return []
  const n = 1 + Math.floor(rnd() * 3)
  const sets = [...GOAL_SETS].sort(() => rnd() - 0.5).slice(0, n)
  return sets.map(([kind, label, mult, yrs], i) => {
    const target = roundTo(c.aum * mult * (0.7 + rnd() * 0.6), 100000)
    // Some goals are on track, others short
    const current = roundTo(target * (kind === 'emergency' ? 0.6 + rnd() * 0.5 : 0.1 + rnd() * 0.45), 10000)
    return {
      id: `g-${c.id}-${i}`,
      clientId: c.id,
      kind,
      name: label,
      target,
      targetDate: ymd(addYears(TODAY, Math.max(1, yrs + Math.floor(rnd() * 3) - 1))),
      current,
      monthlySip: kind === 'emergency' ? 0 : roundTo(target * (0.001 + rnd() * 0.004), 1000),
      expectedReturn: kind === 'emergency' ? 6.5 : kind === 'education' ? 11.5 : 12,
      modelId: kind === 'emergency' ? 'am-1' : MODEL_FOR_RISK[c.riskProfile],
    }
  })
})

/* ---------- App activity ---------- */

const PRODUCT_POOL = PRODUCTS.filter((p) => p.type !== 'mf' || p.houseView === 'positive')
const CALCS = ['SIP calculator', 'Retirement calculator', 'Capital gains tax calculator', 'Goal planner']

/** Hand-placed signals, so the demo has something to act on */
const SIGNALS: Omit<AppActivity, 'id'>[] = [
  { clientId: 'c-034', at: iso(subHours(TODAY, 3)), kind: 'viewed-product', productId: 'pms-induspeak-leaders', text: 'Opened Indus Peak Focused Leaders (PMS) 4 times this week', signal: 'interest' },
  { clientId: 'c-034', at: iso(subDays(TODAY, 2)), kind: 'used-calculator', text: 'Used the capital gains tax calculator' },
  { clientId: 'c-041', at: iso(subDays(TODAY, 1)), kind: 'linked-accounts', text: 'Tracked all assets: 3 banks, 2 demats and MF Central', signal: 'interest' },
  { clientId: 'c-041', at: iso(subHours(TODAY, 20)), kind: 'viewed-product', productId: 'pf-induspeak-credit-2', text: 'Read about Indus Peak Private Credit Fund II', signal: 'interest' },
  { clientId: 'c-009', at: iso(subDays(TODAY, 1)), kind: 'sip-abandoned', productId: 'mf-tejas-midcap', text: 'Started a ₹50,000 SIP in Tejas Midcap Opportunities and didn’t finish', signal: 'interest' },
  { clientId: 'c-012', at: iso(subDays(TODAY, 2)), kind: 'checkout-abandoned', productId: 'sif-altiva-hybrid-ls', text: 'Left ₹10 L in Altiva Hybrid Long-Short at the payment step', signal: 'interest' },
  { clientId: 'c-019', at: iso(subHours(TODAY, 6)), kind: 'redeem-started', productId: 'mf-northbridge-flexi', text: 'Opened “Redeem” on Northbridge Flexi Cap and backed out', signal: 'risk' },
  { clientId: 'c-027', at: iso(subDays(TODAY, 3)), kind: 'redeem-started', text: 'Checked the redemption value of all funds', signal: 'risk' },
  { clientId: 'c-001', at: iso(subHours(TODAY, 15)), kind: 'proposal-viewed', text: 'Opened your tailored portfolio proposal twice', signal: 'interest' },
  { clientId: 'c-044', at: iso(subDays(TODAY, 4)), kind: 'added-asset', text: 'Added a flat in Banjara Hills worth ₹2.8 Cr' },
  { clientId: 'c-042', at: iso(subDays(TODAY, 3)), kind: 'viewed-product', productId: 'sif-kestrel-equity-ls', text: 'Browsed SIFs: Kestrel Equity Long-Short', signal: 'interest' },
  { clientId: 'c-007', at: iso(subDays(TODAY, 5)), kind: 'consent-expired', text: 'Account Aggregator consent for a bank account expired; values are 34 days old', signal: 'risk' },
]

function generatedActivity(c: Client): Omit<AppActivity, 'id'>[] {
  if (c.stage === 'lead') return []
  const rnd = seeded('act-' + c.id)
  const out: Omit<AppActivity, 'id'>[] = []
  if (c.joinedAt && c.joinedAt >= '2026-10-01') out.push({ clientId: c.id, at: iso(new Date(c.joinedAt + 'T11:00:00')), kind: 'joined', text: 'Verified their mobile and joined the Billions app' })
  // Some clients haven't opened the app in a long while
  const dormant = rnd() < 0.15
  const n = dormant ? 0 : 2 + Math.floor(rnd() * 5)
  for (let i = 0; i < n; i++) {
    const at = subHours(TODAY, 6 + Math.floor(rnd() * 24 * 28))
    const r = rnd()
    if (r < 0.45) out.push({ clientId: c.id, at: iso(at), kind: 'opened-app', text: rnd() < 0.5 ? 'Checked their portfolio' : 'Looked at goal progress' })
    else if (r < 0.75) {
      const p = PRODUCT_POOL[Math.floor(rnd() * PRODUCT_POOL.length)]
      out.push({ clientId: c.id, at: iso(at), kind: 'viewed-product', productId: p.id, text: `Viewed ${p.name}` })
    } else out.push({ clientId: c.id, at: iso(at), kind: 'used-calculator', text: `Used the ${CALCS[Math.floor(rnd() * CALCS.length)]}` })
  }
  if (dormant) out.push({ clientId: c.id, at: iso(subDays(TODAY, 60 + Math.floor(rnd() * 40))), kind: 'opened-app', text: 'Last opened the app' })
  return out
}

export const ACTIVITY: AppActivity[] = [...SIGNALS, ...CLIENTS.flatMap(generatedActivity)]
  .sort((a, b) => b.at.localeCompare(a.at))
  .map((a, i) => ({ ...a, id: `act-${i}` }))

/* ---------- Proposals ---------- */

function proposal(
  clientId: string,
  modelId: string,
  status: Proposal['status'],
  daysAgo: number,
  changes: Record<string, [number, string?]>,
  lumpsum: number,
  sip: number,
  note: string,
  differences: string[],
  ref: number,
): Proposal {
  const model = MODELS.find((m) => m.id === modelId)!
  const created = subDays(TODAY, daysAgo)
  const sent = status === 'draft' ? undefined : addDays(created, 1)
  const lines = model.funds.map((f) => ({ productId: f.productId, modelWeight: f.weight, weight: changes[f.productId]?.[0] ?? f.weight, reason: changes[f.productId]?.[1] }))
  for (const [productId, [weight, reason]] of Object.entries(changes)) {
    if (!lines.some((l) => l.productId === productId)) lines.push({ productId, modelWeight: 0, weight, reason })
  }
  return {
    id: `pr-${ref}`,
    ref: `TP-26-${ref}`,
    clientId,
    modelId,
    lines,
    lumpsum,
    sip,
    note,
    differences,
    status,
    createdAt: iso(created),
    updatedAt: iso(status === 'viewed' || status === 'accepted' || status === 'declined' ? addDays(created, 2) : (sent ?? created)),
    sentAt: sent && iso(sent),
    viewedAt: ['viewed', 'accepted', 'declined'].includes(status) ? iso(addDays(created, 2)) : undefined,
    expiresAt: sent && iso(addDays(sent, 15)),
  }
}

export const MOCK_PROPOSALS: Proposal[] = [
  proposal('c-001', 'am-5', 'viewed', 3, { 'mf-tejas-midcap': [10, 'Already holds a mid-cap fund outside Billions'], 'mf-northbridge-flexi': [25] }, 5000000, 300000, `Aarav, this keeps your long-horizon plan with less in the mid-cap fund you already hold elsewhere. Happy to walk you through it over coffee.`, ['Less in a fund you already hold', 'Bigger flexi cap core'], 1041),
  proposal('c-003', 'am-5', 'accepted', 26, { 'sif-kestrel-equity-ls': [10, 'A SIF cushion for a falling market'], 'mf-kestrel-bluechip': [7] }, 2500000, 150000, 'Rohan, as discussed: a long-short SIF in place of part of the large-cap fund, to soften falls.', ['Adds a long-short SIF', 'Less in large caps'], 1022),
  proposal('c-011', 'am-5', 'sent', 2, { 'mf-tejas-midcap': [20], 'mf-kestrel-bluechip': [12] }, 10000000, 500000, 'Arjun, your model plan with a little more in mid caps, since you have 10+ years.', ['More in mid caps'], 1046),
  proposal('c-022', 'am-4', 'declined', 34, { 'mf-meru-global': [0, 'Prefers to keep money in India'], 'mf-northbridge-flexi': [20] }, 1500000, 75000, 'Pooja, a mix without the international fund, as you asked.', ['No international fund', 'More in flexi cap'], 1009),
  proposal('c-025', 'am-5', 'expired', 40, {}, 2000000, 100000, 'Rahul, here’s the model plan for your long-term money.', [], 1004),
]

export const productName = name
