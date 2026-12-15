/**
 * Every asset type a client can track on Billions, as in the app's Track your
 * assets: the ones linked with an OTP (MF Central, Account Aggregator through
 * Finvu, EPFO) and the ones added by hand.
 */
import { Banknote, Building2, CandlestickChart, Coins, Globe, Landmark, type LucideIcon, Package, PiggyBank, Receipt, Shield, Umbrella, Wallet } from 'lucide-react'
import type { LinkedAccount, PortfolioHolding } from '@/types/portfolio'
import { typeOfAccount, typeOfHolding, type LinkedTypeId, type ManualTypeId, type TrackLink, type TrackState, type TrackTypeId } from './store'

export interface LinkedType {
  id: LinkedTypeId
  label: string
  /** What it covers */
  covers: string
  /** How it is fetched */
  via: string
  icon: LucideIcon
  /** Goes through the Account Aggregator, so it has a consent that runs out */
  aa: boolean
}

export const LINKED_TYPES: LinkedType[] = [
  { id: 'mf', label: 'Mutual funds', covers: 'Every fund house, bought through any app or distributor', via: 'MF Central, then Account Aggregator', icon: PiggyBank, aa: true },
  { id: 'stocks', label: 'Stocks & ETFs', covers: 'Demats at CDSL and NSDL, with gold bonds, REITs and bonds', via: 'Account Aggregator', icon: CandlestickChart, aa: true },
  { id: 'bank', label: 'Bank accounts & FDs', covers: 'Savings, current accounts and fixed deposits', via: 'Account Aggregator', icon: Landmark, aa: true },
  { id: 'nps', label: 'NPS', covers: 'Tier 1 and Tier 2, found on their mobile', via: 'Account Aggregator (Protean CRA)', icon: Umbrella, aa: true },
  { id: 'epf', label: 'EPF', covers: 'Provident fund with every employer, by UAN', via: 'EPFO', icon: Wallet, aa: false },
  { id: 'insurance', label: 'Insurance policies', covers: 'Life and health cover, from the insurance repository or a policy number', via: 'Account Aggregator or the insurer', icon: Shield, aa: true },
]

export interface ManualType {
  id: ManualTypeId
  label: string
  covers: string
  icon: LucideIcon
}

export const MANUAL_TYPES: ManualType[] = [
  { id: 'realestate', label: 'Real estate', covers: 'Homes, plots, offices', icon: Building2 },
  { id: 'gold', label: 'Physical gold', covers: 'Jewellery, coins and bars', icon: Coins },
  { id: 'ppf', label: 'PPF', covers: 'Public Provident Fund at a bank or post office', icon: Banknote },
  { id: 'bonds', label: 'Bonds & debentures', covers: 'Held outside a demat, such as physical certificates', icon: Receipt },
  { id: 'us', label: 'US stocks elsewhere', covers: 'Held on another platform or through an employer', icon: Globe },
  { id: 'other', label: 'Private holdings & other', covers: 'Unlisted shares, ESOPs, art and anything else', icon: Package },
]

export const TYPE_LABEL: Record<TrackTypeId, string> = Object.fromEntries([...LINKED_TYPES, ...MANUAL_TYPES].map((t) => [t.id, t.label])) as Record<TrackTypeId, string>
/** For use mid-sentence: "mutual funds", "bank accounts & FDs", but "NPS" and "US stocks elsewhere" stay */
export const lowerLabel = (id: TrackTypeId) => {
  const l = TYPE_LABEL[id]
  return /^[A-Z][a-z]/.test(l) ? l[0].toLowerCase() + l.slice(1) : l
}
export const linkedType = (id: LinkedTypeId) => LINKED_TYPES.find((t) => t.id === id)!
export const manualType = (id: ManualTypeId) => MANUAL_TYPES.find((t) => t.id === id)!

/** One linked account, whatever it came through */
export interface AccountRow {
  id: string
  institution: string
  detail: string
  lastSyncAt: string
  consentUntil?: string
  status: LinkedAccount['status']
  cover?: number
}

export interface TypeStatus {
  state: 'linked' | 'expired' | 'none'
  accounts: AccountRow[]
  institutions: string[]
  holdings: PortfolioHolding[]
  value: number
  lastSyncAt?: string
  /** Earliest consent end among active AA accounts */
  consentUntil?: string
  /** Client-entered values for a linked type (an EPF balance typed in the app) */
  clientAdded: PortfolioHolding[]
}

const linkRow = (l: TrackLink): AccountRow => ({
  id: l.id,
  institution: l.institution,
  detail: `${l.label} · ${l.account}`,
  lastSyncAt: l.lastSyncAt,
  consentUntil: l.consentUntil,
  status: l.consentUntil && l.consentUntil < new Date().toISOString().slice(0, 10) ? 'expired' : 'active',
  cover: l.cover,
})

/** Status of one linked asset type, from the merged holdings and accounts plus the RM's EPF and insurance links */
export function linkedStatus(id: LinkedTypeId, holdings: PortfolioHolding[], accounts: LinkedAccount[], state: TrackState): TypeStatus {
  const rows: AccountRow[] =
    id === 'epf' || id === 'insurance'
      ? state.links.filter((l) => l.typeId === id).map(linkRow)
      : accounts
          .filter((a) => typeOfAccount(a) === id)
          .map((a) => ({ id: a.id, institution: a.institution, detail: `${a.kind} · ${a.account}`, lastSyncAt: a.lastSyncAt, consentUntil: a.consentUntil, status: a.status }))
  const mine = holdings.filter((h) => typeOfHolding(h) === id)
  const fetched = mine.filter((h) => h.source !== 'manual')
  const clientAdded = mine.filter((h) => h.source === 'manual')
  const active = rows.filter((r) => r.status !== 'expired')
  const consents = active.map((r) => r.consentUntil).filter((d): d is string => !!d).sort()
  const syncs = rows.map((r) => r.lastSyncAt).sort()
  return {
    state: !rows.length ? 'none' : rows.some((r) => r.status === 'expired') ? 'expired' : 'linked',
    accounts: rows,
    institutions: [...new Set(rows.map((r) => r.institution))],
    holdings: fetched,
    value: fetched.reduce((s, h) => s + h.value, 0),
    lastSyncAt: syncs.at(-1),
    consentUntil: consents[0],
    clientAdded,
  }
}

export function manualHoldings(id: ManualTypeId, holdings: PortfolioHolding[]) {
  return holdings.filter((h) => h.source === 'manual' && typeOfHolding(h) === id)
}

export const maskMobile = (mobile: string) => `+91 ••••• ${mobile.slice(-4)}`
export const maskPan = (pan: string) => `${pan.slice(0, 5)}••••${pan.slice(-1)}`

export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/
export const MOBILE_RE = /^[6-9][0-9]{9}$/
