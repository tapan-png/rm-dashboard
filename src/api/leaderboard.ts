/**
 * Fake leaderboard API: KRA targets and achievement for every RM, the signed-in
 * RM's nudges, and each RM's activity for admins. Riya Kapoor's (rm-001)
 * numbers come from her book (customers, orders, SIPs, calendar); the other
 * RMs come from src/mocks/leaderboard.ts. Targets an admin edits are kept in
 * localStorage.
 */
import { addMonths, differenceInCalendarDays, format, getDaysInMonth, parseISO, startOfDay, startOfMonth, subDays } from 'date-fns'
import { cashOf } from '@/api/cash'
import { myCustomers } from '@/api/customerStore'
import { eventsBetween } from '@/api/calendar'
import { logFor } from '@/api/meetingLogs'
import { clientById, debitsInMonth, getOrders, getSips, productById } from '@/api/orders'
import {
  FY_END,
  FY_START,
  generateInteractions,
  generateOrders,
  MY_EARLIER,
  MY_NEW_CLIENTS_THIS_QUARTER,
  MY_TARGETS,
  otherRmHistory,
  otherRmKra,
  otherRmSipStart,
  outcomeFor,
  QUARTER_END,
  QUARTER_START,
  RM_SHAPE,
  TRAIL_RATE,
} from '@/mocks/leaderboard'
import { aumHistory, HOLDINGS } from '@/mocks/portfolio'
import { TEAM } from '@/mocks/team'
import { formatCompactINR } from '@/lib/format'
import { OUTCOME_LABEL, type MeetingOutcome } from '@/types/calendar'
import type { Client } from '@/types/client'
import type { Sip } from '@/types/order'
import {
  KRA,
  KRA_LIST,
  type Interaction,
  type KraId,
  type KraResult,
  type KraValue,
  type LeaderboardData,
  type MonthPoint,
  type Nudge,
  type Period,
  type PeriodInfo,
  type RmActivity,
  type RmStanding,
  type SoldOrder,
  type Targets,
  type Tone,
} from '@/features/leaderboard/types'

const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))
const ymd = (d: Date) => format(d, 'yyyy-MM-dd')
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0)

/** The RM whose numbers come from this demo's book */
export const BOOK_RM = 'rm-001'

/* ---------- Periods ---------- */

export function periodInfo(period: Period, now = new Date()): PeriodInfo {
  const [start, end] = period === 'quarter' ? [QUARTER_START, QUARTER_END] : [FY_START, FY_END]
  const total = end.getTime() - start.getTime()
  const elapsed = Math.min(1, Math.max(0, (now.getTime() - start.getTime()) / total))
  const daysLeft = Math.max(0, differenceInCalendarDays(end, now))
  return {
    id: period,
    label: period === 'quarter' ? 'Q3 FY27' : 'FY 2026–27',
    range: period === 'quarter' ? 'Oct–Dec 2026' : 'Apr 2026–Mar 2027',
    start,
    end,
    elapsed,
    daysLeft,
    weeksLeft: daysLeft / 7,
  }
}

/* ---------- Targets (admins can change them) ---------- */

const TARGETS_KEY = 'rm-dashboard:leaderboard-targets'
type TargetOverrides = Record<string, Partial<Record<Period, Partial<Targets>>>>

function readOverrides(): TargetOverrides {
  try {
    const raw = localStorage.getItem(TARGETS_KEY)
    return raw ? (JSON.parse(raw) as TargetOverrides) : {}
  } catch {
    return {}
  }
}

