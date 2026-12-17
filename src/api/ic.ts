/**
 * Fake Investment Committee API. Gathers everything waiting for the IC from
 * the proposals (customers API) and Allocate (models, tactical tilts,
 * rebalance events), decides through those same APIs, and keeps its own
 * decision log (who, when, note) in localStorage.
 */
import { differenceInCalendarDays, differenceInMinutes, parseISO } from 'date-fns'
import { allEvents, allModels, decideEvent, decideOverlay, setModelStatus, universe } from '@/api/allocate'
import { customerById, getProposals, icDecision, modelById } from '@/api/customers'
import { allUsEvents, decideUsRebalance, usBasketById } from '@/api/usStrategies'
import { formatCompactINR, formatDate } from '@/lib/format'
import { IC_HISTORY, IC_SUBMITTED } from '@/mocks/ic'
import { rmName } from '@/mocks/team'
import type { MasterModel, RebalanceEvent, TacticalOverlay, UniverseFund } from '@/types/allocate'
import type { Client } from '@/types/client'
import type { ModelPortfolio, Proposal } from '@/types/engagement'
import type { UsBasket, UsRebalanceEvent } from '@/types/usStrategies'

const LOG_KEY = 'rm-dashboard:ic-decisions'
const SEEN_KEY = 'rm-dashboard:ic-seen'
const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage unavailable: lasts until refresh
  }
}

/* ---------- Types ---------- */

export type IcKind = 'proposal' | 'model' | 'tilt' | 'event' | 'us-rebalance'

export const IC_KIND_LABEL: Record<IcKind, string> = {
  proposal: 'Tailored proposal',
  model: 'Model portfolio',
  tilt: 'Tactical tilt',
  event: 'Rebalance event',
  'us-rebalance': 'US basket rebalance',
}

export type IcPriority = 'high' | 'medium' | 'low'

export const IC_PRIORITY_LABEL: Record<IcPriority, string> = { high: 'High', medium: 'Medium', low: 'Low' }

interface RequestBase {
  /** Unique across kinds, e.g. "proposal:pr-1051" */
  key: string
  ref: string
  /** What: client name, model name or event title */
  title: string
  /** One line under the title */
  subtitle: string
  /** Who sent it to the IC */
  raisedBy: string
  /** When it reached the IC, ISO */
  submittedAt: string
  /** Why it needs the IC */
  reasons: string[]
  /** Proposals: lump sum plus a year of SIP, ₹ */
  ticket?: number
  /** Events: money the event touches, ₹ */
  impactAum?: number
  priority: IcPriority
  /** Why that priority, in a few words */
  priorityWhy: string[]
  /** Small, inside the model's spirit: can be approved in bulk */
  lowRisk: boolean
  /** Where the request lives in the dashboard */
  link: string
}

export type IcRequest =
  | (RequestBase & { kind: 'proposal'; proposal: Proposal; client?: Client; model?: ModelPortfolio })
  | (RequestBase & { kind: 'model'; model: MasterModel; isNew: boolean })
  | (RequestBase & { kind: 'tilt'; model: MasterModel; overlay: TacticalOverlay })
  | (RequestBase & { kind: 'event'; event: RebalanceEvent })
  | (RequestBase & { kind: 'us-rebalance'; usEvent: UsRebalanceEvent; basket?: UsBasket })

export interface IcDecisionRecord {
  id: string
  key: string
  kind: IcKind
  ref: string
  title: string
  subtitle: string
  /** Proposals: the client, for a link */
  clientId?: string
  approve: boolean
  note: string
  by: string
  /** When decided, ISO; missing when only the outcome is known */
  at?: string
  submittedAt?: string
  ticket?: number
  link?: string
}

export interface IcData {
  /** When this was read, ISO: ages and this month's counts are worked out from it */
  asOf: string
  pending: IcRequest[]
  decided: IcDecisionRecord[]
  models: MasterModel[]
  universe: UniverseFund[]
}

/* ---------- Helpers ---------- */

/** Days a request has waited, whole days */
export const waitingDays = (submittedAt: string, now = new Date()) => Math.max(0, differenceInCalendarDays(now, parseISO(submittedAt)))

/** Turnaround in hours, or undefined when either date is missing */
export const turnaroundHours = (d: IcDecisionRecord) => (d.at && d.submittedAt ? Math.max(0, differenceInMinutes(parseISO(d.at), parseISO(d.submittedAt)) / 60) : undefined)

