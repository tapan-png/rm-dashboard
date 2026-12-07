import { useMemo } from 'react'
import { formatCompactINR, formatINR } from '@/lib/format'
import { costOfDelay } from '../engine/investing'
import { CalculatorShell } from '../components/CalculatorShell'
import { AmountField, FieldGroup, NumberField } from '../components/fields'
import { Callout, ResultHero } from '../components/results'
import { StackedBars } from '../components/charts'
import { useCalcState } from '../useCalcState'
import type { CalculatorMeta } from '../registry'

const DEFAULTS = { monthly: 25000, years: 20, returnPct: 12 }
const DELAYS = [1, 2, 3, 5]
const roundUp100 = (n: number) => Math.ceil(n / 100) * 100

export function DelayCalculator({ meta }: { meta: CalculatorMeta }) {
  const { state: s, set, reset } = useCalcState('delay', DEFAULTS)
  const r = useMemo(() => costOfDelay(s, DELAYS), [s])
  const three = r.rows.find((x) => x.delayYears === 3) ?? r.rows[r.rows.length - 1]

  return (
    <CalculatorShell
      meta={meta}
      onReset={reset}
      summary={{
        inputs: [
          ['Monthly SIP', formatINR(s.monthly)],
          ['Money needed in', `${s.years} years`],
          ['Expected return', `${s.returnPct}% a year`],
        ],
        results: [
          ['Start today', formatCompactINR(r.now.value)],
          ...r.rows.map(
            (x) => [`Wait ${x.delayYears} ${x.delayYears === 1 ? 'year' : 'years'}`, `${formatCompactINR(x.value)} (−${formatCompactINR(x.loss)})`] as [string, string],
          ),
        ],
      }}
      inputs={
        <>
          <FieldGroup title="The SIP">
            <AmountField
              label="Monthly SIP"
              value={s.monthly}
              onChange={(v) => set('monthly', v)}
              quick={[10000, 25000, 50000, 100000]}
            />
            <NumberField
              label="Money needed in"
              value={s.years}
              onChange={(v) => set('years', v)}
              min={6}
              max={40}
              unit="yrs"
              hint="The goal date stays fixed. Starting later means fewer years of investing."
            />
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
          </FieldGroup>
        </>
      }
      results={
        <>
          {three && (
            <ResultHero
              tone="warning"
              label={`Waiting ${three.delayYears} years to start costs`}
              value={formatCompactINR(three.loss)}
              sub={`${formatCompactINR(r.now.value)} if the client starts today, ${formatCompactINR(three.value)} if they wait.`}
            />
          )}
          <div className="overflow-hidden rounded-lg border bg-card">
            <table className="w-full text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 text-left font-medium">Start</th>
                  <th className="px-4 py-2 text-right font-medium">Grows to</th>
                  <th className="px-4 py-2 text-right font-medium">Lost by waiting</th>
                  <th className="px-4 py-2 text-right font-medium">SIP to catch up</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-dashed">
                  <td className="px-4 py-2 font-medium">Today</td>
                  <td className="px-4 py-2 text-right font-semibold tabular-nums">{formatCompactINR(r.now.value)}</td>
                  <td className="px-4 py-2 text-right text-muted-foreground">—</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatINR(s.monthly)}</td>
                </tr>
                {r.rows.map((x) => (
                  <tr key={x.delayYears} className="border-t border-dashed">
                    <td className="px-4 py-2">
                      In {x.delayYears} {x.delayYears === 1 ? 'year' : 'years'}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{formatCompactINR(x.value)}</td>
                    <td className="px-4 py-2 text-right text-destructive tabular-nums">−{formatCompactINR(x.loss)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{formatINR(roundUp100(x.sipToCatchUp))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="rounded-lg border bg-card p-4">
            <StackedBars
              data={[
                { label: 0, invested: r.now.invested, gains: r.now.value - r.now.invested },
                ...r.rows.map((x) => ({ label: x.delayYears, invested: x.invested, gains: x.value - x.invested })),
              ]}
              xKey="label"
              xPrefix="Delay (years): "
              series={[
                { key: 'invested', label: 'Invested', color: 'var(--chart-2)' },
                { key: 'gains', label: 'Gains', color: 'var(--chart-3)' },
              ]}
            />
            <p className="mt-1 text-center text-xs text-muted-foreground">Years of delay</p>
          </div>
          {three && (
            <Callout tone="tip">
              To end up with the same {formatCompactINR(r.now.value)} after waiting {three.delayYears} years, the SIP would have
              to be {formatINR(roundUp100(three.sipToCatchUp))} a month instead of {formatINR(s.monthly)}.
            </Callout>
          )}
        </>
      }
    />
  )
}
