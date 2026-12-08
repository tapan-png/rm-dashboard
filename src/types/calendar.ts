/** Which calendar an event belongs to (shown as toggles, like Google Calendar's "My calendars"). */
export type CalendarKind = 'client' | 'office' | 'personal'

export type MeetingMode = 'call' | 'video' | 'in-person'

export interface CalendarEvent {
  id: string
  title: string
  /** ISO date-times */
  start: string
  end: string
  kind: CalendarKind
  mode: MeetingMode
  /** Client meetings only */
  clientId?: string
  location?: string
  /** Office meetings: who else is in it */
  attendees?: string[]
  agenda?: string
  /** Created by the RM in this dashboard (kept in localStorage) */
  custom?: boolean
}

export const CALENDAR_LABEL: Record<CalendarKind, string> = {
  client: 'Client meetings',
  office: 'Office meetings',
  personal: 'Personal',
}

export const MODE_LABEL: Record<MeetingMode, string> = {
  call: 'Phone call',
  video: 'Video call',
  'in-person': 'In person',
}

/* ---------- All-day reminders: client dates and market / product events ---------- */

export type ReminderGroup = 'client-dates' | 'market'

export type ReminderKind =
  | 'birthday'
  | 'anniversary'
  | 'sip-end'
  | 'maturity'
  | 'kyc'
  | 'insurance'
  | 'rbi'
  | 'fed'
  | 'tax'
  | 'budget'
  | 'nfo'
  | 'fund-close'
  | 'house-view'

export interface CalendarReminder {
  id: string
  /** yyyy-MM-dd; reminders last all day */
  date: string
  kind: ReminderKind
  group: ReminderGroup
  title: string
  /** One or two sentences on why it matters to the RM */
  detail: string
  clientId?: string
  /** ₹, where there is one (a maturing FD, an SIP instalment) */
  amount?: number
  /** Where to act on it in the dashboard */
  link?: { label: string; to: string }
}

/** Everything the "My calendars" toggles switch on and off. */
export type CalendarLayer = CalendarKind | ReminderGroup

export const LAYER_LABEL: Record<CalendarLayer, string> = {
  client: 'Client meetings',
  office: 'Office meetings',
  personal: 'Personal',
  'client-dates': 'Client dates',
  market: 'Market and product events',
}

/* ---------- After-meeting log ---------- */

export type MeetingOutcome = 'positive' | 'follow-up' | 'no-decision' | 'not-interested' | 'no-show'

export const OUTCOME_LABEL: Record<MeetingOutcome, string> = {
  positive: 'Went well',
  'follow-up': 'Needs follow-up',
  'no-decision': 'Undecided',
  'not-interested': 'Not interested',
  'no-show': 'Didn’t happen',
}

export interface MeetingLog {
  eventId: string
  clientId: string
  outcome: MeetingOutcome
  notes: string
  /** ISO date-time the meeting ended, used as the client's last contact */
  metAt: string
  loggedAt: string
  /** Ids of follow-up tasks created from this log */
  taskIds: string[]
}

export interface FollowUpTask {
  id: string
  title: string
  clientId?: string
  /** yyyy-MM-dd */
  due: string
  done: boolean
  /** The meeting it came from */
  eventId?: string
  createdAt: string
}
