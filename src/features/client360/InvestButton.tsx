import { useState } from 'react'
import { ChevronDown, Lightbulb, ShoppingBag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ProductActionDialog } from '@/features/actions/ProductActionDialog'
import type { ProductAction } from '@/features/actions/suitability'
import { PRODUCTS } from '@/mocks/products'
import type { Client } from '@/types/client'
import { PRODUCT_TYPE_LABEL, type Product, type ProductType } from '@/types/product'

const TYPES: ProductType[] = ['mf', 'sif', 'pms', 'private', 'cat3']

/** Invest or suggest any product for this client, from a menu of the shelf. */
export function InvestButton({ client, product: fixed, label, variant = 'default', size = 'sm' }: { client: Client; product?: Product; label?: string; variant?: 'default' | 'outline'; size?: 'sm' | 'default' }) {
  const [chosen, setChosen] = useState<{ product: Product; action: ProductAction } | null>(null)
  const canInvest = client.stage !== 'lead' && client.kyc !== 'pending'

  const items = (action: ProductAction, list: Product[]) =>
    list.map((p) => (
      <DropdownMenuItem key={p.id} onSelect={() => setChosen({ product: p, action })}>
        <span className="truncate">{p.name}</span>
      </DropdownMenuItem>
    ))

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size={size} variant={variant}>
            {label ?? 'Invest or suggest'}
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {fixed ? (
            <>
              <DropdownMenuItem disabled={!canInvest} onSelect={() => setChosen({ product: fixed, action: 'invest' })}>
                <ShoppingBag />
                Invest now
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setChosen({ product: fixed, action: 'suggest' })}>
                <Lightbulb />
                Suggest on the app
              </DropdownMenuItem>
            </>
          ) : (
            (['invest', 'suggest'] as ProductAction[]).map((action, i) => (
              <div key={action}>
                {i > 0 && <DropdownMenuSeparator />}
                <DropdownMenuLabel className="text-xs text-muted-foreground">{action === 'invest' ? 'Invest now (client approves in the app)' : 'Suggest on the app'}</DropdownMenuLabel>
                {TYPES.map((t) => (
                  <DropdownMenuSub key={t}>
                    <DropdownMenuSubTrigger disabled={action === 'invest' && !canInvest}>{PRODUCT_TYPE_LABEL[t].long}</DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="max-h-80 w-72 overflow-y-auto">{items(action, PRODUCTS.filter((p) => p.type === t))}</DropdownMenuSubContent>
                  </DropdownMenuSub>
                ))}
              </div>
            ))
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {chosen && (
        <ProductActionDialog
          key={chosen.product.id + chosen.action}
          product={chosen.product}
          action={chosen.action}
          client={client}
          open
          onOpenChange={(o) => !o && setChosen(null)}
        />
      )}
    </>
  )
}
