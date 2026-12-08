import { useState } from 'react'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { Bell, Landmark, Loader2, PhoneCall, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { clientById, debitsInMonth, productById, sendSipReminder } from '@/api/orders'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useNow } from '@/hooks/useNow'
import { formatCompactINR, formatINR, formatMobile, ordinal } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Sip, SipDebit } from '@/types/order'
import { DEBIT_LABEL, DEBIT_TONE, MANDATE_LABEL } from './orderMeta'

interface Row {
  sip: Sip
  next: Date | null
  last: SipDebit | null
}

/** One SIP: terms, the last six debits, the mandate, and nudges to send. */
export function SipSheet({ row, onClose }: { row: Row | null; onClose: () => void }) {
  return (
    <Sheet open={!!row} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-md" onFocusOutside={(e) => e.preventDefault()}>{row && <Body key={row.sip.id} row={row} />}</SheetContent>
    </Sheet>
  )
}

function Body({ row: { sip, next, last } }: { row: Row }) {
  const client = clientById(sip.clientId)
  const fund = productById(sip.productId)
  const [busy, setBusy] = useState<'balance' | 'mandate' | null>(null)
  const today = useNow()
  const history = Array.from({ length: 6 }, (_, i) => debitsInMonth([sip], new Date(today.getFullYear(), today.getMonth() - i, 1), today)[0])
    .filter((d): d is SipDebit => !!d)
  const mandateDays = differenceInCalendarDays(parseISO(sip.mandate.expires), today)
  const first = client?.name.split(' ')[0]

  const remind = async (kind: 'balance' | 'mandate') => {
    setBusy(kind)
    try {
      await sendSipReminder(sip.id, kind)
      toast.success(kind === 'balance' ? `Reminder sent to ${first} to keep ${formatINR(sip.amount)} in the account.` : `${first} has a link in the app to renew the mandate.`)
    } catch {
      toast.error('Couldn’t send it. Try again.')
    } finally {
      setBusy(null)
    }
  }

  const rows: [string, string][] = [
    ['Monthly amount', formatINR(sip.amount)],
    ['Debit date', `${ordinal(sip.day)} of each month`],
    ['Next debit', sip.status === 'paused' ? `Paused till ${format(parseISO(sip.pausedUntil!), 'd MMM yyyy')}` : next ? format(next, 'EEE d MMM yyyy') : 'None'],
    ['Step-up', sip.stepUpPct ? `${sip.stepUpPct}% every year` : 'None'],
    ['Started', format(parseISO(sip.startDate), 'MMM yyyy')],
    ['Last instalment', format(parseISO(sip.endDate), 'MMM yyyy')],
  ]

  return (
    <div className="flex flex-col gap-5 px-4 pb-6">
      <SheetHeader className="px-0">
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className={cn('text-xs', sip.status === 'paused' ? '' : 'bg-success-muted text-positive-900')}>
            {sip.status === 'paused' ? 'Paused' : 'Active SIP'}
          </Badge>
        </div>
        <SheetTitle className="text-lg">{client?.name}</SheetTitle>
        <SheetDescription>{fund?.name}</SheetDescription>
      </SheetHeader>

      {last?.status === 'failed' && (
        <div className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div>
            <p className="font-medium">
              {sip.failedInRow > 1 ? `The last ${sip.failedInRow} debits failed` : 'The last debit failed'}
            </p>
            <p className="text-muted-foreground">{last.failureReason}. Many fund houses stop a SIP after three failed debits in a row.</p>
          </div>
        </div>
      )}

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-lg border p-3 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-right font-medium tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      <section className="space-y-2">
        <h3 className="text-sm font-medium">Recent debits</h3>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">No debits yet.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {history.map((d) => (
              <li key={d.date} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="w-24 tabular-nums">{format(parseISO(d.date), 'd MMM yyyy')}</span>
                <span className="flex-1 text-xs text-muted-foreground">{d.failureReason ?? ''}</span>
                <Badge variant="secondary" className={cn('text-xs', DEBIT_TONE[d.status])}>
                  {DEBIT_LABEL[d.status]}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex gap-3 rounded-lg border p-3 text-sm">
        <Landmark className="mt-0.5 size-4 shrink-0 text-brand-700" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            Mandate: {sip.mandate.bank} ••{sip.mandate.last4}
          </p>
          <p className="text-xs text-muted-foreground">
            {MANDATE_LABEL[sip.mandate.status]} · up to {formatCompactINR(sip.mandate.limit)} a debit
            {sip.mandate.status === 'expiring' ? ` · expires ${format(parseISO(sip.mandate.expires), 'd MMM')} (${mandateDays} days)` : ''}
          </p>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        {(last?.status === 'failed' || (next && differenceInCalendarDays(next, today) <= 7)) && (
          <Button size="sm" onClick={() => remind('balance')} disabled={!!busy}>
            {busy === 'balance' ? <Loader2 className="animate-spin" /> : <Bell />}
            Remind to keep balance
          </Button>
        )}
        {sip.mandate.status === 'expiring' && (
          <Button size="sm" variant="outline" onClick={() => remind('mandate')} disabled={!!busy}>
            {busy === 'mandate' ? <Loader2 className="animate-spin" /> : <Landmark />}
            Ask to renew mandate
          </Button>
        )}
        {client && (
          <Button asChild size="sm" variant="outline">
            <a href={`tel:+91${client.mobile}`}>
              <PhoneCall />
              Call {formatMobile(client.mobile)}
            </a>
          </Button>
        )}
      </div>
    </div>
  )
}
