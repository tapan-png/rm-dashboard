/**
 * Client emails waiting on the RM, as Home tasks: one per thread in the Inbox
 * that a customer is still waiting on, due 4 hours after a complaint arrives
 * and 24 hours after anything else; the eight most urgent. Merged into the
 * list in homeTasks.ts.
 */
import { differenceInCalendarDays, format, isSameDay } from 'date-fns'
import { clientIdOf, inboxThreads, replyDue, replyDueText, shortName } from '@/api/inbox'
import type { Client } from '@/types/client'
import type { HomeTask, Urgency } from './homeTasks'

const URGENCY_WEIGHT: Record<Urgency, number> = { overdue: 300, today: 200, week: 100, later: 0 }
/** Complaints rank with failed SIPs; other emails with follow-ups */
const COMPLAINT_WEIGHT = 50
const EMAIL_WEIGHT = 30

function urgencyOf(due: Date, now: Date): Urgency {
  if (due < now) return 'overdue'
  if (isSameDay(due, now)) return 'today'
  return differenceInCalendarDays(due, now) <= 7 ? 'week' : 'later'
}

/** At most this many, so email doesn't crowd out the rest of the day */
const MAX_TASKS = 8

/** Customer emails that need a reply, for the RM's customers in `mine`, most urgent first */
export function emailTasks(mine: Map<string, Client>, now: Date): HomeTask[] {
  const out: HomeTask[] = []
  for (const t of inboxThreads(now)) {
    const due = replyDue(t, now)
    const cid = clientIdOf(t)
    const c = cid ? mine.get(cid) : undefined
    if (!due || !c) continue
    const complaint = t.labels.includes('complaint')
    const urgency = urgencyOf(due.due, now)
    const first = shortName(c)
    out.push({
      id: `email-${t.id}`,
      kind: 'follow-up',
      title: complaint ? `Reply to ${first}’s complaint` : `Reply to ${first}’s email`,
      client: c,
      why: `“${t.subject}” · ${due.days >= 1 ? `waiting ${due.days} ${due.days === 1 ? 'day' : 'days'}` : `came in ${format(due.since, 'h:mm a')}`}`,
      due: due.due,
      when: replyDueText(due, now),
      urgency,
      score: URGENCY_WEIGHT[urgency] + (complaint ? COMPLAINT_WEIGHT : EMAIL_WEIGHT),
      actions: [
        { icon: 'open', label: 'Open email', to: `/inbox?thread=${t.id}`, primary: true },
        { icon: 'call', label: 'Call', href: `tel:+91${c.mobile}` },
      ],
    })
  }
  return out.sort((a, b) => b.score - a.score || (a.due?.getTime() ?? 0) - (b.due?.getTime() ?? 0)).slice(0, MAX_TASKS)
}
