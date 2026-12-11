import { useState } from 'react'
import { formatDistanceToNowStrict, parseISO } from 'date-fns'
import { Bell, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { remindedAt, remindToAct } from '@/api/rebalanceStatus'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Reminds the client in their app to act on something sent to them */
export function RemindButton({ clientId, refId, first, what, className }: { clientId: string; refId: string; first: string; what: string; className?: string }) {
  const [busy, setBusy] = useState(false)
  const [at, setAt] = useState(() => remindedAt(clientId, refId))
  if (at) return <span className={cn('text-xs text-muted-foreground', className)}>Reminded {formatDistanceToNowStrict(parseISO(at), { addSuffix: true })}</span>
  return (
    <Button
      size="sm"
      variant="outline"
      className={className}
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          await remindToAct(clientId, refId)
          setAt(new Date().toISOString())
          toast.success(`Reminder sent to ${first}’s app to ${what}.`)
        } catch {
          toast.error('Couldn’t send that. Try again.')
        } finally {
          setBusy(false)
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Bell />}
      Remind
    </Button>
  )
}
