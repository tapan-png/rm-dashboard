import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCheck } from 'lucide-react'
import { formatTurnaround, getIcData, IC_KIND_LABEL, turnaroundHours, waitingDays, type IcData, type IcKind, type IcRequest } from '@/api/ic'
import { KpiCard } from '@/components/shared/KpiCard'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatCompactINR } from '@/lib/format'
import { BulkApproveDialog } from './BulkApproveDialog'
import { DecidedList } from './DecidedList'
import { waitingLabel } from './icFormat'
import { PendingQueue } from './PendingQueue'
import { RequestSheet } from './RequestSheet'

type Tab = 'pending' | 'decided'

const PLURAL: Record<IcKind, [string, string]> = {
  proposal: ['proposal', 'proposals'],
  model: ['model', 'models'],
  tilt: ['tilt', 'tilts'],
  event: ['event', 'events'],
  'us-rebalance': ['US rebalance', 'US rebalances'],
}

/**
 * The Investment Committee's workspace: everything waiting for approval
 * (tailored client proposals, model portfolios, tactical tilts, rebalance
 * events), each in full, with approve or send back and a decision history.
 */
export function InvestmentCommittee() {
  const [params, setParams] = useSearchParams()
  const tab: Tab = params.get('tab') === 'decided' ? 'decided' : 'pending'
  const [data, setData] = useState<IcData | null>(null)
  const [error, setError] = useState(false)
  const [version, setVersion] = useState(0)
  const [bulk, setBulk] = useState(false)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let live = true
    getIcData()
      .then((d) => live && (setData(d), setError(false)))
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [version])

  const openKey = params.get('request')
  const open = data?.pending.find((r) => r.key === openKey) ?? null
  const setParam = (k: string, v: string | null) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        if (v === null) next.delete(k)
        else next.set(k, v)
        return next
      },
      { replace: k === 'request' && v === null },
    )

  const lowRisk = useMemo(() => data?.pending.filter((r) => r.lowRisk) ?? [], [data])

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Investment Committee"
        description="Approve or send back what goes beyond a model portfolio or an RM’s limit: tailored client proposals, model changes, tactical tilts and rebalance events."
        actions={
          lowRisk.length > 0 && tab === 'pending' ? (
            <Button variant="outline" onClick={() => setBulk(true)}>
              <CheckCheck />
              Approve {lowRisk.length} low-risk
            </Button>
          ) : undefined
        }
      />

      {error ? (
        <div className="rounded-lg border p-10 text-center text-sm">
          <p>Couldn’t load the IC queue.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={reload}>
            Try again
          </Button>
        </div>
      ) : !data ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-80" />
        </div>
      ) : (
        <>
          <Kpis data={data} onPending={() => setParam('tab', null)} onDecided={() => setParam('tab', 'decided')} />
          <Tabs value={tab} onValueChange={(v) => setParam('tab', v === 'decided' ? 'decided' : null)} className="mt-6">
            <TabsList className="mb-3">
              <TabsTrigger value="pending" className="flex-none px-4">
                Waiting <span className="tabular-nums">{data.pending.length}</span>
              </TabsTrigger>
              <TabsTrigger value="decided" className="flex-none px-4">
                Decided <span className="tabular-nums">{data.decided.length}</span>
              </TabsTrigger>
            </TabsList>
            <TabsContent value="pending">
              <PendingQueue pending={data.pending} asOf={data.asOf} onOpen={(r) => setParam('request', r.key)} />
            </TabsContent>
            <TabsContent value="decided">
              <DecidedList decided={data.decided} />
            </TabsContent>
          </Tabs>
          <RequestSheet request={open} models={data.models} universe={data.universe} onClose={() => setParam('request', null)} onDecided={reload} />
          <BulkApproveDialog key={String(bulk)} items={lowRisk} open={bulk} onClose={() => setBulk(false)} onDone={reload} />
        </>
      )}
    </div>
  )
}

function Kpis({ data, onPending, onDecided }: { data: IcData; onPending: () => void; onDecided: () => void }) {
  const now = new Date(data.asOf)
  const { pending, decided } = data
  const byKind = (Object.keys(PLURAL) as IcKind[])
    .map((k) => [k, pending.filter((r) => r.kind === k).length] as const)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${n} ${PLURAL[k][n === 1 ? 0 : 1]}`)
    .join(' · ')
  const oldest: IcRequest | undefined = [...pending].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))[0]
  const oldestDays = oldest ? waitingDays(oldest.submittedAt, now) : 0
  const proposals = pending.filter((r) => r.kind === 'proposal')
  const tickets = proposals.reduce((s, r) => s + (r.ticket ?? 0), 0)
  const month = now.toISOString().slice(0, 7)
  const thisMonth = decided.filter((d) => d.at && d.at.slice(0, 7) === month)
  const approved = thisMonth.filter((d) => d.approve).length
  const since = new Date(now.getTime() - 90 * 86400000).toISOString()
  const turn = decided.filter((d) => d.at && d.at >= since).map(turnaroundHours).filter((h): h is number => h !== undefined)
  const avg = turn.length ? turn.reduce((s, h) => s + h, 0) / turn.length : undefined

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      <KpiCard label="Waiting for the IC" value={pending.length} sub={byKind || 'Nothing pending'} onClick={onPending} />
      <KpiCard label="Oldest waiting" value={oldest ? waitingLabel(oldestDays) : '–'} sub={oldest ? `${IC_KIND_LABEL[oldest.kind]}: ${oldest.title}` : 'Queue is clear'} tone={oldestDays >= 5 ? 'warn' : undefined} />
      <KpiCard label="Proposal tickets waiting" value={formatCompactINR(tickets)} sub={`Lump sum + a year of SIP, ${proposals.length} ${proposals.length === 1 ? 'proposal' : 'proposals'}`} />
      <KpiCard label="Decided this month" value={thisMonth.length} sub={`${approved} approved · ${thisMonth.length - approved} sent back`} onClick={onDecided} />
      <KpiCard label="Average turnaround" value={formatTurnaround(avg)} sub={turn.length ? `Last 90 days, ${turn.length} decisions` : 'No decisions in 90 days'} />
    </div>
  )
}
