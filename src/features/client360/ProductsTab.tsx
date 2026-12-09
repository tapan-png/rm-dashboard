import { useState } from 'react'
import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { Check, ExternalLink, Loader2, Sparkles, Undo2, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import { modelById, proposalsOf, withdrawProposal } from '@/api/customers'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { eligibility, FAMILY, FAMILY_LINK, FAMILY_ORDER, nudgesFor, type ProductFamily } from '@/features/customers/insights'
import { defaultModelFor, productName, TAILOR_THRESHOLD } from '@/mocks/engagement'
import { PRODUCTS } from '@/mocks/products'
import { PROPOSAL_STATUS_LABEL, type Proposal } from '@/types/engagement'
import type { ProductType } from '@/types/product'
import type { ClientCtx } from './Client360'
import { InvestButton } from './InvestButton'
import { TailorDialog } from './TailorDialog'
import { Empty, Section } from './bits'

const SHELF_TYPE: Partial<Record<ProductFamily, ProductType>> = { mf: 'mf', sif: 'sif', pms: 'pms', private: 'private', cat3: 'cat3' }

export function ProductsTab(ctx: ClientCtx) {
  const { client, summary, portfolio } = ctx
  const [tailoring, setTailoring] = useState(false)
  const [, setVersion] = useState(0)
  const proposals = proposalsOf(client.id)
  const nudges = nudgesFor(summary, portfolio.holdings)
  const worth = new Map(nudges.map((n) => [n.family, n.why]))
  const model = defaultModelFor(client)
  const open = proposals.find((p) => p.status === 'sent' || p.status === 'viewed')
  const accepted = proposals.find((p) => p.status === 'accepted')
  const canTailor = client.aum >= TAILOR_THRESHOLD || summary.netWorth >= TAILOR_THRESHOLD

  return (
    <div className="space-y-4">
      <Section
        title="Model portfolio"
        description="Billions Allocate: a ready mix of mutual funds and SIFs for the client’s risk profile. Above ₹1 Cr you can tailor it before sending."
        action={
          <Button size="sm" onClick={() => setTailoring(true)} disabled={client.kyc === 'pending'}>
            <Wand2 />
            {canTailor ? 'Tailor and send' : 'Send model plan'}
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

      <Section title="Billions products" description="What they hold with Billions, what they could buy, and what doesn’t suit them yet.">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {FAMILY_ORDER.filter((f) => f !== 'model').map((f) => {
            const held = summary.families.get(f)
            const el = eligibility(client, f, summary.netWorth)
            const type = SHELF_TYPE[f]
            const pick = type ? PRODUCTS.filter((p) => p.type === type && p.houseView !== 'negative')[0] : undefined
            const heldHere = portfolio.holdings.filter((h) => h.source === 'billions' && familyOfClass(h.assetClass) === f)
            return (
              <div key={f} className={cn('flex flex-col gap-2 rounded-lg border p-3', held !== undefined && 'border-brand-200 bg-brand-50/50', worth.has(f) && 'border-positive-700/40')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{FAMILY[f].label}</p>
                    <p className="text-xs text-muted-foreground">{FAMILY[f].how}</p>
                  </div>
                  {held !== undefined ? (
                    <Badge variant="secondary" className="bg-brand-100 font-normal text-brand-800">
                      <Check />
                      Holds
                    </Badge>
                  ) : worth.has(f) ? (
                    <Badge variant="secondary" className="bg-positive-100 font-normal text-positive-900">
                      <Sparkles />
                      Worth suggesting
                    </Badge>
                  ) : !el.ok ? (
                    <Badge variant="outline" className="font-normal text-muted-foreground">
                      Not eligible
                    </Badge>
                  ) : null}
                </div>
                {held !== undefined ? (
                  <div className="text-sm">
                    <p className="font-semibold tabular-nums">{formatCompactINR(held)}</p>
                    <p className="truncate text-xs text-muted-foreground">{heldHere.map((h) => h.name).join(', ')}</p>
                  </div>
                ) : worth.has(f) ? (
                  <p className="text-xs">{worth.get(f)}</p>
                ) : !el.ok ? (
                  <p className="text-xs text-muted-foreground">{el.why}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">Doesn’t hold any yet.</p>
                )}
                <div className="mt-auto flex flex-wrap gap-2 pt-1">
                  {el.ok && pick && <InvestButton client={client} label={held !== undefined ? 'Add more' : 'Invest or suggest'} variant="outline" />}
                  {FAMILY_LINK[f] && (
                    <Button asChild size="sm" variant="ghost">
                      <Link to={FAMILY_LINK[f]!}>
                        Research
                        <ExternalLink />
                      </Link>
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </Section>

      {tailoring && <TailorDialog ctx={ctx} onClose={() => setTailoring(false)} />}
    </div>
  )
}

function familyOfClass(cls: string): ProductFamily | undefined {
  return (['mf', 'sif', 'baskets', 'global', 'pms', 'cat3', 'private', 'startups', 'preipo', 'gold', 'bonds', 'fd'] as const).find((f) => f === cls)
}

const STATUS_STYLE: Record<Proposal['status'], string> = {
  draft: 'bg-muted text-muted-foreground',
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
      {(p.status === 'sent' || p.status === 'viewed') && (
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
