/**
 * Fake customers API: clients, app users and leads, their portfolios, app
 * activity, goals, notes and tailored-portfolio proposals. Leads the RM adds,
 * lead changes, notes, nudges and proposals are kept in localStorage.
 */
import { addDays, format } from 'date-fns'
import { allCustomers, change, customerById, KEYS, ME, myCustomers, read, write } from '@/api/customerStore'
import { householdOfClient } from '@/api/households'
import { FAMILY_OFFICES, HOUSEHOLDS } from '@/mocks/clients'
import { CALL_REQUESTS, INCOMPLETE_FLOWS } from '@/mocks/appFlows'
import { ACTIVITY, GOALS, LEGACY_MODELS, MOCK_PROPOSALS, MODEL_FOR_RISK } from '@/mocks/engagement'
import { allModels as allocateModels, universe as allocateUniverse } from '@/api/allocate'
import { toClientModel } from '@/lib/allocateEngine'
import { blendForGoals, describeBlend, type GoalBlend } from '@/lib/goalBlend'
import { PROFILE as ALLOCATE_RETURN } from '@/mocks/allocate'
import type { MasterModel } from '@/types/allocate'
import { aumHistory, HOLDINGS, LINKED_ACCOUNTS } from '@/mocks/portfolio'
import { mergeAccounts, mergeHoldings } from '@/features/client360/tracking/store'
import type { Client, LeadInfo, LeadSource } from '@/types/client'

export { allCustomers, customerById, myCustomers, subscribeCustomers } from '@/api/customerStore'
import type { AppActivity, Goal, ModelPortfolio, Proposal, ProposalBlend, ProposalLine } from '@/types/engagement'
import { isCashReserve, PROPOSAL_DAYS } from '@/types/engagement'
import type { AumPoint, LinkedAccount, PortfolioHolding } from '@/types/portfolio'
import type { ClientProfile, Nominee, PendingChange, RiskRecord } from '@/types/profile'
import type { PortfolioReport, StatementLog } from '@/types/reports'
import type { MeetingNote } from '@/features/client360/meetings'
import { EMPTY_PREFERENCES, SEEDED_PREFERENCES, type InvestmentPreferences } from '@/features/client360/preferences'
import { baseProfile } from '@/mocks/profiles'
import { BROAD_PROFILE, levelOf, scoreOf } from '@/features/client360/risk'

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

/** The client's household, including ones the RM created (see households.ts) */
export const householdOf = (c: Client) => householdOfClient(c.id)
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

// What the RM tracked with the client on a call (Client 360 › Portfolio) is merged in here,
// so net worth, insights and every tab see the same holdings and accounts.
export const holdingsOf = (clientId: string) => mergeHoldings(clientId, HOLDINGS.filter((h) => h.clientId === clientId))
export const accountsOf = (clientId: string) => mergeAccounts(clientId, LINKED_ACCOUNTS.filter((a) => a.clientId === clientId))

export async function getPortfolio(c: Client): Promise<Portfolio> {
  await delay()
  return { holdings: holdingsOf(c.id), accounts: accountsOf(c.id), history: aumHistory(c) }
}

/* ---------- Activity, goals, notes ---------- */

export const activityOf = (clientId: string): AppActivity[] => ACTIVITY.filter((a) => a.clientId === clientId)
/* ---------- Goals: from the app, plus ones the RM adds or edits ---------- */

interface GoalChanges {
  added: Goal[]
  edited: Record<string, Partial<Goal>>
  removed: string[]
}
const goalChanges = () => read<GoalChanges>(KEYS.goals, { added: [], edited: {}, removed: [] })

export const goalsOf = (clientId: string): Goal[] => {
  const ch = goalChanges()
  return [...GOALS, ...ch.added]
    .filter((g) => g.clientId === clientId && !ch.removed.includes(g.id))
    .map((g) => ({ ...g, ...ch.edited[g.id] }))
}

