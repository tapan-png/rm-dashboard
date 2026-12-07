import { useMemo } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatCompactINR, formatINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  corpusNeeded,
  earliestRetireAge,
  EVENT_PRESETS,
  monthlySaveNeeded,
  retirementSim,
  type LifeEvent,
  type RetirementInput,
} from '../engine/retirement'
import { CalculatorShell } from '../components/CalculatorShell'
import { AmountField, FieldGroup, NumberField, SwitchField } from '../components/fields'
import { Callout, ResultHero, StatGrid } from '../components/results'
import { AreaLine } from '../components/charts'
import { useCalcState } from '../useCalcState'
import type { CalculatorMeta } from '../registry'

const DEFAULTS: RetirementInput = {
  age: 34,
  retireAge: 50,
  lifeAge: 85,
  spend: 150000,
  retireSpend: 150000,
  invested: 5000000,
  monthlySave: 200000,
  saveStepUpPct: 5,
  returnPrePct: 11,
  returnPostPct: 8,
  inflationPct: 6,
  goalInflationOn: false,
  inflationEduPct: 10,
  inflationWedPct: 7,
  inflationHomePct: 6,
  inflationCarPct: 5,
  events: [],
}

let eventSeq = 0
const newId = () => `ev-${Date.now()}-${eventSeq++}`

