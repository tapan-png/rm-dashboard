import { useMemo } from 'react'
import { formatCompactINR, formatINR, formatYearsMonths } from '@/lib/format'
import { maxMonthlyWithdrawal, withdrawalCalc, WITHDRAWAL_MAX_YEARS } from '../engine/retirement'
import { CalculatorShell } from '../components/CalculatorShell'
import { AmountField, FieldGroup, NumberField, SwitchField } from '../components/fields'
import { Callout, ResultHero, StatGrid, YearTable } from '../components/results'
import { AreaLine } from '../components/charts'
import { useCalcState } from '../useCalcState'
import type { CalculatorMeta } from '../registry'

const DEFAULTS = {
  corpus: 20000000,
  monthly: 100000,
  returnPct: 8,
  inflationOn: true,
  inflationPct: 6,
  sipOn: false,
  sip: 25000,
  sipYears: 5,
}

const roundDown1000 = (n: number) => Math.floor(n / 1000) * 1000

export function WithdrawalCalculator({ meta }: { meta: CalculatorMeta }) {
  const { state: s, set, reset } = useCalcState('withdrawal', DEFAULTS)
  const r = useMemo(() => {
    const x = withdrawalCalc(s)
    return { x, safe25: maxMonthlyWithdrawal(s, 25), safe30: maxMonthlyWithdrawal(s, 30) }
  }, [s])
  const forever = r.x.runsOutMonth === null
  const lasts = forever ? `${WITHDRAWAL_MAX_YEARS}+ years` : formatYearsMonths(r.x.runsOutMonth ?? 0)

  return (
    <CalculatorShell
      meta={meta}
      onReset={reset}
      summary={{
        inputs: [
          ['Money to withdraw from', formatCompactINR(s.corpus)],
          ['Monthly withdrawal', formatINR(s.monthly)],
          ['Expected return', `${s.returnPct}% a year`],
          ['Rises with inflation', s.inflationOn ? `Yes, ${s.inflationPct}% a year` : 'No'],
        ],
        results: [
          ['Money lasts', lasts],
          ['Total withdrawn', formatCompactINR(r.x.totalWithdrawn)],
          ['Most it can pay for 25 years', `${formatINR(roundDown1000(r.safe25))} a month`],
        ],
      }}
      inputs={
        <>
          <FieldGroup title="The money">
            <AmountField
              label="Money to withdraw from"
              value={s.corpus}
              onChange={(v) => set('corpus', v)}
              quick={[5000000, 10000000, 20000000, 50000000]}
            />
            <AmountField
              label="Take out every month"
              value={s.monthly}
              onChange={(v) => set('monthly', v)}
              quick={[50000, 100000, 200000, 300000]}
            />
            <SwitchField
              label="Raise withdrawals with inflation"
              description="So the monthly amount keeps its buying power"
              checked={s.inflationOn}
              onChange={(v) => set('inflationOn', v)}
            />
            <SwitchField
              label="Keep a SIP going for a while"
              description="For example, while still working part time"
              checked={s.sipOn}
              onChange={(v) => set('sipOn', v)}
            />
            {s.sipOn && (
              <>
                <AmountField label="Monthly SIP" value={s.sip} onChange={(v) => set('sip', v)} quick={[10000, 25000, 50000]} />
                <NumberField label="For" value={s.sipYears} onChange={(v) => set('sipYears', v)} min={1} max={20} unit="yrs" />
              </>
            )}
          </FieldGroup>
          <FieldGroup title="Assumptions">
            <NumberField
              label="Expected return"
              value={s.returnPct}
              onChange={(v) => set('returnPct', v)}
              min={1}
              max={20}
              step={0.5}
              unit="%"
              defaultValue={DEFAULTS.returnPct}
              hint="Usually lower than for growth, as withdrawal money sits in safer funds"
            />
            {s.inflationOn && (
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
            tone={forever ? 'positive' : (r.x.runsOutMonth ?? 0) < 20 * 12 ? 'warning' : 'default'}
            label={`Taking out ${formatINR(s.monthly)} a month, the money lasts`}
            value={lasts}
            sub={
              forever
                ? `About ${formatCompactINR(r.x.balance)} would still be left after ${WITHDRAWAL_MAX_YEARS} years.`
                : `It runs out after ${formatYearsMonths(r.x.runsOutMonth ?? 0)}.`
            }
          />
          <StatGrid
            items={[
              { label: 'Total withdrawn', value: formatCompactINR(r.x.totalWithdrawn) },
              {
                label: s.inflationOn ? 'Withdrawal in the last year' : 'Monthly withdrawal',
                value: formatINR(r.x.lastMonthly),
              },
            ]}
          />
          <Callout tone="tip">
            To last 25 years, take out up to <b>{formatINR(roundDown1000(r.safe25))}</b> a month. To last 30 years, up to{' '}
            <b>{formatINR(roundDown1000(r.safe30))}</b>.
          </Callout>
          <div className="rounded-lg border bg-card p-4">
            <AreaLine
              data={[{ year: 0, balance: s.corpus }, ...r.x.rows.map((row) => ({ year: row.year, balance: row.balance }))]}
              xKey="year"
              xPrefix="Year "
              series={[{ key: 'balance', label: 'Money left', color: 'var(--chart-1)' }]}
            />
          </div>
          <YearTable
            columns={['Year', 'Money left']}
            rows={r.x.rows.map((row) => [row.year, formatCompactINR(row.balance)])}
          />
        </>
      }
    />
  )
}
