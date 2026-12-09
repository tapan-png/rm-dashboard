/**
 * Turns a model portfolio plan into a proposal: today's allocation against the
 * new one, the market-cap split before and after, and the actions that get
 * there (hold, sell, switch, buy, SIP, STP, SWP), each with a note written from
 * the data that the RM can rewrite.
 */
import { addMonths, differenceInMonths, format, parseISO } from 'date-fns'
import { equitySplit, CAP_LABEL, type CapBucket } from '@/features/customers/insights'
import { formatCompactINR } from '@/lib/format'
import { productName } from '@/mocks/engagement'
import { DEBT_CATEGORIES } from '@/mocks/portfolio'
import { PRODUCTS } from '@/mocks/products'
import type { AllocationSnapshot, Goal, ProposalAction, ProposalLine } from '@/types/engagement'
import { BUCKET_ORDER, type AssetBucket, type PortfolioHolding } from '@/types/portfolio'
import type { Product } from '@/types/product'
import { goalProgress } from '../goalMath'
import { fundActions } from '../fundActions'

/** Lump sums at or above this go into equity over months, through an STP */
export const STP_FROM = 1000000
const STP_MONTHS = 6
/** Where STP money waits */
const PARKING_FUND = 'mf-meru-liquid'

export const productBucket = (p?: Product): AssetBucket => (!p ? 'equity' : p.type === 'sif' ? 'alternatives' : p.category === 'Gold FoF' ? 'gold' : DEBT_CATEGORIES.has(p.category) ? 'debt' : 'equity')
const product = (id?: string) => PRODUCTS.find((p) => p.id === id)
const round = (v: number, to = 500) => Math.round(v / to) * to
let seq = 0
const nextId = () => `a-${Date.now().toString(36)}-${(seq++).toString(36)}`

interface PlanInput {
  holdings: PortfolioHolding[]
  lines: ProposalLine[]
  lumpsum: number
  sip: number
  goals: Goal[]
  firstName: string
  now: Date
}

/** The actions, newest money last; notes are drafts for the RM */
export function buildActions({ holdings, lines, lumpsum, sip, goals, firstName, now }: PlanInput): ProposalAction[] {
  const out: ProposalAction[] = []
  const live = lines.filter((l) => l.weight > 0)
  const planEquity = live.filter((l) => productBucket(product(l.productId)) === 'equity').sort((a, b) => b.weight - a.weight)
  const planDebt = live.find((l) => productBucket(product(l.productId)) === 'debt')?.productId ?? PARKING_FUND

  // 1. What they hold in funds today: the same rules as the Analysis tab
  const planIds = [...live].sort((x, y) => y.weight - x.weight).map((l) => l.productId)
  for (const fa of fundActions(holdings, now, planIds)) {
    const h = fa.holding
    if (fa.kind === 'switch' && fa.to)
      out.push({ id: nextId(), kind: 'switch', name: h.name, productId: h.productId, toName: fa.to.name, toProductId: fa.to.id, amount: h.value, note: fa.reason })
    else if (fa.kind === 'redeem') out.push({ id: nextId(), kind: 'sell', name: h.name, productId: h.productId, amount: h.value, note: fa.reason })
    else out.push({ id: nextId(), kind: 'hold', name: h.name, productId: h.productId, amount: h.value, note: fa.reason })
  }

  // 2. New money now
  if (lumpsum > 0) {
    const equityShare = planEquity.reduce((s, l) => s + l.weight, 0) / 100
    const viaStp = lumpsum >= STP_FROM && equityShare > 0
    for (const l of live) {
      const p = product(l.productId)
      const amount = round((lumpsum * l.weight) / 100, 1000)
      if (!amount) continue
      if (viaStp && productBucket(p) === 'equity') continue
      out.push({ id: nextId(), kind: 'buy', name: productName(l.productId), productId: l.productId, amount, note: `${l.weight}% of the ${formatCompactINR(lumpsum)} going in now${p?.category ? `, for the ${p.category.toLowerCase()} part of the plan` : ''}.` })
    }
    if (viaStp) {
      const equityAmount = round(lumpsum * equityShare, 1000)
      out.push({ id: nextId(), kind: 'buy', name: productName(PARKING_FUND), productId: PARKING_FUND, amount: equityAmount, note: `The equity part, ${formatCompactINR(equityAmount)}, waits here and moves into equity over ${STP_MONTHS} months, so it isn’t all invested at one market level.` })
      for (const l of planEquity) {
        const monthly = round((lumpsum * l.weight) / 100 / STP_MONTHS, 1000)
        out.push({ id: nextId(), kind: 'stp', name: productName(PARKING_FUND), productId: PARKING_FUND, toName: productName(l.productId), toProductId: l.productId, amount: monthly, months: STP_MONTHS, note: `${formatCompactINR(monthly)} a month for ${STP_MONTHS} months, building up to its ${l.weight}% share.` })
      }
    }
  }

  // 3. Monthly SIPs, split by weight
  if (sip > 0) {
    for (const l of live) {
      const amount = round((sip * l.weight) / 100)
      if (amount < 500) continue
      out.push({ id: nextId(), kind: 'sip', name: productName(l.productId), productId: l.productId, amount, note: `${l.weight}% of the ${formatCompactINR(sip)} monthly SIP.` })
    }
  }

  // 4. Goals coming up: move to safety before they're due, or draw an income
  const from = planEquity[0]?.productId
  for (const g of goals) {
    const months = differenceInMonths(parseISO(g.targetDate), now)
    const need = goalProgress(g, now).needed
    if (g.kind === 'retirement' && months <= 12) {
      const monthly = round((need * 0.05) / 12, 1000)
      const start = months > 0 ? parseISO(g.targetDate) : addMonths(now, 1)
      out.push({ id: nextId(), kind: 'swp', name: productName(planDebt), productId: planDebt, amount: monthly, startsOn: format(start, 'yyyy-MM-dd'), note: `Income for ${g.name.toLowerCase()}: ${formatCompactINR(monthly)} a month from ${format(start, 'MMM yyyy')}, about 5% of the corpus a year, so it should last.` })
    } else if (from && months > 6 && months <= 36 && g.kind !== 'emergency') {
      const toMove = Math.min(g.current || need, need)
      const monthly = round(toMove / 12, 1000)
      if (monthly > 0)
        out.push({ id: nextId(), kind: 'stp', name: productName(from), productId: from, toName: productName(planDebt), toProductId: planDebt, amount: monthly, months: 12, note: `${g.name} is due ${format(parseISO(g.targetDate), 'MMM yyyy')}. Move ${formatCompactINR(monthly)} a month from equity to debt over a year so a fall near the date doesn’t hurt it.` })
    }
  }

  return out.map((a) => ({ ...a, note: a.note.replace(/\s+/g, ' ').replace('the client', firstName) }))
}

