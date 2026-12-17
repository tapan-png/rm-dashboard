/**
 * Fake API for Dashboard › Product performance. Built from the same holdings,
 * SIPs, orders, model portfolios, proposals and rebalances as Client 360,
 * Order book and SIPs, so every number matches what those screens show:
 *
 * - A client's Billions holding in a product is the sum of their Billions
 *   holdings of that asset class (holdingsOf, which merges what the RM tracked
 *   on a call), and the product's AUM is the sum over clients.
 * - MF Portfolio is the value of each client's model portfolio, as Client 360 ›
 *   Products shows it. It is tracked apart from their own fund holdings, and
 *   shown on MF (and SIF, if a model holds SIFs) as a consolidated reference.
 * - External holdings come from MF Central / Account Aggregator data.
 */
import { addDays, addMonths, differenceInCalendarDays, differenceInMonths, isSameMonth, parseISO, startOfDay, startOfMonth } from 'date-fns'
import { accountsOf, allCustomers, holdingsOf, myCustomers } from '@/api/customers'
import { modelPortfolioOf, type ClientModelPortfolio } from '@/api/modelPortfolio'
import { debitsInMonth, getOrders, getSips, lastDebit } from '@/api/orders'
import { pendingProposalOf, pendingRebalancesOf } from '@/api/rebalanceStatus'
import { catalogProduct } from '@/mocks/catalog'
import { aumHistory, trackingLevel } from '@/mocks/portfolio'
import { PRODUCTS, seeded } from '@/mocks/products'
import type { Client } from '@/types/client'
import type { Order, Sip } from '@/types/order'
import type { AssetClass, PortfolioHolding } from '@/types/portfolio'
import type { ProductType } from '@/types/product'
import type { OpenItem, PerfClientRow, PerfKpis, PerfProduct, ProductPerformanceData } from '@/types/productPerformance'

const roundTo = (n: number, step: number) => Math.round(n / step) * step

/** Asset classes in each product, as Client 360 › Portfolio groups them */
const CLASSES: Record<Exclude<PerfProduct, 'mf-portfolio'>, AssetClass[]> = {
  mf: ['mf'],
  sif: ['sif'],
  pms: ['pms'],
  aif: ['private', 'startups', 'cat3'],
}

/** Product types in the shelf and order book, for orders and SIPs */
const SHELF_TYPES: Record<PerfProduct, ProductType[]> = {
  mf: ['mf'],
  sif: ['sif'],
  pms: ['pms'],
  'mf-portfolio': [],
  aif: ['private', 'cat3'],
}

/** Statuses still in flight, as in the order book's "Open" filter */
const OPEN: Order['status'][] = ['awaiting', 'approved', 'processing']
/** SIP instalments and interest checks aren't money moving today */
const NOT_MONEY: Order['type'][] = ['sip', 'stp', 'swp', 'interest']

const typeOf = (productId: string) => catalogProduct(productId)?.type

/* ---------- Model portfolios ---------- */

/** Share of a model portfolio's weight in SIFs, 0–1 */
function sifShare(pf: ClientModelPortfolio) {
  const total = pf.lines.reduce((s, l) => s + l.weight, 0)
  if (!total) return 0
  return pf.lines.filter((l) => typeOf(l.productId) === 'sif').reduce((s, l) => s + l.weight, 0) / total
}

/** What went in when the portfolio started (lump sum) */
const startAmount = (pf: ClientModelPortfolio) => pf.events.find((e) => e.kind === 'started')?.amount ?? pf.invested

/**
 * Annualised money-weighted return of a model portfolio: the opening lump sum,
 * then one SIP instalment a month until the invested total is reached, against
 * today's value. Null for portfolios under two months old.
 */
function portfolioXirr(pf: ClientModelPortfolio, now: Date): number | null {
  const start = parseISO(pf.startedAt)
  if (differenceInCalendarDays(now, start) < 60 || pf.invested <= 0) return null
  const flows: { t: number; amount: number }[] = [{ t: 0, amount: -startAmount(pf) }]
  if (pf.sip > 0) {
    const n = Math.max(0, Math.round((pf.invested - startAmount(pf)) / pf.sip))
    for (let k = 1; k <= n; k++) flows.push({ t: differenceInCalendarDays(addMonths(start, k), start) / 365, amount: -pf.sip })
  }
  const end = differenceInCalendarDays(now, start) / 365
  flows.push({ t: end, amount: pf.value })
  const npv = (r: number) => flows.reduce((s, f) => s + f.amount / Math.pow(1 + r, f.t), 0)
  // Bisection: NPV falls as the rate rises
  let lo = -0.9
  let hi = 5
  if (npv(lo) * npv(hi) > 0) return null
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2
    if (npv(mid) > 0) lo = mid
    else hi = mid
  }
  return +(((lo + hi) / 2) * 100).toFixed(1)
}

