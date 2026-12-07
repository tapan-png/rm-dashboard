import { useMemo } from 'react'
import { formatCompactINR, formatINR, formatYearsMonths } from '@/lib/format'
import { emiCalc, LOAN_TYPES, type LoanType } from '../engine/loans'
import { CalculatorShell } from '../components/CalculatorShell'
import { AmountField, FieldGroup, NumberField, SegmentedField, SwitchField } from '../components/fields'
import { Callout, ResultHero, StatGrid, YearTable } from '../components/results'
import { SplitBar, StackedBars } from '../components/charts'
import { useCalcState } from '../useCalcState'
import type { CalculatorMeta } from '../registry'

const DEFAULTS = {
  loanType: 'home' as LoanType,
  amount: 5000000,
  ratePct: 8.5,
  years: 20,
  prepayOn: false,
  prepayFrequency: 'yearly' as 'monthly' | 'yearly' | 'once',
  prepayAmount: 200000,
  prepayYear: 5,
  prepayEffect: 'tenure' as 'tenure' | 'emi',
}

export function EmiCalculator({ meta }: { meta: CalculatorMeta }) {
  const { state: s, set, setState, reset } = useCalcState('emi', DEFAULTS)
  const r = useMemo(() => ({ base: emiCalc(s, false), pre: emiCalc(s, true) }), [s])
  const x = s.prepayOn ? r.pre : r.base
  const saved = r.base.interest - r.pre.interest
  const monthsSaved = r.base.months - r.pre.months

  const pickType = (t: LoanType) =>
    setState((prev) => ({ ...prev, loanType: t, ratePct: LOAN_TYPES[t].ratePct, years: LOAN_TYPES[t].years, amount: LOAN_TYPES[t].quick[1] }))

  return (
    <CalculatorShell
      meta={meta}
      onReset={reset}
      summary={{
        inputs: [
          ['Loan', `${LOAN_TYPES[s.loanType].label}, ${formatCompactINR(s.amount)}`],
          ['Rate', `${s.ratePct}%`],
          ['Tenure', `${s.years} years`],
          ...(s.prepayOn ? [['Prepayment', `${formatCompactINR(s.prepayAmount)} ${s.prepayFrequency === 'once' ? `once in year ${s.prepayYear}` : s.prepayFrequency}`] as [string, string]] : []),
        ],
        results: [
          ['EMI', `${formatINR(r.base.emi)} a month`],
          ['Total interest', formatCompactINR(x.interest)],
          ['Total paid', formatCompactINR(x.total)],
          ...(s.prepayOn ? [['Interest saved by prepaying', formatCompactINR(saved)] as [string, string]] : []),
        ],
      }}
      inputs={
        <>
          <FieldGroup title="The loan">
            <SegmentedField
              value={s.loanType}
              onChange={pickType}
              options={(Object.keys(LOAN_TYPES) as LoanType[]).map((k) => ({ value: k, label: LOAN_TYPES[k].label.replace(' loan', '') }))}
            />
            <AmountField
              label="Loan amount"
              value={s.amount}
              onChange={(v) => set('amount', v)}
              quick={[...LOAN_TYPES[s.loanType].quick]}
            />
            <NumberField label="Interest rate" value={s.ratePct} onChange={(v) => set('ratePct', v)} min={5} max={24} step={0.05} unit="%" defaultValue={LOAN_TYPES[s.loanType].ratePct} />
            <NumberField label="Tenure" value={s.years} onChange={(v) => set('years', v)} min={1} max={30} unit="yrs" />
          </FieldGroup>
          <FieldGroup title="Prepayment">
            <SwitchField
              label="Prepay part of the loan"
              description="See how much interest it saves"
              checked={s.prepayOn}
              onChange={(v) => set('prepayOn', v)}
            />
            {s.prepayOn && (
              <>
                <SegmentedField
                  value={s.prepayFrequency}
                  onChange={(v) => set('prepayFrequency', v)}
                  options={[
                    { value: 'yearly', label: 'Every year' },
                    { value: 'monthly', label: 'Every month' },
                    { value: 'once', label: 'Once' },
                  ]}
                />
                <AmountField
                  label="Prepay"
                  value={s.prepayAmount}
                  onChange={(v) => set('prepayAmount', v)}
                  quick={s.prepayFrequency === 'monthly' ? [5000, 10000, 25000] : [100000, 200000, 500000]}
                />
                {s.prepayFrequency === 'once' && (
                  <NumberField label="At the end of year" value={s.prepayYear} onChange={(v) => set('prepayYear', v)} min={1} max={s.years} />
                )}
                <SegmentedField
                  label="Prepaying lowers the"
                  value={s.prepayEffect}
                  onChange={(v) => set('prepayEffect', v)}
                  options={[
                    { value: 'tenure', label: 'Tenure' },
                    { value: 'emi', label: 'EMI' },
                  ]}
                  hint="Most banks shorten the loan by default. Borrowers can ask to lower the EMI instead."
                />
              </>
            )}
          </FieldGroup>
        </>
      }
      results={
        <>
          <ResultHero
            label="Monthly EMI"
            value={formatINR(r.base.emi)}
            sub={s.prepayOn && s.prepayEffect === 'emi' ? `Falls to ${formatINR(r.pre.lastEmi)} after prepaying` : undefined}
          />
          <StatGrid
            items={[
              { label: 'Principal', value: formatCompactINR(s.amount), swatch: 'var(--chart-1)' },
              { label: 'Total interest', value: formatCompactINR(x.interest), swatch: 'var(--chart-4)' },
              { label: 'Total paid', value: formatCompactINR(x.total) },
            ]}
          />
          <SplitBar
            parts={[
              { label: 'Principal', value: s.amount, color: 'var(--chart-1)' },
              { label: 'Interest', value: x.interest, color: 'var(--chart-4)' },
            ]}
          />
          {s.prepayOn && saved > 0 && (
            <Callout tone="positive">
              Prepaying saves <b>{formatCompactINR(saved)}</b> in interest
              {s.prepayEffect === 'tenure' && monthsSaved > 0 ? ` and ends the loan ${formatYearsMonths(monthsSaved)} early` : ''}.
            </Callout>
          )}
          <div className="rounded-lg border bg-card p-4">
            <StackedBars
              data={x.years.map((y) => ({ year: y.year, principal: y.principal, interest: y.interest }))}
              xKey="year"
              series={[
                { key: 'principal', label: 'Principal', color: 'var(--chart-1)' },
                { key: 'interest', label: 'Interest', color: 'var(--chart-4)' },
              ]}
            />
          </div>
          <YearTable
            title="Repayment schedule"
            columns={['Year', 'Principal', 'Interest', 'Balance']}
            rows={x.years.map((y) => [y.year, formatCompactINR(y.principal), formatCompactINR(y.interest), formatCompactINR(y.balance)])}
          />
        </>
      }
    />
  )
}
