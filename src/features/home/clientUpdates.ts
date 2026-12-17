/**
 * What happened across the RM's book recently, newest first: customers stuck
 * partway through something in the app, orders that went through or didn't,
 * replies to proposals, signals of interest or of money leaving, failed SIP
 * debits, and consents or mandates running out.
 */
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import { accountsOf, ALL_ACTIVITY, incompleteFlowsOf } from '@/api/customers'
import { lastDebit, productById } from '@/api/orders'
import { rebalancesOf } from '@/api/rebalanceStatus'
import type { HomeSnapshot } from '@/api/home'
import { linkExpired } from '@/api/onboarding'
import { formatCompactINR } from '@/lib/format'
import type { Client } from '@/types/client'
import { APPLICATION_LABEL, APPLICATION_STEPS, stateOf, type Application } from '@/types/onboarding'
import { ORDER_TYPE_LABEL, statusLabel } from '@/types/order'

export type UpdateKind = 'stuck' | 'onboarding' | 'orders' | 'proposals' | 'risk' | 'interest' | 'sips' | 'consent'

export const UPDATE_KIND_LABEL: Record<UpdateKind, string> = {
  stuck: 'Stuck in the app',
  onboarding: 'Onboarding and PMS',
  orders: 'Orders',
  proposals: 'Proposals',
  risk: 'Money leaving',
  interest: 'Showing interest',
  sips: 'SIP debits',
  consent: 'Consents and mandates',
}

export const UPDATE_KIND_ORDER: UpdateKind[] = ['stuck', 'onboarding', 'risk', 'orders', 'proposals', 'sips', 'interest', 'consent']

export type UpdateTone = 'good' | 'warn' | 'risk' | 'info'

export interface ClientUpdate {
  id: string
  kind: UpdateKind
  at: Date
  client: Client
  title: string
  detail?: string
  tone: UpdateTone
  /** Incomplete app flows and applications: the steps and the one they're on */
  flow?: { steps: string[]; at: number }
  /** Still under way, so it stays in the feed however old it is */
  open?: boolean
  to: string
  /** Link text */
  cta: string
}

/** Redemptions at or above this are called out as money leaving */
export const BIG_REDEMPTION = 1000000
/** How far back the feed looks */
export const FEED_DAYS = 14

const first = (c: Client) => c.name.split(' ')[0]
const c360 = (c: Client, tab?: string) => `/customers/clients/${c.id}${tab ? `?tab=${tab}` : ''}`

/** "Selfie and signature done. Indus Peak Capital is opening the account" and so on, for one application */
function applicationUpdate(a: Application, c: Client, now: Date): ClientUpdate {
  const steps = APPLICATION_STEPS[a.type]
  const step = steps[a.step]
  const prev = steps[a.step - 1]
  const state = stateOf(a)
  const product = a.productId ? productById(a.productId) : undefined
  const pms = a.type === 'pms'
  const name = first(c)
  const what = pms || a.type === 'aif' ? `${formatCompactINR(a.amount ?? 0)} in ${product?.name ?? APPLICATION_LABEL[a.type]}` : `${APPLICATION_LABEL[a.type]}${a.holder ? ` for ${a.holder}` : ''}`
  const partner = step?.partner === 'the PMS' ? (product?.house ?? 'the PMS') : step?.partner
  const lower = (s: string) => (/^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1))
  const doneLine = prev ? `${prev.label} done. ` : ''
  const expired = linkExpired(a, now)
  const detail =
    state === 'done'
      ? pms ? 'The money is invested. It shows in their portfolio once the PMS reports it.' : 'All steps done.'
      : state === 'stuck'
        ? `Stuck at “${step.label}”: ${a.blocker}`
        : state === 'rm'
          ? `${doneLine}Your turn: ${step.todo ?? lower(step.label)}.`
          : state === 'partner'
            ? `${doneLine}With ${partner} now.`
            : expired
              ? `The link for “${lower(step.label)}” expired before ${name} finished. Send it again.`
              : !a.link
                ? `Waiting for ${name}: ${lower(step.label)}.`
                : a.link.openedAt
                  ? `${doneLine}Waiting for ${name}: ${lower(step.label)}.`
                  : `Link sent for ${lower(step.label)}. ${name} hasn’t opened it yet.`
  return {
    id: `app-${a.id}`,
    kind: 'onboarding',
    at: parseISO(a.updatedAt),
    client: c,
    title: state === 'done' ? (pms ? `Invested ${what}` : `${what}: done`) : pms ? `Investing ${what} (PMS)` : what,
    detail,
    tone: state === 'done' ? 'good' : state === 'stuck' || state === 'rm' || expired ? 'warn' : 'info',
    flow: state === 'done' ? undefined : { steps: steps.map((x) => x.label), at: a.step },
    open: state !== 'done',
    to: pms ? c360(c, 'products') + `&app=${a.id}` : `/onboarding/${a.type}?app=${a.id}`,
    cta: expired ? 'Send the link again' : state === 'rm' ? 'Continue' : state === 'done' ? 'See details' : 'See status',
  }
}