/** Month-end values: nothing before it started, then rising from the lump sum to today's value */
function portfolioTrend(pf: ClientModelPortfolio, months: string[]): number[] {
  const startMonth = pf.startedAt.slice(0, 7)
  const live = months.filter((m) => m >= startMonth)
  const first = startAmount(pf)
  return months.map((m) => {
    if (m < startMonth) return 0
    const i = live.indexOf(m)
    return live.length <= 1 ? pf.value : Math.round(first + ((pf.value - first) * i) / (live.length - 1))
  })
}

/* ---------- AIF commitments ---------- */

interface Commitment {
  clientId: string
  committed: number
  drawn: number
  /** Next capital call, if any is scheduled */
  call?: { due: Date; amount: number }
}

/**
 * Private funds and startup funds call money over time: what the client has
 * put in so far is the drawn share of their commitment, using the fund's own
 * drawn %. Cat III funds are open-ended and fully drawn.
 */
function commitmentOf(h: PortfolioHolding, now: Date): Commitment {
  if (h.assetClass === 'cat3') return { clientId: h.clientId, committed: h.invested, drawn: h.invested }
  const p = h.productId ? PRODUCTS.find((x) => x.id === h.productId) : undefined
  const drawnPct = p?.privateDetails?.drawnPct ?? 50
  const committed = Math.max(h.invested, roundTo(h.invested / (drawnPct / 100), 100000))
  const undrawn = committed - h.invested
  if (undrawn <= 0) return { clientId: h.clientId, committed, drawn: h.invested }
  const rnd = seeded(`capital-call-${h.clientId}-${h.name}`)
  const due = addDays(startOfDay(now), 3 + Math.floor(rnd() * 55))
  return { clientId: h.clientId, committed, drawn: h.invested, call: { due, amount: Math.min(undrawn, roundTo(committed * (0.08 + rnd() * 0.07), 10000)) } }
}

/* ---------- SIP potential ---------- */

/**
 * How much more a client could put into SIPs each month, from what we see in
 * their tracked mutual funds: their observed monthly investing elsewhere
 * (taken as 40% of what they put in, spread over the months held, at least
 * twelve; the rest is lump sums) with a 20–30% uplift, plus 1% of
 * idle bank balances, less every SIP they already run with Billions. Floored
 * at zero and rounded to ₹1,000. Null when their mutual funds aren't tracked.
 */
function sipPotential(c: Client, holdings: PortfolioHolding[], mfTracked: boolean, currentSips: number, now: Date): number | null {
  if (!mfTracked) return null
  const observed = holdings
    .filter((h) => h.source !== 'billions' && h.assetClass === 'mf')
    .reduce((s, h) => s + (0.4 * h.invested) / Math.max(12, differenceInMonths(now, parseISO(h.since))), 0)
  const idle = holdings.filter((h) => h.source !== 'billions' && h.assetClass === 'cash').reduce((s, h) => s + h.value, 0)
  const uplift = 1.2 + seeded('sip-potential-' + c.id)() * 0.1
  return Math.max(0, roundTo(observed * uplift + idle * 0.01 - currentSips, 1000))
}

/* ---------- Everything together ---------- */

const running = (s: Sip, now: Date) => s.status === 'active' && parseISO(s.endDate) >= startOfDay(now)

/** Clients the signed-in RM looks after, or everyone on Billions for admins. Leads hold nothing. */
const scopeClients = (firm: boolean) => (firm ? allCustomers() : myCustomers()).filter((c) => c.stage !== 'lead')

