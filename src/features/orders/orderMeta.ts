import type { DebitStatus, MandateStatus, OrderStatus } from '@/types/order'

/** Badge colours by status (Meridian tokens). */
export const STATUS_TONE: Record<OrderStatus, string> = {
  awaiting: 'bg-caution-100 text-caution-1000',
  approved: 'bg-brand-100 text-brand-900',
  processing: 'bg-brand-100 text-brand-900',
  completed: 'bg-success-muted text-positive-900',
  failed: 'bg-destructive/10 text-destructive',
  declined: 'bg-muted text-muted-foreground',
  expired: 'bg-muted text-muted-foreground',
  cancelled: 'bg-muted text-muted-foreground',
}

export const DEBIT_TONE: Record<DebitStatus, string> = {
  success: 'bg-success-muted text-positive-900',
  failed: 'bg-destructive/10 text-destructive',
  due: 'bg-brand-100 text-brand-900',
  skipped: 'bg-muted text-muted-foreground',
}

export const DEBIT_LABEL: Record<DebitStatus, string> = {
  success: 'Debited',
  failed: 'Failed',
  due: 'Due',
  skipped: 'Paused',
}

export const MANDATE_LABEL: Record<MandateStatus, string> = {
  active: 'Active',
  expiring: 'Expiring',
  pending: 'Awaiting bank',
}

/** Statuses still in progress (the RM may need to act). */
export const OPEN_STATUSES: OrderStatus[] = ['awaiting', 'approved', 'processing']
