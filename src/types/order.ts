/**
 * Orders the RM starts for clients. Billions is a distributor, so every order
 * goes to the client's app and only goes through once the client approves it.
 * PMS and AIFs can't be bought from the app: for those the RM asks for interest.
 */
export type OrderType = 'lumpsum' | 'sip' | 'switch' | 'redeem' | 'interest'

export type OrderStatus =
  | 'awaiting' // sent to the client's app
  | 'approved' // client approved; payment or switch on its way
  | 'processing' // with the fund house
  | 'completed' // units allotted, or interest confirmed
  | 'failed' // payment or the fund house rejected it
  | 'declined' // client said no
  | 'expired' // client didn't act within the time allowed
  | 'cancelled' // RM withdrew it

export interface Order {
  id: string
  /** Reference shown to the client and ops, e.g. BIL-26-004213 */
  ref: string
  clientId: string
  productId: string
  /** Switches: the fund the money moves into */
  toProductId?: string
  type: OrderType
  /** ₹. SIPs: the monthly instalment */
  amount: number
  /** SIPs: day of the month the debit runs */
  sipDay?: number
  createdAt: string
  updatedAt: string
  status: OrderStatus
  /** Started for one client, or as part of a bulk order */
  batchId?: string
  /** Completed buys and switches */
  nav?: number
  units?: number
  failureReason?: string
  /** When the RM last nudged the client to approve */
  remindedAt?: string
  /** Approval link stops working after this */
  expiresAt: string
  note?: string
}

export interface BulkBatch {
  id: string
  title: string
  productId: string
  toProductId?: string
  type: OrderType
  createdAt: string
  orderIds: string[]
  note?: string
}

export const ORDER_TYPE_LABEL: Record<OrderType, string> = {
  lumpsum: 'Lump sum',
  sip: 'New SIP',
  switch: 'Switch',
  redeem: 'Redemption',
  interest: 'Interest check',
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  awaiting: 'Waiting for client',
  approved: 'Approved',
  processing: 'With fund house',
  completed: 'Completed',
  failed: 'Failed',
  declined: 'Declined',
  expired: 'Expired',
  cancelled: 'Cancelled',
}

/** Interest checks use friendlier words for the same states. */
export const INTEREST_STATUS_LABEL: Partial<Record<OrderStatus, string>> = {
  completed: 'Interested',
  declined: 'Not interested',
}

export const statusLabel = (o: Pick<Order, 'type' | 'status'>) =>
  (o.type === 'interest' ? INTEREST_STATUS_LABEL[o.status] : undefined) ?? ORDER_STATUS_LABEL[o.status]

/** Days a client has to approve before the request expires. */
export const APPROVAL_DAYS = 7

/* ---------- SIPs ---------- */

export type SipStatus = 'active' | 'paused' | 'ended'
export type DebitStatus = 'success' | 'failed' | 'due' | 'skipped'
export type MandateStatus = 'active' | 'expiring' | 'pending'

export interface Sip {
  id: string
  clientId: string
  productId: string
  /** ₹ a month */
  amount: number
  /** Day of the month the debit runs */
  day: number
  /** yyyy-MM-dd */
  startDate: string
  /** yyyy-MM-dd; the last instalment */
  endDate: string
  status: SipStatus
  /** Paused SIPs restart on this date */
  pausedUntil?: string
  /** Yearly step-up, % (0 when none) */
  stepUpPct: number
  mandate: { bank: string; last4: string; status: MandateStatus; expires: string; limit: number }
  /** Failed debits in a row, up to the latest one */
  failedInRow: number
}

export interface SipDebit {
  sip: Sip
  /** yyyy-MM-dd */
  date: string
  status: DebitStatus
  failureReason?: string
}
