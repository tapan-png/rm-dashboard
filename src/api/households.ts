/**
 * Households: families grouped together. Some come from the app (the client
 * groups their family under Family portfolio); the RM can also create them
 * here. Created ones are kept in localStorage and can be edited or deleted.
 */
import { read, write } from '@/api/customerStore'
import { HOUSEHOLDS } from '@/mocks/clients'
import type { Relation } from '@/types/client'

const KEY = 'rm-dashboard:households'
const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

export interface Household {
  id: string
  name: string
  /** Client id and how they relate to the head of family ('self' is the head) */
  members: [string, Relation][]
  /** True for households the RM created here; those can be edited or deleted */
  createdByRm: boolean
  createdAt?: string
}

export interface HouseholdInput {
  name: string
  members: [string, Relation][]
}

const created = () => read<Household[]>(KEY, [])

/** Every household: the app's, then the ones the RM created */
export function allHouseholds(): Household[] {
  return [...HOUSEHOLDS.map((h) => ({ ...h, createdByRm: false })), ...created()]
}

export const householdById = (id: string) => allHouseholds().find((h) => h.id === id)

/** The household a client belongs to, if any */
export const householdOfClient = (clientId: string): Household | undefined => allHouseholds().find((h) => h.members.some(([id]) => id === clientId))

/** "Asha Deshpande" -> "Deshpande family" */
export const familyNameFor = (fullName: string) => `${fullName.trim().split(/\s+/).pop() ?? ''} family`.trim()

/** What's wrong with a household before it's saved, if anything */
export function householdErrors(input: HouseholdInput, editingId?: string): { name?: string; members?: string; head?: string } {
  const out: { name?: string; members?: string; head?: string } = {}
  const name = input.name.trim()
  if (!name) out.name = 'Give the household a name.'
  else if (name.length > 60) out.name = 'Keep the name under 60 characters.'
  if (input.members.length < 2) out.members = 'Pick at least two people.'
  const heads = input.members.filter(([, r]) => r === 'self').length
  if (heads !== 1) out.head = 'Choose one head of family.'
  const taken = input.members.map(([id]) => householdOfClient(id)).find((h) => h && h.id !== editingId)
  if (taken) out.members = `Someone here is already in the ${taken.name}.`
  return out
}

function validate(input: HouseholdInput, editingId?: string) {
  const errors = householdErrors(input, editingId)
  const first = errors.name ?? errors.members ?? errors.head
  if (first) throw new Error(first)
}

export async function createHousehold(input: HouseholdInput): Promise<Household> {
  await delay()
  validate(input)
  const h: Household = { id: `h-rm-${crypto.randomUUID().slice(0, 8)}`, name: input.name.trim(), members: input.members, createdByRm: true, createdAt: new Date().toISOString() }
  write(KEY, [...created(), h])
  return h
}

/** Rename a household the RM created, or change who's in it */
export async function updateHousehold(id: string, input: HouseholdInput): Promise<Household> {
  await delay()
  const list = created()
  const i = list.findIndex((h) => h.id === id)
  if (i < 0) throw new Error('Only households you created can be changed here.')
  validate(input, id)
  list[i] = { ...list[i], name: input.name.trim(), members: input.members }
  write(KEY, list)
  return list[i]
}

/** Deletes a household the RM created; its members stay as clients */
export async function deleteHousehold(id: string): Promise<void> {
  await delay()
  write(
    KEY,
    created().filter((h) => h.id !== id),
  )
}
