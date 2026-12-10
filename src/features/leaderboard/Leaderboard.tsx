import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Info } from 'lucide-react'
import { getLeaderboard, subscribeLeaderboard } from '@/api/leaderboard'
import { subscribeCustomers } from '@/api/customers'
import { PageHeader } from '@/components/shared/PageHeader'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty } from '@/features/client360/bits'
import { useAuth } from '@/hooks/useAuth'
import { isAdmin } from '@/lib/roles'
import { cn } from '@/lib/utils'
import { LoadError, PeriodToggle } from './bits'
import { MyKras } from './MyKras'
import { RmSheet } from './RmSheet'
import { TargetsDialog } from './TargetsDialog'
import { TeamView } from './TeamView'
import type { LeaderboardData, Period } from './types'

type View = 'team' | 'mine'

/**
 * Dashboard › Leaderboard. RMs see their own KRAs, nudges and rank; admins also
 * get the team view with every RM's KRAs, activity and targets. The Investment
 * Committee isn't measured on KRAs, so it sees the team standings read-only.
 */
export function Leaderboard() {
  const { profile } = useAuth()
  const admin = isAdmin(profile.role)
  const ic = profile.role === 'ic'
  const [params, setParams] = useSearchParams()
  const period: Period = params.get('period') === 'fy' ? 'fy' : 'quarter'
  const view: View = admin && params.get('view') === 'mine' ? 'mine' : 'team'
  const [loaded, setLoaded] = useState<{ period: Period; data: LeaderboardData } | null>(null)
  const [error, setError] = useState(false)
  const [version, setVersion] = useState(0)
  const [openRm, setOpenRm] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1)
    const a = subscribeLeaderboard(bump)
    const b = subscribeCustomers(bump)
    return () => {
      a()
      b()
    }
  }, [])

  useEffect(() => {
    let live = true
    getLeaderboard(period)
      .then((data) => {
        if (!live) return
        setLoaded({ period, data })
        setError(false)
      })
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [period, version])

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const data = loaded?.period === period ? loaded.data : null
  const me = data?.rms.find((r) => r.rmId === profile.id)
  const showTeam = ic || (admin && view === 'team')
  const open = data?.rms.find((r) => r.rmId === openRm)
  const edit = data?.rms.find((r) => r.rmId === editing)

  const description = ic
    ? 'How the RM team is tracking against its KRAs.'
    : showTeam
      ? 'How every RM is tracking against their KRAs: targets, pace, activity and sales. Select an RM for the detail or to set targets.'
      : 'Your KRAs against target, what would close the gaps, and where you stand among the RMs.'

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Leaderboard"
        description={description}
        actions={<PeriodToggle value={period} onChange={(p) => set('period', p === 'quarter' ? null : p)} />}
      />

      {ic && (
        <p className="mb-5 flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span>The leaderboard measures RMs, so there are no KRAs for the Investment Committee. You can see the team’s standings here, read-only.</span>
        </p>
      )}

      {admin && (
        <div className="mb-5 flex gap-1 border-b" role="tablist" aria-label="Leaderboard views">
          {(
            [
              ['team', 'Team'],
              ['mine', 'My KRAs'],
            ] as [View, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              onClick={() => set('view', id === 'team' ? null : id)}
              className={cn(
                '-mb-px border-b-2 px-3 py-2 text-sm transition-colors',
                view === id ? 'border-brand-700 font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {error && !data ? (
        <LoadError what="the leaderboard" onRetry={() => {
            setError(false)
            setVersion((v) => v + 1)
          }} />
      ) : !data ? (
        <LoadingState />
      ) : data.rms.length === 0 ? (
        <Empty>No RMs on the team yet.</Empty>
      ) : showTeam ? (
        <TeamView data={data} meId={profile.id} readOnly={ic} onOpen={setOpenRm} />
      ) : me ? (
        <MyKras data={data} me={me} />
      ) : (
        <Empty>You’re not on the RM team yet, so there are no KRAs to show. Ask an admin to add you.</Empty>
      )}

      {data && open && !editing && (
        <RmSheet rm={open} n={data.rms.length} period={data.period} canEdit={admin} onEditTargets={() => setEditing(open.rmId)} onClose={() => setOpenRm(null)} />
      )}
      {data && edit && <TargetsDialog rm={edit} period={data.period} onClose={() => setEditing(null)} />}
    </div>
  )
}

function LoadingState() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading the leaderboard">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-lg" />
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-40 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  )
}
