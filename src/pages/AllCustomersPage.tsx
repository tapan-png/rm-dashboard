import { PageHeader } from '@/components/shared/PageHeader'
import { AllCustomers } from '@/features/customers/AllCustomers'

export function AllCustomersPage() {
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="All Customers" description="Every customer on Billions and the RM who looks after them. Only admins see this page. Assign an RM to new customers or move customers between RMs." />
      <AllCustomers />
    </div>
  )
}
