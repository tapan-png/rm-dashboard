import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Lightbulb, Scale, SearchX, Send, ShoppingCart } from 'lucide-react'
import { toast } from 'sonner'
import { getSecurity, peersOf, shelfProductOf } from '@/api/research'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatNumber, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import { RESEARCH_RISK_LABEL, type Security } from '@/types/research'
import { ActionPill, BillionsBadges, RankMove, Signed, Stars } from './bits'
import { FundamentalsSection, NewsSection, OverviewSection, Panel, ScoreSection, TechnicalsSection } from './DetailSections'
import { pageFor } from './researchPages'
import { AS_OF_LABEL, isFundLike, kindLine, talkingPoints } from './securityData'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'fundamentals', label: 'Fundamentals' },
  { id: 'technicals', label: 'Technicals' },
  { id: 'news', label: 'News' },
  { id: 'score', label: 'Score breakdown' },
] as const
type TabId = (typeof TABS)[number]['id']

/** Research › security: header, research call, and the full detail in tabs */
export function SecurityDetail({ id }: { id: string }) {
  const [sec, setSec] = useState<Security | null | undefined>(undefined)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t.id === params.get('tab'))?.id ?? 'overview') as TabId

  useEffect(() => {
    let live = true
    getSecurity(id)
      .then((s) => live && setSec(s ?? null))
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [id, attempt])

  if (error) {
    return (
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-3 rounded-lg border py-16 text-center">
        <p className="text-sm font-medium">Couldn’t load this security</p>
        <Button
          variant="outline"
          onClick={() => {
            setError(false)
            setAttempt((a) => a + 1)
          }}
        >
          Try again
        </Button>
      </div>
    )
  }
  if (sec === undefined) {
    return (
      <div className="mx-auto max-w-7xl space-y-4" aria-busy="true" aria-label="Loading security">
        <Skeleton className="h-10 w-96" />
        <Skeleton className="h-20" />
        <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      </div>
    )
  }
  if (sec === null) {
    return (
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-2 rounded-lg border py-16 text-center">
        <SearchX className="size-6 text-muted-foreground" aria-hidden />
        <p className="text-sm font-medium">We don’t cover this security</p>
        <p className="text-sm text-muted-foreground">It may have been merged, matured or dropped from research.</p>
        <Button asChild variant="outline" size="sm">
          <Link to="/research/products">Browse products research</Link>
        </Button>
      </div>
    )
  }
  return <Loaded s={sec} tab={tab} setTab={(t) => setParams(t === 'overview' ? {} : { tab: t }, { replace: true })} />
}

