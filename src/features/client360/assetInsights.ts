/**
 * Per asset (mutual funds, stocks, FDs, gold, PMS…): what we see in it, and
 * lines the RM can use with the client. Worked out from the holdings, the
 * product shelf and research's view. Pure: same holdings and date, same output.
 */
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { equitySplit, overlaps } from '@/features/customers/insights'
import { formatCompactINR, formatPct } from '@/lib/format'
import { PRODUCTS } from '@/mocks/products'
import type { Client } from '@/types/client'
import { ASSET_CLASS_LABEL, ASSET_CLASS_ORDER, type AssetClass, type PortfolioHolding } from '@/types/portfolio'
import type { Product } from '@/types/product'
import { weightedXirr, type ClassInsight } from './assetClassInsights'
import { fundActionFor } from './fundActions'

export interface AssetView {
  assetClass: AssetClass
  label: string
  holdings: PortfolioHolding[]
  value: number
  invested: number
  gain: number
  shareOfNetWorth: number
  xirr: number | null
  /** Held with Billions, ₹ */
  withBillions: number
  insights: ClassInsight[]
  /** Lines the RM can say about it */
  talk: string[]
}

const sum = (l: PortfolioHolding[]) => l.reduce((s, h) => s + h.value, 0)
const pct = (a: number, b: number) => (b ? (a / b) * 100 : 0)
const productOf = (h: PortfolioHolding): Product | undefined => (h.productId ? PRODUCTS.find((p) => p.id === h.productId) : undefined)
/** Regular plans cost about this much more a year than direct, % */
const REGULAR_EXTRA = 0.8

interface In {
  client: Client
  list: PortfolioHolding[]
  all: PortfolioHolding[]
  value: number
  total: number
  now: Date
  plan: string[]
}
type Out = { insights: ClassInsight[]; talk: string[] }

/** One view per asset they hold, largest first */
export function assetViews(client: Client, holdings: PortfolioHolding[], now: Date, plan: string[]): AssetView[] {
  const total = sum(holdings)
  return ASSET_CLASS_ORDER.flatMap((ac) => {
    const list = holdings.filter((h) => h.assetClass === ac).sort((a, b) => b.value - a.value)
    if (!list.length) return []
    const value = sum(list)
    const invested = list.reduce((s, h) => s + h.invested, 0)
    const { insights, talk } = (BUILDERS[ac] ?? generic)({ client, list, all: holdings, value, total, now, plan })
    return [
      {
        assetClass: ac,
        label: ASSET_CLASS_LABEL[ac],
        holdings: list,
        value,
        invested,
        gain: ac === 'cash' ? 0 : value - invested,
        shareOfNetWorth: pct(value, total),
        xirr: ac === 'cash' ? null : weightedXirr(list),
        withBillions: sum(list.filter((h) => h.source === 'billions')),
        insights,
        talk,
      },
    ]
  }).sort((a, b) => b.value - a.value)
}

