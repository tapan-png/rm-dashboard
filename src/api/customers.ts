/**
 * Fake customers API: clients, app users and leads, their portfolios, app
 * activity, goals, notes and tailored-portfolio proposals. Leads the RM adds,
 * lead changes, notes, nudges and proposals are kept in localStorage.
 */
import { addDays, format } from 'date-fns'
import { allCustomers, change, customerById, KEYS, ME, myCustomers, read, write } from '@/api/customerStore'
import { FAMILY_OFFICES, HOUSEHOLDS } from '@/mocks/clients'
import { ACTIVITY, GOALS, MOCK_PROPOSALS, MODELS } from '@/mocks/engagement'
import { aumHistory, HOLDINGS, LINKED_ACCOUNTS } from '@/mocks/portfolio'
import type { Client, LeadInfo, LeadSource } from '@/types/client'

export { allCustomers, customerById, myCustomers, subscribeCustomers } from '@/api/customerStore'
import type { AppActivity, Goal, ModelPortfolio, Proposal, ProposalLine } from '@/types/engagement'
import { PROPOSAL_DAYS } from '@/types/engagement'
import type { AumPoint, LinkedAccount, PortfolioHolding } from '@/types/portfolio'

const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))
const today = () => format(new Date(), 'yyyy-MM-dd')


/** The signed-in RM's customers */
export async function getCustomers(): Promise<Client[]> {
  await delay()
  return myCustomers()
}

/** Everyone on Billions, for admins */
export async function getAllCustomers(): Promise<Client[]> {
  await delay()
  return allCustomers()
}

/* ---------- Assigning customers to RMs (admin) ---------- */

export interface Assignment {
  customerId: string
  from?: string
  to: string
  at: string
  by: string
  note?: string
}

export const assignmentsOf = (customerId: string) => read<Assignment[]>(KEYS.assignments, []).filter((a) => a.customerId === customerId)

/** Moves customers to an RM, with a handover note the new RM sees. */
export async function assignRm(customerIds: string[], rmId: string, by: string, note?: string): Promise<void> {
  await delay()
  const log = read<Assignment[]>(KEYS.assignments, [])
  for (const id of customerIds) {
    const c = customerById(id)
    if (!c || c.rmId === rmId) continue
    log.push({ customerId: id, from: c.rmId, to: rmId, at: new Date().toISOString(), by, note: note?.trim() || undefined })
    change(id, { rmId, assignedAt: today(), assignedBy: 'admin', lastContact: '' })
  }
  write(KEYS.assignments, log)
}

export async function getCustomer(id: string): Promise<Client | undefined> {
  await delay()
  return customerById(id)
}

export const householdOf = (c: Client) => HOUSEHOLDS.find((h) => h.id === c.householdId)
export const HOUSEHOLD_LIST = HOUSEHOLDS
export const FAMILY_OFFICE_LIST = FAMILY_OFFICES
export const familyOfficeOf = (c: Client) => FAMILY_OFFICES.find((f) => f.members.includes(c.id))

/* ---------- Leads ---------- */

export interface NewLead {
  name: string
  mobile: string
  email: string
  city: string
  approxNetWorth: number
  referredBy?: string
  source: LeadSource
  notes?: string
}

/** Someone already on Billions with this mobile or email */
export function findDuplicate(mobile: string, email: string): Client | undefined {
  const e = email.trim().toLowerCase()
  return allCustomers().find((c) => (mobile.length === 10 && c.mobile === mobile) || (e && c.email.toLowerCase() === e))
}

