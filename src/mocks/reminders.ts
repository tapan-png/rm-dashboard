/**
 * All-day reminders on the calendar: dates in each client's life and money
 * (birthdays, maturities, renewals) and market or product events. Generated
 * deterministically, so the same client always has the same birthday.
 * Fund names are fictional, like the rest of the demo data.
 */
import { addDays, eachMonthOfInterval, endOfMonth, format, getDay, parseISO, setDate, startOfMonth } from 'date-fns'
import { CLIENTS } from '@/mocks/clients'
import { PRODUCTS, seeded } from '@/mocks/products'
import { SIPS } from '@/mocks/sips'
import type { CalendarReminder } from '@/types/calendar'

const ymd = (d: Date) => format(d, 'yyyy-MM-dd')
const firstName = (name: string) => name.split(' ')[0]
const roundTo = (n: number, step: number) => Math.max(step, Math.round(n / step) * step)

/** One-off dates (maturities, SIP ends, KYC) fall in this window around the demo's "now". */
const WINDOW_START = parseISO('2026-11-20')

/** A few fixed dates so this week always has something to show. */
const BIRTHDAY_OVERRIDE: Record<string, string> = { 'c-014': '12-09', 'c-005': '12-11' }

/** A client's birthday and wedding anniversary as MM-DD (anniversary for about a third of clients) */
export function lifeDates(clientId: string): { birthday: string; anniversary?: string } {
  const rnd = seeded('dates-' + clientId)
  const mmdd = (m: number, d: number) => `${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  const bMonth = Math.floor(rnd() * 12)
  const bDay = 1 + Math.floor(rnd() * 28)
  const hasAnniv = rnd() < 0.35
  const aMonth = Math.floor(rnd() * 12)
  const aDay = 1 + Math.floor(rnd() * 28)
  return { birthday: BIRTHDAY_OVERRIDE[clientId] ?? mmdd(bMonth, bDay), anniversary: hasAnniv ? mmdd(aMonth, aDay) : undefined }
}
const MATURITY_OVERRIDE: Record<string, { date: string; amount: number; what: 'FD' | 'bond' }> = {
  'c-004': { date: '2026-12-10', amount: 4000000, what: 'FD' },
}


function clientReminders(years: number[]): CalendarReminder[] {
  const out: CalendarReminder[] = []
  let expiringIdx = 0
  for (const c of CLIENTS) {
    const rnd = seeded('dates-' + c.id)
    const first = firstName(c.name)

    // Birthday and anniversary repeat every year (the same dates the client's profile shows)
    for (let i = 0; i < 5; i++) rnd()
    const life = lifeDates(c.id)
    for (const y of years) {
      const b = `${y}-${life.birthday}`
      out.push({
        id: `bday-${c.id}-${y}`,
        date: b,
        kind: 'birthday',
        group: 'client-dates',
        clientId: c.id,
        title: `${c.name}’s birthday`,
        detail: `Call or message ${first} to wish them. A reason to stay in touch, not to sell.`,
      })
      if (life.anniversary) {
        out.push({
          id: `anniv-${c.id}-${y}`,
          date: `${y}-${life.anniversary}`,
          kind: 'anniversary',
          group: 'client-dates',
          clientId: c.id,
          title: `${c.name}’s wedding anniversary`,
          detail: `Send ${first} and their family your wishes.`,
        })
      }
    }

    if (c.stage !== 'client') continue

    // Insurance renewals repeat every year; the policy sits with an insurer, so the RM refers to Pluto
    if (rnd() < 0.3) {
      const health = rnd() < 0.5
      const m = Math.floor(rnd() * 12)
      const d = 1 + Math.floor(rnd() * 28)
      for (const y of years) {
        out.push({
          id: `ins-${c.id}-${y}`,
          date: ymd(new Date(y, m, d)),
          kind: 'insurance',
          group: 'client-dates',
          clientId: c.id,
          title: `${first}’s ${health ? 'health policy' : 'term cover'} renews`,
          detail: `Check the cover still fits the family. Billions doesn’t sell insurance, so refer any change to Pluto.`,
          link: { label: health ? 'Health cover calculator' : 'Term cover calculator', to: `/tools/calculators/${health ? 'health' : 'term'}` },
        })
      }
    }

    // One-off dates
    const override = MATURITY_OVERRIDE[c.id]
    if (override || rnd() < 0.35) {
      const what = override?.what ?? (rnd() < 0.6 ? 'FD' : 'bond')
      const amount = override?.amount ?? roundTo(c.aum * (0.03 + rnd() * 0.07), 100000)
      out.push({
        id: `mat-${c.id}`,
        date: override?.date ?? ymd(addDays(WINDOW_START, Math.floor(rnd() * 200))),
        kind: 'maturity',
        group: 'client-dates',
        clientId: c.id,
        amount,
        title: `${first}’s ${what} matures`,
        detail: `The money comes back to ${first}’s bank account. Talk about where to put it before it sits idle.`,
        link: { label: 'Compare debt funds', to: '/tools/compare?ids=mf-sahyadri-corpbond,mf-tejas-short' },
      })
    }
    if (c.kyc === 'expiring') {
      out.push({
        id: `kyc-${c.id}`,
        date: ymd(addDays(parseISO('2026-12-12'), expiringIdx++ * 9)),
        kind: 'kyc',
        group: 'client-dates',
        clientId: c.id,
        title: `${first}’s KYC expires`,
        detail: `After this, ${first} can’t invest more until KYC is updated. Ask for fresh documents.`,
      })
    }
  }
  return out
}

/** The last instalment of each running SIP, from the same SIPs the Orders › SIPs page shows. */
function sipEndReminders(): CalendarReminder[] {
  return SIPS.map((sip) => {
    const c = CLIENTS.find((x) => x.id === sip.clientId)!
    const fund = PRODUCTS.find((p) => p.id === sip.productId)!
    const first = firstName(c.name)
    return {
      id: `sip-end-${sip.id}`,
      date: sip.endDate,
      kind: 'sip-end' as const,
      group: 'client-dates' as const,
      clientId: c.id,
      amount: sip.amount,
      title: `${first}’s SIP ends`,
      detail: `The SIP in ${fund.name} reaches its last instalment. Ask whether to renew it or step it up.`,
      link: { label: 'Client SIPs', to: '/orders/sips' },
    }
  })
}

/** First `weekday` (0 Sun … 6 Sat) on or after `day` of the month. */
function weekdayOnOrAfter(month: Date, day: number, weekday: number): Date {
  let d = setDate(month, day)
  while (getDay(d) !== weekday) d = addDays(d, 1)
  return d
}

const NFO_FUNDS = [
  'Kestrel Multi Asset Allocation Fund',
  'Banyan Business Cycle Fund',
  'Northbridge Manufacturing Fund',
  'Sahyadri Innovation Fund',
  'Tejas Dividend Yield Fund',
  'Altiva Quant Fund',
]
const PRIVATE_FUNDS = ['Banyan Credit Opportunities Fund II', 'Indus Peak Growth Fund III', 'Kestrel Real Estate Yield Fund', 'Northbridge Venture Fund IV']

function marketReminders(from: Date, to: Date): CalendarReminder[] {
  const out: CalendarReminder[] = []
  for (const month of eachMonthOfInterval({ start: from, end: to })) {
    const m = month.getMonth()
    const y = month.getFullYear()
    const key = format(month, 'yyyy-MM')
    const add = (r: Omit<CalendarReminder, 'group' | 'id'> & { id: string }) => out.push({ ...r, id: `${r.id}-${key}`, group: 'market' })

    if (m % 2 === 1) {
      add({
        id: 'rbi',
        date: ymd(weekdayOnOrAfter(month, 6, 3)),
        kind: 'rbi',
        title: 'RBI policy decision',
        detail: 'Rate decision at 10 am. Expect questions on FD rates and debt funds; the house view may change.',
        link: { label: 'House view', to: '/research/house-view' },
      })
    }
    if ([0, 2, 4, 5, 6, 8, 9, 11].includes(m)) {
      add({
        id: 'fed',
        date: ymd(addDays(weekdayOnOrAfter(month, 15, 3), 1)),
        kind: 'fed',
        title: 'US Fed rate decision',
        detail: 'Announced overnight, India time. Worth a note to clients in US strategies.',
        link: { label: 'US strategies', to: '/billions-products/us-strategies' },
      })
    }
    if ([2, 5, 8, 11].includes(m)) {
      const n = { 5: 'First', 8: 'Second', 11: 'Third', 2: 'Last' }[m as 2 | 5 | 8 | 11]
      add({
        id: 'tax',
        date: ymd(setDate(month, 15)),
        kind: 'tax',
        title: `Advance tax: ${n?.toLowerCase()} instalment due`,
        detail: 'Clients with capital gains this year may owe advance tax. A good time to talk about tax harvesting.',
        link: { label: 'Capital gains tax', to: '/tools/calculators/capital-gains' },
      })
    }
    if (m === 1) {
      add({ id: 'budget', date: `${y}-02-01`, kind: 'budget', title: 'Union Budget', detail: 'Tax slabs and capital gains rules can change. Recheck the tax calculators afterwards.', link: { label: 'Income tax calculator', to: '/tools/calculators/income-tax' } })
    }
    if (m === 6) {
      add({ id: 'itr', date: `${y}-07-31`, kind: 'tax', title: 'Income tax return due', detail: 'Last date for most individuals to file. Share capital gains statements early.', link: { label: 'Capital gains tax', to: '/tools/calculators/capital-gains' } })
    }

    add({
      id: 'hv',
      date: ymd(weekdayOnOrAfter(month, 1, 1)),
      kind: 'house-view',
      title: 'House view published',
      detail: 'Research’s monthly stance by asset class. Read it before this month’s reviews.',
      link: { label: 'House view', to: '/research/house-view' },
    })

    const nfoClose = setDate(month, 8 + ((m * 7) % 15))
    add({
      id: 'nfo',
      date: ymd(nfoClose <= endOfMonth(month) ? nfoClose : startOfMonth(month)),
      kind: 'nfo',
      title: `NFO closes: ${NFO_FUNDS[(m + y) % NFO_FUNDS.length]}`,
      detail: 'Last day to apply at the launch price. Only suggest it where it fits the client’s plan.',
      link: { label: 'Mutual fund research', to: '/research/products/mf' },
    })
    if (m % 2 === 0) {
      add({
        id: 'close',
        date: ymd(weekdayOnOrAfter(month, 20, 5)),
        kind: 'fund-close',
        title: `Final close: ${PRIVATE_FUNDS[(m / 2 + y) % PRIVATE_FUNDS.length]}`,
        detail: 'Commitments must be signed by today. For accredited investors and tickets of ₹1 Cr or more.',
        link: { label: 'Private funds research', to: '/research/products/private-funds' },
      })
    }
  }
  return out
}

/** Reminders dated in [from, to). */
export function generateReminders(from: Date, to: Date): CalendarReminder[] {
  const years = Array.from({ length: to.getFullYear() - from.getFullYear() + 1 }, (_, i) => from.getFullYear() + i)
  const lo = ymd(from)
  const hi = ymd(to)
  return [...clientReminders(years), ...sipEndReminders(), ...marketReminders(from, to)]
    .filter((r) => r.date >= lo && r.date < hi)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.group === b.group ? 0 : a.group === 'client-dates' ? -1 : 1))
}
