import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { investInBasket, type UsBasketRow, type UsStrategiesData } from '@/api/usStrategies'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatCompactINR, formatINR, formatPct } from '@/lib/format'
import { LRS_LIMIT_USD } from '@/types/usStrategies'
import { formatUSD } from './bits'

interface Props {
  row: UsBasketRow | null
  data: UsStrategiesData
  onClose: () => void
  onDone: () => void
}

/** Invest in a basket for one client: a lump sum in dollars, checked against their LRS */
export function InvestDialog({ row, ...rest }: Props) {
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && rest.onClose()}>
      <DialogContent className="sm:max-w-lg">{row && <Body key={row.basket.id} row={row} {...rest} />}</DialogContent>
    </Dialog>
  )
}

function Body({ row, data, onClose, onDone }: Omit<Props, 'row'> & { row: UsBasketRow }) {
  const navigate = useNavigate()
  const b = row.basket
  const [clientId, setClientId] = useState('')
  const [amount, setAmount] = useState(String(b.minUsd))
  const [busy, setBusy] = useState(false)
  const clients = [...data.lrs].sort((x, y) => x.client.name.localeCompare(y.client.name))
  const lrs = data.lrs.find((r) => r.client.id === clientId)
  const usd = Number(amount.replace(/[^0-9.]/g, '')) || 0
  const holds = row.holdings.some((h) => h.investment.clientId === clientId)

  const problem = !clientId
    ? 'Pick a client.'
    : usd < b.minUsd
      ? `The minimum is ${formatUSD(b.minUsd)}.`
      : lrs && usd > lrs.remainingUsd
        ? `That’s more than the ${formatUSD(lrs.remainingUsd)} of LRS ${lrs.client.name.split(' ')[0]} has left until 31 Mar.`
        : null

  const submit = async () => {
    if (problem) return
    setBusy(true)
    try {
      const order = await investInBasket({ clientId, basketId: b.id, usd })
      toast.success(`${order.ref}: ${formatUSD(usd)} in ${b.name} sent to ${lrs?.client.name.split(' ')[0] ?? 'the client'}’s app for approval.`, {
        action: { label: 'Order book', onClick: () => navigate('/orders/book') },
      })
      onDone()
      onClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'That didn’t go through. Try again.')
      setBusy(false)
    }
  }

  const after = lrs ? lrs.usedUsd + usd : 0
  return (
    <>
      <DialogHeader>
        <DialogTitle>Invest in {b.name}</DialogTitle>
        <DialogDescription>A lump sum in US dollars. It goes to the client’s app; they approve it and pay in rupees, sent under LRS.</DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="us-client">Client</Label>
          <Select value={clientId} onValueChange={setClientId}>
            <SelectTrigger id="us-client" className="w-full">
              <SelectValue placeholder="Pick a client" />
            </SelectTrigger>
            <SelectContent>
              {clients.map((r) => (
                <SelectItem key={r.client.id} value={r.client.id} disabled={r.remainingUsd < b.minUsd}>
                  {r.client.name} · {formatUSD(r.remainingUsd)} LRS left
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">Resident individuals only: HUFs, trusts and companies can’t remit under LRS.</p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="us-amount">Amount, US$</Label>
          <Input id="us-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="tabular-nums" aria-invalid={!!clientId && !!problem} />
          <p className="text-xs text-muted-foreground tabular-nums">
            About {formatINR(usd * data.usdInr)} at ₹{data.usdInr} a dollar · minimum {formatUSD(b.minUsd)} ({formatCompactINR(b.minUsd * data.usdInr)})
          </p>
        </div>

        {lrs && (
          <div className="space-y-1.5 border-t pt-3">
            <p className="flex justify-between text-xs">
              <span className="text-muted-foreground">LRS this financial year</span>
              <span className="tabular-nums">
                {formatUSD(after)} of {formatUSD(LRS_LIMIT_USD)} after this
              </span>
            </p>
            <span className="flex h-2 overflow-hidden rounded-full bg-muted">
              <span style={{ width: `${Math.min(100, lrs.pct)}%`, background: 'var(--chart-1)' }} />
              <span style={{ width: `${Math.max(0, Math.min(100 - lrs.pct, (usd / LRS_LIMIT_USD) * 100))}%`, background: after > LRS_LIMIT_USD ? 'var(--destructive)' : 'var(--chart-2)' }} />
            </span>
            <p className="text-xs text-muted-foreground tabular-nums">
              Used {formatUSD(lrs.usedUsd)} ({formatPct(lrs.pct, 0)}): {formatUSD(lrs.basketsUsd)} in baskets
              {lrs.pendingUsd > 0 ? `, ${formatUSD(lrs.pendingUsd)} in open orders` : ''}, {formatUSD(lrs.otherUsd)} declared elsewhere. {formatUSD(lrs.remainingUsd)} left.
            </p>
            {holds && <p className="text-xs text-muted-foreground">Already holds this basket; this adds to it.</p>}
          </div>
        )}
        {clientId && problem && <p className="text-xs text-destructive">{problem}</p>}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={busy || !!problem}>
          {busy && <Loader2 className="animate-spin" />}
          Send to client’s app
        </Button>
      </DialogFooter>
    </>
  )
}
