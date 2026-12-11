import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Check, FlaskConical, Loader2, RefreshCw, X } from 'lucide-react'
import { toast } from 'sonner'
import { answerRebalance, rebalancesOf, type ClientRebalance } from '@/api/rebalanceStatus'
import { Button } from '@/components/ui/button'
import { RemindButton } from '../RemindButton'

const daysText = (n: number) => (n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`)

/**
 * Rebalance updates from Billions Products › MF Portfolio that reached the
 * client's app: the ones still waiting for them first, then what they answered.
 */
export function RebalanceBanner({ clientId, first, now, onChange }: { clientId: string; first: string; now: Date; onChange: () => void }) {
  const all = rebalancesOf(clientId, now)
  if (!all.length) return null
  const pending = all.filter((r) => r.state === 'pending')
  const done = all.filter((r) => r.state !== 'pending')
  return (
    <div className="space-y-2">
      {pending.map((r) => (
        <PendingRow key={r.eventId} r={r} first={first} onChange={onChange} />
      ))}
      {done.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {done.map((r) => (
            <span key={r.eventId} className="inline-flex items-center gap-1">
              {r.state === 'accepted' ? <Check className="size-3.5 text-positive-700" /> : <X className="size-3.5 text-negative-700" />}
              <span className="font-mono">{r.ref}</span> {r.state === 'accepted' ? 'approved' : 'declined'}
              {r.decidedAt && ` ${format(parseISO(r.decidedAt), 'd MMM')}`}
            </span>
          ))}
        </p>
      )}
    </div>
  )
}

function PendingRow({ r, first, onChange }: { r: ClientRebalance; first: string; onChange: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-caution-200 bg-caution-100 px-3 py-2.5 text-sm">
      <RefreshCw className="size-4 shrink-0 text-caution-1000" />
      <span className="min-w-0 flex-1">
        Rebalance <span className="font-mono text-xs">{r.ref}</span> sent {daysText(r.daysPending)}, not approved yet
        <span className="block text-xs text-muted-foreground">{r.title}</span>
      </span>
      <RemindButton clientId={r.clientId} refId={r.ref} first={first} what="approve the rebalance" />
      <Button
        size="sm"
        variant="secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          await answerRebalance(r.clientId, r.eventId, 'accepted')
          toast.success(`${first} approved ${r.ref}. The new mix is going through.`)
          setBusy(false)
          onChange()
        }}
      >
        {busy ? <Loader2 className="animate-spin" /> : <FlaskConical />}
        Client approves (demo)
      </Button>
    </div>
  )
}
