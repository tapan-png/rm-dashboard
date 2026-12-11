import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ArrowDown, ArrowUp, BookOpen, Minus } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { initials } from '@/lib/format'
import { cn } from '@/lib/utils'
import { CLASS_VIEWS, HOUSE_VIEW_HISTORY, IC_MEMBERS, type ClassView, type SubView } from '@/mocks/houseView'
import { resourceById, RESOURCE_TYPE_LABEL } from '@/mocks/resources'
import { RESEARCH_CLASS_LABEL, type ResearchAssetClass } from '@/types/research'
import { ActionPill, Block, ConvictionMeter, StanceChange, StanceChip, Stars } from './bits'
import { CONVICTION_LABEL, convictionChange } from './stance'
import { picksFor, securityPath } from './universe'

const day = (iso: string) => format(parseISO(iso), 'd MMM yyyy')

export function ByAssetClass({ selected, onSelect }: { selected: ResearchAssetClass; onSelect: (id: ResearchAssetClass) => void }) {
  const cv = CLASS_VIEWS.find((c) => c.id === selected) ?? CLASS_VIEWS[0]
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6" role="tablist" aria-label="Asset classes">
        {CLASS_VIEWS.map((c) => {
          const on = c.id === cv.id
          const changed = c.stance !== c.prevStance || c.conviction !== c.prevConviction
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onSelect(c.id)}
              className={cn('flex flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-colors hover:bg-accent/60', on && 'border-brand-700 bg-accent/60 shadow-[inset_0_0_0_1px_var(--color-brand-700)]')}
            >
              <span className="flex w-full items-center justify-between gap-2 text-sm font-medium">
                {RESEARCH_CLASS_LABEL[c.id]}
                {changed && <span className="size-1.5 rounded-full bg-brand-600" title="Changed this month" />}
              </span>
              <StanceChip stance={c.stance} />
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <ConvictionMeter value={c.conviction} />
                {CONVICTION_LABEL[c.conviction]} conviction
              </span>
            </button>
          )
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <ClassDetail cv={cv} />
        <History selected={cv.id} />
      </div>
    </div>
  )
}

function ClassDetail({ cv }: { cv: ClassView }) {
  const conv = convictionChange(cv.conviction, cv.prevConviction)
  return (
    <Block
      id={`hv-${cv.id}`}
      title={RESEARCH_CLASS_LABEL[cv.id]}
      description={cv.range}
      action={
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-2">
            <StanceChip stance={cv.stance} />
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <ConvictionMeter value={cv.conviction} />
              {CONVICTION_LABEL[cv.conviction]} conviction
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {cv.stance !== cv.prevStance ? <StanceChange stance={cv.stance} prev={cv.prevStance} /> : 'Stance unchanged vs last month'}
            {conv && <span> · conviction {conv}</span>}
          </p>
        </div>
      }
    >
      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">Thesis</p>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {cv.thesis.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>

      <h3 className="mt-6 mb-1 text-sm font-semibold">Sub-categories</h3>
      <ul className="divide-y border-t">
        {cv.subs.map((s) => (
          <SubRow key={s.id} sub={s} />
        ))}
      </ul>
    </Block>
  )
}

function SubRow({ sub }: { sub: SubView }) {
  const member = IC_MEMBERS[sub.ic.by]
  const picks = picksFor(sub, 3)
  const reading = sub.reading.map(resourceById).filter((r) => r !== undefined)
  return (
    <li className="grid gap-x-6 gap-y-3 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold">{sub.name}</span>
          <StanceChip stance={sub.stance} />
          <StanceChange stance={sub.stance} prev={sub.prevStance} />
        </div>
        <p className="text-sm">{sub.view}</p>
        <div>
          <p className="text-xs font-medium text-muted-foreground">Key risks</p>
          <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
            {sub.risks.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
        {picks.length > 0 && (
          <div>
            <p className="text-xs font-medium text-muted-foreground">Billions picks</p>
            <ul className="mt-1 space-y-1">
              {picks.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                  <Link to={securityPath(p)} className="font-medium hover:underline">
                    {p.name}
                  </Link>
                  <ActionPill action={p.action} />
                  <Stars rating={p.rating} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="min-w-0 space-y-3">
        <figure className="border-l-2 border-brand-200 pl-3">
          <figcaption className="flex items-center gap-2 text-xs text-muted-foreground">
            <Avatar className="size-6">
              <AvatarFallback className="text-xs">{initials(member.name)}</AvatarFallback>
            </Avatar>
            <span>
              <span className="font-medium text-foreground">IC comment · {member.name}</span>, {member.role} · {day(sub.ic.date)}
            </span>
          </figcaption>
          <blockquote className="mt-1 text-sm">“{sub.ic.text}”</blockquote>
        </figure>
        {reading.length > 0 && (
          <div>
            <p className="text-xs font-medium text-muted-foreground">Supporting reading</p>
            <ul className="mt-1 space-y-1">
              {reading.map((r) => (
                <li key={r.id} className="flex items-start gap-1.5 text-sm">
                  <BookOpen className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0">
                    <Link to={`/research/resources?open=${r.id}`} className="text-brand-800 hover:underline">
                      {r.title}
                    </Link>
                    <span className="text-xs text-muted-foreground">
                      {' '}
                      · {RESOURCE_TYPE_LABEL[r.type]}, {r.minutes} min
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </li>
  )
}

function History({ selected }: { selected: ResearchAssetClass }) {
  return (
    <Block id="hv-history" title="Version history" description="Every change the IC has made to the house view" className="self-start">
      <ol className="space-y-0">
        {HOUSE_VIEW_HISTORY.map((h, i) => {
          const Icon = h.direction === 'up' ? ArrowUp : h.direction === 'down' ? ArrowDown : Minus
          const mine = h.classId === selected
          return (
            <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
              {i < HOUSE_VIEW_HISTORY.length - 1 && <span className="absolute top-6 bottom-0 left-[11px] w-px bg-border" aria-hidden />}
              <span
                className={cn(
                  'z-10 flex size-6 shrink-0 items-center justify-center rounded-full',
                  h.direction === 'up' ? 'bg-success-muted text-positive-800' : h.direction === 'down' ? 'bg-negative-100/60 text-negative-800' : 'bg-muted text-muted-foreground',
                )}
              >
                <Icon className="size-3.5" aria-label={h.direction === 'up' ? 'Upgrade' : h.direction === 'down' ? 'Downgrade' : 'Change'} />
              </span>
              <div className={cn('min-w-0 text-sm', !mine && 'text-muted-foreground')}>
                <p className={cn(mine && 'font-medium')}>{h.text}</p>
                <p className="text-xs text-muted-foreground">
                  {format(parseISO(h.date), 'd MMM yyyy')} · {RESEARCH_CLASS_LABEL[h.classId]} · {IC_MEMBERS[h.by].name}
                </p>
              </div>
            </li>
          )
        })}
      </ol>
    </Block>
  )
}
