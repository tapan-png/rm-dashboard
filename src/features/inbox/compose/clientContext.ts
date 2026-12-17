/**
 * What compose knows about a client: "Mention" nudges built from their data
 * (each with a sentence the RM can drop into the email, and something to
 * attach where it helps), and the values that fill template placeholders.
 */
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import { cashOf } from '@/api/cash'
import { planGoalsOf, holdingsOf, meetingNotesOf, proposalsOf } from '@/api/customers'
import { lastDebit, productById } from '@/api/orders'
import { pendingProposalOf, pendingRebalancesOf } from '@/api/rebalanceStatus'
import { eventsBetween } from '@/api/calendar'
import { remindersBetween } from '@/api/reminders'
import { goalProgress } from '@/features/client360/goalMath'
import { fundActions } from '@/features/client360/fundActions'
import { itemLabel } from '@/features/client360/meetings'
import { formatCompactINR } from '@/lib/format'
import { EMAIL_TEMPLATES, type EmailTemplate } from '@/mocks/emailTemplates'
import { HOUSE_VIEW_NOTE } from '@/mocks/research'
import { SIPS } from '@/mocks/sips'
import type { Client } from '@/types/client'
import { MODE_LABEL } from '@/types/calendar'
import type { Proposal } from '@/types/engagement'

/** Something compose can attach, built on demand (see attachments.ts) */
export type AttachRequest =
  | { kind: 'statement'; clientId: string; which?: 'holding' | 'cg' }
  | { kind: 'proposal'; clientId: string; proposalId: string }
  | { kind: 'factsheet'; productId: string }
  | { kind: 'research'; resourceId: string }

export type NudgeKind = 'proposal' | 'rebalance' | 'maturity' | 'idle-cash' | 'sip-failed' | 'kyc' | 'occasion' | 'goal' | 'lagging-fund' | 'follow-up' | 'house-view'

export interface Nudge {
  id: string
  kind: NudgeKind
  /** Short label, e.g. "Proposal not opened" */
  title: string
  /** The fact behind it */
  detail: string
  /** Sentence to insert into the email */
  sentence: string
  attach?: { label: string; request: AttachRequest }
  /** Needs doing soon */
  urgent?: boolean
}

const first = (name: string) => name.split(' ')[0]
const day = (iso: string) => format(parseISO(iso), 'd MMM')
const HOUSE_VIEW_RESEARCH_ID = 'rs-1201-hv'

/** The latest proposal the client can see as a PDF: not drafts and not ones still with the Investment Committee */
export function shareableProposal(clientId: string): Proposal | undefined {
  return proposalsOf(clientId)
    .filter((p) => ['sent', 'viewed', 'accepted', 'declined', 'expired'].includes(p.status) && p.actions && p.before && p.after)
    .sort((a, b) => (b.sentAt ?? b.updatedAt).localeCompare(a.sentAt ?? a.updatedAt))[0]
}

