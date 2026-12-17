import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ExternalLink, Loader2, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { decideRequest, waitingDays, type IcRequest } from '@/api/ic'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/hooks/useAuth'
import { formatDate } from '@/lib/format'
import type { MasterModel, UniverseFund } from '@/types/allocate'
import { KindPill, PriorityPill } from './bits'
import { waitingLabel } from './icFormat'
import { EventDetail, ModelDetailView, ProposalDetail, TiltDetail } from './RequestDetails'
import { IcRebalanceDetail } from '@/features/usStrategies/IcRebalanceDetail'

interface Props {
  request: IcRequest | null
  models: MasterModel[]
  universe: UniverseFund[]
  onClose: () => void
  onDecided: () => void
}

/** One request in full, with the IC's decision at the bottom */
export function RequestSheet({ request, ...rest }: Props) {
  return (
    <Sheet open={!!request} onOpenChange={(o) => !o && rest.onClose()}>
      <SheetContent className="w-full gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl" onFocusOutside={(e) => e.preventDefault()}>
        {request && <Body key={request.key} r={request} {...rest} />}
      </SheetContent>
    </Sheet>
  )
}

const LINK_LABEL: Record<IcRequest['kind'], string> = {
  proposal: 'Open Client 360',
  model: 'Open in MF Portfolio',
  tilt: 'Open in MF Portfolio',
  event: 'Open in Rebalancing',
  'us-rebalance': 'Open in US Strategies',
}

function Body({ r, models, universe, onClose, onDecided }: Omit<Props, 'request'> & { r: IcRequest }) {
  const { profile } = useAuth()
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<'approve' | 'return' | null>(null)
  const days = waitingDays(r.submittedAt)
  const sendBackTo = r.kind === 'proposal' ? r.raisedBy : r.kind === 'event' && r.event.source === 'system' ? 'the portfolio manager' : r.raisedBy

  const decide = async (approve: boolean) => {
    if (!approve && note.trim().length < 10) {
      setError(`Tell ${sendBackTo} what to change, in at least 10 characters.`)
      return
    }
    setError('')
    setBusy(approve ? 'approve' : 'return')
    try {
      await decideRequest(r, approve, note, profile.name)
      toast.success(approve ? approvedText(r) : `${r.ref} sent back to ${sendBackTo} with your note.`)
      onDecided()
      onClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'That didn’t go through. Try again.')
      setBusy(null)
    }
  }

  return (
    <>
      <SheetHeader className="border-b pr-12">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <KindPill kind={r.kind} />
          <span className="tabular-nums">{r.ref}</span>
          <PriorityPill p={r.priority} />
          <span>
            {days === 0 ? 'Came in today' : `Waiting ${waitingLabel(days)}`} · since {formatDate(r.submittedAt)}
          </span>
        </div>
        <SheetTitle className="text-base">{r.title}</SheetTitle>
        <SheetDescription>
          {r.subtitle} · from {r.raisedBy}
        </SheetDescription>
      </SheetHeader>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5">
        {r.kind === 'proposal' && <ProposalDetail r={r} />}
        {r.kind === 'model' && <ModelDetailView r={r} universe={universe} />}
        {r.kind === 'tilt' && <TiltDetail r={r} />}
        {r.kind === 'event' && <EventDetail r={r} models={models} universe={universe} />}
        {r.kind === 'us-rebalance' && <IcRebalanceDetail event={r.usEvent} basket={r.basket} />}
        <Link to={r.link} className="mt-6 inline-flex items-center gap-1 text-sm text-brand-800 hover:underline">
          {LINK_LABEL[r.kind]}
          <ExternalLink className="size-3.5" />
        </Link>
      </div>

      <div className="space-y-2 border-t bg-background px-4 py-3">
        <Label htmlFor="ic-note" className="text-xs">
          Note to {sendBackTo} <span className="font-normal text-muted-foreground">(needed to send back)</span>
        </Label>
        <Textarea
          id="ic-note"
          rows={2}
          value={note}
          onChange={(e) => {
            setNote(e.target.value)
            if (error && e.target.value.trim().length >= 10) setError('')
          }}
          placeholder={r.kind === 'proposal' ? 'e.g. Approved. Stage the lump sum over three months.' : 'e.g. Approved for 6 months; revisit at the March review.'}
          aria-invalid={!!error}
          className="text-sm"
        />
        {error && <p className="text-xs text-destructive">{error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">Deciding as {profile.name}. Approving makes it live straight away.</p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => decide(false)} disabled={!!busy}>
              {busy === 'return' ? <Loader2 className="animate-spin" /> : <Undo2 />}
              Send back
            </Button>
            <Button onClick={() => decide(true)} disabled={!!busy}>
              {busy === 'approve' ? <Loader2 className="animate-spin" /> : <Check />}
              Approve
            </Button>
          </div>
        </div>
      </div>
    </>
  )
}

function approvedText(r: IcRequest) {
  switch (r.kind) {
    case 'proposal':
      return `${r.ref} approved. ${r.title.split(' ')[0]} sees it as “Ready to review” in the app.`
    case 'model':
      return `${r.title} approved and published; RMs can offer it now.`
    case 'tilt':
      return `Tactical tilt on ${r.model.name} approved and active.`
    case 'event':
      return `${r.ref} approved and published; proposals are going out.`
    case 'us-rebalance':
      return `${r.ref} approved; trades are running in every invested client’s account.`
  }
}
