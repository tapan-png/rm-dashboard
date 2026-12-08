import { Fragment, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Check, Copy, ShoppingCart, Smartphone, Sparkles, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import { getProducts } from '@/api/products'
import { PageHeader } from '@/components/shared/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { ProductActionDialog } from '@/features/actions/ProductActionDialog'
import { bestIndex, COLUMN_COLORS, MAX_COMPARE, rowDiffers, rowHasData, sectionsFor } from '@/features/tools/compare/compareLogic'
import { FeeImpact, GrowthChart, HoldingsOverlap } from '@/features/tools/compare/CompareInsights'
import { ProductPicker } from '@/features/tools/compare/ProductPicker'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils'
import { PRODUCT_TYPE_LABEL, type Product } from '@/types/product'

const VIEW_TONE = {
  positive: 'bg-success-muted text-positive-900',
  neutral: 'bg-muted text-muted-foreground',
  negative: 'bg-negative-100 text-negative-800',
} as const

/**
 * Compare up to 3 products of one type side by side. The selection lives in
 * the URL (?ids=a,b,c) so a comparison can be bookmarked or shared.
 */
export function ComparePage() {
  const { profile } = useAuth()
  const [params, setParams] = useSearchParams()
  const [all, setAll] = useState<Product[] | null>(null)
  const [error, setError] = useState(false)
  const [onlyDiff, setOnlyDiff] = useState(false)

  useEffect(() => {
    let live = true
    getProducts()
      .then((p) => live && setAll(p))
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [])

  const ids = (params.get('ids') ?? '').split(',').filter(Boolean).slice(0, MAX_COMPARE)
  const products = all ? ids.map((id) => all.find((p) => p.id === id)).filter((p): p is Product => !!p) : []
  const type = products[0]?.type ?? null
  const setIds = (next: string[]) => setParams(next.length ? { ids: next.join(',') } : {}, { replace: true })

  const add = (p: Product) => setIds([...products.map((x) => x.id), p.id])
  const remove = (id: string) => setIds(products.map((x) => x.id).filter((x) => x !== id))

  // One-click benchmark: the best 3-year performer in the first product's category (or type)
  const suggestion = (() => {
    if (!all || !type || products.length >= MAX_COMPARE) return null
    const pool = all.filter((p) => p.type === type && !ids.includes(p.id))
    const sameCat = pool.filter((p) => p.category === products[0].category)
    const score = (p: Product) => p.returns.y3 ?? p.returns.sinceLaunch
    const pick = (list: Product[]) => [...list].sort((a, b) => score(b) - score(a))[0]
    return sameCat.length ? { p: pick(sameCat), why: `Top in ${products[0].category.toLowerCase()}` } : pool.length ? { p: pick(pool), why: `Top ${PRODUCT_TYPE_LABEL[type].short}` } : null
  })()

  const sections = type ? sectionsFor(type) : []
  const gridCols = 'grid-cols-[minmax(10rem,14rem)_repeat(3,minmax(12rem,1fr))]'

  const copySummary = async () => {
    const lines = [`Comparing ${products.map((p) => p.name).join(' vs ')}`, '']
    for (const s of sections) {
      lines.push(s.title.toUpperCase())
      for (const r of s.rows) lines.push(`${r.label}: ${products.map((p) => r.display(p)).join(' | ')}`)
      lines.push('')
    }
    lines.push('Past performance doesn’t guarantee future returns. Mutual fund investments are subject to market risks; read all scheme-related documents carefully.')
    lines.push(`Shared by ${profile.name}, Billions (${profile.arn})`)
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      toast.success('Comparison copied. Paste it into WhatsApp or email.')
    } catch {
      toast.error('Couldn’t copy. Your browser blocked the clipboard.')
    }
  }

  if (error) {
    return (
      <div className="mx-auto max-w-7xl">
        <PageHeader title="Compare" />
        <p className="rounded-lg border border-destructive/30 bg-negative-100/40 p-4 text-sm text-destructive">
          Couldn’t load products. Refresh the page to try again.
        </p>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5" data-print-area>
      <PageHeader
        title="Compare"
        description={
          type
            ? `Comparing ${PRODUCT_TYPE_LABEL[type].plural}. Add up to ${MAX_COMPARE}.`
            : 'Compare up to 3 products of the same type: mutual funds, SIFs, PMS, Category III or private funds.'
        }
        actions={
          products.length > 0 && (
            <div className="flex items-center gap-2" data-print-hide>
              <Button variant="outline" onClick={copySummary}>
                <Copy />
                Copy summary
              </Button>
              <Button variant="ghost" onClick={() => setIds([])}>
                <X />
                Clear
              </Button>
            </div>
          )
        }
      />

      {!all ? (
        <div className="grid gap-3 sm:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <div className="min-w-[52rem]">
            {/* Product headers */}
            <div className={cn('grid gap-3 border-b p-3', gridCols)}>
              <div className="flex flex-col justify-end gap-3 p-1">
                {products.length > 1 && (
                  <div className="flex items-center gap-2">
                    <Switch id="only-diff" checked={onlyDiff} onCheckedChange={setOnlyDiff} />
                    <Label htmlFor="only-diff" className="text-sm font-normal">
                      Only differences
                    </Label>
                  </div>
                )}
                {products.length > 1 && (
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="inline-flex size-4 items-center justify-center rounded bg-success-muted text-success">
                      <Check className="size-3" />
                    </span>
                    Best in the row
                  </p>
                )}
              </div>
              {Array.from({ length: MAX_COMPARE }, (_, i) => {
                const p = products[i]
                if (!p) {
                  return i === products.length ? (
                    <div key={`slot-${i}`} className="flex flex-col gap-2">
                      <ProductPicker products={all} lockedType={type} excludeIds={ids} onPick={add} />
                      {suggestion && i === products.length && (
                        <button
                          type="button"
                          onClick={() => add(suggestion.p)}
                          className="flex w-full items-center gap-2 rounded-md bg-brand-50 px-2.5 py-1.5 text-left text-xs text-brand-900 hover:bg-brand-100"
                        >
                          <Sparkles className="size-3.5 shrink-0" />
                          <span className="min-w-0 truncate">
                            {suggestion.why}: <b>{suggestion.p.name}</b>
                          </span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div key={`slot-${i}`} className="rounded-lg border border-dashed bg-muted/30" />
                  )
                }
                return (
                  <div key={p.id} className="relative flex flex-col gap-2 rounded-lg border p-3" style={{ borderTop: `3px solid ${COLUMN_COLORS[i]}` }}>
                    <button
                      type="button"
                      onClick={() => remove(p.id)}
                      className="absolute top-2 right-2 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                      aria-label={`Remove ${p.name}`}
                      data-print-hide
                    >
                      <X className="size-4" />
                    </button>
                    <div className="flex flex-wrap items-center gap-1.5 pr-6">
                      <Badge variant="secondary" className="text-xs">
                        {PRODUCT_TYPE_LABEL[p.type].short}
                      </Badge>
                      <Badge className={cn('text-xs', VIEW_TONE[p.houseView])}>House view: {p.houseView}</Badge>
                    </div>
                    <p className="text-sm leading-snug font-semibold">{p.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.house} · {p.category}
                    </p>
                    <div className="mt-auto flex flex-wrap gap-1.5 pt-1" data-print-hide>
                      <ProductActionDialog
                        product={p}
                        action="invest"
                        trigger={
                          <Button size="sm">
                            <ShoppingCart />
                            Invest
                          </Button>
                        }
                      />
                      <ProductActionDialog
                        product={p}
                        action="suggest"
                        trigger={
                          <Button size="sm" variant="outline">
                            <Smartphone />
                            Suggest on app
                          </Button>
                        }
                      />
                      <Button asChild size="sm" variant="ghost">
                        <Link to={`/orders/bulk?product=${p.id}`}>
                          <Users />
                          Send to many
                        </Link>
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Rows */}
            {products.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                Add a product to start. The first one sets the type, so you only compare like with like.
              </div>
            ) : (
              sections.map((s) => {
                const rows = s.rows.filter((r) => rowHasData(r, products) && (!onlyDiff || rowDiffers(r, products)))
                if (rows.length === 0) return null
                return (
                  <Fragment key={s.id}>
                    <div className="border-b bg-muted/60 px-4 py-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      {s.title}
                    </div>
                    {rows.map((r) => {
                      const best = bestIndex(r, products)
                      return (
                        <div key={r.key} className={cn('grid gap-3 border-b border-dashed px-3 last:border-b-0', gridCols)}>
                          <div className="px-1 py-2 text-sm text-muted-foreground">
                            {r.label}
                            {r.hint && <span className="block text-xs">{r.hint}</span>}
                          </div>
                          {Array.from({ length: MAX_COMPARE }, (_, i) => {
                            const p = products[i]
                            return (
                              <div
                                key={i}
                                className={cn(
                                  'flex items-center gap-1.5 rounded px-2 py-2 text-sm tabular-nums',
                                  best === i && 'bg-success-muted font-semibold text-positive-900',
                                )}
                              >
                                {p ? r.display(p) : ''}
                                {best === i && <Check className="size-3.5 shrink-0 text-success" aria-label="Best" />}
                              </div>
                            )
                          })}
                        </div>
                      )
                    })}
                  </Fragment>
                )
              })
            )}
          </div>
        </div>
      )}

      {products.length > 0 && (
        <>
          {/* Private funds have no NAV, and new SIFs no year of history yet */}
          {products.some((p) => p.returns.y1 != null) && <GrowthChart products={products} />}
          <div className="grid gap-5 xl:grid-cols-2">
            <HoldingsOverlap products={products} />
            <FeeImpact products={products} />
          </div>
          <p className="text-xs text-muted-foreground">
            Illustrative demo data. Past performance doesn’t guarantee future returns. Mutual fund investments are subject to market
            risks; read all scheme-related documents carefully.
          </p>
        </>
      )}
    </div>
  )
}
