import { useState, type ReactNode } from 'react'
import { Loader2, Pencil, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { preferencesOf, savePreferences } from '@/api/customers'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import { Section } from './bits'
import { AMC_NAMES, ETHICAL_LABEL, hasPreferences, preferenceChips, SECTORS, type Ethical, type InvestmentPreferences } from './preferences'

/** Investment preferences on the Profile tab: what to keep out of their portfolio */
export function PreferencesSection({ client }: { client: Client }) {
  const [open, setOpen] = useState(false)
  const prefs = preferencesOf(client.id)
  const chips = preferenceChips(prefs)
  return (
    <Section
      title="Investment preferences"
      description="What to keep out of their portfolio. Products, model portfolios and plans are checked against these."
      action={
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          {hasPreferences(prefs) ? <Pencil /> : <Plus />}
          {hasPreferences(prefs) ? 'Edit' : 'Add'}
        </Button>
      }
    >
      {chips.length === 0 ? (
        <p className="text-sm text-muted-foreground">None set. Ask about market caps, sectors and any companies they can’t hold (for example their employer).</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <Badge key={c} variant="secondary" className="font-normal">
              {c}
            </Badge>
          ))}
        </div>
      )}
      {prefs.restrictedCompanies.length > 0 && (
        <ul className="mt-3 space-y-0.5 text-xs text-muted-foreground">
          {prefs.restrictedCompanies.map((r) => (
            <li key={r.name}>
              {r.name}: {r.reason}
            </li>
          ))}
        </ul>
      )}
      {prefs.notes && <p className="mt-2 text-sm">{prefs.notes}</p>}
      {open && <PreferencesDialog client={client} initial={prefs} onClose={() => setOpen(false)} />}
    </Section>
  )
}

function Chip({ on, onClick, children, disabled }: { on: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick} className={cn('h-8 rounded-full border px-3 text-xs disabled:opacity-40', on ? 'border-brand-700 bg-brand-700 text-primary-foreground' : 'hover:bg-muted')}>
      {children}
    </button>
  )
}

function PreferencesDialog({ client, initial, onClose }: { client: Client; initial: InvestmentPreferences; onClose: () => void }) {
  const [p, setP] = useState<InvestmentPreferences>(initial)
  const [company, setCompany] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (patch: Partial<InvestmentPreferences>) => setP((x) => ({ ...x, ...patch }))
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

  const addCompany = () => {
    if (!company.trim()) return
    set({ restrictedCompanies: [...p.restrictedCompanies.filter((c) => c.name !== company.trim()), { name: company.trim(), reason: reason.trim() || 'Can’t hold it' }] })
    setCompany('')
    setReason('')
  }

  const save = async () => {
    setSaving(true)
    try {
      await savePreferences(client.id, p)
      toast.success('Preferences saved. Products and plans now check against them.')
      onClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Couldn’t save. Try again.')
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl" onFocusOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Investment preferences</DialogTitle>
          <DialogDescription>For {client.name}. Funds that go against these are flagged, kept out of recommendations, and can be skipped when tailoring their portfolio.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <fieldset className="min-w-0 space-y-2">
            <legend className="text-sm font-medium">Market caps</legend>
            <div className="flex flex-wrap items-center gap-2">
              <Chip on={p.avoidSmallCaps} onClick={() => set({ avoidSmallCaps: !p.avoidSmallCaps })}>
                No small caps
              </Chip>
              <Chip on={p.avoidMidCaps} onClick={() => set({ avoidMidCaps: !p.avoidMidCaps })}>
                No mid caps
              </Chip>
              <span className="ml-2 text-xs text-muted-foreground">Small caps in any fund up to</span>
              <Input
                type="number"
                min={0}
                max={100}
                value={p.maxSmallCapPct ?? ''}
                onChange={(e) => set({ maxSmallCapPct: e.target.value === '' ? undefined : Math.min(100, Math.max(0, Number(e.target.value))) })}
                className="h-8 w-20 text-right tabular-nums"
                aria-label="Most in small caps per fund, %"
                placeholder="No limit"
              />
              <span className="text-xs text-muted-foreground">%</span>
            </div>
          </fieldset>

          <fieldset className="min-w-0 space-y-2">
            <legend className="text-sm font-medium">Sectors to avoid</legend>
            <div className="flex flex-wrap gap-1.5">
              {SECTORS.map((s) => (
                <Chip key={s} on={p.sectorsToAvoid.includes(s)} onClick={() => set({ sectorsToAvoid: toggle(p.sectorsToAvoid, s) })}>
                  {s}
                </Chip>
              ))}
            </div>
          </fieldset>

          <fieldset className="min-w-0 space-y-2">
            <legend className="text-sm font-medium">Companies they can’t hold</legend>
            <p className="text-xs text-muted-foreground">For executives and board members under trading restrictions, or anything they don’t want to own. Funds holding these are flagged.</p>
            {p.restrictedCompanies.length > 0 && (
              <ul className="space-y-1">
                {p.restrictedCompanies.map((c) => (
                  <li key={c.name} className="flex items-center gap-2 rounded-md border px-2 py-1 text-sm">
                    <span className="min-w-0 flex-1">
                      <b className="font-medium">{c.name}</b> <span className="text-xs text-muted-foreground">{c.reason}</span>
                    </span>
                    <Button size="icon-sm" variant="ghost" onClick={() => set({ restrictedCompanies: p.restrictedCompanies.filter((x) => x.name !== c.name) })} aria-label={`Remove ${c.name}`}>
                      <X />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company, e.g. HDFC Bank" aria-label="Company" />
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why, e.g. employer’s trading window" aria-label="Reason" />
              <Button variant="outline" onClick={addCompany} disabled={!company.trim()}>
                <Plus />
                Add
              </Button>
            </div>
          </fieldset>

          <fieldset className="min-w-0 space-y-2">
            <legend className="text-sm font-medium">Fund houses to leave out (up to 3)</legend>
            <div className="flex flex-wrap gap-1.5">
              {AMC_NAMES.map((a) => (
                <Chip key={a} on={p.excludedAmcs.includes(a)} disabled={!p.excludedAmcs.includes(a) && p.excludedAmcs.length >= 3} onClick={() => set({ excludedAmcs: toggle(p.excludedAmcs, a) })}>
                  {a}
                </Chip>
              ))}
            </div>
          </fieldset>

          <fieldset className="min-w-0 space-y-2">
            <legend className="text-sm font-medium">Ethical screens</legend>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(ETHICAL_LABEL) as Ethical[]).map((e) => (
                <Chip key={e} on={p.ethical.includes(e)} onClick={() => set({ ethical: toggle(p.ethical, e) })}>
                  No {ETHICAL_LABEL[e].toLowerCase()}
                </Chip>
              ))}
            </div>
          </fieldset>

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={p.taxFreeSwitchesOnly} onCheckedChange={(v) => set({ taxFreeSwitchesOnly: v })} />
              Only switches that don’t trigger capital gains tax
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={p.familyOfficeApproves} onCheckedChange={(v) => set({ familyOfficeApproves: v })} />
              Their family office approves every trade
            </label>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pref-notes">Anything else</Label>
            <Textarea id="pref-notes" rows={2} value={p.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="e.g. Wants to keep ₹50 L liquid at all times" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="animate-spin" />}
            Save preferences
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
