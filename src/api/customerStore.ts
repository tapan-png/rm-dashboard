/**
 * The customer list with the RM's changes applied (leads added, lead stages,
 * contact). Kept light so any page can look a customer up without loading
 * portfolios; the rest of the customers API is in customers.ts.
 */
import { CLIENTS } from '@/mocks/clients'
import { CURRENT_USER } from '@/mocks/currentUser'
import { ORG_CUSTOMERS } from '@/mocks/team'
import type { Client, LeadInfo } from '@/types/client'

export const KEYS = {
  leads: 'rm-dashboard:leads',
  changes: 'rm-dashboard:customer-changes',
  notes: 'rm-dashboard:notes',
  nudges: 'rm-dashboard:nudges',
  proposals: 'rm-dashboard:proposals',
  assignments: 'rm-dashboard:assignments',
  goals: 'rm-dashboard:goals',
  plans: 'rm-dashboard:plans',
  preferences: 'rm-dashboard:preferences',
  modelPortfolios: 'rm-dashboard:model-portfolios',
  callsBooked: 'rm-dashboard:calls-booked',
  profiles: 'rm-dashboard:profiles',
  risk: 'rm-dashboard:risk-profiles',
  reports: 'rm-dashboard:reports',
  meetingNotes: 'rm-dashboard:meeting-notes',
  applications: 'rm-dashboard:applications',
  applicationChanges: 'rm-dashboard:application-changes',
  applicationSeq: 'rm-dashboard:application-seq',
}

export function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
export function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage unavailable: changes last until refresh
  }
  listeners.forEach((l) => l())
}

/* Components that show customers re-render when something changes */
const listeners = new Set<() => void>()
export function subscribeCustomers(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/* ---------- Customers ---------- */

export type Change = Partial<Omit<Client, 'lead'>> & { lead?: Partial<LeadInfo> }

/** Every customer on Billions, whoever looks after them, with changes applied. Synchronous, for lookups. */
export function allCustomers(): Client[] {
  const changes = read<Record<string, Change>>(KEYS.changes, {})
  return [...CLIENTS, ...ORG_CUSTOMERS, ...read<Client[]>(KEYS.leads, [])].map((c) => {
    const ch = changes[c.id]
    if (!ch) return c
    return { ...c, ...ch, lead: c.lead || ch.lead ? ({ ...c.lead, ...ch.lead } as LeadInfo) : undefined }
  })
}

export const customerById = (id: string) => allCustomers().find((c) => c.id === id)

/** The signed-in RM's own customers */
export const ME = CURRENT_USER.id
export const myCustomers = () => allCustomers().filter((c) => c.rmId === ME)


export function change(id: string, ch: Change) {
  const all = read<Record<string, Change>>(KEYS.changes, {})
  const prev = all[id] ?? {}
  all[id] = { ...prev, ...ch, lead: ch.lead || prev.lead ? { ...prev.lead, ...ch.lead } : undefined }
  write(KEYS.changes, all)
}
