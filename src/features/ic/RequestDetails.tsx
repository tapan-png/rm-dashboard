import { ArrowRight, CircleAlert, CircleCheck, CircleX } from 'lucide-react'
import { defaultModelFor, profileOf } from '@/api/customers'
import { effectiveTargets, resolveSlots, validateModel } from '@/api/allocate'
import type { IcRequest } from '@/api/ic'
import { formatCompactINR, formatDate, formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'
import { productName } from '@/mocks/engagement'
import { RISK_LEVELS } from '@/features/client360/risk'
import { capLabel, groupActions } from '@/features/client360/model/proposalPlan'
import { FundStatusBadge, PriorityBadge, RiskScale } from '@/features/allocate/bits'
import { PRIORITY_META } from '@/features/allocate/rebalanceShared'
import { ACTION_LABEL, type ProposalActionKind } from '@/types/engagement'
import { EVENT_TYPE_LABEL, IMPLEMENTATION_LABEL, type AllocCategory, type MasterModel, type UniverseFund } from '@/types/allocate'
import { BUCKET_LABEL, BUCKET_ORDER, type AssetBucket } from '@/types/portfolio'
import { Delta, Fact, Facts, Section } from './bits'

type Of<K extends IcRequest['kind']> = Extract<IcRequest, { kind: K }>

const KIND_STYLE: Record<ProposalActionKind, string> = {
  hold: 'bg-muted text-muted-foreground',
  buy: 'bg-positive-100 text-positive-900',
  sell: 'bg-negative-100 text-negative-800',
  switch: 'bg-caution-100 text-caution-1000',
  sip: 'bg-brand-100 text-brand-800',
  stp: 'bg-brand-100 text-brand-800',
  swp: 'bg-brand-100 text-brand-800',
}
const MONTHLY: ProposalActionKind[] = ['sip', 'stp', 'swp']

function Reasons({ reasons, title = 'Why it needs the IC' }: { reasons: string[]; title?: string }) {
  if (!reasons.length) return null
  return (
    <Section title={title}>
      <ul className="space-y-1.5">
        {reasons.map((r) => (
          <li key={r} className="flex items-start gap-2 text-sm">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-caution-800" aria-hidden />
            <span>{r}</span>
          </li>
        ))}
      </ul>
    </Section>
  )
}

/* ---------- Tailored proposal ---------- */

export function ProposalDetail({ r }: { r: Of<'proposal'> }) {
  const { proposal: p, client, model } = r
  const profile = client ? profileOf(client) : undefined
  const profileModel = client ? defaultModelFor(client) : undefined
  const lines = [...p.lines].sort((a, b) => b.weight - a.weight || b.modelWeight - a.modelWeight)
  const changed = lines.filter((l) => l.weight !== l.modelWeight).length
  const buckets = p.before && p.after ? BUCKET_ORDER.filter((k) => p.before!.buckets[k] || p.after!.buckets[k]) : []
  const caps = p.before && p.after ? ['large', 'mid', 'small', 'us'].filter((k) => p.before!.caps[k] || p.after!.caps[k]) : []

  return (
    <div className="space-y-6">
      <Section title="Client">
        <Facts>
          {client ? (
            <>
              <Fact label="Risk profile">
                {profile ? `${RISK_LEVELS[profile.risk.level].label} (level ${profile.risk.level} of 5)` : client.riskProfile}
                <span className="text-muted-foreground"> · assessed {profile ? formatDate(profile.risk.assessedAt) : '–'}</span>
              </Fact>
              <Fact label="With Billions">
                <span className="font-semibold tabular-nums">{formatCompactINR(client.aum)}</span>
                <span className="text-muted-foreground">
                  {' '}
                  · {client.segment} · {client.city}
                </span>
              </Fact>
              <Fact label="Model for their profile">{profileModel?.name ?? '–'}</Fact>
            </>
          ) : (
            <Fact label="Client">Not found</Fact>
          )}
          <Fact label="Model proposed">
            {model?.name ?? p.modelId}
            {model && profileModel && model.id !== profileModel.id && <span className="ml-2 text-xs text-caution-1000">Not their profile’s model</span>}
          </Fact>
        </Facts>
      </Section>

      <Section title="Money">
        <div className="grid grid-cols-3 gap-4">
          <Figure label="Lump sum now" value={formatCompactINR(p.lumpsum)} />
          <Figure label="SIP a month" value={formatCompactINR(p.sip)} />
          <Figure label="Ticket (lump sum + 12 × SIP)" value={formatCompactINR(r.ticket ?? 0)} />
        </div>
      </Section>

      <Reasons reasons={r.reasons} />

      {p.note && (
        <Section title="RM’s note to the client">
          <p className="border-l-2 pl-3 text-sm">{p.note}</p>
          {p.differences.length > 0 && <p className="text-xs text-muted-foreground">What’s different: {p.differences.join(' · ')}</p>}
        </Section>
      )}

      <Section title="Plan against the model" aside={changed ? `${changed} ${changed === 1 ? 'fund differs' : 'funds differ'}` : 'Model as it is'}>
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              <th className="py-1.5 text-left font-medium">Fund</th>
              <th className="w-16 py-1.5 text-right font-medium">Model</th>
              <th className="w-16 py-1.5 text-right font-medium">Plan</th>
              <th className="w-20 py-1.5 text-right font-medium">Change</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.productId} className={cn('border-b border-dashed last:border-0 align-top', l.weight !== l.modelWeight && 'bg-caution-100/40')}>
                <td className="py-1.5 pr-2">
                  {productName(l.productId)}
                  {l.modelWeight === 0 && <span className="ml-1.5 text-xs text-caution-1000">Not in model</span>}
                  {l.weight === 0 && <span className="ml-1.5 text-xs text-negative-800">Skipped</span>}
                  {l.reason && <span className="block text-xs text-muted-foreground">{l.reason}</span>}
                </td>
                <td className="py-1.5 text-right tabular-nums">{l.modelWeight}%</td>
                <td className="py-1.5 text-right font-medium tabular-nums">{l.weight}%</td>
                <td className="py-1.5 text-right">
                  <Delta value={l.weight - l.modelWeight} />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t text-xs text-muted-foreground">
              <td className="py-1.5">Total</td>
              <td className="py-1.5 text-right tabular-nums">{lines.reduce((s, l) => s + l.modelWeight, 0)}%</td>
              <td className="py-1.5 text-right tabular-nums">{lines.reduce((s, l) => s + l.weight, 0)}%</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </Section>

      {p.before && p.after && (
        <Section title="Allocation before and after" aside={`Whole net worth ${formatCompactINR(p.before.total)}`}>
          <div className="grid gap-5 sm:grid-cols-2">
            <Compare title="Asset class" rows={buckets.map((k) => [BUCKET_LABEL[k as AssetBucket], p.before!.buckets[k] ?? 0, p.after!.buckets[k] ?? 0])} />
            <Compare title="Equity by market cap" rows={caps.map((k) => [capLabel(k), p.before!.caps[k] ?? 0, p.after!.caps[k] ?? 0])} />
          </div>
        </Section>
      )}

      {p.actions && p.actions.length > 0 && (
        <Section title={`Actions (${p.actions.length})`}>
          <div className="space-y-4">
            {groupActions(p.actions).map((g) => (
              <div key={g.kind}>
                <p className="flex flex-wrap items-baseline gap-2">
                  <span className={cn('rounded px-1.5 py-px text-xs font-medium', KIND_STYLE[g.kind])}>{ACTION_LABEL[g.kind]}</span>
                  <span className="text-xs text-muted-foreground">
                    {g.items.length} {g.items.length === 1 ? 'fund' : 'funds'} · {formatCompactINR(g.total)}
                    {MONTHLY.includes(g.kind) ? ' a month' : ''}
                  </span>
                </p>
                <ul className="divide-y divide-dashed">
                  {g.items.map((a) => (
                    <li key={a.id} className="flex items-start justify-between gap-3 py-2">
                      <div className="min-w-0">
                        <p className="text-sm">
                          {a.name}
                          {a.toName && (
                            <>
                              <ArrowRight className="mx-1 inline size-3.5 text-muted-foreground" aria-label="into" />
                              {a.toName}
                            </>
                          )}
                          {a.manual && <span className="ml-2 text-xs text-caution-1000">Added by the RM</span>}
                        </p>
                        <p className="text-xs text-muted-foreground">{a.note}</p>
                      </div>
                      <span className="shrink-0 text-right text-sm font-semibold tabular-nums">
                        {formatCompactINR(a.amount)}
                        {MONTHLY.includes(a.kind) && <span className="block text-xs font-normal text-muted-foreground">a month{a.months ? ` × ${a.months}` : ''}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  )
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-base font-semibold tabular-nums">{value}</p>
    </div>
  )
}

function Compare({ title, rows }: { title: string; rows: [string, number, number][] }) {
  return (
    <div>
      <p className="mb-1 text-xs text-muted-foreground">{title}</p>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing to compare.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              <th className="py-1 text-left font-medium" />
              <th className="py-1 text-right font-medium">Today</th>
              <th className="py-1 text-right font-medium">After</th>
              <th className="py-1 text-right font-medium">Change</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, a, b]) => (
              <tr key={label} className="border-b border-dashed last:border-0">
                <td className="py-1">{label}</td>
                <td className="py-1 text-right tabular-nums">{a.toFixed(1)}%</td>
                <td className="py-1 text-right font-medium tabular-nums">{b.toFixed(1)}%</td>
                <td className="py-1 text-right">
                  <Delta value={b - a} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

/* ---------- Model portfolio ---------- */

export function ModelDetailView({ r, universe }: { r: Of<'model'>; universe: UniverseFund[] }) {
  const m = r.model
  const checks = validateModel(m, universe)
  const passed = checks.filter((c) => c.ok).length
  const eff = effectiveTargets(m)
  const slots = resolveSlots(m, universe)
  return (
    <div className="space-y-6">
      <Section title="About the model">
        <Facts>
          <Fact label="Risk">
            <RiskScale level={m.riskLevel} label={m.riskLabel} />
          </Fact>
          <Fact label="Objective">{m.objective}</Fact>
          <Fact label="Benchmark">{m.benchmark}</Fact>
          <Fact label="Horizon">{m.horizonMin === 0 ? 'Any, money needed soon' : `${m.horizonMin} years or more`}</Fact>
          <Fact label="Owner">{m.owner}</Fact>
          {m.sifSleeve && (
            <Fact label="SIF sleeve">
              {m.sifSleeve.pct}% {m.sifSleeve.category}, from {m.sifSleeve.fundedFrom.join(', ')} (₹25 L+ only)
            </Fact>
          )}
        </Facts>
      </Section>

      <Reasons reasons={r.reasons} />

      <Section title="Checks before it can publish" aside={`${passed} of ${checks.length} pass`}>
        <ul className="divide-y divide-dashed">
          {checks.map((c) => (
            <li key={c.label} className="flex items-start gap-2 py-1.5 text-sm">
              {c.ok ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-positive-800" aria-label="Passes" /> : c.hard ? <CircleX className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="Fails" /> : <CircleAlert className="mt-0.5 size-4 shrink-0 text-caution-800" aria-label="Warning" />}
              <span className="min-w-0 flex-1">
                {c.label}
                {!c.hard && <span className="ml-1.5 text-xs text-muted-foreground">(guideline)</span>}
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">{c.detail}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Category targets">
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              <th className="py-1.5 text-left font-medium">Category</th>
              <th className="py-1.5 text-right font-medium">Target</th>
              <th className="py-1.5 text-right font-medium">With tilts</th>
              <th className="hidden py-1.5 text-right font-medium sm:table-cell">Range</th>
              <th className="hidden py-1.5 text-right font-medium sm:table-cell">Max</th>
            </tr>
          </thead>
          <tbody>
            {m.categories.map((c) => (
              <tr key={c.category} className="border-b border-dashed last:border-0 align-top">
                <td className="py-1.5 pr-2">
                  {c.category}
                  <span className="block text-xs text-muted-foreground">
                    {slots
                      .filter((s) => s.category === c.category)
                      .map((s) => `#${s.rank} ${s.fund?.name ?? 'No eligible fund'} ${s.weight}%`)
                      .join(' · ')}
                  </span>
                </td>
                <td className="py-1.5 text-right tabular-nums">{c.target}%</td>
                <td className="py-1.5 text-right font-medium tabular-nums">{eff[c.category] ?? c.target}%</td>
                <td className="hidden py-1.5 text-right text-muted-foreground tabular-nums sm:table-cell">
                  {c.tacticalMin}–{c.tacticalMax}%
                </td>
                <td className="hidden py-1.5 text-right text-muted-foreground tabular-nums sm:table-cell">{c.hardMax}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      {m.versions.length > 0 && (
        <Section title="Versions">
          <ul className="space-y-1 text-sm">
            {[...m.versions].reverse().slice(0, 4).map((v) => (
              <li key={v.version + v.at}>
                <span className="font-medium tabular-nums">{v.version}</span> <span className="text-muted-foreground">· {formatDate(v.at)} · {v.by}</span> · {v.note}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  )
}

/* ---------- Tactical tilt ---------- */

export function TiltDetail({ r }: { r: Of<'tilt'> }) {
  const { model: m, overlay: o } = r
  const net = Object.values(o.deltas).reduce((s, v) => s + (v ?? 0), 0)
  const eff = effectiveTargets(m)
  const rows = (Object.entries(o.deltas) as [AllocCategory, number | undefined][]).map(([cat, d]) => {
    const row = m.categories.find((c) => c.category === cat)
    const now = eff[cat] ?? 0
    const after = now + (d ?? 0)
    return { cat, d: d ?? 0, now, after, row, ok: !!row && after >= row.tacticalMin && after <= row.tacticalMax && after <= row.hardMax }
  })
  const otherActive = m.overlays.filter((x) => x.status === 'active')
  const months = Math.round((new Date(o.expiresOn).getTime() - new Date(o.startsOn).getTime()) / (30.4 * 86400000))
  return (
    <div className="space-y-6">
      <Section title="Thesis">
        <p className="text-sm">{o.thesis}</p>
        <Facts>
          <Fact label="Model">
            {m.name} <span className="text-muted-foreground">· {m.code}</span>
          </Fact>
          <Fact label="Window">
            {formatDate(o.startsOn)} to {formatDate(o.expiresOn)} <span className="text-muted-foreground">· about {months} months</span>
          </Fact>
        </Facts>
      </Section>

      <Section title="What moves">
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              <th className="py-1.5 text-left font-medium">Category</th>
              <th className="py-1.5 text-right font-medium">Today</th>
              <th className="py-1.5 text-right font-medium">Tilt</th>
              <th className="py-1.5 text-right font-medium">After</th>
              <th className="hidden py-1.5 text-right font-medium sm:table-cell">Range</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.cat} className="border-b border-dashed last:border-0">
                <td className="py-1.5">
                  {x.cat}
                  {!x.ok && <span className="ml-1.5 text-xs text-destructive">Outside range</span>}
                </td>
                <td className="py-1.5 text-right tabular-nums">{x.now}%</td>
                <td className="py-1.5 text-right">
                  <Delta value={x.d} unit="pp" />
                </td>
                <td className="py-1.5 text-right font-medium tabular-nums">{x.after}%</td>
                <td className="hidden py-1.5 text-right text-muted-foreground tabular-nums sm:table-cell">{x.row ? `${x.row.tacticalMin}–${x.row.tacticalMax}%` : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="Checks">
        <ul className="space-y-1.5 text-sm">
          <CheckLine ok={Math.abs(net) < 0.01} label="Nets to zero" detail={net === 0 ? '0 pp' : `${net > 0 ? '+' : '−'}${Math.abs(net)} pp`} />
          <CheckLine ok={rows.every((x) => x.ok)} label="Stays inside tactical ranges and below hard maxima" detail={rows.every((x) => x.ok) ? 'All inside' : rows.filter((x) => !x.ok).map((x) => x.cat).join(', ')} />
          <CheckLine ok={otherActive.length === 0} warn label="No other active tilt on this model" detail={otherActive.length ? `${otherActive.length} active; this one adds to it` : 'None'} />
        </ul>
      </Section>

      <Reasons reasons={r.reasons} />
    </div>
  )
}

function CheckLine({ ok, label, detail, warn }: { ok: boolean; label: string; detail: string; warn?: boolean }) {
  return (
    <li className="flex items-start gap-2">
      {ok ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-positive-800" aria-label="Passes" /> : warn ? <CircleAlert className="mt-0.5 size-4 shrink-0 text-caution-800" aria-label="Warning" /> : <CircleX className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="Fails" />}
      <span className="min-w-0 flex-1">{label}</span>
      <span className="text-xs text-muted-foreground tabular-nums">{detail}</span>
    </li>
  )
}

/* ---------- Rebalance event ---------- */

export function EventDetail({ r, models, universe }: { r: Of<'event'>; models: MasterModel[]; universe: UniverseFund[] }) {
  const e = r.event
  const from = universe.find((f) => f.id === e.fromFundId)
  const to = universe.find((f) => f.id === e.toFundId)
  const p = e.preview
  return (
    <div className="space-y-6">
      <Section title="Reason">
        <p className="text-sm">{e.reason}</p>
      </Section>

      <Section title="Scope">
        <Facts>
          <Fact label="Type">{EVENT_TYPE_LABEL[e.type]}</Fact>
          <Fact label="Models">{e.modelIds.map((id) => models.find((m) => m.id === id)?.name ?? id).join(', ')}</Fact>
          {(from || to) && (
            <Fact label="Change">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {from && (
                  <span className="inline-flex items-center gap-1.5">
                    {from.name} <FundStatusBadge status={from.status} />
                  </span>
                )}
                {to && (
                  <>
                    <ArrowRight className="size-3.5 text-muted-foreground" aria-label="to" />
                    <span className="inline-flex items-center gap-1.5">
                      {to.name} <FundStatusBadge status={to.status} />
                    </span>
                  </>
                )}
              </span>
            </Fact>
          )}
          {e.deltas && Object.keys(e.deltas).length > 0 && (
            <Fact label="Category changes">
              <span className="flex flex-wrap gap-x-3 gap-y-1">
                {Object.entries(e.deltas).map(([k, v]) => (
                  <span key={k}>
                    {k} <Delta value={v ?? 0} unit="pp" />
                  </span>
                ))}
              </span>
            </Fact>
          )}
          <Fact label="Implementation">{IMPLEMENTATION_LABEL[e.implementation]}</Fact>
          <Fact label="Priority">
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <PriorityBadge p={e.priority} /> {PRIORITY_META[e.priority].label}, review by {formatDate(e.reviewBy)}
            </span>
          </Fact>
          {e.expiresOn && <Fact label="Expires">{formatDate(e.expiresOn)}</Fact>}
          <Fact label="Raised by">{e.source === 'system' ? 'Allocate engine (weekly sweep)' : e.createdBy}</Fact>
        </Facts>
      </Section>

      <Section title="Impact preview" aside="Worked out before approval">
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          <Stat label="Investors affected" value={formatNumber(p.affected)} />
          <Stat label="Get a proposal" value={formatNumber(p.actionable)} />
          <Stat label="Money touched" value={formatCompactINR(p.aum)} />
          <Stat label="Sales" value={p.turnover ? formatCompactINR(p.turnover) : 'None'} />
          <Stat label="Estimated tax" value={formatCompactINR(p.estTax)} />
          <Stat label="Estimated exit load" value={formatCompactINR(p.estExitLoad)} />
          <Stat label="Blocked" value={formatNumber(p.blocked)} sub="Locked units, stale data, pledges" />
        </div>
      </Section>
    </div>
  )
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-base font-semibold tabular-nums">{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  )
}
