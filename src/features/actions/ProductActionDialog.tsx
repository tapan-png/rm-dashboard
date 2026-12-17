import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2, Send, Smartphone, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { createOrder } from '@/api/orders'
import { createSuggestion } from '@/api/suggestions'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { ClientPicker } from '@/features/clients/ClientPicker'
import { PmsInvestFlow } from '@/features/pms/PmsInvestFlow'
import { useAuth } from '@/hooks/useAuth'
import { formatCompactINR, formatMobile, formatNumber, initials } from '@/lib/format'
import { RISK_PROFILE_LABEL, type Client } from '@/types/client'
import { PRODUCT_TYPE_LABEL, type Product } from '@/types/product'
import { suitabilityWarnings, type ProductAction } from './suitability'

export function ProductActionDialog({
  product,
  action,
  trigger,
  client,
  open: openProp,
  onOpenChange,
}: {
  product: Product
  action: ProductAction
  trigger?: ReactNode
  /** Start with this client chosen, e.g. from their 360 view */
  client?: Client
  /** Controlled, when opened from a menu rather than a trigger */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [openState, setOpenState] = useState(false)
  const open = openProp ?? openState
  const setOpen = onOpenChange ?? setOpenState
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      {/* A PMS opens its own account, so investing is a longer flow */}
      {open && product.type === 'pms' && action === 'invest' && <PmsInvestFlow product={product} client={client} onDone={() => setOpen(false)} />}
      {open && !(product.type === 'pms' && action === 'invest') && <ActionBody product={product} action={action} initialClient={client} onDone={() => setOpen(false)} />}
    </Dialog>
  )
}

function ActionBody({ product, action, initialClient, onDone }: { product: Product; action: ProductAction; initialClient?: Client; onDone: () => void }) {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [client, setClient] = useState<Client | null>(initialClient ?? null)
  const sipAllowed = product.type === 'mf'
  const alt = product.type === 'private' || product.type === 'cat3'
  const [mode, setMode] = useState<'lumpsum' | 'sip'>('lumpsum')
  const [amount, setAmount] = useState(0)
  const [note, setNote] = useState(initialClient ? `Hi ${initialClient.name.split(' ')[0]}, as discussed, ${product.name} fits what we spoke about. Take a look in the app.` : '')
  const [saving, setSaving] = useState(false)

  const pickClient = (c: Client) => {
    setClient(c)
    setNote(`Hi ${c.name.split(' ')[0]}, as discussed, ${product.name} fits what we spoke about. Take a look in the app.`)
  }

  const warnings = client ? suitabilityWarnings(client, product, mode === 'lumpsum' ? amount : 0, action) : []
  const minForMode = mode === 'sip' ? (product.minSip ?? 0) : product.minInvestment

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!client) return
    setSaving(true)
    if (action === 'invest') {
      try {
        // AIFs can't be bought in the app, so those go as an interest check
        const type = alt ? 'interest' : mode === 'sip' ? 'sip' : 'lumpsum'
        const order = await createOrder({ clientId: client.id, productId: product.id, type, amount, sipDay: type === 'sip' ? 5 : undefined, note: note.trim() || undefined })
        toast.success(`${order.ref} sent to ${client.name.split(' ')[0]}’s app for approval.`, {
          action: { label: 'Order book', onClick: () => navigate('/orders/book') },
        })
        onDone()
      } catch {
        toast.error('Couldn’t send the order. Try again.')
      } finally {
        setSaving(false)
      }
      return
    }
    try {
      await createSuggestion({ clientId: client.id, productId: product.id, mode, amount, note }, profile.name)
      toast.success(`Suggested ${product.name} on ${client.name.split(' ')[0]}’s Billions app.`)
      onDone()
    } catch {
      toast.error('Couldn’t send the suggestion. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{action === 'suggest' ? 'Suggest on the client’s app' : 'Invest for a client'}</DialogTitle>
        <DialogDescription>
          {product.name} · {PRODUCT_TYPE_LABEL[product.type].short}
        </DialogDescription>
      </DialogHeader>

      {!client ? (
        <ClientPicker onPick={pickClient} />
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="flex items-center gap-3 rounded-lg border bg-muted/50 p-3">
            <Avatar className="size-9">
              <AvatarFallback className="text-xs">{initials(client.name)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{client.name}</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {formatMobile(client.mobile)} · {RISK_PROFILE_LABEL[client.riskProfile]} risk profile
              </p>
            </div>
            <Button type="button" variant="link" size="sm" onClick={() => setClient(null)}>
              Change
            </Button>
          </div>

          {sipAllowed && (
            <ToggleGroup
              type="single"
              variant="outline"
              spacing={0}
              value={mode}
              onValueChange={(v) => v && setMode(v as 'lumpsum' | 'sip')}
              className="w-full"
            >
              <ToggleGroupItem value="lumpsum" className="flex-1 data-[state=on]:border-primary data-[state=on]:bg-brand-50 data-[state=on]:text-brand-800">
                One-time
              </ToggleGroupItem>
              <ToggleGroupItem value="sip" className="flex-1 data-[state=on]:border-primary data-[state=on]:bg-brand-50 data-[state=on]:text-brand-800">
                Monthly SIP
              </ToggleGroupItem>
            </ToggleGroup>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="act-amount">
              {mode === 'sip' ? 'SIP amount' : 'Amount'} {action === 'suggest' && <span className="text-muted-foreground">(optional)</span>}
            </Label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
              <Input
                id="act-amount"
                inputMode="numeric"
                className="pl-6 tabular-nums"
                placeholder={action === 'suggest' ? 'Let the client choose' : '0'}
                value={amount ? formatNumber(amount) : ''}
                onChange={(e) => setAmount(Number(e.target.value.replace(/\D/g, '')) || 0)}
              />
            </div>
            <p className="text-xs text-muted-foreground">Minimum {formatCompactINR(minForMode)}</p>
          </div>

          {(action === 'suggest' || alt) && (
            <div className="space-y-1.5">
              <Label htmlFor="act-note">Message to the client</Label>
              <Textarea id="act-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Smartphone className="size-3.5" />
                {action === 'suggest'
                  ? 'Shows in their Billions app as a suggestion from you, with the product’s disclosures.'
                  : 'AIFs can’t be bought in the app. The client gets this note and replies if they’re interested.'}
              </p>
            </div>
          )}

          {action === 'invest' && !alt && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Smartphone className="size-3.5 shrink-0" />
              Goes to their Billions app; they approve it with an OTP. Nothing is placed until they do. Track it in the order book.
            </p>
          )}

          {warnings.length > 0 && (
            <ul className="space-y-1.5 rounded-lg border border-caution-200 bg-warning-muted p-3 text-sm text-caution-1000">
              {warnings.map((w) => (
                <li key={w} className="flex gap-2">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
                  {w}
                </li>
              ))}
            </ul>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onDone}>
              Cancel
            </Button>
            {action === 'suggest' ? (
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : <Smartphone />}
                Send to app
              </Button>
            ) : (
              <Button type="submit" disabled={amount < minForMode || saving || client.stage === 'lead' || client.kyc === 'pending'}>
                {saving ? <Loader2 className="animate-spin" /> : <Send />}
                {alt ? 'Send interest check' : 'Send for approval'}
              </Button>
            )}
          </DialogFooter>
        </form>
      )}
    </DialogContent>
  )
}