/** Goals a plan invests towards: everything except Cash Reserves */
export const planGoalsOf = (clientId: string): Goal[] => goalsOf(clientId).filter((g) => !isCashReserve(g))

export async function saveGoal(goal: Omit<Goal, 'id'> & { id?: string }): Promise<Goal> {
  await delay()
  const ch = goalChanges()
  if (goal.id) {
    ch.edited[goal.id] = { ...ch.edited[goal.id], ...goal }
    write(KEYS.goals, ch)
    return { ...goal, id: goal.id } as Goal
  }
  const created: Goal = { ...goal, id: `g-${crypto.randomUUID().slice(0, 8)}` }
  ch.added.push(created)
  write(KEYS.goals, ch)
  return created
}

export async function removeGoal(id: string): Promise<void> {
  await delay()
  const ch = goalChanges()
  ch.removed.push(id)
  write(KEYS.goals, ch)
}
export const ALL_ACTIVITY = ACTIVITY

/** Flows the customer started in the app and hasn't finished */
/** Once the RM or the client moves one along in Onboarding it isn't stuck any more; see api/onboarding.ts */
export const incompleteFlowsOf = (clientId: string) => {
  const moved = read<Record<string, { step?: number; withdrawnAt?: string }>>(KEYS.applicationChanges, {})
  return INCOMPLETE_FLOWS.filter((f) => f.clientId === clientId && !moved[f.id]?.withdrawnAt && (moved[f.id]?.step ?? f.at) === f.at)
}

/** Calls the customer asked for from the app that the RM hasn't booked yet */
export const callRequestsOf = (clientId: string) => {
  const booked = read<string[]>(KEYS.callsBooked, [])
  return CALL_REQUESTS.filter((r) => r.clientId === clientId && !booked.includes(r.id))
}

export async function markCallBooked(id: string): Promise<void> {
  await delay()
  write(KEYS.callsBooked, [...read<string[]>(KEYS.callsBooked, []), id])
}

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
export type NudgeKind = 'track-assets' | 'renew-consent' | 'finish-kyc' | 'risk-profile' | 'finish-flow' | 'accreditation'

export const NUDGE_TEXT: Record<NudgeKind, string> = {
  'track-assets': 'Track all your assets in one place',
  'renew-consent': 'Renew Account Aggregator consent',
  'finish-kyc': 'Finish your KYC',
  'risk-profile': 'Update your risk profile',
  'finish-flow': 'Pick up where you left off',
  accreditation: 'Become an accredited investor',
}

export const nudgesOf = (clientId: string) => read<{ clientId: string; kind: NudgeKind; at: string }[]>(KEYS.nudges, []).filter((n) => n.clientId === clientId)

export async function sendNudge(clientId: string, kind: NudgeKind): Promise<void> {
  await delay()
  write(KEYS.nudges, [...read<{ clientId: string; kind: NudgeKind; at: string }[]>(KEYS.nudges, []), { clientId, kind, at: new Date().toISOString() }])
}

/* ---------- Model portfolios and proposals ---------- */

/*
 * Client model portfolios are the Allocate master models (Billions Products ›
 * MF Portfolio), resolved to funds with today's research and tactical tilts.
 */
const asClientModel = (m: MasterModel): ModelPortfolio => toClientModel(m, allocateUniverse(), ALLOCATE_RETURN[m.riskLevel]?.ret ?? 10)

/** Published models an RM can offer, safest first */
export const modelList = (): ModelPortfolio[] => allocateModels().filter((m) => m.status === 'published').map(asClientModel)

/** Any model a proposal or portfolio refers to, including retired and pre-Allocate ones */
export function modelById(id: string): ModelPortfolio | undefined {
  const m = allocateModels().find((x) => x.id === id)
  return m ? asClientModel(m) : LEGACY_MODELS.find((x) => x.id === id)
}

/**
 * The model a client starts from: their risk level (1–5) maps to Conservative
 * through Aggressive Growth. Capital Preservation is for money needed soon.
 */
