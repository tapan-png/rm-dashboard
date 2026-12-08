/**
 * Clients' running SIPs. Dates are placed around the day the app loads, so the
 * demo always has debits done, due and failed this month.
 */
import { addDays, addMonths, addYears, format, parseISO, setDate, startOfDay, startOfMonth } from 'date-fns'
import { CLIENTS } from '@/mocks/clients'
import { POSITIONS } from '@/mocks/positions'
import { PRODUCTS, seeded } from '@/mocks/products'
import type { Sip } from '@/types/order'

const TODAY = startOfDay(new Date())
const ymd = (d: Date) => format(d, 'yyyy-MM-dd')
const DAYS = [1, 3, 5, 7, 10, 12, 15, 18, 20, 25, 28]
const BANKS = ['HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra Bank', 'State Bank of India', 'IDFC First Bank']
const roundTo = (n: number, step: number) => Math.max(step, Math.round(n / step) * step)

export const SIPS: Sip[] = CLIENTS.filter((c) => c.stage === 'client').flatMap((c) => {
  const rnd = seeded('sip-' + c.id)
  if (rnd() < 0.2) return []
  const held = POSITIONS.filter((p) => p.clientId === c.id && p.productId !== 'mf-banyan-smallcap')
  const count = Math.min(held.length, 1 + Math.floor(rnd() * 3))
  const bank = BANKS[Math.floor(rnd() * BANKS.length)]
  const last4 = String(1000 + Math.floor(rnd() * 9000))
  return held.slice(0, count).map((pos, i) => {
    const product = PRODUCTS.find((p) => p.id === pos.productId)!
    const amount = Math.min(200000, roundTo(c.aum * (0.0008 + rnd() * 0.0025), 1000))
    const start = startOfMonth(addMonths(TODAY, -(3 + Math.floor(rnd() * 54))))
    const r = rnd()
    // A few end within the next three months; the rest run 5 to 15 years
    const end = r < 0.12 ? addDays(TODAY, 10 + Math.floor(rnd() * 80)) : addYears(start, 5 + Math.floor(rnd() * 11))
    const paused = rnd() < 0.06
    const fails = rnd()
    const mandateExpiring = rnd() < 0.12
    return {
      id: `sip-${c.id}-${i}`,
      clientId: c.id,
      productId: product.id,
      amount: Math.max(amount, product.minSip ?? 500),
      day: DAYS[Math.floor(rnd() * DAYS.length)],
      startDate: ymd(start),
      endDate: ymd(end),
      status: paused ? 'paused' : 'active',
      pausedUntil: paused ? ymd(setDate(addMonths(TODAY, 2), 1)) : undefined,
      stepUpPct: rnd() < 0.3 ? [5, 10, 10, 15][Math.floor(rnd() * 4)] : 0,
      mandate: {
        bank,
        last4,
        status: mandateExpiring ? 'expiring' : 'active',
        expires: ymd(mandateExpiring ? addDays(TODAY, 12 + Math.floor(rnd() * 45)) : addYears(start, 30)),
        limit: roundTo(amount * (1.5 + rnd() * 2), 10000),
      },
      failedInRow: paused ? 0 : fails < 0.05 ? 2 : fails < 0.15 ? 1 : 0,
    } satisfies Sip
  })
})

export const sipEnded = (s: Sip) => parseISO(s.endDate) < TODAY