/** 5 -> "5 h", 50 -> "2.1 days" */
export function formatTurnaround(hours: number | undefined) {
  if (hours === undefined) return '–'
  if (hours < 24) return `${Math.max(1, Math.round(hours))} h`
  return `${+(hours / 24).toFixed(1)} days`
}

const MODELS_LINK = '/billions-products/mf-portfolio'
const ticketOf = (p: Proposal) => p.lumpsum + p.sip * 12

/** Asks for a date the first time a request without one is seen, so its age still counts */
function firstSeen(key: string): string {
  if (IC_SUBMITTED[key]) return IC_SUBMITTED[key]
  const seen = read<Record<string, string>>(SEEN_KEY, {})
  if (!seen[key]) {
    seen[key] = new Date().toISOString()
    write(SEEN_KEY, seen)
  }
  return seen[key]
}

/** Event dates are yyyy-MM-dd; read them as the morning of that day */
const dayIso = (ymd: string) => (ymd.length === 10 ? `${ymd}T09:30:00+05:30` : ymd)

function proposalRequest(p: Proposal, now: Date): IcRequest {
  const client = customerById(p.clientId)
  const model = modelById(p.modelId)
  const ticket = ticketOf(p)
  const reasons = p.icReasons ?? []
  const riskier = reasons.some((r) => r.includes('riskier'))
  const added = p.lines.some((l) => l.modelWeight === 0 && l.weight > 0)
  const bigShift = p.lines.some((l) => Math.abs(l.weight - l.modelWeight) > 10)
  const manual = (p.actions ?? []).some((a) => a.manual)
  const days = waitingDays(p.createdAt, now)
  const why: string[] = []
  if (riskier) why.push('Riskier model')
  if (ticket >= 20000000) why.push('Large ticket')
  else if (ticket >= 10000000) why.push('Ticket over ₹1 Cr')
  if (days >= 5) why.push(`Waiting ${days} days`)
  if (added) why.push('Fund outside the model')
  if (manual) why.push('Actions added by hand')
  if (bigShift) why.push('Big weight change')
  const priority: IcPriority = riskier || ticket >= 20000000 || days >= 5 ? 'high' : added || manual || bigShift || ticket >= 10000000 ? 'medium' : 'low'
  if (!why.length) why.push('Small change, within limits')
  return {
    kind: 'proposal',
    key: `proposal:${p.id}`,
    ref: p.ref,
    title: client?.name ?? 'Unknown client',
    subtitle: `${model?.name ?? 'Model'} · ${formatCompactINR(p.lumpsum)} now + ${formatCompactINR(p.sip)} a month`,
    raisedBy: rmName(client?.rmId) ?? 'RM',
    submittedAt: p.createdAt,
    reasons,
    ticket,
    priority,
    priorityWhy: why,
    lowRisk: priority === 'low',
    link: `/customers/clients/${p.clientId}`,
    proposal: p,
    client,
    model,
  }
}

function modelRequest(m: MasterModel): IcRequest {
  const isNew = !m.versions.some((v) => v.by === 'IC')
  const key = `model:${m.id}`
  return {
    kind: 'model',
    key,
    ref: m.code,
    title: m.name,
    subtitle: `${isNew ? 'New model' : 'Changed model'} · risk level ${m.riskLevel} · ${m.categories.length} categories`,
    raisedBy: m.owner.replace(/\s*\(.*\)$/, ''),
    submittedAt: firstSeen(key),
    reasons: [isNew ? 'A new model portfolio needs IC approval before RMs can offer it' : 'Changes to a published model need IC approval before they reach investors'],
    priority: isNew ? 'high' : 'medium',
    priorityWhy: [isNew ? 'New model for every new client' : 'Changes a live model'],
    lowRisk: false,
    link: `${MODELS_LINK}?tab=models&model=${m.id}`,
    model: m,
    isNew,
  }
}

