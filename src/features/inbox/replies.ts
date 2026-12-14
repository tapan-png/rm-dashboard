/**
 * Help with the open email: how the sender sounds, what's still open for the
 * client, and two or three short replies written from their data that the RM
 * can open in compose and edit.
 */
import { addDays, format } from 'date-fns'
import { pendingProposalOf, pendingRebalancesOf } from '@/api/rebalanceStatus'
import { callRequestsOf, proposalsOf } from '@/api/customers'
import { productById } from '@/api/orders'
import { counterpart, redemptionHint, amountIn } from '@/api/inbox'
import { FLAG_LABEL, summarize, type CustomerSummary } from '@/features/customers/insights'
import { formatCompactINR, formatINR } from '@/lib/format'
import { CURRENT_USER } from '@/mocks/currentUser'
import { SIPS } from '@/mocks/sips'
import type { Client } from '@/types/client'
import type { ComposeDraft, EmailThread } from '@/types/inbox'

const TONE_RE = /disappointed|unhappy|not happy|close my account|move my money|moving my money|frustrat|worst|fed up|unacceptable/i

/** The sender sounds upset: better to call than to write back */
export function soundsUnhappy(t: EmailThread): boolean {
  return t.messages.some((m) => !m.outgoing && TONE_RE.test(m.body))
}

export interface OpenItem {
  id: string
  text: string
  tone: 'risk' | 'warn' | 'info' | 'good'
  /** In-app link */
  to?: string
}

const c360 = (id: string, tab?: string) => `/customers/clients/${id}${tab ? `?tab=${tab}` : ''}`

/** What's open for the client right now, from the rest of the dashboard */
export function openItems(c: Client, s: CustomerSummary, now: Date): OpenItem[] {
  const out: OpenItem[] = []
  const pending = pendingProposalOf(c.id, now)
  if (pending)
    out.push({
      id: 'proposal',
      text: `Proposal ${pending.proposal.ref} sent ${pending.daysSinceSent} ${pending.daysSinceSent === 1 ? 'day' : 'days'} ago, ${pending.opened ? 'opened but not acted on' : 'not opened yet'}`,
      tone: 'info',
      to: c360(c.id, 'products'),
    })
  const rebalances = pendingRebalancesOf(c.id, now)
  if (rebalances.length) out.push({ id: 'rebalance', text: `${rebalances.length} rebalance${rebalances.length > 1 ? 's' : ''} sent to the app and not done`, tone: 'warn', to: c360(c.id, 'products') })
  for (const sip of SIPS.filter((x) => x.clientId === c.id && x.failedInRow > 0 && x.status === 'active')) {
    out.push({
      id: `sip-${sip.id}`,
      text: `SIP of ${formatINR(sip.amount)} in ${productById(sip.productId)?.name ?? 'a fund'} failed ${sip.failedInRow === 1 ? 'last month' : `${sip.failedInRow} months in a row`}`,
      tone: 'risk',
      to: c360(c.id, 'orders'),
    })
  }
  if (c.kyc !== 'verified' && c.stage !== 'lead') out.push({ id: 'kyc', text: c.kyc === 'expiring' ? 'KYC expires soon' : 'KYC not complete', tone: 'warn', to: c360(c.id, 'profile') })
  if (s.flags.includes('idle-cash')) out.push({ id: 'cash', text: `${formatCompactINR(s.idleCash)} idle in bank accounts`, tone: 'good', to: c360(c.id, 'portfolio') })
  if (s.flags.includes('fd-maturing')) out.push({ id: 'fd', text: `${formatCompactINR(s.maturingSoon)} in FDs or bonds maturing within 30 days`, tone: 'good', to: c360(c.id, 'portfolio') })
  const calls = callRequestsOf(c.id)
  if (calls.length) out.push({ id: 'call', text: `Asked for a call in the app: “${calls[0].topic}”`, tone: 'good', to: `/calendar?with=${c.id}&title=${encodeURIComponent(calls[0].topic)}` })
  if (s.flags.includes('redeem')) out.push({ id: 'redeem', text: FLAG_LABEL.redeem, tone: 'risk', to: c360(c.id, 'activity') })
  if (s.flags.includes('overdue') && s.daysSinceContact !== null) out.push({ id: 'overdue', text: `No call or meeting for ${s.daysSinceContact} days`, tone: 'warn', to: `/calendar?with=${c.id}&title=${encodeURIComponent('Catch-up call')}` })
  return out
}

export { summarize }

export interface SuggestedReply {
  label: string
  draft: Partial<ComposeDraft>
}

const first = (name: string) => name.split(' ')[0]
const SIGN = `Best,\n${CURRENT_USER.name}`

