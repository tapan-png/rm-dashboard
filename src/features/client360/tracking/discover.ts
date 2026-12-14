/**
 * What a client's accounts return when the RM links them on a call. Made up
 * deterministically per client and asset type, so the same client always finds
 * the same accounts. Fund houses and employers are fictional; the demo is public.
 */
import { addYears, format, subMonths } from 'date-fns'
import { BUCKET_OF, HOLDINGS, LINKED_ACCOUNTS } from '@/mocks/portfolio'
import { seeded } from '@/mocks/products'
import type { Client } from '@/types/client'
import type { AssetClass, HoldingSource, PortfolioHolding } from '@/types/portfolio'
import { typeOfAccount, typeOfHolding, updateTracking, type LinkedTypeId, type ManualTypeId, type TrackLink } from './store'

export interface FoundAccount {
  key: string
  typeId: LinkedTypeId
  institution: string
  account: string
  label: string
  via: TrackLink['via']
  holdings: PortfolioHolding[]
  /** Insurance: sum assured, ₹ */
  cover?: number
  /** Came with the app data and was only stopped: tracking again brings it back */
  restore?: boolean
}

export interface DiscoverInput {
  pran?: string
  uan?: string
  policy?: { insurer: string; number: string }
}

const ymd = (d: Date) => format(d, 'yyyy-MM-dd')
const round = (n: number, step = 1000) => Math.max(step, Math.round(n / step) * step)
const last4 = (rnd: () => number) => String(1000 + Math.floor(rnd() * 8999))

const FUNDS_CAMS = ['Aster Flexi Cap Fund', 'Meru Large & Midcap Fund', 'Coromandel Value Fund', 'Sahyadri Bluechip Fund', 'Vindhya Short Duration Fund']
const FUNDS_KFIN = ['Konkan Small Cap Fund', 'Narmada ELSS Tax Saver Fund', 'Aravalli Balanced Advantage Fund', 'Meru Liquid Fund']
const DEMATS: [string, string][] = [
  ['Zerodha', 'CDSL'],
  ['Groww', 'CDSL'],
  ['ICICI Direct', 'NSDL'],
  ['HDFC Securities', 'CDSL'],
]
const STOCKS = ['HDFC Bank', 'Infosys', 'Larsen & Toubro', 'ITC', 'Titan', 'Asian Paints', 'Bharti Airtel', 'Sun Pharma', 'Nifty 50 ETF', 'Tata Motors']
const BANKS = ['HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra Bank', 'State Bank of India']
const EMPLOYERS = ['Kestrel Logistics Pvt Ltd', 'Bluewater Software Services Pvt Ltd', 'Saffron Retail Ltd']
const INSURERS: [string, string, number][] = [
  ['HDFC Life', 'Term life', 20000000],
  ['ICICI Lombard', 'Family health floater', 1500000],
  ['LIC', 'Endowment', 1000000],
]

/** Rough size of what the client holds elsewhere, ₹ */
function scaleOf(c: Client) {
  const r = seeded('trk-scale-' + c.id)()
  return c.aum > 0 ? c.aum * (0.8 + r * 1.2) : 4000000 * (1 + r * 1.5)
}

function makeHolding(c: Client, typeId: LinkedTypeId | ManualTypeId, n: number, source: HoldingSource, assetClass: AssetClass, name: string, institution: string, value: number, rnd: () => number, extra: Partial<PortfolioHolding> = {}): PortfolioHolding {
  const years = 1 + rnd() * 5
  const xirr = assetClass === 'cash' ? undefined : assetClass === 'fd' ? extra.ratePct : assetClass === 'epf' ? 8.25 : +(6 + rnd() * 12).toFixed(1)
  return {
    id: `trk-${c.id}-${typeId}-${n}`,
    clientId: c.id,
    source,
    assetClass,
    bucket: assetClass === 'mf' && /liquid|duration|bond/i.test(name) ? 'debt' : BUCKET_OF[assetClass],
    name,
    institution,
    invested: xirr ? round(value / Math.pow(1 + xirr / 100, years), 100) : value,
    value,
    since: ymd(subMonths(new Date(), Math.round(years * 12))),
    xirr,
    ...extra,
  }
}

/** What came with the app data for this type, if the client stopped tracking it */
function fromBase(c: Client, typeId: LinkedTypeId): FoundAccount[] {
  const accounts = LINKED_ACCOUNTS.filter((a) => a.clientId === c.id && typeOfAccount(a) === typeId)
  if (!accounts.length) return []
  const holdings = HOLDINGS.filter((h) => h.clientId === c.id && typeOfHolding(h) === typeId && h.source !== 'manual')
  return accounts.map((a, i) => ({
    key: a.id,
    typeId,
    institution: a.institution,
    account: a.account,
    label: a.kind,
    via: a.source === 'mfc' ? 'mfc' : 'aa',
    // Holdings aren't tied to an account in the app data, so the first account carries them
    holdings: i === 0 ? holdings : [],
    restore: true,
  }))
}