function tiltRequest(m: MasterModel, o: TacticalOverlay): IcRequest {
  const key = `tilt:${o.id}`
  const size = Object.values(o.deltas).reduce((s, v) => s + Math.abs(v ?? 0), 0) / 2
  return {
    kind: 'tilt',
    key,
    ref: o.id.toUpperCase(),
    title: `${m.name}: ${Object.entries(o.deltas)
      .map(([k, v]) => `${k} ${(v ?? 0) > 0 ? '+' : '−'}${Math.abs(v ?? 0)} pp`)
      .join(', ')}`,
    subtitle: `Tactical tilt · ${formatDate(o.startsOn)} to ${formatDate(o.expiresOn)}`,
    raisedBy: m.owner.replace(/\s*\(.*\)$/, ''),
    submittedAt: firstSeen(key),
    reasons: ['Tactical tilts move a live model away from its strategic targets, so the IC approves each one'],
    priority: size >= 5 ? 'medium' : 'low',
    priorityWhy: [`${size} pp moved`, `Expires ${formatDate(o.expiresOn)}`],
    lowRisk: false,
    link: `${MODELS_LINK}?tab=models&model=${m.id}`,
    model: m,
    overlay: o,
  }
}

function eventRequest(e: RebalanceEvent, models: MasterModel[]): IcRequest {
  const priority: IcPriority = e.priority === 'P0' || e.priority === 'P1' ? 'high' : e.priority === 'P2' ? 'medium' : 'low'
  const names = e.modelIds.map((id) => models.find((m) => m.id === id)?.name ?? id)
  return {
    kind: 'event',
    key: `event:${e.id}`,
    ref: e.ref,
    title: e.title,
    subtitle: `${names.join(', ')} · ${e.preview.affected.toLocaleString('en-IN')} investors`,
    raisedBy: e.source === 'system' ? 'Allocate engine' : e.createdBy,
    submittedAt: dayIso(e.createdAt),
    reasons: [e.reason],
    impactAum: e.preview.aum,
    priority,
    priorityWhy: [`${e.priority}, review by ${formatDate(e.reviewBy)}`, ...(e.preview.turnover ? [`${formatCompactINR(e.preview.turnover)} of sales`] : ['No sales'])],
    lowRisk: false,
    link: `${MODELS_LINK}?tab=rebalancing&event=${e.id}`,
    event: e,
  }
}

const US_LINK = '/billions-products/us-strategies'

function usRebalanceRequest(e: UsRebalanceEvent): IcRequest {
  const basket = usBasketById(e.basketId)
  const moved = e.changes.reduce((s, c) => s + Math.abs(c.to - c.from), 0) / 2
  return {
    kind: 'us-rebalance',
    key: `us-rebalance:${e.id}`,
    ref: e.ref,
    title: e.title,
    subtitle: `${basket?.name ?? 'US basket'} · ${e.changes.length} changes · ${moved}% of the basket moves`,
    raisedBy: e.suggestedBy,
    submittedAt: dayIso(e.createdAt),
    reasons: ['Every change to a US basket needs the IC; once approved it applies to all invested clients without their approval'],
    priority: moved >= 5 ? 'medium' : 'low',
    priorityWhy: [`${moved}% of the basket moves`, 'No client approval step'],
    lowRisk: false,
    link: `${US_LINK}?tab=rebalances&event=${e.id}`,
    usEvent: e,
    basket,
  }
}

/* ---------- Decision log ---------- */

const log = () => read<IcDecisionRecord[]>(LOG_KEY, [])

/** Decisions known from the records themselves (made elsewhere in the dashboard) */
function derivedDecisions(proposals: Proposal[], events: RebalanceEvent[]): IcDecisionRecord[] {
  const out: IcDecisionRecord[] = []
  for (const p of proposals) {
    if (!p.icReasons?.length || p.status === 'ic-review') continue
    const approve = p.status !== 'ic-returned'
    if (approve && !p.sentAt) continue
    const c = customerById(p.clientId)
    out.push({
      id: `d-${p.id}`,
      key: `proposal:${p.id}`,
      kind: 'proposal',
      ref: p.ref,
      title: c?.name ?? 'Client',
      subtitle: `${modelById(p.modelId)?.name ?? 'Model'} · ${formatCompactINR(ticketOf(p))} ticket`,
      clientId: p.clientId,
      approve,
      note: p.icNote ?? '',
      by: 'IC',
      at: approve ? p.sentAt : p.updatedAt,
      submittedAt: p.createdAt,
      ticket: ticketOf(p),
      link: `/customers/clients/${p.clientId}`,
    })
  }
  for (const e of events) {
    if (!e.icNote || !['published', 'closed', 'rejected'].includes(e.status)) continue
    out.push({
      id: `d-${e.id}`,
      key: `event:${e.id}`,
      kind: 'event',
      ref: e.ref,
      title: e.title,
      subtitle: `Rebalance event · ${e.preview.affected.toLocaleString('en-IN')} investors`,
      approve: e.status !== 'rejected',
      note: e.icNote,
      by: 'IC',
      at: e.publishedAt ? dayIso(e.publishedAt) : undefined,
      submittedAt: dayIso(e.createdAt),
      link: `${MODELS_LINK}?tab=rebalancing&event=${e.id}`,
    })
  }
  for (const e of allUsEvents()) {
    if (!e.decidedAt || e.status === 'suggested') continue
    out.push({
      id: `d-${e.id}`,
      key: `us-rebalance:${e.id}`,
      kind: 'us-rebalance',
      ref: e.ref,
      title: e.title,
      subtitle: `US basket rebalance · ${usBasketById(e.basketId)?.name ?? 'US basket'}`,
      approve: e.status !== 'rejected',
      note: e.icNote ?? '',
      by: e.decidedBy ?? 'IC',
      at: e.decidedAt,
      submittedAt: dayIso(e.createdAt),
      link: `${US_LINK}?tab=rebalances&event=${e.id}`,
    })
  }
  return out
}