export function defaultModelFor(c: Client): ModelPortfolio {
  const list = modelList()
  const level = profileOf(c).risk.level
  const want = level + 1
  const pick = [...list].sort((a, b) => Math.abs((a.riskLevel ?? 0) - want) - Math.abs((b.riskLevel ?? 0) - want))[0]
  return pick ?? modelById(MODEL_FOR_RISK[c.riskProfile])!
}

/**
 * The plan for a client's chosen goals: each goal gets the highest model its
 * horizon and the client's risk level allow, and the goal models are blended
 * by goal priority. No goals means the risk-profile model.
 */
export function goalBlendFor(c: Client, goals: Goal[], now: Date = new Date()): GoalBlend {
  return blendForGoals({
    riskLevel: profileOf(c).risk.level,
    goals,
    models: allocateModels().filter((m) => m.status === 'published'),
    universe: allocateUniverse(),
    now,
    fallbackModelId: defaultModelFor(c).id,
  })
}

/** "Retirement 40% Growth, Buy a home 33% Conservative", or '' when not built from goals */
export function blendText(clientId: string, blend?: ProposalBlend[]): string {
  if (!blend?.length) return ''
  const goals = goalsOf(clientId)
  return describeBlend(blend, (id) => goals.find((g) => g.id === id)?.name ?? 'Goal', (id) => modelById(id)?.name ?? id)
}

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
  /** When set, the plan waits for the Investment Committee before it reaches the client */
  icReasons?: string[]
  clientId: string
  modelId: string
  goalId?: string
  /** Goals the plan is built for, and how each goal's model is weighted */
  goalIds?: string[]
  blend?: ProposalBlend[]
  lines: ProposalLine[]
  lumpsum: number
  sip: number
  note: string
  differences: string[]
  actions?: Proposal['actions']
  before?: Proposal['before']
  after?: Proposal['after']
}

let propSeq = Number(read<number>('rm-dashboard:proposal-seq', 1100))

