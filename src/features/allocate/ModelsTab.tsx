import { useMemo, useState } from 'react'
import { Plus, Search, SlidersHorizontal } from 'lucide-react'
import { periodReturns, sleeves } from '@/api/allocate'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAuth } from '@/hooks/useAuth'
import { formatCompactINR, formatNumber } from '@/lib/format'
import { MODEL_STATUS_LABEL, type MasterModel, type ModelStatus } from '@/types/allocate'
import type { AllocateCtx } from './AllocatePage'
import { ModelStatusBadge, Pct, RiskScale, SleeveBar } from './bits'
import { ModelBuilder } from './ModelBuilder'
import { ModelDetail } from './ModelDetail'
import { activeTilts, currentVersion, draftCopy, fundCount, newModelTemplate, pc } from './modelsLib'

export type BuilderMode = 'new' | 'edit' | 'next' | 'duplicate'

export interface BuilderOpen {
  mode: BuilderMode
  model: MasterModel
}

/** The model portfolios: a list, one model in detail (URL param `model`), and the builder */
export function ModelsTab(ctx: AllocateCtx) {
  const { profile } = useAuth()
  const by = profile?.name ?? 'Portfolio manager'
  const [builder, setBuilder] = useState<BuilderOpen | null>(null)
  const id = ctx.params.get('model')
  const model = id ? ctx.data.models.find((m) => m.id === id) : undefined

  const openBuilder = (mode: BuilderMode, base?: MasterModel) => {
    if (mode === 'new' || !base) setBuilder({ mode: 'new', model: newModelTemplate(by) })
    else if (mode === 'edit') setBuilder({ mode, model: structuredClone(base) })
    else setBuilder({ mode, model: draftCopy(base, ctx.data.models, by, mode === 'duplicate') })
  }

  return (
    <>
      {id ? (
        model ? (
          <ModelDetail key={model.id} ctx={ctx} model={model} by={by} openBuilder={openBuilder} />
        ) : (
          <div className="rounded-xl border bg-card p-10 text-center text-sm">
            <p>We couldn’t find that model portfolio.</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => ctx.goTo('models')}>
              See all model portfolios
            </Button>
          </div>
        )
      ) : (
        <ModelList ctx={ctx} onNew={() => openBuilder('new')} />
      )}
      {builder && (
        <ModelBuilder
          open={builder}
          models={ctx.data.models}
          universe={ctx.data.universe}
          by={by}
          onClose={() => setBuilder(null)}
          onSaved={(savedId) => {
            setBuilder(null)
            ctx.reload()
            ctx.goTo('models', { model: savedId })
          }}
        />
      )}
    </>
  )
}

const ALL = 'all'

