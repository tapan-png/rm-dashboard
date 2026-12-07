import { useState, type FormEvent } from 'react'
import { Loader2, Send } from 'lucide-react'
import { toast } from 'sonner'
import { createPlutoLead, type InsuranceKind } from '@/api/referrals'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/hooks/useAuth'
import { formatCompactINR } from '@/lib/format'

const KIND_LABEL: Record<InsuranceKind, string> = { term: 'term life', health: 'health' }

/** "Refer to Pluto": creates an insurance lead with the cover the calculator suggested. */
export function PlutoReferralDialog({
  kind,
  suggestedCover,
  context,
}: {
  kind: InsuranceKind
  suggestedCover: number
  /** One line about the family, added to the notes */
  context: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Send />
          Refer to Pluto
        </Button>
      </DialogTrigger>
      {/* Mounted only while open so each referral starts from the latest numbers */}
      {open && (
        <ReferralForm kind={kind} suggestedCover={suggestedCover} context={context} onDone={() => setOpen(false)} />
      )}
    </Dialog>
  )
}

function ReferralForm({
  kind,
  suggestedCover,
  context,
  onDone,
}: {
  kind: InsuranceKind
  suggestedCover: number
  context: string
  onDone: () => void
}) {
  const { profile } = useAuth()
  const [form, setForm] = useState({
    clientName: '',
    mobile: '',
    email: '',
    city: '',
    notes: `Suggested ${KIND_LABEL[kind]} cover: ${formatCompactINR(suggestedCover)}. ${context}`,
    consent: false,
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const update = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const lead = await createPlutoLead({ ...form, kind, suggestedCover }, profile.name)
      toast.success(`Lead sent to Pluto (${lead.reference}). Their team will contact ${form.clientName.split(' ')[0]}.`)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t send the lead.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <DialogContent className="sm:max-w-md">
      <form onSubmit={submit} noValidate className="space-y-4">
        <DialogHeader>
          <DialogTitle>Refer to Pluto for {KIND_LABEL[kind]} insurance</DialogTitle>
          <DialogDescription>
            Billions doesn’t sell insurance. Pluto, our insurance partner, will contact the client to advise on and arrange cover.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pl-name">Client name</Label>
            <Input id="pl-name" value={form.clientName} onChange={(e) => update('clientName', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pl-mobile">Mobile</Label>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">+91</span>
              <Input
                id="pl-mobile"
                inputMode="numeric"
                maxLength={10}
                className="tabular-nums"
                value={form.mobile}
                onChange={(e) => update('mobile', e.target.value.replace(/\D/g, ''))}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pl-city">City</Label>
            <Input id="pl-city" value={form.city} onChange={(e) => update('city', e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pl-email">Email (optional)</Label>
            <Input id="pl-email" type="email" value={form.email} onChange={(e) => update('email', e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pl-notes">Notes for Pluto</Label>
            <Textarea id="pl-notes" rows={3} value={form.notes} onChange={(e) => update('notes', e.target.value)} />
          </div>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-primary"
            checked={form.consent}
            onChange={(e) => update('consent', e.target.checked)}
          />
          <span>The client has agreed to share these details with Pluto and to be contacted by them.</span>
        </label>
        {error && <p className="text-xs text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Send />}
            Send lead
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
