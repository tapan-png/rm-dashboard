import { useMemo, useState } from 'react'
import { format } from 'date-fns'
import { useMeetingLogs } from '@/api/meetingLogs'
import { statusOf } from '@/api/calendar'
import { bookStats, readDoneTasks } from '@/api/home'
import { KpiCard } from '@/components/shared/KpiCard'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/hooks/useAuth'
import { useNow } from '@/hooks/useNow'
import { formatCompactINR, formatNumber, formatPct, formatSignedCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Sparkline } from './bits'
import { buildUpdates } from './clientUpdates'
import { buildTasks } from './homeTasks'
import { MarketSection } from './MarketSection'
import { MeetingsSection } from './MeetingsSection'
import { ResearchSection } from './ResearchSection'
import { TasksSection } from './TasksSection'
import { planDay } from './travelPlan'
import { UpcomingDates } from './UpcomingDates'
import { UpdatesSection } from './UpdatesSection'
import { useHomeSnapshot, useMarket, useResearch } from './useHomeData'

const greeting = (d: Date) => (d.getHours() < 12 ? 'Good morning' : d.getHours() < 17 ? 'Good afternoon' : 'Good evening')

/**
 * Home: the RM's day at a glance. The book's headline numbers, then what needs
 * doing (tasks, today's meetings), what changed with clients, and reading.
 */
export function HomeDashboard() {
  const now = useNow()
  const { profile } = useAuth()
  const logs = useMeetingLogs()
  const snapshot = useHomeSnapshot(now)
  const market = useMarket()
  const research = useResearch()
  // Bumped after an action on a task (a nudge, a reminder) so the list rebuilds
  const [changes, setChanges] = useState(0)

  const data = snapshot.data
  const stats = useMemo(() => (data ? bookStats(data, now) : null), [data, now])
  const tasks = useMemo(() => (data ? buildTasks(data, now, logs) : null), [data, now, logs, changes]) // eslint-disable-line react-hooks/exhaustive-deps
  const updates = useMemo(() => (data ? buildUpdates(data, now) : null), [data, now])
  const plan = useMemo(() => (data ? planDay(data.events) : null), [data])

  const meetingsLeft = plan?.filter((p) => statusOf(p.event, now) !== 'done').length ?? 0
  const doneIds = readDoneTasks()
  const needYou = tasks?.filter((t) => !doneIds[t.id] && (t.urgency === 'overdue' || t.urgency === 'today')).length ?? 0
  const net = stats ? stats.inflows - stats.outflows : 0
  const name = profile?.name.split(' ')[0] ?? 'there'

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{format(now, 'EEEE, d MMMM yyyy')}</p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {greeting(now)}, {name}
          </h1>
          {data && stats && tasks ? (
            <p className="mt-1 text-sm text-muted-foreground">
              <a href="#home-meetings" className="text-foreground hover:underline">
                {meetingsLeft} {meetingsLeft === 1 ? 'meeting' : 'meetings'} left today
              </a>
              {' · '}
              <a href="#home-tasks" className={cn('hover:underline', needYou ? 'font-medium text-caution-1000' : 'text-foreground')}>
                {needYou} {needYou === 1 ? 'thing needs' : 'things need'} you today
              </a>
              {' · '}
              <span className="text-foreground tabular-nums">{formatCompactINR(stats.aum)}</span> book across {stats.activeClients} clients
            </p>
          ) : snapshot.error ? (
            <p className="mt-1 text-sm text-muted-foreground">Your book didn’t load. Try again below.</p>
          ) : (
            <Skeleton className="mt-2 h-4 w-80 max-w-full" />
          )}
        </div>
      </header>

      {/* Book KPIs */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard
          label="Your book (AUM with Billions)"
          to="/customers/clients"
          loading={!stats}
          value={
            stats && (
              <span className="flex items-end gap-3">
                {formatCompactINR(stats.aum)}
                <Sparkline values={stats.aumTrend} className="mb-1 text-brand-700" label="Book AUM over the last 12 months" />
              </span>
            )
          }
          sub={
            stats?.aumChangePct != null && (
              <>
                <span className={cn('tabular-nums', stats.aumChangePct > 0 ? 'text-positive-800' : stats.aumChangePct < 0 ? 'text-negative-800' : undefined)}>
                  {stats.aumChangePct > 0 ? '+' : stats.aumChangePct < 0 ? '−' : ''}
                  {formatPct(Math.abs(stats.aumChangePct))}
                </span>{' '}
                since last month end
              </>
            )
          }
        />
        <KpiCard
          label={`Net inflows, ${format(now, 'MMMM')}`}
          to="/orders/book"
          loading={!stats}
          value={stats && <span className={net > 0 ? 'text-positive-800' : net < 0 ? 'text-negative-800' : undefined}>{formatSignedCompactINR(net)}</span>}
          sub={stats && <span className="tabular-nums">{formatCompactINR(stats.inflows)} in · {formatCompactINR(stats.outflows)} out</span>}
        />
        <KpiCard
          label="Active clients"
          to="/customers/clients"
          loading={!stats}
          value={stats && formatNumber(stats.activeClients)}
          sub={stats && `${stats.appUsers} on the app, not invested · ${stats.leads} open leads`}
        />
        <KpiCard
          label="SIP book, monthly"
          to="/orders/sips"
          loading={!stats}
          value={stats && formatCompactINR(stats.sipBook)}
          sub={
            stats && (
              <>
                {stats.sipCount} running SIPs
                {stats.sipFailed > 0 && <span className="text-negative-800"> · {stats.sipFailed} last debit failed</span>}
              </>
            )
          }
        />
      </div>

      {/* Two columns on desktop; in one column (tablet) meetings move up under tasks */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] lg:items-start">
        <div className="contents lg:block lg:min-w-0 lg:space-y-4">
          <TasksSection tasks={tasks} now={now} error={snapshot.error} onRetry={snapshot.reload} onChanged={() => setChanges((n) => n + 1)} />
          <UpdatesSection className="order-3 lg:order-none" updates={updates} error={snapshot.error} onRetry={snapshot.reload} now={now} />
        </div>
        <div className="contents lg:block lg:min-w-0 lg:space-y-4">
          <MeetingsSection className="order-2 lg:order-none" plan={plan} error={snapshot.error} onRetry={snapshot.reload} now={now} />
          <UpcomingDates className="order-4 lg:order-none" reminders={data?.reminders ?? null} error={snapshot.error} onRetry={snapshot.reload} now={now} />
          <MarketSection className="order-5 lg:order-none" market={market.data} error={market.error} onRetry={market.reload} />
          <ResearchSection className="order-6 lg:order-none" items={research.data} error={research.error} onRetry={research.reload} />
        </div>
      </div>
    </div>
  )
}