/** Accounts found for one asset type. Empty means nothing was found. */
export function discover(c: Client, typeId: LinkedTypeId, input: DiscoverInput = {}): FoundAccount[] {
  const base = fromBase(c, typeId)
  if (base.length) return base
  const rnd = seeded(`trk-${c.id}-${typeId}`)
  const W = scaleOf(c)
  let n = 0
  const h = (source: HoldingSource, cls: AssetClass, name: string, inst: string, value: number, extra: Partial<PortfolioHolding> = {}) => makeHolding(c, typeId, n++, source, cls, name, inst, value, rnd, extra)

  switch (typeId) {
    case 'mf': {
      const cams = [...FUNDS_CAMS].sort(() => rnd() - 0.5).slice(0, 2 + Math.floor(rnd() * 2))
      const kfin = [...FUNDS_KFIN].sort(() => rnd() - 0.5).slice(0, 1 + Math.floor(rnd() * 2))
      const fund = (name: string) => h('mfc', 'mf', name, name.split(' ')[0] + ' Mutual Fund', round(W * (0.04 + rnd() * 0.06)), { plan: rnd() < 0.5 ? 'direct' : 'regular', account: `Folio ${3000000 + Math.floor(rnd() * 6999999)}` })
      return [
        { key: 'cams', typeId, institution: 'CAMS', account: `${cams.length} folios on PAN`, label: 'Mutual fund folios', via: 'mfc', holdings: cams.map(fund) },
        { key: 'kfin', typeId, institution: 'KFintech', account: `${kfin.length} folios on PAN`, label: 'Mutual fund folios', via: 'mfc', holdings: kfin.map(fund) },
      ]
    }
    case 'stocks': {
      const demats = [...DEMATS].sort(() => rnd() - 0.5).slice(0, 1 + Math.floor(rnd() * 2))
      const names = [...STOCKS].sort(() => rnd() - 0.5)
      return demats.map(([broker, dep], i) => {
        const count = 3 + Math.floor(rnd() * 3)
        const holdings = names.splice(0, count).map((s) => h('aa', 'equity', s, broker, round(W * (0.03 + rnd() * 0.05)), { account: `${dep} · ${broker}` }))
        if (i === 0 && rnd() < 0.6) holdings.push(h('aa', 'gold', 'Sovereign Gold Bond 2.5% (demat)', broker, round(W * 0.025), { account: `${dep} · ${broker}` }))
        return { key: broker, typeId, institution: `${dep} · ${broker}`, account: `BO ID ••${last4(rnd)}`, label: 'Demat account', via: 'aa' as const, holdings }
      })
    }
    case 'bank': {
      const banks = [...BANKS].sort(() => rnd() - 0.5).slice(0, 2 + Math.floor(rnd() * 2))
      return banks.map((b, i) => {
        const holdings = [h('aa', 'cash', `${b} savings account`, b, round(W * (0.01 + rnd() * 0.04)), { ratePct: 3, account: `••${last4(rnd)}` })]
        if (i < 2 && rnd() < 0.7) {
          const rate = +(6.6 + rnd() * 1).toFixed(2)
          holdings.push(h('aa', 'fd', `${b} fixed deposit`, b, round(W * (0.03 + rnd() * 0.05), 10000), { ratePct: rate, maturity: ymd(addYears(new Date(), 1 + Math.floor(rnd() * 2))) }))
        }
        return { key: b, typeId, institution: b, account: holdings[0].account ?? '', label: holdings.length > 1 ? 'Savings account and FD' : 'Savings account', via: 'aa' as const, holdings }
      })
    }
    case 'nps': {
      // Through the AA, NPS turns up only if the PRAN is on this mobile; with a PRAN entered it's always found
      if (!input.pran && rnd() < 0.35) return []
      const pran = input.pran ? `PRAN ••${input.pran.slice(-4)}` : `PRAN ••${last4(rnd)}`
      const total = round(W * (0.03 + rnd() * 0.04))
      return [
        {
          key: 'nps',
          typeId,
          institution: 'Protean CRA',
          account: pran,
          label: 'NPS Tier 1',
          via: input.pran ? 'cra' : 'aa',
          holdings: [h('aa', 'nps', 'NPS Tier 1 · Scheme E (equity)', 'Protean CRA', round(total * 0.75)), h('aa', 'nps', 'NPS Tier 1 · Scheme C (corporate bonds)', 'Protean CRA', round(total * 0.25))],
        },
      ]
    }
    case 'epf': {
      const count = 1 + Math.floor(rnd() * 2)
      return EMPLOYERS.slice(0, count).map((emp, i) => ({
        key: emp,
        typeId,
        institution: 'EPFO',
        account: `UAN ••${(input.uan ?? '').slice(-4) || last4(rnd)} · ${emp}`,
        label: i === 0 ? 'Current employer' : 'Previous employer',
        via: 'epfo' as const,
        holdings: [h('aa', 'epf', `EPF · ${emp}`, 'EPFO', round(W * (i === 0 ? 0.04 : 0.02) * (0.6 + rnd())))],
      }))
    }
    case 'insurance': {
      if (input.policy) {
        const [, kind, cover] = INSURERS.find(([n]) => n === input.policy!.insurer) ?? INSURERS[0]
        return [{ key: 'policy', typeId, institution: input.policy.insurer, account: `Policy ••${input.policy.number.slice(-4)}`, label: kind, via: 'insurer', holdings: [], cover }]
      }
      if (rnd() < 0.3) return []
      return INSURERS.slice(0, 1 + Math.floor(rnd() * 3)).map(([ins, kind, cover]) => ({ key: ins, typeId, institution: ins, account: `Policy ••${last4(rnd)}`, label: kind, via: 'aa' as const, holdings: [], cover }))
    }
  }
}

