import { useMemo, useState, type ReactNode } from 'react'
import { isAfter, parseISO } from 'date-fns'
import { CircleCheck, CircleX, Minus, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { resolveSlots, saveModel, setModelStatus, sleeves, today, validateModel } from '@/api/allocate'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { ALLOC_CATEGORIES, CATEGORY_SLEEVE, SLEEVE_LABEL, type AllocCategory, type MasterModel, type UniverseFund } from '@/types/allocate'
import { FundStatusBadge, SleeveBar } from './bits'
import type { BuilderOpen } from './ModelsTab'
import { pc, RISK_LABELS, ymd } from './modelsLib'

const SIF_CATEGORIES = ALLOC_CATEGORIES.filter((c) => c.startsWith('SIF'))
const ROW_CATEGORIES = ALLOC_CATEGORIES.filter((c) => !c.startsWith('SIF'))

interface RowDraft {
  category: AllocCategory
  target: string
  slots: string[]
  tacticalMin: string
  tacticalMax: string
  hardMax: string
}

interface Draft {
  name: string
  code: string
  riskLevel: string
  horizonMin: string
  objective: string
  benchmark: string
  owner: string
  reviewOn: string
  rows: RowDraft[]
  sifOn: boolean
  sifPct: string
  sifCategory: AllocCategory
  sifFrom: AllocCategory[]
}

const num = (s: string) => {
  const n = parseFloat(s)
  return Number.isFinite(n) ? n : 0
}
const blank = (s: string) => s.trim() === '' || !Number.isFinite(parseFloat(s))

function toDraft(m: MasterModel): Draft {
  const equity = m.categories.filter((c) => CATEGORY_SLEEVE[c.category] === 'equity').map((c) => c.category)
  return {
    name: m.name,
    code: m.code,
    riskLevel: String(m.riskLevel),
    horizonMin: String(m.horizonMin),
    objective: m.objective,
    benchmark: m.benchmark,
    owner: m.owner,
    reviewOn: m.reviewOn,
    rows: m.categories.map((c) => ({
      category: c.category,
      target: String(c.target),
      slots: [...c.slots].sort((a, b) => a.rank - b.rank).map((s) => String(s.weight)),
      tacticalMin: String(c.tacticalMin),
      tacticalMax: String(c.tacticalMax),
      hardMax: String(c.hardMax),
    })),
    sifOn: !!m.sifSleeve,
    sifPct: String(m.sifSleeve?.pct ?? 10),
    sifCategory: m.sifSleeve?.category ?? 'SIF: equity long-short',
    sifFrom: m.sifSleeve?.fundedFrom ?? equity.slice(0, 2),
  }
}

function toModel(d: Draft, base: MasterModel, by: string): MasterModel {
  const level = num(d.riskLevel)
  const categories = d.rows.map((r) => ({
    category: r.category,
    target: num(r.target),
    slots: r.slots.map((w, i) => ({ rank: i + 1, weight: num(w) })),
    tacticalMin: num(r.tacticalMin),
    tacticalMax: num(r.tacticalMax),
    hardMax: num(r.hardMax),
  }))
  const present = new Set(categories.map((c) => c.category))
  return {
    ...base,
    name: d.name.trim(),
    code: d.code.trim(),
    riskLevel: level,
    riskLabel: RISK_LABELS[level] ?? base.riskLabel,
    horizonMin: num(d.horizonMin),
    objective: d.objective.trim(),
    benchmark: d.benchmark.trim(),
    owner: d.owner.trim(),
    reviewOn: d.reviewOn,
    status: 'draft',
    categories,
    sifSleeve: d.sifOn ? { pct: num(d.sifPct), category: d.sifCategory, fundedFrom: d.sifFrom.filter((c) => present.has(c)) } : undefined,
    versions: base.versions.length ? base.versions : [{ version: 'v0.1', at: ymd(today()), by, note: 'Draft created' }],
  }
}

function rowErrors(r: RowDraft): string[] {
  const out: string[] = []
  const t = num(r.target)
  if (blank(r.target) || t <= 0) out.push('Give the category a target above 0%.')
  if (!r.slots.length) out.push('Add at least one rank slot.')
  else if (r.slots.some((s) => blank(s) || num(s) <= 0)) out.push('Every slot needs a weight above 0%.')
  else {
    const sum = r.slots.reduce((s, x) => s + num(x), 0)
    if (Math.abs(sum - t) > 0.01) out.push(`Slots add to ${pc(sum)}; they must add to the ${pc(t)} target.`)
  }
  if (blank(r.tacticalMin) || blank(r.tacticalMax)) out.push('Set the tactical range.')
  else if (num(r.tacticalMin) > t || num(r.tacticalMax) < t) out.push(`Target must sit inside the tactical range (${num(r.tacticalMin)}–${num(r.tacticalMax)}%).`)
  if (blank(r.hardMax)) out.push('Set a hard maximum.')
  else if (num(r.hardMax) < num(r.tacticalMax)) out.push('Hard maximum must be at least the tactical maximum.')
  else if (num(r.hardMax) > 100) out.push('Hard maximum can’t be above 100%.')
  return out
}

/**
 * Create or edit a draft model: who it's for, then its category policy, with
 * live checks and a preview of the funds the engine would pick.
 */
export function ModelBuilder({
  open,
  models,
  universe,
  by,
  onClose,
  onSaved,
}: {
  open: BuilderOpen
  models: MasterModel[]
  universe: UniverseFund[]
  by: string
  onClose: () => void
  onSaved: (id: string) => void
}) {
  const [d, setD] = useState<Draft>(() => toDraft(open.model))
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))
  const setRow = (i: number, patch: Partial<RowDraft>) => setD((x) => ({ ...x, rows: x.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) }))

  const model = useMemo(() => toModel(d, open.model, by), [d, open.model, by])
  const checks = useMemo(() => validateModel(model, universe), [model, universe])
  const resolved = useMemo(() => resolveSlots(model, universe), [model, universe])
  const mix = sleeves(model)

  const code = d.code.trim()
  const fieldErr: Partial<Record<'name' | 'code' | 'horizonMin' | 'objective' | 'benchmark' | 'owner' | 'reviewOn', string>> = {}
  if (!d.name.trim()) fieldErr.name = 'Give the model a name.'
  else if (models.some((m) => m.id !== open.model.id && m.name.toLowerCase() === d.name.trim().toLowerCase() && m.status !== 'retired' && open.mode !== 'next'))
    fieldErr.name = 'Another model already has this name.'
  if (!code) fieldErr.code = 'Give the model a code, like MF-GROWTH.'
  else if (!/^[A-Z][A-Z0-9-]{2,23}$/.test(code)) fieldErr.code = 'Use 3–24 capital letters, digits or hyphens, starting with a letter.'
  else if (models.some((m) => m.id !== open.model.id && m.code === code)) fieldErr.code = 'This code is taken; codes must be unique.'
  if (blank(d.horizonMin) || num(d.horizonMin) < 0 || num(d.horizonMin) > 30) fieldErr.horizonMin = 'Between 0 and 30 years.'
  if (!d.objective.trim()) fieldErr.objective = 'Say what the model is for.'
  if (!d.benchmark.trim()) fieldErr.benchmark = 'Name the benchmark it’s measured against.'
  if (!d.owner.trim()) fieldErr.owner = 'Who owns this model?'
  if (!d.reviewOn) fieldErr.reviewOn = 'Pick a review date.'
  else if (!isAfter(parseISO(d.reviewOn), today())) fieldErr.reviewOn = 'The review date must be in the future.'

  const total = d.rows.reduce((s, r) => s + num(r.target), 0)
  const errsByRow = d.rows.map(rowErrors)
  const policyErr: string[] = []
  if (!d.rows.length) policyErr.push('Add at least one category.')
  else if (Math.abs(total - 100) > 0.01) policyErr.push(`Category targets add to ${pc(total)}; they must add to 100%.`)
  const sifErr: string[] = []
  if (d.sifOn) {
    const p = num(d.sifPct)
    const pool = d.rows.filter((r) => d.sifFrom.includes(r.category)).reduce((s, r) => s + num(r.target), 0)
    if (blank(d.sifPct) || p <= 0 || p > 25) sifErr.push('SIF sleeve must be between 1% and 25%.')
    if (!d.sifFrom.some((c) => d.rows.some((r) => r.category === c))) sifErr.push('Pick at least one equity category to fund it from.')
    else if (pool < p) sifErr.push('The funding categories hold less than the sleeve.')
  }

  const headerOk = Object.keys(fieldErr).length === 0
  const policyOk = !policyErr.length && errsByRow.every((e) => !e.length) && !sifErr.length
  const hardFails = checks.filter((c) => c.hard && !c.ok)
  const canSubmit = headerOk && policyOk && !hardFails.length

  const used = new Set(d.rows.map((r) => r.category))
  const addable = ROW_CATEGORIES.filter((c) => !used.has(c))
  const equityRows = d.rows.filter((r) => CATEGORY_SLEEVE[r.category] === 'equity')

  async function save(submit: boolean) {
    setTried(true)
    if (!headerOk) {
      toast.error('Fix the highlighted details first.')
      return
    }
    if (submit && !canSubmit) {
      toast.error('The model has checks to fix before the IC can review it.')
      return
    }
    setBusy(true)
    try {
      const saved = await saveModel(model)
      if (submit) await setModelStatus(saved.id, 'ic-review', 'Submitted to IC', by)
      toast.success(submit ? `${saved.name} is with the Investment Committee for review.` : `${saved.name} saved as a draft.`, {
        description: open.mode === 'next' ? 'The published version stays live until the IC approves this one.' : undefined,
      })
      onSaved(saved.id)
    } catch {
      toast.error('Couldn’t save the model. Try again.')
      setBusy(false)
    }
  }

  const title = open.mode === 'new' ? 'New model portfolio' : open.mode === 'edit' ? `Edit ${open.model.name}` : open.mode === 'next' ? `New version of ${open.model.name}` : 'Duplicate model'
  const desc =
    open.mode === 'next'
      ? 'Published models aren’t edited in place. This creates a draft copy; the live model keeps running until the IC approves the new one.'
      : 'Set the category policy; the engine picks the highest-ranked eligible fund for each slot. Drafts go to the Investment Committee before they publish.'

  const err = (k: keyof typeof fieldErr) => (tried ? fieldErr[k] : undefined)

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[94svh] overflow-y-auto sm:max-w-6xl" onFocusOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{desc}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-5">
            <fieldset className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <legend className="mb-2 text-base font-medium">About the model</legend>
              <Field id="mb-name" label="Name" error={err('name')} className="sm:col-span-2">
                <Input id="mb-name" value={d.name} onChange={(e) => set('name', e.target.value)} aria-invalid={!!err('name')} />
              </Field>
              <Field id="mb-code" label="Code" error={err('code') ?? (code && fieldErr.code ? fieldErr.code : undefined)}>
                <Input
                  id="mb-code"
                  value={d.code}
                  onChange={(e) => set('code', e.target.value.toUpperCase().replace(/\s+/g, '-'))}
                  aria-invalid={!!(err('code') ?? (code && fieldErr.code))}
                  className="font-mono"
                 
                />
              </Field>
              <Field id="mb-risk" label="Risk level">
                <Select value={d.riskLevel} onValueChange={(v) => set('riskLevel', v)}>
                  <SelectTrigger id="mb-risk" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5, 6].map((l) => (
                      <SelectItem key={l} value={String(l)}>
                        {l} · {RISK_LABELS[l]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field id="mb-hz" label="Horizon floor, years" error={err('horizonMin')}>
                <Input id="mb-hz" type="number" inputMode="numeric" min={0} max={30} value={d.horizonMin} onChange={(e) => set('horizonMin', e.target.value)} aria-invalid={!!err('horizonMin')} className="tabular-nums" />
              </Field>
              <Field id="mb-owner" label="Owner" error={err('owner')}>
                <Input id="mb-owner" value={d.owner} onChange={(e) => set('owner', e.target.value)} aria-invalid={!!err('owner')} />
              </Field>
              <Field id="mb-review" label="Review by" error={err('reviewOn')}>
                <Input id="mb-review" type="date" value={d.reviewOn} onChange={(e) => set('reviewOn', e.target.value)} aria-invalid={!!err('reviewOn')} />
              </Field>
              <Field id="mb-bm" label="Benchmark" error={err('benchmark')}>
                <Input id="mb-bm" value={d.benchmark} onChange={(e) => set('benchmark', e.target.value)} aria-invalid={!!err('benchmark')} />
              </Field>
              <Field id="mb-obj" label="Objective" error={err('objective')} className="sm:col-span-2 lg:col-span-4">
                <Textarea id="mb-obj" rows={2} value={d.objective} onChange={(e) => set('objective', e.target.value)} aria-invalid={!!err('objective')} />
              </Field>
            </fieldset>

            <div>
              <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h3 className="text-base font-medium">Category policy</h3>
                  <p className="text-xs text-muted-foreground">Targets by category, split into rank slots (#1 is the top-ranked eligible fund). Soft band is ± min(5 pp, 20% of target).</p>
                </div>
                <Select value="" onValueChange={(v) => setD((x) => ({ ...x, rows: [...x.rows, { category: v as AllocCategory, target: '5', slots: ['5'], tacticalMin: '0', tacticalMax: '10', hardMax: '15' }] }))}>
                  <SelectTrigger size="sm" className="w-52" disabled={!addable.length} aria-label="Add a category">
                    <Plus className="size-3.5" />
                    <SelectValue placeholder="Add a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {addable.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Category</th>
                      <th className="px-2 py-2 font-medium">Target %</th>
                      <th className="px-2 py-2 font-medium">Rank slots %</th>
                      <th className="px-2 py-2 font-medium">Tactical min–max %</th>
                      <th className="px-2 py-2 font-medium">Hard max %</th>
                      <th className="w-10 px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {d.rows.map((r, i) => {
                      const errs = errsByRow[i]
                      return (
                        <tr key={r.category} className="border-t align-top">
                          <td className="px-3 py-2">
                            <span className="block font-medium">{r.category}</span>
                            <span className="text-xs text-muted-foreground">{SLEEVE_LABEL[CATEGORY_SLEEVE[r.category]]}</span>
                            {errs.length > 0 && (
                              <ul className="mt-1 space-y-0.5 text-xs text-negative-800">
                                {errs.map((e) => (
                                  <li key={e}>{e}</li>
                                ))}
                              </ul>
                            )}
                          </td>
                          <td className="px-2 py-2">
                            <NumIn value={r.target} onChange={(v) => setRow(i, { target: v })} label={`${r.category} target`} />
                          </td>
                          <td className="px-2 py-2">
                            <div className="flex flex-wrap items-center gap-1">
                              {r.slots.map((s, k) => (
                                <span key={k} className="inline-flex items-center gap-1">
                                  <span className="text-xs text-muted-foreground">#{k + 1}</span>
                                  <NumIn value={s} onChange={(v) => setRow(i, { slots: r.slots.map((x, j) => (j === k ? v : x)) })} label={`${r.category} slot ${k + 1} weight`} />
                                </span>
                              ))}
                              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Add a slot to ${r.category}`} disabled={r.slots.length >= 3} onClick={() => setRow(i, { slots: [...r.slots, '0'] })}>
                                <Plus />
                              </Button>
                              {r.slots.length > 1 && (
                                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove the last slot from ${r.category}`} onClick={() => setRow(i, { slots: r.slots.slice(0, -1) })}>
                                  <Minus />
                                </Button>
                              )}
                            </div>
                          </td>
                          <td className="px-2 py-2">
                            <span className="inline-flex items-center gap-1">
                              <NumIn value={r.tacticalMin} onChange={(v) => setRow(i, { tacticalMin: v })} label={`${r.category} tactical minimum`} />
                              <span className="text-muted-foreground">–</span>
                              <NumIn value={r.tacticalMax} onChange={(v) => setRow(i, { tacticalMax: v })} label={`${r.category} tactical maximum`} />
                            </span>
                          </td>
                          <td className="px-2 py-2">
                            <NumIn value={r.hardMax} onChange={(v) => setRow(i, { hardMax: v })} label={`${r.category} hard maximum`} />
                          </td>
                          <td className="px-2 py-2">
                            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${r.category}`} onClick={() => setD((x) => ({ ...x, rows: x.rows.filter((_, j) => j !== i) }))}>
                              <Trash2 />
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t bg-muted/30">
                      <td className="px-3 py-2 font-medium">Total</td>
                      <td className={cn('px-2 py-2 font-semibold tabular-nums', Math.abs(total - 100) > 0.01 && 'text-negative-800')}>{pc(total)}</td>
                      <td colSpan={4} className="px-2 py-2 text-xs text-negative-800">
                        {policyErr.join(' ')}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            <div className="rounded-lg border p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label htmlFor="mb-sif" className="text-sm font-medium">
                    SIF sleeve for the Advanced variant
                  </Label>
                  <p className="text-xs text-muted-foreground">For tickets of ₹25 L and above, part of the equity moves into a SIF where one is eligible.</p>
                </div>
                <Switch id="mb-sif" checked={d.sifOn} onCheckedChange={(v) => set('sifOn', v)} />
              </div>
              {d.sifOn && (
                <div className="mt-3 grid gap-3 sm:grid-cols-[8rem_14rem_1fr]">
                  <Field id="mb-sifpct" label="Sleeve %">
                    <Input id="mb-sifpct" type="number" inputMode="decimal" value={d.sifPct} onChange={(e) => set('sifPct', e.target.value)} className="tabular-nums" />
                  </Field>
                  <Field id="mb-sifcat" label="SIF category">
                    <Select value={d.sifCategory} onValueChange={(v) => set('sifCategory', v as AllocCategory)}>
                      <SelectTrigger id="mb-sifcat" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SIF_CATEGORIES.map((c) => (
                          <SelectItem key={c} value={c}>
                            {c.replace('SIF: ', '')}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <div className="space-y-1.5">
                    <p className="text-sm font-medium">Funded from</p>
                    <div className="flex flex-wrap gap-1.5">
                      {equityRows.length ? (
                        equityRows.map((r) => {
                          const on = d.sifFrom.includes(r.category)
                          return (
                            <Button
                              key={r.category}
                              type="button"
                              size="sm"
                              variant={on ? 'default' : 'outline'}
                              aria-pressed={on}
                              onClick={() => set('sifFrom', on ? d.sifFrom.filter((c) => c !== r.category) : [...d.sifFrom, r.category])}
                            >
                              {r.category}
                            </Button>
                          )
                        })
                      ) : (
                        <span className="text-xs text-muted-foreground">Add an equity category first.</span>
                      )}
                    </div>
                  </div>
                  {sifErr.length > 0 && <p className="text-xs text-negative-800 sm:col-span-3">{sifErr.join(' ')}</p>}
                </div>
              )}
            </div>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-0 lg:self-start">
            <div className="rounded-lg border p-3">
              <p className="text-sm font-medium">Mix</p>
              <SleeveBar equity={mix.equity} debt={mix.debt} gold={mix.gold} className="mt-2" />
              <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
                {(['equity', 'debt', 'gold'] as const).map((k) => (
                  <div key={k}>
                    <dt className="text-muted-foreground">{SLEEVE_LABEL[k]}</dt>
                    <dd className="font-semibold tabular-nums">{pc(mix[k])}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-sm font-medium">Funds the engine would pick</p>
              {resolved.length ? (
                <ul className="mt-2 space-y-1.5 text-xs">
                  {resolved.map((s) => (
                    <li key={`${s.category}-${s.rank}`} className="flex items-start justify-between gap-2">
                      <span className="min-w-0">
                        <span className="text-muted-foreground">
                          {s.category} #{s.rank}
                        </span>
                        <span className={cn('block truncate', !s.fund && 'text-negative-800')}>{s.fund ? s.fund.name : 'No eligible fund'}</span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-0.5">
                        <span className="font-medium tabular-nums">{pc(s.weight)}</span>
                        {s.fund && <FundStatusBadge status={s.fund.status} />}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">Add categories to see funds.</p>
              )}
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-sm font-medium">Checks before the IC</p>
              <ul className="mt-2 space-y-1.5 text-xs">
                {checks.map((c) => (
                  <li key={c.label} className="flex items-start gap-1.5">
                    {c.ok ? <CircleCheck className="mt-px size-3.5 shrink-0 text-positive-800" /> : <CircleX className={cn('mt-px size-3.5 shrink-0', c.hard ? 'text-negative-800' : 'text-caution-1000')} />}
                    <span>
                      {c.label}
                      {!c.hard && <span className="text-muted-foreground"> (advisory)</span>}
                      <span className="block text-muted-foreground">{c.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>

        <DialogFooter className="gap-2 sm:items-center">
          {tried && !canSubmit && headerOk && <p className="mr-auto text-xs text-negative-800">Fix the policy checks to submit to the IC; you can still save a draft.</p>}
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="button" variant="outline" onClick={() => save(false)} disabled={busy}>
            Save draft
          </Button>
          <Button type="button" onClick={() => save(true)} disabled={busy}>
            Submit to IC
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Field({ id, label, error, className, children }: { id: string; label: string; error?: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && (
        <p className="text-xs text-negative-800" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

function NumIn({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return <Input type="number" inputMode="decimal" min={0} max={100} step={0.5} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className="h-8 w-16 px-2 tabular-nums" />
}
