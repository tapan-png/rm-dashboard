import { useState } from 'react'
import { addMonths, endOfQuarter, format, parseISO, startOfQuarter } from 'date-fns'
import { Download, FileBarChart, FileText, Loader2, Mail, Plus, Printer, Smartphone, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { deleteReport, householdOf, logStatement, profileOf, reportsOf, saveReport, statementLogOf, updateReport } from '@/api/customers'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { buildPdf, downloadBlob } from '@/lib/pdf'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import { ASSET_CLASS_LABEL, ASSET_CLASS_ORDER, type AssetClass, type PortfolioHolding } from '@/types/portfolio'
import type { PortfolioReport, ReportType, StatementDef, StatementGroup } from '@/types/reports'
import type { ClientCtx } from '../Client360'
import { Empty, Section } from '../bits'
import { REPORT_TYPES, ReportDocument, SECTION_LABEL } from './ReportDocument'
import { financialYears, STATEMENT_GROUPS, statementLines } from './statements'

export function ReportsTab(ctx: ClientCtx) {
  const { client, portfolio, now } = ctx
  const [building, setBuilding] = useState(false)
  const [viewing, setViewing] = useState<PortfolioReport | null>(null)
  const [statement, setStatement] = useState<{ group: StatementGroup; def: StatementDef } | null>(null)
  const [, setVersion] = useState(0)
  const reports = reportsOf(client.id)
  const log = statementLogOf(client.id)
  const billionsClasses = new Set(portfolio.holdings.filter((h) => h.source === 'billions').map((h) => h.assetClass))
  const groups = STATEMENT_GROUPS.filter((g) => g.classes.some((c) => billionsClasses.has(c)))
  const fys = financialYears(now)
  const pan = profileOf(client).pan
  const [taxFy, setTaxFy] = useState(fys[1].label)
  const refresh = () => setVersion((v) => v + 1)

  const sendAll = async (via: 'email' | 'download') => {
    for (const g of groups)
      for (const d of g.reports.filter((r) => r.period !== 'today' && r.period !== 'deal')) {
        if (via === 'download') downloadBlob(buildPdf(statementLines(client, pan, g, d, taxFy, portfolio.holdings)), `${client.name} ${g.name} ${d.name} ${taxFy}.pdf`)
        await logStatement({ clientId: client.id, name: d.name, group: g.name, period: taxFy, via })
      }
    toast.success(via === 'email' ? `Every ${taxFy} statement emailed to ${client.email}.` : `Downloaded every ${taxFy} statement.`)
    refresh()
  }

  return (
    <div className="space-y-4">
      <Section
        title="Portfolio reports"
        description="Reports you put together to present on a call and share. The client only sees one once you share it; it then shows in Documents on your page in their app."
        action={
          <Button size="sm" onClick={() => setBuilding(true)}>
            <Plus />
            Create a report
          </Button>
        }
      >
        {reports.length === 0 ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {(Object.keys(REPORT_TYPES) as ReportType[]).map((t) => (
              <button key={t} type="button" onClick={() => setBuilding(true)} className="rounded-lg border p-3 text-left text-sm hover:bg-muted/50">
                <FileBarChart className="mb-1 size-4 text-brand-700" />
                <span className="block font-medium">{REPORT_TYPES[t].label}</span>
                <span className="text-xs text-muted-foreground">{REPORT_TYPES[t].when}</span>
              </button>
            ))}
          </div>
        ) : (
          <ul className="divide-y">
            {reports.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-2.5 first:pt-0">
                <FileBarChart className="size-5 shrink-0 text-brand-700" />
                <span className="min-w-0 flex-1 text-sm">
                  <button type="button" onClick={() => setViewing(r)} className="font-medium hover:underline">
                    {r.title}
                  </button>
                  <span className="block text-xs text-muted-foreground">
                    {REPORT_TYPES[r.type].label} · {r.period.label} · made {format(parseISO(r.createdAt), 'd MMM, h:mm a')}
                  </span>
                </span>
                {r.sharedAt ? (
                  <Badge variant="secondary" className="bg-positive-100 font-normal text-positive-900">
                    In their app since {format(parseISO(r.sharedAt), 'd MMM')}
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="font-normal">
                    Only you can see it
                  </Badge>
                )}
                {r.emailedAt && <span className="text-xs text-muted-foreground">Emailed {format(parseISO(r.emailedAt), 'd MMM')}</span>}
                <Button size="sm" variant="outline" onClick={() => setViewing(r)}>
                  Open
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Statements" description="The same statements the client can pull in the app, by asset class held through Billions. PDFs are password protected with their PAN in capitals when emailed.">
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg bg-brand-50 px-3 py-2 text-sm">
          <span className="font-medium">Tax season</span>
          <span className="text-muted-foreground">Every statement for</span>
          <div className="flex gap-1">
            {fys.map((f) => (
              <button key={f.label} type="button" onClick={() => setTaxFy(f.label)} className={cn('h-7 rounded-full border px-3 text-xs', taxFy === f.label ? 'border-brand-700 bg-brand-700 text-primary-foreground' : 'bg-card hover:bg-muted')}>
                {f.label}
              </button>
            ))}
          </div>
          <span className="ml-auto flex gap-2">
            <Button size="sm" variant="outline" onClick={() => sendAll('email')} disabled={!groups.length}>
              <Mail />
              Email all
            </Button>
            <Button size="sm" variant="outline" onClick={() => sendAll('download')} disabled={!groups.length}>
              <Download />
              Download all
            </Button>
          </span>
        </div>
        {groups.length === 0 ? (
          <Empty>Nothing held through Billions yet, so there are no statements.</Empty>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {groups.map((g) => (
              <div key={g.id}>
                <h3 className="mb-1 text-sm font-medium">{g.name}</h3>
                <ul className="divide-y rounded-lg border">
                  {g.reports.map((d) => (
                    <li key={d.id}>
                      <button type="button" onClick={() => setStatement({ group: g, def: d })} className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted/50">
                        <FileText className="size-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1">
                          {d.name}
                          <span className="block text-xs text-muted-foreground">{d.description}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
        {log.length > 0 && (
          <div className="mt-4">
            <h3 className="mb-1 text-xs font-medium text-muted-foreground">Sent recently</h3>
            <ul className="space-y-0.5 text-xs text-muted-foreground">
              {log.slice(0, 6).map((l) => (
                <li key={l.id}>
                  {l.group} · {l.name} · {l.period} · {l.via === 'email' ? `emailed to ${client.email}` : 'downloaded'} · {format(parseISO(l.at), 'd MMM, h:mm a')}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      {building && (
        <ReportBuilder
          ctx={ctx}
          onClose={(r) => {
            setBuilding(false)
            if (r) setViewing(r)
          }}
        />
      )}
      {viewing && (
        <ReportViewer
          report={viewing}
          client={client}
          onClose={() => {
            setViewing(null)
            refresh()
          }}
        />
      )}
      <StatementSheet client={client} pan={pan} holdings={portfolio.holdings} now={now} open={statement} onClose={() => (setStatement(null), refresh())} />
    </div>
  )
}

function periodOptions(now: Date) {
  const lastQ = addMonths(now, -3)
  const fys = financialYears(now)
  return [
    { label: `This quarter (${format(startOfQuarter(now), 'MMM')}–${format(endOfQuarter(now), 'MMM yyyy')})`, from: format(startOfQuarter(now), 'yyyy-MM-dd'), to: format(now, 'yyyy-MM-dd') },
    { label: `Last quarter (${format(startOfQuarter(lastQ), 'MMM')}–${format(endOfQuarter(lastQ), 'MMM yyyy')})`, from: format(startOfQuarter(lastQ), 'yyyy-MM-dd'), to: format(endOfQuarter(lastQ), 'yyyy-MM-dd') },
    ...fys.slice(0, 2),
  ]
}

function ReportBuilder({ ctx, onClose }: { ctx: ClientCtx; onClose: (r?: PortfolioReport) => void }) {
  const { client, portfolio, now } = ctx
  const held = ASSET_CLASS_ORDER.filter((c) => portfolio.holdings.some((h) => h.assetClass === c))
  const [type, setType] = useState<ReportType>(client.stage === 'app' ? 'health-check' : 'quarterly-review')
  const [classes, setClasses] = useState<Set<AssetClass>>(() => new Set(client.stage === 'app' ? held.filter((c) => c === 'mf') : held.filter((c) => c !== 'real-estate' && c !== 'cash')))
  const [external, setExternal] = useState(client.stage === 'app' || ctx.summary.external > 0)
  const options = periodOptions(now)
  const [periodIdx, setPeriodIdx] = useState(0)
  const [custom, setCustom] = useState({ from: '', to: format(now, 'yyyy-MM-dd') })
  const [sections, setSections] = useState<Set<string>>(() => new Set(REPORT_TYPES[type].sections))
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  const pickType = (t: ReportType) => {
    setType(t)
    setSections(new Set(REPORT_TYPES[t].sections))
    if (t === 'health-check') setClasses(new Set(held.filter((c) => c === 'mf')))
  }
  const toggle = <T,>(set: Set<T>, v: T) => {
    const n = new Set(set)
    if (n.has(v)) n.delete(v)
    else n.add(v)
    return n
  }
  const period = periodIdx === -1 ? { label: custom.from && custom.to ? `${format(parseISO(custom.from), 'd MMM yyyy')} to ${format(parseISO(custom.to), 'd MMM yyyy')}` : 'Custom', ...custom } : options[periodIdx]
  const valid = classes.size > 0 && sections.size > 0 && (periodIdx !== -1 || (custom.from && custom.to && custom.from <= custom.to))

  const create = async () => {
    setSaving(true)
    try {
      const r = await saveReport({
        clientId: client.id,
        type,
        title: title.trim() || `${REPORT_TYPES[type].label} for ${client.name.split(' ')[0]}`,
        classes: [...classes],
        includeExternal: external,
        period: { label: period.label, from: period.from, to: period.to },
        sections: REPORT_TYPES[type].sections.filter((s) => sections.has(s)),
        note: note.trim(),
      })
      toast.success('Report ready. Only you can see it until you share it.')
      onClose(r)
    } catch {
      toast.error('Couldn’t make the report. Try again.')
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl" onFocusOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Create a report</DialogTitle>
          <DialogDescription>For {client.name}. Pick what it’s for and what it covers; you can open it before sharing.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <fieldset className="min-w-0 space-y-2">
            <legend className="text-sm font-medium">Type</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.keys(REPORT_TYPES) as ReportType[]).map((t) => {
                const disabled = t === 'family-review' && !householdOf(client)
                return (
                  <button
                    key={t}
                    type="button"
                    disabled={disabled}
                    onClick={() => pickType(t)}
                    className={cn('rounded-lg border p-3 text-left text-sm disabled:opacity-50', type === t ? 'border-brand-700 bg-brand-50' : 'hover:bg-muted/50')}
                  >
                    <span className="font-medium">{REPORT_TYPES[t].label}</span>
                    <span className="block text-xs text-muted-foreground">{disabled ? 'They aren’t grouped with a family.' : REPORT_TYPES[t].when}</span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          <fieldset className="min-w-0 space-y-2">
            <legend className="text-sm font-medium">Asset classes</legend>
            {held.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing tracked yet. Ask them to track their assets first.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {held.map((c) => (
                  <button key={c} type="button" onClick={() => setClasses((s) => toggle(s, c))} aria-pressed={classes.has(c)} className={cn('h-8 rounded-full border px-3 text-xs', classes.has(c) ? 'border-brand-700 bg-brand-700 text-primary-foreground' : 'hover:bg-muted')}>
                    {ASSET_CLASS_LABEL[c]}
                  </button>
                ))}
              </div>
            )}
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={external} onCheckedChange={setExternal} />
              Include assets held outside Billions (AA, MF Central, added by hand)
            </label>
          </fieldset>

          <fieldset className="min-w-0 space-y-2">
            <legend className="text-sm font-medium">Period</legend>
            <div className="flex flex-wrap gap-1.5">
              {options.map((o, i) => (
                <button key={o.label} type="button" onClick={() => setPeriodIdx(i)} className={cn('h-8 rounded-full border px-3 text-xs', periodIdx === i ? 'border-brand-700 bg-brand-700 text-primary-foreground' : 'hover:bg-muted')}>
                  {o.label}
                </button>
              ))}
              <button type="button" onClick={() => setPeriodIdx(-1)} className={cn('h-8 rounded-full border px-3 text-xs', periodIdx === -1 ? 'border-brand-700 bg-brand-700 text-primary-foreground' : 'hover:bg-muted')}>
                Custom dates
              </button>
            </div>
            {periodIdx === -1 && (
              <div className="grid max-w-sm grid-cols-2 gap-2">
                <Input type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} aria-label="From" />
                <Input type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} aria-label="To" />
              </div>
            )}
          </fieldset>

          <fieldset className="min-w-0 space-y-2">
            <legend className="text-sm font-medium">Sections</legend>
            <div className="flex flex-wrap gap-1.5">
              {REPORT_TYPES[type].sections.map((s) => (
                <button key={s} type="button" onClick={() => setSections((x) => toggle(x, s))} aria-pressed={sections.has(s)} className={cn('h-8 rounded-full border px-3 text-xs', sections.has(s) ? 'border-brand-700 bg-brand-50 text-brand-800' : 'text-muted-foreground hover:bg-muted')}>
                  {SECTION_LABEL[s]}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rep-title">Title</Label>
              <Input id="rep-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`${REPORT_TYPES[type].label} for ${client.name.split(' ')[0]}`} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep-note">
                Your note <span className="text-muted-foreground">(optional)</span>
              </Label>
              <Textarea id="rep-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Shown at the top of the report" />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onClose()}>
            Cancel
          </Button>
          <Button onClick={create} disabled={!valid || saving}>
            {saving && <Loader2 className="animate-spin" />}
            Make the report
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ReportViewer({ report, client, onClose }: { report: PortfolioReport; client: Client; onClose: () => void }) {
  const [r, setR] = useState(report)
  const [busy, setBusy] = useState<string | null>(null)
  const first = client.name.split(' ')[0]
  const act = async (kind: 'share' | 'unshare' | 'email' | 'delete') => {
    setBusy(kind)
    const now = new Date().toISOString()
    if (kind === 'delete') {
      await deleteReport(r.id)
      toast.success('Report deleted.')
      onClose()
      return
    }
    const patch = kind === 'share' ? { sharedAt: now } : kind === 'unshare' ? { sharedAt: undefined } : { emailedAt: now }
    await updateReport(r.id, patch)
    setR({ ...r, ...patch })
    setBusy(null)
    toast.success(kind === 'share' ? `Shared. ${first} sees it in Documents on your page in the app.` : kind === 'unshare' ? 'Removed from their app.' : `Emailed to ${client.email}.`)
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl" onFocusOutside={(e) => e.preventDefault()}>
        <DialogHeader data-print-hide>
          <DialogTitle>{r.title}</DialogTitle>
          <DialogDescription>{r.sharedAt ? `In ${first}’s app since ${format(parseISO(r.sharedAt), 'd MMM')}.` : `Only you can see this. Share it when it’s ready.`}</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60svh] overflow-y-auto rounded-lg border">
          <ReportDocument report={r} client={client} />
        </div>
        <DialogFooter className="flex-wrap sm:justify-between" data-print-hide>
          <Button variant="ghost" className="text-destructive" onClick={() => act('delete')} disabled={!!busy}>
            <Trash2 />
            Delete
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => printReport(r.title)}>
              <Printer />
              Download PDF
            </Button>
            <Button variant="outline" onClick={() => act('email')} disabled={!!busy}>
              {busy === 'email' ? <Loader2 className="animate-spin" /> : <Mail />}
              Email to {first}
            </Button>
            {r.sharedAt ? (
              <Button variant="outline" onClick={() => act('unshare')} disabled={!!busy}>
                Remove from app
              </Button>
            ) : (
              <Button onClick={() => act('share')} disabled={!!busy}>
                {busy === 'share' ? <Loader2 className="animate-spin" /> : <Smartphone />}
                Share to their app
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Opens the report alone in a new window and prints it, so the RM can save it
 * as a PDF and send it on WhatsApp. The page's own styles come along.
 */
function printReport(title: string) {
  const el = document.querySelector('[data-report]')
  const w = window.open('', '_blank')
  if (!el || !w) {
    toast.error('Allow pop-ups for this site to download the report.')
    return
  }
  const base = document.baseURI
  w.document.write(`<!doctype html><html><head><base href="${base}"><title>${title}</title>${document.head.innerHTML}</head><body>${el.outerHTML}</body></html>`)
  w.document.close()
  let printed = false
  const go = () => {
    if (printed) return
    printed = true
    w.print()
  }
  w.addEventListener('load', go)
  setTimeout(go, 800)
}

const QUICK = ['Last 30 days', 'This FY so far', 'Last FY'] as const

function StatementSheet({
  client,
  pan,
  holdings,
  now,
  open,
  onClose,
}: {
  client: Client
  pan: string
  holdings: PortfolioHolding[]
  now: Date
  open: { group: StatementGroup; def: StatementDef } | null
  onClose: () => void
}) {
  return (
    <Sheet open={!!open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-md" onFocusOutside={(e) => e.preventDefault()}>
        {open && <StatementBody key={open.group.id + open.def.id} client={client} pan={pan} holdings={holdings} now={now} group={open.group} def={open.def} onDone={onClose} />}
      </SheetContent>
    </Sheet>
  )
}

function StatementBody({ client, pan, holdings, now, group, def, onDone }: { client: Client; pan: string; holdings: PortfolioHolding[]; now: Date; group: StatementGroup; def: StatementDef; onDone: () => void }) {
  const fys = financialYears(now)
  const deals = holdings.filter((h) => h.source === 'billions' && group.classes.includes(h.assetClass))
  const [choice, setChoice] = useState<string>(def.period === 'today' ? 'today' : def.period === 'deal' ? (deals[0]?.id ?? '') : fys[0].label)
  const [custom, setCustom] = useState({ from: '', to: format(now, 'yyyy-MM-dd') })
  const [busy, setBusy] = useState<'email' | 'download' | null>(null)

  const quick = (q: (typeof QUICK)[number]) => {
    const to = format(now, 'yyyy-MM-dd')
    if (q === 'Last 30 days') setCustom({ from: format(addMonths(now, -1), 'yyyy-MM-dd'), to })
    if (q === 'This FY so far') setCustom({ from: fys[0].from, to })
    if (q === 'Last FY') setCustom({ from: fys[1].from, to: fys[1].to })
  }
  const periodLabel =
    choice === 'today' ? `As on ${format(now, 'd MMM yyyy')}` : choice === 'custom' ? `${custom.from ? format(parseISO(custom.from), 'd MMM yyyy') : '?'} to ${format(parseISO(custom.to), 'd MMM yyyy')}` : def.period === 'deal' ? (deals.find((d) => d.id === choice)?.name ?? '') : choice
  const valid = choice !== 'custom' || (custom.from && custom.from <= custom.to)

  const go = async (via: 'email' | 'download') => {
    setBusy(via)
    if (via === 'download') downloadBlob(buildPdf(statementLines(client, pan, group, def, periodLabel, holdings, deals.find((d) => d.id === choice))), `${client.name} ${def.name} ${periodLabel}.pdf`)
    await logStatement({ clientId: client.id, name: def.name, group: group.name, period: periodLabel, via })
    toast.success(via === 'email' ? `Emailed to ${client.email}. The password is their PAN in capitals.` : 'Downloaded. Forward it on WhatsApp from your files.')
    setBusy(null)
    onDone()
  }

  return (
    <div className="flex flex-col gap-5 px-4 pb-6">
      <SheetHeader className="px-0">
        <SheetTitle>{def.name}</SheetTitle>
        <SheetDescription>
          {group.name} · {def.description}
        </SheetDescription>
      </SheetHeader>
      {def.period === 'today' && <p className="text-sm">As on today, {format(now, 'd MMM yyyy')}.</p>}
      {(def.period === 'fy' || def.period === 'fy-custom') && (
        <div className="space-y-2">
          <Label>Period</Label>
          <div className="flex flex-wrap gap-1.5">
            {fys.map((f) => (
              <button key={f.label} type="button" onClick={() => setChoice(f.label)} className={cn('h-8 rounded-full border px-3 text-xs', choice === f.label ? 'border-brand-700 bg-brand-700 text-primary-foreground' : 'hover:bg-muted')}>
                {f.label}
              </button>
            ))}
            {def.period === 'fy-custom' && (
              <button type="button" onClick={() => setChoice('custom')} className={cn('h-8 rounded-full border px-3 text-xs', choice === 'custom' ? 'border-brand-700 bg-brand-700 text-primary-foreground' : 'hover:bg-muted')}>
                Custom date
              </button>
            )}
          </div>
          {choice === 'custom' && (
            <div className="space-y-2 rounded-lg border p-3">
              <div className="flex flex-wrap gap-1.5">
                {QUICK.map((q) => (
                  <Button key={q} size="sm" variant="outline" className="h-7 text-xs" onClick={() => quick(q)}>
                    {q}
                  </Button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Input type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} aria-label="From" />
                <Input type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} aria-label="To" />
              </div>
            </div>
          )}
        </div>
      )}
      {def.period === 'deal' && (
        <div className="space-y-2">
          <Label>Select a deal</Label>
          {deals.length === 0 ? (
            <p className="text-sm text-muted-foreground">No deals yet.</p>
          ) : (
            deals.map((d) => (
              <button key={d.id} type="button" onClick={() => setChoice(d.id)} className={cn('w-full rounded-lg border p-3 text-left text-sm', choice === d.id ? 'border-brand-700 bg-brand-50' : 'hover:bg-muted/50')}>
                <span className="font-medium">{d.name}</span>
                <span className="block text-xs text-muted-foreground">Consent signed {format(parseISO(d.since), 'd MMM yyyy')}</span>
              </button>
            ))
          )}
        </div>
      )}
      <p className="text-xs text-muted-foreground">Statements are PDFs. Emailed ones go to {client.email}, protected with their PAN in capital letters.</p>
      <div className="flex gap-2">
        <Button className="flex-1" variant="outline" onClick={() => go('email')} disabled={!valid || !!busy}>
          {busy === 'email' ? <Loader2 className="animate-spin" /> : <Mail />}
          Email
        </Button>
        <Button className="flex-1" onClick={() => go('download')} disabled={!valid || !!busy}>
          {busy === 'download' ? <Loader2 className="animate-spin" /> : <Download />}
          Download
        </Button>
      </div>
    </div>
  )
}