const today = () => ymd(new Date())
const inAYear = () => ymd(addYears(new Date(), 1))

/** Saves what was found: new links and holdings, or brings back what was stopped */
export function saveFound(clientId: string, typeId: LinkedTypeId, found: FoundAccount[]) {
  updateTracking(clientId, (s) => {
    const stopped = s.stopped.filter((t) => t !== typeId)
    const fresh = found.filter((f) => !f.restore)
    const links: TrackLink[] = fresh.map((f) => ({
      id: `trk-la-${clientId}-${typeId}-${f.key}`,
      typeId,
      institution: f.institution,
      account: f.account,
      label: f.label,
      via: f.via,
      linkedAt: today(),
      lastSyncAt: today(),
      consentUntil: f.via === 'aa' ? inAYear() : undefined,
      cover: f.cover,
    }))
    const ids = new Set(links.map((l) => l.id))
    const holdingIds = new Set(fresh.flatMap((f) => f.holdings.map((x) => x.id)))
    return {
      ...s,
      stopped,
      links: [...s.links.filter((l) => !ids.has(l.id)), ...links],
      holdings: [...s.holdings.filter((x) => !holdingIds.has(x.id)), ...fresh.flatMap((f) => f.holdings)],
    }
  })
}

/** Renews every Account Aggregator consent for this type for a year */
export function renewConsent(clientId: string, typeId: LinkedTypeId, accountIds: string[]) {
  updateTracking(clientId, (s) => {
    const renewed = { ...s.renewed }
    accountIds.filter((id) => !id.startsWith('trk-')).forEach((id) => (renewed[id] = { consentUntil: inAYear(), lastSyncAt: today() }))
    return { ...s, renewed, links: s.links.map((l) => (l.typeId === typeId && l.via === 'aa' ? { ...l, consentUntil: inAYear(), lastSyncAt: today() } : l)) }
  })
}

/** Fetches the latest from every account of this type */
export function refreshType(clientId: string, typeId: LinkedTypeId, accountIds: string[]) {
  updateTracking(clientId, (s) => {
    const synced = { ...s.synced }
    accountIds.filter((id) => !id.startsWith('trk-')).forEach((id) => (synced[id] = today()))
    return { ...s, synced, links: s.links.map((l) => (l.typeId === typeId ? { ...l, lastSyncAt: today() } : l)) }
  })
}

/** Stops tracking a type: its accounts and holdings leave the client's net worth */
export function stopTracking(clientId: string, typeId: LinkedTypeId | ManualTypeId) {
  updateTracking(clientId, (s) => ({
    ...s,
    stopped: s.stopped.includes(typeId) ? s.stopped : [...s.stopped, typeId],
    links: s.links.filter((l) => l.typeId !== typeId),
    holdings: s.holdings.filter((x) => typeOfHolding(x) !== typeId),
  }))
}

export interface ManualInput {
  name: string
  value: number
  invested?: number
  detail?: string
  since?: string
  maturity?: string
  ratePct?: number
}

const MANUAL_CLASS: Record<ManualTypeId, AssetClass> = { realestate: 'real-estate', gold: 'gold', ppf: 'epf', bonds: 'bonds', us: 'global', other: 'preipo' }

/** Adds an asset by hand, as the client would in the app */
export function addManual(c: Client, typeId: ManualTypeId, input: ManualInput) {
  const cls = MANUAL_CLASS[typeId]
  const holding: PortfolioHolding = {
    id: `trk-${c.id}-${typeId}-m${Date.now()}`,
    clientId: c.id,
    source: 'manual',
    assetClass: cls,
    bucket: BUCKET_OF[cls],
    name: typeId === 'ppf' && !/PPF/i.test(input.name) ? `PPF · ${input.name}` : input.name,
    institution: 'Added by RM with the client',
    invested: input.invested ?? input.value,
    value: input.value,
    since: input.since ?? today(),
    maturity: input.maturity,
    ratePct: input.ratePct,
    account: input.detail,
  }
  updateTracking(c.id, (s) => ({ ...s, stopped: s.stopped.filter((t) => t !== typeId), holdings: [...s.holdings, holding] }))
}

/** Removes one asset the RM added by hand */
export function removeManual(clientId: string, holdingId: string) {
  updateTracking(clientId, (s) => ({ ...s, holdings: s.holdings.filter((h) => h.id !== holdingId) }))
}
