import { useState, type ClipboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { ArrowLeft, ArrowRight, Ban, Check, Info, Loader2, Search, Send, Smartphone, TriangleAlert, X } from 'lucide-react'
import { toast } from 'sonner'
import { createBulkOrder, holdingOf, type NewOrder } from '@/api/orders'
import { DayOfMonthPicker } from './DayOfMonthPicker'
import { firstRunDate, lastRunDate } from './runDates'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { checkClient, type ClientCheck } from '@/features/actions/suitability'
import { CLIENTS } from '@/mocks/clients'
import { PRODUCTS } from '@/mocks/products'
import { formatCompactINR, formatINR, formatNumber, ordinal } from '@/lib/format'
import { cn } from '@/lib/utils'
import { RISK_PROFILE_LABEL, type Client, type RiskProfile, type Segment } from '@/types/client'
import { PRODUCT_TYPE_LABEL, type Product, type ProductType } from '@/types/product'
import { APPROVAL_DAYS, ORDER_TYPE_LABEL } from '@/types/order'

type BulkType = 'lumpsum' | 'sip' | 'stp' | 'swp' | 'switch' | 'interest'

/** Types that move money out of a fund they already hold */
const FROM_HOLDING: BulkType[] = ['switch', 'stp', 'swp']
/** Types that run every month */
const MONTHLY: BulkType[] = ['sip', 'stp', 'swp']
/** Types that move money into a second fund */
const INTO: BulkType[] = ['switch', 'stp']
/** 'each': the RM types every client's amount; the others are rules with optional per-row overrides */
type AmountMode = 'same' | 'pct' | 'holding' | 'each'

const STEPS = ['Clients', 'What to send', 'Amounts', 'Review and send']
const TYPE_ORDER: ProductType[] = ['mf', 'sif', 'pms', 'private', 'cat3']
/** Types that need a set number of monthly runs; SIPs may also run until cancelled */
const NEEDS_INSTALMENTS: BulkType[] = ['stp', 'swp']
const MAX_INSTALMENTS = 360
const defaultInstalments = (t: BulkType) => (NEEDS_INSTALMENTS.includes(t) ? '12' : '')
const TOGGLE_ON = 'data-[state=on]:border-primary data-[state=on]:bg-brand-50 data-[state=on]:text-brand-800'
const VIEW_TONE = { positive: 'bg-success-muted text-positive-900', neutral: 'bg-muted text-muted-foreground', negative: 'bg-destructive/10 text-destructive' }

/** Order types each product allows. PMS and AIFs can't be bought from the app, so they get an interest check. */
const typesFor = (p: Product): BulkType[] => (p.type === 'mf' ? ['lumpsum', 'sip', 'stp', 'swp', 'switch'] : p.type === 'sif' ? ['lumpsum'] : ['interest'])

const product = (id: string) => PRODUCTS.find((p) => p.id === id)

/** Smallest amount allowed per client (a month for SIPs, STPs and SWPs) */
const minFor = (p: Product, t: BulkType) => (t === 'sip' ? (p.minSip ?? 500) : t === 'stp' || t === 'swp' ? 1000 : p.minInvestment)

/** Why this client's amount won't do, or undefined when it's fine */
function amountProblem(p: Product, t: BulkType, amount: number, holding: number): string | undefined {
  if (FROM_HOLDING.includes(t) && holding <= 0) return 'Doesn’t hold this fund'
  if (amount <= 0) return 'Enter an amount'
  const min = minFor(p, t)
  if (amount < min) return `Below the ${formatCompactINR(min)} minimum`
  if (FROM_HOLDING.includes(t) && amount > holding) return `More than the ${formatCompactINR(holding)} held`
  return undefined
}

/**
 * One product to many clients. Four steps: clients, then the product and
 * order type, amounts, then a review that runs each client's checks before sending.
 */
export function BulkOrderForm({
  initialProductId,
  initialClientIds = [],
  initialType,
}: {
  initialProductId?: string
  initialClientIds?: string[]
  /** Order type to start on once a product that allows it is picked, e.g. "sip" from a client's SIPs */
  initialType?: string
}) {
  const preferred = (p: Product): BulkType => (typesFor(p) as string[]).includes(initialType ?? '') ? (initialType as BulkType) : typesFor(p)[0]
  const navigate = useNavigate()
  const start = initialProductId && product(initialProductId) ? initialProductId : ''
  const [step, setStep] = useState(0)
  const [productId, setProductId] = useState(start)
  const [type, setType] = useState<BulkType>(start ? preferred(product(start)!) : 'lumpsum')
  const [toProductId, setToProductId] = useState('')
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialClientIds))
  const [mode, setMode] = useState<AmountMode>('same')
  const [same, setSame] = useState(0)
  const [pct, setPct] = useState(2)
  const [overrides, setOverrides] = useState<Record<string, number>>({})
  /** Amounts typed in "Different for each client"; kept when the RM tries a rule and comes back */
  const [each, setEach] = useState<Record<string, number>>({})
  const [sipDay, setSipDay] = useState(5)
  /** Kept as typed so the field can be cleared; parsed below */
  const [instalmentsText, setInstalmentsText] = useState(() => defaultInstalments(type))
  const [included, setIncluded] = useState<Record<string, boolean>>({})
  const [note, setNote] = useState('')
  const [title, setTitle] = useState('')
  const [sending, setSending] = useState(false)

  const p = productId ? product(productId) : undefined
  const to = toProductId ? product(toProductId) : undefined

  const pickProduct = (id: string) => {
    const next = product(id)!
    setProductId(id)
    setType(preferred(next))
    setToProductId('')
    // Clients already chosen (from the URL or an earlier visit to the Clients step) stay chosen
    setOverrides({})
    setEach({})
    setMode('same')
    setSame(next.type === 'mf' ? 0 : next.minInvestment)
    setInstalmentsText(defaultInstalments(preferred(next)))
  }
  const pickType = (t: BulkType) => {
    setType(t)
    // Clients already chosen stay chosen; the review step re-runs each client's checks
    setOverrides({})
    setEach({})
    setMode(FROM_HOLDING.includes(t) ? 'holding' : 'same')
    setPct(t === 'switch' ? 100 : t === 'stp' || t === 'swp' ? 5 : 2)
    if (!INTO.includes(t)) setToProductId('')
    setInstalmentsText(defaultInstalments(t))
  }

  const defaultAmount = (c: Client) => {
    if (mode === 'same') return same
    if (mode === 'holding') return Math.round((holdingOf(c.id, productId) * pct) / 100 / 1000) * 1000
    return Math.round((c.aum * pct) / 100 / 1000) * 1000
  }
  const amountOf = (c: Client) => (mode === 'each' ? (each[c.id] ?? 0) : (overrides[c.id] ?? defaultAmount(c)))

  const changeMode = (m: AmountMode) => {
    // Every client starts from what the previous rule gave them; amounts already typed (not blank) stay
    if (m === 'each') setEach((e) => Object.fromEntries(chosen.map((c) => [c.id, e[c.id] || amountOf(c)])))
    setMode(m)
  }

  const chosen = CLIENTS.filter((c) => selected.has(c.id))
  const monthly = MONTHLY.includes(type)
  const instalmentsError = monthly ? instalmentsProblem(instalmentsText, NEEDS_INSTALMENTS.includes(type)) : undefined
  /** Monthly runs, when set and valid */
  const instalments = monthly && !instalmentsError && instalmentsText.trim() ? Number(instalmentsText) : undefined

  const checks = new Map<string, ClientCheck>()
  if (p && (!INTO.includes(type) || to)) for (const c of chosen) checks.set(c.id, checkClient(c, p, amountOf(c), type, holdingOf(c.id, p.id), INTO.includes(type) ? to : undefined))

  /** Blocked clients never go; others go unless the RM unticks them. Risk mismatches start unticked. */
  const isIn = (c: Client) => {
    const ch = checks.get(c.id)
    if (!ch || ch.block.length) return false
    return included[c.id] ?? !ch.riskMismatch
  }
  const sendList = chosen.filter(isIn)
  const total = sendList.reduce((s, c) => s + amountOf(c), 0)

  /** In "Different for each client" every typed amount must be valid; clients who don't hold the fund are left out at review */
  const eachErrors =
    p && mode === 'each' ? chosen.filter((c) => !(FROM_HOLDING.includes(type) && holdingOf(c.id, p.id) <= 0) && amountProblem(p, type, amountOf(c), holdingOf(c.id, p.id))).length : 0
  const canNext =
    step === 0
      ? selected.size > 0
      : step === 1
        ? !!p && (!INTO.includes(type) || !!to)
        : step === 2
          ? (mode === 'each' ? eachErrors === 0 && chosen.some((c) => amountOf(c) > 0) : chosen.every((c) => amountOf(c) > 0)) && !instalmentsError
          : sendList.length > 0

  const goNext = () => {
    if (step === 2) {
      setTitle((t) => t || defaultTitle(p!, type, to))
      setNote((n) => n || defaultNote(p!, type, to))
    }
    setStep((s) => s + 1)
  }

  const send = async () => {
    if (!p) return
    setSending(true)
    try {
      const items: NewOrder[] = sendList.map((c) => ({
        clientId: c.id,
        productId: p.id,
        toProductId: INTO.includes(type) ? toProductId : undefined,
        type,
        amount: amountOf(c),
        sipDay: monthly ? sipDay : undefined,
        instalments,
        note: note.trim() || undefined,
      }))
      const batch = await createBulkOrder({ title: title.trim() || defaultTitle(p, type, to), productId: p.id, toProductId: INTO.includes(type) ? toProductId : undefined, type, note: note.trim() || undefined }, items)
      toast.success(`Sent to ${items.length} clients’ apps. Track approvals in the order book.`)
      navigate(`/orders/book?batch=${batch.id}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Couldn’t send the bulk order.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="rounded-lg border bg-card">
      {/* Steps */}
      <ol className="flex flex-wrap gap-x-6 gap-y-2 border-b px-5 py-3">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              disabled={i > step}
              onClick={() => setStep(i)}
              className={cn('flex items-center gap-2 text-sm', i === step ? 'font-medium text-foreground' : 'text-muted-foreground', i < step && 'hover:text-foreground')}
            >
              <span
                className={cn(
                  'flex size-6 items-center justify-center rounded-full text-xs tabular-nums',
                  i < step ? 'bg-positive-700 text-primary-foreground' : i === step ? 'bg-primary text-primary-foreground' : 'border',
                )}
              >
                {i < step ? <Check className="size-3.5" /> : i + 1}
              </span>
              {s}
            </button>
          </li>
        ))}
      </ol>

      <div className="space-y-5 p-5">
        {step === 0 && <StepClients product={p} type={type} selected={selected} setSelected={setSelected} />}
        {step === 1 && (
          <StepProduct
            p={p}
            to={to}
            type={type}
            onProduct={pickProduct}
            onType={pickType}
            onTo={setToProductId}
            onQuick={(id, t) => {
              pickProduct(id)
              pickType(t)
            }}
          />
        )}
        {step === 2 && p && (
          <StepAmounts
            product={p}
            type={type}
            clients={chosen}
            mode={mode}
            setMode={changeMode}
            same={same}
            setSame={setSame}
            pct={pct}
            setPct={setPct}
            sipDay={sipDay}
            setSipDay={setSipDay}
            instalmentsText={instalmentsText}
            setInstalmentsText={setInstalmentsText}
            instalmentsError={instalmentsError}
            instalments={instalments}
            amountOf={amountOf}
            setAmount={(id, v) => (mode === 'each' ? setEach((e) => ({ ...e, [id]: v })) : setOverrides((o) => ({ ...o, [id]: v })))}
            setEach={setEach}
            eachErrors={eachErrors}
          />
        )}
        {step === 3 && p && (
          <StepReview
            product={p}
            to={to}
            type={type}
            clients={chosen}
            checks={checks}
            amountOf={amountOf}
            isIn={isIn}
            setIncluded={(id, v) => setIncluded((x) => ({ ...x, [id]: v }))}
            title={title}
            setTitle={setTitle}
            note={note}
            setNote={setNote}
            sipDay={sipDay}
            instalments={instalments}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t px-5 py-3">
        {step > 0 && (
          <Button variant="ghost" onClick={() => setStep((s) => s - 1)}>
            <ArrowLeft />
            Back
          </Button>
        )}
        <span className="ml-auto text-sm text-muted-foreground tabular-nums">
          {`${selected.size} selected`}
          {step === 3 && ` · ${sendList.length} will get it · ${formatCompactINR(total)}${MONTHLY.includes(type) ? ` a month${instalments ? ` × ${instalments}` : ''}` : ''}`}
        </span>
        {step < 3 ? (
          <Button onClick={goNext} disabled={!canNext}>
            Next
            <ArrowRight />
          </Button>
        ) : (
          <Button onClick={send} disabled={!canNext || sending}>
            {sending ? <Loader2 className="animate-spin" /> : <Send />}
            Send to {sendList.length} {sendList.length === 1 ? 'client' : 'clients'}
          </Button>
        )}
      </div>
    </div>
  )
}

/** Why the typed number of instalments won't do, or undefined when it's fine. */
function instalmentsProblem(text: string, required: boolean): string | undefined {
  const t = text.trim()
  if (!t) return required ? 'Enter how many months it runs.' : undefined
  if (!/^\d+$/.test(t)) return 'Use a whole number of months.'
  const n = Number(t)
  if (n < 1 || n > MAX_INSTALMENTS) return `Between 1 and ${MAX_INSTALMENTS} months.`
  return undefined
}

function defaultTitle(p: Product, type: BulkType, to?: Product) {
  const d = format(new Date(), 'd MMM')
  if (type === 'switch' && to) return `Switch ${p.name} to ${to.name} · ${d}`
  if (type === 'stp' && to) return `STP ${p.name} to ${to.name} · ${d}`
  if (type === 'swp') return `SWP from ${p.name} · ${d}`
  if (type === 'interest') return `${p.name}: interest · ${d}`
  return `${p.name} · ${ORDER_TYPE_LABEL[type].toLowerCase()} · ${d}`
}

function defaultNote(p: Product, type: BulkType, to?: Product) {
  if (type === 'switch' && to) return `Our research team has a better view of ${to.name} than ${p.name} right now. I’d suggest moving this money across. Approve in the app if you agree.`
  if (type === 'interest') return `${p.name} is open for investment. It may suit your portfolio. Let me know if you’d like to know more.`
  if (type === 'sip') return `Starting a monthly SIP in ${p.name} keeps you investing steadily. Approve in the app to set it up.`
  if (type === 'stp' && to) return `A monthly transfer from ${p.name} into ${to.name} puts this money into equity gradually instead of all at once. Approve in the app to set it up.`
  if (type === 'swp') return `A monthly withdrawal from ${p.name} gives you a regular income from your investment. Approve in the app to set it up.`
  return `${p.name} fits what we’ve discussed for your portfolio. Approve in the app to invest.`
}

/* ---------- Step 2 ---------- */

function StepProduct({
  p,
  to,
  type,
  onProduct,
  onType,
  onTo,
  onQuick,
}: {
  p?: Product
  to?: Product
  type: BulkType
  onProduct: (id: string) => void
  onType: (t: BulkType) => void
  onTo: (id: string) => void
  onQuick: (id: string, t: BulkType) => void
}) {
  // Starting points from Research's house view
  const quick = [
    ...PRODUCTS.filter((x) => x.type === 'mf' && x.houseView === 'negative').map((x) => ({
      id: x.id,
      t: 'switch' as BulkType,
      label: `Switch holders out of ${x.name}`,
      sub: `House view turned negative · ${CLIENTS.filter((c) => holdingOf(c.id, x.id) > 0).length} clients hold it`,
    })),
    ...PRODUCTS.filter((x) => (x.type === 'mf' || x.type === 'sif') && x.houseView === 'positive' && x.risk !== 'very-high')
      .slice(0, 2)
      .map((x) => ({ id: x.id, t: 'lumpsum' as BulkType, label: `Suggest ${x.name}`, sub: `House view positive · ${PRODUCT_TYPE_LABEL[x.type].short}, ${x.category.toLowerCase()}` })),
    ...PRODUCTS.filter((x) => x.privateDetails?.status === 'closing-soon' || (x.type === 'private' && x.houseView === 'positive'))
      .slice(0, 1)
      .map((x) => ({ id: x.id, t: 'interest' as BulkType, label: `Check interest in ${x.name}`, sub: 'Private fund · for accredited and ₹1 Cr+ clients' })),
  ]
  return (
    <div className="grid gap-5">
      {!p && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Quick starts</p>
          <div className="grid gap-2 md:grid-cols-2">
            {quick.map((q) => (
              <button
                key={q.id + q.t}
                type="button"
                onClick={() => onQuick(q.id, q.t)}
                className="flex items-start gap-2 rounded-lg border p-3 text-left hover:border-brand-300 hover:bg-brand-50/60"
              >
                <ArrowRight className="mt-0.5 size-4 shrink-0 text-brand-700" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{q.label}</span>
                  <span className="block text-xs text-muted-foreground">{q.sub}</span>
                </span>
              </button>
            ))}
          </div>
          <p className="pt-2 text-sm font-medium">Or pick any product</p>
        </div>
      )}
      <div className="max-w-2xl space-y-1.5">
        <Label>{type === 'switch' ? 'Switch out of' : type === 'stp' ? 'Transfer from' : type === 'swp' ? 'Withdraw from' : 'Product'}</Label>
        <Select value={p?.id ?? ''} onValueChange={onProduct}>
          <SelectTrigger className="w-full" aria-label="Product">
            <SelectValue placeholder="Pick a fund or strategy" />
          </SelectTrigger>
          <SelectContent className="max-h-80">
            {TYPE_ORDER.map((t) => (
              <SelectGroup key={t}>
                <SelectLabel>{PRODUCT_TYPE_LABEL[t].long}</SelectLabel>
                {PRODUCTS.filter((x) => x.type === t).map((x) => (
                  <SelectItem key={x.id} value={x.id}>
                    {x.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
        {p && (
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Badge className={cn('text-xs', VIEW_TONE[p.houseView])}>House view: {p.houseView}</Badge>
            {p.category} · Minimum {formatCompactINR(p.minInvestment)}
            {p.minSip ? ` · SIP from ${formatCompactINR(p.minSip)}` : ''}
          </p>
        )}
      </div>

      {p && (
        <div className="max-w-2xl space-y-1.5">
          <Label>Order type</Label>
          <ToggleGroup type="single" variant="outline" spacing={0} value={type} onValueChange={(v) => v && onType(v as BulkType)} className="w-full">
            {typesFor(p).map((t) => (
              <ToggleGroupItem key={t} value={t} className={cn('flex-1', TOGGLE_ON)}>
                {t === 'switch' ? 'Switch out' : t === 'sip' ? 'SIP' : ORDER_TYPE_LABEL[t]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {(type === 'stp' || type === 'swp') && (
            <p className="flex gap-1.5 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              {type === 'stp'
                ? 'Systematic transfer: a set amount moves each month from this fund into another fund of the same fund house. Clients must hold this fund.'
                : 'Systematic withdrawal: a set amount is paid out to the client’s bank each month from this fund. Clients must hold it.'}
            </p>
          )}
          {type === 'interest' && (
            <p className="flex gap-1.5 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              {PRODUCT_TYPE_LABEL[p.type].plural} can’t be bought in the app. Clients get a note and tell you if they’re interested; you then start the paperwork.
            </p>
          )}
        </div>
      )}

      {p && INTO.includes(type) && (
        <div className="max-w-2xl space-y-1.5">
          <Label>{type === 'stp' ? 'Transfer into (same fund house)' : 'Switch into'}</Label>
          <Select value={to?.id ?? ''} onValueChange={onTo}>
            <SelectTrigger className="w-full" aria-label="Switch into">
              <SelectValue placeholder="Pick the fund to move into" />
            </SelectTrigger>
            <SelectContent className="max-h-80">
              {PRODUCTS.filter((x) => x.type === 'mf' && x.id !== p.id && (type !== 'stp' || x.house === p.house))
                .sort((a, b) => Number(b.house === p.house) - Number(a.house === p.house))
                .map((x) => (
                  <SelectItem key={x.id} value={x.id}>
                    {x.name}
                    {x.house === p.house ? ' · same fund house' : ''}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          {type === 'stp' && PRODUCTS.filter((x) => x.type === 'mf' && x.id !== p.id && x.house === p.house).length === 0 && (
            <p className="text-xs text-caution-1000">{p.house} has no other fund on the shelf to transfer into.</p>
          )}
          {type === 'switch' && to && to.house !== p.house && (
            <p className="flex gap-1.5 text-xs text-caution-1000">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
              Different fund houses, so this goes as a redemption and a fresh purchase. Exit load and capital gains tax may apply.
            </p>
          )}
          {type === 'switch' && to && to.house === p.house && <p className="text-xs text-muted-foreground">Same fund house: a direct switch. Capital gains tax may still apply on the units sold.</p>}
        </div>
      )}
    </div>
  )
}

/* ---------- Step 1 ---------- */

function StepClients({
  product,
  type,
  selected,
  setSelected,
}: {
  /** Set when the RM comes back to this step after picking what to send */
  product?: Product
  type: BulkType
  selected: Set<string>
  setSelected: (s: Set<string>) => void
}) {
  const [q, setQ] = useState('')
  const [risk, setRisk] = useState<RiskProfile | 'all'>('all')
  const [segment, setSegment] = useState<Segment | 'all'>('all')
  const [holds, setHolds] = useState<'any' | 'yes' | 'no'>(product && FROM_HOLDING.includes(type) ? 'yes' : 'any')
  const [accredited, setAccredited] = useState(false)

  const pool = CLIENTS.filter((c) => (product && type === 'interest') || c.stage === 'client')
  const list = pool.filter((c) => {
    const h = product ? holdingOf(c.id, product.id) : 0
    const needle = q.trim().toLowerCase()
    return (
      (!needle || c.name.toLowerCase().includes(needle) || c.city.toLowerCase().includes(needle) || c.mobile.includes(needle)) &&
      (risk === 'all' || c.riskProfile === risk) &&
      (segment === 'all' || c.segment === segment) &&
      (!product || holds === 'any' || (holds === 'yes' ? h > 0 : h === 0)) &&
      (!accredited || c.accredited)
    )
  })
  const allOn = list.length > 0 && list.every((c) => selected.has(c.id))
  const toggleAll = () => {
    const next = new Set(selected)
    list.forEach((c) => (allOn ? next.delete(c.id) : next.add(c.id)))
    setSelected(next)
  }
  const toggle = (id: string) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelected(next)
  }
  const holders = product ? pool.filter((c) => holdingOf(c.id, product.id) > 0).length : 0
  const picked = CLIENTS.filter((c) => selected.has(c.id))

  return (
    <div className="space-y-3">
      {picked.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Selected clients">
          {picked.map((c) => (
            <Badge key={c.id} className="gap-1 bg-brand-100 py-0.5 pr-1 pl-2 text-xs text-brand-800">
              {c.name}
              <button
                type="button"
                onClick={() => toggle(c.id)}
                aria-label={`Remove ${c.name}`}
                className="rounded-full p-0.5 hover:bg-brand-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
          {picked.length >= 2 && (
            <Button variant="link" size="sm" className="h-auto px-1 text-xs" onClick={() => setSelected(new Set())}>
              Clear all
            </Button>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, city or phone" className="pl-8" aria-label="Search clients" />
        </div>
        <Select value={risk} onValueChange={(v) => setRisk(v as RiskProfile | 'all')}>
          <SelectTrigger className="w-40" aria-label="Risk profile">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any risk profile</SelectItem>
            {(['conservative', 'moderate', 'aggressive'] as RiskProfile[]).map((r) => (
              <SelectItem key={r} value={r}>
                {RISK_PROFILE_LABEL[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={segment} onValueChange={(v) => setSegment(v as Segment | 'all')}>
          <SelectTrigger className="w-36" aria-label="Segment">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any segment</SelectItem>
            {(['UHNI', 'HNI', 'Emerging'] as Segment[]).map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {product && (product.type === 'mf' || product.type === 'sif') ? (
          <Select value={holds} onValueChange={(v) => setHolds(v as 'any' | 'yes' | 'no')} disabled={FROM_HOLDING.includes(type)}>
            <SelectTrigger className="w-52" aria-label="Holds this fund">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Holds it or not</SelectItem>
              <SelectItem value="yes">Holds this fund ({holders})</SelectItem>
              <SelectItem value="no">Doesn’t hold it yet</SelectItem>
            </SelectContent>
          </Select>
        ) : (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-primary" checked={accredited} onChange={(e) => setAccredited(e.target.checked)} />
            Accredited only
          </label>
        )}
      </div>

      <div className="max-h-[26rem] overflow-y-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-[1] bg-muted text-xs text-muted-foreground">
            <tr>
              <th className="w-10 px-3 py-2 text-left">
                <input type="checkbox" className="size-4 accent-primary" checked={allOn} onChange={toggleAll} aria-label="Select all shown" />
              </th>
              <th className="px-3 py-2 text-left font-medium">Client</th>
              <th className="px-3 py-2 text-left font-medium">Profile</th>
              <th className="px-3 py-2 text-right font-medium">With Billions</th>
              {product && <th className="px-3 py-2 text-right font-medium">In this fund</th>}
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr>
                <td colSpan={product ? 5 : 4} className="px-3 py-8 text-center text-muted-foreground">
                  No clients match these filters.
                </td>
              </tr>
            )}
            {list.map((c) => {
              const h = product ? holdingOf(c.id, product.id) : 0
              return (
                <tr key={c.id} className={cn('cursor-pointer border-t hover:bg-muted/50', selected.has(c.id) && 'bg-brand-50/60')} onClick={() => toggle(c.id)}>
                  <td className="px-3 py-2">
                    <input type="checkbox" className="size-4 accent-primary" checked={selected.has(c.id)} onChange={() => toggle(c.id)} onClick={(e) => e.stopPropagation()} aria-label={`Select ${c.name}`} />
                  </td>
                  <td className="px-3 py-2">
                    <span className="font-medium">{c.name}</span>
                    {c.stage === 'lead' && (
                      <Badge variant="outline" className="ml-2 text-xs">
                        Lead
                      </Badge>
                    )}
                    <span className="block text-xs text-muted-foreground">{c.city}</span>
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {c.segment} · {RISK_PROFILE_LABEL[c.riskProfile]}
                    {c.accredited ? ' · Accredited' : ''}
                    {c.kyc !== 'verified' && <span className="block text-caution-1000">KYC {c.kyc}</span>}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{c.aum ? formatCompactINR(c.aum) : '–'}</td>
                  {product && <td className="px-3 py-2 text-right tabular-nums">{h ? formatCompactINR(h) : <span className="text-muted-foreground">–</span>}</td>}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        {list.length} shown{product && type === 'interest' ? '.' : '. Leads aren’t listed: they need an account before they can transact.'} Next, pick what to send; each client’s checks run on the review step.
      </p>
    </div>
  )
}

/* ---------- Step 3 ---------- */

function AmountInput({
  value,
  onChange,
  label,
  className,
  invalid,
  describedBy,
  disabled,
  onPaste,
}: {
  value: number
  onChange: (v: number) => void
  label: string
  className?: string
  invalid?: boolean
  describedBy?: string
  disabled?: boolean
  onPaste?: (e: ClipboardEvent<HTMLInputElement>) => void
}) {
  return (
    <div className={cn('relative', className)}>
      <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
      <Input
        inputMode="numeric"
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        className="pl-6 text-right tabular-nums"
        value={value ? formatNumber(value) : ''}
        onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '')) || 0)}
        onPaste={onPaste}
      />
    </div>
  )
}

/** Numbers from a pasted column (one per line, or tab-separated from a sheet). "₹1,00,000.50" reads as 100001. */
function parsePastedAmounts(text: string): number[] {
  return text
    .split(/[\r\n\t]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => Math.round(Number(s.replace(/[^\d.]/g, '')) || 0))
}

function StepAmounts({
  product,
  type,
  clients,
  mode,
  setMode,
  same,
  setSame,
  pct,
  setPct,
  sipDay,
  setSipDay,
  instalmentsText,
  setInstalmentsText,
  instalmentsError,
  instalments,
  amountOf,
  setAmount,
  setEach,
  eachErrors,
}: {
  product: Product
  type: BulkType
  clients: Client[]
  mode: AmountMode
  setMode: (m: AmountMode) => void
  same: number
  setSame: (n: number) => void
  pct: number
  setPct: (n: number) => void
  sipDay: number
  setSipDay: (n: number) => void
  instalmentsText: string
  setInstalmentsText: (s: string) => void
  instalmentsError?: string
  instalments?: number
  amountOf: (c: Client) => number
  setAmount: (id: string, v: number) => void
  setEach: (fn: (e: Record<string, number>) => Record<string, number>) => void
  eachErrors: number
}) {
  const monthly = MONTHLY.includes(type)
  const required = NEEDS_INSTALMENTS.includes(type)
  const perClient = mode === 'each'
  const held = (c: Client) => holdingOf(c.id, product.id)
  /** Clients who can't take this order at all (e.g. a switch from a fund they don't hold); left out at review */
  const cantTake = (c: Client) => FROM_HOLDING.includes(type) && held(c) <= 0
  /** STPs and SWPs can't move out more than the client holds */
  const overHolding = (c: Client) => required && !!instalments && amountOf(c) * instalments > held(c)
  const overCount = clients.filter(overHolding).length
  const modes: [AmountMode, string][] = [
    ...(FROM_HOLDING.includes(type)
      ? ([
          ['holding', type === 'switch' ? '% of what they hold' : 'Monthly % of their holding'],
          ['same', 'Same amount for all'],
        ] as [AmountMode, string][])
      : ([
          ['same', 'Same amount for all'],
          ['pct', '% of their assets'],
        ] as [AmountMode, string][])),
    ['each', 'Different for each client'],
  ]
  const min = minFor(product, type)
  const takers = clients.filter((c) => !cantTake(c))
  const valid = takers.filter((c) => !amountProblem(product, type, amountOf(c), held(c)))
  const total = valid.reduce((s, c) => s + amountOf(c), 0)
  const first = takers.find((c) => amountOf(c) > 0)
  const blank = takers.filter((c) => amountOf(c) <= 0).length
  const toFix = eachErrors - blank

  const fill = (fn: (c: Client) => number) => setEach((e) => ({ ...e, ...Object.fromEntries(takers.map((c) => [c.id, fn(c)])) }))
  const onPaste = (from: Client) => (e: ClipboardEvent<HTMLInputElement>) => {
    const nums = parsePastedAmounts(e.clipboardData.getData('text'))
    // A single number pastes as usual into this field
    if (nums.length < 2) return
    e.preventDefault()
    const rows = takers.slice(Math.max(0, takers.indexOf(from)))
    const used = Math.min(rows.length, nums.length)
    setEach((prev) => ({ ...prev, ...Object.fromEntries(rows.slice(0, used).map((c, i) => [c.id, nums[i]])) }))
    toast.success(`Filled ${used} ${used === 1 ? 'amount' : 'amounts'} from the clipboard${nums.length > used ? `; ${nums.length - used} extra ignored` : ''}.`)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-4">
        <div className="space-y-1.5">
          <Label>{MONTHLY.includes(type) ? 'Monthly amount' : type === 'interest' ? 'Proposed ticket' : 'Amount'}</Label>
          <ToggleGroup type="single" variant="outline" spacing={0} value={mode} onValueChange={(v) => v && setMode(v as AmountMode)}>
            {modes.map(([m, l]) => (
              <ToggleGroupItem key={m} value={m} className={cn('px-3 text-xs', TOGGLE_ON)}>
                {l}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        {mode === 'same' ? (
          <AmountInput value={same} onChange={setSame} label="Amount for every client" className="w-44" />
        ) : mode === 'each' ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" disabled={!first} onClick={() => first && fill(() => amountOf(first))}>
              Copy first amount to all
            </Button>
            <Button variant="outline" size="sm" onClick={() => fill((c) => Math.round(amountOf(c) / 1000) * 1000)}>
              Round to nearest ₹1,000
            </Button>
            <Button variant="ghost" size="sm" onClick={() => fill(() => 0)}>
              Clear all
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Input type="number" min={1} max={100} step={0.5} value={pct} onChange={(e) => setPct(Math.min(100, Math.max(0, Number(e.target.value))))} className="w-24 text-right tabular-nums" aria-label="Percentage" />
            <span className="text-sm text-muted-foreground">%{mode === 'pct' ? ' of each client’s assets with Billions' : ' of their holding'}</span>
          </div>
        )}
      </div>
      {monthly && (
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="bulk-instalments">Number of instalments{required ? '' : ' (optional)'}</Label>
            <div className="flex items-center gap-2">
              <Input
                id="bulk-instalments"
                inputMode="numeric"
                value={instalmentsText}
                onChange={(e) => setInstalmentsText(e.target.value.replace(/[^\d]/g, '').slice(0, 3))}
                placeholder={required ? '' : 'Until cancelled'}
                aria-invalid={!!instalmentsError}
                aria-describedby="bulk-instalments-hint"
                className="w-32 text-right tabular-nums"
              />
              <span className="text-sm text-muted-foreground">months</span>
            </div>
            <p id="bulk-instalments-hint" className={cn('text-xs', instalmentsError ? 'text-destructive' : 'text-muted-foreground')}>
              {instalmentsError ??
                (instalments
                  ? `Last instalment ${format(lastRunDate(sipDay, instalments), 'MMM yyyy')} · ${mode === 'same' && same ? `${formatCompactINR(same * instalments)} per client in all` : 'total per client below'}`
                  : 'Runs until the client stops it.')}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>{type === 'sip' ? 'Debit date' : type === 'stp' ? 'Transfer date' : 'Payout date'}</Label>
            <DayOfMonthPicker value={sipDay} onChange={setSipDay} label={type === 'sip' ? 'Debit date' : type === 'stp' ? 'Transfer date' : 'Payout date'} />
          </div>
        </div>
      )}
      {overCount > 0 && (
        <p role="status" className="flex gap-1.5 text-xs text-caution-1000">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          {overCount === 1 ? '1 client' : `${overCount} clients`}: {type === 'stp' ? 'transfers' : 'withdrawals'} over {instalments} months add up to more than they hold in {product.name}. Lower the amount or the
          instalments, or the last ones will fail.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Minimum {formatCompactINR(min)}
        {FROM_HOLDING.includes(type) ? ', and no more than the client holds' : ''}.{' '}
        {perClient
          ? 'Type each client’s amount below. To fill many at once, paste a column of numbers (from a sheet) into a row: it fills that row and the ones below, in order.'
          : 'Change any client’s amount below; that overrides the rule above.'}
      </p>

      <div className="max-h-[24rem] overflow-y-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-[1] bg-muted text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Client</th>
              <th className="px-3 py-2 text-right font-medium">With Billions</th>
              {(type === 'switch' || product.type === 'mf') && <th className="px-3 py-2 text-right font-medium">In this fund</th>}
              <th className="w-52 px-3 py-2 text-right font-medium">{monthly ? 'A month' : 'Amount'}</th>
              {instalments && <th className="px-3 py-2 text-right font-medium">Total over {instalments}</th>}
            </tr>
          </thead>
          <tbody>
            {clients.map((c) => {
              const a = amountOf(c)
              const out = cantTake(c)
              const problem = amountProblem(product, type, a, held(c))
              // Blank rows aren't flagged as errors; the total below counts them as still to fill in
              const showProblem = out || (problem && a > 0)
              const errId = `bulk-amount-err-${c.id}`
              return (
                <tr key={c.id} className="border-t">
                  <td className="px-3 py-1.5 align-top">
                    <span className="block pt-1.5">{c.name}</span>
                  </td>
                  <td className="px-3 py-1.5 pt-3 text-right align-top text-muted-foreground tabular-nums">{c.aum ? formatCompactINR(c.aum) : '–'}</td>
                  {(type === 'switch' || product.type === 'mf') && (
                    <td className="px-3 py-1.5 pt-3 text-right align-top text-muted-foreground tabular-nums">{held(c) ? formatCompactINR(held(c)) : '–'}</td>
                  )}
                  <td className="px-3 py-1.5 align-top">
                    <AmountInput
                      value={out && perClient ? 0 : a}
                      onChange={(v) => setAmount(c.id, v)}
                      label={`${monthly ? 'Monthly amount' : 'Amount'} for ${c.name}`}
                      invalid={!!showProblem && !out}
                      describedBy={showProblem ? errId : undefined}
                      disabled={out && perClient}
                      onPaste={perClient ? onPaste(c) : undefined}
                    />
                    {showProblem && (
                      <p id={errId} className={cn('mt-1 text-right text-xs', out ? 'text-muted-foreground' : 'text-destructive')}>
                        {out ? 'Doesn’t hold this fund · left out' : problem}
                      </p>
                    )}
                  </td>
                  {instalments && (
                    <td className={cn('px-3 py-1.5 pt-3 text-right align-top tabular-nums', overHolding(c) ? 'text-caution-1000' : 'text-muted-foreground')}>
                      {overHolding(c) && <TriangleAlert className="mr-1 inline size-3.5 align-[-2px]" aria-label="More than they hold" />}
                      {a ? formatCompactINR(a * instalments) : '–'}
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
          <tfoot className="sticky bottom-0 bg-muted text-sm">
            <tr className="border-t">
              <td className="px-3 py-2 font-medium" colSpan={(type === 'switch' || product.type === 'mf' ? 3 : 2)}>
                Total · {valid.length} of {clients.length} {clients.length === 1 ? 'client' : 'clients'} ready
                {perClient && eachErrors > 0 && (
                  <span role="status" className="ml-2 text-xs font-normal text-muted-foreground">
                    {[blank > 0 && `${blank} to fill in`, toFix > 0 && <span className="text-destructive">{toFix} to fix</span>].filter(Boolean).map((x, i) => (
                      <span key={i}>
                        {i > 0 && ' · '}
                        {x}
                      </span>
                    ))}
                  </span>
                )}
              </td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums">
                {formatINR(total)}
                {monthly && <span className="text-xs font-normal text-muted-foreground"> a month</span>}
              </td>
              {instalments && <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatCompactINR(total * instalments)}</td>}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}

/* ---------- Step 4 ---------- */

function StepReview({
  product,
  to,
  type,
  clients,
  checks,
  amountOf,
  isIn,
  setIncluded,
  title,
  setTitle,
  note,
  setNote,
  sipDay,
  instalments,
}: {
  product: Product
  to?: Product
  type: BulkType
  clients: Client[]
  checks: Map<string, ClientCheck>
  amountOf: (c: Client) => number
  isIn: (c: Client) => boolean
  setIncluded: (id: string, v: boolean) => void
  title: string
  setTitle: (s: string) => void
  note: string
  setNote: (s: string) => void
  sipDay: number
  instalments?: number
}) {
  const blocked = clients.filter((c) => checks.get(c.id)?.block.length)
  const risky = clients.filter((c) => checks.get(c.id)?.riskMismatch && !checks.get(c.id)?.block.length)
  return (
    <div className="grid gap-5 2xl:grid-cols-[1fr_20rem]">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge variant="secondary">{ORDER_TYPE_LABEL[type]}</Badge>
          <Badge variant="secondary">
            {product.name}
            {to ? ` → ${to.name}` : ''}
          </Badge>
          {MONTHLY.includes(type) && (
            <Badge variant="secondary">
              {type === 'sip' ? 'Debits' : type === 'stp' ? 'Transfers' : 'Pays out'} on the {ordinal(sipDay)} · first {format(firstRunDate(sipDay), 'd MMM yyyy')}
            </Badge>
          )}
          {MONTHLY.includes(type) && (
            <Badge variant="secondary">
              {instalments ? `${instalments} instalments · last ${format(lastRunDate(sipDay, instalments), 'MMM yyyy')}` : 'Until cancelled'}
            </Badge>
          )}
        </div>
        {(blocked.length > 0 || risky.length > 0) && (
          <div className="space-y-1 rounded-lg border border-caution-200 bg-warning-muted p-3 text-sm text-caution-1000">
            {blocked.length > 0 && (
              <p className="flex gap-2">
                <Ban className="mt-0.5 size-4 shrink-0" />
                {blocked.length} {blocked.length === 1 ? 'client is' : 'clients are'} left out because a check failed.
              </p>
            )}
            {risky.length > 0 && (
              <p className="flex gap-2">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                {risky.length} {risky.length === 1 ? 'client has' : 'clients have'} a risk profile below this product’s risk. They’re unticked; tick them only if their consent is on record.
              </p>
            )}
          </div>
        )}
        <div className="max-h-[28rem] overflow-y-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-[1] bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="w-10 px-3 py-2" />
                <th className="px-3 py-2 text-left font-medium">Client</th>
                <th className="px-3 py-2 text-left font-medium">Checks</th>
                <th className="px-3 py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => {
                const ch = checks.get(c.id)
                const blockedRow = !!ch?.block.length
                const on = isIn(c)
                const over = NEEDS_INSTALMENTS.includes(type) && !!instalments && amountOf(c) * instalments > holdingOf(c.id, product.id)
                return (
                  <tr key={c.id} className={cn('border-t', !on && 'text-muted-foreground')}>
                    <td className="px-3 py-2 align-top">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={on}
                        disabled={blockedRow}
                        onChange={(e) => setIncluded(c.id, e.target.checked)}
                        aria-label={`Include ${c.name}`}
                      />
                    </td>
                    <td className="px-3 py-2 align-top">
                      <span className={cn(on && 'font-medium')}>{c.name}</span>
                      <span className="block text-xs text-muted-foreground">{RISK_PROFILE_LABEL[c.riskProfile]}</span>
                    </td>
                    <td className="px-3 py-2 align-top text-xs">
                      {ch?.block.map((b) => (
                        <span key={b} className="flex items-center gap-1 text-destructive">
                          <Ban className="size-3 shrink-0" />
                          {b}
                        </span>
                      ))}
                      {ch?.warn.map((w) => (
                        <span key={w} className="flex items-center gap-1 text-caution-1000">
                          <TriangleAlert className="size-3 shrink-0" />
                          {w}
                        </span>
                      ))}
                      {over && (
                        <span className="flex items-center gap-1 text-caution-1000">
                          <TriangleAlert className="size-3 shrink-0" />
                          {instalments} {type === 'stp' ? 'transfers' : 'withdrawals'} add up to more than the {formatCompactINR(holdingOf(c.id, product.id))} held
                        </span>
                      )}
                      {ch && !ch.block.length && !ch.warn.length && !over && (
                        <span className="flex items-center gap-1 text-success">
                          <Check className="size-3" />
                          All clear
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right align-top tabular-nums">
                      <span className="font-semibold">{formatINR(amountOf(c))}</span>
                      {MONTHLY.includes(type) && (
                        <span className="text-muted-foreground">
                          {' '}
                          a month{instalments ? ` × ${instalments}` : ''}
                        </span>
                      )}
                      {instalments && <span className="block text-xs text-muted-foreground">{formatCompactINR(amountOf(c) * instalments)} in all</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="bulk-title">Name for this bulk order</Label>
          <Input id="bulk-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <p className="text-xs text-muted-foreground">Only you see this, in the order book.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bulk-note">Message to clients</Label>
          <Textarea id="bulk-note" rows={5} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <p className="flex gap-1.5 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
          <Smartphone className="mt-0.5 size-3.5 shrink-0" />
          {type === 'interest'
            ? 'Each client gets this in their Billions app with the product’s disclosures, and can reply that they’re interested.'
            : `Each client gets the order in their Billions app with the scheme documents, and approves it with an OTP. Nothing is placed until they do. Requests expire after ${APPROVAL_DAYS} days.`}
        </p>
      </div>
    </div>
  )
}
