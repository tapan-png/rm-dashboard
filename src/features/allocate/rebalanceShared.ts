import type { EventType, MasterModel, Priority, RebalanceEvent } from '@/types/allocate'

/** What the priority means for the investor's review clock */
export const PRIORITY_META: Record<Priority, { label: string; window: string }> = {
  P0: { label: 'Critical', window: 'Immediate' },
  P1: { label: 'High', window: 'Within 7 days' },
  P2: { label: 'Medium', window: 'Within 30 days' },
  P3: { label: 'Low', window: 'Within 90 days' },
  P4: { label: 'Information', window: 'Monitor only' },
}

export const PRIORITIES: Priority[] = ['P0', 'P1', 'P2', 'P3', 'P4']

/** Event types that act on one fund */
export const FUND_EVENT_TYPES: EventType[] = ['fund-replacement', 'fund-exit', 'hold-only']
export const DELTA_EVENT_TYPES: EventType[] = ['tactical', 'strategic']

export const EVENT_TYPE_HINT: Record<EventType, string> = {
  'fund-replacement': 'Swap one fund for a better one in the same category.',
  'fund-exit': 'Leave a fund; the engine moves the money to the next eligible fund.',
  'hold-only': 'Keep existing units but send new SIPs and fresh money elsewhere.',
  tactical: 'A time-bound tilt between categories, on top of the strategic targets.',
  strategic: 'A lasting change to the category targets.',
  drift: 'Bring investors back inside the soft band around each target.',
}

/** Prefill for the new event wizard, from a shortcut or from an event sent back */
export interface EventPrefill {
  type?: EventType
  title?: string
  reason?: string
  modelIds?: string[]
  fromFundId?: string
  toFundId?: string
  deltas?: RebalanceEvent['deltas']
  implementation?: RebalanceEvent['implementation']
  priority?: Priority
  expiresOn?: string
}

export const modelNames = (ids: string[], models: MasterModel[]) => ids.map((id) => models.find((m) => m.id === id)?.name ?? id)

/** Accepted ÷ proposed, % */
export const adoptionOf = (e: RebalanceEvent) => (e.funnel && e.funnel.proposed ? (e.funnel.accepted / e.funnel.proposed) * 100 : null)
