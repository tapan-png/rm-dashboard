import { useMemo } from 'react'
import { formatCompactINR, formatINR } from '@/lib/format'
import { termCalc } from '../engine/insurance'
import { CalculatorShell } from '../components/CalculatorShell'
import { AmountField, FieldGroup, NumberField } from '../components/fields'
import { Breakdown, Callout, ResultHero } from '../components/results'
import { SplitBar } from '../components/charts'
import { PlutoReferralDialog } from '../components/PlutoReferralDialog'
import { useCalcState } from '../useCalcState'
import type { CalculatorMeta } from '../registry'

const DEFAULTS = {
  age: 34,
  income: 3600000,
  spend: 150000,
  years: 25,
  loans: 12000000,
  goals: 6000000,
  assets: 5000000,
  existingCover: 10000000,
  inflationPct: 6,
  returnPct: 7,
}

export function TermCalculator({ meta }: { meta: CalculatorMeta }) {
  const { state: s, set, reset } = useCalcState('term', DEFAULTS)
  const r = useMemo(() => termCalc(s), [s])

  return (
    <CalculatorShell
      meta={meta}
      onReset={reset}
      extraActions={
        <PlutoReferralDialog
          kind="term"
          suggestedCover={r.recommended}
          context={`Age ${s.age}, income ${formatCompactINR(s.income)} a year, existing cover ${formatCompactINR(s.existingCover)}.`}
        />
      }
      summary={{
        inputs: [
          ['Age', String(s.age)],
          ['Yearly income', formatCompactINR(s.income)],
          ['Monthly spending', formatINR(s.spend)],
          ['Support the family for', `${s.years} years`],
          ['Loans', formatCompactINR(s.loans)],
          ['Goals to fund', formatCompactINR(s.goals)],
          ['Investments', formatCompactINR(s.assets)],
          ['Existing cover', formatCompactINR(s.existingCover)],
        ],
        results: [
          ['Life cover needed', formatCompactINR(r.recommended)],
          ['Cover to add', r.gap ? formatCompactINR(r.gap) : 'None'],
        ],
      }}
      inputs={
        <>
          <FieldGroup title="About the client">
            <NumberField label="Age" value={s.age} onChange={(v) => set('age', v)} min={18} max={65} unit="yrs" />
            <AmountField label="Yearly income" value={s.income} onChange={(v) => set('income', v)} quick={[1200000, 2400000, 5000000]} />
            <AmountField
              label="Monthly household spending"
              value={s.spend}
              onChange={(v) => set('spend', v)}
              quick={[50000, 100000, 200000]}
            />
            <NumberField
              label="Support the family for"
              value={s.years}
              onChange={(v) => set('years', v)}
              min={5}
              max={40}
              unit="yrs"
              hint="Until the youngest child is independent, or the partner retires"
            />
          </FieldGroup>
          <FieldGroup title="What the family would need to pay">
            <AmountField label="Loans outstanding" value={s.loans} onChange={(v) => set('loans', v)} quick={[0, 2500000, 5000000, 10000000]} />
            <AmountField
              label="Goals to fund"
              value={s.goals}
              onChange={(v) => set('goals', v)}
              quick={[0, 2500000, 5000000]}
              hint="Children’s education and weddings"
            />
          </FieldGroup>
          <FieldGroup title="What they already have">
            <AmountField
              label="Investments the family could use"
              value={s.assets}
              onChange={(v) => set('assets', v)}
              quick={[0, 2500000, 5000000, 10000000]}
            />
            <AmountField
              label="Life cover the client has"
              value={s.existingCover}
              onChange={(v) => set('existingCover', v)}
              quick={[0, 5000000, 10000000]}
              hint="Leave out employer cover. It ends with the job."
            />
          </FieldGroup>
          <FieldGroup title="Assumptions">
            <NumberField
              label="Inflation"
              value={s.inflationPct}
              onChange={(v) => set('inflationPct', v)}
              min={3}
              max={10}
              step={0.5}
              unit="%"
              defaultValue={DEFAULTS.inflationPct}
              hint="How fast the family’s expenses grow"
            />
            <NumberField
              label="Return on the payout"
              value={s.returnPct}
              onChange={(v) => set('returnPct', v)}
              min={1}
              max={15}
              step={0.5}
              unit="%"
              defaultValue={DEFAULTS.returnPct}
              hint="The family would invest the payout safely"
            />
          </FieldGroup>
        </>
      }
      results={
        <>
          <ResultHero
            label="Term life cover the family needs"
            value={formatCompactINR(r.recommended)}
            sub={`About ${r.incomeMultiple.toFixed(0)} times yearly income. Most planners suggest 10 to 15 times.`}
          />
          <SplitBar
            parts={[
              { label: 'Family expenses', value: r.expensesNeed, color: 'var(--chart-1)' },
              { label: 'Loans', value: s.loans, color: 'var(--chart-4)' },
              { label: 'Goals', value: s.goals, color: 'var(--chart-2)' },
            ]}
          />
          <Breakdown
            rows={[
              { label: `Family expenses for ${s.years} years`, value: formatCompactINR(r.expensesNeed) },
              { label: 'Loans to repay', value: formatCompactINR(s.loans) },
              { label: 'Goals to fund', value: formatCompactINR(s.goals) },
              { label: 'What the family would need', value: formatCompactINR(r.totalNeed), tone: 'strong' },
              { label: 'Less investments they could use', value: '−' + formatCompactINR(s.assets) },
              { label: 'Cover the client has', value: formatCompactINR(s.existingCover) },
              {
                label: 'Cover to add',
                value: r.gap ? formatCompactINR(r.gap) : 'None',
                tone: r.gap ? 'warning' : 'positive',
              },
            ]}
          />
          <Callout tone="info">
            A plan that runs until at least 60 protects the family through the working years. Billions doesn’t sell insurance: use{' '}
            <b>Refer to Pluto</b> and Pluto’s team will advise the client.
          </Callout>
        </>
      }
    />
  )
}