export function nudgesFor(c: Client, now: Date): Nudge[] {
  const out: Nudge[] = []
  const name = first(c.name)

  // A proposal they were sent and haven't acted on
  const pp = pendingProposalOf(c.id, now)
  if (pp) {
    const p = pp.proposal
    out.push({
      id: `proposal-${p.id}`,
      kind: 'proposal',
      title: pp.opened ? 'Proposal opened, no answer yet' : 'Proposal not opened',
      detail: `${p.ref} sent ${pp.daysSinceSent === 0 ? 'today' : `${pp.daysSinceSent} days ago`}${pp.opened ? ', opened but not accepted' : ', not opened yet'}. ${formatCompactINR(p.lumpsum)} now and ${formatCompactINR(p.sip)} a month.`,
      sentence: pp.opened
        ? `I noticed you've had a look at the portfolio proposal I sent on ${day(p.sentAt!)} (${p.ref}). Do you have any questions about it? I'm happy to go through the changes on a short call.`
        : `On ${day(p.sentAt!)} I sent you a portfolio proposal (${p.ref}) in the Billions app. When you have a few minutes, please take a look; it sets out the changes I'd suggest and why.`,
      attach: p.actions && p.before && p.after ? { label: 'Attach proposal PDF', request: { kind: 'proposal', clientId: c.id, proposalId: p.id } } : undefined,
      urgent: pp.daysSinceSent >= 7,
    })
  }

  // A rebalance waiting for their approval
  const rb = pendingRebalancesOf(c.id, now)[0]
  if (rb) {
    out.push({
      id: `rebalance-${rb.eventId}`,
      kind: 'rebalance',
      title: 'Rebalance not approved',
      detail: `"${rb.title}" reached their app on ${day(rb.sentAt)}, ${rb.daysPending} days ago.`,
      sentence: `A rebalance for your model portfolio ("${rb.title}") has been waiting in the Billions app since ${day(rb.sentAt)}. It brings your holdings back in line with your plan, and approving it takes a couple of minutes.`,
      urgent: rb.daysPending >= 7,
    })
  }

  // Dates in the next 60 days: maturities, KYC, birthdays and anniversaries
  const dates = remindersBetween(now, addDays(now, 60)).filter((r) => r.clientId === c.id)
  const maturity = dates.find((r) => r.kind === 'maturity')
  if (maturity) {
    const what = /bond/i.test(maturity.title) ? 'bond' : 'fixed deposit'
    const amount = maturity.amount ? formatCompactINR(maturity.amount) : 'The money'
    out.push({
      id: `maturity-${maturity.id}`,
      kind: 'maturity',
      title: `${what === 'bond' ? 'Bond' : 'FD'} maturing ${day(maturity.date)}`,
      detail: `${maturity.amount ? formatCompactINR(maturity.amount) : 'An amount'} comes back to their bank account in ${differenceInCalendarDays(parseISO(maturity.date), now)} days.`,
      sentence: `Your ${what}${maturity.amount ? ` of ${amount}` : ''} matures on ${day(maturity.date)}. Before the money comes back to your bank account, it's worth deciding where it goes next: a short-duration debt fund for money you may need soon, or a high-quality corporate bond fund if you can leave it for a few years. Shall we discuss the options?`,
      attach: { label: 'Attach debt fund factsheet', request: { kind: 'factsheet', productId: 'mf-sahyadri-corpbond' } },
      urgent: differenceInCalendarDays(parseISO(maturity.date), now) <= 14,
    })
  }

  // Cash sitting in savings, less what a Cash Reserve goal keeps there
  const cash = cashOf(c).lines.filter((l) => l.kind === 'bank').reduce((s, l) => s + l.value - l.reserved, 0)
  if (cash >= 1000000) {
    out.push({
      id: 'idle-cash',
      kind: 'idle-cash',
      title: 'Idle cash',
      detail: `${formatCompactINR(cash)} in savings accounts.`,
      sentence: `I see about ${formatCompactINR(cash)} sitting in your savings accounts. If some of it isn't needed in the next few months, a liquid or short-duration debt fund could be a better place to park it. Happy to suggest a couple of options.`,
      attach: { label: 'Attach debt fund factsheet', request: { kind: 'factsheet', productId: 'mf-tejas-short' } },
    })
  }

  // A SIP debit that failed
  const failed = SIPS.filter((s) => s.clientId === c.id && s.failedInRow > 0)
    .map((s) => ({ s, d: lastDebit(s, now) }))
    .find((x) => x.d?.status === 'failed')
  if (failed) {
    const fund = productById(failed.s.productId)?.name ?? 'your fund'
    out.push({
      id: `sip-${failed.s.id}`,
      kind: 'sip-failed',
      title: failed.s.failedInRow > 1 ? `SIP failed ${failed.s.failedInRow} months running` : 'SIP debit failed',
      detail: `${formatCompactINR(failed.s.amount)} in ${fund} on ${day(failed.d!.date)}: ${failed.d!.failureReason ?? 'debit failed'}.`,
      sentence: `Your SIP instalment of ${formatCompactINR(failed.s.amount)} in ${fund} on ${day(failed.d!.date)} didn't go through (${(failed.d!.failureReason ?? 'the debit failed').toLowerCase()}). Your SIP is still active; please keep enough balance in your ${failed.s.mandate.bank} account before the next debit date.`,
      urgent: true,
    })
  }

  // KYC
  const kyc = dates.find((r) => r.kind === 'kyc')
  if (kyc || c.kyc === 'expiring') {
    out.push({
      id: 'kyc',
      kind: 'kyc',
      title: 'KYC expiring',
      detail: kyc ? `Expires ${day(kyc.date)}.` : 'KYC is due for renewal.',
      sentence: `Your KYC is due for renewal${kyc ? ` on ${day(kyc.date)}` : ' soon'}. After that you won't be able to make new investments until it's updated. It takes about five minutes in the Billions app (Profile > KYC); please don't email copies of your documents.`,
      urgent: !!kyc && differenceInCalendarDays(parseISO(kyc.date), now) <= 21,
    })
  }

  // Birthday or anniversary
  const occasion = dates.find((r) => (r.kind === 'birthday' || r.kind === 'anniversary') && differenceInCalendarDays(parseISO(r.date), now) <= 21)
  if (occasion) {
    const what = occasion.kind === 'birthday' ? 'birthday' : 'wedding anniversary'
    const days = differenceInCalendarDays(parseISO(occasion.date), now)
    out.push({
      id: `occasion-${occasion.id}`,
      kind: 'occasion',
      title: occasion.kind === 'birthday' ? 'Birthday coming up' : 'Anniversary coming up',
      detail: `${days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `On ${day(occasion.date)}`}.`,
      sentence: days === 0 ? `Before anything else, a very happy ${what}, ${name}! I hope it's a wonderful day.` : `I also wanted to wish you well ahead of your ${what} on ${day(occasion.date)}. I hope it's a wonderful day.`,
    })
  }

  // A goal that's off track
  const short = planGoalsOf(c.id)
    .map((g) => ({ g, p: goalProgress(g, now) }))
    .filter((x) => !x.p.onTrack)
    .sort((a, b) => b.p.shortfall - a.p.shortfall)[0]
  if (short) {
    const sip = Math.ceil(short.p.sipNeeded / 1000) * 1000
    out.push({
      id: `goal-${short.g.id}`,
      kind: 'goal',
      title: `${short.g.name} off track`,
      detail: `Projected short by ${formatCompactINR(short.p.shortfall)}; about ${formatCompactINR(sip)} a month would close the gap.`,
      sentence: `I've been looking at your ${short.g.name.toLowerCase()} goal. At the current pace it may fall short of the target by around ${formatCompactINR(short.p.shortfall)}, based on our planning assumptions. Raising your monthly investment towards it to about ${formatCompactINR(sip)} would help close the gap. I'd be glad to walk you through the numbers.`,
    })
  }

  // Funds that are lagging
  const lagging = fundActions(holdingsOf(c.id), now).filter((a) => a.kind === 'switch' || a.kind === 'wait' || (a.kind === 'redeem' && a.gap !== undefined && a.gap < 0))
  if (lagging.length) {
    const top = lagging[0]
    const names = lagging.slice(0, 2).map((a) => a.holding.name)
    out.push({
      id: `lagging-${top.holding.id}`,
      kind: 'lagging-fund',
      title: lagging.length > 1 ? `${lagging.length} funds lagging` : 'A fund is lagging',
      detail: `${names.join(', ')}${lagging.length > 2 ? ` and ${lagging.length - 2} more` : ''}.`,
      sentence: `${names.length > 1 ? `A couple of your funds (${names.join(' and ')}) have` : `${names[0]} has`} been trailing ${names.length > 1 ? 'their benchmarks' : 'its benchmark'} recently${top.to ? `, and ${top.to.name} looks like a stronger option in the same category` : ''}. Before making any change we'd look at tax and exit loads together, so I'd suggest a short review.`,
      attach: top.to ? { label: `Attach ${top.to.name} factsheet`, request: { kind: 'factsheet', productId: top.to.id } } : undefined,
    })
  }

  // Follow-ups from the last meeting
  const note = meetingNotesOf(c.id)[0]
  const open = note?.items.filter((i) => i.status === 'open') ?? []
  if (note && open.length) {
    out.push({
      id: `follow-up-${note.id}`,
      kind: 'follow-up',
      title: 'Follow-ups from last meeting',
      detail: `${note.title}, ${day(note.at)}: ${open.length} open.`,
      sentence: `Following up on our conversation on ${day(note.at)}, here's what we agreed:\n${open.map((i) => `- ${itemLabel(i)}${i.owner === 'rm' ? ' (I’ll take care of this)' : ''}`).join('\n')}`,
    })
  }

  // House view, always available
  out.push({
    id: 'house-view',
    kind: 'house-view',
    title: 'House view',
    detail: `Updated ${day(HOUSE_VIEW_NOTE.updated)}.`,
    sentence: `For context, here's our current house view: ${HOUSE_VIEW_NOTE.text}`,
    attach: { label: 'Attach house view note', request: { kind: 'research', resourceId: HOUSE_VIEW_RESEARCH_ID } },
  })

  return out
}

