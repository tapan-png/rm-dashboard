import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ArrowUpRight, CalendarPlus, PhoneCall } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { CLIENTS } from '@/mocks/clients'
import { formatCompactINR, formatINR, formatMobile, initials } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import { LAYER_LABEL, type CalendarReminder } from '@/types/calendar'
import { REMINDER_ICON, REMINDER_STYLE } from './calendarUtils'

const AMOUNT_LABEL: Partial<Record<CalendarReminder['kind'], string>> = {
  maturity: 'Maturity amount',
  'sip-end': 'Monthly instalment',
}

/** An all-day reminder: why it matters and what to do about it. */
export function ReminderSheet({
  reminder,
  onClose,
  onSchedule,
}: {
  reminder: CalendarReminder | null
  onClose: () => void
  /** Opens New meeting with the client filled in */
  onSchedule: (client: Client, title: string) => void
}) {
  return (
    <Sheet open={!!reminder} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-md" onFocusOutside={(e) => e.preventDefault()}>
        {reminder && <Body key={reminder.id} reminder={reminder} onSchedule={onSchedule} />}
      </SheetContent>
    </Sheet>
  )
}

function Body({ reminder: r, onSchedule }: { reminder: CalendarReminder; onSchedule: (client: Client, title: string) => void }) {
  const client = r.clientId ? CLIENTS.find((c) => c.id === r.clientId) : undefined
  const Icon = REMINDER_ICON[r.kind]
  const first = client?.name.split(' ')[0]
  // Private fund closes are only for accredited investors; list the ones in the book
  const eligible = r.kind === 'fund-close' ? CLIENTS.filter((c) => c.accredited && c.stage === 'client') : []

  return (
    <div className="flex flex-col gap-5 px-4 pb-6">
      <SheetHeader className="px-0">
        <div className="flex items-center gap-2">
          <span className={cn('flex size-6 items-center justify-center rounded-md', REMINDER_STYLE[r.group])}>
            <Icon className="size-3.5" />
          </span>
          <span className="text-xs text-muted-foreground">{LAYER_LABEL[r.group]}</span>
          <Badge variant="secondary" className="mr-8 ml-auto text-xs">
            All day
          </Badge>
        </div>
        <SheetTitle className="text-lg">{r.title}</SheetTitle>
        <SheetDescription>{format(parseISO(r.date), 'EEEE, d MMMM yyyy')}</SheetDescription>
      </SheetHeader>

      <p className="text-sm">{r.detail}</p>

      {r.amount !== undefined && (
        <div className="rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">{AMOUNT_LABEL[r.kind] ?? 'Amount'}</p>
          <p className="text-lg font-semibold tabular-nums">{r.amount >= 1e5 ? formatCompactINR(r.amount) : formatINR(r.amount)}</p>
        </div>
      )}

      {client && (
        <div className="flex items-center gap-3 rounded-lg border bg-brand-50 p-3">
          <Avatar className="size-10">
            <AvatarFallback className="bg-brand-100 text-sm text-brand-900">{initials(client.name)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{client.name}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {formatMobile(client.mobile)} · {client.city}
              {client.aum ? ` · ${formatCompactINR(client.aum)} invested` : ''}
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {client && (
          <>
            <Button asChild size="sm">
              <a href={`tel:+91${client.mobile}`}>
                <PhoneCall />
                Call {first}
              </a>
            </Button>
            <Button size="sm" variant="outline" onClick={() => onSchedule(client, schedTitle(r))}>
              <CalendarPlus />
              Schedule a call
            </Button>
          </>
        )}
        {r.link && (
          <Button asChild size="sm" variant={client ? 'secondary' : 'default'}>
            <Link to={r.link.to}>
              {r.link.label}
              <ArrowUpRight />
            </Link>
          </Button>
        )}
      </div>

      {eligible.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-medium">{eligible.length} accredited clients in your book</h3>
          <ul className="divide-y rounded-lg border">
            {eligible.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="flex-1">
                  {c.name}
                  <span className="block text-xs text-muted-foreground tabular-nums">{formatCompactINR(c.aum)} invested</span>
                </span>
                <Button size="sm" variant="ghost" onClick={() => onSchedule(c, `Discuss ${r.title.replace('Final close: ', '')}`)}>
                  <CalendarPlus />
                  Schedule
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function schedTitle(r: CalendarReminder): string {
  switch (r.kind) {
    case 'birthday':
      return 'Birthday wishes'
    case 'anniversary':
      return 'Anniversary wishes'
    case 'maturity':
      return 'Maturity: where to invest next'
    case 'sip-end':
      return 'SIP renewal'
    case 'kyc':
      return 'KYC update'
    case 'insurance':
      return 'Insurance renewal check'
    default:
      return 'Check-in call'
  }
}
