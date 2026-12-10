import { useState } from 'react'
import { Link } from 'react-router-dom'
import { differenceInCalendarDays, differenceInMinutes, format } from 'date-fns'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { EmptyState, ErrorState, FilterChips, HomeSection, RowsSkeleton } from './bits'
import { FEED_DAYS, UPDATE_KIND_LABEL, UPDATE_KIND_ORDER, type ClientUpdate, type UpdateKind, type UpdateTone } from './clientUpdates'

const TONE_DOT: Record<UpdateTone, string> = {
  good: 'bg-positive-700',
  warn: 'bg-caution-600',
  risk: 'bg-negative-700',
  info: 'bg-brand-600',
}

const FIRST_ROWS = 8

/** "Just now", "25 min ago", "3 h ago", "Yesterday", "4 days ago", then the date */
function agoText(at: Date, now: Date) {
  const mins = differenceInMinutes(now, at)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins} min ago`
  if (mins < 12 * 60) return `${Math.floor(mins / 60)} h ago`
  const days = differenceInCalendarDays(now, at)
  if (days === 0) return `Today, ${format(at, 'h:mm a')}`
  if (days === 1) return 'Yesterday'
  return days <= 6 ? `${days} days ago` : format(at, 'd MMM')
}

export function UpdatesSection({ updates, error, onRetry, now, className }: { updates: ClientUpdate[] | null; error: boolean; onRetry: () => void; now: Date; className?: string }) {
  const [kind, setKind] = useState<UpdateKind | 'all'>('all')
  const [showAll, setShowAll] = useState(false)
  const list = (updates ?? []).filter((u) => kind === 'all' || u.kind === kind)
  const shown = showAll ? list : list.slice(0, FIRST_ROWS)

  return (
    <HomeSection className={className} id="home-updates" title="Client updates" count={updates ? updates.length : null} description={`What your clients did in the app and with their money, last ${FEED_DAYS} days, newest first`}>
      {error && !updates ? (
        <ErrorState what="client updates" onRetry={onRetry} />
      ) : !updates ? (
        <RowsSkeleton rows={5} />
      ) : updates.length === 0 ? (
        <EmptyState>Nothing new from your clients in the last {FEED_DAYS} days.</EmptyState>
      ) : (
        <>
          <div className="mb-2">
            <FilterChips label="Filter updates" value={kind} onChange={(k) => { setKind(k); setShowAll(false) }} allCount={updates.length} options={UPDATE_KIND_ORDER.map((k) => ({ id: k, label: UPDATE_KIND_LABEL[k], count: updates.filter((u) => u.kind === k).length }))} />
          </div>
          {list.length === 0 ? (
            <EmptyState>No updates of this kind.</EmptyState>
          ) : (
            <ul className="divide-y">
              {shown.map((u) => (
                <UpdateRow key={u.id} u={u} now={now} />
              ))}
            </ul>
          )}
          {list.length > FIRST_ROWS && (
            <Button variant="link" size="sm" className="mt-2 h-auto px-0" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Show fewer' : `Show all ${list.length}`}
            </Button>
          )}
        </>
      )}
    </HomeSection>
  )
}

function UpdateRow({ u, now }: { u: ClientUpdate; now: Date }) {
  const ago = agoText(u.at, now)
  return (
    <li className="flex gap-3 py-3 first:pt-1 last:pb-1">
      <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', TONE_DOT[u.tone])} aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="min-w-0 text-sm">
            <Link to={`/customers/clients/${u.client.id}`} className="font-medium text-brand-800 hover:underline">
              {u.client.name}
            </Link>{' '}
            <span className="text-muted-foreground">·</span> {u.title}
          </p>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{ago}</span>
        </div>
        {u.detail && <p className="mt-0.5 text-xs text-muted-foreground">{u.detail}</p>}
        {u.flow && (
          <ol className="mt-1.5 flex flex-wrap items-center gap-1 text-xs" aria-label="Steps">
            {u.flow.steps.map((st, i) => (
              <li key={st} className="flex items-center gap-1">
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5',
                    i < u.flow!.at && 'bg-positive-100 text-positive-900',
                    i === u.flow!.at && 'bg-caution-100 font-medium text-caution-1000 ring-1 ring-caution-600',
                    i > u.flow!.at && 'bg-muted text-muted-foreground',
                  )}
                >
                  {st}
                </span>
                {i < u.flow!.steps.length - 1 && <span className="text-muted-foreground" aria-hidden>›</span>}
              </li>
            ))}
          </ol>
        )}
        <Link to={u.to} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-brand-800 hover:underline">
          {u.cta}
          <ArrowRight className="size-3" />
        </Link>
      </div>
    </li>
  )
}
