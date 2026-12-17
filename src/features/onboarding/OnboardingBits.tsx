import { Check, Circle, TriangleAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { APPLICATION_STEPS, CHANNEL_LABEL, STATE_LABEL, stateOf, type Application, type ApplicationState, type LinkChannel } from '@/types/onboarding'

const STATE_TONE: Record<ApplicationState, string> = {
  done: 'bg-success-muted text-positive-900',
  stuck: 'bg-destructive/10 text-destructive',
  client: 'bg-caution-100 text-caution-1000',
  rm: 'bg-brand-100 text-brand-900',
  partner: 'bg-brand-50 text-brand-900',
  withdrawn: 'bg-muted text-muted-foreground',
}

export function StateBadge({ application: a, className }: { application: Application; className?: string }) {
  const state = stateOf(a)
  return (
    <Badge variant="secondary" className={cn('text-xs whitespace-nowrap', STATE_TONE[state], className)}>
      {a.type === 'pms' && state === 'done' ? 'Invested' : STATE_LABEL[state]}
    </Badge>
  )
}

/** "Step 3 of 6: Selfie and signature", with a bar */
export function StepBar({ application: a }: { application: Application }) {
  const steps = APPLICATION_STEPS[a.type]
  const at = Math.min(a.step, steps.length)
  return (
    <span className="block min-w-36">
      <span className="block truncate">{steps[a.step]?.label ?? 'Finished'}</span>
      <span className="mt-1 flex items-center gap-2">
        <span className="flex flex-1 gap-0.5" aria-hidden>
          {steps.map((s, i) => (
            <span key={s.label} className={cn('h-1.5 flex-1 rounded-sm', i < at ? 'bg-positive-700' : i === at ? (a.blocker ? 'bg-negative-700' : 'bg-caution-600') : 'bg-muted')} />
          ))}
        </span>
        <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
          {at} of {steps.length} done
        </span>
      </span>
    </span>
  )
}

/** Every step with who it waits on */
export function StepList({ application: a }: { application: Application }) {
  const steps = APPLICATION_STEPS[a.type]
  return (
    <ol>
      {steps.map((s, i) => {
        const done = i < a.step
        const current = i === a.step && !a.withdrawnAt
        const stuck = current && !!a.blocker
        return (
          <li key={s.label} className="relative flex gap-3 pb-4 last:pb-0">
            {i < steps.length - 1 && <span aria-hidden className="absolute top-5 bottom-0 left-[9px] w-px bg-border" />}
            <span
              className={cn(
                'relative flex size-5 shrink-0 items-center justify-center rounded-full',
                done && 'bg-positive-700 text-primary-foreground',
                current && !stuck && 'bg-brand-100 text-brand-800 ring-2 ring-brand-300',
                stuck && 'bg-destructive text-primary-foreground',
                !done && !current && 'border bg-background text-muted-foreground',
              )}
            >
              {done ? <Check className="size-3" /> : stuck ? <TriangleAlert className="size-3" /> : <Circle className="size-2 fill-current" />}
            </span>
            <div className="min-w-0 text-sm">
              <p className={cn(!done && !current && 'text-muted-foreground', current && 'font-medium')}>{s.label}</p>
              {stuck ? <p className="text-xs text-destructive">{a.blocker}</p> : !done && <p className="text-xs text-muted-foreground">{s.owner === 'client' ? 'The client does this' : s.owner === 'rm' ? 'You do this' : `${s.partner === 'their bank' ? 'Their bank does' : `${s.partner!.charAt(0).toUpperCase()}${s.partner!.slice(1)} does`} this`}</p>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

export function ChannelPicker({ value, onChange }: { value: LinkChannel; onChange: (c: LinkChannel) => void }) {
  return (
    <ToggleGroup type="single" variant="outline" spacing={0} value={value} onValueChange={(v) => v && onChange(v as LinkChannel)} className="w-full" aria-label="Send the link by">
      {(Object.keys(CHANNEL_LABEL) as LinkChannel[]).map((c) => (
        <ToggleGroupItem key={c} value={c} className="flex-1 data-[state=on]:border-primary data-[state=on]:bg-brand-50 data-[state=on]:text-brand-800">
          {CHANNEL_LABEL[c]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