function ModelList({ ctx, onNew }: { ctx: AllocateCtx; onNew: () => void }) {
  const { data } = ctx
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<string>(ALL)
  const [risk, setRisk] = useState<string>(ALL)

  const rows = useMemo(
    () =>
      data.models.map((m) => {
        const stats = data.stats.find((s) => s.modelId === m.id)
        return { m, stats, ret: stats ? periodReturns(stats) : null, mix: sleeves(m, true), funds: fundCount(m, data.universe), tilts: activeTilts(m).length }
      }),
    [data],
  )
  const term = q.trim().toLowerCase()
  const shown = rows.filter(
    (r) => (status === ALL || r.m.status === status) && (risk === ALL || r.m.riskLevel === Number(risk)) && (!term || r.m.name.toLowerCase().includes(term) || r.m.code.toLowerCase().includes(term)),
  )
  const filtered = status !== ALL || risk !== ALL || !!term
  const open = (m: MasterModel) => ctx.goTo('models', { model: m.id })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Model name or code" className="pl-8" aria-label="Search model portfolios" />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-40" aria-label="Status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {(Object.keys(MODEL_STATUS_LABEL) as ModelStatus[]).map((s) => (
              <SelectItem key={s} value={s}>
                {MODEL_STATUS_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={risk} onValueChange={setRisk}>
          <SelectTrigger className="w-40" aria-label="Risk level">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All risk levels</SelectItem>
            {[1, 2, 3, 4, 5, 6].map((l) => (
              <SelectItem key={l} value={String(l)}>
                Risk level {l}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button className="ml-auto" onClick={onNew}>
          <Plus />
          New model
        </Button>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        {shown.length === 0 ? (
          <div className="flex flex-col items-center gap-3 p-10 text-center text-sm text-muted-foreground">
            {filtered ? 'No model portfolios match these filters.' : 'No model portfolios yet.'}
            {filtered ? (
              <Button variant="outline" size="sm" onClick={() => (setQ(''), setStatus(ALL), setRisk(ALL))}>
                Clear filters
              </Button>
            ) : (
              <Button size="sm" onClick={onNew}>
                <Plus />
                New model
              </Button>
            )}
          </div>
        ) : (
          <Table className="min-w-[1100px]">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-xs">Model</TableHead>
                <TableHead className="text-xs">Risk</TableHead>
                <TableHead className="text-xs">Horizon</TableHead>
                <TableHead className="text-xs">Status</TableHead>
                <TableHead className="w-44 text-xs">Equity · debt · gold</TableHead>
                <TableHead className="text-right text-xs">Investors</TableHead>
                <TableHead className="text-right text-xs">AUM</TableHead>
                <TableHead className="text-right text-xs">1Y vs benchmark</TableHead>
                <TableHead className="text-right text-xs">3Y vs benchmark</TableHead>
                <TableHead className="text-right text-xs">Funds</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map(({ m, stats, ret, mix, funds, tilts }) => (
                <TableRow key={m.id} className="cursor-pointer" tabIndex={0} onClick={() => open(m)} onKeyDown={(e) => e.key === 'Enter' && open(m)}>
                  <TableCell className="align-top">
                    <span className="block font-medium">{m.name}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs text-muted-foreground">{m.code}</span>
                      {tilts > 0 && (
                        <span className="inline-flex items-center gap-1 rounded bg-brand-100 px-1.5 py-px text-xs text-brand-800" title="An IC-approved tactical tilt is live">
                          <SlidersHorizontal className="size-3" />
                          Tilt live
                        </span>
                      )}
                    </span>
                  </TableCell>
                  <TableCell className="align-top">
                    <RiskScale level={m.riskLevel} label={m.riskLabel} />
                  </TableCell>
                  <TableCell className="align-top text-sm whitespace-nowrap tabular-nums">{m.horizonMin ? `${m.horizonMin}+ yrs` : 'Any'}</TableCell>
                  <TableCell className="align-top">
                    <span className="flex flex-col items-start gap-0.5">
                      <ModelStatusBadge status={m.status} />
                      <span className="text-xs text-muted-foreground tabular-nums">{currentVersion(m)}</span>
                    </span>
                  </TableCell>
                  <TableCell className="align-top">
                    <SleeveBar equity={mix.equity} debt={mix.debt} gold={mix.gold} className="mt-1.5" />
                    <span className="mt-1 block text-xs text-muted-foreground tabular-nums">
                      {pc(mix.equity)} · {pc(mix.debt)} · {pc(mix.gold)}
                    </span>
                  </TableCell>
                  <TableCell className="text-right align-top text-sm tabular-nums">{stats ? formatNumber(stats.subscribers) : '–'}</TableCell>
                  <TableCell className="text-right align-top text-sm font-semibold tabular-nums">{stats ? formatCompactINR(stats.aum) : '–'}</TableCell>
                  <TableCell className="text-right align-top text-sm">
                    {ret ? (
                      <>
                        <Pct value={ret.y1.model} className="font-medium" />
                        <span className="block text-xs text-muted-foreground tabular-nums">Benchmark {pc(ret.y1.bm)}</span>
                      </>
                    ) : (
                      <span className="text-muted-foreground">–</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right align-top text-sm">
                    {ret ? (
                      <>
                        <Pct value={ret.y3.model} className="font-medium" />
                        <span className="block text-xs text-muted-foreground tabular-nums">Benchmark {pc(ret.y3.bm)}</span>
                      </>
                    ) : (
                      <span className="text-muted-foreground">–</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right align-top text-sm tabular-nums">{funds}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Mix shows effective targets, with live tactical tilts applied. 3Y returns are yearly. New models show figures once investors hold them.</p>
    </div>
  )
}