function Loaded({ s, tab, setTab }: { s: Security; tab: TabId; setTab: (t: TabId) => void }) {
  const page = pageFor(s)
  const peers = peersOf(s)
  const points = useMemo(() => talkingPoints(s), [s])
  // Investable: every mutual fund, plus the SIFs, PMS and AIFs Billions distributes
  const investId = shelfProductOf(s)?.id
  // Compare with the best other investable fund in the same category
  const compareWith = useMemo(() => {
    if (!investId) return null
    const other = peers.find((p) => p.id !== s.id && shelfProductOf(p))
    return other ? (shelfProductOf(other)?.id ?? null) : null
  }, [s, peers, investId])

  const share = async () => {
    const text = [
      `${s.name} (${s.category})`,
      `Billions Research: ${s.action}, ${s.rating}★, #${s.rank} of ${peers.length} (score ${s.score}/100)`,
      `Returns: 1Y ${formatPct(s.returns.y1)}${s.returns.y3 !== null ? `, 3Y ${formatPct(s.returns.y3)} a year` : ''}`,
      ...points.slice(0, 3).map((p) => `• ${p}`),
      'Illustrative research, not personal advice.',
    ].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Summary copied', { description: 'Paste it into WhatsApp or email to share with your client.' })
    } catch {
      toast.error('Couldn’t copy', { description: 'Your browser blocked the clipboard. Try again from the page.' })
    }
  }

  const priceLabel = isFundLike(s) ? 'NAV' : s.assetType === 'bonds' ? 'Clean price' : s.category === 'Sovereign gold bonds' ? 'Price per gram' : 'Price'
  const showPrice = !(s.assetType === 'aif' && s.aifCategory === 'II') && s.assetType !== 'pms'

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <Link to={`/research/products/${page.slug}?cat=${encodeURIComponent(s.category)}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {page.title} · {s.category}
      </Link>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">{s.name}</h1>
          <p className="text-sm text-muted-foreground">{kindLine(s)}</p>
          <BillionsBadges s={s} />
        </div>
        <div className="flex flex-wrap gap-2">
          {investId ? (
            <Button asChild>
              <Link to={`/orders/bulk?product=${investId}`}>
                <ShoppingCart />
                Invest for a client
              </Link>
            </Button>
          ) : (
            <Disabled reason="Billions doesn’t distribute this one yet; only mutual funds and empanelled SIFs, PMS and AIFs can be invested" icon={<ShoppingCart />} label="Invest for a client" primary />
          )}
          {investId ? (
            <Button asChild variant="outline">
              <Link to={`/tools/compare?ids=${[investId, compareWith].filter(Boolean).join(',')}`}>
                <Scale />
                Compare
              </Link>
            </Button>
          ) : (
            <Disabled reason="Compare works with funds and strategies you can invest in" icon={<Scale />} label="Compare" />
          )}
          <Button variant="outline" onClick={share}>
            <Send />
            Share with client
          </Button>
        </div>
      </div>

      {/* Research call at a glance */}
      <dl className="grid grid-cols-2 divide-y rounded-lg border bg-card sm:grid-cols-3 sm:divide-y-0 lg:grid-cols-6 lg:divide-x [&>div]:p-4">
        <div>
          <dt className="text-xs text-muted-foreground">Call</dt>
          <dd className="mt-1">
            <ActionPill action={s.action} className="h-6 px-3 text-sm" />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Rank in {s.category.toLowerCase()}</dt>
          <dd className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold tabular-nums">#{s.rank}</span>
            <span className="text-sm text-muted-foreground">of {peers.length}</span>
            <RankMove rank={s.rank} prevRank={s.prevRank} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Score</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums">
            {s.score}
            <span className="text-sm font-normal text-muted-foreground">/100</span>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Rating</dt>
          <dd className="mt-2">
            <Stars rating={s.rating} className="[&>svg]:size-4" />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{showPrice ? priceLabel : s.assetType === 'pms' ? '1Y return' : 'Net IRR'}</dt>
          <dd className="mt-1 flex items-baseline gap-2">
            {showPrice && s.price !== undefined ? (
              <>
                <span className="text-2xl font-semibold tabular-nums">₹{s.price >= 1000 ? formatNumber(s.price) : s.price.toFixed(2)}</span>
                <Signed value={s.returns.m1} className="text-sm" />
              </>
            ) : (
              <span className="text-2xl font-semibold">
                <Signed value={s.returns.y1} />
              </span>
            )}
          </dd>
          {showPrice && <p className="text-xs text-muted-foreground">1M · {AS_OF_LABEL}</p>}
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Risk</dt>
          <dd className="mt-1 text-sm font-medium">{RESEARCH_RISK_LABEL[s.risk]}</dd>
          {s.volatilityPct !== undefined && <p className="text-xs text-muted-foreground">Volatility {formatPct(s.volatilityPct)}</p>}
        </div>
      </dl>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <div className="flex gap-1 overflow-x-auto border-b" role="tablist" aria-label="Security detail">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  '-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap transition-colors',
                  tab === t.id ? 'border-brand-700 font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div role="tabpanel">
            {tab === 'overview' && <OverviewSection key={s.id} s={s} />}
            {tab === 'fundamentals' && <FundamentalsSection s={s} />}
            {tab === 'technicals' && <TechnicalsSection s={s} />}
            {tab === 'news' && <NewsSection s={s} />}
            {tab === 'score' && <ScoreSection s={s} />}
          </div>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20">
          <Panel title="Talking points for the RM" action={<Lightbulb className="size-4 text-caution-600" aria-hidden />}>
            <ul className="space-y-2.5 text-sm">
              {points.map((p) => (
                <li key={p} className="flex gap-2">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-700" aria-hidden />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Top of the category" sub={`${s.category} · ${peers.length} ${page.noun}`}>
            <ol className="divide-y">
              {peers.slice(0, 5).map((p) => (
                <li key={p.id} className={cn('flex items-center gap-2 py-1.5 text-sm', p.id === s.id && 'font-semibold')}>
                  <span className="w-5 text-xs text-muted-foreground tabular-nums">{p.rank}</span>
                  {p.id === s.id ? (
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                  ) : (
                    <Link to={`/research/security/${p.id}`} className="min-w-0 flex-1 truncate hover:underline">
                      {p.name}
                    </Link>
                  )}
                  <span className="text-xs tabular-nums">{p.score}</span>
                </li>
              ))}
            </ol>
            <Button asChild variant="link" size="sm" className="mt-1 h-auto px-0">
              <Link to={`/research/products/${page.slug}?cat=${encodeURIComponent(s.category)}`}>See all {peers.length}</Link>
            </Button>
          </Panel>
        </aside>
      </div>

      <p className="text-xs text-muted-foreground">
        All names and figures are illustrative. Research views are Billions Research’s and not personal advice; past performance doesn’t guarantee future returns.
      </p>
    </div>
  )
}

/** A disabled action with the reason on hover */
function Disabled({ reason, icon, label, primary }: { reason: string; icon: ReactNode; label: string; primary?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0}>
          <Button variant={primary ? 'default' : 'outline'} disabled aria-disabled>
            {icon}
            {label}
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  )
}
