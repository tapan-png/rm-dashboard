/**
 * App activity the Billions app shares with the RM, customers' goals, the
 * Allocate model portfolios and tailored-portfolio proposals. Fictional.
 */
import { addDays, addYears, format, subDays, subHours } from 'date-fns'
import { CLIENTS } from '@/mocks/clients'
import { PRODUCTS, seeded } from '@/mocks/products'
import { catalogProduct } from '@/mocks/catalog'
import type { Client, RiskProfile } from '@/types/client'
import { toClientModel } from '@/lib/allocateEngine'
import { MASTER_MODELS, PROFILE, UNIVERSE } from '@/mocks/allocate'
import type { AppActivity, Goal, GoalKind, ModelPortfolio, Proposal } from '@/types/engagement'

const TODAY = new Date(2026, 11, 9, 9, 30)
const ymd = (d: Date) => format(d, 'yyyy-MM-dd')
const iso = (d: Date) => d.toISOString()
const roundTo = (n: number, step: number) => Math.round(n / step) * step
const name = (id: string) => catalogProduct(id)?.name ?? id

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

const APP_GOALS: Goal[] = CLIENTS.filter((c) => c.stage === 'client').flatMap((c) => {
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

/** Cash clients want kept liquid, whatever else they do: [client, ₹, what for, who set it, review by] */
const CASH_RESERVES: [string, number, string, 'client' | 'rm', string][] = [
  ['c-001', 4000000, 'Family expenses for six months, and advance tax in March', 'rm', '2027-03-31'],
  ['c-005', 15000000, 'The family office keeps this ready for capital calls', 'rm', '2027-06-30'],
  ['c-010', 5000000, 'Medical and household costs', 'client', '2027-04-30'],
  ['c-015', 10000000, 'Lalitha’s care at home', 'rm', '2027-09-30'],
  ['c-017', 6000000, 'Living costs for two years after retiring', 'client', '2027-12-31'],
  ['c-019', 7500000, 'Down payment on the new flat', 'rm', '2027-03-15'],
  ['c-022', 1000000, 'Three months of salaries at the clinic', 'client', '2027-06-30'],
  ['c-033', 1200000, 'Emergencies', 'client', '2027-11-30'],
  ['c-060', 7500000, 'Working capital for the mills', 'rm', '2027-03-31'],
]

export const GOALS: Goal[] = [
  ...APP_GOALS,
  ...CASH_RESERVES.map(
    ([clientId, target, purpose, setBy, targetDate]): Goal => ({ id: `g-${clientId}-reserve`, clientId, kind: 'cash-reserve', name: 'Cash Reserve', target, targetDate, current: 0, monthlySip: 0, expectedReturn: 0, inflation: 0, setBy, purpose }),
  ),
]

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
  // Waiting for the Investment Committee (Investment Committee page)
  withIc(
    proposal('o-101', 'am-6', 'ic-review', 6, { 'sif-kestrel-equity-ls': [10, 'A long-short SIF to soften falls; accredited, well above ₹10 L'], 'mf-northbridge-flexi': [20, 'Funds the SIF'], 'mf-kestrel-bluechip': [7, 'Funds the SIF'] }, 25000000, 500000, 'Pranav, the aggressive plan you asked for after our call, with a long-short SIF so the falls hurt less.', ['Aggressive Growth instead of Growth', 'Adds a long-short SIF', 'Less in flexi and large caps'], 1051),
    ['Uses Aggressive Growth instead of Growth for their risk profile, which is riskier', '2 funds’ weights changed', 'Adds a fund from outside the model', '₹3.1 Cr (lump sum plus a year of SIP) is above the ₹1 Cr an RM can send on their own'],
  ),
  withIc(
    proposal('c-005', 'am-5', 'ic-review', 3, { 'mf-tejas-midcap': [20, 'Long horizon; adds to mid caps after the correction'], 'mf-aster-smallcap': [12], 'mf-sahyadri-corpbond': [8, 'Already holds ₹3.4 Cr in bonds and FDs outside Billions'] }, 15000000, 300000, 'Kabir, your Growth plan leaning a little more to mid and small caps, since your bonds and FDs outside Billions already cover the debt side.', ['More in mid and small caps', 'Less in debt funds'], 1053),
    ['3 funds’ weights changed', '1 action added outside the model’s plan'],
    {
      actions: [
        { id: 'a1', kind: 'switch', name: 'Coromandel Flexi Cap Fund', productId: 'mf-coromandel-flexi', toName: name('mf-northbridge-flexi'), toProductId: 'mf-northbridge-flexi', amount: 4200000, note: 'Coromandel is hold only after research cut its score; Northbridge is the model’s flexi cap pick. Units are over a year old, so no exit load.' },
        { id: 'a2', kind: 'buy', name: name('mf-tejas-midcap'), productId: 'mf-tejas-midcap', amount: 4500000, note: 'Brings mid caps to the plan’s 20%.' },
        { id: 'a3', kind: 'buy', name: name('mf-aster-smallcap'), productId: 'mf-aster-smallcap', amount: 3000000, note: 'Small caps to 12%, inside the model’s tactical range.' },
        { id: 'a4', kind: 'buy', name: name('mf-kestrel-bluechip'), productId: 'mf-kestrel-bluechip', amount: 2500000, note: 'Tops up the large-cap core.' },
        { id: 'a5', kind: 'buy', name: name('mf-sahyadri-corpbond'), productId: 'mf-sahyadri-corpbond', amount: 2500000, note: 'A smaller debt fund position, since bonds outside Billions already cover most of it.' },
        { id: 'a6', kind: 'buy', name: name('mf-banyan-gold'), productId: 'mf-banyan-gold', amount: 1500000, note: 'Gold to the model’s 10%.' },
        { id: 'a7', kind: 'buy', name: name('mf-meru-global'), productId: 'mf-meru-global', amount: 1000000, note: 'A small international sleeve, as in the model.' },
        { id: 'a8', kind: 'sip', name: name('mf-northbridge-flexi'), productId: 'mf-northbridge-flexi', amount: 100000, note: 'Monthly into the flexi cap core.' },
        { id: 'a9', kind: 'sip', name: name('mf-tejas-midcap'), productId: 'mf-tejas-midcap', amount: 100000, note: 'Monthly into mid caps.' },
        { id: 'a10', kind: 'sip', name: name('mf-aster-smallcap'), productId: 'mf-aster-smallcap', amount: 50000, note: 'Monthly into small caps.' },
        { id: 'a11', kind: 'sip', name: name('mf-kestrel-bluechip'), productId: 'mf-kestrel-bluechip', amount: 50000, note: 'Monthly into large caps.' },
        { id: 'a12', kind: 'stp', name: name('mf-meru-liquid'), productId: 'mf-meru-liquid', toName: name('mf-tejas-midcap'), toProductId: 'mf-tejas-midcap', amount: 500000, months: 12, note: 'Moves the ₹60 L parked in liquid into mid caps over a year.', manual: true },
        { id: 'a13', kind: 'hold', name: 'Bonds and FDs outside Billions', amount: 34000000, note: 'Stay as they are; they cover the debt side of the plan.' },
      ],
      before: { buckets: { equity: 58, debt: 22, alternatives: 6, gold: 4, cash: 10 }, caps: { large: 52, mid: 24, small: 12, us: 12 }, total: 312000000 },
      after: { buckets: { equity: 63.5, debt: 21, alternatives: 6, gold: 5.5, cash: 4 }, caps: { large: 48, mid: 27, small: 14, us: 11 }, total: 312000000 },
    },
  ),
  withIc(
    proposal('o-104', 'am-4', 'ic-review', 2, { 'mf-meru-global': [0, 'Already holds US stocks through LRS'], 'mf-northbridge-flexi': [20, 'Takes the international weight'] }, 8000000, 200000, 'Ankita, the Balanced plan without the international fund, since your US shares already give you that exposure.', ['No international fund', 'More in flexi cap'], 1054),
    ['1 fund’s weight changed', 'Skips a fund in the model', '₹1.04 Cr (lump sum plus a year of SIP) is above the ₹1 Cr an RM can send on their own'],
  ),
  withIc(
    proposal('o-105', 'am-5', 'ic-review', 0, { 'mf-banyan-largecap': [0, 'One large-cap fund is simpler to track'], 'mf-kestrel-bluechip': [25] }, 4000000, 100000, 'Rakesh, your Growth plan with a single large-cap fund, as you asked for fewer funds.', ['One large-cap fund instead of two'], 1055),
    ['1 fund’s weight changed', 'Skips a fund in the model'],
  ),
]

/** A seeded proposal waiting for the Investment Committee: not sent, no expiry yet */
function withIc(p: Proposal, icReasons: string[], extra: Partial<Proposal> = {}): Proposal {
  return { ...p, sentAt: undefined, expiresAt: undefined, updatedAt: p.createdAt, icReasons, ...extra }
}

export const productName = name
