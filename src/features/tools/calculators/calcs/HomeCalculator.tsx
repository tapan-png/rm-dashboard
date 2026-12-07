import { useMemo } from 'react'
import { formatCompactINR, formatINR } from '@/lib/format'
import { emiComfort, homeAfford, homeCheck } from '../engine/loans'
import { CalculatorShell } from '../components/CalculatorShell'
import { AmountField, FieldGroup, NumberField, SegmentedField } from '../components/fields'
import { Breakdown, Callout, Meter, ResultHero, StatGrid } from '../components/results'
import { useCalcState } from '../useCalcState'
import type { CalculatorMeta } from '../registry'

const DEFAULTS = {
  mode: 'afford' as 'afford' | 'check',
  income: 300000,
  existingEmis: 20000,
  savings: 6000000,
  ratePct: 8.5,
  years: 20,
  foirPct: 40,
  costsPct: 8,
  price: 25000000,
}

const COMFORT = {
  comfortable: { label: 'Comfortable', tone: 'positive' },
  manageable: { label: 'Manageable', tone: 'warning' },
  stretched: { label: 'Stretched', tone: 'negative' },
} as const

export function HomeCalculator({ meta }: { meta: CalculatorMeta }) {
  const { state: s, set, reset } = useCalcState('home', DEFAULTS)
  const a = useMemo(() => homeAfford(s), [s])
  const c = useMemo(() => homeCheck(s), [s])
  const afford = s.mode === 'afford'
  const share = afford ? a.share : c.share
  const comfort = COMFORT[emiComfort(share)]

  return (
    <CalculatorShell
      meta={meta}
      onReset={reset}
      summary={{
        inputs: [
          ['Monthly take-home pay', formatINR(s.income)],
          ['Existing EMIs', formatINR(s.existingEmis)],
          ['Savings for the home', formatCompactINR(s.savings)],
          ['Loan', `${s.ratePct}% for ${s.years} years`],
          ...(afford ? [] : [['Home price', formatCompactINR(s.price)] as [string, string]]),
        ],
        results: afford
          ? [
              ['Home they can afford', formatCompactINR(a.price)],
              ['Loan', formatCompactINR(a.loan)],
              ['EMI', `${formatINR(a.emi)} a month`],
              ['EMIs as share of pay', `${Math.round(a.share)}% (${comfort.label})`],
            ]
          : [
              ['Loan they can get', formatCompactINR(c.loan)],
              ['Cash needed', formatCompactINR(c.cashNeeded)],
              ['Shortfall', c.shortfall ? formatCompactINR(c.shortfall) : 'None'],
              ['EMI', `${formatINR(c.emi)} a month`],
            ],
      }}
      inputs={
        <>
          <SegmentedField
            value={s.mode}
            onChange={(v) => set('mode', v)}
            options={[
              { value: 'afford', label: 'What can they afford' },
              { value: 'check', label: 'Check a price' },
            ]}
          />
          <FieldGroup title="Income and savings">
            <AmountField
              label="Monthly take-home pay"
              value={s.income}
              onChange={(v) => set('income', v)}
              quick={[100000, 200000, 300000, 500000]}
              hint="Add the partner’s if they’re buying together"
            />
            <AmountField
              label="EMIs already being paid"
              value={s.existingEmis}
              onChange={(v) => set('existingEmis', v)}
              quick={[0, 10000, 25000, 50000]}
            />
            <AmountField
              label="Savings for the home"
              value={s.savings}
              onChange={(v) => set('savings', v)}
              quick={[2000000, 5000000, 10000000]}
            />
            {!afford && (
              <AmountField
                label="Price of the home"
                value={s.price}
                onChange={(v) => set('price', v)}
                quick={[10000000, 25000000, 50000000]}
              />
            )}
          </FieldGroup>
          <FieldGroup title="The loan">
            <NumberField label="Interest rate" value={s.ratePct} onChange={(v) => set('ratePct', v)} min={5} max={15} step={0.05} unit="%" defaultValue={DEFAULTS.ratePct} />
            <NumberField label="Tenure" value={s.years} onChange={(v) => set('years', v)} min={5} max={30} unit="yrs" />
          </FieldGroup>
          <FieldGroup title="Assumptions">
            <NumberField
              label="Max share of income for EMIs"
              value={s.foirPct}
              onChange={(v) => set('foirPct', v)}
              min={20}
              max={60}
              unit="%"
              defaultValue={DEFAULTS.foirPct}
              hint="Banks usually allow 40–50%. Below 30% is comfortable."
            />
            <NumberField
              label="Stamp duty, registration and other costs"
              value={s.costsPct}
              onChange={(v) => set('costsPct', v)}
              min={0}
              max={15}
              step={0.5}
              unit="%"
              defaultValue={DEFAULTS.costsPct}
              hint="About 6–8% in most cities. Banks don’t lend for these."
            />
          </FieldGroup>
        </>
      }
      results={
        afford ? (
          <>
            <ResultHero
              label="They can afford a home worth"
              value={formatCompactINR(a.price)}
              sub={
                a.limitedBy === 'down'
                  ? 'Limited by savings: banks lend only part of the price, so the down payment sets the ceiling.'
                  : 'Limited by income: this is the biggest EMI the take-home pay supports.'
              }
            />
            <StatGrid
              items={[
                { label: 'Loan', value: formatCompactINR(a.loan) },
                { label: 'EMI', value: `${formatINR(a.emi)}` },
                { label: 'Down payment', value: formatCompactINR(a.downPayment) },
                { label: 'Stamp duty and costs', value: formatCompactINR(a.costs) },
              ]}
            />
            <div className="space-y-2 rounded-lg border bg-card p-4">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">All EMIs as a share of take-home pay</span>
                <span className={comfort.tone === 'positive' ? 'text-success' : comfort.tone === 'warning' ? 'text-warning' : 'text-destructive'}>
                  {Math.round(a.share)}% · {comfort.label}
                </span>
              </div>
              <Meter value={a.share} max={60} marks={[30, 40, 60]} tone={comfort.tone} />
            </div>
            <Callout tone="info">
              Banks lend up to {Math.round(a.ltv * 100)}% of the price for a loan this size (RBI limits). The rest, plus stamp duty, comes
              from savings.
            </Callout>
          </>
        ) : (
          <>
            <ResultHero
              tone={c.shortfall ? 'warning' : 'positive'}
              label={`For a ${formatCompactINR(s.price)} home`}
              value={c.shortfall ? `${formatCompactINR(c.shortfall)} short` : 'Within reach'}
              sub={
                c.shortfall
                  ? `They need ${formatCompactINR(c.cashNeeded)} in cash and have ${formatCompactINR(s.savings)}.`
                  : `They need ${formatCompactINR(c.cashNeeded)} in cash, and have enough saved.`
              }
            />
            <Breakdown
              rows={[
                { label: 'Price', value: formatCompactINR(c.price) },
                { label: c.cappedByIncome ? 'Loan (limited by income)' : 'Loan (bank limit)', value: '−' + formatCompactINR(c.loan) },
                { label: 'Down payment', value: formatCompactINR(c.downNeeded) },
                { label: 'Stamp duty and costs', value: '+' + formatCompactINR(c.costs) },
                { label: 'Cash needed', value: formatCompactINR(c.cashNeeded), tone: 'strong' },
                { label: 'EMI', value: `${formatINR(c.emi)} a month` },
              ]}
            />
            <div className="space-y-2 rounded-lg border bg-card p-4">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">All EMIs as a share of take-home pay</span>
                <span className={comfort.tone === 'positive' ? 'text-success' : comfort.tone === 'warning' ? 'text-warning' : 'text-destructive'}>
                  {Math.round(c.share)}% · {comfort.label}
                </span>
              </div>
              <Meter value={c.share} max={60} marks={[30, 40, 60]} tone={comfort.tone} />
            </div>
          </>
        )
      }
    />
  )
}
