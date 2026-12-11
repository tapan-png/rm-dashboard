import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Pencil, Plus } from 'lucide-react'
import { allHouseholds, householdOfClient, type Household } from '@/api/households'
import { KpiCard } from '@/components/shared/KpiCard'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useNow } from '@/hooks/useNow'
import { formatCompactINR, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import { RELATION_LABEL } from '@/types/client'
import { CustomerAvatar, StageBadge } from './CustomerBits'
import { HouseholdDialog } from './HouseholdDialog'
import { FAMILY, FAMILY_ORDER, summarize, type ProductFamily } from './insights'
import { useCustomers } from './useCustomers'

/** A family's segment goes by what the family holds together */
const familySegment = (total: number) => (total >= 25e7 ? 'UHNI' : total >= 2e7 ? 'HNI' : 'Emerging')

export function HouseholdsList() {
  const now = useNow()
  const { customers, error, reload } = useCustomers()
  const [params, setParams] = useSearchParams()
  const focus = params.get('h')
  const [dialog, setDialog] = useState<{ household?: Household } | null>(null)

  const families = useMemo(() => {
    if (!customers) return []
    return allHouseholds().map((h) => {
      const members = h.members
        .map(([id, relation]) => {
          const c = customers.find((x) => x.id === id)
          return c ? { s: summarize(c, now), relation } : null
        })
        .filter((m): m is NonNullable<typeof m> => m !== null)
      const billions = members.reduce((s, m) => s + m.s.billions, 0)
      const netWorth = members.reduce((s, m) => s + m.s.netWorth, 0)
      const families = new Set<ProductFamily>(members.flatMap((m) => [...m.s.families.keys()]))
      return { h, members, billions, netWorth, families }
    }).sort((a, b) => b.billions - a.billions)
  }, [customers, now])

  const solo = customers ? customers.filter((c) => c.stage !== 'lead' && !householdOfClient(c.id)).length : 0

  if (error)
    return (
      <div className="rounded-lg border p-8 text-center text-sm">
        <p>Couldn’t load households.</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={reload}>
          Try again
        </Button>
      </div>
    )

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setDialog({})}>
          <Plus />
          New household
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard label="Families" value={String(families.length)} sub={`${families.reduce((s, f) => s + f.members.length, 0)} members`} loading={!customers} />
        <KpiCard label="With Billions" value={formatCompactINR(families.reduce((s, f) => s + f.billions, 0))} sub="Across all families" loading={!customers} />
        <KpiCard label="Not grouped" value={String(solo)} sub="Customers without a family yet" loading={!customers} />
      </div>

      {!customers ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-64" />
          ))}
        </div>
      ) : families.length === 0 ? (
        <p className="rounded-lg border p-10 text-center text-sm text-muted-foreground">No families grouped yet. Clients group their family in the app under Family portfolio, or create one with New household.</p>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {families.map(({ h, members, billions, netWorth, families: fams }) => (
            <section key={h.id} id={h.id} className={cn('rounded-xl border bg-card p-4', focus === h.id && 'ring-2 ring-brand-600')}>
              <header className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-1 text-base font-medium">
                    {h.name}
                    {h.createdByRm && (
                      <Button size="icon-sm" variant="ghost" className="text-muted-foreground" onClick={() => setDialog({ household: h })} aria-label={`Edit ${h.name}`}>
                        <Pencil />
                      </Button>
                    )}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {members.length} members · {familySegment(netWorth)} as a family{h.createdByRm ? ' · grouped by you' : ''}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-semibold tabular-nums">{formatCompactINR(billions)}</p>
                  <p className="text-xs text-muted-foreground">
                    with Billions · {netWorth ? formatPct((billions / netWorth) * 100, 0) : '0%'} of {formatCompactINR(netWorth)} tracked
                  </p>
                </div>
              </header>
              <ul className="mt-3 divide-y">
                {members.map(({ s, relation }) => (
                  <li key={s.client.id}>
                    <Link to={`/customers/clients/${s.client.id}`} className="flex items-center gap-3 py-2 hover:bg-muted/40">
                      <CustomerAvatar name={s.client.name} className="size-7" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 text-sm font-medium">
                          <span className="truncate">{s.client.name}</span>
                          {s.client.stage === 'app' && <StageBadge stage="app" />}
                        </span>
                        <span className="text-xs text-muted-foreground">{RELATION_LABEL[relation]}</span>
                      </span>
                      <span className="text-right text-sm tabular-nums">
                        <span className="block font-medium">{s.billions ? formatCompactINR(s.billions) : '–'}</span>
                        <span className="block text-xs text-muted-foreground">{s.tracking === 'none' ? 'Not tracking' : `${formatCompactINR(s.external)} elsewhere`}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-1">
                {FAMILY_ORDER.filter((f) => fams.has(f)).map((f) => (
                  <span key={f} className="rounded bg-muted px-1.5 py-px text-xs">
                    {FAMILY[f].short}
                  </span>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {dialog && (
        <HouseholdDialog
          household={dialog.household}
          onClose={() => setDialog(null)}
          onSaved={(h) => {
            setDialog(null)
            if (h) setParams((p) => {
              const next = new URLSearchParams(p)
              next.set('h', h.id)
              return next
            }, { replace: true })
          }}
        />
      )}
    </div>
  )
}