/** % by asset class and the equity's cap split, for any set of holdings */
export function snapshot(holdings: PortfolioHolding[]): AllocationSnapshot {
  const total = holdings.reduce((s, h) => s + h.value, 0) || 1
  const buckets: Record<string, number> = {}
  for (const b of BUCKET_ORDER) {
    const v = holdings.filter((h) => h.bucket === b).reduce((s, h) => s + h.value, 0)
    if (v > 0) buckets[b] = (v / total) * 100
  }
  const split = equitySplit(holdings)
  const caps: Record<string, number> = {}
  for (const [k, v] of split.caps) if (v > 0) caps[k] = (v / (split.total || 1)) * 100
  return { buckets, caps, total }
}

/** Today's holdings with the actions applied: what the portfolio looks like once it's all done */
export function afterActions(holdings: PortfolioHolding[], actions: ProposalAction[], lumpsum: number): PortfolioHolding[] {
  const template = holdings[0]
  const fake = (productId: string, value: number): PortfolioHolding => {
    const p = product(productId)
    return { ...(template ?? ({} as PortfolioHolding)), id: `plan-${productId}`, source: 'billions', assetClass: p?.type === 'sif' ? 'sif' : 'mf', bucket: productBucket(p), name: p?.name ?? productId, productId, value, invested: value }
  }
  let list = holdings.map((h) => ({ ...h }))
  const add = (productId: string, value: number) => {
    const ex = list.find((h) => h.productId === productId && h.source === 'billions')
    if (ex) ex.value += value
    else list.push(fake(productId, value))
  }
  for (const a of actions) {
    if (a.kind === 'sell' || a.kind === 'switch') {
      list = list.filter((h) => !(h.productId === a.productId && h.name === a.name))
      if (a.kind === 'switch' && a.toProductId) add(a.toProductId, a.amount)
      else if (a.kind === 'sell') {
        const cash = list.find((h) => h.bucket === 'cash')
        if (cash) cash.value += a.amount
      }
    } else if (a.kind === 'buy' && a.productId) add(a.productId, a.amount)
    else if (a.kind === 'stp' && a.productId && a.toProductId) {
      // Once the STP has run its course
      const moved = a.amount * (a.months ?? 12)
      add(a.toProductId, moved)
      add(a.productId, -moved)
    }
  }
  // New money comes out of their bank balance
  let left = lumpsum
  for (const h of list.filter((x) => x.bucket === 'cash')) {
    const take = Math.min(h.value, left)
    h.value -= take
    left -= take
  }
  return list.filter((h) => h.value > 1)
}

export const capLabel = (k: string) => CAP_LABEL[k as CapBucket] ?? k

/** Order actions are shown in: what changes first, then new money, then what stays */
export const ACTION_ORDER: ProposalAction['kind'][] = ['switch', 'sell', 'buy', 'stp', 'sip', 'swp', 'hold']

/** Actions clubbed under one heading per kind, with the total */
export function groupActions(actions: ProposalAction[]) {
  return ACTION_ORDER.map((kind) => {
    const items = actions.filter((a) => a.kind === kind)
    return { kind, items, total: items.reduce((s, a) => s + a.amount, 0) }
  }).filter((g) => g.items.length)
}
