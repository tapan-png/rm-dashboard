import { useMemo } from 'react'
import { formatCompactINR, formatINR } from '@/lib/format'
import { inflationFactor, sipCalc, sipNeeded, type SipInput } from '../engine/investing'
import { CalculatorShell } from '../components/CalculatorShell'
import { AmountField, FieldGroup, NumberField, SegmentedField, SwitchField } from '../components/fields'
import { Callout, ResultHero, StatGrid, YearTable } from '../components/results'
import { StackedBars } from '../components/charts'
import { useCalcState } from '../useCalcState'
import type { CalculatorMeta } from '../registry'

const DEFAULTS = {
  mode: 'grow' as 'grow' | 'goal',
  target: 10000000,
  start: 0,
  amount: 25000,
  stepUpOn: false,
  stepUpMode: 'pct' as 'pct' | 'amount',
  stepUpPct: 10,
  stepUpAmount: 2500,
  returnPct: 12,
  years: 15,
  todaysMoney: false,
  inflationPct: 6,
}

const roundUp100 = (n: number) => Math.ceil(n / 100) * 100

export function SipCalculator({ meta }: { meta: CalculatorMeta }) {
  const { state: s, set, reset } = useCalcState('sip', DEFAULTS)

  const r = useMemo(() => {
    const input: SipInput = { ...s }
    const monthly = s.mode === 'goal' ? sipNeeded(input, s.target) : s.amount
    const x = sipCalc(input, monthly)
    const stepping = s.stepUpOn && (s.stepUpMode === 'pct' ? s.stepUpPct : s.stepUpAmount) > 0
    const with10 = { ...input, stepUpOn: true, stepUpMode: 'pct' as const, stepUpPct: 10 }
    const alt = stepping ? null : s.mode === 'goal' ? sipNeeded(with10, s.target) : sipCalc(with10).value
    const defl = s.todaysMoney ? inflationFactor(s.inflationPct, s.years) : 1
    return { monthly, x, stepping, alt, defl }
  }, [s])

  const show = (n: number) => formatCompactINR(n / r.defl)
  const goal = s.mode === 'goal'
  const headStartOnly = goal && r.monthly < 1

  const summary = {
    inputs: [
      ...(goal ? [['Goal', formatCompactINR(s.target)] as [string, string]] : [['Monthly SIP', formatINR(s.amount)] as [string, string]]),
      ['Years', String(s.years)],
      ['Expected return', `${s.returnPct}% a year`],
      ...(s.start ? [['Already invested', formatCompactINR(s.start)] as [string, string]] : []),
      ...(r.stepping
        ? [['Yearly step-up', s.stepUpMode === 'pct' ? `${s.stepUpPct}%` : formatINR(s.stepUpAmount)] as [string, string]]
        : []),
    ] as [string, string][],
    results: [
      ...(goal ? [['SIP needed', `${formatINR(roundUp100(r.monthly))} a month`] as [string, string]] : []),
      ['Value after ' + s.years + ' years', show(r.x.value)],
      ['Total invested', show(r.x.invested + s.start)],
      ['Gains', show(r.x.gains)],
    ] as [string, string][],
  }

  return (
    <CalculatorShell
      meta={meta}
      onReset={reset}
      summary={summary}
      inputs={
        <>
          <SegmentedField
            value={s.mode}
            onChange={(v) => set('mode', v)}
            options={[
              { value: 'grow', label: 'Grow an amount' },
              { value: 'goal', label: 'Reach a goal' },
            ]}
          />
          <FieldGroup title="The SIP">
            {goal ? (
              <AmountField
                label="Goal amount"
                value={s.target}
                onChange={(v) => set('target', v)}
                quick={[2500000, 5000000, 10000000, 50000000]}
              />
            ) : (
              <AmountField
                label="Invest every month"
                value={s.amount}
                onChange={(v) => set('amount', v)}
                quick={[10000, 25000, 50000, 100000]}
              />
            )}
            <NumberField label="For how many years" value={s.years} onChange={(v) => set('years', v)} min={1} max={40} unit="yrs" />
            <AmountField
              label="Already invested (head start)"
              value={s.start}
              onChange={(v) => set('start', v)}
              quick={[0, 500000, 2500000]}
              hint="Money already set aside that keeps growing alongside the SIP"
            />
          </FieldGroup>
          <FieldGroup title="Step-up">
            <SwitchField
              label="Raise the SIP every year"
              description="Most people raise it as their salary grows"
              checked={s.stepUpOn}
              onChange={(v) => set('stepUpOn', v)}
            />
            {s.stepUpOn && (
              <>
                <SegmentedField
                  value={s.stepUpMode}
                  onChange={(v) => set('stepUpMode', v)}
                  options={[
                    { value: 'pct', label: 'By a %' },
                    { value: 'amount', label: 'By an amount' },
                  ]}
                />
                {s.stepUpMode === 'pct' ? (
                  <NumberField label="Raise by" value={s.stepUpPct} onChange={(v) => set('stepUpPct', v)} min={1} max={50} unit="%" />
                ) : (
                  <AmountField
                    label="Raise the monthly SIP by"
                    value={s.stepUpAmount}
                    onChange={(v) => set('stepUpAmount', v)}
                    quick={[1000, 2500, 5000]}
                  />
                )}
              </>
            )}
          </FieldGroup>
          <FieldGroup title="Assumptions">
            <NumberField
              label="Expected return"
              value={s.returnPct}
              onChange={(v) => set('returnPct', v)}
              min={1}
              max={25}
              step={0.5}
              unit="%"
              defaultValue={DEFAULTS.returnPct}
              hint="Equity funds have returned 11–13% a year over long periods. Not guaranteed."
            />
            <SwitchField
              label="Show in today’s money"
              description="Adjusts the result for inflation"
              checked={s.todaysMoney}
              onChange={(v) => set('todaysMoney', v)}
            />
            {s.todaysMoney && (
              <NumberField
                label="Inflation"
                value={s.inflationPct}
                onChange={(v) => set('inflationPct', v)}
                min={2}
                max={12}
                step={0.5}
                unit="%"
                defaultValue={DEFAULTS.inflationPct}
              />
            )}
          </FieldGroup>
        </>
      }
      results={
        <>
          {goal ? (
            headStartOnly ? (
              <ResultHero
                tone="positive"
                label={`To reach ${formatCompactINR(s.target)} in ${s.years} years`}
                value="No SIP needed"
                sub={`${formatCompactINR(s.start)} grows to ${show(r.x.startValue)} on its own.`}
              />
            ) : (
              <ResultHero
                label={`To reach ${formatCompactINR(s.target)} in ${s.years} years, invest`}
                value={formatINR(roundUp100(r.monthly))}
                suffix="a month"
                sub={r.stepping ? `Rising to ${formatINR(r.x.lastMonthly)} a month by year ${s.years}` : undefined}
              />
            )
          ) : (
            <ResultHero
              label={`In ${s.years} years this could grow to${s.todaysMoney ? ' (today’s money)' : ''}`}
              value={show(r.x.value)}
            />
          )}
          <StatGrid
            items={[
              ...(s.start ? [{ label: 'Head start', value: show(s.start), swatch: 'var(--chart-1)' }] : []),
              { label: s.start ? 'SIPs' : 'You invest', value: show(r.x.invested), swatch: 'var(--chart-2)' },
              { label: 'Gains', value: show(r.x.gains), swatch: 'var(--chart-3)', tone: 'positive' as const },
            ]}
          />
          {!headStartOnly &&
            (r.stepping ? (
              <Callout tone="positive">
                {goal
                  ? `With the step-up, the SIP grows to ${formatINR(r.x.lastMonthly)} a month by year ${s.years}.`
                  : `Stepping up adds ${show(r.x.value - r.x.valueWithoutStepUp)} compared with keeping ${formatINR(s.amount)} a month. The SIP reaches ${formatINR(r.x.lastMonthly)} a month in year ${s.years}.`}
              </Callout>
            ) : (
              r.alt !== null && (
                <Callout tone="tip">
                  {goal
                    ? `Raising the SIP by 10% a year means starting with just ${formatINR(roundUp100(r.alt))} a month.`
                    : `Raising the SIP by 10% a year could grow this to ${show(r.alt)} instead of ${show(r.x.value)}.`}
                </Callout>
              )
            ))}
          <div className="rounded-lg border bg-card p-4">
            <StackedBars
              data={r.x.rows.map((row) => ({
                year: row.year,
                start: row.start / r.defl,
                invested: row.invested / r.defl,
                gains: Math.max(0, row.gains) / r.defl,
              }))}
              xKey="year"
              series={[
                ...(s.start ? [{ key: 'start', label: 'Head start', color: 'var(--chart-1)' }] : []),
                { key: 'invested', label: 'Invested', color: 'var(--chart-2)' },
                { key: 'gains', label: 'Gains', color: 'var(--chart-3)' },
              ]}
            />
          </div>
          <YearTable
            columns={['Year', 'Invested', 'Gains', 'Value']}
            rows={r.x.rows.map((row) => [
              row.year,
              show(row.invested + row.start),
              show(row.gains),
              show(row.value),
            ])}
          />
        </>
      }
    />
  )
}
