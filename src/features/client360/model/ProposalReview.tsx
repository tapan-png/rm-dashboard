import { useMemo, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { ArrowLeft, ArrowRight, Download, Loader2, Lock, Plus, RotateCcw, Send, ShieldCheck, Trash2, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { blendText, modelById, sendProposal } from '@/api/customers'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/hooks/useAuth'
import { formatCompactINR } from '@/lib/format'
import { downloadBlob } from '@/lib/pdf'
import { cn } from '@/lib/utils'
import { productName } from '@/mocks/engagement'
import { PRODUCTS } from '@/mocks/products'
import { ACTION_LABEL, type Goal, type ProposalAction, type ProposalBlend, type ProposalActionKind, type ProposalLine } from '@/types/engagement'
import { BUCKET_LABEL, BUCKET_ORDER, type AssetBucket } from '@/types/portfolio'
import type { ClientCtx } from '../Client360'
import { proposalPdf } from './proposalPdf'
import { afterActions, buildActions, capLabel, groupActions, snapshot } from './proposalPlan'

export interface PlanDraft {
  modelId: string
  goalId?: string
  goalIds?: string[]
  blend?: ProposalBlend[]
  lines: ProposalLine[]
  lumpsum: number
  sip: number
  note: string
  differences: string[]
}

const KIND_STYLE: Record<ProposalActionKind, string> = {
  hold: 'bg-muted text-muted-foreground',
  buy: 'bg-positive-100 text-positive-900',
  sell: 'bg-negative-100 text-negative-800',
  switch: 'bg-caution-100 text-caution-1000',
  sip: 'bg-brand-100 text-brand-800',
  stp: 'bg-brand-100 text-brand-800',
  swp: 'bg-brand-100 text-brand-800',
}
const MONTHLY: ProposalActionKind[] = ['sip', 'stp', 'swp']
const FUNDS = PRODUCTS.filter((p) => p.type === 'mf' || p.type === 'sif')
let manualSeq = 0

/**
 * Step two of a model portfolio: the proposal. Today's allocation against the
 * plan's, market caps before and after, and the actions with notes the RM can
 * edit. If anything differs from the model, or the ticket is above the RM's
 * limit, it can only go to the Investment Committee: no download, no app.
 */
export function ProposalReview({ ctx, draft, planIc, goals, onBack, onDone }: { ctx: ClientCtx; draft: PlanDraft; planIc: string[]; goals: Goal[]; onBack: () => void; onDone: () => void }) {
  const { client, portfolio, now } = ctx
  const { profile } = useAuth()
  const first = client.name.split(' ')[0]
  const generated = useMemo(
    () => buildActions({ holdings: portfolio.holdings, lines: draft.lines, lumpsum: draft.lumpsum, sip: draft.sip, goals: draft.goalIds?.length ? goals.filter((g) => draft.goalIds!.includes(g.id)) : draft.goalId ? goals.filter((g) => g.id === draft.goalId) : goals, firstName: first, now }),
    [portfolio.holdings, draft, goals, first, now],
  )
  const auto = useMemo(() => new Map(generated.map((a) => [a.id, a.note])), [generated])
  const [actions, setActions] = useState<ProposalAction[]>(generated)
  const [adding, setAdding] = useState(false)
  const [saving, setSaving] = useState(false)

  const manual = actions.filter((a) => a.manual)
  const ic = [...planIc, ...(manual.length ? [`${manual.length} ${manual.length === 1 ? 'action' : 'actions'} added outside the model’s plan`] : [])]
  const before = useMemo(() => snapshot(portfolio.holdings), [portfolio.holdings])
  const after = useMemo(() => snapshot(afterActions(portfolio.holdings, actions, draft.lumpsum)), [portfolio.holdings, actions, draft.lumpsum])
  const model = modelById(draft.modelId)
  const builtFrom = blendText(client.id, draft.blend)
  const planName = builtFrom ? `Goal plan: ${builtFrom}` : (model?.name ?? '')

  const setNote = (id: string, note: string) => setActions((as) => as.map((a) => (a.id === id ? { ...a, note } : a)))
  const payload = { ...draft, actions, before, after }

  const download = () =>
    downloadBlob(
      proposalPdf({ ref: 'Draft', clientName: client.name, rm: { name: profile.name, designation: profile.designation, arn: profile.arn, euin: profile.euin }, modelName: planName, lumpsum: draft.lumpsum, sip: draft.sip, note: draft.note, before, after, actions }),
      `Model portfolio proposal ${client.name}.pdf`,
    )

  const send = async () => {
    setSaving(true)
    try {
      const p = await sendProposal({ clientId: client.id, ...payload, icReasons: ic.length ? ic : undefined })
      toast.success(ic.length ? `${p.ref} sent to the Investment Committee. You can download it or send it to ${first} once approved.` : `${p.ref} sent. ${first} sees it as “Ready to review” in the app.`)
      onDone()
    } catch {
      toast.error('Couldn’t send the proposal. Try again.')
      setSaving(false)
    }
  }

  const buckets = BUCKET_ORDER.filter((k) => before.buckets[k] || after.buckets[k])
  const caps = ['large', 'mid', 'small', 'us'].filter((k) => before.caps[k] || after.caps[k])

  return (
    <div className="space-y-5">
      <p className="text-xs text-muted-foreground">
        {builtFrom ? (
          <>
            <span className="font-medium text-foreground">Built from:</span> {builtFrom}.
          </>
        ) : (
          <>
            <span className="font-medium text-foreground">Built from:</span> {model?.name ?? 'the model'} for their risk profile.
          </>
        )}
      </p>
      <div className="grid gap-5 md:grid-cols-2">
        <Compare title="Asset allocation" rows={buckets.map((k) => [BUCKET_LABEL[k as AssetBucket], before.buckets[k] ?? 0, after.buckets[k] ?? 0])} />
        <Compare title="Equity by market cap" rows={caps.map((k) => [capLabel(k), before.caps[k] ?? 0, after.caps[k] ?? 0])} empty="No equity yet." />
      </div>
      <p className="-mt-3 text-xs text-muted-foreground">
        Whole net worth today ({formatCompactINR(before.total)}) against once every action has run ({formatCompactINR(after.total)}). Market caps look through funds to their stocks.
      </p>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium">Actions ({actions.length})</h3>
          <Button type="button" size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Plus />
            Add an action
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">Notes are written from their holdings and the plan. Edit any of them; {first} sees them in the app and in the PDF.</p>
        {adding && (
          <AddAction
            held={portfolio.holdings.filter((h) => h.assetClass === 'mf' || h.assetClass === 'sif').map((h) => ({ name: h.name, productId: h.productId, value: h.value }))}
            onCancel={() => setAdding(false)}
            onAdd={(a) => {
              setActions((as) => [...as, a])
              setAdding(false)
            }}
          />
        )}
        <div className="space-y-4">
          {groupActions(actions).map((g) => (
            <div key={g.kind}>
              <h4 className="flex flex-wrap items-baseline gap-2 border-b pb-1.5">
                <span className={cn('rounded px-1.5 py-px text-xs font-medium', KIND_STYLE[g.kind])}>{ACTION_LABEL[g.kind]}</span>
                <span className="text-xs text-muted-foreground">
                  {g.items.length} {g.items.length === 1 ? 'fund' : 'funds'} · {formatCompactINR(g.total)}
                  {MONTHLY.includes(g.kind) ? ' a month' : ''}
                </span>
              </h4>
              <ul className="divide-y divide-dashed">
                {g.items.map((a) => {
                  const edited = !a.manual && auto.get(a.id) !== a.note
                  return (
                    <li key={a.id} className="grid gap-2 py-3 sm:grid-cols-[1fr_7rem]">
                      <div className="min-w-0 space-y-1.5">
                        <p className="text-sm">
                          {a.name}
                          {a.toName && (
                            <>
                              <ArrowRight className="mx-1 inline size-3.5 text-muted-foreground" />
                              {a.toName}
                            </>
                          )}
                          {a.startsOn && <span className="text-muted-foreground"> · from {format(parseISO(a.startsOn), 'MMM yyyy')}</span>}
                          {a.manual && <span className="ml-2 text-xs text-caution-1000">Added by you</span>}
                        </p>
                        <Textarea rows={2} value={a.note} onChange={(e) => setNote(a.id, e.target.value)} className="min-h-0 text-sm" aria-label={`Note for ${ACTION_LABEL[a.kind]} ${a.name}`} />
                        <span className="flex gap-3">
                          {edited && (
                            <button type="button" className="inline-flex items-center gap-1 text-xs text-brand-800 hover:underline" onClick={() => setNote(a.id, auto.get(a.id)!)}>
                              <RotateCcw className="size-3" />
                              Use the suggested note
                            </button>
                          )}
                          {a.manual && (
                            <button type="button" className="inline-flex items-center gap-1 text-xs text-destructive hover:underline" onClick={() => setActions((as) => as.filter((x) => x.id !== a.id))}>
                              <Trash2 className="size-3" />
                              Remove
                            </button>
                          )}
                        </span>
                      </div>
                      <span className="text-right text-sm font-semibold tabular-nums">
                        {formatCompactINR(a.amount)}
                        {MONTHLY.includes(a.kind) && <span className="block text-xs font-normal text-muted-foreground">a month{a.months ? ` × ${a.months}` : ''}</span>}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {ic.length > 0 ? (
        <div className="flex items-start gap-2 rounded-md bg-caution-100 px-3 py-2 text-xs text-caution-1000">
          <Lock className="mt-px size-3.5 shrink-0" />
          <span>
            <b className="font-medium">Goes to the Investment Committee.</b> It differs from the model portfolio or is above your limit, so it can’t be downloaded or sent to {first} until the IC approves: {ic.join('; ')}.
          </span>
        </div>
      ) : (
        <div className="flex items-start gap-2 rounded-md bg-positive-100 px-3 py-2 text-xs text-positive-900">
          <ShieldCheck className="mt-px size-3.5 shrink-0" />
          The model as it is, within your limit: you can download it or send it straight to {first}.
        </div>
      )}

      <DialogFooter className="sm:justify-between">
        <Button type="button" variant="ghost" onClick={onBack}>
          <ArrowLeft />
          Back to the plan
        </Button>
        <div className="flex flex-wrap gap-2">
          {ic.length > 0 ? (
            <Button type="button" onClick={send} disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : <TriangleAlert />}
              Send to Investment Committee
            </Button>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={download}>
                <Download />
                Download PDF
              </Button>
              <Button type="button" onClick={send} disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : <Send />}
                Send to the app
              </Button>
            </>
          )}
        </div>
      </DialogFooter>
    </div>
  )
}

function Compare({ title, rows, empty }: { title: string; rows: [string, number, number][]; empty?: string }) {
  return (
    <div>
      <h3 className="mb-1 text-sm font-medium">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              <th className="py-1.5 text-left font-medium" />
              <th className="py-1.5 text-right font-medium">Today</th>
              <th className="py-1.5 text-right font-medium">Proposed</th>
              <th className="py-1.5 text-right font-medium">Change</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, a, b]) => {
              const d = b - a
              return (
                <tr key={label} className="border-b border-dashed last:border-0">
                  <td className="py-1.5">{label}</td>
                  <td className="py-1.5 text-right tabular-nums">{a.toFixed(1)}%</td>
                  <td className="py-1.5 text-right font-medium tabular-nums">{b.toFixed(1)}%</td>
                  <td className={cn('py-1.5 text-right tabular-nums', Math.abs(d) < 0.05 ? 'text-muted-foreground' : d > 0 ? 'text-positive-800' : 'text-negative-800')}>
                    {Math.abs(d) < 0.05 ? '–' : `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)} pts`}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </div>
  )
}

/** An action the RM adds by hand: any kind, on a fund they hold or one from the shelf */
function AddAction({ held, onAdd, onCancel }: { held: { name: string; productId?: string; value: number }[]; onAdd: (a: ProposalAction) => void; onCancel: () => void }) {
  const [kind, setKind] = useState<ProposalActionKind>('stp')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState(0)
  const [months, setMonths] = useState(12)
  const [note, setNote] = useState('')
  const needsTo = kind === 'switch' || kind === 'stp'
  const monthly = MONTHLY.includes(kind)
  // Hold, sell, switch, STP and SWP work on what they have; buy and SIP on the shelf
  const fromOptions = ['buy', 'sip'].includes(kind) ? FUNDS.map((p) => ({ key: p.id, name: p.name, productId: p.id })) : [...held.map((h, i) => ({ key: `h${i}`, name: h.name, productId: h.productId })), ...FUNDS.filter((p) => !held.some((h) => h.productId === p.id)).map((p) => ({ key: p.id, name: p.name, productId: p.id }))]
  const fromItem = fromOptions.find((o) => o.key === from)
  const valid = !!fromItem && amount > 0 && (!needsTo || !!to)

  return (
    <div className="space-y-2 rounded-lg bg-muted/50 p-3">
      <div className="grid gap-2 sm:grid-cols-[8rem_1fr_1fr]">
        <Select value={kind} onValueChange={(v) => setKind(v as ProposalActionKind)}>
          <SelectTrigger size="sm" className="w-full bg-card" aria-label="Action">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(ACTION_LABEL) as ProposalActionKind[]).map((k) => (
              <SelectItem key={k} value={k}>
                {ACTION_LABEL[k]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={from} onValueChange={setFrom}>
          <SelectTrigger size="sm" className="w-full bg-card" aria-label="Fund">
            <SelectValue placeholder={needsTo ? 'From' : 'Fund'} />
          </SelectTrigger>
          <SelectContent>
            {fromOptions.map((o) => (
              <SelectItem key={o.key} value={o.key}>
                {o.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {needsTo ? (
          <Select value={to} onValueChange={setTo}>
            <SelectTrigger size="sm" className="w-full bg-card" aria-label="Into">
              <SelectValue placeholder="Into" />
            </SelectTrigger>
            <SelectContent>
              {FUNDS.filter((p) => p.id !== fromItem?.productId).map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input type="number" inputMode="numeric" min={0} step={1000} value={amount || ''} onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))} placeholder={monthly ? 'Amount a month' : 'Amount'} className="h-8 w-40 bg-card tabular-nums" aria-label="Amount" />
        {monthly && (
          <>
            <span className="text-xs text-muted-foreground">for</span>
            <Input type="number" min={1} max={360} value={months} onChange={(e) => setMonths(Math.max(1, Number(e.target.value) || 1))} className="h-8 w-20 bg-card tabular-nums" aria-label="Months" />
            <span className="text-xs text-muted-foreground">months</span>
          </>
        )}
        <span className="text-xs text-muted-foreground">{amount ? formatCompactINR(amount) : ''}</span>
      </div>
      <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why, in a line the client will read" className="bg-card text-sm" />
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={!valid}
          onClick={() =>
            onAdd({
              id: `m-${manualSeq++}`,
              kind,
              name: fromItem!.name,
              productId: fromItem!.productId,
              toName: needsTo ? productName(to) : undefined,
              toProductId: needsTo ? to : undefined,
              amount,
              months: monthly ? months : undefined,
              note: note.trim() || `${ACTION_LABEL[kind]} added by the RM.`,
              manual: true,
            })
          }
        >
          Add
        </Button>
      </div>
      <p className="text-xs text-caution-1000">Actions you add aren’t part of the model, so the proposal goes to the Investment Committee.</p>
    </div>
  )
}
