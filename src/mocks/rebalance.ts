/**
 * Fixtures for rebalance updates reaching clients. When Billions Products ›
 * MF Portfolio publishes a rebalance event, every client whose model portfolio
 * follows an affected model gets it in their app to approve. There is no
 * per-investor record in the event fixtures, so the investors' answers live
 * here: a few fixed ones so the demo always shows something, and a seeded
 * guess (matching the event funnel's shares) for everyone else.
 */
import { MODELS } from '@/mocks/engagement'
import type { ClientModelPortfolio } from '@/api/modelPortfolio'
import type { ProposalLine } from '@/types/engagement'

export type RebalanceState = 'pending' | 'accepted' | 'declined'

/**
 * More of the RM's clients already on a model portfolio, besides those whose
 * accepted proposal started one. Merge these into the seeded portfolios in
 * src/api/modelPortfolio.ts so Client 360 shows them too.
 */
const extra = (clientId: string, modelId: string, startedAt: string, lumpsum: number, sip: number, monthsOfSip: number, growth: number): ClientModelPortfolio => {
  const model = MODELS.find((m) => m.id === modelId)
  const lines: ProposalLine[] = (model?.funds ?? []).filter((f) => f.weight > 0).map((f) => ({ productId: f.productId, modelWeight: f.weight, weight: f.weight }))
  const invested = lumpsum + sip * monthsOfSip
  const at = `${startedAt}T10:00:00.000Z`
  return {
    clientId,
    modelId,
    lines,
    goalIds: [],
    sip,
    sipDay: 5,
    invested,
    value: Math.round(invested * growth),
    startedAt: at,
    events: [
      { at, kind: 'started', amount: lumpsum, text: 'Started with the model as is' },
      { at, kind: 'sip-start', amount: sip, text: 'Monthly SIP set up' },
    ],
  }
}

export const EXTRA_MODEL_PORTFOLIOS: Record<string, ClientModelPortfolio> = Object.fromEntries(
  [
    extra('c-014', 'am-5', '2026-03-12', 4000000, 200000, 9, 1.084),
    extra('c-028', 'am-5', '2026-05-20', 3500000, 150000, 7, 1.061),
    extra('c-006', 'am-4', '2026-02-03', 3000000, 100000, 10, 1.072),
    extra('c-009', 'am-5', '2026-07-08', 5000000, 250000, 5, 1.043),
    extra('c-020', 'am-4', '2026-04-16', 2000000, 75000, 8, 1.058),
  ].map((p) => [p.clientId, p]),
)

/** Fixed answers, by `${clientId}:${eventId}`, so a few clients are always waiting */
export const REBALANCE_ANSWERS: Record<string, { state: RebalanceState; at?: string }> = {
  'c-003:ev-2611': { state: 'pending' },
  'c-003:ev-2610': { state: 'accepted', at: '2026-11-18' },
  'c-014:ev-2611': { state: 'accepted', at: '2026-11-17' },
  'c-014:ev-2610': { state: 'pending' },
  'c-006:ev-2610': { state: 'pending' },
  'c-028:ev-2611': { state: 'accepted', at: '2026-11-16' },
  'c-028:ev-2610': { state: 'accepted', at: '2026-11-16' },
  'c-009:ev-2611': { state: 'declined', at: '2026-11-20' },
  'c-009:ev-2610': { state: 'accepted', at: '2026-11-19' },
  'c-020:ev-2610': { state: 'accepted', at: '2026-11-21' },
}
