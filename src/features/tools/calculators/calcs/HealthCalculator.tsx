import { useMemo } from 'react'
import { formatCompactINR } from '@/lib/format'
import { HEALTH_DEFAULTS, healthCalc, type CityType } from '../engine/insurance'
import { CalculatorShell } from '../components/CalculatorShell'
import { AmountField, CountField, FieldGroup, SegmentedField, SwitchField } from '../components/fields'
import { Breakdown, Callout, ResultHero } from '../components/results'
import { PlutoReferralDialog } from '../components/PlutoReferralDialog'
import { useCalcState } from '../useCalcState'
import type { CalculatorMeta } from '../registry'

const DEFAULTS = {
  city: 'metro' as CityType,
  adults: 2,
  kids: 1,
  parents: 2,
  parentsAge: 'over60' as 'over60' | 'under60',
  condition: false,
  ownCover: 1000000,
  employerCover: 500000,
  baseOverride: null as number | null,
  topUpOverride: null as number | null,
}

const CITY_LABEL: Record<CityType, string> = { metro: 'Metro', tier2: 'Tier 2', tier3: 'Tier 3' }

export function HealthCalculator({ meta }: { meta: CalculatorMeta }) {
  const { state: s, set, reset } = useCalcState('health', DEFAULTS)
  const r = useMemo(() => healthCalc(s), [s])
  const family = `${s.adults} adult${s.adults > 1 ? 's' : ''}${s.kids ? ` and ${s.kids} child${s.kids > 1 ? 'ren' : ''}` : ''}`

  return (
    <CalculatorShell
      meta={meta}
      onReset={reset}
      extraActions={
        <PlutoReferralDialog
          kind="health"
          suggestedCover={r.recommended}
          context={`${family}, ${CITY_LABEL[s.city].toLowerCase()} city${s.parents ? `, ${s.parents} parent${s.parents > 1 ? 's' : ''} to cover` : ''}. Suggested super top-up ${formatCompactINR(r.topUp)}.`}
        />
      }
      summary={{
        inputs: [
          ['City', CITY_LABEL[s.city]],
          ['Family', family],
          ['Parents covered', String(s.parents)],
          ['Pre-existing condition', s.condition ? 'Yes' : 'No'],
          ['Own policy', formatCompactINR(s.ownCover)],
        ],
        results: [
          ['Family floater', formatCompactINR(r.recommended)],
          ['Super top-up', formatCompactINR(r.topUp)],
          ...(r.parentsTotal ? [['Parents’ policies', r.parentPolicies.map(formatCompactINR).join(' + ')] as [string, string]] : []),
          ['Cover to add', r.gap ? formatCompactINR(r.gap) : 'None'],
        ],
      }}
      inputs={
        <>
          <FieldGroup title="Who to cover">
            <SegmentedField
              label="Where they live"
              value={s.city}
              onChange={(v) => set('city', v)}
              options={(Object.keys(CITY_LABEL) as CityType[]).map((k) => ({ value: k, label: CITY_LABEL[k] }))}
              hint="Hospital bills are highest in metros"
            />
            <CountField
              label="Adults"
              value={s.adults}
              onChange={(v) => set('adults', v)}
              options={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))}
            />
            <CountField
              label="Children"
              value={s.kids}
              onChange={(v) => set('kids', v)}
              options={[0, 1, 2, 3].map((n) => ({ value: n, label: n ? String(n) : 'None' }))}
            />
            <CountField
              label="Parents they cover"
              value={s.parents}
              onChange={(v) => set('parents', v)}
              options={[0, 1, 2, 3, 4].map((n) => ({ value: n, label: n ? String(n) : 'None' }))}
              hint="Include the partner’s parents if they cover them too"
            />
            {s.parents > 0 && (
              <SegmentedField
                label="Parents’ age"
                value={s.parentsAge}
                onChange={(v) => set('parentsAge', v)}
                options={[
                  { value: 'over60', label: 'Over 60' },
                  { value: 'under60', label: 'Under 60' },
                ]}
              />
            )}
            <SwitchField
              label="Anyone with a pre-existing condition"
              description="Diabetes, heart or kidney conditions and so on"
              checked={s.condition}
              onChange={(v) => set('condition', v)}
            />
          </FieldGroup>
          <FieldGroup title="Cover they have">
            <AmountField label="Their own policy" value={s.ownCover} onChange={(v) => set('ownCover', v)} quick={[0, 500000, 1000000, 2500000]} />
            <AmountField
              label="Employer cover"
              value={s.employerCover}
              onChange={(v) => set('employerCover', v)}
              quick={[0, 300000, 500000]}
              hint="Not counted. It ends with the job."
            />
          </FieldGroup>
          <FieldGroup title="Assumptions">
            <AmountField
              label="Base cover for two adults"
              value={s.baseOverride ?? HEALTH_DEFAULTS[s.city][0]}
              onChange={(v) => set('baseOverride', v)}
              quick={[500000, 1000000, 1500000, 2500000]}
              hint={`Billions suggests ${formatCompactINR(HEALTH_DEFAULTS[s.city][0])} in a ${CITY_LABEL[s.city].toLowerCase()} city`}
            />
            <AmountField
              label="Super top-up"
              value={s.topUpOverride ?? HEALTH_DEFAULTS[s.city][1]}
              onChange={(v) => set('topUpOverride', v)}
              quick={[2500000, 5000000, 10000000]}
              hint="Large cover that starts once a year’s bills cross the base cover"
            />
          </FieldGroup>
        </>
      }
      results={
        <>
          <ResultHero
            label="Health cover for the family"
            value={formatCompactINR(r.recommended)}
            sub={`A family floater for ${family}`}
          />
          <Breakdown
            rows={[
              { label: 'Their own policy', value: formatCompactINR(s.ownCover) },
              { label: 'Cover to add', value: r.gap ? formatCompactINR(r.gap) : 'None', tone: r.gap ? 'warning' : 'positive' },
              { label: 'Add a super top-up of', value: formatCompactINR(r.topUp) },
              ...(r.parentsTotal
                ? [
                    {
                      label: r.parentPolicies.length > 1 ? `Separate policies for parents (${r.parentPolicies.length})` : 'Separate policy for parents',
                      value: r.parentPolicies.map(formatCompactINR).join(' + '),
                    },
                  ]
                : []),
            ]}
          />
          <Callout tone="tip">
            A super top-up adds large cover cheaply. It pays once a year’s bills cross the base cover, so set its deductible at{' '}
            {formatCompactINR(r.recommended)}.
          </Callout>
          {s.employerCover > 0 && (
            <Callout tone="warning">
              The {formatCompactINR(s.employerCover)} employer cover isn’t counted. It ends if the client changes jobs, just when they
              might need it most.
            </Callout>
          )}
          <Callout tone="info">
            Billions doesn’t sell insurance. Use <b>Refer to Pluto</b> and Pluto’s team will advise the client and arrange cover.
          </Callout>
        </>
      }
    />
  )
}
