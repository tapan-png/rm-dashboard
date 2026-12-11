import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Client } from '@/types/client'

/** Same reasons the lead sheet offers */
const LOST_REASONS = ['Not interested', 'Too small for now', 'Chose another advisor', 'Couldn’t reach them', 'Not eligible', 'Staying with their bank’s wealth desk']

/** Asks why a lead was lost before moving it to Lost (from a drag or the card's Move menu). */
export function LostReasonDialog({ lead, onCancel, onConfirm }: { lead: Client | null; onCancel: () => void; onConfirm: (reason: string) => Promise<void> }) {
  return (
    <Dialog open={!!lead} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="sm:max-w-md">{lead && <Body key={lead.id} lead={lead} onCancel={onCancel} onConfirm={onConfirm} />}</DialogContent>
    </Dialog>
  )
}

function Body({ lead, onCancel, onConfirm }: { lead: Client; onCancel: () => void; onConfirm: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState(LOST_REASONS[0])
  const [busy, setBusy] = useState(false)
  return (
    <>
      <DialogHeader>
        <DialogTitle>Mark {lead.name} as lost?</DialogTitle>
        <DialogDescription>They leave your open leads. You can move them back any time from Lost.</DialogDescription>
      </DialogHeader>
      <div className="space-y-1.5">
        <Label htmlFor="lost-reason">Why</Label>
        <Select value={reason} onValueChange={setReason}>
          <SelectTrigger id="lost-reason" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LOST_REASONS.map((r) => (
              <SelectItem key={r} value={r}>
                {r}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <DialogFooter>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await onConfirm(reason)
            } finally {
              setBusy(false)
            }
          }}
        >
          {busy && <Loader2 className="animate-spin" />}
          Mark as lost
        </Button>
      </DialogFooter>
    </>
  )
}
