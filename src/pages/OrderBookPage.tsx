import { PageHeader } from '@/components/shared/PageHeader'
import { OrderBook } from '@/features/orders/OrderBook'

export function OrderBookPage() {
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Order book"
        description="Every order you’ve started, single or bulk. Clients approve each one in their Billions app; requests expire after 7 days."
      />
      <OrderBook />
    </div>
  )
}
