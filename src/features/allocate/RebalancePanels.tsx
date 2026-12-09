import { useState } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { actionableOf, driftByCategory, effectiveTargets, resolveSlots, setFundStatus, softBand, type AllocateData } from '@/api/allocate'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatCompactINR, formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'
import { FUND_STATUS_LABEL, type FundStatus, type HealthState, type MasterModel, type Priority, type UniverseFund } from '@/types/allocate'
import { Empty, Section } from '@/features/client360/bits'
import { FundStatusBadge, modelColor, PRIORITY_STYLE } from './bits'
import { PRIORITY_META, type EventPrefill } from './rebalanceShared'

/* ---------- Action queue ---------- */

const QUEUE: { key: HealthState; p: Priority | null; label: string; window: string }[] = [
  { key: 'p0', p: 'P0', label: PRIORITY_META.P0.label, window: PRIORITY_META.P0.window },
  { key: 'p1', p: 'P1', label: PRIORITY_META.P1.label, window: PRIORITY_META.P1.window },
  { key: 'p2', p: 'P2', label: PRIORITY_META.P2.label, window: PRIORITY_META.P2.window },
  { key: 'p3', p: 'P3', label: PRIORITY_META.P3.label, window: PRIORITY_META.P3.window },
  { key: 'deviation', p: 'P4', label: 'Monitoring', window: 'Drift, no action yet' },
  { key: 'stale', p: null, label: 'Data refresh', window: 'Holdings out of date' },
]

export function ActionQueue({ data }: { data: AllocateData }) {
  const total = (k: HealthState) => data.stats.reduce((s, x) => s + x.health[k], 0)
  const rows = data.models.map((m) => ({ m, st: data.stats.find((s) => s.modelId === m.id) })).filter((r) => r.st)
  const actionable = data.stats.reduce((s, x) => s + actionableOf(x.health), 0)
  return (
    <Section title="Action queue" description={`${formatNumber(actionable)} investors need a proposal across all models; each one gets a review window by priority.`}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {QUEUE.map((q) => (
          <div key={q.key} className="rounded-lg border p-3">
            <div className="flex items-center gap-1.5">
              {q.p ? <span className={cn('rounded px-1.5 py-px text-xs font-medium', PRIORITY_STYLE[q.p])}>{q.p}</span> : <span className="rounded bg-muted px-1.5 py-px text-xs font-medium text-muted-foreground">Data</span>}
              <span className="truncate text-xs text-muted-foreground">{q.label}</span>
            </div>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums">{formatNumber(total(q.key))}</p>
            <p className="text-xs text-muted-foreground">{q.window}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Model</TableHead>
              {QUEUE.map((q) => (
                <TableHead key={q.key} className="text-right">
                  {q.p ?? 'Stale'}
                </TableHead>
              ))}
              <TableHead className="text-right">Need action</TableHead>
              <TableHead className="text-right">Investors</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ m, st }) => (
              <TableRow key={m.id}>
                <TableCell>
                  <span className="flex items-center gap-2">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: modelColor(m.riskLevel) }} aria-hidden />
                    {m.name}
                  </span>
                </TableCell>
                {QUEUE.map((q) => (
                  <TableCell key={q.key} className={cn('text-right tabular-nums', !st!.health[q.key] && 'text-muted-foreground')}>
                    {formatNumber(st!.health[q.key])}
                  </TableCell>
                ))}
                <TableCell className="text-right font-medium tabular-nums">{formatNumber(actionableOf(st!.health))}</TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">{formatNumber(st!.subscribers)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Section>
  )
}

/* ---------- Drift monitor ---------- */

