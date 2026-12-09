import { PageHeader } from '@/components/shared/PageHeader'
import { ClientsList } from '@/features/customers/ClientsList'

export function ClientsPage() {
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Clients"
        description="Everyone assigned to you on the Billions app: invested clients, and app users who haven’t invested yet. Assets tracked elsewhere come from Account Aggregator and MF Central."
      />
      <ClientsList />
    </div>
  )
}