/* ---------- Reads ---------- */

export async function getIcData(): Promise<IcData> {
  const proposals = await getProposals()
  const now = new Date()
  const models = allModels()
  const events = allEvents()
  const pending: IcRequest[] = [
    ...proposals.filter((p) => p.status === 'ic-review').map((p) => proposalRequest(p, now)),
    ...models.filter((m) => m.status === 'ic-review').map(modelRequest),
    ...models.flatMap((m) => m.overlays.filter((o) => o.status === 'proposed').map((o) => tiltRequest(m, o))),
    ...events.filter((e) => e.status === 'ic-review').map((e) => eventRequest(e, models)),
    ...allUsEvents()
      .filter((e) => e.status === 'suggested')
      .map(usRebalanceRequest),
  ]
  // The log (this page and seeded history) wins over what the records alone say
  const own = [...log(), ...IC_HISTORY]
  const seen = new Set(own.map((d) => d.key))
  const decided = [...own, ...derivedDecisions(proposals, events).filter((d) => !seen.has(d.key))].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''))
  return { asOf: now.toISOString(), pending, decided, models, universe: universe() }
}

/* ---------- Decisions ---------- */

async function apply(r: IcRequest, approve: boolean, note: string, by: string) {
  switch (r.kind) {
    case 'proposal':
      return icDecision(r.proposal.id, approve, note)
    case 'model':
      return setModelStatus(r.model.id, approve ? 'published' : 'draft', note, by)
    case 'tilt':
      return decideOverlay(r.model.id, r.overlay.id, approve)
    case 'event':
      return decideEvent(r.event.id, approve, note)
    case 'us-rebalance':
      return decideUsRebalance(r.usEvent.id, approve, note, by).then(() => undefined)
  }
}

/** Approves or sends back one request, and logs who decided, when and why */
export async function decideRequest(r: IcRequest, approve: boolean, note: string, by: string): Promise<IcDecisionRecord> {
  const text = note.trim()
  if (!approve && text.length < 10) throw new Error('Say what to change, in at least 10 characters.')
  await apply(r, approve, text || 'Approved as proposed.', by)
  const record: IcDecisionRecord = {
    id: crypto.randomUUID(),
    key: r.key,
    kind: r.kind,
    ref: r.ref,
    title: r.title,
    subtitle: r.kind === 'proposal' ? `${r.model?.name ?? 'Model'} · ${formatCompactINR(r.ticket ?? 0)} ticket` : r.subtitle,
    clientId: r.kind === 'proposal' ? r.proposal.clientId : undefined,
    approve,
    note: text || 'Approved as proposed.',
    by,
    at: new Date().toISOString(),
    submittedAt: r.submittedAt,
    ticket: r.ticket,
    link: r.link,
  }
  write(LOG_KEY, [record, ...log().filter((d) => d.key !== r.key)])
  return record
}

/** Approves several low-risk requests with one note */
export async function approveMany(rs: IcRequest[], note: string, by: string): Promise<number> {
  await delay()
  let n = 0
  for (const r of rs) {
    await decideRequest(r, true, note, by)
    n += 1
  }
  return n
}

/** Clears the IC log (for Reset demo data) */
export function resetIc() {
  try {
    localStorage.removeItem(LOG_KEY)
    localStorage.removeItem(SEEN_KEY)
  } catch {
    // ignore
  }
}