export function DriftMonitor({ models, onCreate }: { models: MasterModel[]; onCreate: (p: EventPrefill) => void }) {
  const live = models.filter((m) => m.status === 'published')
  const [id, setId] = useState(live[live.length - 1]?.id ?? '')
  const m = live.find((x) => x.id === id)
  if (!m) return <Section title="Drift monitor"><Empty>No published models to monitor.</Empty></Section>
  const eff = effectiveTargets(m)
  const rows = driftByCategory(m)
  const scale = Math.max(10, ...rows.flatMap((r) => [r.over, r.under]))
  const worst = [...rows].sort((a, b) => Math.max(b.over, b.under) - Math.max(a.over, a.under)).slice(0, 2)

  const create = () =>
    onCreate({
      type: 'drift',
      modelIds: [m.id],
      title: `Drift correction: ${m.name}`,
      reason: `Investors outside the soft band for two weekly observations, mostly ${worst.map((w) => `${w.category.toLowerCase()} (${w.over >= w.under ? `${w.over}% over` : `${w.under}% under`})`).join(' and ')}.`,
      implementation: 'contribution-first',
      priority: 'P2',
    })

  return (
    <Section
      title="Drift monitor"
      description="Share of each model’s investors outside the soft band, by category"
      action={
        <Button size="sm" variant="outline" onClick={create}>
          <Plus /> Create drift event
        </Button>
      }
    >
      <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Model">
        {live.map((x) => (
          <button
            key={x.id}
            role="tab"
            aria-selected={x.id === id}
            onClick={() => setId(x.id)}
            className={cn('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs', x.id === id ? 'border-primary bg-brand-50 font-medium' : 'text-muted-foreground hover:bg-muted')}
          >
            <span className="size-2 rounded-full" style={{ background: modelColor(x.riskLevel) }} aria-hidden />
            {x.name}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Category</th>
              <th className="py-2 pr-3 text-right font-medium">Target</th>
              <th className="py-2 pr-3 text-right font-medium">Effective</th>
              <th className="py-2 pr-3 text-right font-medium">Soft band</th>
              <th className="w-[40%] py-2 font-medium">
                <span className="flex justify-between">
                  <span>Under band</span>
                  <span>Over band</span>
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const row = m.categories.find((c) => c.category === r.category)!
              const e = eff[r.category] ?? row.target
              const band = softBand(e)
              return (
                <tr key={r.category} className="border-b last:border-0">
                  <td className="py-2 pr-3">{r.category}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{row.target}%</td>
                  <td className={cn('py-2 pr-3 text-right tabular-nums', e !== row.target && 'font-medium')}>{+e.toFixed(1)}%</td>
                  <td className="py-2 pr-3 text-right text-xs tabular-nums text-muted-foreground">
                    ±{+band.toFixed(1)} pp ({+(e - band).toFixed(1)}–{+(e + band).toFixed(1)}%)
                  </td>
                  <td className="py-2">
                    <div className="grid grid-cols-2 items-center gap-0" aria-label={`${r.under}% of investors under, ${r.over}% over`}>
                      <div className="flex items-center justify-end gap-1.5 border-r pr-1">
                        <span className={cn('text-xs tabular-nums', r.under >= 5 ? 'font-medium' : 'text-muted-foreground')}>{r.under}%</span>
                        <span className="h-3 rounded-l-sm" style={{ width: `${(r.under / scale) * 70}%`, background: 'var(--chart-2)' }} />
                      </div>
                      <div className="flex items-center gap-1.5 pl-1">
                        <span className="h-3 rounded-r-sm" style={{ width: `${(r.over / scale) * 70}%`, background: 'var(--chart-1)' }} />
                        <span className={cn('text-xs tabular-nums', r.over >= 5 ? 'font-medium' : 'text-muted-foreground')}>{r.over}%</span>
                      </div>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Soft band is ± the smaller of 5 pp and 20% of the target. Two weekly observations outside it trigger action; trades under max(₹1,000, the scheme minimum) are skipped. If SIPs close the gap within 90 days the fix is contribution-first, otherwise a P2 minimum sale. Hard breaches skip the waiting period.
      </p>
    </Section>
  )
}

/* ---------- Fund watchlist ---------- */

const STATUSES = Object.keys(FUND_STATUS_LABEL) as FundStatus[]

/** Where a flagged fund sits in each model if research hadn't flagged it, and the money that implies */
function exposureOf(f: UniverseFund, data: AllocateData) {
  const list = data.universe.map((x) => (x.id === f.id ? { ...x, status: 'preferred' as const, open: true, score: Math.max(x.score, 85) } : x))
  const out: { model: MasterModel; weight: number; picked: boolean; aum: number }[] = []
  for (const m of data.models.filter((x) => x.status === 'published')) {
    const w = resolveSlots(m, list)
      .filter((s) => s.fund?.id === f.id)
      .reduce((s, x) => s + x.weight, 0)
    const aum = data.stats.find((s) => s.modelId === m.id)?.aum ?? 0
    if (w > 0) {
      out.push({ model: m, weight: w, picked: true, aum: (aum * w) / 100 })
      continue
    }
    // Not in a slot now: legacy units, estimated as an even share of the category's weight
    if (!m.categories.some((c) => c.category === f.category)) continue
    const catWeight = effectiveTargets(m)[f.category] ?? 0
    const peers = data.universe.filter((x) => x.category === f.category).length || 1
    out.push({ model: m, weight: catWeight / peers, picked: false, aum: (aum * catWeight) / 100 / peers })
  }
  // Only the models whose slots pick it, when there are any; otherwise every model holding the category
  const picked = out.filter((o) => o.picked)
  return picked.length ? picked : out
}

export function FundWatchlist({ data, onCreate, reload }: { data: AllocateData; onCreate: (p: EventPrefill) => void; reload: () => void }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [flagId, setFlagId] = useState('')
  const [flagStatus, setFlagStatus] = useState<FundStatus>('review')
  const flagged = data.universe.filter((f) => f.status === 'hold-only' || f.status === 'review' || f.status === 'exit' || !f.open)

  const change = async (f: UniverseFund, status: FundStatus) => {
    setBusy(f.id)
    try {
      await setFundStatus(f.id, status)
      toast.success(`${f.name} is now ${FUND_STATUS_LABEL[status].toLowerCase()}`)
      reload()
    } catch {
      toast.error('Couldn’t change the status. Try again.')
    } finally {
      setBusy(null)
    }
  }

  const start = (f: UniverseFund, modelIds: string[]) => {
    const type = f.status === 'exit' ? 'fund-exit' : f.status === 'review' ? 'fund-replacement' : 'hold-only'
    const to = data.universe.filter((x) => x.category === f.category && x.id !== f.id && x.open && (x.status === 'preferred' || x.status === 'approved')).sort((a, b) => b.score - a.score)[0]
    onCreate({
      type,
      modelIds,
      fromFundId: f.id,
      toFundId: type === 'fund-replacement' ? to?.id : undefined,
      title: type === 'fund-exit' ? `Exit ${f.name}` : type === 'fund-replacement' ? `Replace ${f.name}${to ? ` with ${to.name}` : ''}` : `Hold ${f.name}: redirect SIPs`,
      reason: `Research status ${FUND_STATUS_LABEL[f.status].toLowerCase()}${f.open ? '' : ', closed to new money'}; score ${f.score}.`,
      priority: type === 'fund-exit' ? 'P1' : 'P2',
      implementation: type === 'hold-only' ? 'contribution-first' : 'staged-sale',
    })
  }

  return (
    <Section title="Fund watchlist" description="Funds research has flagged, the models that would hold them, and the money exposed">
      {!flagged.length ? (
        <Empty>No funds are flagged right now.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fund</TableHead>
                <TableHead className="text-right">Score</TableHead>
                <TableHead>Research status</TableHead>
                <TableHead>Models</TableHead>
                <TableHead className="text-right">AUM exposed, est.</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {flagged.map((f) => {
                const exp = exposureOf(f, data)
                const aum = exp.reduce((s, x) => s + x.aum, 0)
                return (
                  <TableRow key={f.id}>
                    <TableCell className="min-w-44 max-w-64 whitespace-normal">
                      <p className="font-medium">{f.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {f.category}
                        {!f.open && ' · Closed to new money'}
                      </p>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{f.score}</TableCell>
                    <TableCell>
                      <Select value={f.status} onValueChange={(v) => change(f, v as FundStatus)} disabled={busy === f.id}>
                        <SelectTrigger size="sm" className="w-36" aria-label={`Research status for ${f.name}`}>
                          <SelectValue>
                            <FundStatusBadge status={f.status} />
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {STATUSES.map((s) => (
                            <SelectItem key={s} value={s}>
                              {FUND_STATUS_LABEL[s]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="max-w-56 whitespace-normal text-xs">
                      {exp.length ? (
                        exp.map((x) => (
                          <span key={x.model.id} className="mr-2 inline-flex items-center gap-1">
                            <span className="size-2 rounded-full" style={{ background: modelColor(x.model.riskLevel) }} aria-hidden />
                            {x.model.name}
                            {x.picked && <span className="tabular-nums text-muted-foreground">{+x.weight.toFixed(1)}%</span>}
                          </span>
                        ))
                      ) : (
                        <span className="text-muted-foreground">None</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{exp.length ? <span title={exp.some((x) => x.picked) ? 'Model AUM × slot weight' : 'Estimated legacy units: model AUM × category weight, split evenly across the category’s funds'}>{exp.some((x) => x.picked) ? '' : '~'}{formatCompactINR(aum)}</span> : <span className="text-muted-foreground">–</span>}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => start(f, exp.map((x) => x.model.id))} disabled={!exp.length}>
                        Start event
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-end gap-2 border-t pt-4">
        <div className="min-w-0 flex-1 basis-60">
          <p className="mb-1 text-xs text-muted-foreground">Flag another fund</p>
          <Select value={flagId} onValueChange={setFlagId}>
            <SelectTrigger size="sm" className="w-full" aria-label="Fund to flag">
              <SelectValue placeholder="Pick a fund" />
            </SelectTrigger>
            <SelectContent>
              {data.universe
                .filter((f) => !flagged.includes(f))
                .map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.name} · {f.category}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <Select value={flagStatus} onValueChange={(v) => setFlagStatus(v as FundStatus)}>
          <SelectTrigger size="sm" className="w-36" aria-label="New status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(['hold-only', 'review', 'exit'] as FundStatus[]).map((s) => (
              <SelectItem key={s} value={s}>
                {FUND_STATUS_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          size="sm"
          disabled={!flagId || busy !== null}
          onClick={() => {
            const f = data.universe.find((x) => x.id === flagId)
            if (f) change(f, flagStatus).then(() => setFlagId(''))
          }}
        >
          Apply
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Models pick up a status change on their next generated version; an event tells investors already holding the fund what to do.</p>
    </Section>
  )
}