/** Adds a lead and texts them a link to verify their mobile and join the app. */
export async function createLead(input: NewLead): Promise<Client> {
  await delay()
  if (findDuplicate(input.mobile, input.email)) throw new Error('This customer is already on Billions.')
  const now = today()
  const nw = input.approxNetWorth
  const lead: Client = {
    id: `l-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim(),
    mobile: input.mobile,
    email: input.email.trim(),
    city: input.city.trim() || 'Not given',
    segment: nw >= 25e7 ? 'UHNI' : nw >= 2e7 ? 'HNI' : 'Emerging',
    riskProfile: 'moderate',
    aum: 0,
    kyc: 'pending',
    accredited: false,
    stage: 'lead',
    assignedAt: now,
    assignedBy: 'self',
    rmId: ME,
    referredBy: input.referredBy,
    approxNetWorth: nw,
    lead: { stage: 'new', source: input.source, createdAt: now, stageSince: now, inviteSentAt: new Date().toISOString(), nextAction: 'First call', nextActionDate: format(addDays(new Date(), 1), 'yyyy-MM-dd'), notes: input.notes?.trim() || undefined },
  }
  write(KEYS.leads, [...read<Client[]>(KEYS.leads, []), lead])
  return lead
}


export async function updateLead(id: string, lead: Partial<LeadInfo>): Promise<void> {
  await delay()
  const stageChanged = lead.stage && lead.stage !== customerById(id)?.lead?.stage
  change(id, { lead: { ...lead, ...(stageChanged ? { stageSince: today() } : {}) } })
}

export async function resendInvite(id: string): Promise<void> {
  await delay()
  change(id, { lead: { inviteSentAt: new Date().toISOString() } })
}

/**
 * Demo only: what happens when the lead verifies their mobile in the app.
 * They become an app customer, assigned to the RM who added them.
 */
export async function simulateVerified(id: string): Promise<void> {
  await delay()
  change(id, { stage: 'app', joinedAt: today(), assignedAt: today(), kyc: 'pending' })
}

export async function markContacted(id: string): Promise<void> {
  await delay()
  change(id, { lastContact: today() })
}

/* ---------- Portfolio ---------- */

export interface Portfolio {
  holdings: PortfolioHolding[]
  accounts: LinkedAccount[]
  history: AumPoint[]
}

export const holdingsOf = (clientId: string) => HOLDINGS.filter((h) => h.clientId === clientId)
export const accountsOf = (clientId: string) => LINKED_ACCOUNTS.filter((a) => a.clientId === clientId)

export async function getPortfolio(c: Client): Promise<Portfolio> {
  await delay()
  return { holdings: holdingsOf(c.id), accounts: accountsOf(c.id), history: aumHistory(c) }
}

/* ---------- Activity, goals, notes ---------- */

export const activityOf = (clientId: string): AppActivity[] => ACTIVITY.filter((a) => a.clientId === clientId)
export const goalsOf = (clientId: string): Goal[] => GOALS.filter((g) => g.clientId === clientId)
export const ALL_ACTIVITY = ACTIVITY

export interface Note {
  id: string
  clientId: string
  at: string
  text: string
  by: string
}

export const notesOf = (clientId: string) => read<Note[]>(KEYS.notes, []).filter((n) => n.clientId === clientId)

export async function addNote(clientId: string, text: string, by: string): Promise<Note> {
  await delay()
  const note: Note = { id: crypto.randomUUID(), clientId, at: new Date().toISOString(), text: text.trim(), by }
  write(KEYS.notes, [...read<Note[]>(KEYS.notes, []), note])
  return note
}

/** Nudges sent to the customer's app: link accounts, renew AA consent, finish KYC, review risk profile */
export type NudgeKind = 'track-assets' | 'renew-consent' | 'finish-kyc' | 'risk-profile'

export const NUDGE_TEXT: Record<NudgeKind, string> = {
  'track-assets': 'Track all your assets in one place',
  'renew-consent': 'Renew Account Aggregator consent',
  'finish-kyc': 'Finish your KYC',
  'risk-profile': 'Update your risk profile',
}

export const nudgesOf = (clientId: string) => read<{ clientId: string; kind: NudgeKind; at: string }[]>(KEYS.nudges, []).filter((n) => n.clientId === clientId)

export async function sendNudge(clientId: string, kind: NudgeKind): Promise<void> {
  await delay()
  write(KEYS.nudges, [...read<{ clientId: string; kind: NudgeKind; at: string }[]>(KEYS.nudges, []), { clientId, kind, at: new Date().toISOString() }])
}

/* ---------- Model portfolios and proposals ---------- */

export const MODEL_LIST: ModelPortfolio[] = MODELS
export const modelById = (id: string) => MODELS.find((m) => m.id === id)

function allProposals(): Proposal[] {
  const now = new Date().toISOString()
  const patches = read<Record<string, Partial<Proposal>>>(KEYS.proposals + '-changes', {})
  return [...MOCK_PROPOSALS, ...read<Proposal[]>(KEYS.proposals, [])]
    .map((p) => ({ ...p, ...patches[p.id] }))
    .map((p) => (['sent', 'viewed'].includes(p.status) && p.expiresAt && p.expiresAt < now ? { ...p, status: 'expired' as const } : p))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export const proposalsOf = (clientId: string) => allProposals().filter((p) => p.clientId === clientId)

export async function getProposals(): Promise<Proposal[]> {
  await delay()
  return allProposals()
}

export interface NewProposal {
  clientId: string
  modelId: string
  goalId?: string
  lines: ProposalLine[]
  lumpsum: number
  sip: number
  note: string
  differences: string[]
}

let propSeq = Number(read<number>('rm-dashboard:proposal-seq', 1100))

/** Sends a tailored portfolio to the client's app, where they review and accept it with an OTP. */
export async function sendProposal(input: NewProposal): Promise<Proposal> {
  await delay()
  propSeq += 1
  write('rm-dashboard:proposal-seq', propSeq)
  const now = new Date()
  const p: Proposal = {
    ...input,
    id: crypto.randomUUID(),
    ref: `TP-26-${propSeq}`,
    status: 'sent',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    sentAt: now.toISOString(),
    expiresAt: addDays(now, PROPOSAL_DAYS).toISOString(),
  }
  // A new proposal replaces any still waiting in the client's app
  const changes = read<Record<string, Partial<Proposal>>>(KEYS.proposals + '-changes', {})
  for (const old of allProposals()) if (old.clientId === input.clientId && (old.status === 'sent' || old.status === 'viewed')) changes[old.id] = { status: 'withdrawn', updatedAt: now.toISOString() }
  write(KEYS.proposals + '-changes', changes)
  write(KEYS.proposals, [...read<Proposal[]>(KEYS.proposals, []), p])
  return p
}

export async function withdrawProposal(id: string): Promise<void> {
  await delay()
  const all = read<Record<string, Partial<Proposal>>>(KEYS.proposals + '-changes', {})
  all[id] = { status: 'withdrawn', updatedAt: new Date().toISOString() }
  write(KEYS.proposals + '-changes', all)
}
