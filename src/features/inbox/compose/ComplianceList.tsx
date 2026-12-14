import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { MUST_FIX, type ComplianceIssue } from './compliance'

export function ComplianceList({
  issues,
  acks,
  onAck,
  onFix,
  highlight,
}: {
  issues: ComplianceIssue[]
  acks: Set<string>
  onAck: (id: string, on: boolean) => void
  onFix: (fix: NonNullable<ComplianceIssue['fix']>) => void
  /** The RM tried to send with issues open */
  highlight?: boolean
}) {
  if (!issues.length)
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <CheckCircle2 className="size-3.5 text-success" /> Compliance checks passed
      </p>
    )
  return (
    <ul className={cn('space-y-1.5 rounded-lg', highlight && 'ring-2 ring-destructive/30')} aria-live="polite" aria-label="Compliance checks">
      {issues.map((i) => {
        const open = i.level === 'block' && (MUST_FIX.has(i.id) || !acks.has(i.id))
        return (
          <li key={i.id} className={cn('flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs', open ? 'border-destructive/30 bg-negative-100/40' : 'bg-muted/40')}>
            {i.level === 'block' ? <ShieldAlert className={cn('mt-0.5 size-3.5 shrink-0', open ? 'text-destructive' : 'text-muted-foreground')} /> : <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" />}
            <div className="min-w-0 flex-1">
              <p className="font-medium text-foreground">{i.title}</p>
              <p className="text-muted-foreground">{i.detail}</p>
              {i.level === 'block' && !MUST_FIX.has(i.id) && (
                <label className="mt-1 inline-flex items-center gap-1.5 text-muted-foreground">
                  <input type="checkbox" className="size-3.5 accent-primary" checked={acks.has(i.id)} onChange={(e) => onAck(i.id, e.target.checked)} />
                  I’ve checked this and it’s fine to send
                </label>
              )}
            </div>
            {i.fix && (
              <Button size="xs" variant="outline" onClick={() => onFix(i.fix!)}>
                {i.fix === 'add-disclaimer' ? 'Add disclaimer' : 'Mask numbers'}
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

