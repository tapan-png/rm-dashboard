import { useMemo, useState, type ReactNode } from 'react'
import { formatCompactINR, formatINR, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import { compareRegimes, LIMITS, TAX_YEAR_LABEL, type AgeGroup, type IncomeTaxInput, type Regime, type RegimeResult } from '../engine/incomeTax'
import { CalculatorShell } from '../components/CalculatorShell'
import { AmountField, FieldGroup, SegmentedField } from '../components/fields'
import { Callout, ResultHero } from '../components/results'
import { useCalcState } from '../useCalcState'
import type { CalculatorMeta } from '../registry'

const DEFAULTS: IncomeTaxInput = {
  ageGroup: 'below60',
  salary: 3000000,
  exemptAllowances: 240000,
  interest: 100000,
  rent: 0,
  otherIncome: 0,
  stcgEquity: 0,
  ltcgEquity: 0,
  d80C: 150000,
  d80D: 25000,
  homeLoanInterest: 0,
  d80CCD1B: 50000,
  d80TTA: 10000,
  otherDeductions: 0,
  employerNps: 0,
}

const AGE_OPTIONS: { value: AgeGroup; label: string }[] = [
  { value: 'below60', label: 'Below 60' },
  { value: '60to80', label: '60 to 80' },
  { value: 'above80', label: 'Above 80' },
]

const lakh = (n: number) => formatCompactINR(n)

export function IncomeTaxCalculator({ meta }: { meta: CalculatorMeta }) {
  const { state: s, set, reset } = useCalcState('income-tax', DEFAULTS)
  const r = useMemo(() => compareRegimes(s), [s])
  const [slabView, setSlabView] = useState<Regime>('new')
  const best = r[r.better]

  return (
    <CalculatorShell
      meta={meta}
      onReset={reset}
      summary={{
        inputs: [
          ['Tax year', TAX_YEAR_LABEL],
          ['Age', AGE_OPTIONS.find((a) => a.value === s.ageGroup)?.label ?? ''],
          ['Salary', formatINR(s.salary)],
          ['Interest', formatINR(s.interest)],
          ...(s.rent ? [['Rent received', formatINR(s.rent)] as [string, string]] : []),
          ...(s.otherIncome ? [['Other income', formatINR(s.otherIncome)] as [string, string]] : []),
          ...(s.stcgEquity ? [['Short-term equity gains', formatINR(s.stcgEquity)] as [string, string]] : []),
          ...(s.ltcgEquity ? [['Long-term equity gains', formatINR(s.ltcgEquity)] as [string, string]] : []),
          ['Old regime exemptions and deductions', formatINR(r.old.deductions + r.old.exemptions)],
        ],
        results: [
          ['Tax, old regime', formatINR(r.old.total)],
          ['Tax, new regime', formatINR(r.new.total)],
          ['Better regime', `${r.better === 'new' ? 'New' : 'Old'}, saves ${formatINR(r.saving)}`],
        ],
      }}
      inputs={
        <>
          <FieldGroup title={`Basics · ${TAX_YEAR_LABEL}`}>
            <SegmentedField label="Age" value={s.ageGroup} onChange={(v) => set('ageGroup', v)} options={AGE_OPTIONS} />
          </FieldGroup>
          <FieldGroup title="Income for the year">
            <AmountField
              label="Salary, including bonus"
              value={s.salary}
              onChange={(v) => set('salary', v)}
              quick={[1200000, 2500000, 5000000, 10000000]}
              hint={`Standard deduction applied: ${formatINR(LIMITS.standardDeductionNew)} new, ${formatINR(LIMITS.standardDeductionOld)} old`}
            />
            <AmountField label="Interest from savings, FDs and bonds" value={s.interest} onChange={(v) => set('interest', v)} />
            <AmountField
              label="Rent received"
              value={s.rent}
              onChange={(v) => set('rent', v)}
              hint="From a let-out property. 30% is deducted for repairs."
            />
            <AmountField label="Business or other income" value={s.otherIncome} onChange={(v) => set('otherIncome', v)} />
            <AmountField
              label="Short-term gains on equity"
              value={s.stcgEquity}
              onChange={(v) => set('stcgEquity', v)}
              hint="Shares and equity funds held up to 12 months. Taxed at 20%."
            />
            <AmountField
              label="Long-term gains on equity"
              value={s.ltcgEquity}
              onChange={(v) => set('ltcgEquity', v)}
              hint="Held over 12 months. 12.5% above ₹1.25 L. For other assets, use Capital gains tax."
            />
          </FieldGroup>
          <FieldGroup title="Deductions" description="Only the old regime allows these, except employer NPS.">
            <AmountField
              label="HRA, LTA and other exempt allowances"
              value={s.exemptAllowances}
              onChange={(v) => set('exemptAllowances', v)}
            />
            <AmountField
              label="80C: PPF, ELSS, EPF, life cover, school fees"
              value={s.d80C}
              onChange={(v) => set('d80C', v)}
              quick={[0, 150000]}
              hint="Up to ₹1.5 L"
            />
            <AmountField
              label="80D: health insurance premiums"
              value={s.d80D}
              onChange={(v) => set('d80D', v)}
              quick={[0, 25000, 50000, 75000]}
              hint="₹25,000 for self (₹50,000 if a senior) plus the same for parents"
            />
            <AmountField
              label="Home loan interest, self-occupied home"
              value={s.homeLoanInterest}
              onChange={(v) => set('homeLoanInterest', v)}
              quick={[0, 200000]}
              hint="Up to ₹2 L"
            />
            <AmountField label="80CCD(1B): own NPS contribution" value={s.d80CCD1B} onChange={(v) => set('d80CCD1B', v)} quick={[0, 50000]} hint="Up to ₹50,000" />
            <AmountField
              label="80TTA / 80TTB: savings interest"
              value={s.d80TTA}
              onChange={(v) => set('d80TTA', v)}
              hint="Up to ₹10,000, or ₹50,000 for seniors on all deposit interest"
            />
            <AmountField label="Other deductions: 80E, 80G and more" value={s.otherDeductions} onChange={(v) => set('otherDeductions', v)} />
            <AmountField
              label="Employer’s NPS contribution, 80CCD(2)"
              value={s.employerNps}
              onChange={(v) => set('employerNps', v)}
              hint="Allowed in both regimes: up to 14% of salary (new) or 10% (old)"
            />
          </FieldGroup>
        </>
      }
      results={
        <>
          <ResultHero
            tone="positive"
            label={r.saving === 0 ? 'Both regimes cost the same' : `The ${r.better} regime saves`}
            value={r.saving === 0 ? formatINR(best.total) : formatINR(r.saving)}
            sub={`Tax of ${formatINR(best.total)} under the ${r.better} regime, ${formatPct(best.effectiveRatePct)} of income.`}
          />
          <div className="overflow-hidden rounded-lg border bg-card">
            <table className="w-full text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 text-left font-medium" />
                  <RegimeHead label="Old regime" best={r.better === 'old'} />
                  <RegimeHead label="New regime" best={r.better === 'new'} />
                </tr>
              </thead>
              <tbody>
                <Row label="Income" o={r.old.grossIncome} n={r.new.grossIncome} />
                <Row label="Exemptions and standard deduction" o={-(r.old.exemptions + r.old.standardDeduction)} n={-(r.new.exemptions + r.new.standardDeduction)} />
                <Row label="Deductions and home loan interest" o={-r.old.deductions} n={-r.new.deductions} />
                <Row label="Taxable at slab rates" o={r.old.taxableNormal} n={r.new.taxableNormal} strong />
                <Row label="Tax at slab rates" o={r.old.slabTax} n={r.new.slabTax} />
                {(s.stcgEquity > 0 || s.ltcgEquity > 0) && (
                  <>
                    <Row label="Equity gains, taxed separately" o={r.old.gains} n={r.new.gains} />
                    <Row label="Tax on equity gains" o={r.old.stcgTax + r.old.ltcgTax} n={r.new.stcgTax + r.new.ltcgTax} />
                  </>
                )}
                <Row label="Rebate (87A)" o={-r.old.rebate} n={-r.new.rebate} />
                {(r.old.surcharge > 0 || r.new.surcharge > 0) && (
                  <Row
                    label="Surcharge"
                    o={r.old.surcharge}
                    n={r.new.surcharge}
                    note={`${r.old.surchargeRatePct}% / ${r.new.surchargeRatePct}%`}
                  />
                )}
                <Row label="Health and education cess (4%)" o={r.old.cess} n={r.new.cess} />
                <Row label="Total tax" o={r.old.total} n={r.new.total} strong highlight={r.better} />
                <tr className="border-t border-dashed">
                  <td className="px-4 py-2 text-muted-foreground">Effective tax rate</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatPct(r.old.effectiveRatePct)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatPct(r.new.effectiveRatePct)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          {r.better === 'new' && r.oldBreakEvenExtra !== null && r.oldBreakEvenExtra > 0 && (
            <Callout tone="tip">
              The old regime would match the new one only with about <b>{lakh(r.oldBreakEvenExtra)}</b> more in deductions.
            </Callout>
          )}
          {r.better === 'new' && r.oldBreakEvenExtra === null && (
            <Callout tone="tip">No amount of extra deductions makes the old regime cheaper here.</Callout>
          )}
          {r.better === 'old' && (
            <Callout tone="tip">
              The client’s deductions make the old regime cheaper. Salaried clients must tell their employer, and file before the due
              date, to stay in the old regime.
            </Callout>
          )}
          <SlabTable view={slabView} onView={setSlabView} result={slabView === 'old' ? r.old : r.new} />
          <p className="text-xs text-muted-foreground">
            Resident individual, {TAX_YEAR_LABEL}. Budget 2026 kept the FY 2025-26 slabs. Doesn’t cover non-residents, losses carried
            forward or other special-rate income. Check the final numbers with a tax adviser.
          </p>
        </>
      }
    />
  )
}

function RegimeHead({ label, best }: { label: string; best: boolean }) {
  return (
    <th className={cn('px-4 py-2 text-right font-medium', best && 'text-brand-800')}>
      {label}
      {best && <span className="ml-1.5 rounded-full bg-brand-100 px-1.5 py-0.5 text-xs text-brand-800">Better</span>}
    </th>
  )
}

function Row({
  label,
  o,
  n,
  strong,
  highlight,
  note,
}: {
  label: ReactNode
  o: number
  n: number
  strong?: boolean
  highlight?: Regime
  note?: string
}) {
  const cell = (v: number, regime: Regime) => (
    <td
      className={cn(
        'px-4 py-2 text-right tabular-nums',
        strong && 'font-semibold',
        highlight === regime && 'bg-brand-50 text-brand-900',
      )}
    >
      {formatINR(v)}
    </td>
  )
  return (
    <tr className="border-t border-dashed">
      <td className={cn('px-4 py-2', strong ? 'font-medium' : 'text-muted-foreground')}>
        {label}
        {note && <span className="ml-1 text-xs">({note})</span>}
      </td>
      {cell(o, 'old')}
      {cell(n, 'new')}
    </tr>
  )
}

function SlabTable({ view, onView, result }: { view: Regime; onView: (r: Regime) => void; result: RegimeResult }) {
  return (
    <div className="rounded-lg border bg-card">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-2.5">
        <p className="text-sm font-medium">Tax by slab</p>
        <div className="w-44">
          <SegmentedField
            value={view}
            onChange={onView}
            options={[
              { value: 'new', label: 'New' },
              { value: 'old', label: 'Old' },
            ]}
          />
        </div>
      </div>
      <table className="w-full text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2 text-left font-medium">Income slab</th>
            <th className="px-4 py-2 text-right font-medium">Rate</th>
            <th className="px-4 py-2 text-right font-medium">Taxed</th>
            <th className="px-4 py-2 text-right font-medium">Tax</th>
          </tr>
        </thead>
        <tbody>
          {result.slabRows.map((row) => (
            <tr key={row.from} className="border-t border-dashed">
              <td className="px-4 py-1.5">
                {row.to === Infinity ? `Above ${lakh(row.from)}` : `${lakh(row.from)} – ${lakh(row.to)}`}
              </td>
              <td className="px-4 py-1.5 text-right tabular-nums">{row.ratePct}%</td>
              <td className="px-4 py-1.5 text-right tabular-nums">{formatCompactINR(row.taxable)}</td>
              <td className="px-4 py-1.5 text-right tabular-nums">{formatINR(row.tax)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
