import { Link } from 'react-router-dom'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { Cake, Heart, Landmark, Phone, Repeat, ShieldCheck } from 'lucide-react'
import { customerById } from '@/api/customerStore'
import { Button } from '@/components/ui/button'
import { formatCompactINR } from '@/lib/format'
import type { CalendarReminder, ReminderKind } from '@/types/calendar'
import { EmptyState, ErrorState, HomeSection, RowsSkeleton } from './bits'

const ICON: Partial<Record<ReminderKind, typeof Cake>> = { birthday: Cake, anniversary: Heart, maturity: Landmark, insurance: ShieldCheck, 'sip-end': Repeat }

/** Client dates worth a call this week; KYC renewals are on the task list instead */
const isUpcomingDate = (r: CalendarReminder) => r.group === 'client-dates' && !!r.clientId && r.kind in ICON

function dayLabel(date: string, now: Date) {
  const d = differenceInCalendarDays(parseISO(date), now)
  return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : format(parseISO(date), 'EEE d MMM')
}

export function UpcomingDates({ reminders, error, onRetry, now, className }: { reminders: CalendarReminder[] | null; error: boolean; onRetry: () => void; now: Date; className?: string }) {
  const list = reminders?.filter((r) => isUpcomingDate(r) && differenceInCalendarDays(parseISO(r.date), now) <= 7) ?? null
  return (
    <HomeSection className={className} id="home-dates" title="Coming up this week" count={list ? list.length : null} description="Birthdays, anniversaries, maturities and renewals in the next 7 days">
      {error && !list ? (
        <ErrorState what="upcoming dates" onRetry={onRetry} />
      ) : !list ? (
        <RowsSkeleton rows={3} />
      ) : list.length === 0 ? (
        <EmptyState>No client dates in the next 7 days.</EmptyState>
      ) : (
        <ul className="divide-y">
          {list.map((r) => {
            const Icon = ICON[r.kind] ?? Cake
            const client = r.clientId ? customerById(r.clientId) : undefined
            const today = r.date === format(now, 'yyyy-MM-dd')
            return (
              <li key={r.id} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
                <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">
                    {client ? (
                      <Link to={`/customers/clients/${client.id}`} className="font-medium text-brand-800 hover:underline">
                        {r.title}
                      </Link>
                    ) : (
                      r.title
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    <span className={today ? 'font-medium text-caution-1000' : undefined}>{dayLabel(r.date, now)}</span>
                    {r.amount ? <span className="tabular-nums"> · {formatCompactINR(r.amount)}</span> : null}
                  </p>
                </div>
                {client && (
                  <Button size="icon" variant="ghost" className="size-8" asChild>
                    <a href={`tel:+91${client.mobile}`} aria-label={`Call ${client.name}`} title={`Call ${client.name}`}>
                      <Phone />
                    </a>
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </HomeSection>
  )
}
