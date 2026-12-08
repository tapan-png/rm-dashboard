import { PageHeader } from '@/components/shared/PageHeader'
import { SipsView } from '@/features/orders/SipsView'

export function SipsPage() {
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="SIPs" description="Your clients’ running SIPs: when each debit is due, which ones failed, and mandates that need renewing." />
      <SipsView />
    </div>
  )
}
