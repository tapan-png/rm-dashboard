import { ArrowRight } from 'lucide-react'
import { productById } from '@/api/orders'
import { Badge } from '@/components/ui/badge'
import { formatINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { PRODUCT_TYPE_LABEL } from '@/types/product'
import { statusLabel, type Order } from '@/types/order'
import { STATUS_TONE } from './orderMeta'
import { US_BASKETS } from '@/mocks/usStrategies'

/** Name of a US Strategies basket order (product id "us-basket:<id>"), or undefined for other products */
export function usBasketName(productId: string): string | undefined {
  if (!productId.startsWith('us-basket:')) return undefined
  const b = US_BASKETS.find((x) => x.id === productId.slice('us-basket:'.length))
  return b ? `US Strategies · ${b.name}` : 'US Strategies basket'
}

export function OrderStatusBadge({ order, className }: { order: Pick<Order, 'type' | 'status'>; className?: string }) {
  return (
    <Badge variant="secondary" className={cn('text-xs whitespace-nowrap', STATUS_TONE[order.status], className)}>
      {statusLabel(order)}
    </Badge>
  )
}

/** Fund name with its type; switches show "from → to". */
export function OrderProduct({ order, compact }: { order: Pick<Order, 'productId' | 'toProductId'>; compact?: boolean }) {
  const from = productById(order.productId)
  const to = order.toProductId ? productById(order.toProductId) : undefined
  const basket = usBasketName(order.productId)
  if (basket)
    return (
      <span className="flex min-w-0 flex-col">
        <span className={cn('truncate', compact && 'truncate')}>{basket}</span>
        <span className="text-xs text-muted-foreground">US basket</span>
      </span>
    )
  if (!from) return <span className="text-muted-foreground">Unknown product</span>
  return (
    <span className="flex min-w-0 flex-col">
      <span className={cn('flex min-w-0 items-center gap-1', compact && 'truncate')}>
        <span className="truncate">{from.name}</span>
        {to && (
          <>
            <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate">{to.name}</span>
          </>
        )}
      </span>
      <span className="text-xs text-muted-foreground">{PRODUCT_TYPE_LABEL[from.type].short}</span>
    </span>
  )
}

const MONTHLY_TYPES: Order['type'][] = ['sip', 'stp', 'swp']

/** "₹25,000 a month × 12" for orders with a set number of runs, "₹25,000/mo" for open-ended ones. */
export function OrderAmount({ order }: { order: Pick<Order, 'type' | 'amount' | 'instalments'> }) {
  const monthly = MONTHLY_TYPES.includes(order.type)
  return (
    <>
      {formatINR(order.amount)}
      {monthly && <span className="font-normal text-muted-foreground">{order.instalments ? ` a month × ${order.instalments}` : '/mo'}</span>}
    </>
  )
}
