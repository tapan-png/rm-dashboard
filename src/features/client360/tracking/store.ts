/**
 * What the RM has tracked for a client from Client 360 › Portfolio, on a call
 * with them: accounts linked through Account Aggregator, MF Central, EPFO and
 * the NPS CRA, assets added by hand, consents renewed and asset types the
 * client stopped tracking.
 *
 * Kept in localStorage, one key per client (rm-dashboard:tracking-<clientId>),
 * and merged into the client's holdings and linked accounts by
 * src/api/customers.ts, so every screen that reads holdings sees it.
 *
 * Imports types only: src/mocks/portfolio.ts reads it too.
 */
import type { LinkedAccount, PortfolioHolding } from '@/types/portfolio'

/** Asset types linked with an OTP */
export type LinkedTypeId = 'mf' | 'stocks' | 'bank' | 'nps' | 'epf' | 'insurance'
/** Asset types added by hand */
export type ManualTypeId = 'ppf' | 'bonds' | 'us' | 'gold' | 'realestate' | 'other'
export type TrackTypeId = LinkedTypeId | ManualTypeId

/** An account linked from here. EPF and insurance have no LinkedAccount kind, so they live only here. */
export interface TrackLink {
  id: string
  typeId: LinkedTypeId
  institution: string
  /** Masked account, folio, PRAN, UAN or policy number */
  account: string
  /** "Savings account", "Demat account", "Term life" and so on */
  label: string
  via: 'aa' | 'mfc' | 'epfo' | 'cra' | 'insurer'
  linkedAt: string
  lastSyncAt: string
  /** Account Aggregator consents only */
  consentUntil?: string
  /** Insurance: sum assured, ₹ */
  cover?: number
}

export interface TrackState {
  links: TrackLink[]
  holdings: PortfolioHolding[]
  /** Types the client stopped tracking; hides what came with the app data too */
  stopped: TrackTypeId[]
  /** Consents renewed here for accounts that came with the app data */
  renewed: Record<string, { consentUntil: string; lastSyncAt: string }>
  /** Accounts refreshed here, last sync date */
  synced: Record<string, string>
}

const EMPTY: TrackState = { links: [], holdings: [], stopped: [], renewed: {}, synced: {} }
const keyOf = (clientId: string) => `rm-dashboard:tracking-${clientId}`

const listeners = new Set<() => void>()
let version = 0

export function trackingOf(clientId: string): TrackState {
  try {
    const raw = localStorage.getItem(keyOf(clientId))
    return raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<TrackState>) } : EMPTY
  } catch {
    return EMPTY
  }
}

export function updateTracking(clientId: string, fn: (s: TrackState) => TrackState) {
  const next = fn(trackingOf(clientId))
  try {
    localStorage.setItem(keyOf(clientId), JSON.stringify(next))
  } catch {
    // Storage unavailable: changes last until refresh
  }
  version++
  listeners.forEach((l) => l())
}

export function subscribeTracking(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
export const trackingVersion = () => version

/* ---------- Which asset type a holding or account belongs to ---------- */

export function typeOfHolding(h: PortfolioHolding): TrackTypeId | null {
  if (h.source === 'billions') return null
  if (h.source === 'mfc') return 'mf'
  if (h.source === 'aa') {
    if (h.assetClass === 'cash' || h.assetClass === 'fd') return 'bank'
    if (h.assetClass === 'nps') return 'nps'
    if (h.assetClass === 'epf') return 'epf'
    return 'stocks'
  }
  // Added by hand
  switch (h.assetClass) {
    case 'real-estate':
      return 'realestate'
    case 'gold':
      return 'gold'
    case 'epf':
      return /PPF/i.test(h.name) ? 'ppf' : 'epf'
    case 'bonds':
      return 'bonds'
    case 'global':
      return 'us'
    default:
      return 'other'
  }
}

const KIND_TYPE: Record<LinkedAccount['kind'], LinkedTypeId> = {
  'Mutual fund folios': 'mf',
  'Demat account': 'stocks',
  'Bank account': 'bank',
  NPS: 'nps',
}
export const typeOfAccount = (a: LinkedAccount): LinkedTypeId => KIND_TYPE[a.kind]

const TYPE_KIND: Partial<Record<LinkedTypeId, LinkedAccount['kind']>> = {
  mf: 'Mutual fund folios',
  stocks: 'Demat account',
  bank: 'Bank account',
  nps: 'NPS',
}

/* ---------- Merging into the app data (used by src/api/customers.ts) ---------- */

/** The client's holdings with what was tracked, stopped or replaced here applied */
export function mergeHoldings(clientId: string, base: PortfolioHolding[]): PortfolioHolding[] {
  const s = trackingOf(clientId)
  if (!s.holdings.length && !s.stopped.length && !s.links.length) return base
  const stopped = new Set<TrackTypeId>(s.stopped)
  // EPF linked through EPFO replaces the balance the client typed in
  const epfLinked = s.links.some((l) => l.typeId === 'epf')
  const kept = base.filter((h) => {
    const t = typeOfHolding(h)
    if (t && stopped.has(t)) return false
    if (epfLinked && h.source === 'manual' && t === 'epf') return false
    return true
  })
  return [...kept, ...s.holdings]
}

/** The client's linked accounts with renewals, refreshes, stops and new links applied */
export function mergeAccounts(clientId: string, base: LinkedAccount[]): LinkedAccount[] {
  const s = trackingOf(clientId)
  const stopped = new Set<TrackTypeId>(s.stopped)
  const kept = base
    .filter((a) => !stopped.has(typeOfAccount(a)))
    .map((a) => {
      const r = s.renewed[a.id]
      const synced = s.synced[a.id]
      if (r) return { ...a, consentUntil: r.consentUntil, lastSyncAt: synced && synced > r.lastSyncAt ? synced : r.lastSyncAt, status: 'active' as const }
      if (synced && a.status !== 'expired') return { ...a, lastSyncAt: synced, status: 'active' as const }
      return a
    })
  const added: LinkedAccount[] = s.links.flatMap((l) => {
    const kind = TYPE_KIND[l.typeId]
    if (!kind) return []
    return [
      {
        id: l.id,
        clientId,
        source: l.via === 'mfc' ? ('mfc' as const) : ('aa' as const),
        institution: l.institution,
        kind,
        account: l.account,
        linkedAt: l.linkedAt,
        lastSyncAt: l.lastSyncAt,
        consentUntil: l.consentUntil,
        status: l.consentUntil && l.consentUntil < new Date().toISOString().slice(0, 10) ? ('expired' as const) : ('active' as const),
      },
    ]
  })
  return [...kept, ...added]
}

/**
 * How much the client tracks once the RM's links are counted: used by
 * trackingLevel() in src/mocks/portfolio.ts. Null when nothing was linked here.
 */
export function trackedLevel(clientId: string, baseHasMf: boolean): 'all' | 'partial' | null {
  const s = trackingOf(clientId)
  if (!s.links.length && !s.holdings.length) return null
  const mf = baseHasMf || s.links.some((l) => l.typeId === 'mf')
  const aa = s.links.some((l) => l.via === 'aa')
  return mf && aa ? 'all' : 'partial'
}
