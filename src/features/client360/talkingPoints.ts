/**
 * Talking points for the RM's next conversation with a client, written from
 * their portfolio, goals, app activity, dates and open proposals. Plain
 * sentences the RM can say, most useful first.
 */
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { formatCompactINR } from '@/lib/format'
import { PRODUCTS } from '@/mocks/products'
import type { CalendarReminder } from '@/types/calendar'
import type { AppActivity, Goal, Proposal } from '@/types/engagement'
import type { ClientCtx } from './Client360'
import { goalProgress } from './goalMath'
import { holdingDetail } from './holdingDetail'
import { equitySplit } from '@/features/customers/insights'

export type TalkingTopic = 'Portfolio' | 'Tax' | 'Goals' | 'Market view' | 'In the app' | 'Personal' | 'Proposal' | 'Cash'

export interface TalkingPoint {
  topic: TalkingTopic
  text: string
}

const LTCG_FREE = 125000

export function talkingPoints(ctx: ClientCtx, extra: { goals: Goal[]; activity: AppActivity[]; dates: CalendarReminder[]; proposals: Proposal[] }): TalkingPoint[] {
  const { client, portfolio, summary, now } = ctx
  const out: TalkingPoint[] = []

  // Personal dates first: they open the call
  const date = extra.dates.find((r) => r.clientId === client.id && (r.kind === 'birthday' || r.kind === 'anniversary') && differenceInCalendarDays(parseISO(r.date), now) <= 21)
  if (date) {
    const days = differenceInCalendarDays(parseISO(date.date), now)
    out.push({ topic: 'Personal', text: `${date.kind === 'birthday' ? 'Birthday' : 'Wedding anniversary'} ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `on ${format(parseISO(date.date), 'd MMM')}`}. Start with wishes.` })
  }

  // How the money has done
  if (summary.billions > 0 && summary.change1m !== null) {
    const ch = summary.change1m
    out.push({ topic: 'Portfolio', text: `Their Billions portfolio is ${ch >= 0 ? 'up' : 'down'} ${Math.abs(ch).toFixed(1)}% this month, now ${formatCompactINR(summary.billions)}${summary.xirr !== null ? `, ${summary.xirr >= 0 ? '+' : '−'}${Math.abs(summary.xirr).toFixed(1)}% a year since they started` : ''}. ${ch < 0 ? 'Reassure: this is within normal swings for their mix.' : 'A good moment to talk about adding to it.'}` })
  }
  const funds = portfolio.holdings.filter((h) => (h.assetClass === 'mf' || h.assetClass === 'sif') && h.xirr !== undefined)
  const best = [...funds].filter((h) => PRODUCTS.find((p) => p.id === h.productId)?.houseView !== 'negative').sort((a, b) => (b.xirr ?? 0) - (a.xirr ?? 0))[0]
  if (best && (best.xirr ?? 0) > 12) out.push({ topic: 'Portfolio', text: `Best performer: ${best.name}, +${best.xirr!.toFixed(1)}% a year on ${formatCompactINR(best.value)}.` })

  // Tax: long-term gains they can book tax-free this financial year
  const fyEnd = new Date(now.getMonth() >= 3 ? now.getFullYear() + 1 : now.getFullYear(), 2, 31)
  const ltcg = funds.filter((h) => h.source === 'billions').reduce((s, h) => {
    const d = holdingDetail(h, now)
    return d.rule === 'equity' ? s + Math.max(0, d.ltcg) : s
  }, 0)
  if (ltcg > 20000) out.push({ topic: 'Tax', text: `${formatCompactINR(ltcg)} of long-term equity gains with Billions. They can book up to ${formatCompactINR(Math.min(ltcg, LTCG_FREE))} tax-free before ${format(fyEnd, 'd MMM')} and reinvest the same day.` })

  // Goals
  const goals = extra.goals.map((g) => ({ g, p: goalProgress(g, now) }))
  const short = goals.filter((x) => !x.p.onTrack).sort((a, b) => b.p.shortfall - a.p.shortfall)[0]
  if (short) out.push({ topic: 'Goals', text: `${short.g.name} is short by ${formatCompactINR(short.p.shortfall)}. About ${formatCompactINR(Math.ceil(short.p.sipNeeded / 1000) * 1000)} a month would close the gap.` })
  else if (goals.length) out.push({ topic: 'Goals', text: `${goals.length === 1 ? 'Their goal is' : `All ${goals.length} goals are`} on track. Ask if anything new is coming up: a home, education, a sabbatical.` })

  // Market view against what they hold
  const split = equitySplit(portfolio.holdings)
  const smallMid = ((split.caps.get('mid') ?? 0) + (split.caps.get('small') ?? 0)) / (split.total || 1)
  if (split.total > 0 && smallMid > 0.35) out.push({ topic: 'Market view', text: `${Math.round(smallMid * 100)}% of their equity is in mid and small caps, where valuations are stretched. Explain why the plan leans on large and flexi caps for new money.` })
  const negative = portfolio.holdings.filter((h) => h.productId && PRODUCTS.find((p) => p.id === h.productId)?.houseView === 'negative')
  if (negative.length) out.push({ topic: 'Market view', text: `Research is negative on ${negative.map((h) => h.name).slice(0, 2).join(' and ')}. Talk through switching once any exit load ends.` })

  // What they did in the app
  const signal = extra.activity.find((a) => a.signal)
  const last = signal ?? extra.activity[0]
  if (last) out.push({ topic: 'In the app', text: `${format(parseISO(last.at), 'd MMM')}: ${last.text.replace(/\.$/, '')}. ${last.signal === 'risk' ? 'Ask what prompted it.' : last.signal === 'interest' ? 'Ask if they want to go ahead.' : 'Ask if they have questions.'}` })

  // Money not working
  if (summary.idleCash >= 1000000) out.push({ topic: 'Cash', text: `${formatCompactINR(summary.idleCash)} sitting in savings at about 3%${summary.reservedInBank ? ' (their Cash Reserve left out)' : ''}. A short-term debt fund would earn roughly ${formatCompactINR(summary.idleCash * 0.035)} more a year.` })
  if (summary.maturingSoon > 0) out.push({ topic: 'Cash', text: `${formatCompactINR(summary.maturingSoon)} of FDs and bonds mature soon. Plan where it goes before it lands in savings.` })

  // Proposal waiting
  const open = extra.proposals.find((p) => p.status === 'sent' || p.status === 'viewed')
  if (open) out.push({ topic: 'Proposal', text: `Proposal ${open.ref} ${open.status === 'viewed' ? 'was opened' : 'was sent'} ${open.sentAt ? `on ${format(parseISO(open.sentAt), 'd MMM')}` : ''} and is waiting for their OK. Walk them through it.` })

  return out.slice(0, 7)
}
