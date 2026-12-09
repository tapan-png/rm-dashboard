import { useMemo, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { ArrowLeft, CircleCheck, CircleX, Copy, Gavel, Pencil, Send, Undo2, Archive } from 'lucide-react'
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { effectiveTargets, periodReturns, resolveSlots, setModelStatus, sifSlot, sleeves, softBand, validateModel } from '@/api/allocate'
import { Button } from '@/components/ui/button'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatCompactINR, formatDate, formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Empty, Section } from '@/features/client360/bits'
import { CATEGORY_SLEEVE, SLEEVE_LABEL, type MasterModel, type ModelStats } from '@/types/allocate'
import type { AllocateCtx } from './AllocatePage'
import { FundStatusBadge, Kpi, modelColor, ModelStatusBadge, Pct, RiskScale, SleeveBar } from './bits'
import { ModelOverlays } from './ModelOverlays'
import type { BuilderMode } from './ModelsTab'
import { currentVersion, pc, pp, variantPlans } from './modelsLib'

/** One model portfolio: policy, funds, variants, tilts, checks and history */
export function ModelDetail({ ctx, model: m, by, openBuilder }: { ctx: AllocateCtx; model: MasterModel; by: string; openBuilder: (mode: BuilderMode, base?: MasterModel) => void }) {
  const { data } = ctx
  const stats = data.stats.find((s) => s.modelId === m.id)
  const checks = useMemo(() => validateModel(m, data.universe), [m, data.universe])
  const hardFails = checks.filter((c) => c.hard && !c.ok)
  const [busy, setBusy] = useState(false)
  const [retiring, setRetiring] = useState(false)

  async function status(next: MasterModel['status'], note: string, who: string, msg: string) {
    setBusy(true)
    try {
      await setModelStatus(m.id, next, note, who)
      ctx.reload()
      toast.success(msg)
    } catch {
      toast.error('Couldn’t update the model. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const nextMajor = `v${Number(currentVersion(m).slice(1).split('.')[0] || 0) + 1}.0`

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" className="-ml-2" onClick={() => ctx.goTo('models')}>
        <ArrowLeft />
        All model portfolios
      </Button>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold">{m.name}</h2>
            <span className="font-mono text-xs text-muted-foreground">{m.code}</span>
            <ModelStatusBadge status={m.status} />
            <span className="rounded bg-muted px-1.5 py-px text-xs tabular-nums">{currentVersion(m)}</span>
          </div>
          <p className="mt-1 text-sm">{m.objective}</p>
          <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <dt className="sr-only">Risk</dt>
              <dd>
                <RiskScale level={m.riskLevel} label={m.riskLabel} />
              </dd>
            </div>
            <div>
              <dt className="inline">Horizon: </dt>
              <dd className="inline text-foreground">{m.horizonMin ? `${m.horizonMin}+ years` : 'Any'}</dd>
            </div>
            <div>
              <dt className="inline">Benchmark: </dt>
              <dd className="inline text-foreground">{m.benchmark}</dd>
            </div>
            <div>
              <dt className="inline">Owner: </dt>
              <dd className="inline text-foreground">{m.owner}</dd>
            </div>
            <div>
              <dt className="inline">Review by: </dt>
              <dd className="inline text-foreground">{formatDate(m.reviewOn)}</dd>
            </div>
          </dl>
        </div>
        <div className="flex flex-wrap gap-2">
          {m.status === 'draft' && (
            <>
              <Button variant="outline" size="sm" onClick={() => openBuilder('edit', m)} disabled={busy}>
                <Pencil />
                Edit
              </Button>
              <Button variant="outline" size="sm" onClick={() => openBuilder('duplicate', m)} disabled={busy}>
                <Copy />
                Duplicate
              </Button>
              <Button
                size="sm"
                disabled={busy || hardFails.length > 0}
                title={hardFails.length ? `Fix first: ${hardFails.map((c) => c.label).join('; ')}` : undefined}
                onClick={() => status('ic-review', 'Submitted to IC', by, `${m.name} is with the Investment Committee for review.`)}
              >
                <Send />
                Submit to IC
              </Button>
            </>
          )}
          {m.status === 'ic-review' && (
            <>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => status('draft', 'Sent back by IC', 'IC', `The IC sent ${m.name} back. It’s a draft again, ready to edit.`)}>
                <Undo2 />
                IC: send back
              </Button>
              <Button
                size="sm"
                disabled={busy || hardFails.length > 0}
                onClick={() => status('published', 'Approved by IC', 'IC', `The IC approved ${m.name}. It’s published as ${nextMajor} and RMs can recommend it.`)}
              >
                <Gavel />
                IC: approve and publish
              </Button>
            </>
          )}
          {m.status === 'published' && (
            <>
              <Button variant="outline" size="sm" onClick={() => openBuilder('duplicate', m)}>
                <Copy />
                Duplicate
              </Button>
              <Button variant="outline" size="sm" onClick={() => setRetiring(true)}>
                <Archive />
                Retire
              </Button>
              <Button size="sm" onClick={() => openBuilder('next', m)}>
                <Pencil />
                Edit as new version
              </Button>
            </>
          )}
          {m.status === 'retired' && (
            <Button variant="outline" size="sm" onClick={() => openBuilder('duplicate', m)}>
              <Copy />
              Duplicate as a new draft
            </Button>
          )}
        </div>
      </header>
      {m.status === 'ic-review' && <p className="rounded-lg border border-caution-200 bg-caution-100 px-3 py-2 text-xs text-caution-1000">Waiting for the Investment Committee. The IC buttons are for this demo; a maker can’t approve their own model.</p>}

      <Performance m={m} stats={stats} />

      <Policy m={m} ctx={ctx} />

      <Variants m={m} ctx={ctx} />

      <ModelOverlays ctx={ctx} model={m} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Checks before publishing" description="Hard checks must pass before a model can publish; advisory ones go to the IC as notes.">
          <ul className="divide-y">
            {checks.map((c) => (
              <li key={c.label} className="flex items-start gap-2 py-2 text-sm">
                {c.ok ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-positive-800" /> : <CircleX className={cn('mt-0.5 size-4 shrink-0', c.hard ? 'text-negative-800' : 'text-caution-1000')} />}
                <span className="min-w-0 flex-1">
                  {c.label}
                  <span className="block text-xs text-muted-foreground">{c.detail}</span>
                </span>
                <span className={cn('shrink-0 text-xs', c.ok ? 'text-positive-800' : c.hard ? 'text-negative-800' : 'text-caution-1000')}>
                  {c.ok ? 'Pass' : 'Fail'} · {c.hard ? 'Hard' : 'Advisory'}
                </span>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Version history" description="Strategic and tactical versions come from the IC; generated ones from the engine when research changes a fund.">
          {m.versions.length ? (
            <ol className="divide-y">
              {[...m.versions].reverse().map((v, i) => (
                <li key={`${v.version}-${i}`} className="flex items-start gap-3 py-2 text-sm">
                  <span className="w-12 shrink-0 font-medium tabular-nums">{v.version}</span>
                  <span className="min-w-0 flex-1">
                    {v.note}
                    <span className="block text-xs text-muted-foreground">
                      {formatDate(v.at)} · {v.by} · {v.by === 'Engine' ? 'Generated' : v.note.toLowerCase().includes('tactical') ? 'Tactical' : v.version.startsWith('v0') ? 'Draft' : 'Strategic'}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <Empty>Not published yet.</Empty>
          )}
        </Section>
      </div>

      <Dialog open={retiring} onOpenChange={setRetiring}>
        <DialogContent className="sm:max-w-md" onFocusOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>Retire {m.name}?</DialogTitle>
            <DialogDescription>
              RMs can no longer recommend it to new investors. {stats ? `The ${formatNumber(stats.subscribers)} investors who hold it keep their funds; move them to another model through a rebalance.` : ''} You can’t publish it again, but you can duplicate it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRetiring(false)}>
              Keep it
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={async () => {
                await status('retired', 'Retired', by, `${m.name} is retired. It no longer appears for new recommendations.`)
                setRetiring(false)
              }}
            >
              Retire model
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/* ---------- Performance ---------- */

function Performance({ m, stats }: { m: MasterModel; stats?: ModelStats }) {
  if (!stats)
    return (
      <Section title="Performance">
        <Empty>No investors yet. AUM, returns and risk show once the model is published and funded.</Empty>
      </Section>
    )
  const r = periodReturns(stats)
  const config: ChartConfig = { model: { label: m.name, color: modelColor(m.riskLevel) }, benchmark: { label: 'Benchmark', color: 'var(--muted-foreground)' } }
  const chart = stats.nav.map((p) => ({ ...p, label: format(parseISO(p.month + '-01'), 'MMM yy') }))
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        <Kpi label="AUM" value={formatCompactINR(stats.aum)} />
        <Kpi label="Investors" value={formatNumber(stats.subscribers)} />
        <Kpi label="SIP book, monthly" value={formatCompactINR(stats.sipBook)} />
        <Kpi label="1Y return" value={<Pct value={r.y1.model} />} sub={`Benchmark ${pc(r.y1.bm)}`} />
        <Kpi label="3Y return, yearly" value={<Pct value={r.y3.model} />} sub={`Benchmark ${pc(r.y3.bm)}`} />
        <Kpi label="Volatility" value={pc(stats.volatility)} sub="Yearly, 3Y" />
        <Kpi label="Max drawdown" value={<span className="text-negative-800">−{pc(Math.abs(stats.maxDrawdown))}</span>} sub="Worst fall, 3Y" />
      </div>
      <Section title="Growth of ₹100" description={`36 months against ${m.benchmark}`}>
        <ChartContainer config={config} className="h-64 w-full">
          <LineChart data={chart} margin={{ left: 0, right: 8, top: 8 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} fontSize={12} minTickGap={24} />
            <YAxis tickLine={false} axisLine={false} width={40} fontSize={12} domain={['auto', 'auto']} tickFormatter={(v: number) => `₹${Math.round(v)}`} />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  formatter={(value, name, item) => (
                    <div className="flex w-full items-center justify-between gap-4">
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        <span className="size-2.5 rounded-[2px]" style={{ background: item.color }} />
                        {config[String(name)]?.label}
                      </span>
                      <span className="font-medium text-foreground tabular-nums">₹{Number(value).toFixed(1)}</span>
                    </div>
                  )}
                />
              }
            />
            <Line dataKey="benchmark" type="monotone" stroke="var(--color-benchmark)" strokeWidth={1.5} strokeDasharray="4 3" dot={false} />
            <Line dataKey="model" type="monotone" stroke="var(--color-model)" strokeWidth={2} dot={false} />
          </LineChart>
        </ChartContainer>
        <div className="mt-2 flex gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4" style={{ background: modelColor(m.riskLevel) }} />
            {m.name}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0 w-4 border-t border-dashed border-muted-foreground" />
            Benchmark
          </span>
        </div>
      </Section>
    </>
  )
}

/* ---------- Category policy and resolved funds ---------- */

function Policy({ m, ctx }: { m: MasterModel; ctx: AllocateCtx }) {
  const eff = effectiveTargets(m)
  const mix = sleeves(m, true)
  const slots = resolveSlots(m, ctx.data.universe)
  const sif = sifSlot(m, ctx.data.universe)
  return (
    <>
      <Section
        title="Category policy"
        description="Strategic targets set by the IC; effective targets include live tactical tilts. Drift outside the soft band flags a rebalance."
        action={
          <div className="w-48 shrink-0">
            <SleeveBar equity={mix.equity} debt={mix.debt} gold={mix.gold} />
            <p className="mt-1 text-right text-xs text-muted-foreground tabular-nums">
              Equity {pc(mix.equity)} · Debt {pc(mix.debt)} · Gold {pc(mix.gold)}
            </p>
          </div>
        }
      >
        <div className="-mx-4 overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-medium">Category</th>
                <th className="px-2 py-2 font-medium">Sleeve</th>
                <th className="px-2 py-2 text-right font-medium">Strategic</th>
                <th className="px-2 py-2 text-right font-medium">Effective</th>
                <th className="px-2 py-2 text-right font-medium">Soft band</th>
                <th className="px-2 py-2 text-right font-medium">Tactical range</th>
                <th className="px-2 py-2 text-right font-medium">Hard max</th>
                <th className="px-4 py-2 font-medium">Rank slots</th>
              </tr>
            </thead>
            <tbody>
              {m.categories.map((c) => {
                const e = eff[c.category] ?? c.target
                const delta = e - c.target
                const b = softBand(e)
                return (
                  <tr key={c.category} className="border-b last:border-0">
                    <td className="px-4 py-2 font-medium">{c.category}</td>
                    <td className="px-2 py-2 text-muted-foreground">{SLEEVE_LABEL[CATEGORY_SLEEVE[c.category]]}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{pc(c.target)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      <span className="font-semibold">{pc(e)}</span>
                      {delta !== 0 && <span className="ml-1 text-xs text-brand-800">{pp(delta)}</span>}
                    </td>
                    <td className="px-2 py-2 text-right text-muted-foreground tabular-nums">
                      {pc(Math.max(0, e - b))}–{pc(e + b)}
                    </td>
                    <td className="px-2 py-2 text-right text-muted-foreground tabular-nums">
                      {c.tacticalMin}–{c.tacticalMax}%
                    </td>
                    <td className="px-2 py-2 text-right text-muted-foreground tabular-nums">{c.hardMax}%</td>
                    <td className="px-4 py-2 text-xs tabular-nums">
                      {[...c.slots]
                        .sort((a, b) => a.rank - b.rank)
                        .map((s) => `#${s.rank} ${pc(s.weight)}`)
                        .join(' · ')}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Funds in each slot" description="The engine picks the highest-ranked fund that scores 85+, is preferred or approved, takes new money and isn’t used already.">
        <div className="-mx-4 overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-medium">Slot</th>
                <th className="px-2 py-2 text-right font-medium">Weight</th>
                <th className="px-2 py-2 font-medium">Fund</th>
                <th className="px-2 py-2 text-right font-medium">Score</th>
                <th className="px-2 py-2 font-medium">Status</th>
                <th className="px-2 py-2 text-right font-medium">1Y vs benchmark</th>
                <th className="px-2 py-2 text-right font-medium">TER</th>
                <th className="px-4 py-2 font-medium">Higher-ranked funds skipped</th>
              </tr>
            </thead>
            <tbody>
              {slots.map((s) => (
                <tr key={`${s.category}-${s.rank}`} className="border-b align-top last:border-0">
                  <td className="px-4 py-2 whitespace-nowrap">
                    {s.category} <span className="text-muted-foreground">#{s.rank}</span>
                  </td>
                  <td className="px-2 py-2 text-right font-semibold tabular-nums">{pc(s.weight)}</td>
                  {s.fund ? (
                    <>
                      <td className="px-2 py-2">
                        <span className="block font-medium">{s.fund.name}</span>
                        <span className="text-xs text-muted-foreground">{s.fund.amc}</span>
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">{s.fund.score}</td>
                      <td className="px-2 py-2">
                        <FundStatusBadge status={s.fund.status} />
                      </td>
                      <td className="px-2 py-2 text-right">
                        <Pct value={s.fund.returns.y1} />
                        <span className="block text-xs text-muted-foreground tabular-nums">Benchmark {pc(s.fund.benchmark1y)}</span>
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">{s.fund.ter.toFixed(2)}%</td>
                    </>
                  ) : (
                    <td colSpan={5} className="px-2 py-2 text-negative-800">
                      No eligible fund. This slot blocks publishing.
                    </td>
                  )}
                  <td className="px-4 py-2 text-xs text-muted-foreground">
                    {s.skipped.length ? (
                      <ul className="space-y-0.5">
                        {s.skipped.slice(0, 3).map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                        {s.skipped.length > 3 && <li title={s.skipped.slice(3).join('\n')}>and {s.skipped.length - 3} more</li>}
                      </ul>
                    ) : (
                      'None, top-ranked fund used'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {m.sifSleeve && (
          <div className="mt-4 rounded-lg bg-brand-50 p-3 text-sm">
            <p className="font-medium">SIF sleeve, Advanced variant only (₹25 L and above)</p>
            {sif?.fund ? (
              <p className="mt-1">
                <span className="font-semibold tabular-nums">{pc(m.sifSleeve.pct)}</span> in {sif.fund.name} ({sif.fund.amc}, score {sif.fund.score}) <FundStatusBadge status={sif.fund.status} />, taken pro rata from {m.sifSleeve.fundedFrom.join(', ')}.
              </p>
            ) : (
              <p className="mt-1 text-muted-foreground">No eligible {m.sifSleeve.category.replace('SIF: ', '')} SIF right now; Advanced investors get the plain model.</p>
            )}
          </div>
        )}
      </Section>
    </>
  )
}

/* ---------- Implementation variants ---------- */

function Variants({ m, ctx }: { m: MasterModel; ctx: AllocateCtx }) {
  const plans = variantPlans(m, ctx.data.universe)
  return (
    <Section title="Implementation by ticket size" description="Smaller tickets use fewer funds: the largest slots by weight, keeping at least one fund per sleeve and the model’s equity, debt and gold mix. Advanced adds the SIF sleeve where one is eligible.">
      <div className="-mx-4 overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Variant</th>
              <th className="px-2 py-2 text-right font-medium">Funds</th>
              <th className="w-40 px-2 py-2 font-medium">Equity · debt · gold</th>
              <th className="px-4 py-2 font-medium">Funds and weights</th>
            </tr>
          </thead>
          <tbody>
            {plans.map((p) => (
              <tr key={p.variant.id} className="border-b align-top last:border-0">
                <td className="px-4 py-2">
                  <span className="block font-medium">{p.variant.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {p.variant.ticket} · {p.variant.min}–{p.variant.max} funds
                  </span>
                </td>
                <td className="px-2 py-2 text-right font-semibold tabular-nums">
                  {p.lines.length}
                  {p.short && <span className="block text-xs font-normal text-caution-1000">Model has fewer slots</span>}
                </td>
                <td className="px-2 py-2">
                  <SleeveBar equity={p.sleeves.equity} debt={p.sleeves.debt} gold={p.sleeves.gold} className="mt-1.5" />
                  <span className="mt-1 block text-xs text-muted-foreground tabular-nums">
                    {pc(p.sleeves.equity)} · {pc(p.sleeves.debt)} · {pc(p.sleeves.gold)}
                  </span>
                </td>
                <td className="px-4 py-2">
                  {p.lines.length ? (
                    <ul className="flex flex-wrap gap-1.5">
                      {p.lines.map((l) => (
                        <li key={l.key} className={cn('rounded border px-1.5 py-0.5 text-xs', l.sif && 'border-brand-200 bg-brand-50')} title={`${l.category} #${l.rank}`}>
                          {l.fund?.name ?? l.category} <span className="font-semibold tabular-nums">{pc(l.weight)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-xs text-muted-foreground">No funds resolved.</span>
                  )}
                  {p.sifNote && <p className="mt-1 text-xs text-muted-foreground">{p.sifNote}</p>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  )
}
