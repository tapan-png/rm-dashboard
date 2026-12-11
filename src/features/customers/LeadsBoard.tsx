import { useMemo, useState, type DragEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { differenceInCalendarDays, format, formatDistanceToNowStrict, parseISO } from 'date-fns'
import { ArrowRightLeft, Ban, CalendarClock, ChevronDown, Plus, Search, UserCheck } from 'lucide-react'
import { toast } from 'sonner'
import { updateLead } from '@/api/customers'
import { KpiCard } from '@/components/shared/KpiCard'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useNow } from '@/hooks/useNow'
import { formatCompactINR, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import { LEAD_SOURCE_LABEL, LEAD_STAGE_LABEL, type Client, type LeadStage } from '@/types/client'
import { AddLeadDialog } from './AddLeadDialog'
import { CustomerAvatar } from './CustomerBits'
import { LeadSheet } from './LeadSheet'
import { LostReasonDialog } from './LostReasonDialog'
import { useCustomers } from './useCustomers'

const COLUMNS: { stage: LeadStage; hint: string }[] = [
  { stage: 'new', hint: 'Added; not spoken to yet' },
  { stage: 'contacted', hint: 'Spoken to; app invite sent' },
  { stage: 'meeting', hint: 'A meeting is set or done' },
]

/** Where a dragged card can land. "joined" only happens when the lead verifies their mobile, so it refuses drops. */
type DropTarget = LeadStage | 'joined'
const HINT_ID = 'lead-move-hint'

export function LeadsBoard() {
  const now = useNow()
  const { customers, error, reload } = useCustomers()
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(params.get('add') === '1')
  const [q, setQ] = useState('')
  const [showLost, setShowLost] = useState(false)
  const openId = params.get('lead')
  const [dragId, setDragId] = useState<string | null>(null)
  const [over, setOver] = useState<DropTarget | null>(null)
  /** Moves shown straight away while the save runs; each applies only while the saved stage is still `from` */
  const [pending, setPending] = useState<Record<string, { from: LeadStage; to: LeadStage }>>({})
  const [losing, setLosing] = useState<Client | null>(null)

  const all = useMemo(() => customers ?? [], [customers])
  const byName = (id?: string) => all.find((c) => c.id === id)?.name
  const match = (c: Client) => !q.trim() || c.name.toLowerCase().includes(q.trim().toLowerCase()) || c.mobile.includes(q.replace(/\D/g, '') || '—')
  const stageOf = (c: Client): LeadStage => {
    const p = pending[c.id]
    return p && c.lead!.stage === p.from ? p.to : c.lead!.stage
  }
  const leads = all.filter((c) => c.stage === 'lead' && c.lead && match(c))
  const open = leads.filter((c) => stageOf(c) !== 'lost')
  const lost = leads.filter((c) => stageOf(c) === 'lost')
  const dragged = dragId ? leads.find((c) => c.id === dragId) : undefined
  // Leads the RM added who verified their mobile in the last 60 days
  const joined = all.filter((c) => c.stage !== 'lead' && c.assignedBy === 'self' && c.joinedAt && differenceInCalendarDays(now, parseISO(c.joinedAt)) <= 60 && match(c))
  const dueToday = open.filter((c) => c.lead!.nextActionDate && differenceInCalendarDays(parseISO(c.lead!.nextActionDate), now) <= 0)
  const allLost = all.filter((c) => c.stage === 'lead' && c.lead && stageOf(c) === 'lost').length
  const conversion = joined.length + allLost ? (joined.length / (joined.length + allLost)) * 100 : 0
  const opened = openId ? all.find((c) => c.id === openId) : undefined

  const setOpen = (id: string | null) => {
    const next = new URLSearchParams(params)
    if (id) next.set('lead', id)
    else next.delete('lead')
    next.delete('add')
    setParams(next, { replace: true })
  }

  const dropPending = (id: string) =>
    setPending((p) => {
      const next = { ...p }
      delete next[id]
      return next
    })

  const commit = async (c: Client, to: LeadStage, lostReason?: string) => {
    const from = c.lead!.stage
    setPending((p) => ({ ...p, [c.id]: { from, to } }))
    try {
      await updateLead(c.id, { stage: to, lostReason: to === 'lost' ? lostReason : undefined })
      toast.success(to === 'lost' ? `${c.name} marked as lost.` : `${c.name} moved to ${LEAD_STAGE_LABEL[to]}.`)
      // The reloaded list carries the new stage by now; the optimistic entry is no longer needed
      window.setTimeout(() => dropPending(c.id), 2000)
    } catch {
      dropPending(c.id)
      toast.error(`Couldn’t move ${c.name}. Try again.`)
    }
  }

  /** Every move goes through here, from a drop or from a card's Move menu */
  const moveTo = (c: Client, target: DropTarget) => {
    if (target === 'joined') {
      toast.error(`${c.name.split(' ')[0]} can’t be moved to Joined the app`, {
        description: 'Leads join only when they verify their mobile in the Billions app. Open the lead to resend the app invite.',
      })
      return
    }
    if (target === stageOf(c)) return
    if (target === 'lost') setLosing(c)
    else void commit(c, target)
  }

  /** Drag-and-drop handlers for a column or the Lost area */
  const dropZone = (target: DropTarget) => ({
    onDragOver: (e: DragEvent<HTMLElement>) => {
      if (!dragged) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      if (over !== target) setOver(target)
    },
    onDragLeave: (e: DragEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((o) => (o === target ? null : o))
    },
    onDrop: (e: DragEvent<HTMLElement>) => {
      e.preventDefault()
      const c = leads.find((x) => x.id === (e.dataTransfer.getData('text/plain') || dragId))
      setDragId(null)
      setOver(null)
      if (c) moveTo(c, target)
    },
  })
  /** Highlight for the zone under the dragged card: a move, a refusal, or nothing (its own column) */
  const zoneState = (target: DropTarget): 'ok' | 'blocked' | null =>
    !dragged || over !== target || target === stageOf(dragged) ? null : target === 'joined' ? 'blocked' : 'ok'

  const cardProps = (c: Client) => ({
    dragging: dragId === c.id,
    onDragStart: (e: DragEvent<HTMLElement>) => {
      e.dataTransfer.setData('text/plain', c.id)
      e.dataTransfer.effectAllowed = 'move'
      setDragId(c.id)
    },
    onDragEnd: () => {
      setDragId(null)
      setOver(null)
    },
    stage: stageOf(c),
    onMove: (t: DropTarget) => moveTo(c, t),
  })

  return (
    <div className="space-y-5">
      <p id={HINT_ID} className="sr-only">
        Drag a lead to another column to change its stage, or use its Move menu.
      </p>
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
            const items = open.filter((c) => stageOf(c) === col.stage).sort((a, b) => (a.lead!.nextActionDate ?? '9').localeCompare(b.lead!.nextActionDate ?? '9'))
            const zs = zoneState(col.stage)
            return (
              <section
                key={col.stage}
                {...dropZone(col.stage)}
                className={cn('rounded-xl border p-3 transition-colors', zs === 'ok' && 'border-primary bg-brand-50/60 ring-2 ring-primary/30')}
                aria-label={LEAD_STAGE_LABEL[col.stage]}
              >
                <header className="mb-2 flex items-baseline justify-between gap-2 px-1">
                  <h2 className="text-sm font-medium">
                    {LEAD_STAGE_LABEL[col.stage]} <span className="text-muted-foreground tabular-nums">{items.length}</span>
                  </h2>
                  <span className="text-xs text-muted-foreground">{col.hint}</span>
                </header>
                {zs === 'ok' && <DropPlaceholder text={`Drop to move ${dragged!.name.split(' ')[0]} to ${LEAD_STAGE_LABEL[col.stage]}`} />}
                {items.length === 0 ? (
                  zs !== 'ok' && <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">No leads here</p>
                ) : (
                  <ul className="space-y-2">
                    {items.map((c) => (
                      <li key={c.id}>
                        <LeadCard c={c} now={now} referrer={byName(c.referredBy)} onOpen={() => setOpen(c.id)} {...cardProps(c)} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )
          })}

          <section
            {...dropZone('joined')}
            className={cn('rounded-xl border border-positive-700/30 p-3 transition-colors', zoneState('joined') === 'blocked' && 'border-destructive bg-destructive/5 ring-2 ring-destructive/20')}
            aria-label="Joined the app"
          >
            <header className="mb-2 flex items-baseline justify-between gap-2 px-1">
              <h2 className="text-sm font-medium">
                Joined the app <span className="text-muted-foreground tabular-nums">{joined.length}</span>
              </h2>
              <span className="text-xs text-muted-foreground">Mobile verified</span>
            </header>
            {zoneState('joined') === 'blocked' && (
              <p className="mb-2 flex items-start gap-1.5 rounded-lg border border-dashed border-destructive px-3 py-3 text-xs text-destructive">
                <Ban className="mt-0.5 size-3.5 shrink-0" />
                Leads join only by verifying their mobile in the app, so they can’t be moved here.
              </p>
            )}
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

      {customers && (lost.length > 0 || (dragged && stageOf(dragged) !== 'lost')) && (
        <section {...dropZone('lost')} aria-label="Lost" className={cn('rounded-xl p-1 transition-colors', zoneState('lost') === 'ok' && 'bg-muted/60 ring-2 ring-primary/30')}>
          <button type="button" onClick={() => setShowLost((s) => !s)} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground" aria-expanded={showLost}>
            <ChevronDown className={cn('size-4 transition-transform', !showLost && '-rotate-90')} />
            Lost ({lost.length})
          </button>
          {dragged && stageOf(dragged) !== 'lost' && (
            <DropPlaceholder className="mt-2" text={zoneState('lost') === 'ok' ? `Drop to mark ${dragged.name.split(' ')[0]} as lost; you’ll be asked why` : 'Drag here to mark as lost'} />
          )}
          {showLost && lost.length > 0 && (
            <ul className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {lost.map((c) => (
                <li key={c.id}>
                  <LostCard c={c} onOpen={() => setOpen(c.id)} {...cardProps(c)} />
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
      <LostReasonDialog
        lead={losing}
        onCancel={() => setLosing(null)}
        onConfirm={async (reason) => {
          const c = losing!
          setLosing(null)
          await commit(c, 'lost', reason)
        }}
      />
      <LeadSheet lead={opened?.stage === 'lead' ? opened : null} onClose={() => setOpen(null)} />
    </div>
  )
}

function DropPlaceholder({ text, className }: { text: string; className?: string }) {
  return <p className={cn('mb-2 rounded-lg border-2 border-dashed border-primary/60 bg-card px-3 py-4 text-center text-xs font-medium text-brand-800', className)}>{text}</p>
}

interface DragProps {
  dragging: boolean
  onDragStart: (e: DragEvent<HTMLElement>) => void
  onDragEnd: () => void
  stage: LeadStage
  onMove: (t: DropTarget) => void
}

/** Keyboard and screen-reader way to change stage, same rules as a drop */
function MoveMenu({ name, stage, onMove }: { name: string; stage: LeadStage; onMove: (t: DropTarget) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-7 text-muted-foreground" aria-label={`Move ${name} to another stage`}>
          <ArrowRightLeft className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Move to</DropdownMenuLabel>
        {COLUMNS.filter((col) => col.stage !== stage).map((col) => (
          <DropdownMenuItem key={col.stage} onSelect={() => onMove(col.stage)}>
            {LEAD_STAGE_LABEL[col.stage]}
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem disabled>Joined the app · needs mobile verification</DropdownMenuItem>
        {stage !== 'lost' && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onMove('lost')}>Lost…</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function LostCard({ c, onOpen, dragging, onDragStart, onDragEnd, stage, onMove }: { c: Client; onOpen: () => void } & DragProps) {
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={cn('relative cursor-grab rounded-lg border bg-card active:cursor-grabbing', dragging && 'border-dashed opacity-40')}
    >
      <button type="button" onClick={onOpen} aria-describedby={HINT_ID} className="w-full rounded-lg p-3 pr-10 text-left hover:bg-muted/50">
        <span className="block text-sm font-medium">{c.name}</span>
        <span className="block text-xs text-muted-foreground">{c.lead!.lostReason ?? 'No reason given'}</span>
      </button>
      <span className="absolute top-2 right-2">
        <MoveMenu name={c.name} stage={stage} onMove={onMove} />
      </span>
    </div>
  )
}

function LeadCard({ c, now, referrer, onOpen, dragging, onDragStart, onDragEnd, stage, onMove }: { c: Client; now: Date; referrer?: string; onOpen: () => void } & DragProps) {
  const l = c.lead!
  const due = l.nextActionDate ? differenceInCalendarDays(parseISO(l.nextActionDate), now) : null
  const inStage = differenceInCalendarDays(now, parseISO(l.stageSince))
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={cn('relative cursor-grab rounded-lg border bg-card shadow-xs transition-opacity active:cursor-grabbing', dragging && 'border-dashed opacity-40')}
    >
      <button type="button" onClick={onOpen} aria-describedby={HINT_ID} className="w-full rounded-lg p-3 text-left transition-colors hover:bg-muted/40">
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
        <span className="mt-2 block pr-8 text-xs text-muted-foreground">
          {l.inviteSentAt ? 'App invite sent' : 'No invite yet'} · {stage !== l.stage || inStage === 0 ? 'today' : `${inStage}d in stage`}
        </span>
      </button>
      <span className="absolute right-1.5 bottom-1.5">
        <MoveMenu name={c.name} stage={stage} onMove={onMove} />
      </span>
    </div>
  )
}
