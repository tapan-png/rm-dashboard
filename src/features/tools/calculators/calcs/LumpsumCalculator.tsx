import { useMemo } from 'react'
import { formatCompactINR } from '@/lib/format'
import { inflationFactor, lumpCalc } from '../engine/investing'
import { CalculatorShell } from '../components/CalculatorShell'
import { AmountField, FieldGroup, NumberField, SwitchField } from '../components/fields'
import { Callout, ResultHero, StatGrid, YearTable } from '../components/results'
import { StackedBars } from '../components/charts'
import { useCalcState } from '../useCalcState'
import type { CalculatorMeta } from '../registry'

const DEFAULTS = {
  amount: 500000,
  years: 10,
  returnPct: 12,
  topUpOn: false,
  topUp: 100000,
  todaysMoney: false,
  inflationPct: 6,
}

export function LumpsumCalculator({ meta }: { meta: CalculatorMeta }) {
  const { state: s, set, reset } = useCalcState('lumpsum', DEFAULTS)
  const r = useMemo(() => {
    const x = lumpCalc(s)
    const base = s.topUpOn ? lumpCalc({ ...s, topUpOn: false }) : null
    const defl = s.todaysMoney ? inflationFactor(s.inflationPct, s.years) : 1
    return { x, base, defl, multiple: x.value / x.invested }
  }, [s])
  const show = (n: number) => formatCompactINR(n / r.defl)

  return (
    <CalculatorShell
      meta={meta}
      onReset={reset}
      summary={{
        inputs: [
          ['Invest once', formatCompactINR(s.amount)],
          ['Years', String(s.years)],
          ['Expected return', `${s.returnPct}% a year`],
          ...(s.topUpOn ? [['Yearly top-up', formatCompactINR(s.topUp)] as [string, string]] : []),
        ],
        results: [
          [`Value after ${s.years} years`, show(r.x.value)],
          ['Invested', show(r.x.invested)],
          ['Gains', show(r.x.gains)],
        ],
      }}
      inputs={
        <>
          <FieldGroup title="The investment">
            <AmountField
              label="Invest once"
              value={s.amount}
              onChange={(v) => set('amount', v)}
              quick={[100000, 500000, 1000000, 5000000]}
            />
            <NumberField label="For how many years" value={s.years} onChange={(v) => set('years', v)} min={1} max={40} unit="yrs" />
            <SwitchField
              label="Add a top-up every year"
              description="Like investing part of a yearly bonus"
              checked={s.topUpOn}
              onChange={(v) => set('topUpOn', v)}
            />
            {s.topUpOn && (
              <AmountField label="Every year, add" value={s.topUp} onChange={(v) => set('topUp', v)} quick={[50000, 100000, 500000]} />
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
          <ResultHero
            label={`In ${s.years} years this could grow to${s.todaysMoney ? ' (today’s money)' : ''}`}
            value={show(r.x.value)}
            sub={`About ${r.multiple.toFixed(1)} times what goes in`}
          />
          <StatGrid
            items={[
              { label: 'You invest', value: show(r.x.invested), swatch: 'var(--chart-2)' },
              { label: 'Gains', value: show(r.x.gains), swatch: 'var(--chart-3)', tone: 'positive' },
            ]}
          />
          {r.base && (
            <Callout tone="positive">
              The yearly top-ups add {show(r.x.value - r.base.value)} compared with investing {formatCompactINR(s.amount)} once.
            </Callout>
          )}
          <div className="rounded-lg border bg-card p-4">
            <StackedBars
              data={r.x.rows.map((row) => ({
                year: row.year,
                invested: row.invested / r.defl,
                gains: Math.max(0, row.gains) / r.defl,
              }))}
              xKey="year"
              series={[
                { key: 'invested', label: 'Invested', color: 'var(--chart-2)' },
                { key: 'gains', label: 'Gains', color: 'var(--chart-3)' },
              ]}
            />
          </div>
          <YearTable
            columns={['Year', 'Invested', 'Gains', 'Value']}
            rows={r.x.rows.map((row) => [row.year, show(row.invested), show(row.gains), show(row.value)])}
          />
        </>
      }
    />
  )
}