/* ---------- Template placeholders ---------- */

function quarterLabel(now: Date) {
  // India's financial year: Q1 is Apr–Jun
  const q = Math.floor(((now.getMonth() + 9) % 12) / 3) + 1
  const fy = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
  return `Q${q} FY${String(fy + 1).slice(2)}`
}

/** Values for template placeholders; missing ones are left out and stay as [blanks] */
export function templateValues(c: Client | undefined, rmName: string, now: Date): Record<string, string> {
  const v: Record<string, string> = {
    rmFirstName: first(rmName),
    quarter: quarterLabel(now),
    houseView: HOUSE_VIEW_NOTE.text,
    houseViewDate: format(parseISO(HOUSE_VIEW_NOTE.updated), 'd MMM yyyy'),
    meetingMode: 'meeting',
    statementPeriod: `1 Apr ${now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1} to ${format(now, 'd MMM yyyy')}`,
  }
  if (!c) return v
  v.firstName = first(c.name)
  v.fullName = c.name
  if (c.aum > 0) v.aum = formatCompactINR(c.aum)
  const p = pendingProposalOf(c.id, now)?.proposal ?? shareableProposal(c.id)
  if (p) {
    v.proposalRef = p.ref
    if (p.sentAt) v.proposalSentOn = format(parseISO(p.sentAt), 'd MMM')
  }
  const rb = pendingRebalancesOf(c.id, now)[0]
  if (rb) v.rebalanceTitle = rb.title
  const dates = remindersBetween(now, addDays(now, 90)).filter((r) => r.clientId === c.id)
  const kyc = dates.find((r) => r.kind === 'kyc')
  if (kyc) v.kycDate = format(parseISO(kyc.date), 'd MMM yyyy')
  const mat = dates.find((r) => r.kind === 'maturity')
  if (mat) {
    v.maturityWhat = /bond/i.test(mat.title) ? 'bond' : 'fixed deposit'
    if (mat.amount) v.maturityAmount = formatCompactINR(mat.amount)
    v.maturityDate = format(parseISO(mat.date), 'd MMM yyyy')
  }
  const meeting = eventsBetween(now, addDays(now, 30))
    .filter((e) => e.clientId === c.id && parseISO(e.start) > now)
    .sort((a, b) => a.start.localeCompare(b.start))[0]
  if (meeting) {
    v.meetingDate = format(parseISO(meeting.start), 'EEEE d MMM')
    v.meetingTime = format(parseISO(meeting.start), 'h:mm a')
    v.meetingMode = meeting.mode === 'in-person' ? `meeting${meeting.location ? ` at ${meeting.location}` : ''}` : MODE_LABEL[meeting.mode].toLowerCase()
  }
  const occ = dates.find((r) => r.kind === 'birthday' || r.kind === 'anniversary')
  v.occasion = occ?.kind === 'anniversary' ? 'wedding anniversary' : 'birthday'
  const sip = SIPS.filter((s) => s.clientId === c.id && s.failedInRow > 0)
    .map((s) => ({ s, d: lastDebit(s, now) }))
    .find((x) => x.d?.status === 'failed')
  if (sip) {
    v.sipFund = productById(sip.s.productId)?.name ?? ''
    v.sipAmount = formatCompactINR(sip.s.amount)
    v.sipReason = (sip.d!.failureReason ?? 'the debit failed').toLowerCase()
  }
  return v
}