/** Orders and SIPs load in parallel, each with the usual 200–400 ms fake delay. */
export async function getProductPerformance(product: PerfProduct, firm: boolean, now: Date = new Date()): Promise<ProductPerformanceData> {
  const [orders, sips] = await Promise.all([getOrders(), getSips()])
  const customers = scopeClients(firm)
  const inScope = new Set(customers.map((c) => c.id))
  const shelf = SHELF_TYPES[product]
  const ofProduct = (productId: string) => shelf.includes(typeOf(productId) as ProductType)

  const scopedSips = sips.filter((s) => inScope.has(s.clientId))
  const scopedOrders = orders.filter((o) => inScope.has(o.clientId))
  const sipsBy = new Map<string, Sip[]>()
  for (const s of scopedSips) sipsBy.set(s.clientId, [...(sipsBy.get(s.clientId) ?? []), s])

  const months = (customers[0] ? aumHistory(customers[0]) : []).map((p) => p.month)
  const rows: PerfClientRow[] = []
  const commitments: Commitment[] = []
  let viaPortfolio = 0
  let portfolioHoldsIt = false

  for (const c of customers) {
    const holdings = holdingsOf(c.id)
    const pf = modelPortfolioOf(c.id)
    const accounts = accountsOf(c.id)
    const mfTracked = accounts.some((a) => a.kind === 'Mutual fund folios') || holdings.some((h) => h.source !== 'billions' && h.assetClass === 'mf')
    const tracked = trackingLevel(c) !== 'none'
    const clientSips = (sipsBy.get(c.id) ?? []).filter((s) => running(s, now))
    const sipIn = (types: ProductType[]) => clientSips.filter((s) => types.includes(typeOf(s.productId) as ProductType)).reduce((s, x) => s + x.amount, 0)
    const allSips = sipIn(['mf', 'sif']) + (pf?.sip ?? 0)
    const externalMf = holdings.filter((h) => h.source !== 'billions' && h.assetClass === 'mf').reduce((s, h) => s + h.value, 0)

    let billions = 0
    let external = 0
    let invested = 0
    let xirrNum = 0
    let xirrDen = 0
    let trend: number[]
    let sip = 0
    let undrawn: number | undefined

    if (product === 'mf-portfolio') {
      if (!pf) continue
      billions = pf.value
      invested = pf.invested
      // Funds they hold outside Billions: what could move into the plan
      external = externalMf
      const x = portfolioXirr(pf, now)
      if (x !== null) {
        xirrNum = x * pf.value
        xirrDen = pf.value
      }
      trend = portfolioTrend(pf, months)
      sip = pf.sip
    } else {
      const classes = CLASSES[product]
      const mine = holdings.filter((h) => classes.includes(h.assetClass))
      const bil = mine.filter((h) => h.source === 'billions')
      billions = bil.reduce((s, h) => s + h.value, 0)
      external = mine.filter((h) => h.source !== 'billions').reduce((s, h) => s + h.value, 0)
      invested = bil.reduce((s, h) => s + h.invested, 0)
      for (const h of bil)
        if (h.xirr !== undefined) {
          xirrNum += h.xirr * h.value
          xirrDen += h.value
        }
      // The client's Billions history, in this product's share of it today
      const share = c.aum > 0 ? billions / c.aum : 0
      trend = c.stage === 'client' ? aumHistory(c).map((p) => Math.round(p.billions * share)) : months.map(() => 0)
      if (trend.length) trend[trend.length - 1] = billions
      sip = product === 'mf' || product === 'sif' ? sipIn(shelf) : 0
      if (product === 'aif') {
        const cs = bil.map((h) => commitmentOf(h, now))
        commitments.push(...cs)
        undrawn = cs.reduce((s, x) => s + x.committed - x.drawn, 0)
      }
      if (pf && (product === 'mf' || product === 'sif')) {
        const sifPart = Math.round(pf.value * sifShare(pf))
        if (product === 'sif' && sifPart > 0) portfolioHoldsIt = true
        viaPortfolio += product === 'mf' ? pf.value - sifPart : sifPart
      }
      if (billions <= 0 && external <= 0) continue
    }

    const returns = billions - invested
    rows.push({
      clientId: c.id,
      name: c.name,
      city: c.city,
      segment: c.segment,
      billions,
      external,
      shareOfWallet: billions + external > 0 ? billions / (billions + external) : null,
      sip,
      sipPotential: ['mf', 'sif', 'mf-portfolio'].includes(product) ? sipPotential(c, holdings, mfTracked, allSips, now) : null,
      mfTracked,
      tracked,
      invested,
      returns,
      returnsPct: invested > 0 && billions > 0 ? (returns / invested) * 100 : null,
      xirr: xirrDen ? +(xirrNum / xirrDen).toFixed(1) : null,
      trend,
      undrawn,
    })
  }

  /* KPIs */
  const holders = rows.filter((r) => r.billions > 0)
  const aum = rows.reduce((s, r) => s + r.billions, 0)
  const aumTrend = months.map((_, i) => rows.reduce((s, r) => s + (r.trend[i] ?? 0), 0))
  const prev = aumTrend.length > 1 ? aumTrend[aumTrend.length - 2] : 0
  const xirrDen = holders.filter((r) => r.xirr !== null).reduce((s, r) => s + r.billions, 0)

  // SIPs
  let sipCount = 0
  let sipMonthly = 0
  if (product === 'mf-portfolio') {
    const withSip = rows.filter((r) => r.sip > 0)
    sipCount = withSip.length
    sipMonthly = withSip.reduce((s, r) => s + r.sip, 0)
  } else if (product === 'mf' || product === 'sif') {
    const live = scopedSips.filter((s) => running(s, now) && ofProduct(s.productId))
    sipCount = live.length
    sipMonthly = live.reduce((s, x) => s + x.amount, 0)
  }

  // Money in and out this month: completed buys and SIP debits, less redemptions (as Home works it out)
  let inflow = 0
  let outflow = 0
  if (product === 'mf-portfolio') {
    for (const r of rows) {
      const pf = modelPortfolioOf(r.clientId)!
      for (const e of pf.events) {
        if (!isSameMonth(parseISO(e.at), now)) continue
        if (e.kind === 'started') inflow += e.amount ?? 0
        if (e.kind === 'withdraw') outflow += e.amount ?? 0
      }
      const debit = new Date(now.getFullYear(), now.getMonth(), pf.sipDay)
      if (pf.sip > 0 && debit <= now && parseISO(pf.startedAt) < startOfMonth(now)) inflow += pf.sip
    }
  } else {
    const done = scopedOrders.filter((o) => o.status === 'completed' && isSameMonth(parseISO(o.updatedAt), now) && ofProduct(o.productId))
    inflow = done.filter((o) => o.type === 'lumpsum').reduce((s, o) => s + o.amount, 0)
    outflow = done.filter((o) => o.type === 'redeem').reduce((s, o) => s + o.amount, 0)
    if (product === 'mf' || product === 'sif')
      inflow += debitsInMonth(scopedSips.filter((s) => ofProduct(s.productId)), now, now)
        .filter((d) => d.status === 'success')
        .reduce((s, d) => s + d.sip.amount, 0)
  }

  const kpis: PerfKpis = {
    aum,
    aumTrend,
    aumChangePct: prev ? ((aum - prev) / prev) * 100 : null,
    clients: holders.length,
    investedClients: customers.filter((c) => c.stage === 'client').length,
    sipCount,
    sipMonthly,
    netInflow: inflow - outflow,
    inflow,
    outflow,
    xirr: xirrDen ? +(holders.reduce((s, r) => s + (r.xirr ?? 0) * (r.xirr !== null ? r.billions : 0), 0) / xirrDen).toFixed(1) : null,
    external: rows.reduce((s, r) => s + r.external, 0),
    externalClients: rows.filter((r) => r.external > 0).length,
  }
  if (product === 'mf' || product === 'sif') kpis.consolidated = { total: aum + viaPortfolio, viaPortfolio, portfolioHoldsIt: product === 'mf' ? viaPortfolio > 0 : portfolioHoldsIt }
  if (product === 'pms') {
    kpis.strategies = new Set(customers.flatMap((c) => holdingsOf(c.id).filter((h) => h.source === 'billions' && h.assetClass === 'pms').map((h) => h.name))).size
    kpis.avgTicket = holders.length ? aum / holders.length : 0
  }
  if (product === 'aif') {
    kpis.committed = commitments.reduce((s, x) => s + x.committed, 0)
    kpis.drawn = commitments.reduce((s, x) => s + x.drawn, 0)
  }

  /* Open items */
  const nameOf = new Map(customers.map((c) => [c.id, c.name]))
  const firstClients = (ids: string[]) => [...new Set(ids)].slice(0, 3).map((id) => ({ id, name: nameOf.get(id) ?? 'Client' }))
  const onlyClient = (ids: string[], tab: string, fallback: string) => (new Set(ids).size === 1 ? `/customers/clients/${ids[0]}?tab=${tab}` : fallback)
  const items: OpenItem[] = []
  const add = (item: Omit<OpenItem, 'clients' | 'clientCount'>, ids: string[]) => item.count > 0 && items.push({ ...item, clients: firstClients(ids), clientCount: new Set(ids).size })

  if (shelf.length) {
    const open = scopedOrders.filter((o) => OPEN.includes(o.status) && ofProduct(o.productId))
    const money = open.filter((o) => o.type !== 'interest')
    const awaiting = money.filter((o) => o.status === 'awaiting').length
    add(
      {
        id: 'orders',
        label: 'Orders waiting',
        count: money.length,
        amount: money.filter((o) => !NOT_MONEY.includes(o.type)).reduce((s, o) => s + o.amount, 0),
        hint: `${awaiting} waiting for the client to approve, ${money.length - awaiting} with the fund house`,
        to: `/orders/book?status=open${shelf.length === 1 ? `&product=${shelf[0]}` : ''}`,
        action: 'Order book',
        tone: 'warn',
      },
      money.map((o) => o.clientId),
    )
    const interest = open.filter((o) => o.type === 'interest')
    add(
      {
        id: 'interest',
        label: 'Interest checks not answered',
        count: interest.length,
        amount: interest.reduce((s, o) => s + o.amount, 0),
        hint: 'Asked in the app whether they want in; no answer yet',
        to: `/orders/book?status=open&type=interest${shelf.length === 1 ? `&product=${shelf[0]}` : ''}`,
        action: 'Order book',
        tone: 'info',
      },
      interest.map((o) => o.clientId),
    )
  }

  if (product === 'mf' || product === 'sif') {
    const mine = scopedSips.filter((s) => ofProduct(s.productId))
    const live = mine.filter((s) => running(s, now))
    const failed = live.filter((s) => lastDebit(s, now)?.status === 'failed')
    add({ id: 'failed-sip', label: 'SIP debits failed', count: failed.length, amount: failed.reduce((s, x) => s + x.amount, 0), hint: 'Last debit bounced; remind them to keep a balance', to: '/orders/sips', action: 'SIPs', tone: 'risk' }, failed.map((s) => s.clientId))
    const expiring = live.filter((s) => s.mandate.status === 'expiring')
    add({ id: 'mandate', label: 'Mandates expiring', count: expiring.length, hint: 'Ask them to renew the bank mandate before the next debit', to: '/orders/sips', action: 'SIPs', tone: 'warn' }, expiring.map((s) => s.clientId))
    const ending = live.filter((s) => differenceInCalendarDays(parseISO(s.endDate), now) <= 30)
    add({ id: 'sip-ending', label: 'SIPs ending in 30 days', count: ending.length, amount: ending.reduce((s, x) => s + x.amount, 0), hint: 'Extend them or start a new one', to: '/orders/sips', action: 'SIPs', tone: 'info' }, ending.map((s) => s.clientId))
  }

  if (product === 'mf-portfolio') {
    const proposals = customers.map((c) => pendingProposalOf(c.id, now)).filter((p) => p !== undefined)
    const pIds = proposals.map((p) => p.proposal.clientId)
    add(
      {
        id: 'proposal',
        label: 'Proposals not acted on',
        count: proposals.length,
        amount: proposals.reduce((s, p) => s + p.proposal.lumpsum, 0),
        hint: `Sent to the app, not accepted yet; ${proposals.filter((p) => !p.opened).length} not opened`,
        to: onlyClient(pIds, 'products', '/customers/clients?view=waiting'),
        action: 'Waiting on client',
        tone: 'info',
      },
      pIds,
    )
    const rebalances = rows.flatMap((r) => pendingRebalancesOf(r.clientId, now))
    const rIds = rebalances.map((r) => r.clientId)
    add(
      {
        id: 'rebalance',
        label: 'Rebalances not done',
        count: new Set(rIds).size,
        hint: `${rebalances.length} rebalance ${rebalances.length === 1 ? 'update' : 'updates'} waiting for approval in the app`,
        to: onlyClient(rIds, 'products', '/customers/clients?view=waiting'),
        action: 'Waiting on client',
        tone: 'warn',
      },
      rIds,
    )
  }

  if (product === 'aif') {
    const calls = commitments.filter((x) => x.call && differenceInCalendarDays(x.call.due, now) <= 30)
    const cIds = calls.map((x) => x.clientId)
    add(
      {
        id: 'capital-call',
        label: 'Capital calls in 30 days',
        count: calls.length,
        amount: calls.reduce((s, x) => s + (x.call?.amount ?? 0), 0),
        hint: 'Remind them to keep the money ready in their bank',
        to: onlyClient(cIds, 'portfolio', `/customers/clients/${cIds[0] ?? ''}?tab=portfolio`),
        action: 'Client 360',
        tone: 'warn',
      },
      cIds,
    )
  }

  return { product, scope: firm ? 'firm' : 'mine', kpis, openItems: items, rows, months }
}
