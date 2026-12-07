import { useId, useState, type ReactNode } from 'react'
import { RotateCcw } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { formatCompactINR, formatNumber } from '@/lib/format'

/** A titled block of inputs inside the left column. */
export function FieldGroup({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="space-y-4 border-b border-dashed pb-5 last:border-b-0 last:pb-0">
      <div>
        <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  )
}

function FieldLabel({ htmlFor, label, extra }: { htmlFor: string; label: string; extra?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Label htmlFor={htmlFor} className="text-sm font-normal text-foreground">
        {label}
      </Label>
      {extra}
    </div>
  )
}

function Hint({ children }: { children?: ReactNode }) {
  if (!children) return null
  return <p className="text-xs text-muted-foreground">{children}</p>
}

/** Rupee amount with Indian grouping, a compact reading (₹25 L) and quick picks. */
export function AmountField({
  label,
  value,
  onChange,
  quick,
  hint,
  max = 1e11,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  quick?: number[]
  hint?: ReactNode
  max?: number
}) {
  const id = useId()
  return (
    <div className="space-y-1.5">
      <FieldLabel
        htmlFor={id}
        label={label}
        extra={<span className="text-xs text-muted-foreground tabular-nums">{formatCompactINR(value)}</span>}
      />
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">
          ₹
        </span>
        <Input
          id={id}
          inputMode="numeric"
          className="pl-6 tabular-nums"
          value={value ? formatNumber(value) : ''}
          placeholder="0"
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '')
            onChange(Math.min(max, digits ? Number(digits) : 0))
          }}
        />
      </div>
      {quick && quick.length > 0 && <QuickPicks values={quick} current={value} onPick={onChange} />}
      <Hint>{hint}</Hint>
    </div>
  )
}

export function QuickPicks({
  values,
  current,
  onPick,
  format = formatCompactINR,
}: {
  values: number[]
  current: number
  onPick: (v: number) => void
  format?: (v: number) => string
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {values.map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => onPick(v)}
          className={cn(
            'h-7 rounded-full border px-2.5 text-xs transition-colors',
            v === current
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-card text-foreground hover:border-brand-300 hover:bg-brand-50',
          )}
        >
          {format(v)}
        </button>
      ))}
    </div>
  )
}

/**
 * Years, ages and percentages: a number box with a unit and a slider.
 * Pass `defaultValue` for assumptions so a changed value is flagged with a reset.
 */
export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  hint,
  defaultValue,
  slider = true,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  step?: number
  unit?: string
  hint?: ReactNode
  defaultValue?: number
  slider?: boolean
}) {
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const changed = defaultValue !== undefined && value !== defaultValue
  const clamp = (v: number) => Math.min(max, Math.max(min, v))
  return (
    <div className="space-y-2">
      <FieldLabel
        htmlFor={id}
        label={label}
        extra={
          changed ? (
            <button
              type="button"
              onClick={() => onChange(defaultValue)}
              className="inline-flex items-center gap-1 rounded-full bg-caution-100 px-2 py-0.5 text-xs text-caution-1000 hover:bg-caution-200"
              title="Reset to the Billions default"
            >
              <RotateCcw className="size-3" />
              Default {defaultValue}
              {unit === '%' ? '%' : ''}
            </button>
          ) : undefined
        }
      />
      <div className="flex items-center gap-3">
        {slider && (
          <Slider
            aria-label={label}
            className="flex-1"
            min={min}
            max={max}
            step={step}
            value={[value]}
            onValueChange={(v) => onChange(v[0] ?? value)}
          />
        )}
        <div className={cn('relative', slider ? 'w-24' : 'w-full')}>
          <Input
            id={id}
            inputMode="decimal"
            className={cn('tabular-nums', unit && 'pr-9')}
            value={draft ?? String(value)}
            onChange={(e) => {
              const raw = e.target.value.replace(/[^\d.]/g, '')
              setDraft(raw)
              const n = Number(raw)
              if (raw !== '' && !Number.isNaN(n) && n >= min && n <= max) onChange(n)
            }}
            onBlur={() => {
              const n = Number(draft)
              if (draft !== null) onChange(clamp(Number.isNaN(n) || draft === '' ? value : n))
              setDraft(null)
            }}
          />
          {unit && (
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground">
              {unit}
            </span>
          )}
        </div>
      </div>
      <Hint>{hint}</Hint>
    </div>
  )
}

export function SwitchField({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description?: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="space-y-0.5">
        <Label htmlFor={id} className="text-sm font-normal">
          {label}
        </Label>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  )
}

/** A row of mutually exclusive options. */
export function SegmentedField<T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label?: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  hint?: ReactNode
}) {
  return (
    <div className="space-y-1.5">
      {label && <p className="text-sm">{label}</p>}
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={0}
        value={value}
        onValueChange={(v) => v && onChange(v as T)}
        className="w-full"
      >
        {options.map((o) => (
          <ToggleGroupItem
            key={o.value}
            value={o.value}
            className="flex-1 text-xs data-[state=on]:border-primary data-[state=on]:bg-brand-50 data-[state=on]:text-brand-800"
          >
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Hint>{hint}</Hint>
    </div>
  )
}

/** Small integer picker shown as chips (adults, children, parents). */
export function CountField({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string
  value: number
  options: { value: number; label: string }[]
  onChange: (v: number) => void
  hint?: ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm">{label}</p>
      <QuickPicks
        values={options.map((o) => o.value)}
        current={value}
        onPick={onChange}
        format={(v) => options.find((o) => o.value === v)?.label ?? String(v)}
      />
      <Hint>{hint}</Hint>
    </div>
  )
}
