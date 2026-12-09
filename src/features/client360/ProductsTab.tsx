import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Loader2, Undo2, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import { icDecision, modelById, proposalsOf, withdrawProposal } from '@/api/customers'
import { Button } from '@/components/ui/button'
import { formatCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { defaultModelFor, productName } from '@/mocks/engagement'
import { PROPOSAL_STATUS_LABEL, type Proposal } from '@/types/engagement'
import type { ClientCtx } from './Client360'
import { TailorDialog } from './TailorDialog'
import { ProductShelf } from './ProductShelf'
import { Empty, Section } from './bits'

export function ProductsTab(ctx: ClientCtx) {
  const { client } = ctx
  const [tailoring, setTailoring] = useState(false)
  const [, setVersion] = useState(0)
  const proposals = proposalsOf(client.id)
  const model = defaultModelFor(client)
  const open = proposals.find((p) => p.status === 'sent' || p.status === 'viewed')
  const accepted = proposals.find((p) => p.status === 'accepted')

  return (
    <div className="space-y-4">
      <Section
        title="Model portfolio"
        description="Billions Allocate: a ready mix of mutual funds and SIFs for the client’s risk profile. Tailor it before sending, for any client."
        action={
          <Button size="sm" onClick={() => setTailoring(true)} disabled={client.kyc === 'pending'}>
            <Wand2 />
            Tailor and send
          </Button>
        }
      >
        <div className="grid gap-4 md:grid-cols-[1fr_1.3fr]">
          <div className="rounded-lg bg-brand-50 p-4">
            <p className="text-xs text-brand-800">Matches their {client.riskProfile} profile</p>
            <p className="mt-0.5 text-lg font-semibold">{model.name}</p>
            <p className="text-xs text-muted-foreground">
              {model.riskLabel} · {model.horizon} · aims for about {model.expectedReturn}% a year
            </p>
            <ul className="mt-3 space-y-1 text-sm">
              {model.funds.map((f) => (
                <li key={f.productId} className="flex justify-between gap-3">
                  <span className="truncate">{productName(f.productId)}</span>
                  <span className="tabular-nums text-muted-foreground">{f.weight}%</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-2">
            <h3 className="text-sm font-medium">Proposals</h3>
            {proposals.length === 0 ? (
              <Empty>None sent yet. {accepted ? '' : 'The client sees a tailored plan as “Ready to review” in the app.'}</Empty>
            ) : (
              <ul className="space-y-2">
                {proposals.map((p) => (
                  <ProposalRow key={p.id} p={p} onChange={() => setVersion((v) => v + 1)} />
                ))}
              </ul>
            )}
            {open && <p className="text-xs text-muted-foreground">One proposal is waiting for the client. Sending another withdraws it from their app.</p>}
          </div>
        </div>
      </Section>

      <ProductShelf ctx={ctx} />

      {tailoring && <TailorDialog ctx={ctx} onClose={() => setTailoring(false)} />}
    </div>
  )
}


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

function ProposalRow({ p, onChange }: { p: Proposal; onChange: () => void }) {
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
        {p.status === 'accepted' && ' · switches and the new SIP were placed'}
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
