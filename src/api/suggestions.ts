/**
 * "Suggest on app": the RM sends a product to a client's Billions app, where
 * it shows as a suggestion from their RM with Billions' standard disclosures.
 * Mock only: kept in localStorage.
 */
export interface SuggestionInput {
  clientId: string
  productId: string
  mode: 'lumpsum' | 'sip'
  /** ₹; 0 lets the client choose */
  amount: number
  note: string
}

export interface Suggestion extends SuggestionInput {
  id: string
  createdAt: string
  createdBy: string
  status: 'sent'
}

const KEY = 'rm-dashboard:suggestions'
const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

function readAll(): Suggestion[] {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Suggestion[]) : []
  } catch {
    return []
  }
}

export async function getSuggestions(clientId?: string): Promise<Suggestion[]> {
  await delay()
  const all = readAll()
  return clientId ? all.filter((s) => s.clientId === clientId) : all
}

export async function createSuggestion(input: SuggestionInput, createdBy: string): Promise<Suggestion> {
  await delay()
  const s: Suggestion = { ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString(), createdBy, status: 'sent' }
  try {
    localStorage.setItem(KEY, JSON.stringify([s, ...readAll()]))
  } catch {
    // Storage unavailable: the suggestion still "sends" for the demo
  }
  return s
}
