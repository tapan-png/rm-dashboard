import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ShoppingCart } from 'lucide-react'
import { getClient } from '@/api/clients'
import { getProductsByIds } from '@/api/products'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatINR, formatMobile } from '@/lib/format'
import type { Client } from '@/types/client'
import type { Product } from '@/types/product'

/**
 * Shown on a Transactions page opened from Invest (Compare, later Research).
 * The order form isn't built yet, so this confirms what was carried over.
 */
export function OrderHandoff() {
  const [params] = useSearchParams()
  const clientId = params.get('client')
  const productId = params.get('product')
  const amount = Number(params.get('amount') ?? 0)
  const mode = params.get('mode') === 'sip' ? 'sip' : 'lumpsum'
  const [data, setData] = useState<{ client?: Client; product?: Product } | null>(null)

  useEffect(() => {
    if (!clientId || !productId) return
    let live = true
    Promise.all([getClient(clientId), getProductsByIds([productId])]).then(([client, [product]]) => {
      if (live) setData({ client, product })
    })
    return () => {
      live = false
    }
  }, [clientId, productId])

  if (!clientId || !productId) return null

  return (
    <Card className="mb-4 border-brand-200 bg-brand-50">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShoppingCart className="size-4 text-brand-700" />
          Order started from Compare
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!data ? (
          <Skeleton className="h-12" />
        ) : (
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">Client</dt>
              <dd className="font-medium">{data.client?.name ?? 'Unknown client'}</dd>
              {data.client && <dd className="text-xs text-muted-foreground tabular-nums">{formatMobile(data.client.mobile)}</dd>}
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Product</dt>
              <dd className="font-medium">{data.product?.name ?? 'Unknown product'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{mode === 'sip' ? 'Monthly SIP' : 'One-time amount'}</dt>
              <dd className="font-medium tabular-nums">{formatINR(amount)}</dd>
            </div>
          </dl>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          The order form comes with the Transactions module. Nothing has been placed.
        </p>
      </CardContent>
    </Card>
  )
}
