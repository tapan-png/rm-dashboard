import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/shared/PageHeader'
import { cn } from '@/lib/utils'
import { ClientsList } from '@/features/customers/ClientsList'
import { FamilyOfficesList } from '@/features/customers/FamilyOfficesList'
import { HouseholdsList } from '@/features/customers/HouseholdsList'

const LISTS = [
  { id: 'all', label: 'All clients' },
  { id: 'households', label: 'Households' },
  { id: 'family-offices', label: 'Family offices' },
] as const

type ListId = (typeof LISTS)[number]['id']

export function ClientsPage() {
  const [params, setParams] = useSearchParams()
  const list = (LISTS.find((l) => l.id === params.get('list'))?.id ?? 'all') as ListId
  const pick = (id: ListId) => setParams(id === 'all' ? {} : { list: id }, { replace: true })

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Clients"
        description="Everyone assigned to you on the Billions app: invested clients, and app users who haven’t invested yet. Assets tracked elsewhere come from Account Aggregator and MF Central."
      />
      <div className="mb-5 flex gap-1 border-b" role="tablist" aria-label="Client lists">
        {LISTS.map((l) => (
          <button
            key={l.id}
            type="button"
            role="tab"
            aria-selected={list === l.id}
            onClick={() => pick(l.id)}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-sm transition-colors',
              list === l.id ? 'border-brand-700 font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {l.label}
          </button>
        ))}
      </div>
      {list === 'all' && <ClientsList />}
      {list === 'households' && <HouseholdsList />}
      {list === 'family-offices' && <FamilyOfficesList />}
    </div>
  )
}
