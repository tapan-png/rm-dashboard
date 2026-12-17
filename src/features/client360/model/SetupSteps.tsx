import { useState, type ReactNode } from 'react'
import { addYears, format, isBefore, parseISO } from 'date-fns'
import { Check, Download, FlaskConical, Loader2, Mail, Pencil, Plus, Send, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import { defaultModelFor, goalBlendFor, planGoalsOf, planOf, profileOf, proposalsOf, savePlan, type ArnStatus } from '@/api/customers'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/hooks/useAuth'
import { formatCompactINR, formatINR } from '@/lib/format'
import { downloadBlob } from '@/lib/pdf'
import { cn } from '@/lib/utils'
import { regularElsewhere } from '@/features/customers/insights'
import { amcOf, BILLIONS_DISTRIBUTOR } from '@/mocks/arnConfig'
import { productName } from '@/mocks/engagement'
import type { Goal } from '@/types/engagement'
import type { PortfolioHolding } from '@/types/portfolio'
import type { ClientCtx } from '../Client360'
import { GoalDialog } from '../GoalDialog'
import { goalProgress } from '../goalMath'
import { RISK_LEVELS, RISK_VALID_YEARS } from '../risk'
import { RiskFlow } from '../RiskFlow'
import { TailorDialog } from '../TailorDialog'
import { arnFormPdf } from './arnForm'
import { ProposalRow } from './ProposalRow'

const ARN_STEPS: { id: ArnStatus; label: string }[] = [
  { id: 'not-started', label: 'Form ready' },
  { id: 'sent', label: 'Sent to sign' },
  { id: 'signed', label: 'Signed' },
  { id: 'submitted', label: 'With the RTA' },
  { id: 'done', label: 'ARN changed' },
]

/**
 * Setting up a client's model portfolio: move their regular funds to Billions'
 * ARN, risk profile, goals, how much new money, then the plan sent as a
 * proposal (via the Investment Committee if it's edited past the limits).
 * Once they accept, the portfolio exists and this gives way to managing it.
 */
export function SetupSteps(ctx: ClientCtx) {
  const { client, portfolio, now } = ctx
  const [, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const plan = planOf(client.id)
  const profile = profileOf(client)
  const goals = planGoalsOf(client.id)
  const proposals = proposalsOf(client.id)
  const regular = regularElsewhere(portfolio.holdings)
  const byAmc = groupByAmc(regular)

  const arnDone = byAmc.every((g) => plan.arn[g.key] === 'done')
  const riskValid = !isBefore(addYears(parseISO(profile.risk.assessedAt), RISK_VALID_YEARS), now)
  const amountsSet = (plan.lumpsum ?? 0) > 0 || (plan.sip ?? 0) > 0
  const latest = proposals[0]
  const planDone = !!latest && ['sent', 'viewed', 'accepted'].includes(latest.status)

  const steps = [
    { title: 'Move regular funds to Billions', done: arnDone, body: <ArnStep ctx={ctx} groups={byAmc} statuses={plan.arn} onChange={refresh} /> },
    { title: 'Risk profile', done: riskValid, body: <RiskStep ctx={ctx} valid={riskValid} /> },
    { title: 'Goals', done: goals.length > 0, body: <GoalsStep ctx={ctx} goals={goals} /> },
    { title: 'New money to invest', done: amountsSet, body: <AmountsStep clientId={client.id} lumpsum={plan.lumpsum} sip={plan.sip} onChange={refresh} /> },
    {
      title: 'Model portfolio plan',
      done: planDone,
      body: <ProposalStep ctx={ctx} lumpsum={plan.lumpsum} sip={plan.sip} goal={goals[0]} ready={amountsSet} onChange={refresh} />,
    },
  ]
  const current = steps.findIndex((s) => !s.done)

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {client.name.split(' ')[0]} doesn’t have a model portfolio yet. Set it up in five steps; do them in order or jump to any.
      </p>
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <li key={s.title} className={cn('rounded-lg border bg-card p-4', i === current && 'border-brand-600 ring-1 ring-brand-600')}>
            <div className="mb-3 flex items-center gap-3">
              <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-medium', s.done ? 'bg-positive-700 text-primary-foreground' : i === current ? 'bg-brand-700 text-primary-foreground' : 'bg-muted text-muted-foreground')}>
                {s.done ? <Check className="size-4" /> : i + 1}
              </span>
              <h3 className="flex-1 text-sm font-medium">{s.title}</h3>
              {s.done ? (
                <Badge variant="secondary" className="bg-positive-100 font-normal text-positive-900">
                  Done
                </Badge>
              ) : i === current ? (
                <Badge variant="secondary" className="bg-brand-100 font-normal text-brand-800">
                  Next
                </Badge>
              ) : null}
            </div>
            {s.body}
          </li>
        ))}
      </ol>
    </div>
  )
}