const listeners = new Set<() => void>()
export function subscribeLeaderboard(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

function writeOverrides(next: TargetOverrides) {
  try {
    localStorage.setItem(TARGETS_KEY, JSON.stringify(next))
  } catch {
    // Storage unavailable: the change lasts until refresh
  }
  listeners.forEach((l) => l())
}

export async function saveTargets(rmId: string, period: Period, targets: Targets): Promise<void> {
  await delay()
  const all = readOverrides()
  all[rmId] = { ...all[rmId], [period]: targets }
  writeOverrides(all)
}

export async function resetTargets(rmId: string, period: Period): Promise<void> {
  await delay()
  const all = readOverrides()
  if (all[rmId]) delete all[rmId][period]
  writeOverrides(all)
}

export const hasCustomTargets = (rmId: string, period: Period) => Boolean(readOverrides()[rmId]?.[period])

/* ---------- Riya's numbers, from her book ---------- */

const invested = (cs: Client[]) => cs.filter((c) => c.stage === 'client')

/** Month-end AUM across the book, keyed yyyy-MM */
function bookHistory(clients: Client[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const c of invested(clients)) for (const p of aumHistory(c)) m.set(p.month, (m.get(p.month) ?? 0) + p.billions)
  return m
}

/** Running SIPs on a date, ₹ a month */
const sipBookOn = (sips: Sip[], d: Date) => {
  const day = ymd(d)
  return sum(sips.filter((s) => s.status !== 'paused' && s.startDate <= day && s.endDate >= day).map((s) => s.amount))
}

/** The month-end before a period starts */
const monthBefore = (d: Date) => format(addMonths(d, -1), 'yyyy-MM')

async function myKras(period: PeriodInfo, now: Date): Promise<{ values: Record<KraId, Omit<KraValue, 'target'>>; history: Map<string, number> }> {
  const [orders, sips] = await Promise.all([getOrders(), getSips()])
  const clients = myCustomers()
  const history = bookHistory(clients)
  const from = ymd(period.start)
  const to = ymd(now)
  const inRange = (iso?: string) => Boolean(iso) && iso!.slice(0, 10) >= from && iso!.slice(0, 10) <= to
  const fy = period.id === 'fy'
  const aum = sum(invested(clients).map((c) => c.aum))

  // Net inflows: completed lump sums less redemptions, plus SIP instalments collected
  const done = orders.filter((o) => o.status === 'completed' && inRange(o.createdAt))
  const lumpsums = sum(done.filter((o) => o.type === 'lumpsum').map((o) => o.amount)) - sum(done.filter((o) => o.type === 'redeem').map((o) => o.amount))
  let instalments = 0
  for (let m = startOfMonth(period.start); m <= now; m = addMonths(m, 1)) {
    instalments += sum(debitsInMonth(sips, m, now).filter((d) => d.status === 'success' && d.date >= from).map((d) => d.sip.amount))
  }

  // Revenue: trail on each month's AUM, this month so far
  let revenue = 0
  let lastAum = history.get(monthBefore(period.start)) ?? aum
  for (let m = startOfMonth(period.start); m <= now; m = addMonths(m, 1)) {
    const key = format(m, 'yyyy-MM')
    lastAum = history.get(key) ?? lastAum
    const share = key === format(now, 'yyyy-MM') ? now.getDate() / getDaysInMonth(now) : 1
    revenue += (lastAum * TRAIL_RATE * share) / 12
  }

  const leadsAdded = clients.filter((c) => (c.lead ? inRange(c.lead.createdAt) : c.assignedBy === 'self' && inRange(c.assignedAt))).length
  const converted = clients.filter((c) => c.assignedBy === 'self' && c.stage !== 'lead' && inRange(c.joinedAt)).length
  const onboarded = clients.filter((c) => c.stage !== 'lead' && inRange(c.joinedAt)).length

  const flow = (achieved: number) => ({ achieved, start: 0 })
  return {
    history,
    values: {
      aum: { achieved: aum, start: history.get(monthBefore(period.start)) ?? aum },
      inflows: flow(lumpsums + instalments + (fy ? MY_EARLIER.inflows : 0)),
      newClients: flow(MY_NEW_CLIENTS_THIS_QUARTER + (fy ? MY_EARLIER.newClients : 0)),
      leadsAdded: flow(leadsAdded + (fy ? MY_EARLIER.leadsAdded : 0)),
      leadsConverted: flow(converted + (fy ? MY_EARLIER.leadsConverted : 0)),
      appUsers: flow(onboarded + (fy ? MY_EARLIER.appUsers : 0)),
      sipBook: { achieved: sipBookOn(sips, now), start: sipBookOn(sips, subDays(period.start, 1)) },
      revenue: flow(Math.round(revenue)),
    },
  }
}

/* ---------- Everyone ---------- */

interface RawRm {
  rmId: string
  values: Record<KraId, KraValue>
  defaults: Targets
  clients: number
  leads: number
  history: { month: string; aum: number }[]
}

async function rawFor(rmId: string, period: PeriodInfo, now: Date): Promise<RawRm> {
  const overrides = readOverrides()[rmId]?.[period.id] ?? {}
  if (rmId === BOOK_RM) {
    const { values, history } = await myKras(period, now)
    const clients = myCustomers()
    const defaults = MY_TARGETS[period.id]
    return {
      rmId,
      defaults,
      values: Object.fromEntries(KRA_LIST.map((k) => [k.id, { ...values[k.id], target: overrides[k.id] ?? defaults[k.id] }])) as Record<KraId, KraValue>,
      clients: invested(clients).length,
      leads: clients.filter((c) => c.stage === 'lead' && c.lead?.stage !== 'lost').length,
      history: [...history.entries()].map(([month, aum]) => ({ month, aum })).sort((a, b) => a.month.localeCompare(b.month)),
    }
  }
  const history = otherRmHistory(rmId)
  const startAum = history.find((h) => h.month === monthBefore(period.start))?.aum ?? history[0].aum
  const values = {} as Record<KraId, KraValue>
  const defaults = {} as Targets
  for (const k of KRA_LIST) {
    const start = k.id === 'aum' ? startAum : k.id === 'sipBook' ? otherRmSipStart(rmId, period.id) : 0
    const { target, achieved } = otherRmKra(rmId, period.id, k.id, period.elapsed, start)
    defaults[k.id] = target
    values[k.id] = { target: overrides[k.id] ?? target, achieved, start }
  }
  return { rmId, values, defaults, clients: RM_SHAPE[rmId].clients, leads: RM_SHAPE[rmId].leads, history }
}

function result(id: KraId, v: KraValue, period: PeriodInfo): Omit<KraResult, 'rank'> {
  const level = KRA[id].kind === 'level'
  const expected = level ? v.start + (v.target - v.start) * period.elapsed : v.target * period.elapsed
  const pace = level
    ? expected - v.start > 0
      ? ((v.achieved - v.start) / (expected - v.start)) * 100
      : 100
    : expected > 0
      ? (v.achieved / expected) * 100
      : 100
  const remaining = Math.max(0, v.target - v.achieved)
  return {
    ...v,
    id,
    pct: v.target > 0 ? (v.achieved / v.target) * 100 : 0,
    expected,
    gap: v.achieved - expected,
    pace,
    perWeek: remaining / Math.max(1, period.weeksLeft),
  }
}

/** Ranks, 1 = highest value; ties share a rank */
function rankBy<T>(items: T[], value: (t: T) => number): Map<T, number> {
  const sorted = [...items].sort((a, b) => value(b) - value(a))
  return new Map(items.map((t) => [t, sorted.findIndex((s) => value(s) === value(t)) + 1]))
}

export async function getLeaderboard(period: Period): Promise<LeaderboardData> {
  await delay()
  const now = new Date()
  const info = periodInfo(period, now)
  const raws = await Promise.all(TEAM.map((m) => rawFor(m.id, info, now)))

  // Rank on AUM at each month end of the year so far
  const months = raws[0].history.map((h) => h.month).filter((m) => m >= format(FY_START, 'yyyy-MM') && m <= format(now, 'yyyy-MM'))
  const monthRanks = new Map<string, Map<RawRm, number>>()
  for (const month of months) monthRanks.set(month, rankBy(raws, (r) => r.history.find((h) => h.month === month)?.aum ?? 0))

  const rms: RmStanding[] = raws.map((r) => {
    const member = TEAM.find((m) => m.id === r.rmId)!
    const kras = Object.fromEntries(KRA_LIST.map((k) => [k.id, { ...result(k.id, r.values[k.id], info), rank: 0 }])) as Record<KraId, KraResult>
    const history: MonthPoint[] = months.map((month) => ({ month, aum: r.history.find((h) => h.month === month)?.aum ?? 0, rank: monthRanks.get(month)?.get(r) ?? 0 }))
    return {
      rmId: r.rmId,
      name: member.name,
      city: member.city,
      kras,
      score: Math.round(sum(KRA_LIST.map((k) => Math.min(150, Math.max(0, kras[k.id].pace)))) / KRA_LIST.length),
      rank: 0,
      aumRank: 0,
      clients: r.clients,
      leads: r.leads,
      history,
    }
  })

  const byScore = rankBy(rms, (r) => r.score)
  const byAum = rankBy(rms, (r) => r.kras.aum.achieved)
  for (const r of rms) {
    r.rank = byScore.get(r)!
    r.aumRank = byAum.get(r)!
  }
  for (const k of KRA_LIST) {
    const ranks = rankBy(rms, (r) => r.kras[k.id].pct)
    for (const r of rms) r.kras[k.id].rank = ranks.get(r)!
  }

  const team = Object.fromEntries(
    KRA_LIST.map((k) => {
      const v: KraValue = {
        target: sum(rms.map((r) => r.kras[k.id].target)),
        achieved: sum(rms.map((r) => r.kras[k.id].achieved)),
        start: sum(rms.map((r) => r.kras[k.id].start)),
      }
      return [k.id, { ...result(k.id, v, info), rank: 0 }]
    }),
  ) as Record<KraId, KraResult>

  return { period: info, rms: rms.sort((a, b) => a.rank - b.rank), team }
}

/* ---------- Activity ---------- */

const TONE: Record<MeetingOutcome, Tone> = {
  positive: 'positive',
  'follow-up': 'neutral',
  'no-decision': 'neutral',
  'not-interested': 'negative',
  'no-show': 'negative',
}

/** Calls, meetings and chats in the last 30 days, and orders placed since the period began */
export async function getRmActivity(rmId: string, period: Period): Promise<RmActivity> {
  await delay()
  const now = new Date()
  const from = subDays(startOfDay(now), 29)
  const since = periodInfo(period, now).start

  if (rmId !== BOOK_RM) {
    return {
      interactions: generateInteractions(rmId, from, now).sort((a, b) => b.at.localeCompare(a.at)),
      orders: generateOrders(rmId, since, now),
    }
  }

  // Riya: calls and meetings from her calendar (with her logged outcomes), chats generated
  const clients = myCustomers()
  const meetings: Interaction[] = eventsBetween(from, now)
    .filter((e) => e.kind === 'client' && e.clientId && parseISO(e.end) <= now)
    .map((e) => {
      const log = logFor(e.id)
      const [outcome, tone] = log ? [OUTCOME_LABEL[log.outcome], TONE[log.outcome]] : outcomeFor(e.id)
      const c = clients.find((x) => x.id === e.clientId)
      return {
        id: e.id,
        rmId,
        at: e.start,
        kind: e.mode === 'call' ? 'call' : e.mode === 'video' ? 'video' : 'meeting',
        clientName: c?.name ?? 'Customer',
        clientId: c && c.stage !== 'lead' ? c.id : undefined,
        topic: e.title,
        outcome,
        tone,
      }
    })
  const people = invested(clients)
    .filter((c) => c.lastContact)
    .map((c) => ({ id: c.id, name: c.name }))
  const chats = generateInteractions(rmId, from, now, { people, kinds: ['whatsapp'], perDay: [1, 3] })

  const orders: SoldOrder[] = (await getOrders())
    .filter((o) => parseISO(o.createdAt) >= since)
    .map((o) => {
      const p = productById(o.productId)
      const c = clientById(o.clientId)
      return {
        id: o.id,
        at: o.createdAt,
        clientName: c?.name ?? 'Client',
        clientId: c?.id,
        productName: p?.name ?? 'Product',
        productType: p?.type ?? 'mf',
        type: o.type,
        amount: o.amount,
        status: o.status,
      }
    })

  return { interactions: [...meetings, ...chats].sort((a, b) => b.at.localeCompare(a.at)), orders }
}

/* ---------- Nudges for the signed-in RM ---------- */

const clientLink = (c: Client, tab = 'portfolio') => ({ label: c.name, to: `/customers/clients/${c.id}?tab=${tab}` })

/** Concrete things to do to close the gaps, from the RM's own book. Worst KRA first. */
export async function getNudges(me: RmStanding): Promise<Nudge[]> {
  await delay()
  if (me.rmId !== BOOK_RM) return []
  const now = new Date()
  const clients = myCustomers()
  const byId = new Map(clients.map((c) => [c.id, c]))
  const mine = HOLDINGS.filter((h) => byId.has(h.clientId))
  const sips = await getSips()
  const k = me.kras
  const short = (id: KraId) => k[id].pct < 100
  const out: Nudge[] = []
  const totals = (rows: { clientId: string; value: number }[]) => {
    const per = new Map<string, number>()
    for (const r of rows) per.set(r.clientId, (per.get(r.clientId) ?? 0) + r.value)
    return [...per.entries()].sort((a, b) => b[1] - a[1]).map(([id, value]) => ({ client: byId.get(id)!, value }))
  }

  // AUM: idle cash in savings accounts, leaving out what clients keep as a Cash Reserve
  const idle = totals(clients.filter((c) => c.stage !== 'lead').flatMap((c) => cashOf(c).lines.filter((l) => l.kind === 'bank' && l.value - l.reserved >= 1e6).map((l) => ({ clientId: c.id, value: l.value - l.reserved }))))
  const idleSum = sum(idle.map((i) => i.value))
  if (short('aum') && idle.length) {
    const gap = k.aum.target - k.aum.achieved
    out.push({
      id: 'idle-cash',
      kra: 'aum',
      title: `${formatCompactINR(gap)} short of your AUM target`,
      detail: `${idle.length} clients have ${formatCompactINR(idleSum)} sitting in savings accounts. Moving half of it would cover ${Math.min(100, Math.round((idleSum / 2 / gap) * 100))}% of the gap.`,
      links: idle.slice(0, 3).map((i) => ({ ...clientLink(i.client), label: `${i.client.name} · ${formatCompactINR(i.value)}` })),
      action: { label: 'Start a bulk order', to: '/orders/bulk' },
    })
  }

  // AUM and revenue: regular-plan funds with other distributors
  const regular = totals(mine.filter((h) => h.source === 'mfc' && h.plan === 'regular'))
  if (short('aum') && regular.length) {
    const total = sum(regular.map((r) => r.value))
    out.push({
      id: 'regular-plans',
      kra: 'aum',
      title: `${formatCompactINR(total)} in regular-plan funds elsewhere`,
      detail: `${regular.length} clients hold regular plans through other distributors. Consolidating them with Billions adds to AUM and about ${formatCompactINR(total * TRAIL_RATE)} a year in trail.`,
      links: regular.slice(0, 3).map((r) => ({ ...clientLink(r.client), label: `${r.client.name} · ${formatCompactINR(r.value)}` })),
      action: { label: 'Open clients', to: '/customers/clients' },
    })
  }

  // Inflows: deposits maturing in the next 30 days
  const soon = ymd(addMonths(now, 1))
  const fds = totals(mine.filter((h) => h.assetClass === 'fd' && h.maturity && h.maturity >= ymd(now) && h.maturity <= soon))
  if (short('inflows') && fds.length) {
    const gap = Math.max(0, k.inflows.target - k.inflows.achieved)
    out.push({
      id: 'fd-maturing',
      kra: 'inflows',
      title: `${formatCompactINR(gap)} to go on net inflows`,
      detail: `${fds.length} clients have fixed deposits worth ${formatCompactINR(sum(fds.map((f) => f.value)))} maturing in the next 30 days. Call before the money rolls into a new deposit.`,
      links: fds.slice(0, 3).map((f) => ({ ...clientLink(f.client), label: `${f.client.name} · ${formatCompactINR(f.value)}` })),
      action: { label: 'Open calendar', to: '/calendar' },
    })
  }

  // Lead conversions: leads with a meeting set
  const meeting = clients.filter((c) => c.stage === 'lead' && c.lead?.stage === 'meeting')
  if (short('leadsConverted')) {
    const need = Math.max(1, Math.ceil(k.leadsConverted.target - k.leadsConverted.achieved))
    out.push({
      id: 'leads-meeting',
      kra: 'leadsConverted',
      title: meeting.length ? `${meeting.length} ${meeting.length === 1 ? 'lead' : 'leads'} in Meeting set` : `${need} more ${need === 1 ? 'lead' : 'leads'} to convert`,
      detail: meeting.length
        ? `Get ${Math.min(need, meeting.length)} of them onto the app to hit your conversion target of ${k.leadsConverted.target}. Resend the app invite after the meeting.`
        : `No leads are at Meeting set yet. Book meetings with leads you’ve already contacted.`,
      links: meeting.slice(0, 3).map((c) => ({ label: c.name, to: `/customers/leads?lead=${c.id}` })),
      action: { label: 'Open leads board', to: '/customers/leads' },
    })
  }

  // Leads added: ask big clients who haven't referred anyone
  if (short('leadsAdded')) {
    const referrers = new Set(clients.map((c) => c.referredBy).filter(Boolean))
    const askers = invested(clients)
      .filter((c) => !referrers.has(c.id) && !c.entity)
      .sort((a, b) => b.aum - a.aum)
      .slice(0, 3)
    const need = Math.max(1, Math.ceil(k.leadsAdded.target - k.leadsAdded.achieved))
    out.push({
      id: 'referrals',
      kra: 'leadsAdded',
      title: `${need} more ${need === 1 ? 'lead' : 'leads'} to add`,
      detail: `Ask for referrals: these are among your largest clients and haven’t referred anyone yet.`,
      links: askers.map((c) => clientLink(c, 'overview')),
      action: { label: 'Add a lead', to: '/customers/leads?add=1' },
    })
  }

  // New clients: app users who haven't invested, largest outside wealth first
  const appUsers = clients.filter((c) => c.stage === 'app')
  if (short('newClients') && appUsers.length) {
    const ext = appUsers
      .map((c) => ({ client: c, value: sum(mine.filter((h) => h.clientId === c.id && h.source !== 'billions').map((h) => h.value)) }))
      .sort((a, b) => b.value - a.value)
    const tracking = ext.filter((e) => e.value > 0)
    const need = Math.max(1, Math.ceil(k.newClients.target - k.newClients.achieved))
    out.push({
      id: 'app-users',
      kra: 'newClients',
      title: `${appUsers.length} app users haven’t invested yet`,
      detail: tracking.length
        ? `${tracking.length} of them track ${formatCompactINR(sum(tracking.map((t) => t.value)))} elsewhere on the app. ${need} first ${need === 1 ? 'investment' : 'investments'} would hit your new-client target.`
        : `${need} first ${need === 1 ? 'investment' : 'investments'} would hit your new-client target.`,
      links: (tracking.length ? tracking : ext).slice(0, 3).map((e) => ({ ...clientLink(e.client), label: e.value ? `${e.client.name} · ${formatCompactINR(e.value)}` : e.client.name })),
      action: { label: 'Open clients', to: '/customers/clients' },
    })
  }

  // SIP book: invested clients with no running SIP, and failed debits
  if (short('sipBook')) {
    const running = new Set(sips.filter((s) => s.status === 'active' && s.endDate >= ymd(now)).map((s) => s.clientId))
    const without = invested(clients)
      .filter((c) => !running.has(c.id) && !c.entity)
      .sort((a, b) => b.aum - a.aum)
    const failed = sips.filter((s) => s.failedInRow > 0).length
    const gap = Math.max(0, k.sipBook.target - k.sipBook.achieved)
    out.push({
      id: 'sip-book',
      kra: 'sipBook',
      title: `${formatCompactINR(gap)} a month short on SIP book`,
      detail: `${without.length} invested clients have no running SIP${failed ? `, and ${failed} SIPs failed their last debit` : ''}. Your target is ${formatCompactINR(k.sipBook.target)} a month.`,
      links: without.slice(0, 3).map((c) => clientLink(c, 'orders')),
      action: { label: failed ? 'Fix failed SIPs' : 'Start SIPs in bulk', to: failed ? '/orders/sips' : '/orders/bulk' },
    })
  }

  // Revenue follows AUM
  if (short('revenue') && (idleSum || regular.length)) {
    const yearly = (idleSum / 2 + sum(regular.map((r) => r.value)) * 0.3) * TRAIL_RATE
    out.push({
      id: 'revenue',
      kra: 'revenue',
      title: `${formatCompactINR(Math.max(0, k.revenue.target - k.revenue.achieved))} revenue to go`,
      detail: `Revenue follows AUM. Moving half the idle cash and a third of the regular plans above would add about ${formatCompactINR(yearly)} a year in trail.`,
      links: [],
      action: { label: 'MF model portfolios', to: '/billions-products/mf-portfolio' },
    })
  }

  return out.sort((a, b) => k[a.kra].pace - k[b.kra].pace)
}
