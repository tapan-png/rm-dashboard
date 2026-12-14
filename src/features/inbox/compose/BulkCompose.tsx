import { useMemo, useState } from 'react'
import { addDays } from 'date-fns'
import { ChevronDown, ChevronRight, Send, ShieldAlert, Users } from 'lucide-react'
import { toast } from 'sonner'
import { holdingsOf, myCustomers } from '@/api/customers'
import { remindersBetween } from '@/api/reminders'
import { sendMany } from '@/api/compose'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useAuth } from '@/hooks/useAuth'
import { formatCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { catalogProduct } from '@/mocks/catalog'
import { EMAIL_TEMPLATES, templateById } from '@/mocks/emailTemplates'
import { RISK_PROFILE_LABEL, STAGE_LABEL, type Client, type CustomerStage, type RiskProfile, type Segment } from '@/types/client'
import type { ComposeDraft } from '@/types/inbox'
import { buildStatement, hasStatement } from './attachments'
import { fillTemplate, templateValues } from './clientContext'
import { checkCompliance, withDisclaimer } from './compliance'
import { withSignature } from './signature'

const ALL = 'all'
const SEGMENTS: Segment[] = ['UHNI', 'HNI', 'Emerging']
const RISKS: RiskProfile[] = ['conservative', 'moderate', 'aggressive']
const STAGES: CustomerStage[] = ['client', 'app', 'lead']

interface Personalised {
  client: Client
  subject: string
  body: string
  /** Placeholders we couldn't fill for this client */
  blanks: string[]
}

/**
 * One template to a filtered group of clients: each gets their own
 * personalised email (and thread). Clients missing data the template needs
 * are left out by default.
 */
export function BulkCompose({ onCancel, onDone }: { onCancel: () => void; onDone: () => void }) {
  const { profile } = useAuth()
  const [now] = useState(() => new Date())
  const [segment, setSegment] = useState<string>(ALL)
  const [risk, setRisk] = useState<string>(ALL)
  const [stage, setStage] = useState<string>('client')
  const [fund, setFund] = useState<string>(ALL)
  const [kycDue, setKycDue] = useState(false)
  const [templateId, setTemplateId] = useState<string>('market-update')
  const [excluded, setExcluded] = useState<Set<string>>(new Set())
  const [included, setIncluded] = useState<Set<string>>(new Set())
  const [expanded, setExpanded] = useState<string | null>(null)
  const [disclaimer, setDisclaimer] = useState(true)
  const [statement, setStatement] = useState(false)
  const [remind, setRemind] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tried, setTried] = useState(false)

  const book = useMemo(() => myCustomers().filter((c) => c.email), [])
  const funds = useMemo(() => {
    const ids = new Set(book.flatMap((c) => holdingsOf(c.id).filter((h) => h.source === 'billions' && h.productId && (h.assetClass === 'mf' || h.assetClass === 'sif')).map((h) => h.productId!)))
    return [...ids].map((id) => ({ id, name: catalogProduct(id)?.name ?? id })).sort((a, b) => a.name.localeCompare(b.name))
  }, [book])
  const kycIds = useMemo(() => new Set(remindersBetween(now, addDays(now, 60)).filter((r) => r.kind === 'kyc').map((r) => r.clientId)), [now])

  const group = useMemo(
    () =>
      book.filter(
        (c) =>
          (segment === ALL || c.segment === segment) &&
          (risk === ALL || c.riskProfile === risk) &&
          (stage === ALL || c.stage === stage) &&
          (fund === ALL || holdingsOf(c.id).some((h) => h.productId === fund && h.source === 'billions')) &&
          (!kycDue || kycIds.has(c.id) || c.kyc === 'expiring'),
      ),
    [book, segment, risk, stage, fund, kycDue, kycIds],
  )

  const template = templateById(templateId)
  const emails: Personalised[] = useMemo(() => {
    if (!template) return []
    return group.map((c) => {
      const f = fillTemplate(template, templateValues(c, profile.name, now))
      const blanks = [...new Set(`${f.subject}\n${f.body}`.match(/\[[a-z][a-z ]{1,30}\]/g) ?? [])]
      return { client: c, subject: f.subject, body: f.body, blanks }
    })
  }, [template, group, profile.name, now])

  const isOn = (e: Personalised) => (e.blanks.length ? included.has(e.client.id) : !excluded.has(e.client.id))
  const toggle = (e: Personalised, on: boolean) => {
    const set = e.blanks.length ? new Set(included) : new Set(excluded)
    if (e.blanks.length === 0 ? !on : on) set.add(e.client.id)
    else set.delete(e.client.id)
    if (e.blanks.length) setIncluded(set)
    else setExcluded(set)
  }
  const chosen = emails.filter(isOn)

  const finalBody = (e: Personalised) => {
    const needs = checkCompliance({ subject: e.subject, body: e.body, to: [{ name: e.client.name, email: e.client.email, clientId: e.client.id }], attachments: [] }).some((i) => i.id === 'disclaimer')
    return withSignature(disclaimer && needs ? withDisclaimer(e.body) : e.body, profile)
  }

  // Compliance on what's going out (minus the signature, which names the ARN)
  const issueCount = chosen.reduce((n, e) => {
    const body = disclaimer ? withDisclaimer(e.body) : e.body
    return n + checkCompliance({ subject: e.subject, body, to: [{ name: e.client.name, email: e.client.email, clientId: e.client.id }], attachments: [] }).filter((i) => i.level === 'block').length
  }, 0)

  const send = async () => {
    setTried(true)
    if (!template) return
    if (!chosen.length) {
      toast.error('Pick at least one client to send to.')
      return
    }
    if (issueCount) {
      toast.error('Some emails need the risk disclaimer. Turn it on to send.')
      return
    }
    setBusy(true)
    try {
      const drafts: ComposeDraft[] = chosen.map((e) => {
        const st = statement && hasStatement(e.client.id) ? buildStatement(e.client.id, 'holding', now) : undefined
        return {
          to: [{ name: e.client.name, email: e.client.email, clientId: e.client.id }],
          subject: e.subject,
          body: finalBody(e),
          attachments: st ? [st.attachment] : [],
          templateId: template.id,
        }
      })
      await sendMany(drafts, { remindAfterDays: remind ? 3 : undefined })
      toast.success(`Sent ${drafts.length} personalised ${drafts.length === 1 ? 'email' : 'emails'}. Each one is its own thread in Sent.`)
      onDone()
    } catch {
      toast.error('Couldn’t send those. Try again.')
      setBusy(false)
    }
  }

  const select = (label: string, value: string, onChange: (v: string) => void, options: { value: string; label: string }[]) => (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="h-8 w-full rounded-md border bg-background px-2 text-sm">
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:overflow-hidden">
        <div className="space-y-3 border-b px-4 py-3 lg:overflow-y-auto lg:border-r lg:border-b-0">
          <p className="text-sm font-medium">Who gets it</p>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            {select('Stage', stage, setStage, [{ value: ALL, label: 'Everyone' }, ...STAGES.map((s) => ({ value: s, label: STAGE_LABEL[s] }))])}
            {select('Segment', segment, setSegment, [{ value: ALL, label: 'All segments' }, ...SEGMENTS.map((s) => ({ value: s, label: s }))])}
            {select('Risk profile', risk, setRisk, [{ value: ALL, label: 'Any risk profile' }, ...RISKS.map((r) => ({ value: r, label: RISK_PROFILE_LABEL[r] }))])}
            {select('Holds a fund', fund, setFund, [{ value: ALL, label: 'Any fund' }, ...funds.map((f) => ({ value: f.id, label: f.name }))])}
          </div>
          <label className="flex items-center justify-between gap-2 text-sm">
            KYC expiring in 60 days
            <Switch size="sm" checked={kycDue} onCheckedChange={setKycDue} />
          </label>
          <div className="border-t pt-3">
            {select('Template', templateId, setTemplateId, EMAIL_TEMPLATES.map((t) => ({ value: t.id, label: t.name })))}
            {template && <p className="mt-1 text-xs text-muted-foreground">{template.description}</p>}
          </div>
          <div className="space-y-2 border-t pt-3 text-sm">
            <label className="flex items-center justify-between gap-2">
              Add the risk disclaimer where needed
              <Switch size="sm" checked={disclaimer} onCheckedChange={setDisclaimer} />
            </label>
            <label className="flex items-center justify-between gap-2">
              Attach each client’s holding statement
              <Switch size="sm" checked={statement} onCheckedChange={setStatement} />
            </label>
            <label className="flex items-center justify-between gap-2">
              Remind me if no reply in 3 days
              <Switch size="sm" checked={remind} onCheckedChange={setRemind} />
            </label>
          </div>
        </div>

        <div className="flex min-h-0 flex-col px-4 py-3 lg:overflow-y-auto">
          <div className="mb-2 flex items-center gap-2">
            <Users className="size-4 text-muted-foreground" />
            <p className="text-sm">
              <span className="font-medium tabular-nums">{chosen.length}</span> of {emails.length} {emails.length === 1 ? 'client' : 'clients'} selected
            </p>
            {emails.some((e) => e.blanks.length) && <p className="ml-auto text-xs text-muted-foreground">Clients without the data this template needs are left out</p>}
          </div>
          {!emails.length ? (
            <div className="rounded-lg border border-dashed px-4 py-10 text-center">
              <p className="text-sm font-medium">No clients match these filters</p>
              <p className="text-xs text-muted-foreground">Widen the stage, segment or fund to build a group.</p>
            </div>
          ) : (
            <ul className="divide-y rounded-lg border">
              {emails.map((e) => {
                const on = isOn(e)
                const open = expanded === e.client.id
                return (
                  <li key={e.client.id} className={cn(!on && 'bg-muted/30')}>
                    <div className="flex items-center gap-2 px-3 py-2">
                      <input type="checkbox" className="size-4 accent-primary" checked={on} onChange={(ev) => toggle(e, ev.target.checked)} aria-label={`Send to ${e.client.name}`} />
                      <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setExpanded(open ? null : e.client.id)} aria-expanded={open}>
                        {open ? <ChevronDown className="size-3.5 shrink-0" /> : <ChevronRight className="size-3.5 shrink-0" />}
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium">{e.client.name}</span>
                            <span className="text-xs text-muted-foreground">{e.client.segment}</span>
                            {e.client.aum > 0 && <span className="text-xs text-muted-foreground tabular-nums">{formatCompactINR(e.client.aum)}</span>}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">{e.subject}</span>
                        </span>
                        {e.blanks.length > 0 && <span className="shrink-0 rounded bg-caution-100 px-1.5 py-px text-xs text-caution-1000">Missing {e.blanks.join(', ').replace(/[[\]]/g, '')}</span>}
                      </button>
                    </div>
                    {open && (
                      <div className="border-t bg-muted/20 px-4 py-3">
                        <p className="text-xs text-muted-foreground">To {e.client.email}</p>
                        <p className="mt-1 text-sm font-medium">{e.subject}</p>
                        <pre className="mt-2 font-sans text-sm whitespace-pre-wrap">{finalBody(e)}</pre>
                        {statement && hasStatement(e.client.id) && <p className="mt-2 text-xs text-muted-foreground">Attached: holding statement</p>}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {tried && issueCount > 0 && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-destructive">
              <ShieldAlert className="size-3.5" /> {issueCount} compliance {issueCount === 1 ? 'issue' : 'issues'} across the selected emails. Turn on the risk disclaimer.
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t px-4 py-2.5">
        <Button onClick={() => void send()} disabled={busy || !chosen.length}>
          <Send /> Send {chosen.length || ''} {chosen.length === 1 ? 'email' : 'emails'}
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          Back to one email
        </Button>
        <p className="ml-auto text-xs text-muted-foreground">Each client gets their own email; no one sees the others.</p>
      </div>
    </>
  )
}