const mf = ({ client, list, value, now, plan }: In): Out => {
  const insights: ClassInsight[] = []
  const talk: string[] = []
  const first = client.name.split(' ')[0]
  const billions = sum(list.filter((h) => h.source === 'billions'))
  insights.push({ tone: 'info', text: `${list.length} funds; ${formatPct(pct(billions, value), 0)} is with Billions, the rest elsewhere.` })
  // Equity, debt, hybrid
  const debt = sum(list.filter((h) => h.bucket === 'debt'))
  insights.push({ tone: 'info', text: `${formatPct(pct(value - debt, value), 0)} in equity and hybrid funds, ${formatPct(pct(debt, value), 0)} in debt and liquid funds.` })
  // Regular plans and what they cost
  const regular = list.filter((h) => h.plan === 'regular' && h.source !== 'billions')
  if (regular.length) {
    const cost = regular.reduce((s, h) => {
      const p = productOf(h)
      const extra = p?.costRegularPct ? p.costRegularPct - p.costPct : REGULAR_EXTRA
      return s + (h.value * extra) / 100
    }, 0)
    insights.push({ tone: 'warn', text: `${regular.length} regular ${regular.length === 1 ? 'plan' : 'plans'} (${formatCompactINR(sum(regular))}) cost about ${formatCompactINR(cost)} a year more than direct.` })
    talk.push(`“You’re paying about ${formatCompactINR(cost)} a year in distributor commission on ${formatCompactINR(sum(regular))}. Moving them to Billions takes one signature: same funds, no tax, no exit load.”`)
  }
  // Actions
  const acts = list.map((h) => fundActionFor(h, now, plan))
  const sw = acts.filter((a) => a.kind === 'switch' || a.kind === 'wait')
  if (sw.length) {
    insights.push({ tone: 'warn', text: `${sw.length} ${sw.length === 1 ? 'fund is' : 'funds are'} lagging or on research’s sell list (${formatCompactINR(sw.reduce((s, a) => s + a.holding.value, 0))}).` })
    const a = sw[0]
    talk.push(a.kind === 'wait' ? `“${a.holding.name} has slipped behind and our research is cautious. We’ll switch once the exit load ends, so it costs you nothing extra.”` : `“${a.holding.name} has trailed its benchmark. I’d move it to ${a.to?.name ?? 'a stronger fund'}; ${a.tax > 0 ? `the tax would be about ${formatCompactINR(a.tax)}` : 'there’s little tax to pay'}.”`)
  }
  // Look-through
  const split = equitySplit(list)
  if (split.total) {
    const ms = pct((split.caps.get('mid') ?? 0) + (split.caps.get('small') ?? 0), split.total)
    const high = client.riskProfile !== 'aggressive' && ms > 40
    insights.push({ tone: high ? 'warn' : 'info', text: `Looking through the funds: ${formatPct(ms, 0)} mid and small caps; biggest sector ${split.sectors[0]?.[0] ?? '–'} at ${formatPct(pct(split.sectors[0]?.[1] ?? 0, split.total), 0)}.` })
    if (ms > 35) talk.push(`“About ${formatPct(ms, 0)} of your fund money is in mid and small companies. They’ve done well, but they fall harder; new money should lean on large and flexi caps.”`)
  }
  const ov = overlaps(list)[0]
  if (ov && ov.pct >= 25) insights.push({ tone: 'warn', text: `${ov.a.name} and ${ov.b.name} share ${formatPct(ov.pct, 0)} of their stocks: less spread than it looks.` })
  // ELSS lock-in
  const elss = list.filter((h) => productOf(h)?.category === 'ELSS' || /elss|tax saver/i.test(h.name))
  if (elss.length) insights.push({ tone: 'info', text: `${formatCompactINR(sum(elss))} in ELSS: each instalment is locked for 3 years.` })
  const x = weightedXirr(list)
  if (x !== null) talk.unshift(`“Your funds have grown ${x >= 0 ? '' : '−'}${Math.abs(x).toFixed(1)}% a year, ${formatCompactINR(value)} today on ${formatCompactINR(list.reduce((s, h) => s + h.invested, 0))} put in.”`)
  if (!plan.length) talk.push(`“${first}, I’d like to bring these under one model portfolio so each fund has a job and we review them together.”`)
  return { insights, talk }
}

const stocks = ({ list, value, all, now }: In): Out => {
  const insights: ClassInsight[] = []
  const talk: string[] = []
  const fin = sum(all.filter((h) => h.bucket !== 'real-estate'))
  const top = list[0]
  insights.push({ tone: pct(top.value, fin) > 10 ? 'warn' : 'info', text: `${list.length} stocks; the largest, ${top.name}, is ${formatPct(pct(top.value, value), 0)} of them and ${formatPct(pct(top.value, fin), 1)} of financial assets.` })
  const split = equitySplit(list)
  if (split.sectors[0]) insights.push({ tone: pct(split.sectors[0][1], split.total) > 40 ? 'warn' : 'info', text: `${split.sectors[0][0]} make up ${formatPct(pct(split.sectors[0][1], split.total), 0)} of their stocks.` })
  const losers = list.filter((h) => h.value < h.invested)
  if (losers.length) {
    const loss = losers.reduce((s, h) => s + h.invested - h.value, 0)
    insights.push({ tone: 'good', text: `${losers.length} at a loss (${formatCompactINR(loss)}): can be booked to cut tax on gains this year.` })
    const fy = new Date(now.getMonth() >= 3 ? now.getFullYear() + 1 : now.getFullYear(), 2, 31)
    talk.push(`“${losers[0].name} is down ${formatCompactINR(losers[0].invested - losers[0].value)}. Selling before ${format(fy, 'd MMM')} and buying back later can save tax on your other gains.”`)
  }
  if (pct(top.value, fin) > 10) talk.push(`“${top.name} is a big part of your money. Do you want to trim it over a few months so one company can’t hurt you much?”`)
  if (list.every((h) => h.source !== 'billions')) talk.push('“If you’d like, our stock baskets give you the same kind of companies, rebalanced for you.”')
  return { insights, talk }
}

