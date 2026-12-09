import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { differenceInCalendarDays, format, formatDistanceToNowStrict, parseISO } from 'date-fns'
import { CalendarClock, ChevronDown, Plus, Search, UserCheck } from 'lucide-react'
import { KpiCard } from '@/components/shared/KpiCard'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useNow } from '@/hooks/useNow'
import { formatCompactINR, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import { LEAD_SOURCE_LABEL, LEAD_STAGE_LABEL, type Client, type LeadStage } from '@/types/client'
import { AddLeadDialog } from './AddLeadDialog'
import { CustomerAvatar } from './CustomerBits'
import { LeadSheet } from './LeadSheet'
import { useCustomers } from './useCustomers'

const COLUMNS: { stage: LeadStage; hint: string }[] = [
  { stage: 'new', hint: 'Added; not spoken to yet' },
  { stage: 'contacted', hint: 'Spoken to; app invite sent' },
  { stage: 'meeting', hint: 'A meeting is set or done' },
]

export function LeadsBoard() {
  const now = useNow()
  const { customers, error, reload } = useCustomers()
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(params.get('add') === '1')
  const [q, setQ] = useState('')
  const [showLost, setShowLost] = useState(false)
  const openId = params.get('lead')

  const all = useMemo(() => customers ?? [], [customers])
  const byName = (id?: string) => all.find((c) => c.id === id)?.name
  const match = (c: Client) => !q.trim() || c.name.toLowerCase().includes(q.trim().toLowerCase()) || c.mobile.includes(q.replace(/\D/g, '') || '—')
  const leads = all.filter((c) => c.stage === 'lead' && c.lead && match(c))
  const open = leads.filter((c) => c.lead!.stage !== 'lost')
  const lost = leads.filter((c) => c.lead!.stage === 'lost')
  // Leads the RM added who verified their mobile in the last 60 days
  const joined = all.filter((c) => c.stage !== 'lead' && c.assignedBy === 'self' && c.joinedAt && differenceInCalendarDays(now, parseISO(c.joinedAt)) <= 60 && match(c))
  const dueToday = open.filter((c) => c.lead!.nextActionDate && differenceInCalendarDays(parseISO(c.lead!.nextActionDate), now) <= 0)
  const allLost = all.filter((c) => c.stage === 'lead' && c.lead?.stage === 'lost').length
  const conversion = joined.length + allLost ? (joined.length / (joined.length + allLost)) * 100 : 0
  const opened = openId ? all.find((c) => c.id === openId) : undefined

  const setOpen = (id: string | null) => {
    const next = new URLSearchParams(params)
    if (id) next.set('lead', id)
    else next.delete('lead')
    next.delete('add')
    setParams(next, { replace: true })
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or mobile" className="pl-8" aria-label="Search leads" />
        </div>
        <Button className="ml-auto" onClick={() => setAdding(true)}>
          <Plus />
          Add lead
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Open leads" value={String(open.length)} sub={`${formatCompactINR(open.reduce((s, c) => s + (c.approxNetWorth ?? 0), 0))} rough net worth`} loading={!customers} />
        <KpiCard label="Next steps due" value={String(dueToday.length)} sub="Today or overdue" tone={dueToday.length ? 'warn' : undefined} loading={!customers} />
        <KpiCard label="Joined the app" value={String(joined.length)} sub="In the last 60 days" tone="good" loading={!customers} />
        <KpiCard label="Conversion" value={formatPct(conversion, 0)} sub="Joined, out of joined and lost" loading={!customers} />
      </div>

      {error ? (
        <div className="rounded-lg border p-8 text-center text-sm">
          <p>Couldn’t load your leads.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={reload}>
            Try again
          </Button>
        </div>
      ) : !customers ? (
        <div className="grid gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-72" />
          ))}
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((col) => {
            const items = open.filter((c) => c.lead!.stage === col.stage).sort((a, b) => (a.lead!.nextActionDate ?? '9').localeCompare(b.lead!.nextActionDate ?? '9'))
            return (
              <section key={col.stage} className="rounded-xl bg-muted/50 p-3" aria-label={LEAD_STAGE_LABEL[col.stage]}>
                <header className="mb-2 flex items-baseline justify-between gap-2 px-1">
                  <h2 className="text-sm font-medium">
                    {LEAD_STAGE_LABEL[col.stage]} <span className="text-muted-foreground tabular-nums">{items.length}</span>
                  </h2>
                  <span className="text-xs text-muted-foreground">{col.hint}</span>
                </header>
                {items.length === 0 ? (
                  <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">No leads here</p>
                ) : (
                  <ul className="space-y-2">
                    {items.map((c) => (
                      <li key={c.id}>
                        <LeadCard c={c} now={now} referrer={byName(c.referredBy)} onOpen={() => setOpen(c.id)} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )
          })}

          <section className="rounded-xl border border-positive-700/30 bg-positive-100/40 p-3" aria-label="Joined the app">
            <header className="mb-2 flex items-baseline justify-between gap-2 px-1">
              <h2 className="text-sm font-medium">
                Joined the app <span className="text-muted-foreground tabular-nums">{joined.length}</span>
              </h2>
              <span className="text-xs text-muted-foreground">Mobile verified</span>
            </header>
            {joined.length === 0 ? (
              <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">Leads move here once they verify their mobile.</p>
            ) : (
              <ul className="space-y-2">
                {joined.map((c) => (
                  <li key={c.id}>
                    <Link to={`/customers/clients/${c.id}`} className="block rounded-lg border bg-card p-3 hover:bg-muted/50">
                      <span className="flex items-center gap-2">
                        <CustomerAvatar name={c.name} className="size-7" />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.name}</span>
                        <UserCheck className="size-4 text-positive-800" />
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        Joined {formatDistanceToNowStrict(parseISO(c.joinedAt!), { addSuffix: true })} · {c.stage === 'client' ? 'Invested' : 'Not invested yet'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {customers && lost.length > 0 && (
        <section>
          <button type="button" onClick={() => setShowLost((s) => !s)} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ChevronDown className={cn('size-4 transition-transform', !showLost && '-rotate-90')} />
            Lost ({lost.length})
          </button>
          {showLost && (
            <ul className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {lost.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => setOpen(c.id)} className="w-full rounded-lg border p-3 text-left hover:bg-muted/50">
                    <span className="block text-sm font-medium">{c.name}</span>
                    <span className="block text-xs text-muted-foreground">{c.lead!.lostReason ?? 'No reason given'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <AddLeadDialog
        open={adding}
        onOpenChange={(o) => {
          setAdding(o)
          if (!o && params.get('add')) setOpen(null)
        }}
      />
      <LeadSheet lead={opened?.stage === 'lead' ? opened : null} onClose={() => setOpen(null)} />
    </div>
  )
}

function LeadCard({ c, now, referrer, onOpen }: { c: Client; now: Date; referrer?: string; onOpen: () => void }) {
  const l = c.lead!
  const due = l.nextActionDate ? differenceInCalendarDays(parseISO(l.nextActionDate), now) : null
  const inStage = differenceInCalendarDays(now, parseISO(l.stageSince))
  return (
    <button type="button" onClick={onOpen} className="w-full rounded-lg border bg-card p-3 text-left shadow-xs transition-colors hover:bg-muted/40">
      <span className="flex items-center gap-2">
        <CustomerAvatar name={c.name} className="size-7" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.name}</span>
        <span className="text-xs font-medium tabular-nums">{c.approxNetWorth ? formatCompactINR(c.approxNetWorth) : ''}</span>
      </span>
      <span className="mt-1.5 block truncate text-xs text-muted-foreground">{referrer ? `Referred by ${referrer}` : LEAD_SOURCE_LABEL[l.source]}</span>
      {l.nextAction && (
        <span className={cn('mt-2 flex items-center gap-1.5 text-xs', due !== null && due < 0 ? 'text-destructive' : due === 0 ? 'text-caution-1000' : 'text-foreground')}>
          <CalendarClock className="size-3.5 shrink-0" />
          <span className="min-w-0 truncate">
            {l.nextAction}
            {l.nextActionDate && ` · ${due === 0 ? 'today' : due === 1 ? 'tomorrow' : due! < 0 ? `${-due!} days late` : format(parseISO(l.nextActionDate), 'd MMM')}`}
          </span>
        </span>
      )}
      <span className="mt-2 flex justify-between text-xs text-muted-foreground">
        <span>{l.inviteSentAt ? 'App invite sent' : 'No invite yet'}</span>
        <span>{inStage === 0 ? 'Today' : `${inStage}d in stage`}</span>
      </span>
    </button>
  )
}
