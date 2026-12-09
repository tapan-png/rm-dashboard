import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronsUpDown, Loader2, MessageSquareText, TriangleAlert, X } from 'lucide-react'
import { toast } from 'sonner'
import { allCustomers, createLead, findDuplicate } from '@/api/customers'
import { ME } from '@/api/customerStore'
import { rmName } from '@/mocks/team'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { formatCompactINR, formatMobile } from '@/lib/format'
import { cn } from '@/lib/utils'
import { LEAD_SOURCE_LABEL, STAGE_LABEL, type LeadSource } from '@/types/client'

const WORTH_PRESETS = [5e6, 1e7, 5e7, 1e8, 2.5e8]
const MOBILE_RE = /^[6-9]\d{9}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Add a lead: they get an SMS to verify their mobile, and join the app assigned to this RM. */
export function AddLeadDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" onFocusOutside={(e) => e.preventDefault()}>{open && <Body onDone={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  )
}

function Body({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('')
  const [mobile, setMobile] = useState('')
  const [email, setEmail] = useState('')
  const [city, setCity] = useState('')
  const [worth, setWorth] = useState(0)
  const [referrer, setReferrer] = useState<string | undefined>()
  const [source, setSource] = useState<LeadSource>('network')
  const [notes, setNotes] = useState('')
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [pickOpen, setPickOpen] = useState(false)

  const customers = useMemo(() => allCustomers().filter((c) => c.stage !== 'lead'), [])
  const referrerClient = customers.find((c) => c.id === referrer)
  const dup = findDuplicate(mobile, email)

  const errors = {
    name: !name.trim() ? 'Enter their name.' : '',
    mobile: !MOBILE_RE.test(mobile) ? 'Enter a 10-digit Indian mobile number.' : '',
    email: email && !EMAIL_RE.test(email.trim()) ? 'Check the email address.' : '',
    worth: worth <= 0 ? 'Enter a rough net worth.' : '',
  }
  const valid = !Object.values(errors).some(Boolean) && !dup

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!valid) return
    setSaving(true)
    try {
      const lead = await createLead({ name, mobile, email, city, approxNetWorth: worth, referredBy: referrer, source: referrer ? 'referral' : source, notes })
      toast.success(`${lead.name} added. We’ve texted them a link to verify their mobile.`)
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Couldn’t add the lead. Try again.')
    } finally {
      setSaving(false)
    }
  }

  const err = (k: keyof typeof errors) => touched && errors[k] && <p className="text-xs text-destructive">{errors[k]}</p>

  return (
    <>
      <DialogHeader>
        <DialogTitle>Add a lead</DialogTitle>
        <DialogDescription>Leads you add stay assigned to you once they join the app.</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="lead-name">Name</Label>
          <Input id="lead-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" aria-invalid={touched && !!errors.name} />
          {err('name')}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="lead-mobile">Mobile</Label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">+91</span>
              <Input
                id="lead-mobile"
                inputMode="numeric"
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                className="pl-11 tabular-nums"
                aria-invalid={touched && !!errors.mobile}
              />
            </div>
            {err('mobile')}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lead-email">
              Email <span className="text-muted-foreground">(optional)</span>
            </Label>
            <Input id="lead-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={touched && !!errors.email} />
            {err('email')}
          </div>
        </div>

        {dup && (
          <div className="flex items-start gap-2 rounded-lg bg-caution-100 p-3 text-sm text-caution-1000">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <span>
              {dup.name} is already on Billions ({STAGE_LABEL[dup.stage].toLowerCase()}, {formatMobile(dup.mobile)})
              {dup.rmId === ME ? (
                <>
                  .{' '}
                  <Link to={dup.stage === 'lead' ? `/customers/leads?lead=${dup.id}` : `/customers/clients/${dup.id}`} className="font-medium underline" onClick={onDone}>
                    Open them
                  </Link>
                </>
              ) : (
                `, ${dup.rmId ? `looked after by ${rmName(dup.rmId)}` : 'with no RM yet'}. Ask an admin to assign them to you.`
              )}
            </span>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="lead-city">
              City <span className="text-muted-foreground">(optional)</span>
            </Label>
            <Input id="lead-city" value={city} onChange={(e) => setCity(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lead-worth">Approx. net worth</Label>
            <Input id="lead-worth" type="number" inputMode="numeric" min={0} step={100000} value={worth || ''} onChange={(e) => setWorth(Math.max(0, Number(e.target.value)))} className="tabular-nums" aria-invalid={touched && !!errors.worth} />
            <p className="text-xs text-muted-foreground">{worth > 0 ? formatCompactINR(worth) : 'A rough figure is fine'}</p>
            {err('worth')}
          </div>
        </div>
        <div className="-mt-2 flex flex-wrap gap-1.5">
          {WORTH_PRESETS.map((v) => (
            <button key={v} type="button" onClick={() => setWorth(v)} className={cn('h-7 rounded-full border px-3 text-xs tabular-nums', worth === v ? 'border-brand-700 bg-brand-50 text-brand-800' : 'hover:bg-muted')}>
              {formatCompactINR(v)}
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <Label>
            Referred by <span className="text-muted-foreground">(optional)</span>
          </Label>
          <div className="flex gap-2">
            <Popover open={pickOpen} onOpenChange={setPickOpen}>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" className="flex-1 justify-between font-normal" aria-label="Choose who referred them">
                  {referrerClient ? referrerClient.name : <span className="text-muted-foreground">Pick an existing customer</span>}
                  <ChevronsUpDown className="opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
                <Command>
                  <CommandInput placeholder="Search customers" />
                  <CommandList className="max-h-60">
                    <CommandEmpty>No customer found.</CommandEmpty>
                    {customers.map((c) => (
                      <CommandItem
                        key={c.id}
                        value={`${c.name} ${c.mobile} ${c.city}`}
                        onSelect={() => {
                          setReferrer(c.id)
                          setPickOpen(false)
                        }}
                      >
                        <Check className={cn('size-4', referrer === c.id ? 'opacity-100' : 'opacity-0')} />
                        <span className="min-w-0 flex-1 truncate">{c.name}</span>
                        <span className="text-xs text-muted-foreground">{c.city}</span>
                      </CommandItem>
                    ))}
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {referrer && (
              <Button type="button" variant="ghost" size="icon" onClick={() => setReferrer(undefined)} aria-label="Clear referrer">
                <X />
              </Button>
            )}
          </div>
        </div>

        {!referrer && (
          <div className="space-y-1.5">
            <Label>Where you met them</Label>
            <Select value={source} onValueChange={(v) => setSource(v as LeadSource)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(['network', 'event', 'inbound'] as LeadSource[]).map((s) => (
                  <SelectItem key={s} value={s}>
                    {LEAD_SOURCE_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="lead-notes">
            Notes <span className="text-muted-foreground">(optional)</span>
          </Label>
          <Textarea id="lead-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What they’re interested in" />
        </div>

        <p className="flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
          <MessageSquareText className="mt-px size-4 shrink-0" />
          We’ll text them a link to the Billions app. Once they verify their mobile they become an app customer, assigned to you.
        </p>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving || !!dup}>
            {saving && <Loader2 className="animate-spin" />}
            Add lead
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}
