import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatCompactINR, formatINR, formatNumber, formatSignedCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ASSET_RULES, capitalGains, classify, type AssetType, type Sale } from '../engine/capitalGains'
import { TAX_YEAR_LABEL } from '../engine/incomeTax'
import { CalculatorShell } from '../components/CalculatorShell'
import { FieldGroup } from '../components/fields'
import { Breakdown, Callout, ResultHero } from '../components/results'
import { useCalcState } from '../useCalcState'
import type { CalculatorMeta } from '../registry'

const DEFAULTS = {
  slabRatePct: 30,
  surchargePct: 0,
  sales: [
    { id: 's1', type: 'equity', boughtOn: '2023-05-10', soldOn: '2026-11-20', cost: 1000000, saleValue: 1600000 },
    { id: 's2', type: 'debt-new', boughtOn: '2024-01-15', soldOn: '2026-10-01', cost: 1000000, saleValue: 1150000 },
  ] as Sale[],
}

const SLAB_RATES = [0, 5, 10, 15, 20, 25, 30]
const SURCHARGES = [
  { v: 0, l: 'None (income up to ₹50 L)' },
  { v: 10, l: '10% (₹50 L – ₹1 Cr)' },
  { v: 15, l: '15% (₹1 – 2 Cr)' },
  { v: 25, l: '25% (above ₹2 Cr)' },
  { v: 37, l: '37% (old regime, above ₹5 Cr)' },
]

let seq = 0
const newId = () => `sale-${Date.now()}-${seq++}`

