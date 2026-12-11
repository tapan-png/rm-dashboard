import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ArrowRight, Bookmark, BookmarkCheck, CalendarPlus, Check, Download, PlayCircle, Search, Share2 } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { formatNumber } from '@/lib/format'
import { PRODUCTS } from '@/mocks/products'
import { RESOURCES, RESOURCE_TYPE_LABEL, type Resource, type ResourceType } from '@/mocks/resources'
import { BlocksSkeleton, EmptyNote, ErrorNote, SignedPct } from '@/features/research/houseview/bits'
import { useMockLoad } from '@/features/research/houseview/useMockLoad'
import { downloadFactsheet, NEW_SINCE, readIds, setInList, shareLink, type ResourceList } from './resourceStore'

type Filter = 'all' | ResourceType | 'saved' | 'unread'
const TYPES = Object.keys(RESOURCE_TYPE_LABEL) as ResourceType[]
const loadResources = () => RESOURCES

const isUpcoming = (r: Resource) => r.webinar?.status === 'upcoming'

function meta(r: Resource) {
  const who = r.source ? `${r.source}` : r.author
  if (r.webinar) {
    const at = parseISO(r.webinar.startsAt)
    return r.webinar.status === 'upcoming' ? `${who} · ${format(at, 'EEE d MMM, h:mm a')} IST · ${r.minutes} min` : `${who} · recorded ${format(at, 'd MMM')} · ${r.minutes} min`
  }
  return `${who} · ${format(parseISO(r.date), 'd MMM yyyy')} · ${r.minutes} min ${r.type === 'factsheet' ? '' : 'read'}`.trim()
}

async function share(r: Resource) {
  const link = shareLink(r)
  try {
    await navigator.clipboard.writeText(link)
    toast.success('Link copied. Paste it into WhatsApp or email to share with a client.', { description: link })
  } catch {
    toast.success('Here’s the client link to share.', { description: link })
  }
}

