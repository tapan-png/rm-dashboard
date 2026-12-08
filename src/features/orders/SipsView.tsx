import { useEffect, useMemo, useState } from 'react'
import {
  addMonths,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { clientById, debitsInMonth, getSips, lastDebit, nextDebit, productById } from '@/api/orders'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useNow } from '@/hooks/useNow'
import { formatCompactINR, formatINR, ordinal } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Sip, SipDebit } from '@/types/order'
import { DEBIT_LABEL, DEBIT_TONE } from './orderMeta'
import { SipSheet } from './SipSheet'

type Chip = 'all' | 'failed' | 'week' | 'mandate' | 'ending' | 'paused'

const CHIPS: { id: Chip; label: string }[] = [
  { id: 'all', label: 'All SIPs' },
  { id: 'failed', label: 'Last debit failed' },
  { id: 'week', label: 'Due in 7 days' },
  { id: 'mandate', label: 'Mandate expiring' },
  { id: 'ending', label: 'Ending in 90 days' },
  { id: 'paused', label: 'Paused' },
]

const WEEK = { weekStartsOn: 1 as const }

interface SipRow {
  sip: Sip
  client: string
  fund: string
  next: Date | null
  last: SipDebit | null
}

export function SipsView() {
  const now = useNow()
  const today = startOfDay(now)
  const [sips, setSips] = useState<Sip[] | null>(null)
  const [error, setError] = useState(false)
  const [reload, setReload] = useState(0)
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [day, setDay] = useState<Date | null>(null)
  const [chip, setChip] = useState<Chip>('all')
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    getSips()
      .then((s) => {
        if (!live) return
        setSips(s)
        setError(false)
      })
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [reload])

  const running = useMemo(() => (sips ?? []).filter((s) => parseISO(s.endDate) >= today), [sips, today])
  const rows = useMemo<SipRow[]>(
    () =>
      running.map((sip) => ({
        sip,
        client: clientById(sip.clientId)?.name ?? '',
        fund: productById(sip.productId)?.name ?? '',
        next: nextDebit(sip, now),
        last: lastDebit(sip, now),
      })),
    [running, now],
  )

  const debits = useMemo(() => debitsInMonth(running, month, now), [running, month, now])
  const thisMonth = useMemo(() => debitsInMonth(running, startOfMonth(now), now), [running, now])
  const byDay = useMemo(() => {
    const m = new Map<string, SipDebit[]>()
    debits.forEach((d) => m.set(d.date, [...(m.get(d.date) ?? []), d]))
    return m
  }, [debits])

  const active = running.filter((s) => s.status === 'active')
  const book = active.reduce((s, x) => s + x.amount, 0)
  const sumOf = (l: SipDebit[]) => l.reduce((s, d) => s + d.sip.amount, 0)
  const done = thisMonth.filter((d) => d.status === 'success')
  const due = thisMonth.filter((d) => d.status === 'due')
  const failedNow = rows.filter((r) => r.last?.status === 'failed')
  const mandates = running.filter((s) => s.mandate.status === 'expiring')

  const dayKey = day ? format(day, 'yyyy-MM-dd') : null
  const filtered = rows
    .filter((r) => {
      const needle = q.trim().toLowerCase()
      if (needle && !r.client.toLowerCase().includes(needle) && !r.fund.toLowerCase().includes(needle)) return false
      if (dayKey && !byDay.get(dayKey)?.some((d) => d.sip.id === r.sip.id)) return false
      switch (chip) {
        case 'failed':
          return r.last?.status === 'failed'
        case 'week':
          return !!r.next && differenceInCalendarDays(r.next, today) <= 7
        case 'mandate':
          return r.sip.mandate.status === 'expiring'
        case 'ending':
          return differenceInCalendarDays(parseISO(r.sip.endDate), today) <= 90
        case 'paused':
          return r.sip.status === 'paused'
        default:
          return true
      }
    })
    .sort((a, b) => (a.next?.getTime() ?? Infinity) - (b.next?.getTime() ?? Infinity))

  const count = (c: Chip) =>
    c === 'all'
      ? rows.length
      : c === 'failed'
        ? failedNow.length
        : c === 'week'
          ? rows.filter((r) => r.next && differenceInCalendarDays(r.next, today) <= 7).length
          : c === 'mandate'
            ? mandates.length
            : c === 'ending'
              ? rows.filter((r) => differenceInCalendarDays(parseISO(r.sip.endDate), today) <= 90).length
              : rows.filter((r) => r.sip.status === 'paused').length

  const opened = rows.find((r) => r.sip.id === openId)

  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border p-10 text-sm text-muted-foreground">
        Couldn’t load your clients’ SIPs.
        <Button variant="outline" onClick={() => setReload((n) => n + 1)}>
          Try again
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi loading={!sips} label="Monthly SIP book" value={formatCompactINR(book)} sub={`${active.length} active SIPs across ${new Set(active.map((s) => s.clientId)).size} clients`} />
        <Kpi loading={!sips} label={`Debited in ${format(now, 'MMMM')}`} value={formatCompactINR(sumOf(done))} sub={`${done.length} debits · ${formatCompactINR(sumOf(due))} still due (${due.length})`} />
        <Kpi
          loading={!sips}
          label="Last debit failed"
          value={String(failedNow.length)}
          sub={`${formatCompactINR(failedNow.reduce((s, r) => s + r.sip.amount, 0))} a month at risk`}
          tone={failedNow.length ? 'bad' : undefined}
          onClick={() => setChip('failed')}
        />
        <Kpi loading={!sips} label="Mandates expiring" value={String(mandates.length)} sub="In the next 60 days" tone={mandates.length ? 'warn' : undefined} onClick={() => setChip('mandate')} />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[20rem_1fr]">
        {/* Debit calendar */}
        <section className="rounded-lg border bg-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold">{format(month, 'MMMM yyyy')}</h2>
            <div className="flex">
              <Button size="icon-sm" variant="ghost" aria-label="Previous month" onClick={() => setMonth((m) => addMonths(m, -1))}>
                <ChevronLeft />
              </Button>
              <Button size="icon-sm" variant="ghost" aria-label="Next month" onClick={() => setMonth((m) => addMonths(m, 1))}>
                <ChevronRight />
              </Button>
            </div>
          </div>
          {!sips ? (
            <Skeleton className="h-72" />
          ) : (
            <MonthDebits month={month} today={today} byDay={byDay} selected={day} onPick={(d) => setDay(day && isSameDay(day, d) ? null : d)} />
          )}
          <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-positive-700" />
              Debited
            </span>
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-brand-500" />
              Due
            </span>
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-destructive" />
              Failed
            </span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Each day shows the total due that day. Pick a day to see its SIPs; call clients a day or two before a large debit.</p>
        </section>

        <section className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {CHIPS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setChip(c.id)}
                className={cn(
                  'flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs',
                  chip === c.id ? 'border-primary bg-brand-50 text-brand-900' : 'hover:bg-muted',
                )}
              >
                {c.label}
                <span className="text-muted-foreground tabular-nums">{sips ? count(c.id) : ''}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Client or fund" className="pl-8" aria-label="Search SIPs" />
            </div>
            {day && (
              <Badge variant="secondary" className="gap-1 text-xs">
                Debits on {format(day, 'd MMM')}
                <button type="button" aria-label="Clear day" onClick={() => setDay(null)}>
                  <X className="size-3" />
                </button>
              </Badge>
            )}
          </div>

          <div className="overflow-x-auto rounded-lg border bg-card">
            {!sips ? (
              <div className="space-y-2 p-4" aria-busy="true">
                {Array.from({ length: 6 }, (_, i) => (
                  <Skeleton key={i} className="h-10" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <p className="p-10 text-center text-sm text-muted-foreground">No SIPs match. Try another filter.</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Client</th>
                    <th className="px-3 py-2 text-left font-medium">Fund</th>
                    <th className="px-3 py-2 text-right font-medium">Monthly</th>
                    <th className="px-3 py-2 text-left font-medium">Next debit</th>
                    <th className="px-3 py-2 text-left font-medium">Last debit</th>
                    <th className="px-3 py-2 text-left font-medium">Mandate</th>
                    <th className="px-3 py-2 text-left font-medium">Ends</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => {
                    const endsIn = differenceInCalendarDays(parseISO(r.sip.endDate), today)
                    return (
                      <tr
                        key={r.sip.id}
                        className="cursor-pointer border-t hover:bg-muted/40"
                        tabIndex={0}
                        onClick={() => setOpenId(r.sip.id)}
                        onKeyDown={(e) => e.key === 'Enter' && setOpenId(r.sip.id)}
                      >
                        <td className="px-3 py-2 align-top font-medium">{r.client}</td>
                        <td className="max-w-52 px-3 py-2 align-top">
                          <span className="block truncate">{r.fund}</span>
                          <span className="text-xs text-muted-foreground">{ordinal(r.sip.day)} of each month</span>
                        </td>
                        <td className="px-3 py-2 text-right align-top whitespace-nowrap tabular-nums">
                          <span className="font-semibold">{formatINR(r.sip.amount)}</span>
                          {r.sip.stepUpPct > 0 && <span className="block text-xs text-muted-foreground">+{r.sip.stepUpPct}% a year</span>}
                        </td>
                        <td className="px-3 py-2 align-top whitespace-nowrap tabular-nums">
                          {r.sip.status === 'paused' ? (
                            <Badge variant="secondary" className="text-xs">
                              Paused till {format(parseISO(r.sip.pausedUntil!), 'd MMM')}
                            </Badge>
                          ) : r.next ? (
                            <>
                              {format(r.next, 'd MMM')}
                              <span className="block text-xs text-muted-foreground">
                                {isSameDay(r.next, today) ? 'Today' : `In ${differenceInCalendarDays(r.next, today)} days`}
                              </span>
                            </>
                          ) : (
                            '–'
                          )}
                        </td>
                        <td className="px-3 py-2 align-top whitespace-nowrap">
                          {r.last ? (
                            <>
                              <Badge variant="secondary" className={cn('text-xs', DEBIT_TONE[r.last.status])}>
                                {DEBIT_LABEL[r.last.status]}
                                {r.last.status === 'failed' && r.sip.failedInRow > 1 ? ` ×${r.sip.failedInRow}` : ''}
                              </Badge>
                              <span className="block text-xs text-muted-foreground tabular-nums">{format(parseISO(r.last.date), 'd MMM')}</span>
                            </>
                          ) : (
                            <span className="text-xs text-muted-foreground">None yet</span>
                          )}
                        </td>
                        <td className="px-3 py-2 align-top text-xs whitespace-nowrap" title={`${r.sip.mandate.bank} ••${r.sip.mandate.last4}`}>
                          {r.sip.mandate.status === 'expiring' ? (
                            <span className="text-caution-1000">Expires {format(parseISO(r.sip.mandate.expires), 'd MMM')}</span>
                          ) : (
                            <span className="text-muted-foreground">Active</span>
                          )}
                        </td>
                        <td className={cn('px-3 py-2 align-top text-xs whitespace-nowrap tabular-nums', endsIn <= 90 ? 'text-caution-1000' : 'text-muted-foreground')}>
                          {format(parseISO(r.sip.endDate), 'MMM yyyy')}
                          {endsIn <= 90 && <span className="block">In {endsIn} days</span>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
          {sips && (
            <p className="text-xs text-muted-foreground">
              {filtered.length} of {rows.length} SIPs · {formatCompactINR(filtered.reduce((s, r) => s + r.sip.amount, 0))} a month
            </p>
          )}
        </section>
      </div>

      <SipSheet row={opened ?? null} onClose={() => setOpenId(null)} />
    </div>
  )
}

/** Month grid of debit days: the total due each day, coloured by outcome. */
function MonthDebits({
  month,
  today,
  byDay,
  selected,
  onPick,
}: {
  month: Date
  today: Date
  byDay: Map<string, SipDebit[]>
  selected: Date | null
  onPick: (d: Date) => void
}) {
  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(month), WEEK), end: endOfWeek(endOfMonth(month), WEEK) })
  return (
    <div>
      <div className="grid grid-cols-7 text-center text-xs text-muted-foreground">
        {days.slice(0, 7).map((d) => (
          <span key={d.toISOString()} className="py-1">
            {format(d, 'EEEEE')}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const list = byDay.get(format(d, 'yyyy-MM-dd')) ?? []
          const inMonth = isSameMonth(d, month)
          const total = list.reduce((s, x) => s + (x.status === 'skipped' ? 0 : x.sip.amount), 0)
          const failed = list.filter((x) => x.status === 'failed').length
          const allDone = list.length > 0 && list.every((x) => x.status === 'success' || x.status === 'skipped')
          const isSel = selected && isSameDay(selected, d)
          const isToday = isSameDay(d, today)
          return (
            <button
              key={d.toISOString()}
              type="button"
              disabled={!inMonth || list.length === 0}
              onClick={() => onPick(d)}
              title={list.length ? `${list.length} SIPs · ${formatINR(total)}` : undefined}
              className={cn(
                'flex h-16 flex-col items-center justify-start rounded-md border border-transparent pt-1 text-xs tabular-nums',
                !inMonth && 'invisible',
                list.length > 0 && 'cursor-pointer bg-muted/50 hover:border-brand-300',
                list.length > 0 && !allDone && d >= today && 'bg-brand-50',
                isSel && 'border-primary bg-brand-100',
              )}
            >
              <span className={cn('flex size-5 items-center justify-center rounded-full', isToday && 'bg-primary text-primary-foreground')}>{format(d, 'd')}</span>
              {list.length > 0 && (
                <>
                  <span className="mt-0.5 text-xs leading-tight font-semibold">{formatCompactINR(total).replace('₹', '')}</span>
                  <span className="flex items-center gap-0.5">
                    {failed > 0 ? (
                      <span className="size-1.5 rounded-full bg-destructive" />
                    ) : (
                      <span className={cn('size-1.5 rounded-full', d < today ? 'bg-positive-700' : 'bg-brand-500')} />
                    )}
                    <span className="text-xs leading-tight text-muted-foreground">{list.length}</span>
                  </span>
                </>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Kpi({ label, value, sub, loading, tone, onClick }: { label: string; value: string; sub: string; loading: boolean; tone?: 'bad' | 'warn'; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={cn('flex flex-col items-start gap-1 rounded-lg border bg-card p-4 text-left', onClick && 'transition-colors hover:bg-muted/50')}
    >
      <span className="text-xs text-muted-foreground">{label}</span>
      {loading ? (
        <Skeleton className="h-7 w-16" />
      ) : (
        <span className={cn('text-2xl font-semibold tabular-nums', tone === 'bad' && 'text-destructive', tone === 'warn' && 'text-caution-1000')}>{value}</span>
      )}
      <span className="text-xs text-muted-foreground">{sub}</span>
    </Tag>
  )
}

