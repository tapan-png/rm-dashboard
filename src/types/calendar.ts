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
