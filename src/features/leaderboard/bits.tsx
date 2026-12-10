import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Button } from '@/components/ui/button'
import { formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import { formatKra, paceText, paceTone, perWeekText, TONE_CHIP, unitSuffix } from './kraFormat'
import { KRA, type KraResult, type Period, type PeriodInfo } from './types'

export function PaceChip({ r, className }: { r: KraResult; className?: string }) {
  return <span className={cn('inline-flex h-5 items-center rounded px-1.5 text-xs font-medium whitespace-nowrap', TONE_CHIP[paceTone(r)], className)}>{paceText(r)}</span>
}

/** Progress to target, with a tick where an even pace would be by now */
export function ProgressBar({ r, className }: { r: KraResult; className?: string }) {
  const expectedPct = r.target > 0 ? Math.min(100, (r.expected / r.target) * 100) : 0
  return (
    <span className={cn('relative block h-2 rounded-full bg-muted', className)} role="progressbar" aria-valuenow={Math.round(r.pct)} aria-valuemin={0} aria-valuemax={100} aria-label={`${formatPct(r.pct, 0)} of target`}>
      <span className="block h-full overflow-hidden rounded-full">
        <span className="block h-full rounded-full bg-brand-700" style={{ width: `${Math.min(100, Math.max(0, r.pct))}%` }} />
      </span>
      {r.pct < 100 && <span className="absolute -top-0.5 h-3 w-0.5 rounded-full bg-ink-900" style={{ left: `calc(${expectedPct}% - 1px)` }} title="Where an even pace would be today" />}
    </span>
  )
}

/* ---------- KRA card ---------- */

export function KraCard({ r, period, rankOf }: { r: KraResult; period: PeriodInfo; rankOf?: number }) {
  const meta = KRA[r.id]
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-lg border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="block text-sm font-medium">{meta.label}</span>
          <span className="block text-xs text-muted-foreground">{meta.description}</span>
        </span>
        {rankOf !== undefined && (
          <span className="shrink-0 rounded bg-muted px-1.5 text-xs tabular-nums text-muted-foreground" title="Rank among RMs by % of target">
            #{r.rank} of {rankOf}
          </span>
        )}
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold tabular-nums">{formatKra(meta.unit, r.achieved)}</span>
        <span className="text-xs text-muted-foreground">
          of {formatKra(meta.unit, r.target)}
          {unitSuffix(meta.unit)}
        </span>
      </div>
      <ProgressBar r={r} />
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="text-xs font-medium tabular-nums">{formatPct(r.pct, 0)} of target</span>
        <PaceChip r={r} />
      </div>
      <p className="text-xs text-muted-foreground">{perWeekText(r, period)}</p>
    </div>
  )
}

/* ---------- Period switch ---------- */

const TOGGLE_ON = 'px-3 text-xs data-[state=on]:border-primary data-[state=on]:bg-brand-50 data-[state=on]:text-brand-800'

export function PeriodToggle({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  return (
    <ToggleGroup type="single" variant="outline" spacing={0} value={value} onValueChange={(v) => v && onChange(v as Period)} aria-label="Period">
      <ToggleGroupItem value="quarter" className={TOGGLE_ON}>
        Q3 · Oct–Dec
      </ToggleGroupItem>
      <ToggleGroupItem value="fy" className={TOGGLE_ON}>
        FY 2026–27
      </ToggleGroupItem>
    </ToggleGroup>
  )
}

/* ---------- States ---------- */

export function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div className="rounded-lg border p-8 text-center text-sm">
      <p>Couldn’t load {what}.</p>
      <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}

