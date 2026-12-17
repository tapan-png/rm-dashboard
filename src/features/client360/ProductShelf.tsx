import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, Clock, ExternalLink, Lightbulb, Loader2, ShoppingBag, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { preferencesOf } from '@/api/customers'
import { applicationsOf } from '@/api/onboarding'
import { createSuggestion } from '@/api/suggestions'
import { preferenceConflicts } from './preferences'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ProductActionDialog } from '@/features/actions/ProductActionDialog'
import type { ProductAction } from '@/features/actions/suitability'
import { eligibility, FAMILY, FAMILY_LINK, FAMILY_ORDER, nudgesFor, type ProductFamily } from '@/features/customers/insights'
import { useAuth } from '@/hooks/useAuth'
import { formatCompactINR, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import { PRODUCTS } from '@/mocks/products'
import type { Client, RiskProfile } from '@/types/client'
import type { AssetClass } from '@/types/portfolio'
import { APPLICATION_STEPS, stateOf } from '@/types/onboarding'
import { RISK_LABEL, type Product, type ProductType, type RiskLevel } from '@/types/product'
import type { ClientCtx } from './Client360'
import { Section } from './bits'

const SHELF_TYPE: Partial<Record<ProductFamily, ProductType>> = { mf: 'mf', sif: 'sif', pms: 'pms', private: 'private', cat3: 'cat3' }

/** Families without research pages yet: the products Billions offers in each, bought by the client in the app */
const CATALOG: Partial<Record<ProductFamily, { id: string; name: string; detail: string }[]>> = {
  baskets: [
    { id: 'basket-quality', name: 'Billions Quality Compounders basket', detail: '20 stocks · rebalanced quarterly' },
    { id: 'basket-banks', name: 'Billions Banking Leaders basket', detail: '12 banks and NBFCs' },
    { id: 'basket-mfg', name: 'Billions Manufacturing basket', detail: '15 industrials' },
  ],
  global: [
    { id: 'us-sp500', name: 'Vanguard S&P 500 ETF', detail: 'US large caps · via Dhan in GIFT City' },
    { id: 'us-qqq', name: 'Invesco QQQ ETF', detail: 'Nasdaq 100' },
    { id: 'us-nvda', name: 'NVIDIA', detail: 'Single stock' },
  ],
  startups: [
    { id: 'st-infinyte', name: 'Infinyte Club Startup Fund I', detail: 'Cat I AIF · accredited only' },
    { id: 'st-spv', name: 'Global startups: Series B SPV (Sydecar)', detail: 'Open to all' },
  ],
  preipo: [
    { id: 'pi-northwind', name: 'Pre-IPO: Northwind Logistics', detail: 'Price range shared on interest' },
    { id: 'pi-lumen', name: 'Pre-IPO: Lumen Health', detail: 'Price range shared on interest' },
  ],
  gold: [
    { id: 'gold-vault', name: 'Billions Gold Vault', detail: '24K, stored and insured' },
    { id: 'gold-etf', name: 'Gold ETFs', detail: 'In their demat' },
  ],
  bonds: [
    { id: 'bond-sahyadri', name: 'Sahyadri Housing Finance 8.9% NCD 2028', detail: 'AA+ · monthly interest' },
    { id: 'bond-goi', name: 'Govt of India 7.1% 2034', detail: 'Sovereign' },
  ],
  fd: [{ id: 'fd-northbridge', name: 'Northbridge Small Finance Bank FD', detail: '8.1% for 2 years · DICGC insured up to ₹5 L' }],
}

const CLASSES_OF: Record<ProductFamily, AssetClass[]> = {
  mf: ['mf'],
  model: ['mf'],
  sif: ['sif'],
  baskets: ['baskets'],
  global: ['global'],
  pms: ['pms'],
  cat3: ['cat3'],
  private: ['private'],
  startups: ['startups'],
  preipo: ['preipo'],
  gold: ['gold'],
  bonds: ['bonds'],
  fd: ['fd'],
}

/** Highest product risk that suits each broad profile */
const MAX_RISK: Record<RiskProfile, RiskLevel[]> = {
  conservative: ['low', 'moderate'],
  moderate: ['low', 'moderate', 'moderately-high', 'high'],
  aggressive: ['low', 'moderate', 'moderately-high', 'high', 'very-high'],
}

/** Is this product one to put in front of this client, and why or why not */
export function recommendation(c: Client, p: Product, familyOk: boolean): { ok: boolean; why: string } {
  if (!familyOk) return { ok: false, why: 'Not eligible' }
  const against = preferenceConflicts(p, preferencesOf(c.id))
  if (against.length) return { ok: false, why: `Against their preferences: ${against.join(', ')}` }
  if (p.houseView === 'negative') return { ok: false, why: 'House view: negative' }
  if (!MAX_RISK[c.riskProfile].includes(p.risk)) return { ok: false, why: `Above a ${c.riskProfile} profile` }
  if (p.houseView === 'positive') return { ok: true, why: `House view positive · fits a ${c.riskProfile} profile` }
  return { ok: false, why: 'House view: neutral' }
}

/**
 * Every Billions asset class, opening to its products: whether the client holds
 * it (with Billions or elsewhere), and which products to recommend, with Invest
 * and Suggest on the app.
 */
export function ProductShelf({ ctx }: { ctx: ClientCtx }) {
  const { client, summary, portfolio } = ctx
  const nudges = new Map(nudgesFor(summary, portfolio.holdings).map((n) => [n.family, n.why]))
  const families = FAMILY_ORDER.filter((f) => f !== 'model')
  const heldIn = (f: ProductFamily) => {
    const hs = portfolio.holdings.filter((h) => CLASSES_OF[f].includes(h.assetClass))
    return { billions: hs.filter((h) => h.source === 'billions').reduce((s, h) => s + h.value, 0), elsewhere: hs.filter((h) => h.source !== 'billions').reduce((s, h) => s + h.value, 0) }
  }
  const [open, setOpen] = useState<Set<ProductFamily>>(() => new Set(families.filter((f) => nudges.has(f))))
  const [acting, setActing] = useState<{ product: Product; action: ProductAction } | null>(null)
  const applications = applicationsOf(client.id)
  const toggle = (f: ProductFamily) => {
    const n = new Set(open)
    if (n.has(f)) n.delete(f)
    else n.add(f)
    setOpen(n)
  }

  return (
    <Section title="Billions products" description="Each asset class Billions offers: what they already hold, with Billions or elsewhere, and which products suit them. Open one to invest or suggest on the app.">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              <th className="py-2 text-left font-medium">Product</th>
              <th className="py-2 pr-3 text-right font-medium">They hold</th>
              <th className="py-2 pr-3 text-left font-medium">Recommendation</th>
              <th className="py-2 text-right font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          {families.map((f) => {
            const el = eligibility(client, f, summary.netWorth)
            const held = heldIn(f)
            const isOpen = open.has(f)
            const shelf = SHELF_TYPE[f] ? PRODUCTS.filter((p) => p.type === SHELF_TYPE[f]) : []
            const recs = shelf.filter((p) => recommendation(client, p, el.ok).ok).length
            const note = nudges.has(f) || !el.ok
            return (
              <tbody key={f}>
                <tr
                  className="cursor-pointer bg-muted/40 hover:bg-muted"
                  onClick={() => toggle(f)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggle(f))}
                  tabIndex={0}
                  aria-expanded={isOpen}
                >
                  <td className="px-2 py-2">
                    <span className="flex items-center gap-1.5">
                      <ChevronDown className={cn('size-4 shrink-0 transition-transform', !isOpen && '-rotate-90')} />
                      <span className="font-medium">{FAMILY[f].label}</span>
                      <span className="truncate text-xs text-muted-foreground">{FAMILY[f].how}</span>
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-right text-xs">
                    {held.billions + held.elsewhere > 0 ? (
                      <>
                        <span className="block text-sm font-semibold tabular-nums">{formatCompactINR(held.billions + held.elsewhere)}</span>
                        <span className="block whitespace-nowrap text-muted-foreground tabular-nums">
                          {held.billions ? `${formatCompactINR(held.billions)} with Billions` : 'None with Billions'}
                          {held.elsewhere ? ` · ${formatCompactINR(held.elsewhere)} elsewhere` : ''}
                        </span>
                      </>
                    ) : (
                      <span className="text-muted-foreground">None held</span>
                    )}
                  </td>
                  <td className="py-2 pr-3">
                    {!el.ok ? (
                      <Badge variant="outline" className="font-normal text-muted-foreground" title={el.why}>
                        Not eligible
                      </Badge>
                    ) : nudges.has(f) ? (
                      <Badge variant="secondary" className="bg-positive-100 font-normal text-positive-900">
                        <Sparkles />
                        Recommended
                      </Badge>
                    ) : recs ? (
                      <span className="text-xs text-muted-foreground">{recs} recommended</span>
                    ) : null}
                  </td>
                  <td className="py-2 pr-2 text-right">
                    {FAMILY_LINK[f] && (
                      <Button asChild size="sm" variant="link" className="h-auto px-0 text-xs" onClick={(e) => e.stopPropagation()}>
                        <Link to={FAMILY_LINK[f]!} aria-label={`Research ${FAMILY[f].label}`}>
                          Research
                          <ExternalLink />
                        </Link>
                      </Button>
                    )}
                  </td>
                </tr>
                {isOpen && note && (
                  <tr className="border-b border-dashed">
                    <td colSpan={4} className="py-2 pr-3 pl-7 text-xs">
                      {nudges.has(f) && <p className="text-positive-900">Why: {nudges.get(f)}</p>}
                      {!el.ok && <p className="text-muted-foreground">Not eligible: {el.why}.</p>}
                    </td>
                  </tr>
                )}
                {isOpen &&
                  (shelf.length > 0
                    ? shelf.map((p) => {
                        const r = recommendation(client, p, el.ok)
                        const onTheWay = applications.find((a) => a.productId === p.id && !['done', 'withdrawn'].includes(stateOf(a)))
                        const value = portfolio.holdings.filter((h) => h.productId === p.id).reduce((s, h) => s + h.value, 0)
                        return (
                          <tr key={p.id} className="border-b border-dashed last:border-0 hover:bg-muted/40">
                            <td className="max-w-80 py-2 pr-3 pl-7">
                              <span className="block truncate">{p.name}</span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {p.house} · {p.category} · {RISK_LABEL[p.risk]} risk · 1Y {p.returns.y1 === null ? '–' : `${p.returns.y1 >= 0 ? '+' : '−'}${formatPct(Math.abs(p.returns.y1))}`}
                              </span>
                            </td>
                            <td className="py-2 pr-3 text-right font-medium tabular-nums">{value > 0 ? formatCompactINR(value) : <span className="font-normal text-muted-foreground">–</span>}</td>
                            <td className="max-w-64 py-2 pr-3">
                              <Badge variant="secondary" className={cn('max-w-full truncate font-normal', r.ok ? 'bg-positive-100 text-positive-900' : r.why.startsWith('House view: negative') || r.why.startsWith('Against') ? 'bg-negative-100 text-negative-800' : 'bg-muted text-muted-foreground')} title={r.why}>
                                {r.ok ? 'Recommended' : r.why}
                              </Badge>
                            </td>
                            <td className="py-2 text-right">
                              <span className="inline-flex items-center gap-1">
                                {onTheWay ? (
                                  <Button size="sm" variant="outline" onClick={() => ctx.openApp(onTheWay.id)}>
                                    <Clock />
                                    {APPLICATION_STEPS[onTheWay.type][onTheWay.step].label}
                                  </Button>
                                ) : (
                                  <Button size="sm" variant="outline" disabled={!el.ok || client.kyc === 'pending'} onClick={() => setActing({ product: p, action: 'invest' })}>
                                    <ShoppingBag />
                                    {p.type === 'private' || p.type === 'cat3' ? 'Check interest' : 'Invest'}
                                  </Button>
                                )}
                                <Button size="sm" variant="ghost" disabled={!el.ok} onClick={() => setActing({ product: p, action: 'suggest' })}>
                                  <Lightbulb />
                                  Suggest
                                </Button>
                              </span>
                            </td>
                          </tr>
                        )
                      })
                    : (CATALOG[f] ?? []).map((item) => (
                        <CatalogRow key={item.id} client={client} item={item} enabled={el.ok} held={portfolio.holdings.filter((h) => h.name === item.name).reduce((s, h) => s + h.value, 0)} recommended={nudges.has(f)} />
                      )))}
              </tbody>
            )
          })}
        </table>
      </div>
      {acting && <ProductActionDialog key={acting.product.id + acting.action} product={acting.product} action={acting.action} client={client} open onOpenChange={(o) => !o && setActing(null)} />}
    </Section>
  )
}

