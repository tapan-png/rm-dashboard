import { useMemo } from 'react'
import { formatCompactINR, formatINR } from '@/lib/format'
import { goalPlan, type GoalInput } from '../engine/investing'
import { CalculatorShell } from '../components/CalculatorShell'
import { AmountField, FieldGroup, NumberField, QuickPicks } from '../components/fields'
import { Breakdown, Callout, ResultHero, StatGrid } from '../components/results'
import { StackedBars } from '../components/charts'
import { useCalcState } from '../useCalcState'
import type { CalculatorMeta } from '../registry'

/** Goal presets with the inflation each goal type uses in the Billions app's retirement calculator. */
const GOALS = {
  education: { label: 'Child’s education', cost: 5000000, years: 10, inflationPct: 10 },
  wedding: { label: 'Child’s wedding', cost: 3000000, years: 18, inflationPct: 7 },
  home: { label: 'A new home', cost: 10000000, years: 5, inflationPct: 6 },
  car: { label: 'A new car', cost: 1500000, years: 3, inflationPct: 5 },
  custom: { label: 'Something else', cost: 2500000, years: 7, inflationPct: 6 },
} as const
type GoalKey = keyof typeof GOALS

const DEFAULTS: GoalInput & { goal: GoalKey } = {
  goal: 'education',
  costToday: GOALS.education.cost,
  years: GOALS.education.years,
  goalInflationPct: GOALS.education.inflationPct,
  returnPct: 12,
  saved: 0,
  stepUpPct: 0,
}

const roundUp100 = (n: number) => Math.ceil(n / 100) * 100

export function GoalCalculator({ meta }: { meta: CalculatorMeta }) {
  const { state: s, set, setState, reset } = useCalcState('goal', DEFAULTS)
  const r = useMemo(() => goalPlan(s), [s])
  const g = GOALS[s.goal]
  const covered = r.monthlySip < 1

  const pickGoal = (k: GoalKey) =>
    setState((prev) => ({
      ...prev,
      goal: k,
      costToday: GOALS[k].cost,
      years: GOALS[k].years,
      goalInflationPct: GOALS[k].inflationPct,
    }))

  return (
    <CalculatorShell
      meta={meta}
      onReset={reset}
      summary={{
        inputs: [
          ['Goal', g.label],
          ['Cost today', formatCompactINR(s.costToday)],
          ['Years away', String(s.years)],
          ['Goal inflation', `${s.goalInflationPct}% a year`],
          ['Expected return', `${s.returnPct}% a year`],
          ...(s.saved ? [['Already saved', formatCompactINR(s.saved)] as [string, string]] : []),
        ],
        results: [
          ['Cost when needed', formatCompactINR(r.futureCost)],
          ['Monthly SIP needed', covered ? 'None' : formatINR(roundUp100(r.monthlySip))],
          ['Or invest once today', formatCompactINR(r.lumpsumToday)],
        ],
      }}
      inputs={
        <>
          <FieldGroup title="The goal">
            <QuickPicks
              values={Object.keys(GOALS).map((_, i) => i)}
              current={Object.keys(GOALS).indexOf(s.goal)}
              onPick={(i) => pickGoal(Object.keys(GOALS)[i] as GoalKey)}
              format={(i) => GOALS[Object.keys(GOALS)[i] as GoalKey].label}
            />
            <AmountField
              label="What it costs today"
              value={s.costToday}
              onChange={(v) => set('costToday', v)}
              quick={[1500000, 3000000, 5000000, 10000000]}
            />
            <NumberField label="Needed in" value={s.years} onChange={(v) => set('years', v)} min={1} max={30} unit="yrs" />
            <AmountField
              label="Already saved for it"
              value={s.saved}
              onChange={(v) => set('saved', v)}
              quick={[0, 500000, 1000000]}
            />
            <NumberField
              label="Raise the SIP every year by"
              value={s.stepUpPct}
              onChange={(v) => set('stepUpPct', v)}
              min={0}
              max={25}
              unit="%"
            />
          </FieldGroup>
          <FieldGroup title="Assumptions">
            <NumberField
              label={`Inflation for ${g.label.toLowerCase()}`}
              value={s.goalInflationPct}
              onChange={(v) => set('goalInflationPct', v)}
              min={2}
              max={15}
              step={0.5}
              unit="%"
              defaultValue={GOALS[s.goal].inflationPct}
              hint={s.goal === 'education' ? 'School and college fees have risen faster than everyday prices, often 10–12% a year.' : undefined}
            />
            <NumberField
              label="Expected return"
              value={s.returnPct}
              onChange={(v) => set('returnPct', v)}
              min={1}
              max={25}
              step={0.5}
              unit="%"
              defaultValue={DEFAULTS.returnPct}
            />
          </FieldGroup>
        </>
      }
      results={
        <>
          {covered ? (
            <ResultHero
              tone="positive"
              label={`${g.label} in ${s.years} years`}
              value="Already covered"
              sub={`${formatCompactINR(s.saved)} saved today grows to ${formatCompactINR(r.savedValue)}, enough for the ${formatCompactINR(r.futureCost)} it will cost.`}
            />
          ) : (
            <ResultHero
              label={`To fund ${g.label.toLowerCase()} in ${s.years} years, invest`}
              value={formatINR(roundUp100(r.monthlySip))}
              suffix="a month"
              sub={s.stepUpPct ? `Rising ${s.stepUpPct}% every year` : undefined}
            />
          )}
          <StatGrid
            items={[
              { label: 'Costs today', value: formatCompactINR(s.costToday) },
              { label: `Costs in ${s.years} years`, value: formatCompactINR(r.futureCost), tone: 'warning' },
              { label: 'Or invest once today', value: formatCompactINR(r.lumpsumToday) },
            ]}
          />
          {!covered && s.stepUpPct === 0 && (
            <Callout tone="tip">
              Raising the SIP by 10% a year lets the client start lower. Try it with the step-up above.
            </Callout>
          )}
          {!covered && s.stepUpPct > 0 && (
            <Callout tone="positive">
              Without the step-up the SIP would be {formatINR(roundUp100(r.monthlySipFlat))} a month.
            </Callout>
          )}
          <Breakdown
            rows={[
              { label: 'Cost today', value: formatCompactINR(s.costToday) },
              { label: `Price rise at ${s.goalInflationPct}% a year`, value: '+' + formatCompactINR(r.futureCost - s.costToday) },
              { label: 'Cost when needed', value: formatCompactINR(r.futureCost), tone: 'strong' },
              ...(s.saved ? [{ label: 'Savings grow to', value: '−' + formatCompactINR(r.savedValue) }] : []),
            ]}
          />
          {!covered && (
            <div className="rounded-lg border bg-card p-4">
              <StackedBars
                data={r.rows.map((row) => ({
                  year: row.year,
                  start: row.start,
                  invested: row.invested,
                  gains: Math.max(0, row.gains),
                }))}
                xKey="year"
                series={[
                  ...(s.saved ? [{ key: 'start', label: 'Already saved', color: 'var(--chart-1)' }] : []),
                  { key: 'invested', label: 'SIPs', color: 'var(--chart-2)' },
                  { key: 'gains', label: 'Gains', color: 'var(--chart-3)' },
                ]}
              />
            </div>
          )}
        </>
      }
    />
  )
}
