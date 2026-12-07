/**
 * Insurance referrals to Pluto, Billions' insurance partner. Billions doesn't
 * hold an IRDAI licence, so RMs only pass the lead on; Pluto advises and sells.
 * Mock only: leads are kept in localStorage, nothing is sent anywhere.
 */

export type InsuranceKind = 'term' | 'health'

export interface PlutoLeadInput {
  kind: InsuranceKind
  clientName: string
  /** 10-digit Indian mobile number */
  mobile: string
  email: string
  city: string
  /** Cover the calculator suggested, in ₹ */
  suggestedCover: number
  notes: string
  consent: boolean
}

export interface PlutoLead extends PlutoLeadInput {
  id: string
  reference: string
  createdAt: string
  createdBy: string
  status: 'sent'
}

const KEY = 'rm-dashboard:pluto-leads'

const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

function readAll(): PlutoLead[] {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as PlutoLead[]) : []
  } catch {
    return []
  }
}

export async function getPlutoLeads(): Promise<PlutoLead[]> {
  await delay()
  return readAll()
}

export async function createPlutoLead(input: PlutoLeadInput, createdBy: string): Promise<PlutoLead> {
  await delay()
  if (!input.clientName.trim()) throw new Error('Add the client’s name.')
  if (!/^[6-9]\d{9}$/.test(input.mobile)) throw new Error('Enter a valid 10-digit mobile number.')
  if (input.email && !/^\S+@\S+\.\S+$/.test(input.email)) throw new Error('Check the email address.')
  if (!input.consent) throw new Error('Confirm the client agreed to be contacted by Pluto.')
  const lead: PlutoLead = {
    ...input,
    id: crypto.randomUUID(),
    reference: 'PLT-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
    createdAt: new Date().toISOString(),
    createdBy,
    status: 'sent',
  }
  try {
    localStorage.setItem(KEY, JSON.stringify([lead, ...readAll()]))
  } catch {
    // Storage unavailable: the lead still "sends" for the demo
  }
  return lead
}