const global: Builder = ({ list, value, total }) => ({
  insights: [
    { tone: 'info', text: `${formatPct(pct(value, total), 1)} of net worth in US stocks and ETFs: a hedge against the rupee falling.` },
    { tone: 'info', text: 'Under LRS they can send up to $2.5 lakh a year; TCS applies above ₹10 L.' },
  ],
  talk: [`“Your US holdings are ${formatCompactINR(value)}. They’ve also gained from the rupee; adding a little each quarter keeps that hedge going.”`, ...(list.some((h) => /S&P|Nasdaq|ETF/i.test(h.name)) ? ['“The ETF spreads you across 500 companies; single US stocks add risk without much extra return.”'] : [])],
})

const hedged: Builder = ({ list, value }) => {
  const insights: ClassInsight[] = []
  const talk: string[] = []
  const withNet = list.map((h) => ({ h, p: productOf(h) })).filter((x) => x.p?.fundamentals.netEquityPct !== undefined)
  if (withNet.length) {
    const net = withNet.reduce((s, x) => s + x.p!.fundamentals.netEquityPct! * x.h.value, 0) / (sum(withNet.map((x) => x.h)) || 1)
    insights.push({ tone: 'info', text: `About ${formatPct(net, 0)} net equity: they hedge, so they should fall less than plain equity funds.` })
    talk.push(`“These can bet on and against stocks, so in a fall they’ve tended to lose less. Think of them as a calmer way to own equity.”`)
  }
  if (list.some((h) => h.assetClass === 'cat3')) insights.push({ tone: 'info', text: 'Cat III AIFs pay tax inside the fund; what they see is post-tax.' })
  const lock = list.map((h) => productOf(h)?.lockIn).find(Boolean)
  if (lock) insights.push({ tone: 'info', text: `Lock-in: ${lock}.` })
  insights.push({ tone: 'info', text: `${formatCompactINR(value)} across ${list.length} ${list.length === 1 ? 'fund' : 'funds'}.` })
  return { insights, talk }
}

const pms: Builder = ({ list, value }) => {
  const insights: ClassInsight[] = []
  const talk: string[] = []
  for (const h of list.slice(0, 2)) {
    const p = productOf(h)
    if (p) insights.push({ tone: (p.returns.y1 ?? 0) < p.benchmarkReturns.y1 ? 'warn' : 'good', text: `${p.name}: ${p.returns.y1?.toFixed(1)}% over a year against ${p.benchmarkReturns.y1.toFixed(1)}% for the benchmark; ${p.costPct}% fee${p.profitSharePct ? ` plus ${p.profitSharePct}% over ${p.hurdlePct}%` : ''}.` })
  }
  insights.push({ tone: 'info', text: `${formatCompactINR(value)} in ${list.length} ${list.length === 1 ? 'strategy' : 'strategies'}; stocks sit in their own demat, so every trade is taxed in their name.` })
  talk.push('“Your PMS holds the stocks directly in your name. Let’s look at the gains booked this year so there are no tax surprises.”')
  return { insights, talk }
}

const illiquid: Builder = ({ list, value, total, client }) => {
  const insights: ClassInsight[] = []
  const share = pct(value, total)
  insights.push({ tone: share > 15 ? 'warn' : 'info', text: `${formatCompactINR(value)} (${formatPct(share, 1)} of net worth) can’t be sold when they like.` })
  const tenures = list.map((h) => productOf(h)?.privateDetails?.tenureYrs ?? 0).filter(Boolean)
  if (tenures.length) insights.push({ tone: 'info', text: `The longest fund runs ${Math.max(...tenures)} years; capital is called in stages.` })
  if (list.some((h) => h.source === 'manual')) insights.push({ tone: 'warn', text: 'Some values were added by the client and may be out of date.' })
  return {
    insights,
    talk: [`“${client.name.split(' ')[0]}, this money is tied up for years, so let’s keep enough in liquid funds for anything coming up in the next three.”`],
  }
}

const deposits: Builder = ({ list, value, now }) => {
  const what = list[0]?.assetClass === 'bonds' ? 'bonds' : 'deposits'
  const insights: ClassInsight[] = []
  const talk: string[] = []
  const dated = list.filter((h) => h.ratePct !== undefined)
  if (dated.length) {
    const rate = dated.reduce((s, h) => s + h.ratePct! * h.value, 0) / (sum(dated) || 1)
    insights.push({ tone: 'info', text: `Average ${formatPct(rate, 1)}: about ${formatPct(rate * 0.7, 1)} after tax at 30%.` })
    talk.push(`“Your ${what} earn about ${formatPct(rate, 1)}, so roughly ${formatPct(rate * 0.7, 1)} after tax. A short-duration fund has earned a little more and is only taxed when you sell.”`)
  }
  const soon = list.filter((h) => h.maturity && differenceInCalendarDays(parseISO(h.maturity), now) >= 0 && differenceInCalendarDays(parseISO(h.maturity), now) <= 90)
  if (soon.length) {
    const m = soon.sort((a, b) => a.maturity!.localeCompare(b.maturity!))[0]
    insights.push({ tone: 'good', text: `${formatCompactINR(sum(soon))} matures in the next 90 days, first on ${format(parseISO(m.maturity!), 'd MMM')}.` })
    talk.push(`“${m.name} matures on ${format(parseISO(m.maturity!), 'd MMM')}. Shall we decide now where it goes, so it doesn’t sit in savings?”`)
  }
  const credit = list.filter((h) => /NCD|Small Finance/i.test(h.name))
  if (credit.length) insights.push({ tone: 'warn', text: `${formatPct(pct(sum(credit), value), 0)} in NCDs or small finance banks: higher rates, more credit risk.` })
  return { insights, talk }
}