export function RetirementCalculator({ meta }: { meta: CalculatorMeta }) {
  const { state: s, set, reset } = useCalcState('retirement', DEFAULTS)

  const r = useMemo(() => {
    const x = retirementSim(s)
    const need = corpusNeeded(s)
    const early = earliestRetireAge(s)
    const saveNeed = x.runsOutAt !== null ? monthlySaveNeeded(s) : null
    const defl = Math.pow(1 + s.inflationPct / 100, s.lifeAge - s.age)
    const spendAtRetire = s.retireSpend * Math.pow(1 + s.inflationPct / 100, s.retireAge - s.age)
    return { x, need, early, saveNeed, defl, spendAtRetire }
  }, [s])
  const ok = r.x.runsOutAt === null

  const updateEvent = (id: string, patch: Partial<LifeEvent>) =>
    set(
      'events',
      s.events.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    )

  return (
    <CalculatorShell
      meta={meta}
      onReset={reset}
      summary={{
        inputs: [
          ['Age', String(s.age)],
          ['Stop working at', String(s.retireAge)],
          ['Plan until', String(s.lifeAge)],
          ['Monthly spending today', formatINR(s.spend)],
          ['Spending after retiring (today’s money)', formatINR(s.retireSpend)],
          ['Investments today', formatCompactINR(s.invested)],
          ['Invests every month', `${formatINR(s.monthlySave)}, raised ${s.saveStepUpPct}% a year`],
          ['Returns before / after', `${s.returnPrePct}% / ${s.returnPostPct}%`],
          ['Inflation', `${s.inflationPct}%`],
          ...s.events.map((e) => [e.name, `${e.direction === 'in' ? '+' : '−'}${formatCompactINR(e.amount)} at ${e.age}`] as [string, string]),
        ],
        results: [
          ['On track', ok ? `Yes, can stop working at ${s.retireAge}` : `No, money runs out at ${r.x.runsOutAt}`],
          [`Needed at ${s.retireAge}`, formatCompactINR(r.need)],
          [`Will have at ${s.retireAge}`, formatCompactINR(r.x.atRetirement)],
          ['Earliest age to stop', r.early ? String(r.early) : 'After 75'],
        ],
      }}
      inputs={
        <>
          <FieldGroup title="About the client">
            <NumberField label="Age today" value={s.age} onChange={(v) => set('age', v)} min={20} max={65} unit="yrs" />
            <NumberField
              label="Stop working at"
              value={s.retireAge}
              onChange={(v) => set('retireAge', v)}
              min={s.age + 1}
              max={75}
              unit="yrs"
            />
            <NumberField label="Plan until age" value={s.lifeAge} onChange={(v) => set('lifeAge', v)} min={70} max={100} unit="yrs" />
          </FieldGroup>
          <FieldGroup title="Spending">
            <AmountField
              label="Monthly household spending"
              value={s.spend}
              onChange={(v) => set('spend', v)}
              quick={[100000, 150000, 250000, 500000]}
              hint="Rent or EMIs, groceries, school fees, travel, everything"
            />
            <AmountField
              label="After retiring, they’ll spend"
              value={s.retireSpend}
              onChange={(v) => set('retireSpend', v)}
              quick={[s.spend, 100000, 200000]}
              hint="A month, in today’s money"
            />
          </FieldGroup>
          <FieldGroup title="Investments">
            <AmountField
              label="Investments today"
              value={s.invested}
              onChange={(v) => set('invested', v)}
              quick={[2500000, 5000000, 10000000, 50000000]}
              hint="Funds, stocks, PMS, NPS. Leave out the home and the bank balance."
            />
            <AmountField
              label="Invests every month"
              value={s.monthlySave}
              onChange={(v) => set('monthlySave', v)}
              quick={[50000, 100000, 200000, 500000]}
            />
            <NumberField
              label="Raise that every year by"
              value={s.saveStepUpPct}
              onChange={(v) => set('saveStepUpPct', v)}
              min={0}
              max={25}
              unit="%"
            />
          </FieldGroup>
          <FieldGroup title="Goals and big money events" description="Amounts in today’s money. They grow with inflation.">
            <div className="flex flex-wrap gap-1.5">
              {EVENT_PRESETS.filter((p) => !s.events.some((e) => e.name === p.name)).map((p) => (
                <Button
                  key={p.name}
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    set('events', [
                      ...s.events,
                      { id: newId(), name: p.name, amount: p.amount, direction: p.direction, category: p.category, age: s.age + p.inYears },
                    ])
                  }
                >
                  <Plus />
                  {p.name}
                </Button>
              ))}
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  set('events', [
                    ...s.events,
                    { id: newId(), name: 'Other goal', amount: 1000000, direction: 'out', category: 'other', age: s.age + 5 },
                  ])
                }
              >
                <Plus />
                Add your own
              </Button>
            </div>
            {s.events.length > 0 && (
              <div className="space-y-2">
                {s.events.map((e) => (
                  <div key={e.id} className="grid grid-cols-[minmax(0,1fr)_4.5rem_7.5rem_auto] items-center gap-2">
                    <Input
                      aria-label="Goal or event"
                      value={e.name}
                      onChange={(ev) => updateEvent(e.id, { name: ev.target.value })}
                    />
                    <Input
                      aria-label="At age"
                      inputMode="numeric"
                      className="tabular-nums"
                      value={e.age}
                      onChange={(ev) => {
                        const n = Number(ev.target.value.replace(/\D/g, ''))
                        if (n) updateEvent(e.id, { age: Math.min(100, n) })
                      }}
                    />
                    <div className="relative">
                      <span
                        className={cn(
                          'pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm',
                          e.direction === 'in' ? 'text-success' : 'text-destructive',
                        )}
                      >
                        {e.direction === 'in' ? '+' : '−'}
                      </span>
                      <Input
                        aria-label="Amount"
                        inputMode="numeric"
                        className="pl-6 tabular-nums"
                        value={e.amount ? e.amount.toLocaleString('en-IN') : ''}
                        onChange={(ev) => updateEvent(e.id, { amount: Number(ev.target.value.replace(/\D/g, '')) || 0 })}
                      />
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${e.name}`}
                      onClick={() => set('events', s.events.filter((x) => x.id !== e.id))}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                ))}
                <p className="text-xs text-muted-foreground">Name, age it happens, amount in today’s money</p>
              </div>
            )}
          </FieldGroup>
          <FieldGroup title="Assumptions">
            <NumberField
              label="Return while working"
              value={s.returnPrePct}
              onChange={(v) => set('returnPrePct', v)}
              min={1}
              max={25}
              step={0.5}
              unit="%"
              defaultValue={DEFAULTS.returnPrePct}
              hint="A mix of equity and debt"
            />
            <NumberField
              label="Return after stopping"
              value={s.returnPostPct}
              onChange={(v) => set('returnPostPct', v)}
              min={1}
              max={25}
              step={0.5}
              unit="%"
              defaultValue={DEFAULTS.returnPostPct}
              hint="Usually lower, as money moves to safer investments"
            />
            <NumberField
              label="Inflation"
              value={s.inflationPct}
              onChange={(v) => set('inflationPct', v)}
              min={3}
              max={10}
              step={0.5}
              unit="%"
              defaultValue={DEFAULTS.inflationPct}
            />
            <SwitchField
              label="Different inflation for goals"
              description="Education usually rises faster than everyday prices"
              checked={s.goalInflationOn}
              onChange={(v) => set('goalInflationOn', v)}
            />
            {s.goalInflationOn && (
              <>
                <NumberField label="Education" value={s.inflationEduPct} onChange={(v) => set('inflationEduPct', v)} min={2} max={20} step={0.5} unit="%" defaultValue={DEFAULTS.inflationEduPct} />
                <NumberField label="Weddings" value={s.inflationWedPct} onChange={(v) => set('inflationWedPct', v)} min={2} max={20} step={0.5} unit="%" defaultValue={DEFAULTS.inflationWedPct} />
                <NumberField label="Homes and property" value={s.inflationHomePct} onChange={(v) => set('inflationHomePct', v)} min={2} max={20} step={0.5} unit="%" defaultValue={DEFAULTS.inflationHomePct} />
                <NumberField label="Cars" value={s.inflationCarPct} onChange={(v) => set('inflationCarPct', v)} min={2} max={20} step={0.5} unit="%" defaultValue={DEFAULTS.inflationCarPct} />
              </>
            )}
          </FieldGroup>
        </>
      }
      results={
        <>
          <ResultHero
            tone={ok ? 'positive' : 'warning'}
            label={ok ? 'On track' : 'Not on track yet'}
            value={ok ? `Can stop working at ${s.retireAge}` : `Money runs out at ${r.x.runsOutAt}`}
            sub={
              ok
                ? `The money lasts beyond ${s.lifeAge}, with about ${formatCompactINR(r.x.end / r.defl)} left in today’s money.`
                : r.saveNeed !== null
                  ? `Investing ${formatINR(Math.ceil(r.saveNeed / 1000) * 1000)} a month instead of ${formatINR(s.monthlySave)} gets there.`
                  : 'Try a later age, lower spending, or fewer big expenses.'
            }
          />
          <StatGrid
            items={[
              { label: `Needed at ${s.retireAge}`, value: formatCompactINR(r.need) },
              {
                label: `Will have at ${s.retireAge}`,
                value: formatCompactINR(r.x.atRetirement),
                tone: r.x.atRetirement >= r.need ? 'positive' : 'warning',
              },
              { label: 'Earliest age to stop', value: r.early ? `At ${r.early}` : 'After 75' },
              { label: `Spending at ${s.retireAge}`, value: `${formatCompactINR(r.spendAtRetire)}/mo` },
            ]}
          />
          <div className="rounded-lg border bg-card p-4">
            <AreaLine
              data={r.x.points.map((p) => ({ age: p.age, value: Math.max(0, p.value) }))}
              xKey="age"
              xPrefix="Age "
              marker={{ x: s.retireAge, label: 'Stops working' }}
              series={[{ key: 'value', label: 'Investments', color: 'var(--chart-1)' }]}
            />
          </div>
          {r.early !== null && r.early < s.retireAge && (
            <Callout tone="positive">On this plan, the client could stop as early as {r.early}.</Callout>
          )}
        </>
      }
    />
  )
}
