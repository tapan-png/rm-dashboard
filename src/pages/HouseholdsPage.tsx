import { PageHeader } from '@/components/shared/PageHeader'
import { HouseholdsList } from '@/features/customers/HouseholdsList'

export function HouseholdsPage() {
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Households" description="Families grouped together in the app, with what they hold as a family. A family’s total decides how much attention it gets." />
      <HouseholdsList />
    </div>
  )
}