/** Research › Resources: reading, webinars, news, factsheets, reports and training for RMs */
export function Resources() {
  const { data, error, retry } = useMockLoad(loadResources)
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState('all')
  const [lists, setLists] = useState<Record<ResourceList, string[]>>(() => ({ read: readIds('read'), saved: readIds('saved'), registered: readIds('registered') }))
  const filterParam = params.get('filter') as Filter | null
  const filter: Filter = filterParam && (filterParam === 'saved' || filterParam === 'unread' || filterParam in RESOURCE_TYPE_LABEL) ? filterParam : 'all'
  const openId = params.get('open')
  const opened = data?.find((r) => r.id === openId) ?? null

  const toggle = (list: ResourceList, id: string, on: boolean) => setLists((l) => ({ ...l, [list]: setInList(list, id, on) }))
  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(params)
    if (v === null) next.delete(k)
    else next.set(k, v)
    setParams(next, { replace: true })
  }
  const open = (r: Resource) => {
    setParam('open', r.id)
    if (!lists.read.includes(r.id)) toggle('read', r.id, true)
  }

  const tags = useMemo(() => [...new Set((data ?? []).flatMap((r) => r.tags))].sort((a, b) => a.localeCompare(b)), [data])
  const isNew = (r: Resource) => r.date >= NEW_SINCE && !lists.read.includes(r.id) && !(r.webinar?.status === 'recorded')

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (data ?? []).filter((r) => {
      if (filter === 'saved' && !lists.saved.includes(r.id)) return false
      if (filter === 'unread' && lists.read.includes(r.id)) return false
      if (filter !== 'all' && filter !== 'saved' && filter !== 'unread' && r.type !== filter) return false
      if (tag !== 'all' && !r.tags.includes(tag)) return false
      if (q && ![r.title, r.summary, r.author, r.source ?? '', ...r.tags].some((s) => s.toLowerCase().includes(q))) return false
      return true
    })
  }, [data, filter, lists, query, tag])

  const upcoming = visible.filter(isUpcoming).sort((a, b) => a.date.localeCompare(b.date))
  const rest = visible.filter((r) => !isUpcoming(r))
  const mustRead = (data ?? []).filter((r) => r.mustRead && !lists.read.includes(r.id))

  const count = (f: Filter) =>
    (data ?? []).filter((r) => (f === 'all' ? true : f === 'saved' ? lists.saved.includes(r.id) : f === 'unread' ? !lists.read.includes(r.id) : r.type === f)).length

  const chips: [Filter, string][] = [['all', 'All'], ...TYPES.map((t): [Filter, string] => [t, RESOURCE_TYPE_LABEL[t]]), ['unread', 'Unread'], ['saved', 'Saved']]
  const filtered = filter !== 'all' || tag !== 'all' || query.trim() !== ''

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Resources" description="Reading, webinars, news, factsheets, research reports and training, to keep up and to share with clients. All titles and authors are fictional." />

      {error && !data ? (
        <ErrorNote what="resources" onRetry={retry} />
      ) : !data ? (
        <BlocksSkeleton />
      ) : (
        <div className="space-y-5">
          {mustRead.length > 0 && !filtered && (
            <p className="rounded-lg bg-warning-muted px-3 py-2.5 text-sm text-caution-1000">
              <span className="font-semibold">{mustRead.length} must-read {mustRead.length === 1 ? 'item' : 'items'} left:</span>{' '}
              {mustRead.slice(0, 3).map((r, i) => (
                <span key={r.id}>
                  {i > 0 && ' · '}
                  <button type="button" className="underline-offset-2 hover:underline" onClick={() => open(r)}>
                    {r.title}
                  </button>
                </span>
              ))}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search titles, authors, tags" className="pl-8" aria-label="Search resources" />
            </div>
            <Select value={tag} onValueChange={setTag}>
              <SelectTrigger className="w-44" aria-label="Tag">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All tags</SelectItem>
                {tags.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {filtered && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setQuery('')
                  setTag('all')
                  setParam('filter', null)
                }}
              >
                Clear filters
              </Button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Resource types">
            {chips.map(([id, label]) => {
              const n = count(id)
              const on = filter === id
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setParam('filter', id === 'all' ? null : id)}
                  className={cn('inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors', on ? 'border-brand-800 bg-brand-800 text-primary-foreground' : 'hover:bg-muted')}
                >
                  {label}
                  <span className={cn('text-xs tabular-nums', on ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{n}</span>
                </button>
              )
            })}
          </div>

          {visible.length === 0 ? (
            <EmptyNote>{filter === 'saved' && !filtered ? 'Nothing saved yet. Use the bookmark on any item to keep it here.' : 'Nothing matches these filters.'}</EmptyNote>
          ) : (
            <>
              {upcoming.length > 0 && (
                <section aria-labelledby="res-upcoming" className="rounded-xl border bg-card p-4">
                  <h2 id="res-upcoming" className="mb-3 text-base font-semibold">
                    Upcoming webinars
                  </h2>
                  <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {upcoming.map((r) => {
                      const registered = lists.registered.includes(r.id)
                      const at = parseISO(r.webinar?.startsAt ?? r.date)
                      return (
                        <li key={r.id} className="flex gap-3">
                          <span className="flex w-12 shrink-0 flex-col items-center justify-center rounded-lg bg-brand-50 py-1.5 text-brand-800">
                            <span className="text-xs font-medium uppercase">{format(at, 'MMM')}</span>
                            <span className="text-lg leading-tight font-semibold tabular-nums">{format(at, 'd')}</span>
                          </span>
                          <div className="min-w-0">
                            <button type="button" onClick={() => open(r)} className="text-left text-sm font-medium hover:underline">
                              {r.title.replace(/^Webinar: (.)/, (_, c: string) => c.toUpperCase())}
                            </button>
                            <p className="text-xs text-muted-foreground">{meta(r)}</p>
                            <Button size="sm" variant={registered ? 'ghost' : 'outline'} className="mt-1.5" onClick={() => register(r, registered, toggle)}>
                              {registered ? <Check /> : <CalendarPlus />}
                              {registered ? 'Registered' : 'Register'}
                            </Button>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )}

              {rest.length > 0 && (
                <ul className="divide-y rounded-xl border bg-card px-4">
                  {rest.map((r) => (
                    <ResourceRow
                      key={r.id}
                      r={r}
                      isNew={isNew(r)}
                      read={lists.read.includes(r.id)}
                      saved={lists.saved.includes(r.id)}
                      onOpen={() => open(r)}
                      onSave={(on) => toggle('saved', r.id, on)}
                      onRead={(on) => toggle('read', r.id, on)}
                    />
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}

      <Sheet open={!!opened} onOpenChange={(o) => !o && setParam('open', null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {opened && (
            <ResourceDetail
              r={opened}
              saved={lists.saved.includes(opened.id)}
              registered={lists.registered.includes(opened.id)}
              onSave={(on) => toggle('saved', opened.id, on)}
              onUnread={() => {
                toggle('read', opened.id, false)
                setParam('open', null)
              }}
              onRegister={() => register(opened, lists.registered.includes(opened.id), toggle)}
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}

function register(r: Resource, registered: boolean, toggle: (list: ResourceList, id: string, on: boolean) => void) {
  toggle('registered', r.id, !registered)
  if (!registered) toast.success('You’re registered. It’s on your calendar with the joining link.', { description: r.title })
}

function Badges({ r, isNew }: { r: Resource; isNew: boolean }) {
  return (
    <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
      <span className="rounded bg-muted px-1.5 py-px text-foreground">{RESOURCE_TYPE_LABEL[r.type]}</span>
      {r.webinar?.status === 'recorded' && <span className="rounded bg-muted px-1.5 py-px text-foreground">Recording</span>}
      {isNew && <span className="rounded bg-brand-800 px-1.5 py-px font-medium text-primary-foreground">New</span>}
      {r.mustRead && <span className="rounded bg-warning-muted px-1.5 py-px font-medium text-caution-1000">Must read</span>}
    </p>
  )
}

function ResourceRow({
  r,
  isNew,
  read,
  saved,
  onOpen,
  onSave,
  onRead,
}: {
  r: Resource
  isNew: boolean
  read: boolean
  saved: boolean
  onOpen: () => void
  onSave: (on: boolean) => void
  onRead: (on: boolean) => void
}) {
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 py-3 sm:flex-nowrap">
      <div className="min-w-0 flex-1">
        <Badges r={r} isNew={isNew} />
        <button type="button" onClick={onOpen} className={cn('mt-1 block text-left text-sm hover:underline', read ? 'font-medium text-muted-foreground' : 'font-semibold')}>
          {r.title}
        </button>
        <p className="mt-0.5 text-xs text-muted-foreground">{meta(r)}</p>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{r.summary}</p>
        <p className="mt-1.5 flex flex-wrap gap-1">
          {r.tags.map((t) => (
            <span key={t} className="rounded-full border px-2 py-px text-xs text-muted-foreground">
              {t}
            </span>
          ))}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1">
        {r.type === 'factsheet' && (
          <Button size="sm" variant="outline" onClick={() => downloadFactsheet(r) || toast.error('Factsheet not available')}>
            <Download />
            PDF
          </Button>
        )}
        {r.shareable && (
          <Button size="sm" variant="outline" onClick={() => void share(r)}>
            <Share2 />
            Share with client
          </Button>
        )}
        <Button size="icon-sm" variant="ghost" onClick={() => onRead(!read)} aria-label={read ? 'Mark as unread' : 'Mark as read'} title={read ? 'Mark as unread' : 'Mark as read'}>
          <Check className={cn(read ? 'text-positive-800' : 'text-muted-foreground')} />
        </Button>
        <Button size="icon-sm" variant="ghost" onClick={() => onSave(!saved)} aria-label={saved ? 'Remove from saved' : 'Save for later'} title={saved ? 'Remove from saved' : 'Save for later'}>
          {saved ? <BookmarkCheck className="text-brand-800" /> : <Bookmark className="text-muted-foreground" />}
        </Button>
      </div>
    </li>
  )
}

function ResourceDetail({
  r,
  saved,
  registered,
  onSave,
  onUnread,
  onRegister,
}: {
  r: Resource
  saved: boolean
  registered: boolean
  onSave: (on: boolean) => void
  onUnread: () => void
  onRegister: () => void
}) {
  const product = r.productId ? PRODUCTS.find((p) => p.id === r.productId) : undefined
  return (
    <>
      <SheetHeader>
        <Badges r={r} isNew={false} />
        <SheetTitle className="text-base">{r.title}</SheetTitle>
        <SheetDescription>{meta(r)}</SheetDescription>
      </SheetHeader>
      <div className="space-y-4 px-4 pb-6 text-sm">
        <p>{r.summary}</p>
        {r.points && r.points.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">What to tell clients</p>
            <ul className="list-disc space-y-1 pl-5">
              {r.points.map((pt) => (
                <li key={pt}>{pt}</li>
              ))}
            </ul>
          </div>
        )}
        {product && (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-y py-3">
            <div>
              <dt className="text-xs text-muted-foreground">Fund size</dt>
              <dd className="font-semibold tabular-nums">₹{formatNumber(product.aumCr)} Cr</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Yearly cost</dt>
              <dd className="font-semibold tabular-nums">{product.costPct.toFixed(2)}%</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">1 year (benchmark)</dt>
              <dd className="font-semibold">
                {product.returns.y1 === null ? '—' : <SignedPct value={product.returns.y1} />}
                <span className="text-xs font-normal text-muted-foreground tabular-nums"> ({product.benchmarkReturns.y1.toFixed(1)}%)</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">3 years (benchmark)</dt>
              <dd className="font-semibold">
                {product.returns.y3 === null ? '—' : <SignedPct value={product.returns.y3} />}
                <span className="text-xs font-normal text-muted-foreground tabular-nums"> ({product.benchmarkReturns.y3.toFixed(1)}%)</span>
              </dd>
            </div>
          </dl>
        )}
        <div className="flex flex-wrap gap-2">
          {r.type === 'factsheet' && (
            <Button size="sm" onClick={() => downloadFactsheet(r) || toast.error('Factsheet not available')}>
              <Download />
              Download PDF
            </Button>
          )}
          {r.webinar?.status === 'upcoming' && (
            <Button size="sm" variant={registered ? 'outline' : 'default'} onClick={onRegister}>
              {registered ? <Check /> : <CalendarPlus />}
              {registered ? 'Registered' : 'Register'}
            </Button>
          )}
          {r.webinar?.status === 'recorded' && (
            <Button size="sm" onClick={() => toast('The recording opens in the learning portal.', { description: `${r.minutes} min` })}>
              <PlayCircle />
              Watch recording
            </Button>
          )}
          {r.shareable && (
            <Button size="sm" variant="outline" onClick={() => void share(r)}>
              <Share2 />
              Share with client
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => onSave(!saved)}>
            {saved ? <BookmarkCheck /> : <Bookmark />}
            {saved ? 'Saved' : 'Save for later'}
          </Button>
          {r.to && (
            <Button size="sm" variant="ghost" asChild>
              <Link to={r.to}>
                Open in dashboard
                <ArrowRight />
              </Link>
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={onUnread}>
            Mark as unread
          </Button>
        </div>
      </div>
    </>
  )
}