/** Two or three short replies the RM can start from */
export function suggestReplies(t: EmailThread, c: Client | undefined, now: Date): SuggestedReply[] {
  const to = counterpart(t)
  const name = first(c && c.email === to.email ? c.name : to.name)
  const subject = t.subject.startsWith('Re:') ? t.subject : `Re: ${t.subject}`
  const draft = (label: string, body: string): SuggestedReply => ({
    label,
    draft: { threadId: t.id, to: [{ name: to.name, email: to.email, clientId: c?.id }], subject, body: `Hi ${name},\n\n${body}\n\n${SIGN}`, attachments: [] },
  })
  const text = t.messages.filter((m) => !m.outgoing).map((m) => m.body).join('\n')
  const has = (l: string) => t.labels.includes(l as never)
  const out: SuggestedReply[] = []

  if (has('complaint')) {
    out.push(draft('Apologise and own it', `I’m sorry about this, and I understand how frustrating it is. I’ve escalated it with our operations team today and will call you by this evening with what went wrong and when it will be fixed.`))
    out.push(draft('Ask for a quick call', `Thank you for telling me. Could I call you in the next hour to sort this out? Let me know a time that suits you.`))
  }
  if (has('redemption') && c) {
    const hint = redemptionHint(t, c.id, now)
    const amount = hint?.amount ?? amountIn(text)
    const amt = amount ? formatCompactINR(amount) : 'the amount'
    const fund = hint?.holding.name ?? 'the fund'
    const costs = hint ? `${hint.exitLoad > 0 ? `There is an exit load of about ${formatCompactINR(hint.exitLoad)} on units under a year old` : 'There is no exit load'}, and the tax should be about ${formatCompactINR(hint.tax)}.` : ''
    out.push(draft('Confirm the redemption', `I’ve noted your request to redeem ${amt} from ${fund}. ${costs} I’ll send it to your app to approve today; the money usually reaches your bank in 2–3 working days.`.replace(/\s+/g, ' ').trim()))
    out.push(draft('Offer an SWP instead', `Happy to arrange the ${amt}. If you’ll need money regularly, a monthly withdrawal (SWP) can be gentler on tax than one large redemption. Shall we talk it through before I place it?`))
  }
  if (has('investment')) {
    const amount = amountIn(text)
    out.push(draft('Suggest a plan', `Thank you for thinking of us. ${amount ? `For the ${formatCompactINR(amount)}, ` : ''}I’d suggest putting it in line with your ${c ? c.riskProfile : 'risk'} model portfolio, with an STP over three months for the equity part. I’ll send the details to your app to approve.`))
  }
  if (has('proposal')) {
    const ref = text.match(/TP-\d{2}-\d{4}/)?.[0]
    const p = ref && c ? proposalsOf(c.id).find((x) => x.ref === ref) : undefined
    if (p?.status === 'expired') out.push(draft('Send a fresh proposal', `The link for ${ref} has expired, so I’ll send you an updated proposal in the app today with current prices.`))
    else out.push(draft('Offer to walk through it', `Good questions on ${ref ?? 'the proposal'}. The short answer is that the plan keeps your mix within the model’s ranges; I’d like to walk you through the numbers. Would a 20-minute call tomorrow work?`))
  }
  if (has('kyc')) out.push(draft('Confirm documents received', `Thank you, I’ve received the documents. I’ll update your details and confirm within 2 working days. Nothing else is needed from you for now.`))
  if (has('statement')) out.push(draft('Send the statement', `Please find the statement attached. Let me know if your CA needs it in a different format.`))
  if (has('meeting')) {
    const d1 = format(addDays(now, 2), 'EEEE d MMM')
    const d2 = format(addDays(now, 3), 'EEEE d MMM')
    out.push(draft('Offer two slots', `Happy to meet. Would ${d1} at 11 am or ${d2} at 4 pm work for you? I’ll send an invite once you confirm.`))
  }
  if (has('market-query')) out.push(draft('Reassure and offer a call', `Markets will have weeks like this. Your portfolio is built for your goals, and nothing in it needs changing right now. Happy to go through it on a short call this week.`))
  if (has('lead')) out.push(draft('Introduce yourself', `Thank you for reaching out. I’m a relationship manager at Billions, and I’d be glad to help. Could we set up a 30-minute call this week to understand what you’re looking for?`))
  out.push(draft('Acknowledge', `Thanks for your email. I’m looking into this and will come back to you by end of day.`))

  // Keep the first three, without repeats
  const seen = new Set<string>()
  return out.filter((r) => (seen.has(r.label) ? false : (seen.add(r.label), true))).slice(0, 3)
}