/** The template with placeholders filled; unknown ones become [blanks] the RM must complete */
export function fillTemplate(t: Pick<EmailTemplate, 'subject' | 'body'>, values: Record<string, string>) {
  const fill = (s: string) => s.replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key] || `[${key.replace(/([A-Z])/g, ' $1').toLowerCase()}]`)
  return { subject: fill(t.subject), body: fill(t.body) }
}

/** Templates that make sense for this client, best fit first */
export function templatesFor(c: Client | undefined, now: Date): { template: EmailTemplate; fits: boolean }[] {
  if (!c) return EMAIL_TEMPLATES.map((template) => ({ template, fits: true }))
  const v = templateValues(c, '', now)
  const fits = (t: EmailTemplate): boolean => {
    switch (t.id) {
      case 'proposal-follow-up':
        return !!v.proposalRef
      case 'rebalance-reminder':
        return !!v.rebalanceTitle
      case 'kyc-reminder':
        return !!v.kycDate || c.kyc === 'expiring'
      case 'sip-failed':
        return !!v.sipFund
      case 'fd-maturing':
        return !!v.maturityDate
      case 'meeting-confirmation':
        return !!v.meetingDate
      case 'welcome':
        return differenceInCalendarDays(now, parseISO(c.assignedAt)) <= 30
      case 'quarterly-review':
      case 'statement-enclosed':
        return c.aum > 0
      default:
        return true
    }
  }
  return EMAIL_TEMPLATES.map((template) => ({ template, fits: fits(template) })).sort((a, b) => Number(b.fits) - Number(a.fits))
}
