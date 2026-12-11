import { useMemo, useState } from 'react'
import { Loader2, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { myCustomers } from '@/api/customers'
import { allHouseholds, createHousehold, deleteHousehold, familyNameFor, householdErrors, updateHousehold, type Household } from '@/api/households'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { RELATION_LABEL, type Relation } from '@/types/client'
import { CustomerAvatar } from './CustomerBits'

const RELATIONS: Exclude<Relation, 'self'>[] = ['spouse', 'child', 'parent', 'sibling', 'huf']

/** A first guess at how someone relates to the head; the RM can change it */
const guessRelation = (name: string, others: number): Exclude<Relation, 'self'> => (/\bHUF\b/i.test(name) ? 'huf' : others === 0 ? 'spouse' : 'child')

/**
 * Create a household from the RM's own clients, or edit one they created:
 * pick the members, the head of family and how the others relate to them.
 */
export function HouseholdDialog({ household, onClose, onSaved }: { household?: Household; onClose: () => void; onSaved: (h?: Household) => void }) {
  const editing = !!household
  const clients = useMemo(() => myCustomers().filter((c) => c.stage !== 'lead').sort((a, b) => a.name.localeCompare(b.name)), [])
  const taken = useMemo(() => {
    const m = new Map<string, string>()
    for (const h of allHouseholds()) if (h.id !== household?.id) for (const [id] of h.members) m.set(id, h.name)
    return m
  }, [household?.id])

  const [members, setMembers] = useState<Map<string, Relation>>(() => new Map(household?.members ?? []))
  const [name, setName] = useState(household?.name ?? '')
  const [nameTouched, setNameTouched] = useState(editing)
  const [q, setQ] = useState('')
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const nameOf = (id: string) => clients.find((c) => c.id === id)?.name ?? ''
  const headId = [...members].find(([, r]) => r === 'self')?.[0]
  const input = { name, members: [...members] }
  const errors = householdErrors(input, household?.id)
  const invalid = Object.keys(errors).length > 0

  const setHead = (id: string) => {
    const next = new Map(members)
    for (const [mid, r] of next) if (r === 'self') next.set(mid, guessRelation(nameOf(mid), 0))
    next.set(id, 'self')
    setMembers(next)
    if (!nameTouched) setName(familyNameFor(nameOf(id)))
  }

  const toggle = (id: string) => {
    const next = new Map(members)
    if (next.has(id)) {
      next.delete(id)
    } else {
      // The first person picked heads the family until the RM says otherwise
      const hasHead = [...next.values()].includes('self')
      next.set(id, hasHead ? guessRelation(nameOf(id), next.size - 1) : 'self')
      if (!hasHead && !nameTouched) setName(familyNameFor(nameOf(id)))
    }
    setMembers(next)
  }

  const shown = clients.filter((c) => !q.trim() || c.name.toLowerCase().includes(q.trim().toLowerCase()) || c.city.toLowerCase().includes(q.trim().toLowerCase()))
  // Members first, then everyone else
  const ordered = [...shown.filter((c) => members.has(c.id)), ...shown.filter((c) => !members.has(c.id))]

  const save = async () => {
    setTried(true)
    if (invalid) return
    setSaving(true)
    try {
      // Head first, so the household reads head, then family
      const list = [...members].sort(([, a], [, b]) => (a === 'self' ? -1 : b === 'self' ? 1 : 0))
      const h = editing ? await updateHousehold(household.id, { name, members: list }) : await createHousehold({ name, members: list })
      toast.success(editing ? `${h.name} updated.` : `${h.name} created with ${list.length} members.`)
      onSaved(h)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Couldn’t save that. Try again.')
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!household) return
    setSaving(true)
    await deleteHousehold(household.id)
    toast.success(`${household.name} deleted. Its members are still your clients.`)
    onSaved()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl" onFocusOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{editing ? `Edit ${household.name}` : 'New household'}</DialogTitle>
          <DialogDescription>Group a family from your clients so you see what they hold together. Only you see households you create.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="hh-search">Members</Label>
            <div className="relative">
              <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input id="hh-search" placeholder="Search your clients by name or city" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" />
            </div>
            <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border" aria-label="Your clients">
              {ordered.length === 0 ? (
                <li className="p-4 text-center text-sm text-muted-foreground">No clients match “{q}”.</li>
              ) : (
                ordered.map((c) => {
                  const other = taken.get(c.id)
                  const on = members.has(c.id)
                  const relation = members.get(c.id)
                  return (
                    <li key={c.id} className={cn('flex flex-wrap items-center gap-3 px-3 py-2 text-sm', on && 'bg-brand-50')}>
                      <label className={cn('flex min-w-0 flex-1 items-center gap-3', other ? 'cursor-not-allowed opacity-60' : 'cursor-pointer')}>
                        <input type="checkbox" className="size-4 accent-primary" checked={on} disabled={!!other} onChange={() => toggle(c.id)} aria-label={`Add ${c.name}`} />
                        <CustomerAvatar name={c.name} className="size-7" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{c.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">{other ? `In the ${other}` : `${c.segment} · ${c.city}`}</span>
                        </span>
                      </label>
                      {on && (
                        <span className="flex items-center gap-2">
                          <label className="flex cursor-pointer items-center gap-1.5 text-xs">
                            <input type="radio" name="hh-head" className="size-3.5 accent-primary" checked={relation === 'self'} onChange={() => setHead(c.id)} />
                            Head
                          </label>
                          {relation !== 'self' && (
                            <Select value={relation} onValueChange={(v) => setMembers((prev) => new Map(prev).set(c.id, v as Relation))}>
                              <SelectTrigger size="sm" className="w-28" aria-label={`How ${c.name} relates to the head`}>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {RELATIONS.map((r) => (
                                  <SelectItem key={r} value={r}>
                                    {RELATION_LABEL[r]}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        </span>
                      )}
                    </li>
                  )
                })
              )}
            </ul>
            {tried && (errors.members || errors.head) ? (
              <p className="text-xs text-destructive">{errors.members ?? errors.head}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                {members.size === 0 ? 'Tick at least two people. People already in a family can’t be added again.' : `${members.size} picked${headId ? ` · ${nameOf(headId)} heads the family` : ''}`}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hh-name">Household name</Label>
            <Input
              id="hh-name"
              value={name}
              placeholder="e.g. Deshpande family"
              onChange={(e) => {
                setName(e.target.value)
                setNameTouched(true)
              }}
              aria-invalid={tried && !!errors.name}
            />
            {tried && errors.name ? <p className="text-xs text-destructive">{errors.name}</p> : <p className="text-xs text-muted-foreground">Filled in from the head’s surname. Change it if they go by another name.</p>}
          </div>
        </div>

        <DialogFooter className="sm:justify-between">
          {editing ? (
            confirmDelete ? (
              <span className="flex flex-wrap items-center gap-2 text-sm">
                Delete it? Members stay your clients.
                <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                  Keep
                </Button>
                <Button size="sm" variant="destructive" onClick={remove} disabled={saving}>
                  Delete
                </Button>
              </span>
            ) : (
              <Button variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
                <Trash2 />
                Delete household
              </Button>
            )
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving || (tried && invalid)}>
              {saving && <Loader2 className="animate-spin" />}
              {editing ? 'Save changes' : 'Create household'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
