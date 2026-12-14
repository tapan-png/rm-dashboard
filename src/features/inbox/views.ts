import { format, isSameDay, isSameYear, parseISO } from 'date-fns'
import { EMAIL_LABEL, type EmailLabel, type Folder } from '@/types/inbox'

export const FOLDER_LABEL: Record<Folder, string> = {
  inbox: 'Inbox',
  starred: 'Starred',
  snoozed: 'Snoozed',
  sent: 'Sent',
  drafts: 'Drafts',
  archived: 'Archived',
}
export const FOLDERS = Object.keys(FOLDER_LABEL) as Folder[]

/** Smart views on top of the folders */
export type SmartView = 'needs-reply' | 'overdue'
export const SMART_LABEL: Record<SmartView, string> = { 'needs-reply': 'Needs reply', overdue: 'Overdue' }
export type View = Folder | SmartView
export const isView = (v: string | null): v is View => !!v && (v in FOLDER_LABEL || v in SMART_LABEL)
export const viewLabel = (v: View) => (v in FOLDER_LABEL ? FOLDER_LABEL[v as Folder] : SMART_LABEL[v as SmartView])

export const LABELS = Object.keys(EMAIL_LABEL) as EmailLabel[]

/** "10:42 am" today, "9 Dec" this year, "9 Dec 2025" before */
export function shortWhen(iso: string, now: Date) {
  const d = parseISO(iso)
  if (isSameDay(d, now)) return format(d, 'h:mm a')
  return format(d, isSameYear(d, now) ? 'd MMM' : 'd MMM yyyy')
}

export function longWhen(iso: string, now: Date) {
  const d = parseISO(iso)
  return isSameDay(d, now) ? `Today, ${format(d, 'h:mm a')}` : format(d, 'EEE d MMM, h:mm a')
}

