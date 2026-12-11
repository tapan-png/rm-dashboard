import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BadgeCheck } from 'lucide-react'
import { getSecurities } from '@/api/research'
import { KpiCard } from '@/components/shared/KpiCard'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatNumber } from '@/lib/format'
import type { Security } from '@/types/research'
import { ActionPill, RankMove, Stars } from './bits'
import { HowWeScore } from './HowWeScore'
import { inPage, RESEARCH_PAGES } from './researchPages'

/** Research › Products: every asset type at a glance, with its top picks */
export function ResearchOverview() {
  const [all, setAll] = useState<Security[] | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    getSecurities()
      .then((list) => live && setAll(list))
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [attempt])

  const stats = useMemo(() => {
    if (!all) return null
    const cats = new Set(all.map((s) => `${s.assetType}|${s.category}`))
    return {
      total: all.length,
      categories: cats.size,
      picks: all.filter((s) => s.recommended).length,
      investable: all.filter((s) => s.assetType === 'mf' || s.productId).length,
      // Biggest climbers among the calls we like
      movers: all
        .filter((s) => s.prevRank !== undefined && (s.action === 'Buy' || s.action === 'Accumulate'))
        .sort((a, b) => (b.prevRank ?? 0) - b.rank - ((a.prevRank ?? 0) - a.rank) || b.score - a.score)
        .slice(0, 6),
    }
  }, [all])

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader title="Products research" description="Everything Billions Research covers across the market, ranked within each category. Open an asset type to see every security, or a security for its full research." />

      {error ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border py-16 text-center">
          <p className="text-sm font-medium">Couldn’t load research</p>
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
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <KpiCard label="Securities covered" value={stats ? formatNumber(stats.total) : ''} sub="Across 9 asset types" loading={!stats} />
            <KpiCard label="Categories" value={stats?.categories ?? ''} sub="Each ranked on its own" loading={!stats} />
            <KpiCard label="Billions picks" value={stats?.picks ?? ''} sub="Buy or Accumulate, top of category" loading={!stats} />
            <KpiCard label="Investable on Billions" value={stats?.investable ?? ''} sub="Every mutual fund, plus our SIFs, PMS and AIFs" loading={!stats} />
          </div>

          <section aria-labelledby="types-h">
            <h2 id="types-h" className="mb-3 text-base font-medium">
              Asset types
            </h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {RESEARCH_PAGES.map((page) =>
                !all ? (
                  <Skeleton key={page.slug} className="h-64" />
                ) : (
                  <TypeCard key={page.slug} title={page.title} slug={page.slug} blurb={page.blurb} noun={page.noun} list={all.filter(inPage(page))} />
                ),
              )}
            </div>
          </section>

          <section aria-labelledby="movers-h" className="rounded-lg border bg-card p-4">
            <h2 id="movers-h" className="text-base font-medium">
              Climbing the ranks
            </h2>
            <p className="mb-3 text-xs text-muted-foreground">Biggest moves up since last month among Buy and Accumulate calls</p>
            {!stats ? (
              <Skeleton className="h-32" />
            ) : stats.movers.length ? (
              <ul className="divide-y">
                {stats.movers.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 py-2 text-sm">
                    <RankMove rank={s.rank} prevRank={s.prevRank} className="w-8" />
                    <Link to={`/research/security/${s.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">
                      {s.name}
                    </Link>
                    <span className="hidden text-xs text-muted-foreground sm:inline">
                      {s.category} · #{s.rank}
                    </span>
                    <Stars rating={s.rating} />
                    <ActionPill action={s.action} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No big moves this month.</p>
            )}
          </section>

          <HowWeScore assetType="mf" defaultOpen />
        </>
      )}
    </div>
  )
}

function TypeCard({ title, slug, blurb, noun, list }: { title: string; slug: string; blurb: string; noun: string; list: Security[] }) {
  const cats = [...new Set(list.map((s) => s.category))]
  const picks = list.filter((s) => s.recommended).sort((a, b) => b.score - a.score)
  // One pick per category, best scores first
  const seen = new Set<string>()
  const top = picks.filter((s) => (seen.has(s.category) ? false : (seen.add(s.category), true))).slice(0, 3)
  return (
    <article className="flex flex-col rounded-lg border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-medium">{title}</h3>
          <p className="text-xs text-muted-foreground tabular-nums">
            {list.length} {noun} · {cats.length} categories · {picks.length} picks
          </p>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to={`/research/products/${slug}`} aria-label={`Open ${title}`}>
            Open
            <ArrowRight />
          </Link>
        </Button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{blurb}</p>
      <p className="mt-4 mb-1 flex items-center gap-1 text-xs text-muted-foreground">
        <BadgeCheck className="size-3.5 text-brand-800" aria-hidden />
        Top picks
      </p>
      <ul className="divide-y">
        {top.map((s) => (
          <li key={s.id} className="flex items-center gap-2 py-1.5">
            <span className="min-w-0 flex-1">
              <Link to={`/research/security/${s.id}`} className="block truncate text-sm font-medium hover:underline">
                {s.name}
              </Link>
              <span className="block truncate text-xs text-muted-foreground">
                {s.category} · #{s.rank}
              </span>
            </span>
            <span className="text-sm font-semibold tabular-nums">{s.score}</span>
            <ActionPill action={s.action} />
          </li>
        ))}
      </ul>
      <div className="mt-auto flex flex-wrap gap-1 pt-3">
        {cats.slice(0, 6).map((c) => (
          <Link key={c} to={`/research/products/${slug}?cat=${encodeURIComponent(c)}`} className="rounded-full bg-muted px-2 py-0.5 text-xs text-ink-700 hover:bg-brand-50">
            {c}
          </Link>
        ))}
        {cats.length > 6 && <span className="px-1 py-0.5 text-xs text-muted-foreground">+{cats.length - 6} more</span>}
      </div>
    </article>
  )
}