export function buildUpdates(s: HomeSnapshot, now: Date): ClientUpdate[] {
  const out: ClientUpdate[] = []
  const mine = new Map(s.customers.map((c) => [c.id, c]))
  const recent = (d: Date) => differenceInCalendarDays(now, d) <= FEED_DAYS && d <= addDays(now, 1)

  // Stuck partway through something in the app
  for (const c of s.customers) {
    for (const f of incompleteFlowsOf(c.id)) {
      out.push({
        id: `flow-${f.id}`,
        kind: 'stuck',
        at: parseISO(f.since),
        client: c,
        title: `${f.title}${f.amount ? ` · ${formatCompactINR(f.amount)}` : ''}`,
        detail: `Stuck at “${f.steps[f.at]}”: ${f.blocker}`,
        tone: 'warn',
        flow: { steps: f.steps, at: f.at },
        to: c360(c),
        cta: 'Help them finish',
      })
    }
  }

  // Account openings and PMS investments the RM started: where each one is
  const alreadyStuck = new Set(out.map((u) => u.id.replace('flow-', '')))
  for (const a of s.applications) {
    const c = mine.get(a.clientId)
    if (c && !a.withdrawnAt && !alreadyStuck.has(a.id)) out.push(applicationUpdate(a, c, now))
  }

  // Orders that settled recently
  for (const o of s.orders) {
    const c = mine.get(o.clientId)
    const at = parseISO(o.updatedAt)
    if (!c || differenceInCalendarDays(now, at) > 7) continue
    const product = productById(o.productId)?.name ?? 'a fund'
    const ref = `/orders/book?q=${encodeURIComponent(o.ref)}`
    if (o.status === 'completed') {
      if (o.type === 'redeem') {
        const big = o.amount >= BIG_REDEMPTION
        out.push({ id: `order-${o.id}`, kind: big ? 'risk' : 'orders', at, client: c, title: `Redeemed ${formatCompactINR(o.amount)} from ${product}`, detail: big ? `A large withdrawal. Ask ${first(c)} what the money is for.` : undefined, tone: big ? 'risk' : 'info', to: ref, cta: 'See order' })
      } else if (o.type === 'interest') {
        out.push({ id: `order-${o.id}`, kind: 'orders', at, client: c, title: `Interested in ${product}`, detail: `${formatCompactINR(o.amount)} interest check confirmed. Start the paperwork.`, tone: 'good', to: ref, cta: 'See order' })
      } else {
        const verb = o.type === 'sip' ? `Started a ${formatCompactINR(o.amount)} a month SIP in` : o.type === 'switch' ? `Switched ${formatCompactINR(o.amount)} out of` : `Invested ${formatCompactINR(o.amount)} in`
        out.push({ id: `order-${o.id}`, kind: 'orders', at, client: c, title: `${verb} ${product}`, detail: `${ORDER_TYPE_LABEL[o.type]} ${o.ref} completed`, tone: 'good', to: ref, cta: 'See order' })
      }
    } else if (o.status === 'failed' || o.status === 'declined') {
      out.push({ id: `order-${o.id}`, kind: 'orders', at, client: c, title: `${ORDER_TYPE_LABEL[o.type]} of ${formatCompactINR(o.amount)} in ${product}: ${statusLabel(o).toLowerCase()}`, detail: o.failureReason, tone: 'risk', to: ref, cta: 'See order' })
    }
  }

  // Replies to proposals
  for (const p of s.proposals) {
    const c = mine.get(p.clientId)
    if (!c) continue
    if (p.status === 'viewed' && p.viewedAt) out.push({ id: `prop-${p.id}-v`, kind: 'proposals', at: parseISO(p.viewedAt), client: c, title: `Opened your tailored portfolio ${p.ref}`, detail: 'No reply yet. A good time to call.', tone: 'info', to: c360(c, 'products'), cta: 'See proposal' })
    if (p.status === 'accepted') out.push({ id: `prop-${p.id}-a`, kind: 'proposals', at: parseISO(p.updatedAt), client: c, title: `Accepted your tailored portfolio ${p.ref}`, detail: `${p.lumpsum ? `${formatCompactINR(p.lumpsum)} lump sum` : ''}${p.lumpsum && p.sip ? ' and ' : ''}${p.sip ? `${formatCompactINR(p.sip)} a month SIP` : ''} going through`, tone: 'good', to: c360(c, 'products'), cta: 'See proposal' })
    if (p.status === 'declined') out.push({ id: `prop-${p.id}-d`, kind: 'proposals', at: parseISO(p.updatedAt), client: c, title: `Declined your tailored portfolio ${p.ref}`, detail: 'Ask what didn’t fit before you try again.', tone: 'risk', to: c360(c, 'products'), cta: 'See proposal' })
    if (p.status === 'ic-returned') out.push({ id: `prop-${p.id}-ic`, kind: 'proposals', at: parseISO(p.updatedAt), client: c, title: `The Investment Committee sent back ${p.ref}`, detail: p.icNote, tone: 'warn', to: c360(c, 'products'), cta: 'Revise' })
  }

  // Answers to rebalances from MF Portfolio
  for (const c of s.customers) {
    for (const r of rebalancesOf(c.id, now)) {
      if (r.state === 'pending' || !r.decidedAt) continue
      const ok = r.state === 'accepted'
      out.push({ id: `rb-${c.id}-${r.eventId}`, kind: 'proposals', at: parseISO(r.decidedAt + 'T10:00:00'), client: c, title: `${ok ? 'Approved' : 'Declined'} rebalance ${r.ref}`, detail: ok ? r.title : 'Their model portfolio stays on the old mix. Ask why.', tone: ok ? 'good' : 'risk', to: c360(c, 'products'), cta: 'See portfolio' })
    }
  }

  // Signals from the app
  for (const a of ALL_ACTIVITY) {
    const c = mine.get(a.clientId)
    if (!c || !a.signal || a.kind === 'proposal-viewed' || a.kind === 'sip-abandoned') continue
    if (a.kind === 'consent-expired') {
      out.push({ id: `act-${a.id}`, kind: 'consent', at: parseISO(a.at), client: c, title: 'Account Aggregator consent expired', detail: a.text, tone: 'warn', to: c360(c, 'portfolio'), cta: 'Ask to renew' })
      continue
    }
    if (a.signal === 'risk') out.push({ id: `act-${a.id}`, kind: 'risk', at: parseISO(a.at), client: c, title: a.text, detail: `Call ${first(c)} before the money leaves.`, tone: 'risk', to: c360(c, 'activity'), cta: 'See activity' })
    else if (differenceInCalendarDays(now, parseISO(a.at)) <= 7) out.push({ id: `act-${a.id}`, kind: 'interest', at: parseISO(a.at), client: c, title: a.text, tone: 'good', to: c360(c, 'activity'), cta: 'See activity' })
  }

  // SIP debits that failed, and mandates running out (one line per mandate, though several SIPs may use it)
  const mandates = new Set<string>()
  for (const sip of s.sips) {
    const c = mine.get(sip.clientId)
    if (!c || sip.status !== 'active') continue
    const product = productById(sip.productId)?.name ?? 'a fund'
    const last = lastDebit(sip, now)
    if (last?.status === 'failed') out.push({ id: `sip-${sip.id}`, kind: 'sips', at: parseISO(last.date + 'T10:00:00'), client: c, title: `${formatCompactINR(sip.amount)} SIP debit in ${product} failed`, detail: `${last.failureReason ?? ''}${sip.failedInRow > 1 ? ` · ${sip.failedInRow} in a row` : ''}`, tone: 'risk', to: '/orders/sips', cta: 'See SIPs' })
    const expires = parseISO(sip.mandate.expires)
    // Shown from 30 days before the mandate runs out, dated to when it entered that window
    const mandateKey = `${c.id}-${sip.mandate.last4}`
    if (sip.mandate.status === 'expiring' && addDays(expires, -30) <= now && !mandates.has(mandateKey)) {
      mandates.add(mandateKey)
      out.push({ id: `mandate-${sip.id}`, kind: 'consent', at: addDays(expires, -30), client: c, title: `${sip.mandate.bank} mandate for SIPs expires ${format(expires, 'd MMM')}`, detail: `Account ending ${sip.mandate.last4} · ${formatCompactINR(sip.amount)} a month in ${product} stops after that`, tone: 'warn', to: '/orders/sips', cta: 'See SIPs' })
    }
  }

  // Account Aggregator consents that have lapsed (the app activity covers some of these already)
  const consentNoted = new Set(out.filter((u) => u.kind === 'consent' && u.id.startsWith('act-')).map((u) => u.client.id))
  for (const c of s.customers) {
    if (consentNoted.has(c.id)) continue
    const expired = accountsOf(c.id).filter((a) => a.status === 'expired')
    if (!expired.length) continue
    const until = expired.map((a) => a.consentUntil ?? a.lastSyncAt).sort()[0]
    out.push({ id: `aa-${c.id}`, kind: 'consent', at: parseISO(until), client: c, title: `Account Aggregator consent expired for ${expired.length === 1 ? expired[0].institution : `${expired.length} accounts`}`, detail: 'Those values are out of date until they renew it in the app.', tone: 'warn', to: c360(c, 'portfolio'), cta: 'Ask to renew' })
  }

  return out.filter((u) => recent(u.at) || u.kind === 'stuck' || u.open).sort((a, b) => b.at.getTime() - a.at.getTime())
}