export function CapitalGainsCalculator({ meta }: { meta: CalculatorMeta }) {
  const { state: s, set, reset } = useCalcState('capital-gains', DEFAULTS)
  const r = useMemo(() => capitalGains(s), [s])

  const update = (id: string, patch: Partial<Sale>) =>
    set(
      'sales',
      s.sales.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    )

  const [today] = useState(() => new Date().toISOString().slice(0, 10))

  return (
    <CalculatorShell
      meta={meta}
      wideInputs
      onReset={reset}
      summary={{
        inputs: [
          ['Tax year', TAX_YEAR_LABEL],
          ['Slab rate', `${s.slabRatePct}%`],
          ...s.sales.map(
            (x) =>
              [ASSET_RULES[x.type].label, `bought ${x.boughtOn} for ${formatCompactINR(x.cost)}, sold ${x.soldOn} for ${formatCompactINR(x.saleValue)}`] as [
                string,
                string,
              ],
          ),
        ],
        results: [
          ['Tax on these sales', formatINR(r.total)],
          ['Tax-free long-term equity gains left this year', formatCompactINR(r.ltcgExemptionLeft)],
          ...(r.carryForward.shortTerm || r.carryForward.longTerm
            ? [['Losses to carry forward', formatCompactINR(r.carryForward.shortTerm + r.carryForward.longTerm)] as [string, string]]
            : []),
        ],
      }}
      inputs={
        <>
          <FieldGroup title="About the client">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Slab rate</Label>
                <Select value={String(s.slabRatePct)} onValueChange={(v) => set('slabRatePct', Number(v))}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SLAB_RATES.map((v) => (
                      <SelectItem key={v} value={String(v)}>
                        {v}%
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">For gains taxed at slab rates</p>
              </div>
              <div className="space-y-1.5">
                <Label>Surcharge</Label>
                <Select value={String(s.surchargePct)} onValueChange={(v) => set('surchargePct', Number(v))}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SURCHARGES.map((x) => (
                      <SelectItem key={x.v} value={String(x.v)}>
                        {x.l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Capped at 15% on 20% and 12.5% gains</p>
              </div>
            </div>
          </FieldGroup>
          <FieldGroup title="Sales this year">
            {s.sales.length === 0 && (
              <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
                No sales yet. Add one to see the tax.
              </p>
            )}
            {s.sales.map((x, i) => {
              const c = classify(x, s.slabRatePct)
              return (
                <div key={x.id} className="space-y-3 rounded-lg border bg-background p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium">Sale {i + 1}</p>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="secondary"
                        className={cn(
                          c.term === 'long' && 'bg-brand-100 text-brand-800',
                          c.term === 'short' && 'bg-caution-100 text-caution-1000',
                          c.term === 'exempt' && 'bg-success-muted text-positive-900',
                        )}
                      >
                        {c.term === 'exempt' ? 'Tax free' : `${c.term === 'long' ? 'Long' : 'Short'} term · ${c.ratePct}%`}
                      </Badge>
                      <span className={cn('text-sm font-semibold tabular-nums', c.gain >= 0 ? 'text-success' : 'text-destructive')}>
                        {formatSignedCompactINR(c.gain)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove sale ${i + 1}`}
                        onClick={() => set('sales', s.sales.filter((y) => y.id !== x.id))}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                  <Select value={x.type} onValueChange={(v) => update(x.id, { type: v as AssetType })}>
                    <SelectTrigger className="w-full" aria-label="What was sold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(ASSET_RULES) as AssetType[]).map((t) => (
                        <SelectItem key={t} value={t}>
                          {ASSET_RULES[t].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">{ASSET_RULES[x.type].hint}</p>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <DateBox label="Bought on" value={x.boughtOn} max={x.soldOn || today} onChange={(v) => update(x.id, { boughtOn: v })} />
                    <DateBox label="Sold on" value={x.soldOn} min={x.boughtOn} onChange={(v) => update(x.id, { soldOn: v })} />
                    <MoneyBox label="Bought for" value={x.cost} onChange={(v) => update(x.id, { cost: v })} />
                    <MoneyBox label="Sold for" value={x.saleValue} onChange={(v) => update(x.id, { saleValue: v })} />
                  </div>
                </div>
              )
            })}
            <Button
              variant="outline"
              onClick={() =>
                set('sales', [
                  ...s.sales,
                  { id: newId(), type: 'equity', boughtOn: '2025-01-01', soldOn: today, cost: 500000, saleValue: 600000 },
                ])
              }
            >
              <Plus />
              Add a sale
            </Button>
          </FieldGroup>
        </>
      }
      results={
        <>
          <ResultHero
            label="Tax on these sales"
            value={formatINR(r.total)}
            sub={`Includes 4% cess${r.surcharge ? ` and ${formatINR(r.surcharge)} surcharge` : ''}.`}
          />
          <Breakdown
            title="Gains after setting off losses"
            rows={[
              { label: 'Short term, listed equity (20%)', value: formatINR(r.net['st-equity']) },
              { label: `Short term, at slab rate (${s.slabRatePct}%)`, value: formatINR(r.net['st-slab']) },
              { label: 'Long term, listed equity (12.5%)', value: formatINR(r.net['lt-equity']) },
              { label: 'Less yearly exemption on equity', value: '−' + formatINR(r.ltcgExemptionUsed) },
              { label: 'Long term, other assets (12.5%)', value: formatINR(r.net['lt-other']) },
              ...(r.exemptGains ? [{ label: 'Tax-free SGB gains', value: formatINR(r.exemptGains), tone: 'positive' as const }] : []),
              { label: 'Tax before cess', value: formatINR(r.tax + r.surcharge), tone: 'strong' },
            ]}
          />
          {r.ltcgExemptionLeft > 0 ? (
            <Callout tone="tip">
              The client can still book <b>{formatCompactINR(r.ltcgExemptionLeft)}</b> of long-term equity gains tax free before 31
              March, then reinvest to reset the cost.
            </Callout>
          ) : (
            <Callout tone="info">The ₹1.25 L yearly exemption on long-term equity gains is fully used.</Callout>
          )}
          {(r.carryForward.shortTerm > 0 || r.carryForward.longTerm > 0) && (
            <Callout tone="warning">
              Losses left to carry forward for up to 8 years:{' '}
              {r.carryForward.shortTerm > 0 && <>short term {formatCompactINR(r.carryForward.shortTerm)}</>}
              {r.carryForward.shortTerm > 0 && r.carryForward.longTerm > 0 && ', '}
              {r.carryForward.longTerm > 0 && <>long term {formatCompactINR(r.carryForward.longTerm)}</>}. The return must be filed on
              time to carry them forward.
            </Callout>
          )}
          <p className="text-xs text-muted-foreground">
            Resident individual, sales from 23 July 2024 onwards, {TAX_YEAR_LABEL} rules. Doesn’t apply grandfathering for equity bought
            before 1 Feb 2018, the indexation option for property bought before 23 July 2024, or exemptions under sections 54, 54EC and
            54F.
          </p>
        </>
      }
    />
  )
}

function DateBox({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string
  value: string
  min?: string
  max?: string
  onChange: (v: string) => void
}) {
  return (
    <label className="space-y-1 text-xs text-muted-foreground">
      {label}
      <Input type="date" value={value} min={min} max={max} onChange={(e) => onChange(e.target.value)} className="text-sm text-foreground" />
    </label>
  )
}

function MoneyBox({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="space-y-1 text-xs text-muted-foreground">
      {label}
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm">₹</span>
        <Input
          inputMode="numeric"
          className="pl-6 text-sm text-foreground tabular-nums"
          value={value ? formatNumber(value) : ''}
          onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '')) || 0)}
        />
      </div>
    </label>
  )
}