/** A product without a research page: the client buys it in the app, so the RM suggests it there */
function CatalogRow({ client, item, enabled, held, recommended }: { client: Client; item: { id: string; name: string; detail: string }; enabled: boolean; held: number; recommended: boolean }) {
  const { profile } = useAuth()
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  return (
    <tr className="border-b border-dashed last:border-0 hover:bg-muted/40">
      <td className="max-w-80 py-2 pr-3 pl-7">
        <span className="block truncate">{item.name}</span>
        <span className="block truncate text-xs text-muted-foreground">{item.detail} · bought in the app</span>
      </td>
      <td className="py-2 pr-3 text-right font-medium tabular-nums">{held > 0 ? formatCompactINR(held) : <span className="font-normal text-muted-foreground">–</span>}</td>
      <td className="py-2 pr-3">
        {recommended && enabled && (
          <Badge variant="secondary" className="bg-positive-100 font-normal text-positive-900">
            Recommended
          </Badge>
        )}
      </td>
      <td className="py-2 text-right">
        <Button
          size="sm"
          variant="ghost"
          disabled={!enabled || busy || sent}
          onClick={async () => {
            setBusy(true)
            await createSuggestion({ clientId: client.id, productId: `catalog:${item.id}`, mode: 'lumpsum', amount: 0, note: `${item.name}, suggested by ${profile.name}` }, profile.name)
            setBusy(false)
            setSent(true)
            toast.success(`Suggested ${item.name} on ${client.name.split(' ')[0]}’s app.`)
          }}
        >
          {busy ? <Loader2 className="animate-spin" /> : <Lightbulb />}
          {sent ? 'Suggested' : 'Suggest on app'}
        </Button>
      </td>
    </tr>
  )
}
