import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { FlaskConical, Loader2, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { icDecision, modelById, withdrawProposal } from '@/api/customers'
import { acceptProposal } from '@/api/modelPortfolio'
import { Button } from '@/components/ui/button'
import { formatCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { PROPOSAL_STATUS_LABEL, type Proposal } from '@/types/engagement'

const STATUS_STYLE: Record<Proposal['status'], string> = {
  draft: 'bg-muted text-muted-foreground',
  'ic-review': 'bg-caution-100 text-caution-1000',
  'ic-returned': 'bg-negative-100 text-negative-800',
  sent: 'bg-brand-100 text-brand-800',
  viewed: 'bg-caution-100 text-caution-1000',
  accepted: 'bg-positive-100 text-positive-900',
  declined: 'bg-negative-100 text-negative-800',
  expired: 'bg-muted text-muted-foreground',
  withdrawn: 'bg-muted text-muted-foreground',
}

export function ProposalRow({ p, onChange }: { p: Proposal; onChange: () => void }) {
  const [busy, setBusy] = useState(false)
  const changed = p.lines.filter((l) => l.weight !== l.modelWeight).length
  return (
    <li className="rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{modelById(p.modelId)?.name}</span>
        <span className="font-mono text-xs text-muted-foreground">{p.ref}</span>
        <span className={cn('ml-auto rounded px-1.5 py-px text-xs', STATUS_STYLE[p.status])}>{PROPOSAL_STATUS_LABEL[p.status]}</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {formatCompactINR(p.lumpsum)} now · {formatCompactINR(p.sip)} a month · {changed ? `${changed} changes from the model` : 'Model as is'}
      </p>
      <p className="text-xs text-muted-foreground">
        Sent {p.sentAt ? format(parseISO(p.sentAt), 'd MMM') : '–'}
        {p.viewedAt && ` · opened ${format(parseISO(p.viewedAt), 'd MMM')}`}
        {(p.status === 'sent' || p.status === 'viewed') && p.expiresAt && ` · expires ${format(parseISO(p.expiresAt), 'd MMM')}`}
        {p.status === 'accepted' && ' · became their model portfolio'}
      </p>
      {p.differences.length > 0 && <p className="mt-1 text-xs">{p.differences.join(' · ')}</p>}
      {p.icReasons?.length ? <p className="mt-1 text-xs text-caution-1000">Investment Committee: {p.icReasons.join('; ')}.</p> : null}
      {p.icNote && <p className="text-xs text-muted-foreground">IC note: {p.icNote}</p>}
      {p.status === 'ic-review' && (
        <div className="mt-1 flex gap-1">
          <Button
            size="sm"
            variant="secondary"
            className="h-7"
            onClick={async () => {
              await icDecision(p.id, true, 'Approved as proposed.')
              toast.success('Approved. It’s now in the client’s app.')
              onChange()
            }}
          >
            IC approves (demo)
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7"
            onClick={async () => {
              await icDecision(p.id, false, 'Keep each fund within 10 points of the model.')
              toast.success('Sent back to you with a note.')
              onChange()
            }}
          >
            IC sends it back (demo)
          </Button>
        </div>
      )}
      {(p.status === 'sent' || p.status === 'viewed') && (
        <Button
          size="sm"
          variant="secondary"
          className="mt-1 mr-1 h-7"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            await acceptProposal(p)
            toast.success('Accepted. Their model portfolio is set up with this plan.')
            setBusy(false)
            onChange()
          }}
        >
          <FlaskConical />
          Client accepts (demo)
        </Button>
      )}
      {(p.status === 'sent' || p.status === 'viewed' || p.status === 'ic-review') && (
        <Button
          size="sm"
          variant="ghost"
          className="mt-1 h-7 px-2 text-destructive"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            await withdrawProposal(p.id)
            toast.success('Proposal withdrawn from the client’s app.')
            setBusy(false)
            onChange()
          }}
        >
          {busy ? <Loader2 className="animate-spin" /> : <Undo2 />}
          Withdraw
        </Button>
      )}
    </li>
  )
}