/** One form per fund house and old distributor: the form carries a single old ARN */
function groupByAmc(funds: PortfolioHolding[]) {
  const map = new Map<string, { key: string; amc: string; amcShort: string; rta: 'CAMS' | 'KFintech'; oldArn: { arn: string; name: string }; funds: PortfolioHolding[] }>()
  for (const f of funds) {
    const a = amcOf(f.institution)
    const old = f.distributor ?? { arn: '', name: '' }
    const key = `${a.key}|${old.arn}`
    const g = map.get(key) ?? { key, amc: a.amc, amcShort: a.amc.replace(/ Mutual Fund$/, ''), rta: a.rta, oldArn: old, funds: [] }
    g.funds.push(f)
    map.set(key, g)
  }
  return [...map.values()]
}

function ArnStep({ ctx, groups, statuses, onChange }: { ctx: ClientCtx; groups: ReturnType<typeof groupByAmc>; statuses: Record<string, ArnStatus>; onChange: () => void }) {
  const { client } = ctx
  const { profile: rm } = useAuth()
  const [busy, setBusy] = useState<string | null>(null)
  if (!groups.length)
    return <p className="text-sm text-muted-foreground">No regular-plan funds with other distributors. Nothing to move.</p>

  const total = groups.reduce((s, g) => s + g.funds.reduce((x, f) => x + f.value, 0), 0)
  const euin = rm.euin ?? BILLIONS_DISTRIBUTOR.euin
  const form = (g: (typeof groups)[number]) =>
    arnFormPdf({ client, amcShort: g.amcShort, rta: g.rta, funds: g.funds, oldArn: g.oldArn, rm: { name: rm.name, designation: rm.designation, employeeId: rm.employeeId, euin } })
  const set = async (key: string, status: ArnStatus, msg: string) => {
    setBusy(key)
    await savePlan(client.id, { arn: { [key]: status } })
    toast.success(msg)
    setBusy(null)
    onChange()
  }

  return (
    <div className="space-y-3">
      <p className="text-sm">
        {formatCompactINR(total)} in regular plans with other distributors. One change-of-distributor form (the registrar’s Annexure-A) per fund house and old distributor, prefilled with their folios, the old ARN and Billions’ details ({BILLIONS_DISTRIBUTOR.arn}, your EUIN {euin}). They only need to sign.
      </p>
      <ul className="space-y-2">
        {groups.map((g) => {
          const status = statuses[g.key] ?? 'not-started'
          const idx = ARN_STEPS.findIndex((s) => s.id === status)
          return (
            <li key={g.key} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{g.amc}</span>
                  <span className="text-xs text-muted-foreground">
                    {' '}
                    · via {g.rta} · {g.funds.length} {g.funds.length === 1 ? 'scheme' : 'schemes'} · from {g.oldArn.name} ({g.oldArn.arn})
                  </span>
                </span>
                <Button size="sm" variant="outline" onClick={() => downloadBlob(form(g), `Change of MFD ${g.amc} ${client.name}.pdf`)}>
                  <Download />
                  Form
                </Button>
                {status === 'not-started' && (
                  <Button size="sm" disabled={busy === g.key} onClick={() => set(g.key, 'sent', `Form for ${g.amc} sent to ${client.name.split(' ')[0]} to sign with Aadhaar eSign.`)}>
                    {busy === g.key ? <Loader2 className="animate-spin" /> : <Mail />}
                    Send to sign
                  </Button>
                )}
                {status !== 'not-started' && status !== 'done' && (
                  <Button size="sm" variant="secondary" disabled={busy === g.key} onClick={() => set(g.key, ARN_STEPS[idx + 1].id, `${g.amc}: ${ARN_STEPS[idx + 1].label}.`)}>
                    <FlaskConical />
                    Mark {ARN_STEPS[idx + 1].label.toLowerCase()}
                  </Button>
                )}
              </div>
              <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                {g.funds.map((f) => (
                  <li key={f.id} className="flex justify-between gap-3">
                    <span className="truncate">
                      {f.account} · {f.name}
                    </span>
                    <span className="tabular-nums">{formatINR(f.value)}</span>
                  </li>
                ))}
              </ul>
              <ol className="mt-2 flex flex-wrap gap-1 text-xs">
                {ARN_STEPS.map((s, i) => (
                  <li key={s.id} className={cn('rounded-full px-2 py-0.5', i < idx || status === 'done' ? 'bg-positive-100 text-positive-900' : i === idx ? 'bg-brand-100 font-medium text-brand-800' : 'bg-muted text-muted-foreground')}>
                    {s.label}
                  </li>
                ))}
              </ol>
            </li>
          )
        })}
      </ul>
      <p className="text-xs text-muted-foreground">Which registrar handles each fund house, and Billions’ details on the form, come from configuration.</p>
    </div>
  )
}

function RiskStep({ ctx, valid }: { ctx: ClientCtx; valid: boolean }) {
  const [open, setOpen] = useState(false)
  const p = profileOf(ctx.client)
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="min-w-0 flex-1 text-sm">
        <b className="font-medium">{RISK_LEVELS[p.risk.level].label}</b>
        <span className="text-muted-foreground">
          {' '}
          · assessed {format(parseISO(p.risk.assessedAt), 'd MMM yyyy')} {p.risk.by === 'rm' ? 'with you' : 'by them'}
          {valid ? '' : ' · expired'}
        </span>
      </p>
      <Button size="sm" variant={valid ? 'outline' : 'default'} onClick={() => setOpen(true)}>
        <Pencil />
        {valid ? 'Retake with them' : 'Take it with them'}
      </Button>
      {open && <RiskFlow client={ctx.client} current={p.risk} onClose={() => setOpen(false)} />}
    </div>
  )
}

