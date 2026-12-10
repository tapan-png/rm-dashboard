import { useState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { approveMany, type IcRequest } from '@/api/ic'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/hooks/useAuth'
import { formatCompactINR } from '@/lib/format'

/** Approves every low-risk proposal in one go, after a confirm */
export function BulkApproveDialog({ items, open, onClose, onDone }: { items: IcRequest[]; open: boolean; onClose: () => void; onDone: () => void }) {
  const { profile } = useAuth()
  const [note, setNote] = useState('Approved: small change within the model’s spirit and the RM’s limit.')
  const [busy, setBusy] = useState(false)

  const run = async () => {
    setBusy(true)
    try {
      const n = await approveMany(items, note, profile.name)
      toast.success(`${n} ${n === 1 ? 'proposal' : 'proposals'} approved and sent to the clients’ apps.`)
      onDone()
      onClose()
    } catch {
      toast.error('Some approvals didn’t go through. Check the queue and try again.')
      onDone()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            Approve {items.length} low-risk {items.length === 1 ? 'proposal' : 'proposals'}
          </DialogTitle>
          <DialogDescription>No riskier model, no funds from outside the model, no actions added by hand, weights within 10 points and the ticket under ₹1 Cr. Each goes to the client’s app once approved.</DialogDescription>
        </DialogHeader>
        <ul className="divide-y rounded-lg border text-sm">
          {items.map((r) => (
            <li key={r.key} className="flex items-start justify-between gap-3 px-3 py-2">
              <span className="min-w-0">
                <span className="block font-medium">{r.title}</span>
                <span className="block text-xs text-muted-foreground">
                  {r.ref} · {r.reasons.join('; ')}
                </span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums">{formatCompactINR(r.ticket ?? 0)}</span>
            </li>
          ))}
        </ul>
        <div className="space-y-1.5">
          <Label htmlFor="ic-bulk-note" className="text-xs">
            Note on each
          </Label>
          <Textarea id="ic-bulk-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} className="text-sm" />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={run} disabled={busy || items.length === 0}>
            {busy ? <Loader2 className="animate-spin" /> : <Check />}
            Approve {items.length}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
