import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/shared/PageHeader'
import { BulkOrderForm } from '@/features/orders/BulkOrderForm'
import { RecentBulkOrders } from '@/features/orders/RecentBulkOrders'

export function BulkOrdersPage() {
  const [params] = useSearchParams()
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Bulk orders"
        description="Send one fund to many clients at once: a lump sum, SIP, STP, SWP, switch, or an interest check for PMS and AIFs. Each client approves in their app."
      />
      <div className="grid items-start gap-6 xl:grid-cols-[1fr_20rem]">
        <BulkOrderForm initialProductId={params.get('product') ?? undefined} initialClientIds={params.get('clients')?.split(',').filter(Boolean)} initialType={params.get('type') ?? undefined} />
        <RecentBulkOrders />
      </div>
    </div>
  )
}