const gold: Builder = ({ list, value, total }) => {
  const share = pct(value, total)
  const insights: ClassInsight[] = [{ tone: share < 3 ? 'good' : share > 15 ? 'warn' : 'info', text: `${formatPct(share, 1)} of net worth; 5–10% is a common hedge.` }]
  const sgb = list.filter((h) => /Sovereign Gold Bond/i.test(h.name))
  if (sgb.length) insights.push({ tone: 'info', text: `${formatCompactINR(sum(sgb))} in SGBs: 2.5% a year interest and tax-free if held to maturity.` })
  const jw = list.filter((h) => /jewellery/i.test(h.name))
  if (jw.length) insights.push({ tone: 'info', text: `${formatCompactINR(sum(jw))} is jewellery: hard to sell at full value.` })
  return { insights, talk: [share < 5 ? '“Gold has done well and tends to rise when markets fall. A small SIP in a gold fund would take you towards 5–8%.”' : '“You have a healthy amount in gold; let’s not add more for now.”'] }
}

const retirement: Builder = ({ list, value, client }) => ({
  insights: [
    { tone: 'info', text: `${formatCompactINR(value)} locked until retirement (${list.map((h) => h.institution).filter((x, i, a) => a.indexOf(x) === i).join(', ')}).` },
    { tone: 'info', text: 'NPS: an extra ₹50,000 a year is deductible under 80CCD(1B) in the old tax regime.' },
  ],
  talk: [`“${client.name.split(' ')[0]}, are you on the old tax regime? If so, ₹50,000 more into NPS this year saves up to ₹15,600 in tax.”`],
})

const cash: Builder = ({ value, total }) => {
  const share = pct(value, total)
  const idle = value > 1000000
  return {
    insights: [{ tone: idle ? 'good' : 'info', text: `${formatCompactINR(value)} in savings at about 3%${idle ? `: a liquid fund would earn about ${formatCompactINR(value * 0.035)} more a year` : ', a sensible buffer'}.` }, { tone: 'info', text: `${formatPct(share, 1)} of net worth.` }],
    talk: idle ? [`“Keep three to six months of expenses in the bank; the rest can sit in a liquid fund and be back in your account the next working day.”`] : [],
  }
}

const realEstate: Builder = ({ value, total, list }) => ({
  insights: [{ tone: pct(value, total) > 50 ? 'warn' : 'info', text: `Property is ${formatPct(pct(value, total), 0)} of net worth; it can’t be sold in parts and rent yields 2–3%.` }, ...(list.some((h) => h.source === 'manual') ? [{ tone: 'info' as const, text: 'Values were added by the client and aren’t updated automatically.' }] : [])],
  talk: ['“When did you last get the flat valued? An up-to-date figure makes your net worth and goals more accurate.”'],
})

const baskets: Builder = ({ list, value }) => ({
  insights: [{ tone: 'info', text: `${formatCompactINR(value)} in ${list.length} ${list.length === 1 ? 'basket' : 'baskets'}, rebalanced by Billions.` }],
  talk: ['“The basket rebalances on its own; you’ll see a note in the app each time it does.”'],
})

function generic({ list, value }: In): Out {
  return { insights: [{ tone: 'info', text: `${formatCompactINR(value)} across ${list.length} ${list.length === 1 ? 'holding' : 'holdings'}.` }], talk: [] }
}

type Builder = (i: In) => Out
const BUILDERS: Partial<Record<AssetClass, Builder>> = {
  mf,
  equity: stocks,
  global,
  sif: hedged,
  cat3: hedged,
  pms,
  private: illiquid,
  startups: illiquid,
  preipo: illiquid,
  fd: deposits,
  bonds: deposits,
  gold,
  nps: retirement,
  epf: retirement,
  cash,
  'real-estate': realEstate,
  baskets,
}

