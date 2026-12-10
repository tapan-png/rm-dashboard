import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Lightbulb } from 'lucide-react'
import { getNudges } from '@/api/leaderboard'
import { KpiCard } from '@/components/shared/KpiCard'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty, Section } from '@/features/client360/bits'
import { formatCompactINR, formatPct, ordinal } from '@/lib/format'
import { cn } from '@/lib/utils'
import { KraCard, PaceChip } from './bits'
import { AumByRmChart, AumRankTrend } from './charts'
import { paceTone, standingBadge, TONE_CHIP, TONE_TEXT } from './kraFormat'
import { KRA, KRA_LIST, type LeaderboardData, type Nudge, type RmStanding } from './types'

/** One RM's KRAs, what would close the gaps, and where they stand among RMs. */
export function MyKras({ data, me }: { data: LeaderboardData; me: RmStanding }) {
  const n = data.rms.length
  const badge = standingBadge(me.rank, n, me.score)
  const { period } = data
  const weeks = Math.max(0, Math.round(period.weeksLeft))

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Leaderboard rank"
          value={`#${me.rank} of ${n}`}
          sub={
            <span className="flex flex-wrap items-center gap-1.5">
              <span className={cn('rounded px-1.5 font-medium', TONE_CHIP[badge.tone])}>{badge.label}</span>
              {n > 1 && <span>Ahead of {badge.percentile}% of RMs</span>}
            </span>
          }
        />
        <KpiCard label="Score" value={me.score} sub="Average pace across your 8 KRAs; 100 is exactly on pace" tone={me.score >= 100 ? 'good' : undefined} />
        <KpiCard label="Rank on AUM" value={`#${me.aumRank} of ${n}`} sub={`${formatCompactINR(me.kras.aum.achieved)} with Billions`} />
        <KpiCard
          label={`${period.label} gone`}
          value={formatPct(period.elapsed * 100, 0)}
          sub={period.daysLeft > 0 ? `${weeks ? `${weeks} ${weeks === 1 ? 'week' : 'weeks'}` : `${period.daysLeft} days`} left · ${period.range}` : `Ended · ${period.range}`}
        />
      </div>

      <section aria-labelledby="kras-title">
        <div className="mb-3">
          <h2 id="kras-title" className="text-base font-medium">
            Your KRAs, {period.label}
          </h2>
          <p className="text-xs text-muted-foreground">The tick on each bar is where an even pace would put you today.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {KRA_LIST.map((k) => (
            <KraCard key={k.id} r={me.kras[k.id]} period={period} rankOf={n} />
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Nudges me={me} className="lg:col-span-2" />
        <RankByKra data={data} me={me} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="AUM by RM" description={`You’re ${ordinal(me.aumRank)} of ${n} on assets with Billions`}>
          <AumByRmChart rms={data.rms} meId={me.rmId} />
        </Section>
        <Section title="Your AUM and rank this year" description="Month-end AUM since April, and your rank on AUM each month">
          {me.history.length ? <AumRankTrend history={me.history} n={n} /> : <Empty>No history yet.</Empty>}
        </Section>
      </div>
    </div>
  )
}

function Nudges({ me, className }: { me: RmStanding; className?: string }) {
  const [nudges, setNudges] = useState<Nudge[] | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    getNudges(me)
      .then((list) => live && (setNudges(list), setError(false)))
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [me, attempt])

  const retry = () => {
    setError(false)
    setNudges(null)
    setAttempt((a) => a + 1)
  }

  return (
    <Section title="What would close the gap" description="From your book, starting with the KRA you’re furthest behind on" className={className}>
      {error ? (
        <div className="py-6 text-center text-sm">
          <p>Couldn’t load suggestions.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : !nudges ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-5/6" />
            </div>
          ))}
        </div>
      ) : nudges.length === 0 ? (
        <Empty>You’re on pace on every KRA. Nothing to chase right now.</Empty>
      ) : (
        <ul className="divide-y">
          {nudges.map((nd) => (
            <li key={nd.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 gap-3">
                <Lightbulb className={cn('mt-0.5 size-4 shrink-0', TONE_TEXT[paceTone(me.kras[nd.kra])])} aria-hidden />
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {nd.title}
                    <span className="ml-2 rounded bg-muted px-1.5 py-px text-xs font-normal text-muted-foreground">{KRA[nd.kra].label}</span>
                  </p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{nd.detail}</p>
                  {nd.links.length > 0 && (
                    <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                      {nd.links.map((l) => (
                        <Link key={l.to + l.label} to={l.to} className="text-brand-800 underline-offset-2 hover:underline">
                          {l.label}
                        </Link>
                      ))}
                    </p>
                  )}
                </div>
              </div>
              <Button asChild variant="outline" size="sm" className="ml-7 shrink-0 sm:ml-0">
                <Link to={nd.action.to}>
                  {nd.action.label}
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

function RankByKra({ data, me }: { data: LeaderboardData; me: RmStanding }) {
  return (
    <Section title="Where you stand" description="Your rank on each KRA, by % of target">
      <ul className="divide-y text-sm">
        {KRA_LIST.map((k) => {
          const r = me.kras[k.id]
          const leader = data.rms.find((x) => x.kras[k.id].rank === 1)
          const leads = leader?.rmId === me.rmId
          return (
            <li key={k.id} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <span className="min-w-0">
                <span className="block truncate">{k.label}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {leads ? 'You lead the team' : leader ? `Leader: ${leader.name.split(' ')[0]}, ${formatPct(leader.kras[k.id].pct, 0)}` : ''}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <PaceChip r={r} className="hidden sm:inline-flex xl:hidden 2xl:inline-flex" />
                <span className="w-10 text-right tabular-nums">{formatPct(r.pct, 0)}</span>
                <span className={cn('w-9 rounded px-1 text-center text-xs font-medium tabular-nums', r.rank === 1 ? TONE_CHIP.positive : 'bg-muted')}>#{r.rank}</span>
              </span>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}
