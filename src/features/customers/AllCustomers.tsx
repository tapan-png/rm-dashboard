import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { Loader2, Search, UserCog, UserPlus, X } from 'lucide-react'
import { toast } from 'sonner'
import { assignmentsOf, assignRm, getAllCustomers, subscribeCustomers } from '@/api/customers'
import { ME } from '@/api/customerStore'
import { KpiCard } from '@/components/shared/KpiCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/hooks/useAuth'
import { formatCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { OTHER_BOOK_SIZE, rmName, TEAM } from '@/mocks/team'
import { ASSIGNED_BY_LABEL, STAGE_LABEL, type Client, type CustomerStage } from '@/types/client'
import { CustomerAvatar, StageBadge } from './CustomerBits'

const PAGE = 25

/** Admin view of every customer on Billions, with the RM who looks after them. */
export function AllCustomers() {
  const [customers, setCustomers] = useState<Client[] | null>(null)
  const [error, setError] = useState(false)
  const [version, setVersion] = useState(0)
  const [params, setParams] = useSearchParams()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [assigning, setAssigning] = useState<Client[] | null>(null)
  const [page, setPage] = useState(0)
  const q = params.get('q') ?? ''
  const rm = params.get('rm') ?? 'all'
  const stage = params.get('stage') ?? 'all'

  useEffect(() => subscribeCustomers(() => setVersion((v) => v + 1)), [])
  useEffect(() => {
    let live = true
    getAllCustomers()
      .then((c) => live && (setCustomers(c), setError(false)))
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [version])

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (!value || value === 'all') next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
    setPage(0)
  }

  const all = useMemo(() => customers ?? [], [customers])
  const rows = useMemo(() => {
    const query = q.trim().toLowerCase()
    const digits = query.replace(/\D/g, '')
    return all
      .filter((c) => rm === 'all' || (rm === 'none' ? !c.rmId : c.rmId === rm))
      .filter((c) => stage === 'all' || c.stage === stage)
      .filter((c) => !query || c.name.toLowerCase().includes(query) || c.city.toLowerCase().includes(query) || (digits.length >= 3 && c.mobile.includes(digits)))
      .sort((a, b) => Number(!!a.rmId) - Number(!!b.rmId) || b.aum - a.aum)
  }, [all, q, rm, stage])

  const unassigned = all.filter((c) => !c.rmId)
  const load = (id: string) => all.filter((c) => c.rmId === id).length + (OTHER_BOOK_SIZE[id] ?? 0)
  const shown = rows.slice(page * PAGE, (page + 1) * PAGE)

  const toggle = (id: string) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelected(next)
  }

  if (error)
    return (
      <div className="rounded-lg border p-8 text-center text-sm">
        <p>Couldn’t load customers.</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => setVersion((v) => v + 1)}>
          Try again
        </Button>
      </div>
    )

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Customers on Billions" value={String(all.length)} sub={`${all.filter((c) => c.stage === 'client').length} invested`} loading={!customers} />
        <KpiCard label="No RM yet" value={String(unassigned.length)} sub="Automatic rules couldn’t place them" tone={unassigned.length ? 'warn' : undefined} onClick={() => set('rm', 'none')} active={rm === 'none'} loading={!customers} />
        <KpiCard label="RMs" value={String(TEAM.length)} sub="Across Mumbai, Delhi, Bengaluru and Pune" loading={!customers} />
        <KpiCard label="With Billions" value={formatCompactINR(all.reduce((s, c) => s + c.aum, 0))} sub="Across every RM" loading={!customers} />
      </div>

      <section className="rounded-xl border p-4">
        <h2 className="text-sm font-medium">RM books</h2>
        <p className="text-xs text-muted-foreground">New app users are assigned automatically by city and how full each RM’s book is. Click an RM to see their customers here.</p>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {TEAM.map((m) => {
            const n = load(m.id)
            const pct = Math.min(100, (n / m.capacity) * 100)
            return (
              <li key={m.id}>
                <button type="button" onClick={() => set('rm', rm === m.id ? 'all' : m.id)} className={cn('w-full rounded-lg border p-3 text-left hover:bg-muted/40', rm === m.id && 'border-brand-600 ring-1 ring-brand-600')}>
                  <span className="block text-sm font-medium">
                    {m.name}
                    {m.id === ME && <span className="text-muted-foreground"> (you)</span>}
                  </span>
                  <span className="block text-xs text-muted-foreground">{m.city}</span>
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted">
                    <span className={cn('block h-full rounded-full', pct >= 90 ? 'bg-caution-600' : 'bg-brand-600')} style={{ width: `${pct}%` }} />
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground tabular-nums">
                    {n} of {m.capacity} customers
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => set('q', e.target.value)} placeholder="Name, mobile or city" className="pl-8" aria-label="Search customers" />
        </div>
        <Select value={rm} onValueChange={(v) => set('rm', v)}>
          <SelectTrigger className="w-44" aria-label="RM">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Every RM</SelectItem>
            <SelectItem value="none">No RM yet</SelectItem>
            {TEAM.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={stage} onValueChange={(v) => set('stage', v)}>
          <SelectTrigger className="w-36" aria-label="Stage">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All stages</SelectItem>
            {(['client', 'app', 'lead'] as CustomerStage[]).map((s) => (
              <SelectItem key={s} value={s}>
                {STAGE_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {selected.size > 0 && (
          <div className="ml-auto flex items-center gap-2 text-sm">
            <span className="font-medium">{selected.size} selected</span>
            <Button size="sm" onClick={() => setAssigning(all.filter((c) => selected.has(c.id)))}>
              <UserCog />
              Assign RM
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())} aria-label="Clear selection">
              <X />
            </Button>
          </div>
        )}
      </div>

      {!customers ? (
        <div className="space-y-2">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="rounded-lg border p-10 text-center text-sm text-muted-foreground">No customers match these filters.</p>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="w-8 px-3 py-2" />
                  <th className="px-3 py-2 text-left font-medium">Customer</th>
                  <th className="px-3 py-2 text-left font-medium">Stage</th>
                  <th className="px-3 py-2 text-right font-medium">With Billions</th>
                  <th className="px-3 py-2 text-left font-medium">RM</th>
                  <th className="px-3 py-2 text-left font-medium">Assigned</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id} className={cn('border-b last:border-0', selected.has(c.id) && 'bg-brand-50/60')}>
                    <td className="px-3 py-2">
                      <input type="checkbox" className="size-4 accent-primary" checked={selected.has(c.id)} onChange={() => toggle(c.id)} aria-label={`Select ${c.name}`} />
                    </td>
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-3">
                        <CustomerAvatar name={c.name} className="size-7" />
                        <span className="min-w-0">
                          {c.stage === 'lead' ? (
                            <span className="block truncate font-medium">{c.name}</span>
                          ) : (
                            <Link to={`/customers/clients/${c.id}`} className="block truncate font-medium hover:underline">
                              {c.name}
                            </Link>
                          )}
                          <span className="text-xs text-muted-foreground">
                            {c.segment} · {c.city}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <StageBadge stage={c.stage} />
                    </td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">{c.aum ? formatCompactINR(c.aum) : '–'}</td>
                    <td className="px-3 py-2">
                      {c.rmId ? (
                        <span>
                          {rmName(c.rmId)}
                          {c.rmId === ME && <span className="text-muted-foreground"> (you)</span>}
                        </span>
                      ) : (
                        <Badge variant="secondary" className="bg-caution-100 font-normal text-caution-1000">
                          No RM yet
                        </Badge>
                      )}
                    </td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {c.rmId ? (
                        <>
                          {format(parseISO(c.assignedAt), 'd MMM yyyy')}
                          <span className="block">{ASSIGNED_BY_LABEL[c.assignedBy]}</span>
                        </>
                      ) : (
                        <>Joined {c.joinedAt ? format(parseISO(c.joinedAt), 'd MMM') : '–'}</>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button size="sm" variant={c.rmId ? 'outline' : 'default'} onClick={() => setAssigning([c])}>
                        {c.rmId ? <UserCog /> : <UserPlus />}
                        {c.rmId ? 'Reassign' : 'Assign RM'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span className="tabular-nums">
              {page * PAGE + 1}–{Math.min(rows.length, (page + 1) * PAGE)} of {rows.length}
            </span>
            <div className="flex gap-1">
              <Button variant="outline" size="sm" onClick={() => setPage((p) => p - 1)} disabled={page === 0}>
                Previous
              </Button>
              <Button variant="outline" size="sm" onClick={() => setPage((p) => p + 1)} disabled={(page + 1) * PAGE >= rows.length}>
                Next
              </Button>
            </div>
          </div>
        </>
      )}

      {assigning && (
        <AssignDialog
          customers={assigning}
          load={load}
          onClose={(done) => {
            setAssigning(null)
            if (done) setSelected(new Set())
          }}
        />
      )}
    </div>
  )
}

function AssignDialog({ customers, load, onClose }: { customers: Client[]; load: (rmId: string) => number; onClose: (done: boolean) => void }) {
  const { profile } = useAuth()
  const single = customers.length === 1 ? customers[0] : undefined
  // Suggest an RM in the customer's city with room in their book
  const cities = new Set(customers.map((c) => c.city))
  const suggested = [...TEAM].filter((m) => !(single && m.id === single.rmId)).sort((a, b) => Number(cities.has(b.city)) - Number(cities.has(a.city)) || load(a.id) / a.capacity - load(b.id) / b.capacity)[0]
  const [rmId, setRmId] = useState(suggested?.id ?? TEAM[0].id)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const history = single ? assignmentsOf(single.id) : []
  const moving = customers.filter((c) => c.rmId !== rmId)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!moving.length) return
    setSaving(true)
    try {
      await assignRm(
        moving.map((c) => c.id),
        rmId,
        profile.name,
        note,
      )
      toast.success(`${single ? single.name : `${moving.length} customers`} assigned to ${rmName(rmId)}. They’ll show as new in that RM’s clients.`)
      onClose(true)
    } catch {
      toast.error('Couldn’t assign. Try again.')
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose(false)}>
      <DialogContent className="sm:max-w-lg" onFocusOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{customers.every((c) => c.rmId) ? 'Reassign RM' : 'Assign an RM'}</DialogTitle>
          <DialogDescription>
            {single
              ? `${single.name}, ${single.city}. ${single.rmId ? `Looked after by ${rmName(single.rmId)} today.` : 'No RM yet.'}`
              : `${customers.length} customers. ${customers.filter((c) => !c.rmId).length} have no RM yet.`}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <fieldset className="min-w-0 space-y-2">
            <legend className="mb-1 text-sm font-medium">RM</legend>
            {TEAM.map((m) => {
              const n = load(m.id)
              const isCurrent = single?.rmId === m.id
              return (
                <label
                  key={m.id}
                  className={cn('flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm', rmId === m.id && 'border-brand-600 bg-brand-50', isCurrent && 'opacity-60')}
                >
                  <input type="radio" name="rm" value={m.id} checked={rmId === m.id} onChange={() => setRmId(m.id)} disabled={isCurrent} className="accent-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{m.name}</span>
                    <span className="text-muted-foreground"> · {m.city}</span>
                    {m.id === suggested?.id && (
                      <Badge variant="secondary" className="ml-2 bg-positive-100 font-normal text-positive-900">
                        Suggested
                      </Badge>
                    )}
                    {isCurrent && <span className="ml-2 text-xs text-muted-foreground">Current RM</span>}
                  </span>
                  <span className={cn('text-xs tabular-nums', n >= m.capacity * 0.9 ? 'text-caution-1000' : 'text-muted-foreground')}>
                    {n}/{m.capacity}
                  </span>
                </label>
              )
            })}
          </fieldset>
          <div className="space-y-1.5">
            <Label htmlFor="handover">
              Handover note <span className="text-muted-foreground">(optional)</span>
            </Label>
            <Textarea id="handover" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything the new RM should know: open orders, preferences, recent conversations" />
          </div>
          {history.length > 0 && (
            <div className="text-xs text-muted-foreground">
              <p className="font-medium text-foreground">Earlier changes</p>
              {history.map((h) => (
                <p key={h.at}>
                  {format(parseISO(h.at), 'd MMM yyyy')}: {h.from ? rmName(h.from) : 'No RM'} → {rmName(h.to)}, by {h.by}
                </p>
              ))}
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onClose(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !moving.length}>
              {saving && <Loader2 className="animate-spin" />}
              {single?.rmId ? 'Reassign' : 'Assign'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
