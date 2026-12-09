import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Building2, Mail, PhoneCall, ShieldCheck } from 'lucide-react'
import { FAMILY_OFFICE_LIST, householdOf } from '@/api/customers'
import { KpiCard } from '@/components/shared/KpiCard'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useNow } from '@/hooks/useNow'
import { formatCompactINR, formatMobile, formatPct } from '@/lib/format'
import { ENTITY_LABEL, RELATION_LABEL } from '@/types/client'
import { CustomerAvatar } from './CustomerBits'
import { FAMILY, FAMILY_ORDER, summarize, type ProductFamily } from './insights'
import { useCustomers } from './useCustomers'

/** Single-family offices: the family's people and entities, the office's contact, and how they like to work */
export function FamilyOfficesList() {
  const now = useNow()
  const { customers, error, reload } = useCustomers()

  const offices = useMemo(() => {
    if (!customers) return []
    return FAMILY_OFFICE_LIST.map((fo) => {
      const members = fo.members.flatMap((id) => {
        const c = customers.find((x) => x.id === id)
        return c ? [summarize(c, now)] : []
      })
      const billions = members.reduce((s, m) => s + m.billions, 0)
      const netWorth = members.reduce((s, m) => s + m.netWorth, 0)
      const fams = new Set<ProductFamily>(members.flatMap((m) => [...m.families.keys()]))
      return { fo, members, billions, netWorth, fams }
    })
      .filter((o) => o.members.length)
      .sort((a, b) => b.billions - a.billions)
  }, [customers, now])

  if (error)
    return (
      <div className="rounded-lg border p-8 text-center text-sm">
        <p>Couldn’t load family offices.</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={reload}>
          Try again
        </Button>
      </div>
    )

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard label="Family offices" value={String(offices.length)} sub={`${offices.reduce((s, o) => s + o.members.length, 0)} accounts between them`} loading={!customers} />
        <KpiCard label="With Billions" value={formatCompactINR(offices.reduce((s, o) => s + o.billions, 0))} sub="Across people and entities" loading={!customers} />
        <KpiCard label="Entities" value={String(offices.reduce((s, o) => s + o.members.filter((m) => m.client.entity).length, 0))} sub="Trusts, LLPs and companies" loading={!customers} />
      </div>

      {!customers ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-80" />
          ))}
        </div>
      ) : offices.length === 0 ? (
        <p className="rounded-lg border p-10 text-center text-sm text-muted-foreground">None of your customers work through a family office.</p>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {offices.map(({ fo, members, billions, netWorth, fams }) => {
            const family = fo.householdId ? members.find((m) => m.client.householdId === fo.householdId) : undefined
            return (
              <section key={fo.id} className="rounded-xl border bg-card p-4">
                <header className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="flex items-center gap-2 text-base font-medium">
                      <Building2 className="size-4 text-brand-700" />
                      {fo.name}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {family ? `Runs the ${householdOf(family.client)?.name ?? 'family'}’s money` : 'Single-family office'} · {members.length} accounts
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-semibold tabular-nums">{formatCompactINR(billions)}</p>
                    <p className="text-xs text-muted-foreground">
                      with Billions · {netWorth ? formatPct((billions / netWorth) * 100, 0) : '0%'} of {formatCompactINR(netWorth)} tracked
                    </p>
                  </div>
                </header>

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-brand-50 px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="font-medium">{fo.contact.name}</span> <span className="text-xs text-muted-foreground">{fo.contact.role}</span>
                  </span>
                  <a href={`tel:+91${fo.contact.mobile}`} className="inline-flex items-center gap-1 text-xs text-brand-800 hover:underline">
                    <PhoneCall className="size-3.5" />
                    {formatMobile(fo.contact.mobile)}
                  </a>
                  <a href={`mailto:${fo.contact.email}`} className="inline-flex items-center gap-1 text-xs text-brand-800 hover:underline">
                    <Mail className="size-3.5" />
                    {fo.contact.email}
                  </a>
                </div>

                <ul className="mt-3 divide-y">
                  {members.map((s) => (
                    <li key={s.client.id}>
                      <Link to={`/customers/clients/${s.client.id}`} className="flex items-center gap-3 py-2 hover:bg-muted/40">
                        <CustomerAvatar name={s.client.name} className="size-7" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{s.client.name}</span>
                          <span className="text-xs text-muted-foreground">
                            {s.client.entity ? ENTITY_LABEL[s.client.entity] : s.client.relation ? RELATION_LABEL[s.client.relation] : 'Family member'}
                          </span>
                        </span>
                        <span className="text-right text-sm font-medium tabular-nums">{s.billions ? formatCompactINR(s.billions) : '–'}</span>
                      </Link>
                    </li>
                  ))}
                </ul>

                <div className="mt-3 space-y-1.5">
                  <h3 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <ShieldCheck className="size-3.5" />
                    How they work with you
                  </h3>
                  <ul className="list-disc space-y-0.5 pl-5 text-sm">
                    {fo.mandate.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </div>

                <div className="mt-3 flex flex-wrap gap-1">
                  {FAMILY_ORDER.filter((f) => fams.has(f)).map((f) => (
                    <span key={f} className="rounded bg-muted px-1.5 py-px text-xs">
                      {FAMILY[f].short}
                    </span>
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