/** Sends a tailored portfolio to the client's app, where they review and accept it with an OTP. */
export async function sendProposal(input: NewProposal): Promise<Proposal> {
  await delay()
  propSeq += 1
  write('rm-dashboard:proposal-seq', propSeq)
  const now = new Date()
  const needsIc = !!input.icReasons?.length
  const p: Proposal = {
    ...input,
    id: crypto.randomUUID(),
    ref: `TP-26-${propSeq}`,
    status: needsIc ? 'ic-review' : 'sent',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    sentAt: needsIc ? undefined : now.toISOString(),
    expiresAt: needsIc ? undefined : addDays(now, PROPOSAL_DAYS).toISOString(),
  }
  // A new proposal replaces any still waiting in the client's app
  const changes = read<Record<string, Partial<Proposal>>>(KEYS.proposals + '-changes', {})
  for (const old of allProposals()) if (old.clientId === input.clientId && ['sent', 'viewed', 'ic-review', 'ic-returned'].includes(old.status)) changes[old.id] = { status: 'withdrawn', updatedAt: now.toISOString() }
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

/* ---------- Profile details and risk profile ---------- */

interface ProfileOverride {
  fields?: Partial<Omit<ClientProfile, 'risk' | 'nominees'>>
  nominees?: Nominee[]
  risk?: RiskRecord
  pending?: PendingChange[]
}

const profileOverrides = () => read<Record<string, ProfileOverride>>(KEYS.profiles, {})

/** The profile as the app shows it, with changes made here applied */
export function profileOf(c: Client): ClientProfile & { pending: PendingChange[] } {
  const base = baseProfile(c)
  const o = profileOverrides()[c.id] ?? {}
  return { ...base, ...o.fields, nominees: o.nominees ?? base.nominees, risk: o.risk ?? base.risk, pending: o.pending ?? [] }
}

function saveOverride(clientId: string, fn: (o: ProfileOverride) => ProfileOverride) {
  const all = profileOverrides()
  all[clientId] = fn(all[clientId] ?? {})
  write(KEYS.profiles, all)
}

/** Changes that apply straight away (display name, anniversary, address before demat, and so on) */
export async function updateProfile(clientId: string, fields: ProfileOverride['fields']): Promise<void> {
  await delay()
  saveOverride(clientId, (o) => ({ ...o, fields: { ...o.fields, ...fields } }))
}

/** Changes the client must confirm in the app, or that Dhan support makes */
export async function requestProfileChange(clientId: string, change: Omit<PendingChange, 'at'>): Promise<void> {
  await delay()
  saveOverride(clientId, (o) => ({ ...o, pending: [...(o.pending ?? []).filter((p) => p.field !== change.field), { ...change, at: new Date().toISOString() }] }))
}

/** Demo only: the client confirms, or support finishes, a pending change */
export async function completeProfileChange(clientId: string, field: string): Promise<void> {
  await delay()
  const p = (profileOverrides()[clientId]?.pending ?? []).find((x) => x.field === field)
  // Mobile and email live on the customer record itself
  if (p && field === 'mobile') change(clientId, { mobile: p.value.replace(/\D/g, '').slice(-10) })
  if (p && field === 'email') change(clientId, { email: p.value })
  if (p && (field === 'mobile' || field === 'email')) {
    saveOverride(clientId, (o) => ({ ...o, pending: (o.pending ?? []).filter((x) => x.field !== field) }))
    return
  }
  saveOverride(clientId, (o) => {
    const p = (o.pending ?? []).find((x) => x.field === field)
    const value = field === 'address' && p ? { ...baseProfile(customerById(clientId)!).address, ...o.fields?.address, line1: p.value } : p?.value
    return { ...o, pending: (o.pending ?? []).filter((x) => x.field !== field), fields: p ? { ...o.fields, [field]: value } : o.fields }
  })
}

export async function cancelProfileChange(clientId: string, field: string): Promise<void> {
  await delay()
  saveOverride(clientId, (o) => ({ ...o, pending: (o.pending ?? []).filter((x) => x.field !== field) }))
}

/** Nominee changes reach the depository in 2–3 working days; shown at once here */
export async function saveNominees(clientId: string, nominees: Nominee[]): Promise<void> {
  await delay()
  if (nominees.length > 3) throw new Error('Up to 3 nominees.')
  if (nominees.length && nominees.reduce((s, n) => s + n.share, 0) !== 100) throw new Error('Shares must add up to 100%.')
  saveOverride(clientId, (o) => ({ ...o, nominees }))
}

/** Saves a risk profile filled in with the client; the client's broad profile follows it */
export async function saveRiskProfile(clientId: string, answers: number[]): Promise<RiskRecord> {
  await delay()
  const level = levelOf(scoreOf(answers))
  const risk: RiskRecord = { level, answers, assessedAt: format(new Date(), 'yyyy-MM-dd'), by: 'rm' }
  saveOverride(clientId, (o) => ({ ...o, risk }))
  change(clientId, { riskProfile: BROAD_PROFILE[level] })
  return risk
}

/* ---------- Reports ---------- */

interface ReportStore {
  statements: StatementLog[]
  reports: PortfolioReport[]
}
const reportStore = () => read<ReportStore>(KEYS.reports, { statements: [], reports: [] })

export const statementLogOf = (clientId: string) => reportStore().statements.filter((s) => s.clientId === clientId).sort((a, b) => b.at.localeCompare(a.at))

export async function logStatement(entry: Omit<StatementLog, 'id' | 'at'>): Promise<void> {
  await delay()
  const st = reportStore()
  st.statements.push({ ...entry, id: crypto.randomUUID(), at: new Date().toISOString() })
  write(KEYS.reports, st)
}

export const reportsOf = (clientId: string) => reportStore().reports.filter((r) => r.clientId === clientId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))

export async function saveReport(r: Omit<PortfolioReport, 'id' | 'createdAt'>): Promise<PortfolioReport> {
  await delay()
  const st = reportStore()
  const created: PortfolioReport = { ...r, id: crypto.randomUUID(), createdAt: new Date().toISOString() }
  st.reports.push(created)
  write(KEYS.reports, st)
  return created
}

