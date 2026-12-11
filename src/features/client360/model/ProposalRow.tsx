import { useState } from 'react'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { Download, FlaskConical, Loader2, Lock, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { blendText, icDecision, modelById, withdrawProposal } from '@/api/customers'
import { customerById } from '@/api/customerStore'
import { acceptProposal } from '@/api/modelPortfolio'
import { useAuth } from '@/hooks/useAuth'
import { useNow } from '@/hooks/useNow'
import { downloadBlob } from '@/lib/pdf'
import { proposalPdf } from './proposalPdf'
import { RemindButton } from '../RemindButton'
import { Button } from '@/components/ui/button'
import { formatCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ACTION_LABEL, PROPOSAL_STATUS_LABEL, type Proposal } from '@/types/engagement'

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
  const { profile } = useAuth()
  const changed = p.lines.filter((l) => l.weight !== l.modelWeight).length
  // Only proposals the client can see (straight away or after the IC) can be downloaded
  const canDownload = !!p.actions && !!p.before && !!p.after && ['sent', 'viewed', 'accepted', 'declined', 'expired'].includes(p.status)
  const download = () => {
    const name = customerById(p.clientId)?.name ?? 'Client'
    downloadBlob(
      proposalPdf({ ref: p.ref, clientName: name, rm: { name: profile.name, designation: profile.designation, arn: profile.arn, euin: profile.euin }, modelName: p.blend?.length ? `Goal plan: ${blendText(p.clientId, p.blend)}` : (modelById(p.modelId)?.name ?? ''), lumpsum: p.lumpsum, sip: p.sip, note: p.note, before: p.before!, after: p.after!, actions: p.actions! }),
      `${p.ref} ${name}.pdf`,
    )
  }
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
      {(p.status === 'sent' || p.status === 'viewed') && p.sentAt && (
        <WaitingLine p={p} />
      )}
      {p.differences.length > 0 && <p className="mt-1 text-xs">{p.differences.join(' · ')}</p>}
      {p.icReasons?.length ? <p className="mt-1 text-xs text-caution-1000">Investment Committee: {p.icReasons.join('; ')}.</p> : null}
      {p.icNote && <p className="text-xs text-muted-foreground">IC note: {p.icNote}</p>}
      {p.actions && <p className="mt-1 text-xs text-muted-foreground">{p.actions.length} actions: {[...new Set(p.actions.map((a) => ACTION_LABEL[a.kind]))].join(', ')}</p>}
      {(p.status === 'ic-review' || p.status === 'ic-returned') && (
        <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
          <Lock className="size-3" />
          Can’t be downloaded or sent to the app until the Investment Committee approves.
        </p>
      )}
      {canDownload && (
        <Button size="sm" variant="ghost" className="mt-1 mr-1 h-7" onClick={download}>
          <Download />
          Download PDF
        </Button>
      )}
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

/** Sent and not acted on: how long it has waited, whether they opened it, and a reminder */
function WaitingLine({ p }: { p: Proposal }) {
  const now = useNow()
  const days = Math.max(0, differenceInCalendarDays(now, parseISO(p.sentAt!)))
  const first = (customerById(p.clientId)?.name ?? 'the client').split(' ')[0]
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2 rounded-md bg-caution-100 px-2 py-1.5 text-xs text-caution-1000">
      <span className="min-w-0 flex-1">
        Not acted on: sent {days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`}, {p.viewedAt ? 'opened but not accepted' : 'not opened yet'}
      </span>
      <RemindButton clientId={p.clientId} refId={p.ref} first={first} what="review the proposal" className="h-7" />
    </div>
  )
}