function GoalsStep({ ctx, goals }: { ctx: ClientCtx; goals: Goal[] }) {
  const [editing, setEditing] = useState<Goal | 'new' | null>(null)
  return (
    <div className="space-y-2">
      {goals.length === 0 ? (
        <p className="text-sm text-muted-foreground">No goals yet. Set at least one with them: it shapes the plan.</p>
      ) : (
        <ul className="divide-y text-sm">
          {goals.map((g) => {
            const p = goalProgress(g, ctx.now)
            return (
              <li key={g.id} className="flex items-center gap-3 py-1.5">
                <span className="min-w-0 flex-1">
                  {g.name} · {formatCompactINR(g.target)} by {format(parseISO(g.targetDate), 'MMM yyyy')}
                </span>
                <span className={cn('text-xs', p.onTrack ? 'text-positive-800' : 'text-caution-1000')}>{p.onTrack ? 'On track' : `Short by ${formatCompactINR(p.shortfall)}`}</span>
                <Button size="sm" variant="ghost" onClick={() => setEditing(g)}>
                  Edit
                </Button>
              </li>
            )
          })}
        </ul>
      )}
      <Button size="sm" variant="outline" onClick={() => setEditing('new')}>
        <Plus />
        Add a goal
      </Button>
      {editing && <GoalDialog client={ctx.client} goal={editing === 'new' ? undefined : editing} now={ctx.now} onClose={() => setEditing(null)} />}
    </div>
  )
}

function AmountsStep({ clientId, lumpsum, sip, onChange }: { clientId: string; lumpsum?: number; sip?: number; onChange: () => void }) {
  const [l, setL] = useState(lumpsum ?? 0)
  const [s, setS] = useState(sip ?? 0)
  const [saving, setSaving] = useState(false)
  const changed = l !== (lumpsum ?? 0) || s !== (sip ?? 0)
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Field label="Lump sum now" value={l} onChange={setL} step={100000} />
      <Field label="Monthly SIP" value={s} onChange={setS} step={1000} />
      <Button
        size="sm"
        disabled={!changed || (l <= 0 && s <= 0) || saving}
        onClick={async () => {
          setSaving(true)
          await savePlan(clientId, { lumpsum: l, sip: s })
          setSaving(false)
          toast.success('Saved. The plan uses these amounts.')
          onChange()
        }}
      >
        {saving && <Loader2 className="animate-spin" />}
        Save amounts
      </Button>
    </div>
  )
}

function Field({ label, value, onChange, step }: { label: string; value: number; onChange: (v: number) => void; step: number }): ReactNode {
  const id = label.replace(/\s/g, '-')
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" inputMode="numeric" min={0} step={step} value={value || ''} onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))} className="w-44 tabular-nums" />
      <p className="text-xs text-muted-foreground">{value ? formatINR(value) : '₹0'}</p>
    </div>
  )
}

function ProposalStep({ ctx, lumpsum, sip, goal, ready, onChange }: { ctx: ClientCtx; lumpsum?: number; sip?: number; goal?: Goal; ready: boolean; onChange: () => void }) {
  const [tailoring, setTailoring] = useState(false)
  const model = defaultModelFor(ctx.client)
  const blend = goalBlendFor(ctx.client, planGoalsOf(ctx.client.id))
  const latest = proposalsOf(ctx.client.id)[0]
  return (
    <div className="space-y-3">
      <p className="text-sm">
        {blend.goals.length ? (
          <>
            Starts from their goals: {blend.goals.map((b) => `${b.goal.name} ${Math.round(b.weight * 100)}% ${b.model.name}`).join(', ')}, together {blend.mix.equity}% equity, {blend.mix.debt}% debt and {blend.mix.gold}% gold.
          </>
        ) : (
          <>
            Starts from <b className="font-medium">{model.name}</b> for their risk profile: {model.funds.map((f) => `${productName(f.productId)} ${f.weight}%`).join(', ')}.
          </>
        )}{' '}
        Build the plan, then generate the proposal with every action. Any change from the model goes to the Investment Committee before it can be downloaded or sent.
      </p>
      {latest && (
        <ul>
          <ProposalRow p={latest} onChange={onChange} />
        </ul>
      )}
      <Button size="sm" disabled={!ready} onClick={() => setTailoring(true)}>
        {latest ? <Wand2 /> : <Send />}
        {latest ? 'Make a new version' : 'Build the plan'}
      </Button>
      {!ready && <p className="text-xs text-muted-foreground">Save how much they’ll invest first.</p>}
      {tailoring && (
        <TailorDialog
          ctx={ctx}
          initialLumpsum={lumpsum}
          initialSip={sip}
          initialGoalId={goal?.id}
          onClose={() => {
            setTailoring(false)
            onChange()
          }}
        />
      )}
    </div>
  )
}
