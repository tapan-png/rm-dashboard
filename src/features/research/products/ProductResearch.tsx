import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BadgeCheck, DoorOpen, Search, SearchX, Trophy, X } from 'lucide-react'
import { getSecurities } from '@/api/research'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { RESEARCH_ACTIONS, type Security } from '@/types/research'
import { ActionPill, Signed } from './bits'
import { hasNoExitLoad } from './securityData'
import { HowWeScore } from './HowWeScore'
import { categoriesForPage, inPage, type ResearchPage } from './researchPages'
import { SecurityTable } from './SecurityTable'

const RATINGS = [
  { id: 'all', label: 'Any rating' },
  { id: '5', label: '5 stars' },
  { id: '4', label: '4 stars and up' },
  { id: '3', label: '3 stars and up' },
]

/** Research › Products › one asset type: category chips, then every security in the category, ranked */
export function ProductResearch({ page }: { page: ResearchPage }) {
  const [all, setAll] = useState<Security[] | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [params, setParams] = useSearchParams()

  useEffect(() => {
    let live = true
    getSecurities(page.assetType)
      .then((list) => live && setAll(list.filter(inPage(page))))
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [page, attempt])

  const categories = useMemo(() => categoriesForPage(page), [page])
  const cat = categories.find((c) => c.name === params.get('cat'))?.name ?? categories[0]?.name ?? ''
  const q = params.get('q') ?? ''
  const rating = params.get('rating') ?? 'all'
  const action = params.get('action') ?? 'all'
  const onlyPicks = params.get('picks') === '1'
  const onlyTop = params.get('top') === '1'
  const onlyFree = params.get('noexit') === '1'

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (!value || value === 'all' || value === '0') next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }
  const clearFilters = () => setParams(cat === categories[0]?.name ? {} : { cat }, { replace: true })
  const filtered = !!(q || rating !== 'all' || action !== 'all' || onlyPicks || onlyTop || onlyFree)

  const inCat = useMemo(() => (all ?? []).filter((s) => s.category === cat).sort((a, b) => a.rank - b.rank), [all, cat])
  const rows = useMemo(() => {
    const query = q.trim().toLowerCase()
    return inCat.filter((s) => {
      if (query && !`${s.name} ${s.house} ${s.ticker ?? ''}`.toLowerCase().includes(query)) return false
      if (rating !== 'all' && s.rating < +rating) return false
      if (action !== 'all' && s.action !== action) return false
      if (onlyPicks && !s.recommended) return false
      if (onlyTop && s.rank > 20) return false
      if (onlyFree && !hasNoExitLoad(s)) return false
      return true
    })
  }, [inCat, q, rating, action, onlyPicks, onlyTop, onlyFree])

  const picks = inCat.filter((s) => s.recommended).slice(0, 5)
  const lead = inCat[0]
  const avg = lead?.categoryAvg

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader title={page.title} description={page.blurb} />

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Categories">
        {categories.map((c) => (
          <button
            key={c.name}
            type="button"
            role="tab"
            aria-selected={c.name === cat}
            onClick={() => set('cat', c.name === categories[0].name ? null : c.name)}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors',
              c.name === cat ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-ink-700 hover:bg-muted',
            )}
          >
            {c.name}
            <span className={cn('text-xs tabular-nums', c.name === cat ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{c.count}</span>
          </button>
        ))}
      </div>

      {error ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border py-16 text-center">
          <p className="text-sm font-medium">Couldn’t load research</p>
          <p className="text-sm text-muted-foreground">Check your connection and try again.</p>
          <Button
            variant="outline"
            onClick={() => {
              setError(false)
              setAll(null)
              setAttempt((a) => a + 1)
            }}
          >
            Try again
          </Button>
        </div>
      ) : !all ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading research">
          <Skeleton className="h-24" />
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-96" />
        </div>
      ) : (
        <>
          {/* Category at a glance */}
          <section className="grid gap-x-6 gap-y-4 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-[auto_auto_1fr]">
            <div>
              <h2 className="text-base font-medium">{cat}</h2>
              <p className="text-xs text-muted-foreground">
                {inCat.length} {page.noun} · benchmark {lead?.benchmark ?? '–'}
              </p>
            </div>
            {avg && (
              <dl className="flex gap-6">
                {(
                  [
                    ['1Y', avg.y1],
                    ['3Y', avg.y3],
                    ['5Y', avg.y5],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-muted-foreground">{page.irr ? `${k} IRR` : `${k} average`}</dt>
                    <dd className="text-base font-semibold">
                      <Signed value={v} />
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="min-w-0 sm:col-span-2 lg:col-span-1">
              <p className="mb-1.5 flex items-center gap-1 text-xs text-muted-foreground">
                <BadgeCheck className="size-3.5 text-brand-800" aria-hidden />
                Billions picks
              </p>
              {picks.length ? (
                <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {picks.map((s) => (
                    <li key={s.id} className="flex items-center gap-1.5 text-sm">
                      <span className="text-xs text-muted-foreground tabular-nums">#{s.rank}</span>
                      <Link to={`/research/security/${s.id}`} className="font-medium hover:underline">
                        {s.name}
                      </Link>
                      <ActionPill action={s.action} />
                      {hasNoExitLoad(s) && <span className="rounded-full bg-positive-100 px-2 py-px text-xs font-medium text-positive-900">No exit load</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No picks in this category right now: nothing scores well enough to recommend.</p>
              )}
            </div>
          </section>

          <HowWeScore assetType={page.assetType} />

          {/* Search and filters stay in view while the table scrolls */}
          <div className="sticky top-16 z-20 -mx-6 flex items-center gap-2 overflow-x-auto border-b bg-background px-6 py-3 lg:-mx-8 lg:px-8 [&>*]:shrink-0">
            <div className="relative w-48 lg:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={q} onChange={(e) => set('q', e.target.value)} placeholder={`Search ${page.noun}`} className="pl-8" aria-label={`Search ${page.noun}`} />
            </div>
            <Select value={rating} onValueChange={(v) => set('rating', v)}>
              <SelectTrigger className="w-36" aria-label="Rating">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RATINGS.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={action} onValueChange={(v) => set('action', v)}>
              <SelectTrigger className="w-32" aria-label="Call">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any call</SelectItem>
                {RESEARCH_ACTIONS.map((a) => (
                  <SelectItem key={a} value={a}>
                    {a}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FilterToggle on={onlyTop} onClick={() => set('top', onlyTop ? null : '1')} icon={<Trophy />} label="Top 20 only" />
            <FilterToggle on={onlyPicks} onClick={() => set('picks', onlyPicks ? null : '1')} icon={<BadgeCheck />} label="Billions picks" />
            {page.assetType !== 'stocks' && page.assetType !== 'bonds' && page.assetType !== 'gold' && page.assetType !== 'global' && (
              <FilterToggle on={onlyFree} onClick={() => set('noexit', onlyFree ? null : '1')} icon={<DoorOpen />} label="No exit load" />
            )}
            {filtered && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X />
                Clear
              </Button>
            )}
            <span className="ml-auto pl-2 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
              {rows.length === inCat.length ? `${inCat.length} ${page.noun}` : `${rows.length} of ${inCat.length}`}
            </span>
          </div>

          {rows.length ? (
            <SecurityTable rows={rows} page={page} total={inCat.length} />
          ) : (
            <div className="flex flex-col items-center gap-2 rounded-lg border py-16 text-center">
              <SearchX className="size-6 text-muted-foreground" aria-hidden />
              <p className="text-sm font-medium">Nothing matches these filters</p>
              <p className="text-sm text-muted-foreground">
                Try a wider rating, another call, or clear the search.
              </p>
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Returns are annualised for 3Y and 5Y{page.irr ? ' (net IRR for private funds)' : ''}; “vs BM” is the gap to the benchmark in percentage points. Research views are illustrative and not personal advice.
          </p>
        </>
      )}
    </div>
  )
}

function FilterToggle({ on, onClick, icon, label }: { on: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return (
    <Button variant={on ? 'secondary' : 'outline'} size="sm" onClick={onClick} aria-pressed={on} className={cn('h-8', on && 'border-brand-300')}>
      {icon}
      {label}
    </Button>
  )
}
