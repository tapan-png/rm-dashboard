import { PageHeader } from '@/components/shared/PageHeader'
import { LeadsBoard } from '@/features/customers/LeadsBoard'

export function LeadsPage() {
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Leads"
        description="People you’ve added who aren’t on the app yet. Once a lead verifies their mobile they join the app and move to your clients."
      />
      <LeadsBoard />
    </div>
  )
}