export async function updateReport(id: string, patch: Partial<PortfolioReport>): Promise<void> {
  await delay()
  const st = reportStore()
  st.reports = st.reports.map((r) => (r.id === id ? { ...r, ...patch } : r))
  write(KEYS.reports, st)
}

export async function deleteReport(id: string): Promise<void> {
  await delay()
  const st = reportStore()
  st.reports = st.reports.filter((r) => r.id !== id)
  write(KEYS.reports, st)
}

/* ---------- Meeting notes shown in the client's app ---------- */

export const meetingNotesOf = (clientId: string) => read<MeetingNote[]>(KEYS.meetingNotes, []).filter((n) => n.clientId === clientId).sort((a, b) => b.at.localeCompare(a.at))

/** Saves the notes; sharing puts the summary and to-dos on the RM page in the client's app */
export async function saveMeetingNote(note: Omit<MeetingNote, 'updatedAt'>): Promise<MeetingNote> {
  await delay()
  const all = read<MeetingNote[]>(KEYS.meetingNotes, []).filter((n) => n.id !== note.id)
  const saved = { ...note, updatedAt: new Date().toISOString() }
  write(KEYS.meetingNotes, [...all, saved])
  return saved
}

export async function setActionItemDone(noteId: string, itemId: string, done: boolean): Promise<void> {
  await delay()
  const all = read<MeetingNote[]>(KEYS.meetingNotes, []).map((n) =>
    n.id !== noteId ? n : { ...n, items: n.items.map((i) => (i.id === itemId ? { ...i, status: done ? ('done' as const) : ('open' as const), doneAt: done ? new Date().toISOString() : undefined } : i)) },
  )
  write(KEYS.meetingNotes, all)
}

/** Demo only: the Investment Committee approves (the plan goes to the client) or sends it back with a note */
export async function icDecision(id: string, approve: boolean, note?: string): Promise<void> {
  await delay()
  const all = read<Record<string, Partial<Proposal>>>(KEYS.proposals + '-changes', {})
  const now = new Date()
  all[id] = approve
    ? { status: 'sent', sentAt: now.toISOString(), expiresAt: addDays(now, PROPOSAL_DAYS).toISOString(), updatedAt: now.toISOString(), icNote: note }
    : { status: 'ic-returned', updatedAt: now.toISOString(), icNote: note }
  write(KEYS.proposals + '-changes', all)
}

/* ---------- New-client plan ---------- */

/** Where each AMC's change-of-distributor form is */
export type ArnStatus = 'not-started' | 'sent' | 'signed' | 'submitted' | 'done'

export interface ClientPlan {
  arn: Record<string, ArnStatus>
  lumpsum?: number
  sip?: number
}

export const planOf = (clientId: string): ClientPlan => read<Record<string, ClientPlan>>(KEYS.plans, {})[clientId] ?? { arn: {} }

export async function savePlan(clientId: string, patch: Partial<ClientPlan>): Promise<void> {
  await delay()
  const all = read<Record<string, ClientPlan>>(KEYS.plans, {})
  const cur = all[clientId] ?? { arn: {} }
  all[clientId] = { ...cur, ...patch, arn: { ...cur.arn, ...patch.arn } }
  write(KEYS.plans, all)
}

/* ---------- Investment preferences ---------- */

export function preferencesOf(clientId: string): InvestmentPreferences {
  const saved = read<Record<string, InvestmentPreferences>>(KEYS.preferences, {})[clientId]
  return saved ?? { ...EMPTY_PREFERENCES, ...SEEDED_PREFERENCES[clientId] }
}

export async function savePreferences(clientId: string, prefs: InvestmentPreferences): Promise<void> {
  await delay()
  if (prefs.excludedAmcs.length > 3) throw new Error('Up to three fund houses.')
  const all = read<Record<string, InvestmentPreferences>>(KEYS.preferences, {})
  all[clientId] = prefs
  write(KEYS.preferences, all)
}
